const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate, isAdmin } = require('../middleware/auth');
const { createNotification } = require('../lib/notify');
const { logAudit } = require('../lib/audit');
const logger = require('../lib/logger');

// GET /api/leaves/types
router.get('/types', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM leave_types WHERE is_active = TRUE ORDER BY id ASC');
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching leave types', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch leave types' });
  }
});

// GET /api/leaves/balances
router.get('/balances', authenticate, async (req, res) => {
  try {
    const empId = req.query.employee_id || req.user.employee_id;
    if (!empId && !isAdmin(req.user)) return res.json([]);
    const { rows } = isAdmin(req.user) && !req.query.employee_id
      ? await db.query('SELECT * FROM leave_balances ORDER BY id ASC')
      : await db.query('SELECT * FROM leave_balances WHERE employee_id = $1', [empId]);
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching leave balances', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch leave balances' });
  }
});

// GET /api/leaves/holidays
router.get('/holidays', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM holidays ORDER BY holiday_date ASC');
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching holidays', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch holidays' });
  }
});

// POST /api/leaves/holidays
router.post('/holidays', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Administrator access required' });
    const { name, holiday_date, holiday_type = 'Public', description = '' } = req.body;
    if (!name || !holiday_date) return res.status(400).json({ error: 'name and holiday_date are required' });
    const { rows } = await db.query(
      `INSERT INTO holidays (name, holiday_date, holiday_type, description)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (holiday_date) DO UPDATE SET name = EXCLUDED.name, holiday_type = EXCLUDED.holiday_type, description = EXCLUDED.description
       RETURNING *`,
      [name, holiday_date, holiday_type, description]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating holiday', { error: err.message });
    res.status(500).json({ error: 'Failed to create holiday' });
  }
});

// GET /api/leaves
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, employee_id, mine } = req.query;
    let query = 'SELECT * FROM leave_requests WHERE 1=1';
    const params = [];

    if (mine === 'true' || !isAdmin(req.user)) {
      params.push(req.user.id);
      query += ` AND user_id = $${params.length}`;
    } else if (employee_id) {
      params.push(employee_id);
      query += ` AND employee_id = $${params.length}`;
    }
    if (status && status !== 'All') {
      params.push(status);
      query += ` AND status = $${params.length}`;
    }

    query += ' ORDER BY created_at DESC';
    const { rows } = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching leave requests', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch leave requests' });
  }
});

// POST /api/leaves (apply leave)
router.post('/', authenticate, async (req, res) => {
  try {
    const {
      leave_type = 'Casual Leave',
      is_paid = true,
      start_date,
      end_date,
      days,
      reason = '',
      employee_id,
      employee_name,
      department,
    } = req.body;

    if (!start_date || !end_date) {
      return res.status(400).json({ error: 'start_date and end_date are required' });
    }
    const start = new Date(start_date);
    const end = new Date(end_date);
    const calcDays = days || Math.max(1, Math.floor((end - start) / 86400000) + 1);

    const empId = (isAdmin(req.user) && employee_id) ? employee_id : (req.user.employee_id || `USR-${req.user.id}`);
    const empName = (isAdmin(req.user) && employee_name) ? employee_name : req.user.name;
    const dept = department || req.user.department || 'General';

    const { rows } = await db.query(
      `INSERT INTO leave_requests (
        employee_id, user_id, employee_name, department, leave_type, is_paid,
        start_date, end_date, days, reason, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Pending')
      RETURNING *`,
      [empId, req.user.id, empName, dept, leave_type, Boolean(is_paid), start_date, end_date, calcDays, reason]
    );

    await createNotification({
      roleTarget: 'HR Manager',
      category: 'leave',
      title: `Leave request from ${empName}`,
      message: `${leave_type} (${calcDays} day(s)) from ${start_date} to ${end_date}`,
      link: '/hrms/leave',
    });

    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error applying leave', { error: err.message });
    res.status(500).json({ error: 'Failed to submit leave request' });
  }
});

// PATCH /api/leaves/:id/status (approve/reject/cancel)
router.patch('/:id/status', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, review_note = '' } = req.body;
    const allowed = ['Approved', 'Rejected', 'Cancelled'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Use Approved, Rejected, or Cancelled' });
    }

    const existing = await db.query('SELECT * FROM leave_requests WHERE id = $1', [id]);
    if (existing.rows.length === 0) return res.status(404).json({ error: 'Leave request not found' });
    const lr = existing.rows[0];

    if ((status === 'Approved' || status === 'Rejected') && !isAdmin(req.user)) {
      return res.status(403).json({ error: 'Only managers/HR can approve or reject leave requests' });
    }
    if (status === 'Cancelled' && lr.user_id !== req.user.id && !isAdmin(req.user)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { rows } = await db.query(
      `UPDATE leave_requests
       SET status = $1, reviewed_by = $2, reviewed_at = CURRENT_TIMESTAMP,
           review_note = $3, updated_at = CURRENT_TIMESTAMP
       WHERE id = $4 RETURNING *`,
      [status, req.user.name, review_note, id]
    );

    if (lr.user_id) {
      await createNotification({
        userId: lr.user_id,
        category: 'leave',
        title: `Leave request ${status}`,
        message: `Your ${lr.leave_type} (${lr.start_date}) was ${status.toLowerCase()} by ${req.user.name}.`,
        link: '/hrms/leave',
      });
    }

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: `LEAVE_${status.toUpperCase()}`,
      entityType: 'leave_request',
      entityId: id,
      ipAddress: req.ip,
    });

    res.json(rows[0]);
  } catch (err) {
    logger.error('Error updating leave status', { error: err.message });
    res.status(500).json({ error: 'Failed to update leave status' });
  }
});

// DELETE /api/leaves/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await db.query('SELECT user_id FROM leave_requests WHERE id = $1', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Leave request not found' });
    if (rows[0].user_id !== req.user.id && !isAdmin(req.user)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    await db.query('DELETE FROM leave_requests WHERE id = $1', [id]);
    res.json({ message: 'Leave request deleted' });
  } catch (err) {
    logger.error('Error deleting leave request', { error: err.message });
    res.status(500).json({ error: 'Failed to delete leave request' });
  }
});

module.exports = router;
