const fs = require('fs');
const path = require('path');
const { Client, Pool } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
};
const DB_NAME = process.env.DB_NAME || 'netsec_db';
const BACKUP_FILE = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(__dirname, '../../../backups/netsec_db_backup_2026-12-22T15-30-56-372Z.json');

function inferPgType(colName, values) {
  if (colName === 'id') return 'SERIAL PRIMARY KEY';
  const nonNull = values.filter((v) => v !== null && v !== undefined);
  if (nonNull.length === 0) return 'TEXT';

  // Explicit JSONB / array / object columns
  if (nonNull.some((v) => typeof v === 'object')) return 'JSONB';

  // Booleans
  if (nonNull.every((v) => typeof v === 'boolean')) return 'BOOLEAN';

  // Numbers
  if (nonNull.every((v) => typeof v === 'number')) {
    if (nonNull.every((v) => Number.isInteger(v))) {
      if (nonNull.some((v) => Math.abs(v) > 2147483647)) return 'BIGINT';
      return 'INT';
    }
    return 'NUMERIC(14, 2)';
  }

  // Known timestamp columns
  if (/(_at|created_at|updated_at)$/.test(colName)) return 'TIMESTAMP WITH TIME ZONE';

  return 'TEXT';
}

// Explicit schemas matching the baseline NetSec ERP tables so types align with migrate_production_v1.js
const EXPLICIT_TABLE_DDL = {
  clients: `
    CREATE TABLE IF NOT EXISTS clients (
      id SERIAL PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      company VARCHAR(150) NOT NULL,
      email VARCHAR(150) NOT NULL,
      phone VARCHAR(50),
      status VARCHAR(50) DEFAULT 'Active',
      projects_count INT DEFAULT 1,
      address TEXT,
      gstin VARCHAR(50),
      pan VARCHAR(50),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  services: `
    CREATE TABLE IF NOT EXISTS services (
      id SERIAL PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      category VARCHAR(100) NOT NULL,
      description TEXT,
      percentage INT DEFAULT 0,
      active_projects INT DEFAULT 0,
      color VARCHAR(20) DEFAULT '#2563eb',
      status VARCHAR(50) DEFAULT 'Active',
      starting_price VARCHAR(100),
      tags JSONB DEFAULT '[]'::jsonb,
      icon_type VARCHAR(50),
      detailed_description TEXT,
      features JSONB DEFAULT '[]'::jsonb,
      platforms JSONB DEFAULT '[]'::jsonb,
      is_featured BOOLEAN DEFAULT FALSE,
      display_order INT DEFAULT 0,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  projects: `
    CREATE TABLE IF NOT EXISTS projects (
      id SERIAL PRIMARY KEY,
      project_code VARCHAR(50),
      title VARCHAR(200) NOT NULL,
      category VARCHAR(100) NOT NULL,
      service VARCHAR(120),
      status VARCHAR(50) NOT NULL DEFAULT 'In Progress',
      progress INT DEFAULT 0,
      start_date VARCHAR(50),
      due_date VARCHAR(50),
      days_left VARCHAR(80),
      budget VARCHAR(50),
      client_name VARCHAR(150),
      project_manager VARCHAR(150),
      team_members JSONB DEFAULT '[]'::jsonb,
      description TEXT,
      icon_bg VARCHAR(80) DEFAULT 'bg-blue-600',
      icon_type VARCHAR(80) DEFAULT 'globe',
      project_type VARCHAR(80) DEFAULT 'External (Client)',
      priority VARCHAR(50) DEFAULT 'Medium',
      estimated_hours VARCHAR(50) DEFAULT '160',
      tags JSONB DEFAULT '[]'::jsonb,
      thumbnail TEXT,
      settings JSONB DEFAULT '{}'::jsonb,
      tasks JSONB DEFAULT '[]'::jsonb,
      files JSONB DEFAULT '[]'::jsonb,
      activity_log JSONB DEFAULT '[]'::jsonb,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  tickets: `
    CREATE TABLE IF NOT EXISTS tickets (
      id SERIAL PRIMARY KEY,
      ticket_no VARCHAR(50) NOT NULL UNIQUE,
      title VARCHAR(255) NOT NULL,
      client_name VARCHAR(150),
      priority VARCHAR(50) DEFAULT 'Medium',
      status VARCHAR(50) DEFAULT 'Open',
      category VARCHAR(100),
      assigned_to VARCHAR(100),
      project VARCHAR(200),
      subtitle TEXT,
      created_date VARCHAR(50),
      assignee_avatar TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  security_alerts: `
    CREATE TABLE IF NOT EXISTS security_alerts (
      id SERIAL PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      target VARCHAR(200) NOT NULL,
      severity VARCHAR(50) NOT NULL,
      source_ip VARCHAR(100),
      status VARCHAR(50) DEFAULT 'Active',
      time_ago VARCHAR(50) DEFAULT 'Just now',
      description TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  team_members: `
    CREATE TABLE IF NOT EXISTS team_members (
      id SERIAL PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      role VARCHAR(150) NOT NULL,
      email VARCHAR(150) NOT NULL,
      avatar VARCHAR(255),
      status VARCHAR(50) DEFAULT 'Active',
      dot_color VARCHAR(50) DEFAULT 'green',
      department VARCHAR(100),
      recent_activity TEXT,
      activity_time VARCHAR(50),
      designation VARCHAR(150),
      phone VARCHAR(50),
      joined_date VARCHAR(50),
      avatar_img TEXT,
      avatar_initials VARCHAR(10),
      avatar_color VARCHAR(50),
      employee_id VARCHAR(50),
      reporting_manager VARCHAR(150),
      bio TEXT,
      access_level VARCHAR(50),
      permissions JSONB DEFAULT '[]'::jsonb,
      employment_type VARCHAR(50),
      location VARCHAR(150),
      work_email VARCHAR(150),
      additional_notes TEXT,
      username VARCHAR(100),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  invoices: `
    CREATE TABLE IF NOT EXISTS invoices (
      id SERIAL PRIMARY KEY,
      invoice_no VARCHAR(50) NOT NULL UNIQUE,
      client_name VARCHAR(150) NOT NULL,
      amount NUMERIC(14, 2) NOT NULL,
      status VARCHAR(50) DEFAULT 'Pending',
      issue_date VARCHAR(50),
      due_date VARCHAR(50),
      items_count INT DEFAULT 1,
      items JSONB DEFAULT '[]'::jsonb,
      bill_to JSONB DEFAULT '{}'::jsonb,
      doc_type VARCHAR(30) DEFAULT 'invoice',
      tax_config JSONB DEFAULT '{}'::jsonb,
      notes TEXT,
      terms TEXT,
      bank_details JSONB DEFAULT '{}'::jsonb,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  payments: `
    CREATE TABLE IF NOT EXISTS payments (
      id SERIAL PRIMARY KEY,
      receipt_no VARCHAR(50) UNIQUE,
      client_name VARCHAR(150),
      client_gstin VARCHAR(50),
      invoice_no VARCHAR(50),
      amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
      payment_date VARCHAR(50),
      payment_method VARCHAR(50),
      transaction_ref VARCHAR(150),
      status VARCHAR(50) DEFAULT 'Completed',
      bank_account VARCHAR(150),
      notes TEXT,
      recorded_by VARCHAR(150),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  reports: `
    CREATE TABLE IF NOT EXISTS reports (
      id SERIAL PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      category VARCHAR(100) NOT NULL,
      generated_by VARCHAR(150),
      file_size VARCHAR(50),
      format VARCHAR(20) DEFAULT 'PDF',
      status VARCHAR(50) DEFAULT 'Generated',
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  project_timeline: `
    CREATE TABLE IF NOT EXISTS project_timeline (
      id SERIAL PRIMARY KEY,
      label VARCHAR(50) NOT NULL,
      completed INT NOT NULL DEFAULT 0,
      in_progress INT NOT NULL DEFAULT 0,
      display_order INT NOT NULL
    );`,
  settings: `
    CREATE TABLE IF NOT EXISTS settings (
      id SERIAL PRIMARY KEY,
      key VARCHAR(100) UNIQUE NOT NULL,
      value JSONB NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  users: `
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      email VARCHAR(150) UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role VARCHAR(100) DEFAULT 'Employee',
      employee_id VARCHAR(50),
      designation VARCHAR(150),
      department VARCHAR(100),
      avatar_img TEXT,
      phone VARCHAR(50),
      location VARCHAR(150),
      status VARCHAR(50) DEFAULT 'Active',
      permissions JSONB DEFAULT '[]'::jsonb,
      username VARCHAR(100),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  roles: `
    CREATE TABLE IF NOT EXISTS roles (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) UNIQUE NOT NULL,
      description TEXT,
      permissions JSONB DEFAULT '{}'::jsonb,
      status VARCHAR(50) DEFAULT 'Active',
      user_count INT DEFAULT 0,
      icon_type VARCHAR(50),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  employees: `
    CREATE TABLE IF NOT EXISTS employees (
      id SERIAL PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      email VARCHAR(150),
      phone VARCHAR(50),
      alternate_phone VARCHAR(50),
      employee_id VARCHAR(50) UNIQUE,
      designation VARCHAR(150),
      department VARCHAR(100),
      work_type VARCHAR(50),
      joining_date VARCHAR(50),
      experience VARCHAR(50),
      status VARCHAR(50) DEFAULT 'Active',
      role VARCHAR(100),
      access_level VARCHAR(50),
      last_login VARCHAR(100),
      tags JSONB DEFAULT '[]'::jsonb,
      avatar_img TEXT,
      avatar_initials VARCHAR(10),
      avatar_bg VARCHAR(50),
      reporting_manager VARCHAR(150),
      location VARCHAR(150),
      dob VARCHAR(50),
      gender VARCHAR(30),
      blood_group VARCHAR(20),
      employment_type VARCHAR(50),
      probation_period VARCHAR(50),
      confirmation_date VARCHAR(50),
      address TEXT,
      city VARCHAR(100),
      state VARCHAR(100),
      country VARCHAR(100),
      pincode VARCHAR(20),
      monthly_salary VARCHAR(100),
      annual_ctc VARCHAR(100),
      performance_score NUMERIC(5, 2) DEFAULT 0,
      performance_rating VARCHAR(50),
      attendance_summary JSONB DEFAULT '{}'::jsonb,
      leave_summary JSONB DEFAULT '{}'::jsonb,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  employee_attendance: `
    CREATE TABLE IF NOT EXISTS employee_attendance (
      id SERIAL PRIMARY KEY,
      employee_id VARCHAR(50),
      user_id INT,
      date DATE,
      check_in VARCHAR(50),
      check_out VARCHAR(50),
      work_hours VARCHAR(50),
      break_time VARCHAR(50),
      status VARCHAR(50) DEFAULT 'Present',
      location VARCHAR(150),
      notes TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  leave_balances: `
    CREATE TABLE IF NOT EXISTS leave_balances (
      id SERIAL PRIMARY KEY,
      employee_id VARCHAR(50) UNIQUE,
      casual_leave_used INT DEFAULT 0,
      casual_leave_total INT DEFAULT 12,
      sick_leave_used INT DEFAULT 0,
      sick_leave_total INT DEFAULT 8,
      earned_leave_used INT DEFAULT 0,
      earned_leave_total INT DEFAULT 15,
      comp_off_used INT DEFAULT 0,
      comp_off_total INT DEFAULT 4,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  payroll_records: `
    CREATE TABLE IF NOT EXISTS payroll_records (
      id SERIAL PRIMARY KEY,
      employee_id VARCHAR(50),
      name VARCHAR(150),
      department VARCHAR(100),
      avatar TEXT,
      basic_salary NUMERIC(14, 2) DEFAULT 0,
      allowances NUMERIC(14, 2) DEFAULT 0,
      deductions NUMERIC(14, 2) DEFAULT 0,
      net_salary NUMERIC(14, 2) DEFAULT 0,
      status VARCHAR(50) DEFAULT 'Pending',
      month VARCHAR(50),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  expense_categories: `
    CREATE TABLE IF NOT EXISTS expense_categories (
      id SERIAL PRIMARY KEY,
      name VARCHAR(120) UNIQUE NOT NULL,
      description TEXT,
      icon VARCHAR(60),
      color VARCHAR(40),
      monthly_budget NUMERIC(14, 2) DEFAULT 0,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
  expenses: `
    CREATE TABLE IF NOT EXISTS expenses (
      id SERIAL PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      category VARCHAR(120),
      amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
      expense_date DATE,
      payment_method VARCHAR(80),
      paid_by VARCHAR(150),
      project_client VARCHAR(200),
      team VARCHAR(150),
      description TEXT,
      is_reimbursable BOOLEAN DEFAULT FALSE,
      recurrence VARCHAR(50),
      status VARCHAR(50) DEFAULT 'Pending',
      receipt_url TEXT,
      receipt_file_name VARCHAR(255),
      receipt_file_size VARCHAR(50),
      expense_type VARCHAR(80),
      employee_name VARCHAR(150),
      employee_id VARCHAR(50),
      project_id INT,
      department VARCHAR(100),
      vendor_name VARCHAR(150),
      reference_no VARCHAR(100),
      reviewed_by VARCHAR(150),
      reviewed_at TIMESTAMP WITH TIME ZONE,
      approval_note TEXT,
      rejection_reason TEXT,
      next_due_date DATE,
      is_recurring_active BOOLEAN DEFAULT FALSE,
      last_generated_at TIMESTAMP WITH TIME ZONE,
      parent_recurring_id INT,
      audit_trail JSONB DEFAULT '[]'::jsonb,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
};

async function ensureDatabaseExists() {
  const adminClient = new Client({ ...DB_CONFIG, database: 'postgres' });
  await adminClient.connect();
  try {
    const res = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB_NAME]);
    if (res.rowCount === 0) {
      await adminClient.query(`CREATE DATABASE "${DB_NAME}"`);
      console.log(`Created database: ${DB_NAME}`);
    } else {
      console.log(`Database already exists: ${DB_NAME}`);
    }
  } finally {
    await adminClient.end();
  }
}

async function restore() {
  if (!fs.existsSync(BACKUP_FILE)) {
    throw new Error(`Backup file not found: ${BACKUP_FILE}`);
  }
  const backupData = JSON.parse(fs.readFileSync(BACKUP_FILE, 'utf8'));
  console.log(`Loaded backup: ${path.basename(BACKUP_FILE)} (${Object.keys(backupData).length} tables)`);

  await ensureDatabaseExists();

  const pool = new Pool({ ...DB_CONFIG, database: DB_NAME });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Order tables so users/roles/clients come cleanly
    const tableOrder = Object.keys(backupData);
    const summary = [];

    for (const table of tableOrder) {
      const rows = backupData[table];
      if (!Array.isArray(rows)) continue;

      // Ensure table exists
      if (EXPLICIT_TABLE_DDL[table]) {
        await client.query(EXPLICIT_TABLE_DDL[table]);
      } else if (rows.length > 0) {
        const colSet = new Set();
        for (const r of rows) for (const k of Object.keys(r)) colSet.add(k);
        const defs = [...colSet].map((col) => {
          const vals = rows.map((r) => r[col]);
          return `"${col}" ${inferPgType(col, vals)}`;
        });
        await client.query(`CREATE TABLE IF NOT EXISTS "${table}" (${defs.join(', ')})`);
      } else {
        continue;
      }

      // Discover actual column data types for proper JSON serialization
      const colTypesRes = await client.query(
        `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
        [table]
      );
      const colTypeMap = {};
      for (const c of colTypesRes.rows) {
        colTypeMap[c.column_name] = c.data_type;
      }

      let inserted = 0;
      for (const row of rows) {
        const cols = Object.keys(row).filter((c) => colTypeMap[c] !== undefined);
        if (cols.length === 0) continue;

        const values = cols.map((col) => {
          let val = row[col];
          if (val === undefined) return null;
          const pgType = colTypeMap[col];
          if (val !== null && (pgType === 'jsonb' || pgType === 'json')) {
            return typeof val === 'string' ? val : JSON.stringify(val);
          }
          if (val !== null && typeof val === 'object') {
            return JSON.stringify(val);
          }
          return val;
        });

        const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(', ');
        const quotedCols = cols.map((c) => `"${c}"`).join(', ');
        const hasId = cols.includes('id');
        const sql = hasId
          ? `INSERT INTO "${table}" (${quotedCols}) VALUES (${placeholders}) ON CONFLICT (id) DO NOTHING`
          : `INSERT INTO "${table}" (${quotedCols}) VALUES (${placeholders})`;

        const result = await client.query(sql, values);
        inserted += result.rowCount || 0;
      }

      // Reset sequence if table has serial id
      if (colTypeMap['id']) {
        await client.query(`
          SELECT setval(
            pg_get_serial_sequence('"${table}"', 'id'),
            COALESCE((SELECT MAX(id) FROM "${table}"), 1),
            (SELECT COUNT(*) > 0 FROM "${table}")
          )
        `).catch(() => {});
      }

      const countRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM "${table}"`);
      summary.push({ table, backupRows: rows.length, inserted, dbTotal: countRes.rows[0].cnt });
    }

    await client.query('COMMIT');
    console.log('\n=== Restore Summary ===');
    console.table(summary);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Restore failed (rolled back):', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

restore();
