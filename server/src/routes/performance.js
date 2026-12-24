const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate, isAdmin } = require('../middleware/auth');
const logger = require('../lib/logger');

// Cycles
router.get('/cycles', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM performance_cycles ORDER BY id DESC');
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching cycles', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch performance cycles' });
  }
});

router.post('/cycles', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'HR/Admin access required' });
    const { name, start_date = null, end_date = null, status = 'Active' } = req.body;
    if (!name) return res.status(400).json({ error: 'Cycle name is required' });
    const { rows } = await db.query(
      `INSERT INTO performance_cycles (name, start_date, end_date, status)
       VALUES ($1,$2,$3,$4) ON CONFLICT (name) DO UPDATE SET status = EXCLUDED.status RETURNING *`,
      [name, start_date, end_date, status]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating cycle', { error: err.message });
    res.status(500).json({ error: 'Failed to create cycle' });
  }
});

// Goals
router.get('/goals', authenticate, async (req, res) => {
  try {
    const { rows } = isAdmin(req.user)
      ? await db.query('SELECT * FROM performance_goals ORDER BY created_at DESC')
      : await db.query('SELECT * FROM performance_goals WHERE employee_id = $1 ORDER BY created_at DESC', [req.user.employee_id || '']);
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching goals', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch goals' });
  }
});

router.post('/goals', authenticate, async (req, res) => {
  try {
    const { cycle_id = null, employee_id, employee_name, title, description = '', target_value = '', current_value = '', progress = 0, status = 'In Progress', due_date = null } = req.body;
    if (!title) return res.status(400).json({ error: 'Goal title is required' });
    const { rows } = await db.query(
      `INSERT INTO performance_goals (cycle_id, employee_id, employee_name, title, description, target_value, current_value, progress, status, due_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [cycle_id, employee_id || req.user.employee_id || `USR-${req.user.id}`, employee_name || req.user.name, title, description, target_value, current_value, Number(progress || 0), status, due_date]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating goal', { error: err.message });
    res.status(500).json({ error: 'Failed to create goal' });
  }
});

router.put('/goals/:id', authenticate, async (req, res) => {
  try {
    const { title, description, target_value, current_value, progress, status, due_date } = req.body;
    const { rows } = await db.query(
      `UPDATE performance_goals
       SET title = COALESCE($1, title), description = COALESCE($2, description),
           target_value = COALESCE($3, target_value), current_value = COALESCE($4, current_value),
           progress = COALESCE($5, progress), status = COALESCE($6, status),
           due_date = COALESCE($7, due_date), updated_at = CURRENT_TIMESTAMP
       WHERE id = $8 RETURNING *`,
      [title ?? null, description ?? null, target_value ?? null, current_value ?? null, progress !== undefined ? Number(progress) : null, status ?? null, due_date ?? null, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Goal not found' });
    res.json(rows[0]);
  } catch (err) {
    logger.error('Error updating goal', { error: err.message });
    res.status(500).json({ error: 'Failed to update goal' });
  }
});

// Reviews
router.get('/reviews', authenticate, async (req, res) => {
  try {
    const { rows } = isAdmin(req.user)
      ? await db.query('SELECT * FROM performance_reviews ORDER BY created_at DESC')
      : await db.query('SELECT * FROM performance_reviews WHERE employee_id = $1 ORDER BY created_at DESC', [req.user.employee_id || '']);
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching reviews', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch reviews' });
  }
});

router.post('/reviews', authenticate, async (req, res) => {
  try {
    const { cycle_id = null, cycle_name = 'Annual Review', employee_id, employee_name, reviewer_name, self_assessment = '', manager_feedback = '', rating = null, status = 'Draft' } = req.body;
    const { rows } = await db.query(
      `INSERT INTO performance_reviews (cycle_id, cycle_name, employee_id, employee_name, reviewer_name, self_assessment, manager_feedback, rating, status, submitted_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, CASE WHEN $9 = 'Submitted' THEN CURRENT_TIMESTAMP ELSE NULL END)
       RETURNING *`,
      [cycle_id, cycle_name, employee_id || req.user.employee_id || `USR-${req.user.id}`, employee_name || req.user.name, reviewer_name || req.user.name, self_assessment, manager_feedback, rating, status]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating review', { error: err.message });
    res.status(500).json({ error: 'Failed to create review' });
  }
});

router.put('/reviews/:id', authenticate, async (req, res) => {
  try {
    const { self_assessment, manager_feedback, rating, status } = req.body;
    const { rows } = await db.query(
      `UPDATE performance_reviews
       SET self_assessment = COALESCE($1, self_assessment),
           manager_feedback = COALESCE($2, manager_feedback),
           rating = COALESCE($3, rating),
           status = COALESCE($4, status),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $5 RETURNING *`,
      [self_assessment ?? null, manager_feedback ?? null, rating ?? null, status ?? null, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Review not found' });
    res.json(rows[0]);
  } catch (err) {
    logger.error('Error updating review', { error: err.message });
    res.status(500).json({ error: 'Failed to update review' });
  }
});

module.exports = router;
