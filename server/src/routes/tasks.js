const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate, isAdmin, isSuperAdmin, hasPermission } = require('../middleware/auth');
const { nextSequence } = require('../lib/sequences');
const { createNotification } = require('../lib/notify');
const logger = require('../lib/logger');

function getTenantId(req) {
  return Number(req.user?.tenant_id || 1);
}

async function logActivity(taskId, user, action, details, metadata = {}) {
  try {
    await db.query(
      `INSERT INTO task_activity_logs (tenant_id, task_id, user_id, actor_name, action, details, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [
        Number(user?.tenant_id || 1),
        taskId,
        user?.id || null,
        user?.name || 'System',
        action,
        details || '',
        JSON.stringify(metadata || {}),
      ]
    );
  } catch (err) {
    logger.warn('Failed to record task activity log', { taskId, action, error: err.message });
  }
}

function normalizeStatusKey(status) {
  if (!status) return 'OPEN';
  const s = String(status).trim().toUpperCase();
  if (s === 'PENDING') return 'OPEN';
  if (s === 'NOT STARTED') return 'TO DO';
  return s;
}

function normalizePriorityKey(priority) {
  if (!priority) return 'NORMAL';
  const p = String(priority).trim().toUpperCase();
  if (p === 'MEDIUM') return 'NORMAL';
  return p;
}

const MAX_SUBTASK_DEPTH = 3;

const WORKFLOW_TRANSITIONS = {
  start_task: {
    from: ['TO DO', 'OPEN'],
    to: 'IN PROGRESS',
    role: 'assignee',
    label: 'Start Task',
  },
  submit_for_review: {
    from: ['IN PROGRESS'],
    to: 'IN REVIEW',
    role: 'assignee',
    label: 'Submit for Review',
  },
  resume_work: {
    from: ['CHANGES REQUESTED'],
    to: 'IN PROGRESS',
    role: 'assignee',
    label: 'Continue Work',
  },
  resubmit: {
    from: ['IN PROGRESS', 'CHANGES REQUESTED'],
    to: 'IN REVIEW',
    role: 'assignee',
    label: 'Resubmit for Review',
  },
  request_changes: {
    from: ['IN REVIEW', 'UNDER REVIEW'],
    to: 'CHANGES REQUESTED',
    role: 'reviewer',
    label: 'Request Changes',
    requiresComment: true,
  },
  approve: {
    from: ['IN REVIEW', 'UNDER REVIEW'],
    to: 'COMPLETED',
    role: 'reviewer',
    label: 'Approve & Complete',
  },
  reject: {
    from: ['IN REVIEW', 'UNDER REVIEW'],
    to: 'REJECTED',
    role: 'reviewer',
    label: 'Reject Task',
    requiresComment: true,
  },
  reopen_rejected: {
    from: ['REJECTED'],
    to: 'IN PROGRESS',
    role: 'reviewer',
    label: 'Reopen Rejected Task',
    requiresComment: true,
  },
};

function isTaskAssignee(task, user) {
  if (!task || !user) return false;
  const uid = Number(user.id);
  if (Number(task.assignee_id) === uid) return true;
  if (task.assignee_name && user.name && String(task.assignee_name).toLowerCase() === String(user.name).toLowerCase()) return true;
  const arr = Array.isArray(task.assignees) ? task.assignees : [];
  return arr.some((a) => {
    if (!a) return false;
    if (Number(a.id) === uid) return true;
    if (a.name && user.name && String(a.name).toLowerCase() === String(user.name).toLowerCase()) return true;
    return false;
  });
}

function canTaskSetting(user, key, action = 'edit') {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;
  if (hasPermission(user, key, action)) return true;
  if (hasPermission(user, 'tasks_settings', action)) return true;
  return isAdmin(user) && key === 'tasks.settings.view';
}

function isAuthorizedReviewer(task, user) {
  if (!task || !user) return false;
  const uid = Number(user.id);
  if (isSuperAdmin(user)) return true;
  // Selected reviewer IS allowed to review/approve even if they are also an assigned employee on the same task
  if (task.reviewer_id && Number(task.reviewer_id) === uid) {
    return true;
  }
  if (!isAdmin(user)) return false;
  if (task.reviewer_id && Number(task.reviewer_id) !== uid) {
    return Number(task.created_by) === uid;
  }
  return true;
}

function getTaskPermissions(task, user) {
  const status = normalizeStatusKey(task.status);
  const admin = isAdmin(user);
  const assignee = isTaskAssignee(task, user);
  const reviewer = isAuthorizedReviewer(task, user);
  const isCompleted = status === 'COMPLETED';
  const isInReview = status === 'IN REVIEW' || status === 'UNDER REVIEW';
  return {
    can_edit_config: admin && (!isCompleted || isSuperAdmin(user)),
    can_manage_structure: admin && !isCompleted,
    can_start: (assignee || admin) && (status === 'TO DO' || status === 'OPEN'),
    can_submit: (assignee || admin) && status === 'IN PROGRESS',
    can_resume: (assignee || admin) && status === 'CHANGES REQUESTED',
    can_resubmit: (assignee || admin) && status === 'CHANGES REQUESTED',
    can_approve: reviewer && isInReview,
    can_request_changes: reviewer && isInReview,
    can_reject: reviewer && isInReview,
    can_reopen_rejected: reviewer && status === 'REJECTED',
    is_locked_for_employee: !admin && (isInReview || isCompleted || status === 'REJECTED'),
    is_reviewer: reviewer,
    is_assignee: assignee,
    is_admin: admin,
  };
}

function collectTaskAssigneeIds(task) {
  const ids = new Set();
  if (task.assignee_id) ids.add(Number(task.assignee_id));
  if (Array.isArray(task.assignees)) {
    for (const a of task.assignees) {
      if (a && a.id) ids.add(Number(a.id));
    }
  }
  return Array.from(ids).filter((n) => Number.isInteger(n) && n > 0);
}

async function notifyOnce({ userId, category = 'task', title, message = '', link = '/tasks' }) {
  if (!userId) return;
  try {
    const dup = await db.query(
      `SELECT 1 FROM notifications
       WHERE user_id = $1 AND title = $2 AND message = $3
         AND created_at > CURRENT_TIMESTAMP - INTERVAL '60 seconds'
       LIMIT 1`,
      [userId, title, message]
    );
    if (dup.rows.length > 0) return;
    await createNotification({ userId, category, title, message, link });
  } catch (err) {
    logger.warn('notifyOnce failed', { userId, title, error: err.message });
  }
}

async function fetchValidUsersMap(client, tenantId) {
  const { rows } = await client.query(
    `SELECT id, name, email, role, designation, department
     FROM users
     WHERE LOWER(COALESCE(status, 'Active')) <> 'inactive'`
  );
  const map = new Map();
  for (const r of rows) map.set(Number(r.id), r);
  return map;
}

function dedupeAssignees(list, validUsersMap) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const rawId = typeof item === 'object' && item !== null ? item.id : item;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0 || seen.has(id)) continue;
    const u = validUsersMap.get(id);
    if (!u) continue;
    seen.add(id);
    out.push({ id: u.id, name: u.name });
  }
  return out;
}

async function fetchChecklistsForTasks(taskIds, tenantId) {
  const byTask = new Map();
  if (!Array.isArray(taskIds) || taskIds.length === 0) return byTask;
  const cleanIds = taskIds.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (cleanIds.length === 0) return byTask;

  const [clRes, itemsRes] = await Promise.all([
    db.query(
      `SELECT * FROM task_checklists
       WHERE task_id = ANY($1::int[]) AND tenant_id = $2 AND NOT COALESCE(is_archived, FALSE)
       ORDER BY sort_order ASC, id ASC`,
      [cleanIds, tenantId]
    ),
    db.query(
      `SELECT * FROM task_checklist_items
       WHERE task_id = ANY($1::int[]) AND tenant_id = $2
       ORDER BY sort_order ASC, id ASC`,
      [cleanIds, tenantId]
    ),
  ]);

  const itemsByChecklist = new Map();
  for (const it of itemsRes.rows) {
    const cid = Number(it.checklist_id);
    if (!itemsByChecklist.has(cid)) itemsByChecklist.set(cid, []);
    itemsByChecklist.get(cid).push(it);
  }

  for (const cl of clRes.rows) {
    const tid = Number(cl.task_id);
    if (!byTask.has(tid)) byTask.set(tid, []);
    const items = itemsByChecklist.get(Number(cl.id)) || [];
    const completedCount = items.filter((i) => i.is_completed).length;
    byTask.get(tid).push({
      ...cl,
      items,
      total_items: items.length,
      completed_items: completedCount,
      progress: items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0,
    });
  }
  return byTask;
}

async function recalculateTaskProgress(client, taskId, tenantId) {
  const taskRes = await client.query(
    'SELECT id, status, parent_task_id FROM tasks WHERE id = $1 AND tenant_id = $2',
    [taskId, tenantId]
  );
  if (!taskRes.rows.length) return 0;
  const task = taskRes.rows[0];
  let progress = 0;

  if (normalizeStatusKey(task.status) === 'COMPLETED') {
    progress = 100;
  } else {
    const [clStats, subStats] = await Promise.all([
      client.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE is_completed = TRUE)::int AS done
         FROM task_checklist_items
         WHERE task_id = $1 AND tenant_id = $2`,
        [taskId, tenantId]
      ),
      client.query(
        `SELECT COUNT(*)::int AS total,
                COALESCE(AVG(progress), 0)::numeric(10,2) AS avg_prog
         FROM tasks
         WHERE parent_task_id = $1 AND tenant_id = $2
           AND NOT COALESCE(is_archived, FALSE) AND deleted_at IS NULL`,
        [taskId, tenantId]
      ),
    ]);

    const parts = [];
    if (clStats.rows[0].total > 0) {
      parts.push((clStats.rows[0].done / clStats.rows[0].total) * 100);
    }
    if (subStats.rows[0].total > 0) {
      parts.push(Number(subStats.rows[0].avg_prog));
    }
    progress = parts.length > 0
      ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length)
      : 0;
  }

  await client.query(
    'UPDATE tasks SET progress = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND tenant_id = $3',
    [progress, taskId, tenantId]
  );

  if (task.parent_task_id) {
    await recalculateTaskProgress(client, task.parent_task_id, tenantId);
  }
  return progress;
}

async function insertChecklistsForTask(client, { tenantId, taskId, checklists, validUsersMap, user }) {
  const legacyItems = [];
  if (!Array.isArray(checklists) || checklists.length === 0) return legacyItems;

  for (let cIdx = 0; cIdx < checklists.length; cIdx++) {
    const cl = checklists[cIdx];
    if (!cl) continue;
    const clTitle = String(cl.title || '').trim() || `Checklist ${cIdx + 1}`;
    const clDesc = String(cl.description || '').trim();
    const clRes = await client.query(
      `INSERT INTO task_checklists (tenant_id, task_id, title, description, sort_order, created_by, created_by_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [tenantId, taskId, clTitle, clDesc, cIdx, user.id || null, user.name || 'System']
    );
    const createdCl = clRes.rows[0];
    const items = Array.isArray(cl.items) ? cl.items : [];
    for (let iIdx = 0; iIdx < items.length; iIdx++) {
      const it = items[iIdx];
      const itemTitle = String(it?.title || it?.text || '').trim();
      if (!itemTitle) continue;
      const itemUser = it?.assignee_id ? validUsersMap.get(Number(it.assignee_id)) : null;
      const isDone = Boolean(it?.is_completed ?? it?.done ?? false);
      const dueDate = it?.due_date ? String(it.due_date).slice(0, 10) : null;
      const estHrs = Number(it?.estimated_hours || 0);
      const insItem = await client.query(
        `INSERT INTO task_checklist_items (
           tenant_id, checklist_id, task_id, title, description,
           assignee_id, assignee_name, due_date, estimated_hours,
           is_completed, completed_by, completed_by_name, completed_at,
           sort_order, created_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         RETURNING id`,
        [
          tenantId,
          createdCl.id,
          taskId,
          itemTitle,
          String(it?.description || '').trim(),
          itemUser ? itemUser.id : null,
          itemUser ? itemUser.name : null,
          dueDate || null,
          Number.isFinite(estHrs) && estHrs >= 0 ? estHrs : 0,
          isDone,
          isDone ? (user.id || null) : null,
          isDone ? (user.name || null) : null,
          isDone ? new Date().toISOString() : null,
          iIdx,
          user.id || null,
        ]
      );
      legacyItems.push({
        id: String(insItem.rows[0].id),
        text: itemTitle,
        done: isDone,
        checklist_title: clTitle,
        assignee_id: itemUser ? itemUser.id : null,
        assignee_name: itemUser ? itemUser.name : null,
        due_date: dueDate || null,
      });
    }
  }
  return legacyItems;
}

// GET /api/tasks/meta — statuses, labels, custom fields, templates, saved views, settings, quick counts
router.get('/meta', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const [statuses, labels, customFields, templates, savedViews, settings, counts] = await Promise.all([
      db.query('SELECT * FROM task_statuses WHERE tenant_id = $1 ORDER BY position ASC, id ASC', [tenantId]),
      db.query('SELECT * FROM task_labels WHERE tenant_id = $1 ORDER BY name ASC', [tenantId]),
      db.query('SELECT * FROM task_custom_fields WHERE tenant_id = $1 ORDER BY position ASC, id ASC', [tenantId]),
      db.query('SELECT * FROM task_templates WHERE tenant_id = $1 ORDER BY id ASC', [tenantId]),
      db.query(
        'SELECT * FROM task_saved_views WHERE tenant_id = $1 AND (user_id = $2 OR is_shared = TRUE) ORDER BY created_at DESC',
        [tenantId, req.user.id]
      ),
      db.query('SELECT * FROM task_settings WHERE tenant_id = $1 LIMIT 1', [tenantId]),
      db.query(
        `SELECT
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE))::int AS total,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(status) IN ('IN PROGRESS','UNDER REVIEW','TESTING'))::int AS in_progress,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(status) = 'COMPLETED')::int AS completed,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(status) NOT IN ('COMPLETED','CANCELLED') AND due_date < CURRENT_DATE)::int AS overdue,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND COALESCE(is_backlog, FALSE))::int AS backlog,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND recurrence_rule IS NOT NULL)::int AS recurring,
           COALESCE(SUM(estimated_hours) FILTER (WHERE NOT COALESCE(is_archived, FALSE)), 0)::numeric(10,2) AS total_estimated_hours,
           COALESCE(SUM(actual_hours) FILTER (WHERE NOT COALESCE(is_archived, FALSE)), 0)::numeric(10,2) AS total_actual_hours
         FROM tasks
         WHERE tenant_id = $1`,
        [tenantId]
      ),
    ]);

    res.json({
      statuses: statuses.rows,
      labels: labels.rows,
      customFields: customFields.rows,
      templates: templates.rows,
      savedViews: savedViews.rows,
      settings: settings.rows[0] || {
        require_approval_on_complete: false,
        auto_assign_enabled: false,
        notify_on_assign: true,
        notify_on_status_change: true,
        notify_on_comment: true,
        notify_on_overdue: true,
        default_priority: 'NORMAL',
        default_status: 'OPEN',
      },
      summary: counts.rows[0],
    });
  } catch (err) {
    logger.error('Error fetching task meta', { error: err.message });
    res.status(500).json({ error: 'Failed to load task metadata' });
  }
});

// GET /api/tasks/reports — real analytics aggregations
router.get('/reports', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const [byStatus, byPriority, byProject, byAssignee, totals] = await Promise.all([
      db.query(
        `SELECT UPPER(status) AS status, COUNT(*)::int AS count
         FROM tasks WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE)
         GROUP BY UPPER(status) ORDER BY count DESC`,
        [tenantId]
      ),
      db.query(
        `SELECT UPPER(priority) AS priority, COUNT(*)::int AS count
         FROM tasks WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE)
         GROUP BY UPPER(priority) ORDER BY count DESC`,
        [tenantId]
      ),
      db.query(
        `SELECT COALESCE(NULLIF(project_name, ''), 'Internal') AS project,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE UPPER(status) = 'COMPLETED')::int AS completed,
                COALESCE(SUM(estimated_hours), 0)::numeric(10,2) AS estimated_hours,
                COALESCE(SUM(actual_hours), 0)::numeric(10,2) AS actual_hours
         FROM tasks WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE)
         GROUP BY project ORDER BY total DESC LIMIT 12`,
        [tenantId]
      ),
      db.query(
        `SELECT COALESCE(NULLIF(assignee_name, ''), 'Unassigned') AS assignee,
                assignee_id,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE UPPER(status) NOT IN ('COMPLETED','CANCELLED'))::int AS active,
                COUNT(*) FILTER (WHERE UPPER(status) = 'COMPLETED')::int AS completed,
                COUNT(*) FILTER (WHERE UPPER(status) NOT IN ('COMPLETED','CANCELLED') AND due_date < CURRENT_DATE)::int AS overdue,
                COALESCE(SUM(estimated_hours), 0)::numeric(10,2) AS estimated_hours,
                COALESCE(SUM(actual_hours), 0)::numeric(10,2) AS actual_hours
         FROM tasks WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE)
         GROUP BY assignee, assignee_id ORDER BY active DESC, total DESC`,
        [tenantId]
      ),
      db.query(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE UPPER(status) = 'COMPLETED')::int AS completed,
           COUNT(*) FILTER (WHERE UPPER(status) NOT IN ('COMPLETED','CANCELLED') AND due_date < CURRENT_DATE)::int AS overdue,
           COALESCE(AVG(progress), 0)::numeric(5,1) AS avg_progress,
           COALESCE(SUM(estimated_hours), 0)::numeric(10,2) AS estimated_hours,
           COALESCE(SUM(actual_hours), 0)::numeric(10,2) AS actual_hours
         FROM tasks WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE)`,
        [tenantId]
      ),
    ]);

    res.json({
      totals: totals.rows[0],
      byStatus: byStatus.rows,
      byPriority: byPriority.rows,
      byProject: byProject.rows,
      byAssignee: byAssignee.rows,
    });
  } catch (err) {
    logger.error('Error generating task reports', { error: err.message });
    res.status(500).json({ error: 'Failed to generate task reports' });
  }
});

// GET /api/tasks/export/csv — CSV export
router.get('/export/csv', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const { rows } = await db.query(
      `SELECT task_code, title, project_name, status, priority, assignee_name, department,
              start_date, due_date, estimated_hours, actual_hours, progress, approval_state
       FROM tasks WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE)
       ORDER BY created_at DESC`,
      [tenantId]
    );
    const headers = [
      'Code', 'Title', 'Project', 'Status', 'Priority', 'Assignee', 'Department',
      'Start Date', 'Due Date', 'Est Hours', 'Actual Hours', 'Progress %', 'Approval',
    ];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push([
        r.task_code, r.title, r.project_name, r.status, r.priority, r.assignee_name,
        r.department, r.start_date ? String(r.start_date).slice(0, 10) : '',
        r.due_date ? String(r.due_date).slice(0, 10) : '',
        r.estimated_hours, r.actual_hours, r.progress, r.approval_state,
      ].map(esc).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="netsec-tasks.csv"');
    res.send(lines.join('\n'));
  } catch (err) {
    logger.error('Error exporting tasks CSV', { error: err.message });
    res.status(500).json({ error: 'Failed to export CSV' });
  }
});

// Config routes: statuses, labels, custom-fields, templates, saved-views, settings
router.get('/config/statuses', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const { rows } = await db.query(
      `SELECT s.*,
         (SELECT COUNT(*)::int FROM tasks t WHERE t.tenant_id = $1 AND UPPER(t.status) = UPPER(s.status_key) AND NOT COALESCE(t.is_archived, FALSE)) AS task_count
       FROM task_statuses s
       WHERE s.tenant_id = $1
       ORDER BY s.position ASC, s.id ASC`,
      [tenantId]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch statuses' });
  }
});

router.post('/config/statuses', authenticate, async (req, res) => {
  try {
    if (!canTaskSetting(req.user, 'tasks.status.create', 'create')) {
      return res.status(403).json({ error: 'Permission denied: cannot create custom statuses.' });
    }
    const tenantId = getTenantId(req);
    const { label, description = '', color = '#7157DB', category = 'active', is_closed = false, is_active = true } = req.body;
    if (!label || !String(label).trim()) return res.status(400).json({ error: 'Status name is required' });
    const cleanLabel = String(label).trim();
    const statusKey = cleanLabel.toUpperCase().replace(/\s+/g, ' ');

    const dup = await db.query(
      'SELECT id FROM task_statuses WHERE tenant_id = $1 AND (UPPER(status_key) = $2 OR LOWER(label) = LOWER($3)) LIMIT 1',
      [tenantId, statusKey, cleanLabel]
    );
    if (dup.rows.length > 0) {
      return res.status(409).json({ error: `Status "${cleanLabel}" already exists in this workspace.` });
    }

    const maxPos = await db.query('SELECT COALESCE(MAX(position), 0)::int AS p FROM task_statuses WHERE tenant_id = $1', [tenantId]);
    const { rows } = await db.query(
      `INSERT INTO task_statuses (tenant_id, status_key, label, description, color, category, position, is_closed, is_active, is_system, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, FALSE, $10, $10)
       RETURNING *`,
      [tenantId, statusKey, cleanLabel, String(description || '').trim(), color, category, maxPos.rows[0].p + 1, Boolean(is_closed), Boolean(is_active), req.user.id]
    );
    res.status(201).json({ ...rows[0], task_count: 0 });
  } catch (err) {
    logger.error('Failed to create status', { error: err.message });
    res.status(500).json({ error: 'Failed to create status' });
  }
});

router.put('/config/statuses/:id', authenticate, async (req, res) => {
  try {
    const isToggleOnly = req.body.is_active !== undefined && Object.keys(req.body).length === 1;
    const perm = isToggleOnly ? 'tasks.status.toggle' : 'tasks.status.edit';
    if (!canTaskSetting(req.user, perm, 'edit')) {
      return res.status(403).json({ error: 'Permission denied: cannot edit task statuses.' });
    }
    const tenantId = getTenantId(req);
    const { label, description, color, category, position, is_closed, is_active } = req.body;

    if (label !== undefined) {
      const dup = await db.query(
        'SELECT id FROM task_statuses WHERE tenant_id = $1 AND LOWER(label) = LOWER($2) AND id <> $3 LIMIT 1',
        [tenantId, String(label).trim(), req.params.id]
      );
      if (dup.rows.length > 0) {
        return res.status(409).json({ error: `Another status named "${label}" already exists.` });
      }
    }

    const { rows } = await db.query(
      `UPDATE task_statuses
       SET label = COALESCE($1, label),
           description = COALESCE($2, description),
           color = COALESCE($3, color),
           category = COALESCE($4, category),
           position = COALESCE($5, position),
           is_closed = COALESCE($6, is_closed),
           is_active = COALESCE($7, is_active),
           updated_by = $8,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $9 AND tenant_id = $10
       RETURNING *`,
      [
        label !== undefined ? String(label).trim() : null,
        description !== undefined ? String(description).trim() : null,
        color ?? null,
        category ?? null,
        position ?? null,
        is_closed ?? null,
        is_active ?? null,
        req.user.id,
        req.params.id,
        tenantId,
      ]
    );
    if (!rows.length) return res.status(404).json({ error: 'Status not found' });
    res.json(rows[0]);
  } catch (err) {
    logger.error('Failed to update status', { error: err.message });
    res.status(500).json({ error: 'Failed to update status' });
  }
});

router.delete('/config/statuses/:id', authenticate, async (req, res) => {
  if (!canTaskSetting(req.user, 'tasks.status.delete', 'delete')) {
    return res.status(403).json({ error: 'Permission denied: cannot delete task statuses.' });
  }
  const client = await db.pool.connect();
  try {
    const tenantId = getTenantId(req);
    const statusId = Number(req.params.id);
    const replacementKey = req.body?.replacement_status_key || req.query?.replacement_status_key || null;

    await client.query('BEGIN');
    const stRes = await client.query('SELECT * FROM task_statuses WHERE id = $1 AND tenant_id = $2', [statusId, tenantId]);
    if (!stRes.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Status not found' });
    }
    const target = stRes.rows[0];
    if (target.is_system) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: `Mandatory system status "${target.label}" cannot be deleted.` });
    }

    const usageRes = await client.query(
      'SELECT COUNT(*)::int AS cnt FROM tasks WHERE tenant_id = $1 AND UPPER(status) = UPPER($2)',
      [tenantId, target.status_key]
    );
    const usedCount = usageRes.rows[0].cnt;

    if (usedCount > 0) {
      if (!replacementKey) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          error: `Status "${target.label}" is currently used by ${usedCount} task(s). Please select a replacement status before deleting.`,
          task_count: usedCount,
        });
      }
      const replRes = await client.query(
        'SELECT status_key FROM task_statuses WHERE tenant_id = $1 AND UPPER(status_key) = UPPER($2) AND id <> $3 LIMIT 1',
        [tenantId, String(replacementKey).trim(), statusId]
      );
      if (!replRes.rows.length) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Selected replacement status does not exist.' });
      }
      await client.query(
        'UPDATE tasks SET status = $1, updated_by = $2, updated_at = CURRENT_TIMESTAMP WHERE tenant_id = $3 AND UPPER(status) = UPPER($4)',
        [replRes.rows[0].status_key, req.user.id, tenantId, target.status_key]
      );
    }

    await client.query('DELETE FROM task_statuses WHERE id = $1 AND tenant_id = $2', [statusId, tenantId]);
    await client.query('COMMIT');
    res.json({ success: true, migrated_tasks: usedCount });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    logger.error('Failed to delete status', { error: err.message });
    res.status(500).json({ error: 'Failed to delete status' });
  } finally {
    client.release();
  }
});

router.get('/config/labels', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const { rows } = await db.query(
      `SELECT l.*,
         (SELECT COUNT(*)::int FROM tasks t WHERE t.tenant_id = $1 AND COALESCE(t.labels, '[]'::jsonb) @> jsonb_build_array(l.name) AND NOT COALESCE(t.is_archived, FALSE)) AS task_count
       FROM task_labels l
       WHERE l.tenant_id = $1
       ORDER BY l.name ASC`,
      [tenantId]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch labels' });
  }
});

router.post('/config/labels', authenticate, async (req, res) => {
  try {
    if (!canTaskSetting(req.user, 'tasks.label.create', 'create')) {
      return res.status(403).json({ error: 'Permission denied: cannot create custom labels.' });
    }
    const tenantId = getTenantId(req);
    const { name, description = '', color = '#7157DB', is_active = true } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Label name is required' });
    const cleanName = String(name).trim();

    const dup = await db.query(
      'SELECT id FROM task_labels WHERE tenant_id = $1 AND LOWER(name) = LOWER($2) LIMIT 1',
      [tenantId, cleanName]
    );
    if (dup.rows.length > 0) {
      return res.status(409).json({ error: `Label "${cleanName}" already exists in this workspace.` });
    }

    const { rows } = await db.query(
      `INSERT INTO task_labels (tenant_id, name, description, color, is_active, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $6)
       RETURNING *`,
      [tenantId, cleanName, String(description || '').trim(), color, Boolean(is_active), req.user.id]
    );
    res.status(201).json({ ...rows[0], task_count: 0 });
  } catch (err) {
    logger.error('Failed to create label', { error: err.message });
    res.status(500).json({ error: 'Failed to create label' });
  }
});

router.put('/config/labels/:id', authenticate, async (req, res) => {
  const isToggleOnly = req.body.is_active !== undefined && Object.keys(req.body).length === 1;
  const perm = isToggleOnly ? 'tasks.label.toggle' : 'tasks.label.edit';
  if (!canTaskSetting(req.user, perm, 'edit')) {
    return res.status(403).json({ error: 'Permission denied: cannot edit task labels.' });
  }
  const client = await db.pool.connect();
  try {
    const tenantId = getTenantId(req);
    const labelId = Number(req.params.id);
    const { name, description, color, is_active } = req.body;

    await client.query('BEGIN');
    const prevRes = await client.query('SELECT * FROM task_labels WHERE id = $1 AND tenant_id = $2', [labelId, tenantId]);
    if (!prevRes.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Label not found' });
    }
    const prev = prevRes.rows[0];
    const nextName = name !== undefined ? String(name).trim() : prev.name;

    if (nextName.toLowerCase() !== String(prev.name).toLowerCase()) {
      const dup = await client.query(
        'SELECT id FROM task_labels WHERE tenant_id = $1 AND LOWER(name) = LOWER($2) AND id <> $3 LIMIT 1',
        [tenantId, nextName, labelId]
      );
      if (dup.rows.length > 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: `Label "${nextName}" already exists.` });
      }
      // Update label consistently across existing tasks
      await client.query(
        `UPDATE tasks
         SET labels = (
           SELECT jsonb_agg(CASE WHEN elem = $1 THEN $2 ELSE elem END)
           FROM jsonb_array_elements_text(COALESCE(labels, '[]'::jsonb)) AS elem
         ), updated_at = CURRENT_TIMESTAMP
         WHERE tenant_id = $3 AND COALESCE(labels, '[]'::jsonb) @> jsonb_build_array($1::text)`,
        [prev.name, nextName, tenantId]
      );
    }

    const { rows } = await client.query(
      `UPDATE task_labels
       SET name = $1,
           description = COALESCE($2, description),
           color = COALESCE($3, color),
           is_active = COALESCE($4, is_active),
           updated_by = $5,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $6 AND tenant_id = $7
       RETURNING *`,
      [
        nextName,
        description !== undefined ? String(description).trim() : null,
        color ?? null,
        is_active ?? null,
        req.user.id,
        labelId,
        tenantId,
      ]
    );
    await client.query('COMMIT');
    res.json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    logger.error('Failed to update label', { error: err.message });
    res.status(500).json({ error: 'Failed to update label' });
  } finally {
    client.release();
  }
});

router.delete('/config/labels/:id', authenticate, async (req, res) => {
  if (!canTaskSetting(req.user, 'tasks.label.delete', 'delete')) {
    return res.status(403).json({ error: 'Permission denied: cannot delete custom labels.' });
  }
  const client = await db.pool.connect();
  try {
    const tenantId = getTenantId(req);
    const labelId = Number(req.params.id);
    await client.query('BEGIN');
    const prevRes = await client.query('SELECT * FROM task_labels WHERE id = $1 AND tenant_id = $2', [labelId, tenantId]);
    if (!prevRes.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Label not found' });
    }
    const labelName = prevRes.rows[0].name;
    await client.query(
      `UPDATE tasks
       SET labels = COALESCE((
         SELECT jsonb_agg(elem)
         FROM jsonb_array_elements_text(COALESCE(labels, '[]'::jsonb)) AS elem
         WHERE elem <> $1
       ), '[]'::jsonb), updated_at = CURRENT_TIMESTAMP
       WHERE tenant_id = $2 AND COALESCE(labels, '[]'::jsonb) @> jsonb_build_array($1::text)`,
      [labelName, tenantId]
    );
    await client.query('DELETE FROM task_labels WHERE id = $1 AND tenant_id = $2', [labelId, tenantId]);
    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    logger.error('Failed to delete label', { error: err.message });
    res.status(500).json({ error: 'Failed to delete label' });
  } finally {
    client.release();
  }
});

router.post('/config/custom-fields', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Admin access required' });
    const { label, field_type = 'text', options = [], required = false } = req.body;
    if (!label || !String(label).trim()) return res.status(400).json({ error: 'Field label is required' });
    const fieldKey = String(label).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const { rows } = await db.query(
      `INSERT INTO task_custom_fields (tenant_id, field_key, label, field_type, options, required)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6)
       ON CONFLICT (tenant_id, field_key) DO UPDATE SET label = EXCLUDED.label, field_type = EXCLUDED.field_type, options = EXCLUDED.options, required = EXCLUDED.required
       RETURNING *`,
      [getTenantId(req), fieldKey, String(label).trim(), field_type, JSON.stringify(options), Boolean(required)]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save custom field' });
  }
});

router.delete('/config/custom-fields/:id', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Admin access required' });
    await db.query('DELETE FROM task_custom_fields WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete custom field' });
  }
});

router.post('/config/templates', authenticate, async (req, res) => {
  try {
    const {
      name, description = '', default_priority = 'NORMAL', default_status = 'TO DO',
      task_type = 'General', estimated_hours = 2, labels = [], tags = [], checklist = [],
    } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Template name is required' });
    const { rows } = await db.query(
      `INSERT INTO task_templates (tenant_id, name, description, default_priority, default_status, task_type, estimated_hours, labels, tags, checklist, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11) RETURNING *`,
      [
        getTenantId(req), String(name).trim(), description, normalizePriorityKey(default_priority),
        normalizeStatusKey(default_status), task_type, Number(estimated_hours || 0),
        JSON.stringify(labels), JSON.stringify(tags), JSON.stringify(checklist), req.user.id,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create template' });
  }
});

router.post('/config/templates/:id/use', authenticate, async (req, res) => {
  try {
    const tplRes = await db.query('SELECT * FROM task_templates WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
    if (!tplRes.rows.length) return res.status(404).json({ error: 'Template not found' });
    const tpl = tplRes.rows[0];
    const seq = await nextSequence('task');
    const taskCode = `TSK-${String(seq).padStart(4, '0')}`;
    const { rows } = await db.query(
      `INSERT INTO tasks (
        tenant_id, task_code, title, description, project_name, priority, status, task_type,
        estimated_hours, labels, tags, checklist, assignee_id, assignee_name, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13,$14,$15) RETURNING *`,
      [
        getTenantId(req), taskCode, req.body.title || tpl.name, tpl.description || '',
        req.body.project_name || 'Internal', tpl.default_priority, tpl.default_status, tpl.task_type,
        tpl.estimated_hours || 0, JSON.stringify(tpl.labels || []), JSON.stringify(tpl.tags || []),
        JSON.stringify(tpl.checklist || []), req.user.id, req.user.name, req.user.id,
      ]
    );
    await logActivity(rows[0].id, req.user, 'created_from_template', `Created from template "${tpl.name}"`);
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error using template', { error: err.message });
    res.status(500).json({ error: 'Failed to create task from template' });
  }
});

router.delete('/config/templates/:id', authenticate, async (req, res) => {
  try {
    await db.query('DELETE FROM task_templates WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete template' });
  }
});

router.post('/config/saved-views', authenticate, async (req, res) => {
  try {
    const { name, view_mode = 'list', filters = {}, is_shared = false } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'View name is required' });
    const { rows } = await db.query(
      `INSERT INTO task_saved_views (tenant_id, user_id, name, view_mode, filters, is_shared)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6) RETURNING *`,
      [getTenantId(req), req.user.id, String(name).trim(), view_mode, JSON.stringify(filters), Boolean(is_shared)]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save view' });
  }
});

router.delete('/config/saved-views/:id', authenticate, async (req, res) => {
  try {
    await db.query(
      'DELETE FROM task_saved_views WHERE id = $1 AND tenant_id = $2 AND (user_id = $3 OR $4)',
      [req.params.id, getTenantId(req), req.user.id, isAdmin(req.user)]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete saved view' });
  }
});

router.put('/config/settings', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Admin access required' });
    const {
      require_approval_on_complete, auto_assign_enabled, default_assignee_id,
      notify_on_assign, notify_on_status_change, notify_on_comment, notify_on_overdue,
      default_priority, default_status,
    } = req.body;
    const { rows } = await db.query(
      `INSERT INTO task_settings (
        tenant_id, require_approval_on_complete, auto_assign_enabled, default_assignee_id,
        notify_on_assign, notify_on_status_change, notify_on_comment, notify_on_overdue,
        default_priority, default_status, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,CURRENT_TIMESTAMP)
      ON CONFLICT (tenant_id) DO UPDATE SET
        require_approval_on_complete = COALESCE(EXCLUDED.require_approval_on_complete, task_settings.require_approval_on_complete),
        auto_assign_enabled = COALESCE(EXCLUDED.auto_assign_enabled, task_settings.auto_assign_enabled),
        default_assignee_id = EXCLUDED.default_assignee_id,
        notify_on_assign = COALESCE(EXCLUDED.notify_on_assign, task_settings.notify_on_assign),
        notify_on_status_change = COALESCE(EXCLUDED.notify_on_status_change, task_settings.notify_on_status_change),
        notify_on_comment = COALESCE(EXCLUDED.notify_on_comment, task_settings.notify_on_comment),
        notify_on_overdue = COALESCE(EXCLUDED.notify_on_overdue, task_settings.notify_on_overdue),
        default_priority = COALESCE(EXCLUDED.default_priority, task_settings.default_priority),
        default_status = COALESCE(EXCLUDED.default_status, task_settings.default_status),
        updated_at = CURRENT_TIMESTAMP
      RETURNING *`,
      [
        getTenantId(req),
        require_approval_on_complete ?? false,
        auto_assign_enabled ?? false,
        default_assignee_id || null,
        notify_on_assign ?? true,
        notify_on_status_change ?? true,
        notify_on_comment ?? true,
        notify_on_overdue ?? true,
        normalizePriorityKey(default_priority),
        normalizeStatusKey(default_status),
      ]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update task settings' });
  }
});

// POST /api/tasks/bulk — bulk updates
router.post('/bulk', authenticate, async (req, res) => {
  try {
    const { ids, action, value } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'No task IDs provided' });
    }
    const tenantId = getTenantId(req);
    const numIds = ids.map((id) => Number(id)).filter((n) => Number.isInteger(n) && n > 0);
    if (numIds.length === 0) return res.status(400).json({ error: 'Invalid task IDs' });

    if (action === 'status' && value) {
      const status = normalizeStatusKey(value);
      const isDone = status === 'COMPLETED';
      await db.query(
        `UPDATE tasks
         SET status = $1,
             progress = CASE WHEN $2 THEN 100 ELSE progress END,
             completed_at = CASE WHEN $2 THEN CURRENT_TIMESTAMP ELSE completed_at END,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ANY($3::int[]) AND tenant_id = $4`,
        [status, isDone, numIds, tenantId]
      );
    } else if (action === 'priority' && value) {
      await db.query(
        `UPDATE tasks SET priority = $1, updated_at = CURRENT_TIMESTAMP
         WHERE id = ANY($2::int[]) AND tenant_id = $3`,
        [normalizePriorityKey(value), numIds, tenantId]
      );
    } else if (action === 'archive') {
      await db.query(
        `UPDATE tasks SET is_archived = TRUE, updated_at = CURRENT_TIMESTAMP
         WHERE id = ANY($1::int[]) AND tenant_id = $2`,
        [numIds, tenantId]
      );
    } else if (action === 'promote_from_backlog') {
      await db.query(
        `UPDATE tasks SET is_backlog = FALSE, updated_at = CURRENT_TIMESTAMP
         WHERE id = ANY($1::int[]) AND tenant_id = $2`,
        [numIds, tenantId]
      );
    } else if (action === 'delete') {
      await db.query('DELETE FROM tasks WHERE id = ANY($1::int[]) AND tenant_id = $2', [numIds, tenantId]);
    } else {
      return res.status(400).json({ error: 'Unsupported bulk action' });
    }

    res.json({ success: true, count: numIds.length });
  } catch (err) {
    logger.error('Bulk task action failed', { error: err.message });
    res.status(500).json({ error: 'Failed to execute bulk action' });
  }
});

// GET /api/tasks (backward-compatible + enhanced filters)
router.get('/', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const {
      status, priority, project_id, assignee_id, mine, search, label,
      include_archived, include_subtasks, backlog, recurring, sort,
    } = req.query;

    let query = `
      SELECT t.*,
        u.name AS created_by_name,
        (SELECT COUNT(*)::int FROM tasks s WHERE s.parent_task_id = t.id AND NOT COALESCE(s.is_archived, FALSE)) AS subtask_count,
        (SELECT COUNT(*)::int FROM tasks s WHERE s.parent_task_id = t.id AND NOT COALESCE(s.is_archived, FALSE) AND UPPER(s.status) = 'COMPLETED') AS subtask_completed_count,
        (SELECT COUNT(*)::int FROM task_checklist_items ci WHERE ci.task_id = t.id OR ci.task_id IN (SELECT s2.id FROM tasks s2 WHERE s2.parent_task_id = t.id)) AS checklist_total,
        (SELECT COUNT(*)::int FROM task_checklist_items ci WHERE (ci.task_id = t.id OR ci.task_id IN (SELECT s2.id FROM tasks s2 WHERE s2.parent_task_id = t.id)) AND ci.is_completed = TRUE) AS checklist_done,
        (SELECT COUNT(*)::int FROM task_comments c WHERE c.task_id = t.id) AS comment_count
      FROM tasks t
      LEFT JOIN users u ON u.id = t.created_by
      WHERE t.tenant_id = $1
    `;
    const params = [tenantId];

    if (include_archived !== 'true') {
      query += ' AND NOT COALESCE(t.is_archived, FALSE)';
    }
    if (include_subtasks !== 'true') {
      query += ' AND t.parent_task_id IS NULL';
    }
    // Enforce backend RBAC: non-admins can ONLY see tasks assigned to them (directly, in assignees, via subtasks, or checklist items)
    // Also hide other users' DRAFT tasks
    if (mine === 'true' || !isAdmin(req.user)) {
      params.push(req.user.id);
      const idIdx = params.length;
      params.push(JSON.stringify([{ id: req.user.id }]));
      const arrIdIdx = params.length;
      params.push(JSON.stringify([{ name: req.user.name }]));
      const arrNameIdx = params.length;
      params.push(String(req.user.name || '').toLowerCase());
      const nameIdx = params.length;
      query += ` AND (
        t.assignee_id = $${idIdx}
        OR LOWER(COALESCE(t.assignee_name, '')) = $${nameIdx}
        OR COALESCE(t.assignees, '[]'::jsonb) @> $${arrIdIdx}::jsonb
        OR COALESCE(t.assignees, '[]'::jsonb) @> $${arrNameIdx}::jsonb
        OR EXISTS (
          SELECT 1 FROM tasks st
          WHERE st.parent_task_id = t.id AND NOT COALESCE(st.is_archived, FALSE)
            AND (st.assignee_id = $${idIdx} OR COALESCE(st.assignees, '[]'::jsonb) @> $${arrIdIdx}::jsonb)
        )
        OR EXISTS (
          SELECT 1 FROM task_checklist_items ci
          WHERE (ci.task_id = t.id OR ci.task_id IN (SELECT s2.id FROM tasks s2 WHERE s2.parent_task_id = t.id))
            AND ci.assignee_id = $${idIdx}
        )
      )`;
      if (!isAdmin(req.user)) {
        query += ` AND (UPPER(COALESCE(t.status, '')) <> 'DRAFT' OR t.created_by = $${idIdx})`;
      }
    }
    if (status && status !== 'All') {
      params.push(normalizeStatusKey(status));
      query += ` AND UPPER(t.status) = $${params.length}`;
    }
    if (priority && priority !== 'All') {
      params.push(normalizePriorityKey(priority));
      query += ` AND UPPER(t.priority) = $${params.length}`;
    }
    if (project_id && project_id !== 'All') {
      params.push(Number(project_id));
      query += ` AND t.project_id = $${params.length}`;
    }
    if (assignee_id && assignee_id !== 'All') {
      params.push(Number(assignee_id));
      query += ` AND t.assignee_id = $${params.length}`;
    }
    if (label && label !== 'All') {
      params.push(JSON.stringify([label]));
      query += ` AND t.labels @> $${params.length}::jsonb`;
    }
    if (backlog === 'true') {
      query += ' AND COALESCE(t.is_backlog, FALSE) = TRUE';
    } else if (backlog === 'false') {
      query += ' AND COALESCE(t.is_backlog, FALSE) = FALSE';
    }
    if (recurring === 'true') {
      query += ' AND t.recurrence_rule IS NOT NULL';
    }
    if (search) {
      params.push(`%${search}%`);
      query += ` AND (t.title ILIKE $${params.length} OR t.description ILIKE $${params.length} OR t.project_name ILIKE $${params.length} OR t.task_code ILIKE $${params.length} OR t.assignee_name ILIKE $${params.length})`;
    }

    const sortMap = {
      due_asc: 't.due_date ASC NULLS LAST, t.id DESC',
      due_desc: 't.due_date DESC NULLS LAST, t.id DESC',
      priority: `CASE UPPER(t.priority) WHEN 'URGENT' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'NORMAL' THEN 3 WHEN 'MEDIUM' THEN 3 ELSE 4 END ASC, t.due_date ASC NULLS LAST`,
      position: 't.position ASC, t.id DESC',
      created_desc: 't.created_at DESC',
      progress_desc: 't.progress DESC',
    };
    query += ` ORDER BY ${sortMap[sort] || 't.position ASC, t.created_at DESC'}`;

    const { rows } = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching tasks', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

// GET /api/tasks/assignees — dynamic eligible active users for task assignment (searchable)
router.get('/assignees', authenticate, async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const params = [];
    let sql = `
      SELECT id, name, email, role, designation, department, avatar_img, status
      FROM users
      WHERE LOWER(COALESCE(status, 'Active')) <> 'inactive'
    `;
    if (search) {
      params.push(`${search}%`);
      const prefixIdx = params.length;
      params.push(`%${search}%`);
      const subIdx = params.length;
      sql += ` AND (name ILIKE $${subIdx} OR COALESCE(designation, '') ILIKE $${subIdx} OR COALESCE(department, '') ILIKE $${subIdx} OR COALESCE(role, '') ILIKE $${subIdx})`;
      sql += ` ORDER BY CASE WHEN name ILIKE $${prefixIdx} THEN 0 ELSE 1 END, LOWER(name) ASC`;
    } else {
      sql += ' ORDER BY LOWER(name) ASC';
    }
    const { rows } = await db.query(sql, params);
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching task assignees', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch eligible users' });
  }
});

// GET /api/tasks/review-queue — Review Dashboard for Admins / Managers / Assigned Reviewers
router.get('/review-queue', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const tab = String(req.query.tab || 'pending_review').toLowerCase();
    const admin = isAdmin(req.user);
    const superAdmin = isSuperAdmin(req.user);

    let statusFilterSql = `UPPER(t.status) IN ('IN REVIEW', 'UNDER REVIEW')`;
    if (tab === 'changes_requested') {
      statusFilterSql = `UPPER(t.status) = 'CHANGES REQUESTED'`;
    } else if (tab === 'rejected') {
      statusFilterSql = `UPPER(t.status) = 'REJECTED'`;
    } else if (tab === 'approved') {
      statusFilterSql = `UPPER(COALESCE(t.approval_state, '')) = 'APPROVED'`;
    } else if (tab === 'completed') {
      statusFilterSql = `UPPER(t.status) = 'COMPLETED'`;
    }

    const params = [tenantId];
    let reviewerSql = '';
    if (!superAdmin) {
      params.push(Number(req.user.id));
      const uidIdx = params.length;
      if (admin) {
        reviewerSql = ` AND (t.reviewer_id = $${uidIdx} OR t.reviewer_id IS NULL OR t.created_by = $${uidIdx})`;
      } else {
        reviewerSql = ` AND t.reviewer_id = $${uidIdx}`;
      }
    }

    const { rows } = await db.query(
      `SELECT t.*,
         (SELECT COUNT(*)::int FROM tasks s WHERE s.parent_task_id = t.id AND NOT COALESCE(s.is_archived, FALSE)) AS subtask_count,
         (SELECT COUNT(*)::int FROM tasks s WHERE s.parent_task_id = t.id AND NOT COALESCE(s.is_archived, FALSE) AND UPPER(s.status) = 'COMPLETED') AS subtask_completed_count,
         (SELECT COUNT(*)::int FROM task_checklist_items ci WHERE ci.task_id = t.id OR ci.task_id IN (SELECT s2.id FROM tasks s2 WHERE s2.parent_task_id = t.id)) AS checklist_total,
         (SELECT COUNT(*)::int FROM task_checklist_items ci WHERE (ci.task_id = t.id OR ci.task_id IN (SELECT s2.id FROM tasks s2 WHERE s2.parent_task_id = t.id)) AND ci.is_completed = TRUE) AS checklist_done
       FROM tasks t
       WHERE t.tenant_id = $1
         AND NOT COALESCE(t.is_archived, FALSE)
         AND t.parent_task_id IS NULL
         AND ${statusFilterSql}
         ${reviewerSql}
       ORDER BY COALESCE(t.submitted_at, t.updated_at) DESC, t.id DESC`,
      params
    );

    res.json(rows);
  } catch (err) {
    logger.error('Error fetching review queue', { error: err.message });
    res.status(500).json({ error: 'Failed to load review queue' });
  }
});

// POST /api/tasks/:id/transition — Strict server-enforced workflow state machine
router.post('/:id/transition', authenticate, async (req, res) => {
  const client = await db.pool.connect();
  try {
    const taskId = Number(req.params.id);
    const tenantId = getTenantId(req);
    const actionKey = String(req.body.action || '').trim().toLowerCase();
    const comment = String(req.body.comment || req.body.reason || '').trim();
    const submissionSummary = req.body.submission_summary !== undefined ? String(req.body.submission_summary || '').trim() : null;
    const attachments = Array.isArray(req.body.attachments) ? req.body.attachments : [];
    const expectedVersion = req.body.expected_version !== undefined ? Number(req.body.expected_version) : null;

    const rule = WORKFLOW_TRANSITIONS[actionKey];
    if (!rule) {
      return res.status(400).json({ error: `Unsupported workflow action: "${actionKey}"` });
    }

    await client.query('BEGIN');
    const taskRes = await client.query(
      'SELECT * FROM tasks WHERE id = $1 AND tenant_id = $2 FOR UPDATE',
      [taskId, tenantId]
    );
    if (taskRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Task not found' });
    }
    const task = taskRes.rows[0];
    const currentStatus = normalizeStatusKey(task.status);

    if (expectedVersion !== null && Number.isFinite(expectedVersion) && Number(task.version || 1) !== expectedVersion) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Task was updated by another user. Please refresh and try again.' });
    }

    if (!rule.from.includes(currentStatus)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: `Invalid workflow transition: cannot perform "${rule.label}" when status is "${currentStatus}".`,
      });
    }

    if (rule.role === 'assignee' && !isTaskAssignee(task, req.user) && !isAdmin(req.user)) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'Only the assigned employee can perform this action.' });
    }
    if (rule.role === 'reviewer' && !isAuthorizedReviewer(task, req.user)) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'Only the authorized reviewer or manager can approve or request changes.' });
    }

    if (rule.requiresComment && !comment) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'A review comment explaining the required changes is mandatory.' });
    }

    const nextStatus = rule.to;
    let nextApproval = task.approval_state || 'None';
    let nextProgress = Number(task.progress || 0);
    let nextReviewRound = Number(task.review_round || 0);

    const setFields = [
      'status = $1',
      'version = COALESCE(version, 1) + 1',
      'updated_by = $2',
      'updated_at = CURRENT_TIMESTAMP',
    ];
    const values = [nextStatus, req.user.id];

    if (actionKey === 'submit_for_review' || actionKey === 'resubmit') {
      nextApproval = 'Pending';
      nextReviewRound += 1;
      setFields.push(`approval_state = $${values.push(nextApproval)}`);
      setFields.push(`review_round = $${values.push(nextReviewRound)}`);
      setFields.push(`submitted_at = CURRENT_TIMESTAMP`);
      setFields.push(`submitted_by = $${values.push(req.user.id)}`);
      setFields.push(`submitted_by_name = $${values.push(req.user.name)}`);
      if (submissionSummary !== null) {
        setFields.push(`submission_summary = $${values.push(submissionSummary)}`);
      }
      if (attachments.length > 0) {
        setFields.push(`submission_attachments = $${values.push(JSON.stringify(attachments))}::jsonb`);
      }
    } else if (actionKey === 'request_changes') {
      nextApproval = 'Changes Requested';
      setFields.push(`approval_state = $${values.push(nextApproval)}`);
      setFields.push(`latest_review_comment = $${values.push(comment)}`);
    } else if (actionKey === 'reject') {
      nextApproval = 'Rejected';
      setFields.push(`approval_state = $${values.push(nextApproval)}`);
      setFields.push(`rejection_reason = $${values.push(comment)}`);
      setFields.push(`latest_review_comment = $${values.push(comment)}`);
      setFields.push(`rejected_at = CURRENT_TIMESTAMP`);
      setFields.push(`rejected_by = $${values.push(req.user.id)}`);
      setFields.push(`rejected_by_name = $${values.push(req.user.name)}`);
    } else if (actionKey === 'reopen_rejected') {
      nextApproval = 'In Progress';
      setFields.push(`approval_state = $${values.push(nextApproval)}`);
      setFields.push(`latest_review_comment = $${values.push(comment)}`);
    } else if (actionKey === 'approve') {
      nextApproval = 'Approved';
      nextProgress = 100;
      setFields.push(`approval_state = $${values.push(nextApproval)}`);
      setFields.push(`progress = $${values.push(nextProgress)}`);
      setFields.push(`approved_at = CURRENT_TIMESTAMP`);
      setFields.push(`approved_by = $${values.push(req.user.id)}`);
      setFields.push(`approved_by_name = $${values.push(req.user.name)}`);
      setFields.push(`completed_at = CURRENT_TIMESTAMP`);
      if (comment) setFields.push(`latest_review_comment = $${values.push(comment)}`);
    } else if (actionKey === 'resume_work') {
      nextApproval = 'In Progress';
      setFields.push(`approval_state = $${values.push(nextApproval)}`);
    }

    values.push(taskId, tenantId);
    const updRes = await client.query(
      `UPDATE tasks SET ${setFields.join(', ')} WHERE id = $${values.length - 1} AND tenant_id = $${values.length} RETURNING *`,
      values
    );
    const updatedTask = updRes.rows[0];

    await client.query(
      `INSERT INTO task_review_history
         (tenant_id, task_id, action, entry_type, previous_status, new_status, actor_id, actor_name, actor_role, comment, attachments, round_number)
       VALUES ($1, $2, $3, 'transition', $4, $5, $6, $7, $8, $9, $10::jsonb, $11)`,
      [
        tenantId, taskId, actionKey, currentStatus, nextStatus,
        req.user.id, req.user.name, req.user.role || 'Employee',
        submissionSummary || comment, JSON.stringify(attachments), nextReviewRound,
      ]
    );

    if (comment) {
      await client.query(
        `INSERT INTO task_comments (task_id, user_id, author_name, comment)
         VALUES ($1, $2, $3, $4)`,
        [taskId, req.user.id, req.user.name, `[${rule.label}] ${comment}`]
      );
    }

    await client.query(
      `INSERT INTO task_activity_logs (tenant_id, task_id, user_id, actor_name, action, details, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [
        tenantId, taskId, req.user.id, req.user.name,
        `workflow_${actionKey}`,
        `${rule.label}: ${currentStatus} → ${nextStatus}${comment ? ` — ${comment.slice(0, 120)}` : ''}`,
        JSON.stringify({ previous_status: currentStatus, new_status: nextStatus, round_number: nextReviewRound }),
      ]
    );

    await client.query('COMMIT');

    const assigneeIds = collectTaskAssigneeIds(task);
    if (actionKey === 'submit_for_review' || actionKey === 'resubmit') {
      const targetReviewerId = task.reviewer_id || task.created_by;
      if (targetReviewerId && Number(targetReviewerId) !== Number(req.user.id)) {
        await notifyOnce({
          userId: targetReviewerId,
          category: 'task',
          title: actionKey === 'resubmit' ? `Resubmitted for review: ${task.task_code}` : `Submitted for review: ${task.task_code}`,
          message: `${req.user.name} submitted "${task.title}" for review.`,
          link: '/tasks?view=review',
        });
      }
    } else if (actionKey === 'request_changes') {
      for (const aid of assigneeIds) {
        await notifyOnce({
          userId: aid,
          category: 'task',
          title: `Changes requested: ${task.task_code}`,
          message: `${req.user.name} requested changes: ${comment.slice(0, 140)}`,
          link: '/tasks?scope=mine&view=list',
        });
      }
    } else if (actionKey === 'reject') {
      for (const aid of assigneeIds) {
        await notifyOnce({
          userId: aid,
          category: 'task',
          title: `Task rejected: ${task.task_code}`,
          message: `${req.user.name} rejected "${task.title}": ${comment.slice(0, 140)}`,
          link: '/tasks?scope=mine&view=list',
        });
      }
    } else if (actionKey === 'reopen_rejected') {
      for (const aid of assigneeIds) {
        await notifyOnce({
          userId: aid,
          category: 'task',
          title: `Task reopened: ${task.task_code}`,
          message: `${req.user.name} reopened "${task.title}": ${comment.slice(0, 140)}`,
          link: '/tasks?scope=mine&view=list',
        });
      }
    } else if (actionKey === 'approve') {
      for (const aid of assigneeIds) {
        await notifyOnce({
          userId: aid,
          category: 'task',
          title: `Task approved: ${task.task_code}`,
          message: `${req.user.name} approved and completed "${task.title}".`,
          link: '/tasks?scope=mine&view=list',
        });
      }
    } else if (actionKey === 'start_task' && task.created_by && Number(task.created_by) !== Number(req.user.id)) {
      await notifyOnce({
        userId: task.created_by,
        category: 'task',
        title: `Task started: ${task.task_code}`,
        message: `${req.user.name} started working on "${task.title}".`,
        link: '/tasks?view=list',
      });
    }

    res.json({
      ...updatedTask,
      permissions: getTaskPermissions(updatedTask, req.user),
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    logger.error('Error in POST /api/tasks/:id/transition', { error: err.message });
    res.status(500).json({ error: 'Failed to transition task status' });
  } finally {
    client.release();
  }
});

// POST /api/tasks/:id/review-comments — Dedicated Review Comments section (separate from ordinary task comments)
router.post('/:id/review-comments', authenticate, async (req, res) => {
  try {
    const taskId = Number(req.params.id);
    const tenantId = getTenantId(req);
    const comment = String(req.body.comment || '').trim();
    const attachments = Array.isArray(req.body.attachments) ? req.body.attachments : [];
    if (!comment && attachments.length === 0) {
      return res.status(400).json({ error: 'Review comment or attachment is required.' });
    }
    const taskRes = await db.query('SELECT * FROM tasks WHERE id = $1 AND tenant_id = $2', [taskId, tenantId]);
    if (!taskRes.rows.length) return res.status(404).json({ error: 'Task not found' });
    const task = taskRes.rows[0];

    if (!isAuthorizedReviewer(task, req.user) && !isTaskAssignee(task, req.user) && !isAdmin(req.user)) {
      return res.status(403).json({ error: 'Not authorized to comment on this review.' });
    }

    const { rows } = await db.query(
      `INSERT INTO task_review_history
         (tenant_id, task_id, action, entry_type, previous_status, new_status, actor_id, actor_name, actor_role, comment, attachments, round_number)
       VALUES ($1, $2, 'review_comment', 'review_comment', $3, $3, $4, $5, $6, $7, $8::jsonb, $9)
       RETURNING *`,
      [
        tenantId, taskId, normalizeStatusKey(task.status),
        req.user.id, req.user.name, req.user.role || 'User',
        comment, JSON.stringify(attachments), Number(task.review_round || 0),
      ]
    );

    const isRev = isAuthorizedReviewer(task, req.user);
    if (isRev) {
      for (const aid of collectTaskAssigneeIds(task)) {
        if (Number(aid) !== Number(req.user.id)) {
          await notifyOnce({
            userId: aid,
            category: 'task',
            title: `Review feedback: ${task.task_code}`,
            message: `${req.user.name} added review feedback on "${task.title}"`,
            link: '/tasks?scope=mine&view=list',
          });
        }
      }
    } else if (task.reviewer_id && Number(task.reviewer_id) !== Number(req.user.id)) {
      await notifyOnce({
        userId: task.reviewer_id,
        category: 'task',
        title: `Review reply: ${task.task_code}`,
        message: `${req.user.name} replied in review comments on "${task.title}"`,
        link: '/tasks?view=review',
      });
    }

    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error adding review comment', { error: err.message });
    res.status(500).json({ error: 'Failed to save review comment' });
  }
});

// GET /api/tasks/:id (returns task + comments + subtasks + checklists + activity + review_history + time_logs + permissions)
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    if (!/^\d+$/.test(String(id))) {
      return res.status(400).json({ error: 'Invalid task ID' });
    }
    const tenantId = getTenantId(req);
    const { rows } = await db.query('SELECT * FROM tasks WHERE id = $1 AND tenant_id = $2', [id, tenantId]);
    if (rows.length === 0) return res.status(404).json({ error: 'Task not found' });

    const [comments, subtasks, activity, timeLogs, reviewHistory] = await Promise.all([
      db.query('SELECT * FROM task_comments WHERE task_id = $1 ORDER BY created_at ASC', [id]),
      db.query('SELECT * FROM tasks WHERE parent_task_id = $1 AND NOT COALESCE(is_archived, FALSE) ORDER BY position ASC, id ASC', [id]),
      db.query('SELECT * FROM task_activity_logs WHERE task_id = $1 ORDER BY created_at DESC LIMIT 50', [id]),
      db.query('SELECT * FROM task_time_logs WHERE task_id = $1 ORDER BY logged_at DESC', [id]),
      db.query('SELECT * FROM task_review_history WHERE task_id = $1 AND tenant_id = $2 ORDER BY created_at ASC, id ASC', [id, tenantId]),
    ]);

    const allTaskIds = [Number(id), ...subtasks.rows.map((s) => Number(s.id))];
    const checklistsByTask = await fetchChecklistsForTasks(allTaskIds, tenantId);
    const enrichedSubtasks = subtasks.rows.map((s) => ({
      ...s,
      checklists: checklistsByTask.get(Number(s.id)) || [],
    }));

    res.json({
      ...rows[0],
      comments: comments.rows,
      subtasks: enrichedSubtasks,
      checklists: checklistsByTask.get(Number(id)) || [],
      activity: activity.rows,
      review_history: reviewHistory.rows,
      time_logs: timeLogs.rows,
      permissions: getTaskPermissions(rows[0], req.user),
    });
  } catch (err) {
    logger.error('Error fetching task', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch task' });
  }
});

// POST /api/tasks/builder — transactional single-page create (Main Task + Subtasks + Checklists + Assignments)
router.post('/builder', authenticate, async (req, res) => {
  const tenantId = getTenantId(req);
  const client = await db.pool.connect();
  try {
    const {
      title,
      description = '',
      project_id = null,
      project_name = 'Internal',
      priority = 'NORMAL',
      status = 'TO DO',
      department = null,
      task_type = 'General',
      assignees = [],
      assignee_id = null,
      reviewer_id = null,
      labels = [],
      tags = [],
      dependencies = [],
      attachments = [],
      recurrence_rule = null,
      require_approval = false,
      approval_state = null,
      estimated_hours = 0,
      actual_hours = 0,
      is_backlog = false,
      is_draft = false,
      start_date = null,
      due_date = null,
      subtasks = [],
      checklists = [],
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Task title is required' });
    }

    await client.query('BEGIN');
    const validUsersMap = await fetchValidUsersMap(client, tenantId);

    const rawAssignees = Array.isArray(assignees) && assignees.length > 0
      ? assignees
      : (assignee_id ? [{ id: assignee_id }] : []);
    const cleanAssignees = dedupeAssignees(rawAssignees, validUsersMap);
    const primaryAssignee = cleanAssignees[0] || null;
    const reviewerUser = reviewer_id ? validUsersMap.get(Number(reviewer_id)) : null;

    const effectiveStatus = is_draft ? 'DRAFT' : normalizeStatusKey(status);
    const effectiveApproval = approval_state || (require_approval ? 'Pending' : 'None');
    const cleanDeps = Array.isArray(dependencies)
      ? [...new Set(dependencies.map(Number).filter((n) => Number.isInteger(n) && n > 0))]
      : [];
    const cleanTags = Array.isArray(tags)
      ? [...new Set(tags.map((t) => String(t).trim()).filter(Boolean))]
      : [];
    const cleanLabels = Array.isArray(labels) && labels.length > 0
      ? [...new Set(labels.map((l) => String(l).trim()).filter(Boolean))]
      : cleanTags.slice(0, 3);

    const seq = await nextSequence('task');
    const taskCode = `TSK-${String(seq).padStart(4, '0')}`;

    const mainRes = await client.query(
      `INSERT INTO tasks (
        tenant_id, task_code, title, description, project_id, project_name, priority,
        status, progress, department, task_type, assignee_id, assignee_name,
        assignees, reviewer_id, reviewer_name, labels, tags, custom_fields,
        checklist, dependencies, watchers, attachments, recurrence_rule, approval_state,
        estimated_hours, actual_hours, is_backlog, parent_task_id, depth, start_date, due_date,
        created_by, updated_by, completed_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,0,$9,$10,$11,$12,$13::jsonb,$14,$15,$16::jsonb,$17::jsonb,'{}'::jsonb,
        '[]'::jsonb,$18::jsonb,'[]'::jsonb,$19::jsonb,$20::jsonb,$21,$22,$23,$24,NULL,0,$25,$26,$27,$27,$28
      ) RETURNING *`,
      [
        tenantId,
        taskCode,
        String(title).trim(),
        description || '',
        project_id ? Number(project_id) : null,
        project_name || 'Internal',
        normalizePriorityKey(priority),
        effectiveStatus,
        department || null,
        task_type || 'General',
        primaryAssignee ? primaryAssignee.id : null,
        primaryAssignee ? primaryAssignee.name : null,
        JSON.stringify(cleanAssignees),
        reviewerUser ? reviewerUser.id : null,
        reviewerUser ? reviewerUser.name : null,
        JSON.stringify(cleanLabels),
        JSON.stringify(cleanTags),
        JSON.stringify(cleanDeps),
        JSON.stringify(Array.isArray(attachments) ? attachments : []),
        recurrence_rule ? JSON.stringify(recurrence_rule) : null,
        effectiveApproval,
        Number(estimated_hours || 0),
        Number(actual_hours || 0),
        Boolean(is_backlog),
        start_date || null,
        due_date || null,
        req.user.id,
        effectiveStatus === 'COMPLETED' ? new Date().toISOString() : null,
      ]
    );
    const mainTask = mainRes.rows[0];
    await client.query('UPDATE tasks SET root_task_id = $1 WHERE id = $1', [mainTask.id]);

    // Insert main task checklists
    const mainLegacyChecklist = await insertChecklistsForTask(client, {
      tenantId,
      taskId: mainTask.id,
      checklists,
      validUsersMap,
      user: req.user,
    });
    if (mainLegacyChecklist.length > 0) {
      await client.query(
        'UPDATE tasks SET checklist = $1::jsonb WHERE id = $2',
        [JSON.stringify(mainLegacyChecklist), mainTask.id]
      );
    }

    // Track users to notify (only if NOT draft)
    const notifyUserIds = new Set();
    for (const a of cleanAssignees) notifyUserIds.add(a.id);

    // Recursive subtask inserter
    const createdSubtaskIds = [];
    async function insertSubtasks(list, parentId, depth) {
      if (!Array.isArray(list) || list.length === 0) return;
      if (depth > MAX_SUBTASK_DEPTH) {
        throw Object.assign(new Error(`Subtask nesting limit of ${MAX_SUBTASK_DEPTH} exceeded`), { status: 400 });
      }
      for (let idx = 0; idx < list.length; idx++) {
        const sub = list[idx];
        const subTitle = String(sub?.title || '').trim();
        if (!subTitle) continue;
        const subAssignees = dedupeAssignees(
          Array.isArray(sub.assignees) && sub.assignees.length > 0
            ? sub.assignees
            : (sub.assignee_id ? [{ id: sub.assignee_id }] : []),
          validUsersMap
        );
        const subPrimary = subAssignees[0] || null;
        const subReviewer = sub.reviewer_id ? validUsersMap.get(Number(sub.reviewer_id)) : null;
        const subStatus = is_draft ? 'DRAFT' : normalizeStatusKey(sub.status || 'TO DO');
        const subSeq = await nextSequence('task');
        const subCode = `TSK-${String(subSeq).padStart(4, '0')}`;

        const subRes = await client.query(
          `INSERT INTO tasks (
            tenant_id, task_code, parent_task_id, root_task_id, depth, title, description,
            project_id, project_name, priority, status, progress, department, task_type,
            assignee_id, assignee_name, assignees, reviewer_id, reviewer_name,
            estimated_hours, actual_hours, due_date, start_date, position, created_by, updated_by, completed_at
          ) VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,0,$12,$13,$14,$15,$16::jsonb,$17,$18,$19,0,$20,$21,$22,$23,$23,$24
          ) RETURNING *`,
          [
            tenantId,
            subCode,
            parentId,
            mainTask.id,
            depth,
            subTitle,
            sub.description || '',
            mainTask.project_id,
            mainTask.project_name,
            normalizePriorityKey(sub.priority || priority),
            subStatus,
            department || null,
            task_type || 'General',
            subPrimary ? subPrimary.id : null,
            subPrimary ? subPrimary.name : null,
            JSON.stringify(subAssignees),
            subReviewer ? subReviewer.id : null,
            subReviewer ? subReviewer.name : null,
            Number(sub.estimated_hours || 0),
            sub.due_date || null,
            sub.start_date || null,
            idx,
            req.user.id,
            subStatus === 'COMPLETED' ? new Date().toISOString() : null,
          ]
        );
        const createdSub = subRes.rows[0];
        createdSubtaskIds.push(createdSub.id);
        for (const a of subAssignees) notifyUserIds.add(a.id);

        const subLegacyChecklist = await insertChecklistsForTask(client, {
          tenantId,
          taskId: createdSub.id,
          checklists: sub.checklists || [],
          validUsersMap,
          user: req.user,
        });
        if (subLegacyChecklist.length > 0) {
          await client.query(
            'UPDATE tasks SET checklist = $1::jsonb WHERE id = $2',
            [JSON.stringify(subLegacyChecklist), createdSub.id]
          );
        }

        if (Array.isArray(sub.subtasks) && sub.subtasks.length > 0) {
          await insertSubtasks(sub.subtasks, createdSub.id, depth + 1);
        }
        await recalculateTaskProgress(client, createdSub.id, tenantId);
      }
    }

    await insertSubtasks(subtasks, mainTask.id, 1);
    const finalProgress = await recalculateTaskProgress(client, mainTask.id, tenantId);

    await client.query(
      `INSERT INTO task_activity_logs (tenant_id, task_id, user_id, actor_name, action, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        tenantId,
        mainTask.id,
        req.user.id || null,
        req.user.name || 'System',
        is_draft ? 'draft_saved' : 'created',
        is_draft
          ? `Saved draft ${taskCode} (${createdSubtaskIds.length} subtask(s))`
          : `Created ${taskCode} with ${createdSubtaskIds.length} subtask(s) and ${Array.isArray(checklists) ? checklists.length : 0} checklist(s)`,
      ]
    );

    await client.query('COMMIT');

    // Only send notifications when NOT saving as draft
    if (!is_draft) {
      for (const uid of notifyUserIds) {
        await createNotification({
          userId: uid,
          category: 'task',
          title: `New task assigned: ${mainTask.title}`,
          message: `${req.user.name} assigned you ${taskCode}`,
          link: '/tasks',
        });
      }
    }

    const checklistsByTask = await fetchChecklistsForTasks([mainTask.id, ...createdSubtaskIds], tenantId);
    const subRows = createdSubtaskIds.length > 0
      ? (await db.query('SELECT * FROM tasks WHERE id = ANY($1::int[]) ORDER BY position ASC, id ASC', [createdSubtaskIds])).rows
      : [];

    res.status(201).json({
      ...mainTask,
      progress: finalProgress,
      checklists: checklistsByTask.get(mainTask.id) || [],
      subtasks: subRows.map((s) => ({ ...s, checklists: checklistsByTask.get(s.id) || [] })),
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    logger.error('Error in POST /api/tasks/builder', { error: err.message });
    res.status(err.status || 500).json({ error: err.message || 'Failed to save task' });
  } finally {
    client.release();
  }
});

// POST /api/tasks (backward-compatible + extended fields)
router.post('/', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const {
      title,
      description = '',
      project_id = null,
      project_name = 'Internal',
      priority = 'NORMAL',
      status = 'OPEN',
      progress = 0,
      department = null,
      task_type = 'General',
      assignee_id = null,
      assignee_name = null,
      assignees = [],
      reviewer_id = null,
      reviewer_name = null,
      labels = [],
      tags = [],
      custom_fields = {},
      checklist = [],
      dependencies = [],
      watchers = [],
      attachments = [],
      recurrence_rule = null,
      approval_state = 'None',
      estimated_hours = 0,
      actual_hours = 0,
      is_backlog = false,
      parent_task_id = null,
      start_date = null,
      due_date = null,
    } = req.body;

    if (!title || !String(title).trim()) return res.status(400).json({ error: 'Task title is required' });
    const seq = await nextSequence('task');
    const taskCode = `TSK-${String(seq).padStart(4, '0')}`;
    const normStatus = normalizeStatusKey(status);
    const normPriority = normalizePriorityKey(priority);

    const { rows } = await db.query(
      `INSERT INTO tasks (
        tenant_id, task_code, title, description, project_id, project_name, priority,
        status, progress, department, task_type, assignee_id, assignee_name,
        assignees, reviewer_id, reviewer_name, labels, tags, custom_fields,
        checklist, dependencies, watchers, attachments, recurrence_rule, approval_state,
        estimated_hours, actual_hours, is_backlog, parent_task_id, start_date, due_date,
        created_by, completed_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15,$16,$17::jsonb,$18::jsonb,$19::jsonb,
        $20::jsonb,$21::jsonb,$22::jsonb,$23::jsonb,$24::jsonb,$25,$26,$27,$28,$29,$30,$31,$32,$33
      ) RETURNING *`,
      [
        tenantId, taskCode, String(title).trim(), description, project_id || null, project_name || 'Internal',
        normPriority, normStatus, Number(progress || (normStatus === 'COMPLETED' ? 100 : 0)),
        department, task_type, assignee_id || null, assignee_name || null,
        JSON.stringify(assignees), reviewer_id || null, reviewer_name || null,
        JSON.stringify(labels), JSON.stringify(tags), JSON.stringify(custom_fields),
        JSON.stringify(checklist), JSON.stringify(dependencies), JSON.stringify(watchers),
        JSON.stringify(attachments), recurrence_rule ? JSON.stringify(recurrence_rule) : null,
        approval_state, Number(estimated_hours || 0), Number(actual_hours || 0),
        Boolean(is_backlog), parent_task_id || null, start_date || null, due_date || null,
        req.user.id, normStatus === 'COMPLETED' ? new Date().toISOString() : null,
      ]
    );

    const created = rows[0];
    await logActivity(created.id, req.user, 'created', `Created ${taskCode}: ${created.title}`);

    if (assignee_id) {
      await createNotification({
        userId: assignee_id,
        category: 'task',
        title: `New task assigned: ${created.title}`,
        message: `${req.user.name} assigned you ${taskCode}`,
        link: '/tasks',
      });
    }

    res.status(201).json(created);
  } catch (err) {
    logger.error('Error creating task', { error: err.message });
    res.status(500).json({ error: 'Failed to create task' });
  }
});

// PUT /api/tasks/:id (backward-compatible + extended fields + activity logging)
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const tenantId = getTenantId(req);
    const existingRes = await db.query('SELECT * FROM tasks WHERE id = $1 AND tenant_id = $2', [id, tenantId]);
    if (existingRes.rows.length === 0) return res.status(404).json({ error: 'Task not found' });
    const prev = existingRes.rows[0];
    const admin = isAdmin(req.user);

    if (!admin) {
      const forbiddenKeys = [
        'title', 'description', 'project_id', 'project_name', 'priority', 'status',
        'department', 'task_type', 'assignee_id', 'assignee_name', 'assignees',
        'reviewer_id', 'reviewer_name', 'labels', 'tags', 'custom_fields',
        'checklist', 'dependencies', 'watchers', 'recurrence_rule',
        'approval_state', 'estimated_hours', 'is_backlog', 'is_archived',
        'start_date', 'due_date', 'position', 'progress',
      ];
      const attempted = forbiddenKeys.filter((k) => req.body[k] !== undefined);
      if (attempted.length > 0) {
        return res.status(403).json({
          error: `Employees cannot modify task configuration or bypass workflow status (${attempted.join(', ')}). Use the workflow action buttons instead.`,
        });
      }
      const prevStatus = normalizeStatusKey(prev.status);
      if (prevStatus === 'IN REVIEW' || prevStatus === 'UNDER REVIEW' || prevStatus === 'COMPLETED') {
        return res.status(403).json({
          error: `Task is locked while status is "${prevStatus}".`,
        });
      }
    }

    const {
      title, description, project_id, project_name, priority, status, progress,
      department, task_type, assignee_id, assignee_name, assignees,
      reviewer_id, reviewer_name, labels, tags, custom_fields, checklist,
      dependencies, watchers, attachments, recurrence_rule, approval_state,
      estimated_hours, actual_hours, is_backlog, is_archived, position,
      start_date, due_date,
    } = req.body;

    const nextStatus = status !== undefined ? normalizeStatusKey(status) : null;
    const nextPriority = priority !== undefined ? normalizePriorityKey(priority) : null;
    // Progress is ALWAYS calculated automatically from subtasks & checklists (never manually overridden!)
    const nextProgress = nextStatus === 'COMPLETED' ? 100 : null;
    const completedAtExpr = nextStatus === 'COMPLETED'
      ? 'COALESCE(completed_at, CURRENT_TIMESTAMP)'
      : (nextStatus && nextStatus !== 'COMPLETED' ? 'NULL' : 'completed_at');

    const { rows } = await db.query(
      `UPDATE tasks
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           project_id = CASE WHEN $3::boolean THEN $4::int ELSE project_id END,
           project_name = COALESCE($5, project_name),
           priority = COALESCE($6, priority),
           status = COALESCE($7, status),
           progress = COALESCE($8, progress),
           department = COALESCE($9, department),
           task_type = COALESCE($10, task_type),
           assignee_id = CASE WHEN $11::boolean THEN $12::int ELSE assignee_id END,
           assignee_name = CASE WHEN $13::boolean THEN $14 ELSE assignee_name END,
           assignees = CASE WHEN $15::jsonb IS NOT NULL THEN $15::jsonb ELSE assignees END,
           reviewer_id = COALESCE($16, reviewer_id),
           reviewer_name = COALESCE($17, reviewer_name),
           labels = CASE WHEN $18::jsonb IS NOT NULL THEN $18::jsonb ELSE labels END,
           tags = CASE WHEN $19::jsonb IS NOT NULL THEN $19::jsonb ELSE tags END,
           custom_fields = CASE WHEN $20::jsonb IS NOT NULL THEN $20::jsonb ELSE custom_fields END,
           checklist = CASE WHEN $21::jsonb IS NOT NULL THEN $21::jsonb ELSE checklist END,
           dependencies = CASE WHEN $22::jsonb IS NOT NULL THEN $22::jsonb ELSE dependencies END,
           watchers = CASE WHEN $23::jsonb IS NOT NULL THEN $23::jsonb ELSE watchers END,
           attachments = CASE WHEN $24::jsonb IS NOT NULL THEN $24::jsonb ELSE attachments END,
           recurrence_rule = CASE WHEN $25::boolean THEN $26::jsonb ELSE recurrence_rule END,
           approval_state = COALESCE($27, approval_state),
           estimated_hours = COALESCE($28, estimated_hours),
           actual_hours = COALESCE($29, actual_hours),
           is_backlog = COALESCE($30, is_backlog),
           is_archived = COALESCE($31, is_archived),
           position = COALESCE($32, position),
           start_date = CASE WHEN $33::boolean THEN $34::date ELSE start_date END,
           due_date = CASE WHEN $35::boolean THEN $36::date ELSE due_date END,
           completed_at = ${completedAtExpr},
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $37 AND tenant_id = $38
       RETURNING *`,
      [
        title ?? null, description ?? null,
        project_id !== undefined, project_id || null,
        project_name ?? null,
        nextPriority, nextStatus, nextProgress,
        department ?? null, task_type ?? null,
        assignee_id !== undefined, assignee_id || null,
        assignee_name !== undefined, assignee_name || null,
        assignees !== undefined ? JSON.stringify(assignees) : null,
        reviewer_id ?? null, reviewer_name ?? null,
        labels !== undefined ? JSON.stringify(labels) : null,
        tags !== undefined ? JSON.stringify(tags) : null,
        custom_fields !== undefined ? JSON.stringify(custom_fields) : null,
        checklist !== undefined ? JSON.stringify(checklist) : null,
        dependencies !== undefined ? JSON.stringify(dependencies) : null,
        watchers !== undefined ? JSON.stringify(watchers) : null,
        attachments !== undefined ? JSON.stringify(attachments) : null,
        recurrence_rule !== undefined, recurrence_rule ? JSON.stringify(recurrence_rule) : null,
        approval_state ?? null,
        estimated_hours !== undefined ? Number(estimated_hours) : null,
        actual_hours !== undefined ? Number(actual_hours) : null,
        is_backlog !== undefined ? Boolean(is_backlog) : null,
        is_archived !== undefined ? Boolean(is_archived) : null,
        position !== undefined ? Number(position) : null,
        start_date !== undefined, start_date || null,
        due_date !== undefined, due_date || null,
        id, tenantId,
      ]
    );

    const updated = rows[0];
    if (nextStatus && nextStatus !== normalizeStatusKey(prev.status)) {
      await logActivity(id, req.user, 'status_changed', `Changed status from ${prev.status} to ${nextStatus}`);
    } else if (nextPriority && nextPriority !== normalizePriorityKey(prev.priority)) {
      await logActivity(id, req.user, 'priority_changed', `Changed priority from ${prev.priority} to ${nextPriority}`);
    } else if (approval_state && approval_state !== prev.approval_state) {
      await logActivity(id, req.user, 'approval_updated', `Approval state set to ${approval_state}`);
    } else {
      await logActivity(id, req.user, 'updated', 'Updated task details');
    }

    res.json(updated);
  } catch (err) {
    logger.error('Error updating task', { error: err.message });
    res.status(500).json({ error: 'Failed to update task' });
  }
});

// PATCH /api/tasks/:id/position — fast Kanban drag & drop persistence (admin/manager only)
router.patch('/:id/position', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) {
      return res.status(403).json({ error: 'Employees cannot bypass workflow status transitions by dragging cards.' });
    }
    const { id } = req.params;
    const { status, position = 0 } = req.body;
    const normStatus = status ? normalizeStatusKey(status) : null;
    const isDone = normStatus === 'COMPLETED';
    const { rows } = await db.query(
      `UPDATE tasks
       SET status = COALESCE($1, status),
           position = $2,
           progress = CASE WHEN $3 THEN 100 ELSE progress END,
           completed_at = CASE WHEN $3 THEN COALESCE(completed_at, CURRENT_TIMESTAMP) ELSE completed_at END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4 AND tenant_id = $5
       RETURNING *`,
      [normStatus, Number(position), isDone, id, getTenantId(req)]
    );
    if (!rows.length) return res.status(404).json({ error: 'Task not found' });
    if (normStatus) {
      await logActivity(id, req.user, 'moved', `Moved task to ${normStatus}`);
    }
    res.json(rows[0]);
  } catch (err) {
    logger.error('Error moving task', { error: err.message });
    res.status(500).json({ error: 'Failed to move task' });
  }
});

// POST /api/tasks/:id/duplicate
router.post('/:id/duplicate', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const srcRes = await db.query('SELECT * FROM tasks WHERE id = $1 AND tenant_id = $2', [req.params.id, tenantId]);
    if (!srcRes.rows.length) return res.status(404).json({ error: 'Task not found' });
    const src = srcRes.rows[0];
    const seq = await nextSequence('task');
    const taskCode = `TSK-${String(seq).padStart(4, '0')}`;
    const { rows } = await db.query(
      `INSERT INTO tasks (
        tenant_id, task_code, title, description, project_id, project_name, priority, status,
        progress, department, task_type, assignee_id, assignee_name, assignees, labels, tags,
        custom_fields, checklist, estimated_hours, is_backlog, start_date, due_date, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,'OPEN',0,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb,$17,$18,$19,$20,$21)
      RETURNING *`,
      [
        tenantId, taskCode, `${src.title} (Copy)`, src.description, src.project_id, src.project_name,
        src.priority, src.department, src.task_type, src.assignee_id, src.assignee_name,
        JSON.stringify(src.assignees || []), JSON.stringify(src.labels || []), JSON.stringify(src.tags || []),
        JSON.stringify(src.custom_fields || {}), JSON.stringify((src.checklist || []).map((c) => ({ ...c, done: false }))),
        src.estimated_hours || 0, src.is_backlog || false, src.start_date, src.due_date, req.user.id,
      ]
    );
    await logActivity(rows[0].id, req.user, 'duplicated', `Duplicated from ${src.task_code}`);
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error duplicating task', { error: err.message });
    res.status(500).json({ error: 'Failed to duplicate task' });
  }
});

// POST /api/tasks/:id/subtasks (admin/manager only)
router.post('/:id/subtasks', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) {
      return res.status(403).json({ error: 'Only admins or managers can add subtasks.' });
    }
    const parentId = Number(req.params.id);
    const tenantId = getTenantId(req);
    const parentRes = await db.query('SELECT * FROM tasks WHERE id = $1 AND tenant_id = $2', [parentId, tenantId]);
    if (!parentRes.rows.length) return res.status(404).json({ error: 'Parent task not found' });
    const parent = parentRes.rows[0];
    const { title, priority = 'NORMAL', assignee_id = null, assignee_name = null, due_date = null } = req.body;
    if (!title || !String(title).trim()) return res.status(400).json({ error: 'Subtask title is required' });
    const seq = await nextSequence('task');
    const taskCode = `TSK-${String(seq).padStart(4, '0')}`;
    const { rows } = await db.query(
      `INSERT INTO tasks (
        tenant_id, task_code, parent_task_id, title, project_id, project_name,
        priority, status, assignee_id, assignee_name, due_date, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,'TO DO',$8,$9,$10,$11) RETURNING *`,
      [
        tenantId, taskCode, parentId, String(title).trim(), parent.project_id, parent.project_name,
        normalizePriorityKey(priority), assignee_id || parent.assignee_id,
        assignee_name || parent.assignee_name, due_date || parent.due_date, req.user.id,
      ]
    );
    await logActivity(parentId, req.user, 'subtask_added', `Added subtask: ${title}`);
    const recalcClient = await db.pool.connect();
    try {
      await recalculateTaskProgress(recalcClient, parentId, tenantId);
    } finally {
      recalcClient.release();
    }
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating subtask', { error: err.message });
    res.status(500).json({ error: 'Failed to create subtask' });
  }
});

// POST /api/tasks/:id/checklists — create a checklist (admin/manager only)
router.post('/:id/checklists', authenticate, async (req, res) => {
  if (!isAdmin(req.user)) {
    return res.status(403).json({ error: 'Only admins or managers can create checklist structures.' });
  }
  const client = await db.pool.connect();
  try {
    const taskId = Number(req.params.id);
    const tenantId = getTenantId(req);
    const { title, description = '', items = [] } = req.body;
    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Checklist title is required' });
    }
    const taskRes = await client.query('SELECT id FROM tasks WHERE id = $1 AND tenant_id = $2', [taskId, tenantId]);
    if (!taskRes.rows.length) return res.status(404).json({ error: 'Task not found' });

    await client.query('BEGIN');
    const validUsersMap = await fetchValidUsersMap(client, tenantId);
    await insertChecklistsForTask(client, {
      tenantId,
      taskId,
      checklists: [{ title, description, items }],
      validUsersMap,
      user: req.user,
    });
    const progress = await recalculateTaskProgress(client, taskId, tenantId);
    await client.query('COMMIT');

    const map = await fetchChecklistsForTasks([taskId], tenantId);
    res.status(201).json({ checklists: map.get(taskId) || [], progress });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    logger.error('Error creating checklist', { error: err.message });
    res.status(500).json({ error: 'Failed to create checklist' });
  } finally {
    client.release();
  }
});

// PATCH /api/tasks/:id/checklist-items/:itemId — toggle/edit individual checklist item & recalculate progress
router.patch('/:id/checklist-items/:itemId', authenticate, async (req, res) => {
  const client = await db.pool.connect();
  try {
    const taskId = Number(req.params.id);
    const itemId = Number(req.params.itemId);
    const tenantId = getTenantId(req);

    const existingRes = await client.query(
      'SELECT * FROM task_checklist_items WHERE id = $1 AND task_id = $2 AND tenant_id = $3',
      [itemId, taskId, tenantId]
    );
    if (!existingRes.rows.length) return res.status(404).json({ error: 'Checklist item not found' });
    const prev = existingRes.rows[0];
    const admin = isAdmin(req.user);

    const { is_completed, title, assignee_id, due_date } = req.body;
    if (!admin) {
      if (title !== undefined || assignee_id !== undefined || due_date !== undefined) {
        return res.status(403).json({ error: 'Employees cannot rename, reassign, or change deadlines on checklist items.' });
      }
      if (prev.assignee_id && Number(prev.assignee_id) !== Number(req.user.id)) {
        return res.status(403).json({ error: 'You can only complete checklist items assigned to you.' });
      }
      const parentTaskRes = await client.query('SELECT status FROM tasks WHERE id = $1 AND tenant_id = $2', [taskId, tenantId]);
      const pStatus = normalizeStatusKey(parentTaskRes.rows[0]?.status);
      if (pStatus === 'IN REVIEW' || pStatus === 'UNDER REVIEW' || pStatus === 'COMPLETED' || pStatus === 'REJECTED') {
        return res.status(403).json({ error: `Checklist items are locked while task is "${pStatus}".` });
      }
    }

    await client.query('BEGIN');
    let nextAssigneeId = prev.assignee_id;
    let nextAssigneeName = prev.assignee_name;
    if (assignee_id !== undefined) {
      if (assignee_id === null || assignee_id === '') {
        nextAssigneeId = null;
        nextAssigneeName = null;
      } else {
        const validUsersMap = await fetchValidUsersMap(client, tenantId);
        const u = validUsersMap.get(Number(assignee_id));
        if (!u) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'Invalid assignee' });
        }
        nextAssigneeId = u.id;
        nextAssigneeName = u.name;
      }
    }

    const nextDone = is_completed !== undefined ? Boolean(is_completed) : prev.is_completed;
    const { rows } = await client.query(
      `UPDATE task_checklist_items
       SET title = COALESCE($1, title),
           assignee_id = $2,
           assignee_name = $3,
           due_date = CASE WHEN $4::boolean THEN $5::date ELSE due_date END,
           is_completed = $6,
           completed_by = CASE WHEN $6 THEN COALESCE(completed_by, $7) ELSE NULL END,
           completed_by_name = CASE WHEN $6 THEN COALESCE(completed_by_name, $8) ELSE NULL END,
           completed_at = CASE WHEN $6 THEN COALESCE(completed_at, CURRENT_TIMESTAMP) ELSE NULL END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $9 AND task_id = $10 AND tenant_id = $11
       RETURNING *`,
      [
        title !== undefined ? String(title).trim() : null,
        nextAssigneeId,
        nextAssigneeName,
        due_date !== undefined,
        due_date || null,
        nextDone,
        req.user.id || null,
        req.user.name || null,
        itemId,
        taskId,
        tenantId,
      ]
    );
    const progress = await recalculateTaskProgress(client, taskId, tenantId);
    await client.query('COMMIT');
    res.json({ item: rows[0], progress });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    logger.error('Error updating checklist item', { error: err.message });
    res.status(500).json({ error: 'Failed to update checklist item' });
  } finally {
    client.release();
  }
});

// DELETE /api/tasks/:id/checklists/:checklistId (admin/manager only)
router.delete('/:id/checklists/:checklistId', authenticate, async (req, res) => {
  if (!isAdmin(req.user)) {
    return res.status(403).json({ error: 'Only admins or managers can delete checklists.' });
  }
  const client = await db.pool.connect();
  try {
    const taskId = Number(req.params.id);
    const checklistId = Number(req.params.checklistId);
    const tenantId = getTenantId(req);
    await client.query('BEGIN');
    await client.query('DELETE FROM task_checklist_items WHERE checklist_id = $1 AND task_id = $2 AND tenant_id = $3', [checklistId, taskId, tenantId]);
    await client.query('DELETE FROM task_checklists WHERE id = $1 AND task_id = $2 AND tenant_id = $3', [checklistId, taskId, tenantId]);
    const progress = await recalculateTaskProgress(client, taskId, tenantId);
    await client.query('COMMIT');
    res.json({ success: true, progress });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    logger.error('Error deleting checklist', { error: err.message });
    res.status(500).json({ error: 'Failed to delete checklist' });
  } finally {
    client.release();
  }
});

// Time logs
router.get('/:id/time-logs', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query(
      'SELECT * FROM task_time_logs WHERE task_id = $1 AND tenant_id = $2 ORDER BY logged_at DESC',
      [req.params.id, getTenantId(req)]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch time logs' });
  }
});

router.post('/:id/time-logs', authenticate, async (req, res) => {
  try {
    const taskId = Number(req.params.id);
    const tenantId = getTenantId(req);
    const hours = Number(req.body.hours || 0);
    if (!Number.isFinite(hours) || hours <= 0) {
      return res.status(400).json({ error: 'Hours must be greater than 0' });
    }
    const { rows } = await db.query(
      `INSERT INTO task_time_logs (tenant_id, task_id, user_id, user_name, hours, note)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [tenantId, taskId, req.user.id, req.user.name, hours, req.body.note || '']
    );
    await db.query(
      `UPDATE tasks
       SET actual_hours = COALESCE((SELECT SUM(hours) FROM task_time_logs WHERE task_id = $1), 0),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND tenant_id = $2`,
      [taskId, tenantId]
    );
    await logActivity(taskId, req.user, 'time_logged', `Logged ${hours}h${req.body.note ? `: ${req.body.note}` : ''}`);
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error logging time', { error: err.message });
    res.status(500).json({ error: 'Failed to log time' });
  }
});

router.delete('/:id/time-logs/:logId', authenticate, async (req, res) => {
  try {
    const taskId = Number(req.params.id);
    const tenantId = getTenantId(req);
    await db.query('DELETE FROM task_time_logs WHERE id = $1 AND task_id = $2 AND tenant_id = $3', [req.params.logId, taskId, tenantId]);
    await db.query(
      `UPDATE tasks
       SET actual_hours = COALESCE((SELECT SUM(hours) FROM task_time_logs WHERE task_id = $1), 0),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND tenant_id = $2`,
      [taskId, tenantId]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete time log' });
  }
});

// GET /api/tasks/:id/activity
router.get('/:id/activity', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query(
      'SELECT * FROM task_activity_logs WHERE task_id = $1 AND tenant_id = $2 ORDER BY created_at DESC LIMIT 100',
      [req.params.id, getTenantId(req)]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch activity' });
  }
});

// POST /api/tasks/:id/comments
router.post('/:id/comments', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { comment = '', attachments = [], mentions = [] } = req.body;
    if (!String(comment).trim() && (!Array.isArray(attachments) || attachments.length === 0)) {
      return res.status(400).json({ error: 'Comment text or attachment is required' });
    }
    const { rows } = await db.query(
      `INSERT INTO task_comments (task_id, user_id, author_name, comment, attachments, mentions)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb) RETURNING *`,
      [
        id,
        req.user.id,
        req.user.name,
        String(comment).trim(),
        JSON.stringify(Array.isArray(attachments) ? attachments : []),
        JSON.stringify(Array.isArray(mentions) ? mentions : []),
      ]
    );
    await logActivity(id, req.user, 'commented', String(comment || 'Shared attachment').trim().slice(0, 120));
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error adding task comment', { error: err.message });
    res.status(500).json({ error: 'Failed to add comment' });
  }
});

// DELETE /api/tasks/:id (admin/manager only)
router.delete('/:id', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) {
      return res.status(403).json({ error: 'Employees cannot delete assigned tasks.' });
    }
    const { id } = req.params;
    const { rowCount } = await db.query('DELETE FROM tasks WHERE id = $1 AND tenant_id = $2', [id, getTenantId(req)]);
    if (rowCount === 0) return res.status(404).json({ error: 'Task not found' });
    res.json({ message: 'Task deleted successfully' });
  } catch (err) {
    logger.error('Error deleting task', { error: err.message });
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

module.exports = router;
