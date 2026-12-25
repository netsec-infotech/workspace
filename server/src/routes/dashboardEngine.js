const express = require('express');
const router = express.Router();
const db = require('../db');
const { isSuperAdmin, isAdmin, hasPermission } = require('../middleware/auth');
const logger = require('../lib/logger');

// =========================================================================
// ROLE & PERMISSION ENGINE
// =========================================================================

const ROLE_LABELS = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  manager: 'Manager',
  team_leader: 'Team Leader',
  employee: 'Employee',
  hr: 'HR Manager',
  finance: 'Finance Manager',
  sales: 'Sales Manager',
  marketing: 'Marketing Manager',
  project_manager: 'Project Manager',
  custom: 'Custom Role',
};

function resolveDashboardRoleKey(user) {
  if (!user) return 'employee';
  if (isSuperAdmin(user)) return 'super_admin';
  const r = String(user.role || '').trim().toLowerCase();
  if (r === 'admin' || r === 'administrator') return 'admin';
  if (r.includes('hr')) return 'hr';
  if (r.includes('finance') || r.includes('account')) return 'finance';
  if (r.includes('sales')) return 'sales';
  if (r.includes('marketing')) return 'marketing';
  if (r.includes('project manager')) return 'project_manager';
  if (r.includes('team leader') || r.includes('team lead') || r === 'lead') return 'team_leader';
  if (r.includes('manager')) return 'manager';
  if (r === 'employee' || r === 'staff' || r === 'developer' || r === 'member') return 'employee';
  return 'custom';
}

// Declarative Widget Catalog — Single Source of Truth for Dashboard Engine
// Every widget maps STRICTLY to its real Role & Permission Management key.
const WIDGET_CATALOG = [
  // Employee / Personal Tasks
  { id: 'my_tasks_kpis', title: 'My Task Overview', type: 'kpi_group', module: 'my_tasks', roles: ['employee', 'team_leader', 'manager', 'project_manager', 'admin', 'hr', 'finance', 'sales', 'marketing', 'custom'] },
  { id: 'task_status_chart', title: 'Task Status Distribution', type: 'chart_pie', module: 'my_tasks', roles: ['employee', 'team_leader', 'manager', 'project_manager', 'admin', 'custom'] },
  { id: 'task_progress_bars', title: 'Work & Subtask Progress', type: 'progress', module: 'my_tasks', roles: ['employee', 'team_leader', 'manager', 'project_manager', 'custom'] },
  { id: 'upcoming_deadlines', title: 'Upcoming Deadlines', type: 'list', module: 'my_tasks', roles: ['employee', 'team_leader', 'manager', 'project_manager', 'admin', 'custom'] },
  { id: 'recent_tasks', title: 'Recent Tasks', type: 'list', module: 'my_tasks', roles: ['employee', 'team_leader', 'manager', 'project_manager', 'admin', 'custom'] },

  // Team / Manager / Project
  { id: 'team_kpis', title: 'Team & Operations KPIs', type: 'kpi_group', module: 'tasks', roles: ['admin', 'manager', 'team_leader', 'project_manager', 'custom'] },
  { id: 'pending_reviews', title: 'Pending Reviews & Approvals', type: 'list', module: 'tasks', roles: ['admin', 'manager', 'team_leader', 'project_manager'] },
  { id: 'team_workload_chart', title: 'Team Workload & Performance', type: 'chart_bar', module: 'tasks', roles: ['admin', 'manager', 'team_leader', 'project_manager'] },
  { id: 'projects_kpis', title: 'Project Overview', type: 'kpi_group', module: 'projects', roles: ['admin', 'manager', 'project_manager', 'team_leader', 'custom'] },
  { id: 'projects_progress', title: 'Active Projects Progress', type: 'progress', module: 'projects', roles: ['admin', 'manager', 'project_manager', 'employee', 'custom'] },

  // HR / Organization
  { id: 'hr_kpis', title: 'Workforce & HR KPIs', type: 'kpi_group', module: 'hrms', roles: ['admin', 'hr', 'manager'] },
  { id: 'department_chart', title: 'Department Distribution', type: 'chart_bar', module: 'employees', roles: ['admin', 'hr', 'manager'] },
  { id: 'hr_recent_hires', title: 'Recent Joiners', type: 'list', module: 'org_new_hires', roles: ['admin', 'hr'] },

  // Finance
  { id: 'finance_kpis', title: 'Financial Overview', type: 'kpi_group', module: 'finance', roles: ['admin', 'finance'] },
  { id: 'finance_chart', title: 'Revenue vs Expenses', type: 'chart_bar', module: 'finance', roles: ['admin', 'finance'] },
  { id: 'invoice_status_chart', title: 'Invoice Status Breakdown', type: 'chart_pie', module: 'invoices', roles: ['admin', 'finance'] },
  { id: 'recent_invoices', title: 'Recent Invoices & Payments', type: 'list', module: 'invoices', roles: ['admin', 'finance'] },

  // Sales & Marketing
  { id: 'sales_kpis', title: 'Sales & Pipeline KPIs', type: 'kpi_group', module: 'crm_leads', roles: ['admin', 'sales', 'marketing', 'manager'] },
  { id: 'sales_pipeline_chart', title: 'Lead Conversion & Status', type: 'chart_bar', module: 'crm_leads', roles: ['admin', 'sales', 'marketing', 'manager'] },
  { id: 'recent_leads', title: 'Recent Leads', type: 'list', module: 'crm_leads', roles: ['admin', 'sales', 'marketing'] },

  // Shared Organization Widgets (strictly gated by their real keys)
  { id: 'quick_actions', title: 'Quick Actions', type: 'actions', module: 'dashboard', roles: ['admin', 'manager', 'team_leader', 'employee', 'hr', 'finance', 'sales', 'marketing', 'project_manager', 'custom'] },
  { id: 'announcements', title: 'Announcements', type: 'list', module: 'org_announcements', roles: ['admin', 'manager', 'team_leader', 'employee', 'hr', 'finance', 'sales', 'marketing', 'project_manager', 'custom'] },
  { id: 'notifications', title: 'Smart Notifications', type: 'list', module: 'dashboard', roles: ['admin', 'manager', 'team_leader', 'employee', 'hr', 'finance', 'sales', 'marketing', 'project_manager', 'custom'] },
  { id: 'recent_activities', title: 'Recent Activities', type: 'activity', module: 'dashboard', roles: ['admin', 'manager', 'team_leader', 'hr', 'finance', 'sales', 'marketing', 'project_manager', 'custom'] },
];

const DEFAULT_ROLE_LAYOUTS = {
  employee: ['quick_actions', 'my_tasks_kpis', 'task_status_chart', 'task_progress_bars', 'upcoming_deadlines', 'recent_tasks', 'announcements', 'notifications'],
  team_leader: ['quick_actions', 'team_kpis', 'task_status_chart', 'team_workload_chart', 'pending_reviews', 'upcoming_deadlines', 'projects_progress', 'announcements', 'notifications'],
  manager: ['quick_actions', 'team_kpis', 'projects_kpis', 'team_workload_chart', 'task_status_chart', 'pending_reviews', 'projects_progress', 'department_chart', 'recent_activities', 'announcements'],
  project_manager: ['quick_actions', 'projects_kpis', 'team_kpis', 'projects_progress', 'task_status_chart', 'team_workload_chart', 'pending_reviews', 'upcoming_deadlines', 'recent_activities'],
  hr: ['quick_actions', 'hr_kpis', 'department_chart', 'hr_recent_hires', 'recent_activities', 'announcements', 'notifications'],
  finance: ['quick_actions', 'finance_kpis', 'finance_chart', 'invoice_status_chart', 'recent_invoices', 'recent_activities', 'announcements', 'notifications'],
  sales: ['quick_actions', 'sales_kpis', 'sales_pipeline_chart', 'recent_leads', 'recent_activities', 'announcements', 'notifications'],
  marketing: ['quick_actions', 'sales_kpis', 'sales_pipeline_chart', 'recent_leads', 'recent_activities', 'announcements', 'notifications'],
  admin: ['quick_actions', 'team_kpis', 'projects_kpis', 'hr_kpis', 'finance_kpis', 'sales_kpis', 'team_workload_chart', 'department_chart', 'finance_chart', 'pending_reviews', 'recent_activities', 'announcements'],
  custom: ['quick_actions', 'my_tasks_kpis', 'task_status_chart', 'projects_progress', 'upcoming_deadlines', 'announcements', 'notifications', 'recent_activities'],
};

// STRICT permission check: NO automatic grants, NO role-name escalation, NO cross-module aliases.
function canUserViewWidget(user, widget) {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;
  return hasPermission(user, widget.module, 'view');
}

// =========================================================================
// IDEMPOTENT CONFIG TABLES
// =========================================================================

let configTablesReady = false;
async function ensureConfigTables() {
  if (configTablesReady) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS dashboard_role_configs (
      role_key VARCHAR(80) PRIMARY KEY,
      widget_order JSONB DEFAULT '[]'::jsonb,
      hidden_widgets JSONB DEFAULT '[]'::jsonb,
      default_range VARCHAR(20) DEFAULT 'month',
      updated_by_id INT,
      updated_by_name VARCHAR(150),
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS dashboard_user_prefs (
      user_id INT PRIMARY KEY,
      widget_order JSONB DEFAULT '[]'::jsonb,
      hidden_widgets JSONB DEFAULT '[]'::jsonb,
      default_range VARCHAR(20) DEFAULT 'month',
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);
  configTablesReady = true;
}

async function safeQuery(sql, params = []) {
  try {
    const r = await db.query(sql, params);
    return r.rows;
  } catch (_) {
    return [];
  }
}

function getDateFilterStart(range) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (String(range || 'month').toLowerCase()) {
    case 'today':
      return d;
    case 'week':
      d.setDate(d.getDate() - 7);
      return d;
    case 'quarter':
      d.setMonth(d.getMonth() - 3);
      return d;
    case 'year':
      d.setFullYear(d.getFullYear() - 1);
      return d;
    case 'all':
      return null;
    case 'month':
    default:
      d.setDate(d.getDate() - 30);
      return d;
  }
}

function timeAgo(ts) {
  if (!ts) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

async function getEffectiveConfig(user) {
  await ensureConfigTables();
  const roleKey = resolveDashboardRoleKey(user);

  const [roleCfgRes, userPrefRes] = await Promise.all([
    db.query('SELECT * FROM dashboard_role_configs WHERE role_key = $1', [roleKey]),
    db.query('SELECT * FROM dashboard_user_prefs WHERE user_id = $1', [user.id]),
  ]);

  const roleCfg = roleCfgRes.rows[0] || null;
  const userPref = userPrefRes.rows[0] || null;

  // All widgets permitted for this user (permissions strictly win over customization)
  const permittedWidgets = WIDGET_CATALOG.filter((w) => canUserViewWidget(user, w));
  const permittedSet = new Set(permittedWidgets.map((w) => w.id));

  const fallbackOrder = DEFAULT_ROLE_LAYOUTS[roleKey] || DEFAULT_ROLE_LAYOUTS.custom;
  const roleOrder = Array.isArray(roleCfg?.widget_order) && roleCfg.widget_order.length > 0
    ? roleCfg.widget_order
    : fallbackOrder;
  const roleHidden = Array.isArray(roleCfg?.hidden_widgets) ? roleCfg.hidden_widgets : [];

  const userOrder = Array.isArray(userPref?.widget_order) && userPref.widget_order.length > 0
    ? userPref.widget_order
    : roleOrder;
  const userHidden = Array.isArray(userPref?.hidden_widgets)
    ? userPref.hidden_widgets
    : roleHidden;

  // Merge ordering while keeping only permitted widgets & avoiding duplicates
  const seen = new Set();
  const orderedIds = [];
  for (const id of [...userOrder, ...roleOrder, ...permittedWidgets.map((w) => w.id)]) {
    if (permittedSet.has(id) && !seen.has(id)) {
      seen.add(id);
      orderedIds.push(id);
    }
  }

  return {
    roleKey,
    roleLabel: ROLE_LABELS[roleKey] || user.role || 'Team Member',
    defaultRange: userPref?.default_range || roleCfg?.default_range || 'month',
    orderedIds,
    hiddenIds: userHidden.filter((id) => permittedSet.has(id)),
    hasCustomPrefs: Boolean(userPref),
    permittedWidgets,
    roleConfig: {
      widget_order: roleOrder,
      hidden_widgets: roleHidden,
      default_range: roleCfg?.default_range || 'month',
    },
  };
}

// =========================================================================
// ROUTES
// =========================================================================

// GET /api/dashboard/config
router.get('/config', async (req, res) => {
  try {
    const config = await getEffectiveConfig(req.user);
    res.json(config);
  } catch (err) {
    logger.error('Error loading dashboard config', { error: err.message });
    res.status(500).json({ error: 'Failed to load dashboard configuration' });
  }
});

// PUT /api/dashboard/preferences — save individual user layout
router.put('/preferences', async (req, res) => {
  try {
    await ensureConfigTables();
    const { widget_order = [], hidden_widgets = [], default_range = 'month' } = req.body;
    const validIds = new Set(WIDGET_CATALOG.filter((w) => canUserViewWidget(req.user, w)).map((w) => w.id));
    const cleanOrder = Array.isArray(widget_order) ? widget_order.filter((id) => validIds.has(id)) : [];
    const cleanHidden = Array.isArray(hidden_widgets) ? hidden_widgets.filter((id) => validIds.has(id)) : [];

    await db.query(
      `INSERT INTO dashboard_user_prefs (user_id, widget_order, hidden_widgets, default_range, updated_at)
       VALUES ($1, $2::jsonb, $3::jsonb, $4, CURRENT_TIMESTAMP)
       ON CONFLICT (user_id) DO UPDATE
       SET widget_order = EXCLUDED.widget_order,
           hidden_widgets = EXCLUDED.hidden_widgets,
           default_range = EXCLUDED.default_range,
           updated_at = CURRENT_TIMESTAMP`,
      [req.user.id, JSON.stringify(cleanOrder), JSON.stringify(cleanHidden), String(default_range || 'month')]
    );
    res.json({ success: true, config: await getEffectiveConfig(req.user) });
  } catch (err) {
    logger.error('Error saving dashboard preferences', { error: err.message });
    res.status(500).json({ error: 'Failed to save dashboard preferences' });
  }
});

// DELETE /api/dashboard/preferences — reset to role default
router.delete('/preferences', async (req, res) => {
  try {
    await ensureConfigTables();
    await db.query('DELETE FROM dashboard_user_prefs WHERE user_id = $1', [req.user.id]);
    res.json({ success: true, config: await getEffectiveConfig(req.user) });
  } catch (err) {
    logger.error('Error resetting dashboard preferences', { error: err.message });
    res.status(500).json({ error: 'Failed to reset dashboard preferences' });
  }
});

// GET /api/dashboard/role-configs — Super Admin or explicit users_roles:edit permission
router.get('/role-configs', async (req, res) => {
  try {
    if (!isSuperAdmin(req.user) && !hasPermission(req.user, 'users_roles', 'view')) {
      return res.status(403).json({ error: 'Role management permission required' });
    }
    await ensureConfigTables();
    const { rows } = await db.query('SELECT * FROM dashboard_role_configs');
    res.json({
      roles: Object.entries(ROLE_LABELS)
        .filter(([k]) => k !== 'super_admin')
        .map(([key, label]) => ({
          key,
          label,
          defaultLayout: DEFAULT_ROLE_LAYOUTS[key] || DEFAULT_ROLE_LAYOUTS.custom,
          saved: rows.find((r) => r.role_key === key) || null,
        })),
      catalog: WIDGET_CATALOG,
    });
  } catch (err) {
    logger.error('Error fetching role dashboard configs', { error: err.message });
    res.status(500).json({ error: 'Failed to load role configurations' });
  }
});

// PUT /api/dashboard/role-configs/:roleKey — Super Admin or explicit users_roles:edit permission
router.put('/role-configs/:roleKey', async (req, res) => {
  try {
    if (!isSuperAdmin(req.user) && !hasPermission(req.user, 'users_roles', 'edit')) {
      return res.status(403).json({ error: 'Role management edit permission required' });
    }
    const roleKey = String(req.params.roleKey || '').toLowerCase();
    if (roleKey === 'super_admin') {
      return res.status(403).json({ error: 'Super Admin dashboard configuration is protected.' });
    }
    await ensureConfigTables();
    const { widget_order = [], hidden_widgets = [], default_range = 'month' } = req.body;
    const validIds = new Set(WIDGET_CATALOG.map((w) => w.id));
    const cleanOrder = Array.isArray(widget_order) ? widget_order.filter((id) => validIds.has(id)) : [];
    const cleanHidden = Array.isArray(hidden_widgets) ? hidden_widgets.filter((id) => validIds.has(id)) : [];

    const { rows } = await db.query(
      `INSERT INTO dashboard_role_configs (role_key, widget_order, hidden_widgets, default_range, updated_by_id, updated_by_name, updated_at)
       VALUES ($1, $2::jsonb, $3::jsonb, $4, $5, $6, CURRENT_TIMESTAMP)
       ON CONFLICT (role_key) DO UPDATE
       SET widget_order = EXCLUDED.widget_order,
           hidden_widgets = EXCLUDED.hidden_widgets,
           default_range = EXCLUDED.default_range,
           updated_by_id = EXCLUDED.updated_by_id,
           updated_by_name = EXCLUDED.updated_by_name,
           updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [roleKey, JSON.stringify(cleanOrder), JSON.stringify(cleanHidden), String(default_range || 'month'), req.user.id, req.user.name]
    );
    res.json({ success: true, config: rows[0] });
  } catch (err) {
    logger.error('Error saving role dashboard config', { error: err.message });
    res.status(500).json({ error: 'Failed to save role configuration' });
  }
});

// GET /api/dashboard/data?range=month — Permission-filtered live PostgreSQL payload
router.get('/data', async (req, res) => {
  try {
    const config = await getEffectiveConfig(req.user);
    const range = String(req.query.range || config.defaultRange || 'month').toLowerCase();
    const startDate = getDateFilterStart(range);
    const tenantId = Number(req.user.tenant_id || 1);
    const uid = Number(req.user.id);
    const uname = String(req.user.name || '').toLowerCase();
    const uDept = req.user.department ? String(req.user.department).trim() : null;
    const todayStr = new Date().toISOString().slice(0, 10);

    const allowed = new Set(config.permittedWidgets.map((w) => w.id));
    const inRange = (ts) => !startDate || !ts || new Date(ts) >= startDate;

    const payload = {
      user: {
        id: uid,
        name: req.user.name,
        email: req.user.email,
        role: req.user.role,
        department: uDept,
        avatar_img: req.user.avatar_img || null,
        designation: req.user.designation || req.user.role,
      },
      roleKey: config.roleKey,
      roleLabel: config.roleLabel,
      range,
      config,
      widgets: {},
    };

    // --- 1. MY TASKS (always available for authenticated user) ---
    if (allowed.has('my_tasks_kpis') || allowed.has('task_status_chart') || allowed.has('recent_tasks') || allowed.has('upcoming_deadlines') || allowed.has('task_progress_bars')) {
      const arrId = JSON.stringify([{ id: uid }]);
      const arrName = JSON.stringify([{ name: req.user.name }]);
      const myTasks = await safeQuery(
        `SELECT t.id, t.task_code, t.title, t.project_name, t.priority, t.status, t.progress,
                t.due_date, t.actual_hours, t.estimated_hours, t.created_at, t.updated_at,
                (SELECT COUNT(*)::int FROM tasks s WHERE s.parent_task_id = t.id AND NOT COALESCE(s.is_archived, FALSE)) AS subtask_count,
                (SELECT COUNT(*)::int FROM tasks s WHERE s.parent_task_id = t.id AND NOT COALESCE(s.is_archived, FALSE) AND UPPER(s.status) = 'COMPLETED') AS subtask_completed_count
         FROM tasks t
         WHERE t.tenant_id = $1 AND NOT COALESCE(t.is_archived, FALSE) AND t.parent_task_id IS NULL
           AND (
             t.assignee_id = $2
             OR LOWER(COALESCE(t.assignee_name, '')) = $3
             OR COALESCE(t.assignees, '[]'::jsonb) @> $4::jsonb
             OR COALESCE(t.assignees, '[]'::jsonb) @> $5::jsonb
             OR EXISTS (SELECT 1 FROM tasks st WHERE st.parent_task_id = t.id AND st.assignee_id = $2)
             OR EXISTS (SELECT 1 FROM task_checklist_items ci WHERE ci.task_id = t.id AND ci.assignee_id = $2)
           )
         ORDER BY t.updated_at DESC NULLS LAST, t.id DESC`,
        [tenantId, uid, uname, arrId, arrName]
      );

      const rangedTasks = myTasks.filter((t) => inRange(t.updated_at || t.created_at));
      const todo = rangedTasks.filter((t) => ['TO DO', 'OPEN'].includes(String(t.status || '').toUpperCase())).length;
      const inProgress = rangedTasks.filter((t) => String(t.status || '').toUpperCase() === 'IN PROGRESS').length;
      const inReview = rangedTasks.filter((t) => ['IN REVIEW', 'UNDER REVIEW'].includes(String(t.status || '').toUpperCase())).length;
      const rejected = rangedTasks.filter((t) => String(t.status || '').toUpperCase() === 'REJECTED').length;
      const completed = rangedTasks.filter((t) => String(t.status || '').toUpperCase() === 'COMPLETED').length;
      const overdue = myTasks.filter((t) => {
        const s = String(t.status || '').toUpperCase();
        return s !== 'COMPLETED' && s !== 'CANCELLED' && t.due_date && String(t.due_date).slice(0, 10) < todayStr;
      }).length;

      const chkRows = await safeQuery(
        `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_completed = TRUE)::int AS done
         FROM task_checklist_items WHERE tenant_id = $1 AND assignee_id = $2`,
        [tenantId, uid]
      );

      const subTotal = myTasks.reduce((a, t) => a + Number(t.subtask_count || 0), 0);
      const subDone = myTasks.reduce((a, t) => a + Number(t.subtask_completed_count || 0), 0);

      payload.widgets.myTasks = {
        total: rangedTasks.length,
        todo,
        inProgress,
        inReview,
        rejected,
        completed,
        overdue,
        completionPct: rangedTasks.length > 0 ? Math.round((completed / rangedTasks.length) * 100) : 0,
        statusChart: [
          { name: 'To Do', value: todo, color: '#2563eb' },
          { name: 'In Progress', value: inProgress, color: '#7157DB' },
          { name: 'In Review', value: inReview, color: '#E9A23B' },
          { name: 'Completed', value: completed, color: '#16A58A' },
          { name: 'Rejected', value: rejected, color: '#DC4545' },
        ].filter((x) => x.value > 0),
        progressBars: [
          { label: 'Task Completion', done: completed, total: rangedTasks.length, pct: rangedTasks.length > 0 ? Math.round((completed / rangedTasks.length) * 100) : 0 },
          { label: 'Subtasks Completed', done: subDone, total: subTotal, pct: subTotal > 0 ? Math.round((subDone / subTotal) * 100) : 0 },
          { label: 'Checklist Items', done: chkRows[0]?.done || 0, total: chkRows[0]?.total || 0, pct: (chkRows[0]?.total || 0) > 0 ? Math.round(((chkRows[0]?.done || 0) / chkRows[0].total) * 100) : 0 },
        ],
        recent: myTasks.slice(0, 6),
        deadlines: myTasks
          .filter((t) => t.due_date && String(t.status || '').toUpperCase() !== 'COMPLETED')
          .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))
          .slice(0, 6),
      };
    }

    // --- 2. TEAM / TASKS ---
    if (allowed.has('team_kpis') || allowed.has('pending_reviews') || allowed.has('team_workload_chart')) {
      const allTasks = await safeQuery(
        `SELECT id, task_code, title, project_name, status, priority, progress, department,
                assignee_id, assignee_name, reviewer_id, due_date, created_at, updated_at
         FROM tasks WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE) AND parent_task_id IS NULL
         ORDER BY updated_at DESC NULLS LAST, id DESC`,
        [tenantId]
      );
      const isScoped = (config.roleKey === 'manager' || config.roleKey === 'team_leader') && uDept;
      const scoped = isScoped
        ? allTasks.filter((t) => String(t.department || '').toLowerCase() === uDept.toLowerCase() || Number(t.reviewer_id) === uid || Number(t.assignee_id) === uid)
        : allTasks;

      const wMap = new Map();
      for (const t of scoped) {
        const name = t.assignee_name || 'Unassigned';
        if (!wMap.has(name)) wMap.set(name, { name, active: 0, completed: 0, total: 0 });
        const row = wMap.get(name);
        row.total += 1;
        if (String(t.status || '').toUpperCase() === 'COMPLETED') row.completed += 1;
        else row.active += 1;
      }

      const inReview = scoped.filter((t) => ['IN REVIEW', 'UNDER REVIEW'].includes(String(t.status || '').toUpperCase()));
      const completed = scoped.filter((t) => String(t.status || '').toUpperCase() === 'COMPLETED').length;
      const overdue = scoped.filter((t) => {
        const s = String(t.status || '').toUpperCase();
        return s !== 'COMPLETED' && s !== 'CANCELLED' && t.due_date && String(t.due_date).slice(0, 10) < todayStr;
      }).length;

      payload.widgets.team = {
        totalTasks: scoped.length,
        completed,
        pending: scoped.length - completed,
        overdue,
        inReviewCount: inReview.length,
        pendingReviews: inReview.slice(0, 6),
        workloadChart: Array.from(wMap.values()).sort((a, b) => b.total - a.total).slice(0, 7),
        statusChart: [
          { name: 'To Do', value: scoped.filter((t) => ['TO DO', 'OPEN'].includes(String(t.status || '').toUpperCase())).length, color: '#2563eb' },
          { name: 'In Progress', value: scoped.filter((t) => String(t.status || '').toUpperCase() === 'IN PROGRESS').length, color: '#7157DB' },
          { name: 'In Review', value: inReview.length, color: '#E9A23B' },
          { name: 'Completed', value: completed, color: '#16A58A' },
        ].filter((x) => x.value > 0),
      };
    }

    // --- 3. PROJECTS ---
    if (allowed.has('projects_kpis') || allowed.has('projects_progress')) {
      const projects = await safeQuery('SELECT id, title, client_name, status, progress, due_date FROM projects ORDER BY id DESC');
      const active = projects.filter((p) => !['completed', 'canceled', 'cancelled'].includes(String(p.status || '').toLowerCase())).length;
      const completed = projects.filter((p) => String(p.status || '').toLowerCase() === 'completed').length;
      const delayed = projects.filter((p) => String(p.status || '').toLowerCase() !== 'completed' && p.due_date && String(p.due_date).slice(0, 10) < todayStr).length;
      payload.widgets.projects = {
        total: projects.length,
        active,
        completed,
        delayed,
        list: projects.slice(0, 6),
      };
    }

    // --- 4. HR / EMPLOYEES ---
    if (allowed.has('hr_kpis') || allowed.has('department_chart') || allowed.has('hr_recent_hires')) {
      const [employees, leaves] = await Promise.all([
        safeQuery('SELECT id, employee_id, name, designation, department, status, joining_date, avatar_img FROM employees ORDER BY id DESC'),
        safeQuery('SELECT status FROM leave_requests'),
      ]);
      const active = employees.filter((e) => !['inactive', 'terminated', 'resigned'].includes(String(e.status || 'Active').toLowerCase())).length;
      const deptMap = new Map();
      for (const e of employees) {
        const d = e.department || 'Unassigned';
        deptMap.set(d, (deptMap.get(d) || 0) + 1);
      }
      payload.widgets.hr = {
        totalEmployees: employees.length,
        activeEmployees: active,
        inactiveEmployees: employees.length - active,
        departmentsCount: deptMap.size,
        pendingLeaves: leaves.filter((l) => String(l.status || '').toLowerCase() === 'pending').length,
        departmentChart: Array.from(deptMap.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
        recentHires: employees.slice(0, 5),
      };
    }

    // --- 5. FINANCE & INVOICES (strictly separated) ---
    const canSeeFinance = allowed.has('finance_kpis') || allowed.has('finance_chart');
    const canSeeInvoices = allowed.has('invoice_status_chart') || allowed.has('recent_invoices');
    if (canSeeFinance || canSeeInvoices) {
      const finData = {};
      if (canSeeFinance) {
        const [payments, expenses, invTotals] = await Promise.all([
          safeQuery('SELECT amount, status FROM payments'),
          safeQuery('SELECT amount, status FROM expenses'),
          safeQuery("SELECT amount, status FROM invoices WHERE COALESCE(doc_type, 'invoice') = 'invoice'"),
        ]);
        const revenue = payments.filter((p) => ['success', 'cleared', 'paid', 'completed'].includes(String(p.status || '').toLowerCase())).reduce((s, p) => s + Number(p.amount || 0), 0);
        const pendingPayments = payments.filter((p) => String(p.status || '').toLowerCase() === 'pending').reduce((s, p) => s + Number(p.amount || 0), 0);
        const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
        const outstanding = invTotals.filter((i) => !['paid', 'cancelled'].includes(String(i.status || '').toLowerCase())).reduce((s, i) => s + Number(i.amount || 0), 0);
        finData.totalRevenue = revenue;
        finData.totalExpenses = totalExpenses;
        finData.netProfit = revenue - totalExpenses;
        finData.pendingPayments = pendingPayments;
        finData.outstandingInvoices = outstanding;
        finData.comparisonChart = [
          { name: 'Revenue', amount: revenue },
          { name: 'Expenses', amount: totalExpenses },
          { name: 'Outstanding', amount: outstanding },
          { name: 'Pending', amount: pendingPayments },
        ];
      }
      if (canSeeInvoices) {
        const invoices = await safeQuery("SELECT id, invoice_number, client_name, amount, status, created_at FROM invoices WHERE COALESCE(doc_type, 'invoice') = 'invoice' ORDER BY id DESC");
        const invPaid = invoices.filter((i) => String(i.status || '').toLowerCase() === 'paid').length;
        const invPending = invoices.filter((i) => ['pending', 'sent', 'draft', 'unpaid'].includes(String(i.status || '').toLowerCase())).length;
        const invOverdue = invoices.filter((i) => String(i.status || '').toLowerCase() === 'overdue').length;
        finData.invoiceStatusChart = [
          { name: 'Paid', value: invPaid, color: '#16A58A' },
          { name: 'Pending', value: invPending, color: '#E9A23B' },
          { name: 'Overdue', value: invOverdue, color: '#DC4545' },
        ].filter((x) => x.value > 0);
        finData.recentInvoices = invoices.slice(0, 6);
      }
      payload.widgets.finance = finData;
    }

    // --- 6. SALES & MARKETING ---
    if (allowed.has('sales_kpis') || allowed.has('sales_pipeline_chart') || allowed.has('recent_leads')) {
      const leads = await safeQuery('SELECT id, name, company, status, value, source, created_at FROM crm_leads ORDER BY id DESC');
      const statusMap = new Map();
      for (const l of leads) {
        const s = l.status || 'New';
        statusMap.set(s, (statusMap.get(s) || 0) + 1);
      }
      payload.widgets.sales = {
        totalLeads: leads.length,
        activeDeals: leads.filter((l) => !['won', 'lost', 'converted'].includes(String(l.status || '').toLowerCase())).length,
        converted: leads.filter((l) => ['won', 'converted'].includes(String(l.status || '').toLowerCase())).length,
        pipelineValue: leads.reduce((s, l) => s + Number(l.value || 0), 0),
        statusChart: Array.from(statusMap.entries()).map(([name, count]) => ({ name, count })),
        recentLeads: leads.slice(0, 5),
      };
    }

    // --- 7. ANNOUNCEMENTS, NOTIFICATIONS, ACTIVITIES (STRICTLY PERMISSION-SCOPED) ---
    if (allowed.has('announcements')) {
      payload.widgets.announcements = await safeQuery(
        'SELECT id, title, category, priority, is_pinned, created_by_name, created_at FROM announcements ORDER BY is_pinned DESC, created_at DESC LIMIT 4'
      );
    }

    if (allowed.has('notifications')) {
      payload.widgets.notifications = await safeQuery(
        'SELECT id, title, message, link, is_read, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 6',
        [uid]
      );
    }

    if (allowed.has('recent_activities')) {
      // Non-Super-Admins only see their own audit activity (never leak global admin/finance/HR logs)
      const activities = isSuperAdmin(req.user)
        ? await safeQuery('SELECT id, actor_name, action, entity_type, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 8')
        : await safeQuery(
            'SELECT id, actor_name, action, entity_type, created_at FROM audit_logs WHERE actor_id = $1 OR LOWER(COALESCE(actor_name, \'\')) = $2 ORDER BY created_at DESC LIMIT 8',
            [uid, uname]
          );
      payload.widgets.activities = activities.map((a) => ({
        id: a.id,
        actor: a.actor_name || 'System',
        description: `${String(a.action || 'updated').replace(/_/g, ' ').toLowerCase()} (${a.entity_type || 'workspace'})`,
        time: timeAgo(a.created_at),
      }));
    }

    // Quick Actions STRICTLY filtered by exact module view/create permissions (NO role-name bypasses)
    const quickActions = [];
    if (hasPermission(req.user, 'my_tasks', 'view')) quickActions.push({ label: 'My Tasks', href: '/tasks?scope=mine&view=list', icon: 'tasks' });
    if (hasPermission(req.user, 'projects', 'view')) quickActions.push({ label: 'Projects', href: '/projects', icon: 'projects' });
    if (hasPermission(req.user, 'tasks', 'create')) quickActions.push({ label: 'Assign Task', href: '/team/assign-task', icon: 'plus' });
    if (hasPermission(req.user, 'org_employee_tree', 'view')) quickActions.push({ label: 'Employee Tree', href: '/organization?tab=employee-tree', icon: 'org' });
    if (hasPermission(req.user, 'invoices', 'view')) quickActions.push({ label: 'Invoices', href: '/invoices', icon: 'finance' });
    if (hasPermission(req.user, 'crm_leads', 'view')) quickActions.push({ label: 'Leads', href: '/crm/leads', icon: 'sales' });
    if (hasPermission(req.user, 'org_announcements', 'view')) quickActions.push({ label: 'Announcements', href: '/organization?tab=announcements', icon: 'bell' });
    payload.widgets.quickActions = quickActions.slice(0, 6);

    res.json(payload);
  } catch (err) {
    logger.error('Error in GET /api/dashboard/data', { error: err.message });
    res.status(500).json({ error: 'Failed to load dashboard data' });
  }
});

module.exports = router;
module.exports._helpers = { resolveDashboardRoleKey, canUserViewWidget, WIDGET_CATALOG, DEFAULT_ROLE_LAYOUTS };
