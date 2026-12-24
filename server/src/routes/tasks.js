const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate, isAdmin } = require('../middleware/auth');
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
    const { rows } = await db.query(
      'SELECT * FROM task_statuses WHERE tenant_id = $1 ORDER BY position ASC, id ASC',
      [getTenantId(req)]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch statuses' });
  }
});

router.post('/config/statuses', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Admin access required' });
    const { label, color = '#7157DB', category = 'active', is_closed = false } = req.body;
    if (!label || !String(label).trim()) return res.status(400).json({ error: 'Status label is required' });
    const statusKey = String(label).trim().toUpperCase().replace(/\s+/g, ' ');
    const maxPos = await db.query('SELECT COALESCE(MAX(position), 0)::int AS p FROM task_statuses WHERE tenant_id = $1', [getTenantId(req)]);
    const { rows } = await db.query(
      `INSERT INTO task_statuses (tenant_id, status_key, label, color, category, position, is_closed)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (tenant_id, status_key) DO UPDATE SET label = EXCLUDED.label, color = EXCLUDED.color, category = EXCLUDED.category, is_closed = EXCLUDED.is_closed
       RETURNING *`,
      [getTenantId(req), statusKey, String(label).trim(), color, category, maxPos.rows[0].p + 1, Boolean(is_closed)]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save status' });
  }
});

router.put('/config/statuses/:id', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Admin access required' });
    const { label, color, category, position, is_closed } = req.body;
    const { rows } = await db.query(
      `UPDATE task_statuses
       SET label = COALESCE($1, label),
           color = COALESCE($2, color),
           category = COALESCE($3, category),
           position = COALESCE($4, position),
           is_closed = COALESCE($5, is_closed)
       WHERE id = $6 AND tenant_id = $7
       RETURNING *`,
      [label ?? null, color ?? null, category ?? null, position ?? null, is_closed ?? null, req.params.id, getTenantId(req)]
    );
    if (!rows.length) return res.status(404).json({ error: 'Status not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update status' });
  }
});

router.delete('/config/statuses/:id', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Admin access required' });
    await db.query('DELETE FROM task_statuses WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete status' });
  }
});

router.post('/config/labels', authenticate, async (req, res) => {
  try {
    const { name, color = '#7157DB' } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Label name is required' });
    const { rows } = await db.query(
      `INSERT INTO task_labels (tenant_id, name, color)
       VALUES ($1, $2, $3)
       ON CONFLICT (tenant_id, name) DO UPDATE SET color = EXCLUDED.color
       RETURNING *`,
      [getTenantId(req), String(name).trim(), color]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save label' });
  }
});

router.delete('/config/labels/:id', authenticate, async (req, res) => {
  try {
    await db.query('DELETE FROM task_labels WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete label' });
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
    // Enforce backend RBAC: non-admins can ONLY see tasks assigned to them
    if (mine === 'true' || !isAdmin(req.user)) {
      params.push(req.user.id);
      const idIdx = params.length;
      params.push(JSON.stringify([{ id: req.user.id }]));
      const arrIdIdx = params.length;
      params.push(JSON.stringify([{ name: req.user.name }]));
      const arrNameIdx = params.length;
      params.push(String(req.user.name || '').toLowerCase());
      const nameIdx = params.length;
      query += ` AND (t.assignee_id = $${idIdx} OR LOWER(COALESCE(t.assignee_name, '')) = $${nameIdx} OR COALESCE(t.assignees, '[]'::jsonb) @> $${arrIdIdx}::jsonb OR COALESCE(t.assignees, '[]'::jsonb) @> $${arrNameIdx}::jsonb)`;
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

// GET /api/tasks/:id (returns task + comments + subtasks + activity + time_logs)
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const tenantId = getTenantId(req);
    const { rows } = await db.query('SELECT * FROM tasks WHERE id = $1 AND tenant_id = $2', [id, tenantId]);
    if (rows.length === 0) return res.status(404).json({ error: 'Task not found' });

    const [comments, subtasks, activity, timeLogs] = await Promise.all([
      db.query('SELECT * FROM task_comments WHERE task_id = $1 ORDER BY created_at ASC', [id]),
      db.query('SELECT * FROM tasks WHERE parent_task_id = $1 AND NOT COALESCE(is_archived, FALSE) ORDER BY position ASC, id ASC', [id]),
      db.query('SELECT * FROM task_activity_logs WHERE task_id = $1 ORDER BY created_at DESC LIMIT 50', [id]),
      db.query('SELECT * FROM task_time_logs WHERE task_id = $1 ORDER BY logged_at DESC', [id]),
    ]);

    res.json({
      ...rows[0],
      comments: comments.rows,
      subtasks: subtasks.rows,
      activity: activity.rows,
      time_logs: timeLogs.rows,
    });
  } catch (err) {
    logger.error('Error fetching task', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch task' });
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
    const nextProgress = progress !== undefined
      ? Number(progress)
      : (nextStatus === 'COMPLETED' ? 100 : null);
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

// PATCH /api/tasks/:id/position — fast Kanban drag & drop persistence
router.patch('/:id/position', authenticate, async (req, res) => {
  try {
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

// POST /api/tasks/:id/subtasks
router.post('/:id/subtasks', authenticate, async (req, res) => {
  try {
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
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating subtask', { error: err.message });
    res.status(500).json({ error: 'Failed to create subtask' });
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

// DELETE /api/tasks/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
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
