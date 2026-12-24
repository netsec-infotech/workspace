const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { pool } = require('./index');

const MIGRATION_VERSION = '002_nexus_tasks_v2';

const DEFAULT_STATUSES = [
  { key: 'OPEN', label: 'Open', color: '#64748B', category: 'todo', position: 0, is_default: true, is_closed: false },
  { key: 'TO DO', label: 'To Do', color: '#3B82F6', category: 'todo', position: 1, is_default: false, is_closed: false },
  { key: 'IN PROGRESS', label: 'In Progress', color: '#7157DB', category: 'active', position: 2, is_default: false, is_closed: false },
  { key: 'UNDER REVIEW', label: 'Under Review', color: '#E9A23B', category: 'active', position: 3, is_default: false, is_closed: false },
  { key: 'TESTING', label: 'Testing', color: '#06B6D4', category: 'active', position: 4, is_default: false, is_closed: false },
  { key: 'ON HOLD', label: 'On Hold', color: '#8B5CF6', category: 'active', position: 5, is_default: false, is_closed: false },
  { key: 'BLOCKED', label: 'Blocked', color: '#DC4545', category: 'active', position: 6, is_default: false, is_closed: false },
  { key: 'COMPLETED', label: 'Completed', color: '#16A58A', category: 'done', position: 7, is_default: false, is_closed: true },
  { key: 'CANCELLED', label: 'Cancelled', color: '#94A3B8', category: 'cancelled', position: 8, is_default: false, is_closed: true },
];

const DEFAULT_LABELS = [
  { name: 'Cybersecurity', color: '#DC4545' },
  { name: 'Infrastructure', color: '#7157DB' },
  { name: 'Backend', color: '#3B82F6' },
  { name: 'Frontend', color: '#36C8AE' },
  { name: 'Client Escalation', color: '#E9A23B' },
  { name: 'Compliance', color: '#16A58A' },
  { name: 'Automation', color: '#292052' },
];

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Extend tasks table with enterprise fields (strictly non-destructive)
    await client.query(`
      ALTER TABLE tasks
        ADD COLUMN IF NOT EXISTS tenant_id INT DEFAULT 1,
        ADD COLUMN IF NOT EXISTS parent_task_id INT,
        ADD COLUMN IF NOT EXISTS reviewer_id INT,
        ADD COLUMN IF NOT EXISTS reviewer_name VARCHAR(150),
        ADD COLUMN IF NOT EXISTS estimated_hours NUMERIC(8, 2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS actual_hours NUMERIC(8, 2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS labels JSONB DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS custom_fields JSONB DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS checklist JSONB DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS dependencies JSONB DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS watchers JSONB DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS recurrence_rule JSONB,
        ADD COLUMN IF NOT EXISTS approval_state VARCHAR(40) DEFAULT 'None',
        ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS position INT DEFAULT 0,
        ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS is_backlog BOOLEAN DEFAULT FALSE;
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_tasks_tenant ON tasks (tenant_id);
      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks (status);
      CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks (project_id);
      CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks (assignee_id);
      CREATE INDEX IF NOT EXISTS idx_tasks_parent ON tasks (parent_task_id);
      CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks (due_date);
    `);

    // Configurable Task Statuses
    await client.query(`
      CREATE TABLE IF NOT EXISTS task_statuses (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        status_key VARCHAR(60) NOT NULL,
        label VARCHAR(80) NOT NULL,
        color VARCHAR(30) DEFAULT '#64748B',
        category VARCHAR(30) DEFAULT 'todo',
        position INT DEFAULT 0,
        is_default BOOLEAN DEFAULT FALSE,
        is_closed BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(tenant_id, status_key)
      );
    `);

    // Configurable Task Labels
    await client.query(`
      CREATE TABLE IF NOT EXISTS task_labels (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        name VARCHAR(80) NOT NULL,
        color VARCHAR(30) DEFAULT '#7157DB',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(tenant_id, name)
      );
    `);

    // Configurable Custom Fields
    await client.query(`
      CREATE TABLE IF NOT EXISTS task_custom_fields (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        field_key VARCHAR(80) NOT NULL,
        label VARCHAR(120) NOT NULL,
        field_type VARCHAR(30) NOT NULL DEFAULT 'text',
        options JSONB DEFAULT '[]'::jsonb,
        required BOOLEAN DEFAULT FALSE,
        position INT DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(tenant_id, field_key)
      );
    `);

    // Task Templates
    await client.query(`
      CREATE TABLE IF NOT EXISTS task_templates (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        name VARCHAR(150) NOT NULL,
        description TEXT DEFAULT '',
        default_priority VARCHAR(30) DEFAULT 'NORMAL',
        default_status VARCHAR(60) DEFAULT 'TO DO',
        task_type VARCHAR(80) DEFAULT 'General',
        estimated_hours NUMERIC(8, 2) DEFAULT 2,
        labels JSONB DEFAULT '[]'::jsonb,
        tags JSONB DEFAULT '[]'::jsonb,
        checklist JSONB DEFAULT '[]'::jsonb,
        created_by INT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Task Activity Logs
    await client.query(`
      CREATE TABLE IF NOT EXISTS task_activity_logs (
        id BIGSERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        task_id INT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        user_id INT,
        actor_name VARCHAR(150) NOT NULL,
        action VARCHAR(80) NOT NULL,
        details TEXT,
        metadata JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_task_activity_task ON task_activity_logs (task_id, created_at DESC);
    `);

    // Task Time Logs
    await client.query(`
      CREATE TABLE IF NOT EXISTS task_time_logs (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        task_id INT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        user_id INT,
        user_name VARCHAR(150) NOT NULL,
        hours NUMERIC(8, 2) NOT NULL DEFAULT 0,
        note TEXT DEFAULT '',
        logged_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_task_time_logs_task ON task_time_logs (task_id);
    `);

    // Saved Views
    await client.query(`
      CREATE TABLE IF NOT EXISTS task_saved_views (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        user_id INT,
        name VARCHAR(120) NOT NULL,
        view_mode VARCHAR(40) DEFAULT 'list',
        filters JSONB DEFAULT '{}'::jsonb,
        is_shared BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Task Workflow Settings
    await client.query(`
      CREATE TABLE IF NOT EXISTS task_settings (
        id SERIAL PRIMARY KEY,
        tenant_id INT UNIQUE DEFAULT 1,
        require_approval_on_complete BOOLEAN DEFAULT FALSE,
        auto_assign_enabled BOOLEAN DEFAULT FALSE,
        default_assignee_id INT,
        notify_on_assign BOOLEAN DEFAULT TRUE,
        notify_on_status_change BOOLEAN DEFAULT TRUE,
        notify_on_comment BOOLEAN DEFAULT TRUE,
        notify_on_overdue BOOLEAN DEFAULT TRUE,
        default_priority VARCHAR(30) DEFAULT 'NORMAL',
        default_status VARCHAR(60) DEFAULT 'OPEN',
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Seed default statuses
    for (const s of DEFAULT_STATUSES) {
      await client.query(
        `INSERT INTO task_statuses (tenant_id, status_key, label, color, category, position, is_default, is_closed)
         VALUES (1, $1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (tenant_id, status_key) DO NOTHING`,
        [s.key, s.label, s.color, s.category, s.position, s.is_default, s.is_closed]
      );
    }

    // Seed default labels
    for (const l of DEFAULT_LABELS) {
      await client.query(
        `INSERT INTO task_labels (tenant_id, name, color)
         VALUES (1, $1, $2)
         ON CONFLICT (tenant_id, name) DO NOTHING`,
        [l.name, l.color]
      );
    }

    // Seed default task settings
    await client.query(
      `INSERT INTO task_settings (tenant_id) VALUES (1) ON CONFLICT (tenant_id) DO NOTHING`
    );

    // Seed starter task templates if empty
    const tplCount = await client.query('SELECT COUNT(*)::int AS cnt FROM task_templates');
    if (tplCount.rows[0].cnt === 0) {
      await client.query(
        `INSERT INTO task_templates (tenant_id, name, description, default_priority, default_status, task_type, estimated_hours, labels, checklist)
         VALUES
           (1, 'Firewall Security Audit', 'Standard enterprise firewall rule review, firmware audit, and NAT verification checklist.', 'HIGH', 'TO DO', 'Security', 6, $1::jsonb, $2::jsonb),
           (1, 'Client Onboarding Deployment', 'End-to-end onboarding workflow for new managed IT & cybersecurity clients.', 'NORMAL', 'TO DO', 'Onboarding', 8, $3::jsonb, $4::jsonb),
           (1, 'Monthly Vulnerability Scan', 'Recurring Nessus/OpenVAS external and internal scan with executive remediation summary.', 'HIGH', 'OPEN', 'Security', 4, $5::jsonb, $6::jsonb)`,
        [
          JSON.stringify(['Cybersecurity', 'Compliance']),
          JSON.stringify([
            { id: 'c1', text: 'Backup current firewall configuration', done: false },
            { id: 'c2', text: 'Review open WAN ports and unused rules', done: false },
            { id: 'c3', text: 'Verify IPS/IDS signatures are up to date', done: false },
            { id: 'c4', text: 'Prepare executive findings PDF', done: false },
          ]),
          JSON.stringify(['Infrastructure', 'Client Escalation']),
          JSON.stringify([
            { id: 'c1', text: 'Collect network topology & asset inventory', done: false },
            { id: 'c2', text: 'Provision monitoring agents & SIEM alerts', done: false },
            { id: 'c3', text: 'Configure SLA policies and client portal access', done: false },
          ]),
          JSON.stringify(['Cybersecurity', 'Automation']),
          JSON.stringify([
            { id: 'c1', text: 'Run automated external perimeter scan', done: false },
            { id: 'c2', text: 'Triage critical/high CVEs', done: false },
            { id: 'c3', text: 'Assign remediation tickets', done: false },
          ]),
        ]
      );
    }

    // Seed real initial tasks linked to existing projects ONLY if tasks table is empty
    const taskCount = await client.query('SELECT COUNT(*)::int AS cnt FROM tasks');
    if (taskCount.rows[0].cnt === 0) {
      const projRes = await client.query('SELECT id, title FROM projects ORDER BY id ASC LIMIT 5');
      const userRes = await client.query('SELECT id, name FROM users ORDER BY id ASC LIMIT 2');
      const p1 = projRes.rows[0] || { id: null, title: 'Core Security Ops' };
      const p2 = projRes.rows[1] || p1;
      const p3 = projRes.rows[2] || p1;
      const u1 = userRes.rows[0] || { id: 1, name: 'NetSec Admin' };
      const u2 = userRes.rows[1] || u1;

      const today = new Date();
      const fmt = (offset) => {
        const d = new Date(today);
        d.setDate(d.getDate() + offset);
        return d.toISOString().split('T')[0];
      };

      const seedTasks = [
        { code: 'TSK-1001', title: 'Complete Zero-Trust firewall rule hardening', desc: 'Audit perimeter rules, remove deprecated NAT policies, and enable geo-fencing.', proj: p1, priority: 'URGENT', status: 'IN PROGRESS', progress: 65, dept: 'Cybersecurity', type: 'Security', assignee: u1, est: 12, act: 7.5, labels: ['Cybersecurity', 'Infrastructure'], start: fmt(-4), due: fmt(2), backlog: false, recur: null },
        { code: 'TSK-1002', title: 'Configure automated SIEM alert triage workflow', desc: 'Route high-severity brute force & anomaly events to SOC review queue.', proj: p1, priority: 'HIGH', status: 'UNDER REVIEW', progress: 85, dept: 'SOC', type: 'Automation', assignee: u2, est: 8, act: 6.5, labels: ['Cybersecurity', 'Automation'], start: fmt(-6), due: fmt(1), backlog: false, recur: null },
        { code: 'TSK-1003', title: 'Monthly ISO 27001 evidence collection', desc: 'Gather access control logs, backup verification reports, and patch compliance sheets.', proj: p2, priority: 'HIGH', status: 'TO DO', progress: 15, dept: 'Compliance', type: 'Audit', assignee: u1, est: 6, act: 1, labels: ['Compliance'], start: fmt(0), due: fmt(5), backlog: false, recur: { frequency: 'monthly', interval: 1, enabled: true } },
        { code: 'TSK-1004', title: 'Deploy NEXUS task management API endpoints', desc: 'Finalize status configs, time logs, activity history, and Kanban ordering APIs.', proj: p2, priority: 'NORMAL', status: 'TESTING', progress: 90, dept: 'Engineering', type: 'Development', assignee: u1, est: 16, act: 14, labels: ['Backend', 'Frontend'], start: fmt(-7), due: fmt(0), backlog: false, recur: null },
        { code: 'TSK-1005', title: 'Optimize PostgreSQL indexes for reporting', desc: 'Add composite indexes for dashboard KPIs and invoice reconciliation queries.', proj: p3, priority: 'NORMAL', status: 'COMPLETED', progress: 100, dept: 'Engineering', type: 'Database', assignee: u2, est: 5, act: 4.5, labels: ['Backend', 'Infrastructure'], start: fmt(-10), due: fmt(-3), backlog: false, recur: null },
        { code: 'TSK-1006', title: 'Resolve VPN latency issue for remote SOC team', desc: 'Investigate ISP peering packet loss and evaluate failover WireGuard gateway.', proj: p3, priority: 'URGENT', status: 'BLOCKED', progress: 30, dept: 'NOC', type: 'Incident', assignee: u2, est: 10, act: 3, labels: ['Infrastructure', 'Client Escalation'], start: fmt(-5), due: fmt(-1), backlog: false, recur: null },
        { code: 'TSK-1007', title: 'Weekly backup restoration drill', desc: 'Verify netsec_db snapshot restores cleanly into staging container.', proj: p1, priority: 'HIGH', status: 'OPEN', progress: 0, dept: 'Infrastructure', type: 'Maintenance', assignee: u1, est: 3, act: 0, labels: ['Infrastructure', 'Compliance'], start: fmt(1), due: fmt(7), backlog: false, recur: { frequency: 'weekly', interval: 1, enabled: true } },
        { code: 'TSK-1008', title: 'Prepare Phase 3 CRM & AI Lead Engine spec', desc: 'Define lead enrichment pipeline, scoring rules, and ICP matching templates.', proj: p2, priority: 'LOW', status: 'OPEN', progress: 0, dept: 'Product', type: 'Planning', assignee: u1, est: 6, act: 0, labels: ['Automation'], start: fmt(3), due: fmt(12), backlog: true, recur: null },
      ];

      let pos = 0;
      for (const t of seedTasks) {
        const ins = await client.query(
          `INSERT INTO tasks (
            tenant_id, task_code, title, description, project_id, project_name,
            priority, status, progress, department, task_type, assignee_id, assignee_name,
            assignees, labels, estimated_hours, actual_hours, start_date, due_date,
            is_backlog, recurrence_rule, position, created_by, completed_at
          ) VALUES (1,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14::jsonb,$15,$16,$17,$18,$19,$20::jsonb,$21,$22,$23)
          RETURNING id`,
          [
            t.code, t.title, t.desc, t.proj.id, t.proj.title,
            t.priority, t.status, t.progress, t.dept, t.type, t.assignee.id, t.assignee.name,
            JSON.stringify([{ id: t.assignee.id, name: t.assignee.name }]),
            JSON.stringify(t.labels), t.est, t.act, t.start, t.due,
            t.backlog, t.recur ? JSON.stringify(t.recur) : null, pos++, u1.id,
            t.status === 'COMPLETED' ? new Date().toISOString() : null,
          ]
        );
        await client.query(
          `INSERT INTO task_activity_logs (tenant_id, task_id, user_id, actor_name, action, details)
           VALUES (1, $1, $2, $3, 'created', $4)`,
          [ins.rows[0].id, u1.id, u1.name, `Created task ${t.code}`]
        );
      }
      await client.query(
        `INSERT INTO document_sequences (seq_key, current_val)
         VALUES ('task', 1008)
         ON CONFLICT (seq_key) DO UPDATE SET current_val = GREATEST(document_sequences.current_val, 1008)`
      );
    }

    await client.query(
      `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
      [MIGRATION_VERSION]
    );

    await client.query('COMMIT');
    console.log(`Migration ${MIGRATION_VERSION} completed successfully!`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(`Migration ${MIGRATION_VERSION} failed:`, err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

run();
