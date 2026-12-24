const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/projects
router.get('/', async (req, res) => {
  try {
    const { limit, status, category, search } = req.query;
    let query = 'SELECT * FROM projects WHERE 1=1';
    const params = [];

    if (status && status !== 'All') {
      if (status === 'In Progress') {
        params.push('In Progress', 'Planning');
        query += ` AND status IN ($${params.length - 1}, $${params.length})`;
      } else {
        params.push(status);
        query += ` AND status = $${params.length}`;
      }
    }
    if (category && category !== 'All') {
      params.push(category);
      query += ` AND (category = $${params.length} OR service = $${params.length})`;
    }
    if (search) {
      params.push(`%${search}%`);
      query += ` AND (title ILIKE $${params.length} OR client_name ILIKE $${params.length} OR project_code ILIKE $${params.length} OR service ILIKE $${params.length})`;
    }

    query += ' ORDER BY id ASC';

    if (limit) {
      params.push(parseInt(limit, 10));
      query += ` LIMIT $${params.length}`;
    }

    const { rows } = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error('Error fetching projects:', err);
    res.status(500).json({ error: 'Failed to fetch projects' });
  }
});

// Ensure extended JSONB columns exist on projects table
async function ensureProjectColumns() {
  try {
    await db.query(`
      ALTER TABLE projects
      ADD COLUMN IF NOT EXISTS tasks JSONB DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS files JSONB DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS activity_log JSONB DEFAULT '[]'::jsonb
    `);
  } catch (err) {
    // Non-blocking notice
  }
}
ensureProjectColumns();

// GET /api/projects/:id
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const isNum = /^\d+$/.test(String(id));
    const { rows } = isNum
      ? await db.query('SELECT * FROM projects WHERE id = $1', [parseInt(id, 10)])
      : await db.query('SELECT * FROM projects WHERE LOWER(project_code) = LOWER($1)', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Project not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error('Error fetching project:', err);
    res.status(500).json({ error: 'Failed to fetch project' });
  }
});

// POST /api/projects
router.post('/', async (req, res) => {
  try {
    let {
      project_code,
      title,
      client_name,
      service,
      category,
      status,
      progress,
      start_date,
      due_date,
      days_left,
      budget,
      project_manager,
      team_members,
      description,
      icon_bg,
      icon_type,
      project_type,
      priority,
      estimated_hours,
      tags,
      thumbnail,
      settings,
      tasks,
      files,
      activity_log
    } = req.body;

    if (!project_code) {
      const countRes = await db.query('SELECT COUNT(*) FROM projects');
      const nextNum = parseInt(countRes.rows[0].count, 10) + 1;
      project_code = `PRJ-${String(nextNum).padStart(3, '0')}`;
    }

    const mgr = project_manager || 'Himanshu Chavda';
    const startVal = start_date || new Date().toISOString().split('T')[0];
    const defaultTasks = Array.isArray(tasks) && tasks.length > 0 ? tasks : [
      { id: `${Date.now()}-t1`, title: 'Requirements discovery & architecture review', assignee: mgr, priority: 'High', dueDate: startVal, done: false },
      { id: `${Date.now()}-t2`, title: 'Backend & database configuration', assignee: mgr, priority: 'Medium', dueDate: due_date || startVal, done: false },
      { id: `${Date.now()}-t3`, title: 'Quality assurance & deployment', assignee: mgr, priority: 'Medium', dueDate: due_date || startVal, done: false }
    ];
    const defaultFiles = Array.isArray(files) ? files : [];
    const defaultActivity = Array.isArray(activity_log) && activity_log.length > 0 ? activity_log : [
      { id: `${Date.now()}-a1`, action: `${mgr} created project "${title}"`, user: mgr, time: startVal }
    ];

    const { rows } = await db.query(
      `INSERT INTO projects (
        project_code, title, client_name, service, category, status,
        progress, start_date, due_date, days_left, budget, project_manager,
        team_members, description, icon_bg, icon_type,
        project_type, priority, estimated_hours, tags, thumbnail, settings,
        tasks, files, activity_log
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25) RETURNING *`,
      [
        project_code,
        title,
        client_name || 'Internal',
        service || category || 'Web Development',
        category || service || 'Web Development',
        status || 'In Progress',
        progress || 0,
        startVal,
        due_date || null,
        days_left || 'In Progress',
        budget || '₹2,50,000',
        mgr,
        JSON.stringify(team_members || []),
        description || '',
        icon_bg || 'bg-blue-600',
        icon_type || 'globe',
        project_type || 'External (Client)',
        priority || 'Medium',
        estimated_hours || '160',
        JSON.stringify(tags || []),
        thumbnail || null,
        JSON.stringify(settings || { enableTaskManagement: true, enableFileSharing: true, setAsConfidential: false, sendEmailNotifications: true }),
        JSON.stringify(defaultTasks),
        JSON.stringify(defaultFiles),
        JSON.stringify(defaultActivity)
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error('Error creating project:', err);
    res.status(500).json({ error: 'Failed to create project' });
  }
});

// Helper for PUT / PATCH project updates
async function updateProjectHandler(req, res) {
  try {
    const { id } = req.params;
    const {
      project_code,
      title,
      client_name,
      service,
      category,
      status,
      progress,
      start_date,
      due_date,
      days_left,
      budget,
      project_manager,
      team_members,
      description,
      icon_bg,
      icon_type,
      project_type,
      priority,
      estimated_hours,
      tags,
      thumbnail,
      settings,
      tasks,
      files,
      activity_log
    } = req.body;

    const { rows } = await db.query(
      `UPDATE projects 
       SET project_code = COALESCE($1, project_code),
           title = COALESCE($2, title),
           client_name = COALESCE($3, client_name),
           service = COALESCE($4, service),
           category = COALESCE($5, category),
           status = COALESCE($6, status),
           progress = COALESCE($7, progress),
           start_date = COALESCE($8, start_date),
           due_date = COALESCE($9, due_date),
           days_left = COALESCE($10, days_left),
           budget = COALESCE($11, budget),
           project_manager = COALESCE($12, project_manager),
           team_members = CASE WHEN $13::jsonb IS NOT NULL THEN $13::jsonb ELSE team_members END,
           description = COALESCE($14, description),
           icon_bg = COALESCE($15, icon_bg),
           icon_type = COALESCE($16, icon_type),
           project_type = COALESCE($17, project_type),
           priority = COALESCE($18, priority),
           estimated_hours = COALESCE($19, estimated_hours),
           tags = CASE WHEN $20::jsonb IS NOT NULL THEN $20::jsonb ELSE tags END,
           thumbnail = COALESCE($21, thumbnail),
           settings = CASE WHEN $22::jsonb IS NOT NULL THEN $22::jsonb ELSE settings END,
           tasks = CASE WHEN $23::jsonb IS NOT NULL THEN $23::jsonb ELSE tasks END,
           files = CASE WHEN $24::jsonb IS NOT NULL THEN $24::jsonb ELSE files END,
           activity_log = CASE WHEN $25::jsonb IS NOT NULL THEN $25::jsonb ELSE activity_log END
       WHERE id = $26 RETURNING *`,
      [
        project_code ?? null,
        title ?? null,
        client_name ?? null,
        service ?? null,
        category ?? null,
        status ?? null,
        progress !== undefined ? progress : null,
        start_date ?? null,
        due_date ?? null,
        days_left ?? null,
        budget ?? null,
        project_manager ?? null,
        team_members !== undefined ? JSON.stringify(team_members) : null,
        description ?? null,
        icon_bg ?? null,
        icon_type ?? null,
        project_type ?? null,
        priority ?? null,
        estimated_hours ?? null,
        tags !== undefined ? JSON.stringify(tags) : null,
        thumbnail ?? null,
        settings !== undefined ? JSON.stringify(settings) : null,
        tasks !== undefined ? JSON.stringify(tasks) : null,
        files !== undefined ? JSON.stringify(files) : null,
        activity_log !== undefined ? JSON.stringify(activity_log) : null,
        id
      ]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Project not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error('Error updating project:', err);
    res.status(500).json({ error: 'Failed to update project' });
  }
}

router.put('/:id', updateProjectHandler);
router.patch('/:id', updateProjectHandler);

// DELETE /api/projects/:id
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await db.query('DELETE FROM projects WHERE id = $1', [id]);
    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting project:', err);
    res.status(500).json({ error: 'Failed to delete project' });
  }
});

module.exports = router;
