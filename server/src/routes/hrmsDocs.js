const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate, isAdmin } = require('../middleware/auth');
const logger = require('../lib/logger');

// ==================== HR DOCUMENTS ====================

router.get('/documents', authenticate, async (req, res) => {
  try {
    const { employee_id, category, status } = req.query;
    let query = 'SELECT * FROM hr_documents WHERE 1=1';
    const params = [];

    if (!isAdmin(req.user)) {
      params.push(req.user.employee_id || '');
      query += ` AND employee_id = $${params.length}`;
    } else if (employee_id) {
      params.push(employee_id);
      query += ` AND employee_id = $${params.length}`;
    }
    if (category && category !== 'All') {
      params.push(category);
      query += ` AND category = $${params.length}`;
    }
    if (status && status !== 'All') {
      params.push(status);
      query += ` AND status = $${params.length}`;
    }

    query += ' ORDER BY created_at DESC';
    const { rows } = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching HR documents', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch HR documents' });
  }
});

router.post('/documents', authenticate, async (req, res) => {
  try {
    const { employee_id, employee_name, title, category = 'Employee Record', file_id = null, file_name = null, expiry_date = null, notes = '' } = req.body;
    if (!title) return res.status(400).json({ error: 'Document title is required' });
    const { rows } = await db.query(
      `INSERT INTO hr_documents (employee_id, employee_name, title, category, file_id, file_name, expiry_date, notes, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        employee_id || req.user.employee_id,
        employee_name || req.user.name,
        title,
        category,
        file_id,
        file_name,
        expiry_date,
        notes,
        req.user.name,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating HR document', { error: err.message });
    res.status(500).json({ error: 'Failed to create HR document' });
  }
});

router.patch('/documents/:id/verify', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'HR/Admin access required' });
    const { status = 'Verified', notes } = req.body;
    const { rows } = await db.query(
      `UPDATE hr_documents
       SET status = $1, verified_by = $2, verified_at = CURRENT_TIMESTAMP, notes = COALESCE($3, notes)
       WHERE id = $4 RETURNING *`,
      [status, req.user.name, notes ?? null, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Document not found' });
    res.json(rows[0]);
  } catch (err) {
    logger.error('Error verifying HR document', { error: err.message });
    res.status(500).json({ error: 'Failed to verify document' });
  }
});

router.delete('/documents/:id', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'HR/Admin access required' });
    const { rowCount } = await db.query('DELETE FROM hr_documents WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Document not found' });
    res.json({ message: 'Document deleted' });
  } catch (err) {
    logger.error('Error deleting HR document', { error: err.message });
    res.status(500).json({ error: 'Failed to delete document' });
  }
});

// ==================== COMPANY POLICIES ====================

router.get('/policies', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT p.*,
              EXISTS(SELECT 1 FROM policy_acknowledgements pa WHERE pa.policy_id = p.id AND pa.user_id = $1) AS acknowledged_by_me,
              (SELECT COUNT(*)::int FROM policy_acknowledgements pa WHERE pa.policy_id = p.id) AS acknowledgement_count
       FROM company_policies p
       ORDER BY p.created_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching policies', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch policies' });
  }
});

router.post('/policies', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'HR/Admin access required' });
    const { title, category = 'General', version = '1.0', content = '', file_id = null, status = 'Active', effective_date = null, requires_acknowledgement = true } = req.body;
    if (!title) return res.status(400).json({ error: 'Policy title is required' });
    const { rows } = await db.query(
      `INSERT INTO company_policies (title, category, version, content, file_id, status, effective_date, requires_acknowledgement, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [title, category, version, content, file_id, status, effective_date, Boolean(requires_acknowledgement), req.user.name]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating policy', { error: err.message });
    res.status(500).json({ error: 'Failed to create policy' });
  }
});

router.post('/policies/:id/acknowledge', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query(
      `INSERT INTO policy_acknowledgements (policy_id, user_id, user_name)
       VALUES ($1, $2, $3)
       ON CONFLICT (policy_id, user_id) DO UPDATE SET acknowledged_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [req.params.id, req.user.id, req.user.name]
    );
    res.json({ message: 'Policy acknowledged', acknowledgement: rows[0] });
  } catch (err) {
    logger.error('Error acknowledging policy', { error: err.message });
    res.status(500).json({ error: 'Failed to acknowledge policy' });
  }
});

router.delete('/policies/:id', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'HR/Admin access required' });
    const { rowCount } = await db.query('DELETE FROM company_policies WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Policy not found' });
    res.json({ message: 'Policy deleted' });
  } catch (err) {
    logger.error('Error deleting policy', { error: err.message });
    res.status(500).json({ error: 'Failed to delete policy' });
  }
});

module.exports = router;
