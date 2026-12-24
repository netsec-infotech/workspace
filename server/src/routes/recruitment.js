const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate, isAdmin } = require('../middleware/auth');
const logger = require('../lib/logger');

// Job Openings
router.get('/jobs', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM job_openings ORDER BY created_at DESC');
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching jobs', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch job openings' });
  }
});

router.post('/jobs', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'HR/Admin access required' });
    const { title, department, location = 'Hybrid', employment_type = 'Full Time', experience = '', salary_range = '', openings_count = 1, description = '', status = 'Open' } = req.body;
    if (!title || !department) return res.status(400).json({ error: 'title and department are required' });
    const { rows } = await db.query(
      `INSERT INTO job_openings (title, department, location, employment_type, experience, salary_range, openings_count, description, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [title, department, location, employment_type, experience, salary_range, Number(openings_count || 1), description, status, req.user.name]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating job opening', { error: err.message });
    res.status(500).json({ error: 'Failed to create job opening' });
  }
});

router.put('/jobs/:id', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'HR/Admin access required' });
    const { title, department, location, status, openings_count, description } = req.body;
    const { rows } = await db.query(
      `UPDATE job_openings
       SET title = COALESCE($1, title), department = COALESCE($2, department),
           location = COALESCE($3, location), status = COALESCE($4, status),
           openings_count = COALESCE($5, openings_count), description = COALESCE($6, description),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $7 RETURNING *`,
      [title ?? null, department ?? null, location ?? null, status ?? null, openings_count ?? null, description ?? null, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Job not found' });
    res.json(rows[0]);
  } catch (err) {
    logger.error('Error updating job', { error: err.message });
    res.status(500).json({ error: 'Failed to update job opening' });
  }
});

// Candidates
router.get('/candidates', authenticate, async (req, res) => {
  try {
    const { stage, job_id } = req.query;
    let query = `SELECT c.*, j.title AS job_title FROM candidates c LEFT JOIN job_openings j ON j.id = c.job_id WHERE 1=1`;
    const params = [];
    if (stage && stage !== 'All') { params.push(stage); query += ` AND c.stage = $${params.length}`; }
    if (job_id) { params.push(job_id); query += ` AND c.job_id = $${params.length}`; }
    query += ' ORDER BY c.created_at DESC';
    const { rows } = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching candidates', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch candidates' });
  }
});

router.post('/candidates', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'HR/Admin access required' });
    const { job_id = null, name, email, phone = '', stage = 'Applied', source = 'Direct', experience = '', expected_salary = '', resume_file_id = null, notes = '', rating = null } = req.body;
    if (!name || !email) return res.status(400).json({ error: 'name and email are required' });
    const { rows } = await db.query(
      `INSERT INTO candidates (job_id, name, email, phone, stage, source, experience, expected_salary, resume_file_id, notes, rating)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [job_id, name, email, phone, stage, source, experience, expected_salary, resume_file_id, notes, rating]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating candidate', { error: err.message });
    res.status(500).json({ error: 'Failed to create candidate' });
  }
});

router.patch('/candidates/:id/stage', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'HR/Admin access required' });
    const { stage, notes } = req.body;
    const { rows } = await db.query(
      `UPDATE candidates SET stage = $1, notes = COALESCE($2, notes), updated_at = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *`,
      [stage, notes ?? null, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Candidate not found' });
    res.json(rows[0]);
  } catch (err) {
    logger.error('Error updating candidate stage', { error: err.message });
    res.status(500).json({ error: 'Failed to update candidate' });
  }
});

// Interviews
router.get('/interviews', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT i.*, c.name AS candidate_name FROM interviews i JOIN candidates c ON c.id = i.candidate_id ORDER BY i.scheduled_at DESC`
    );
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching interviews', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch interviews' });
  }
});

router.post('/interviews', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'HR/Admin access required' });
    const { candidate_id, interviewer_name, scheduled_at, mode = 'Video Call', location_or_link = '', feedback = '', rating = null } = req.body;
    if (!candidate_id || !interviewer_name || !scheduled_at) {
      return res.status(400).json({ error: 'candidate_id, interviewer_name, and scheduled_at are required' });
    }
    const { rows } = await db.query(
      `INSERT INTO interviews (candidate_id, interviewer_name, scheduled_at, mode, location_or_link, feedback, rating)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [candidate_id, interviewer_name, scheduled_at, mode, location_or_link, feedback, rating]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error scheduling interview', { error: err.message });
    res.status(500).json({ error: 'Failed to schedule interview' });
  }
});

module.exports = router;
