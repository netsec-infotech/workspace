const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate, isAdmin } = require('../middleware/auth');
const logger = require('../lib/logger');

function todayISO() {
  return new Date().toISOString().split('T')[0];
}

function formatTime12h(date = new Date()) {
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

// GET /api/attendance/organization (never fabricates missing records as Present)
router.get('/organization', authenticate, async (req, res) => {
  try {
    const selectedDate = req.query.date || todayISO();
    const { department, status, search } = req.query;

    let query = `
      SELECT
        u.id,
        u.employee_id AS "empId",
        u.name,
        u.avatar_img AS avatar,
        COALESCE(u.designation, 'Team Member') AS designation,
        COALESCE(u.department, 'General') AS department,
        u.role,
        ea.check_in AS "checkIn",
        ea.check_out AS "checkOut",
        ea.work_hours AS "workingHours",
        COALESCE(ea.status, 'Not Recorded') AS status,
        COALESCE(ea.location, '-') AS location,
        COALESCE(ea.notes, '') AS notes,
        $1::text AS date
      FROM users u
      LEFT JOIN employee_attendance ea
        ON ea.employee_id = u.employee_id
       AND TO_CHAR(ea.date, 'YYYY-MM-DD') = $1
      WHERE u.employee_id IS NOT NULL
    `;
    const params = [selectedDate];

    if (department && department !== 'All Departments') {
      params.push(department);
      query += ` AND u.department = $${params.length}`;
    }
    if (status && status !== 'All Status') {
      params.push(status);
      query += ` AND COALESCE(ea.status, 'Not Recorded') = $${params.length}`;
    }
    if (search && search.trim()) {
      params.push(`%${search.trim().toLowerCase()}%`);
      query += ` AND (LOWER(u.name) LIKE $${params.length} OR LOWER(u.employee_id) LIKE $${params.length})`;
    }
    query += ' ORDER BY u.id ASC';

    const { rows } = await db.query(query, params);

    let presentCount = 0;
    let lateCount = 0;
    let absentCount = 0;
    let onLeaveCount = 0;
    let notRecordedCount = 0;

    rows.forEach((r) => {
      const st = String(r.status || '').toLowerCase();
      if (st === 'present') presentCount++;
      else if (st === 'late') lateCount++;
      else if (st === 'absent') absentCount++;
      else if (st === 'on leave' || st === 'leave') onLeaveCount++;
      else notRecordedCount++;
    });

    const recorded = presentCount + lateCount + absentCount + onLeaveCount;
    const attendanceRate = recorded > 0 ? Math.round(((presentCount + lateCount) / recorded) * 100) : 0;

    res.json({
      date: selectedDate,
      stats: {
        totalEmployees: rows.length,
        presentCount,
        lateCount,
        absentCount,
        onLeaveCount,
        notRecordedCount,
        attendanceRate,
      },
      records: rows,
    });
  } catch (err) {
    logger.error('Error fetching organization attendance', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch organization attendance' });
  }
});

// POST /api/attendance/record (Admin adjust attendance)
router.post('/record', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'HR/Admin access required' });
    const { employee_id, date, check_in = null, check_out = null, work_hours = null, status = 'Present', location = 'Office', notes = '' } = req.body;
    if (!employee_id || !date) return res.status(400).json({ error: 'employee_id and date are required' });

    const { rows } = await db.query(
      `INSERT INTO employee_attendance (employee_id, date, check_in, check_out, work_hours, status, location, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (employee_id, date) DO UPDATE
       SET check_in = EXCLUDED.check_in, check_out = EXCLUDED.check_out,
           work_hours = EXCLUDED.work_hours, status = EXCLUDED.status,
           location = EXCLUDED.location, notes = EXCLUDED.notes
       RETURNING *`,
      [employee_id, date, check_in, check_out, work_hours, status, location, notes]
    );
    res.json({ success: true, record: rows[0] });
  } catch (err) {
    logger.error('Error saving attendance record', { error: err.message });
    res.status(500).json({ error: 'Failed to save attendance record' });
  }
});

// GET /api/attendance (monthly summary for an employee)
router.get('/', authenticate, async (req, res) => {
  try {
    const empId = (isAdmin(req.user) && req.query.employee_id) ? req.query.employee_id : (req.user.employee_id || 'ADM001');
    const now = new Date();
    const month = parseInt(req.query.month || String(now.getMonth() + 1), 10);
    const year = parseInt(req.query.year || String(now.getFullYear()), 10);

    const { rows } = await db.query(
      `SELECT * FROM employee_attendance
       WHERE employee_id = $1
         AND EXTRACT(MONTH FROM date) = $2
         AND EXTRACT(YEAR FROM date) = $3
       ORDER BY date DESC`,
      [empId, month, year]
    );

    const leaveRes = await db.query('SELECT * FROM leave_balances WHERE employee_id = $1', [empId]);
    const todayRec = await db.query(
      'SELECT * FROM employee_attendance WHERE employee_id = $1 AND date = $2',
      [empId, todayISO()]
    );

    const present = rows.filter((r) => r.status === 'Present').length;
    const late = rows.filter((r) => r.status === 'Late').length;
    const absent = rows.filter((r) => r.status === 'Absent').length;
    const onLeave = rows.filter((r) => ['Leave', 'On Leave'].includes(r.status)).length;

    res.json({
      employee_id: empId,
      month,
      year,
      summary: { totalRecorded: rows.length, present, late, absent, onLeave },
      today: todayRec.rows[0] || null,
      leaveBalance: leaveRes.rows[0] || null,
      records: rows,
    });
  } catch (err) {
    logger.error('Error fetching attendance', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch attendance' });
  }
});

// POST /api/attendance/check-in
router.post('/check-in', authenticate, async (req, res) => {
  try {
    const empId = req.user.employee_id || `USR-${req.user.id}`;
    const today = todayISO();
    const now = new Date();
    const isLate = now.getHours() > 9 || (now.getHours() === 9 && now.getMinutes() > 30);
    const status = isLate ? 'Late' : 'Present';
    const checkIn = formatTime12h(now);
    const location = req.body?.location || 'Office';

    const { rows } = await db.query(
      `INSERT INTO employee_attendance (employee_id, user_id, date, check_in, status, location)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (employee_id, date) DO UPDATE
       SET check_in = COALESCE(employee_attendance.check_in, EXCLUDED.check_in),
           status = EXCLUDED.status,
           location = EXCLUDED.location
       RETURNING *`,
      [empId, req.user.id, today, checkIn, status, location]
    );
    res.json({ success: true, record: rows[0] });
  } catch (err) {
    logger.error('Check-in error', { error: err.message });
    res.status(500).json({ error: 'Failed to check in' });
  }
});

// POST /api/attendance/check-out
router.post('/check-out', authenticate, async (req, res) => {
  try {
    const empId = req.user.employee_id || `USR-${req.user.id}`;
    const today = todayISO();
    const checkOut = formatTime12h(new Date());

    const { rows } = await db.query(
      `UPDATE employee_attendance
       SET check_out = $1
       WHERE employee_id = $2 AND date = $3
       RETURNING *`,
      [checkOut, empId, today]
    );
    if (rows.length === 0) return res.status(400).json({ error: 'No check-in record found for today' });
    res.json({ success: true, record: rows[0] });
  } catch (err) {
    logger.error('Check-out error', { error: err.message });
    res.status(500).json({ error: 'Failed to check out' });
  }
});

// POST /api/attendance/notes
router.post('/notes', authenticate, async (req, res) => {
  try {
    const empId = req.user.employee_id || `USR-${req.user.id}`;
    const date = req.body?.date || todayISO();
    const notes = req.body?.notes || '';
    const { rows } = await db.query(
      `UPDATE employee_attendance SET notes = $1 WHERE employee_id = $2 AND date = $3 RETURNING *`,
      [notes, empId, date]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Attendance record not found' });
    res.json({ success: true, record: rows[0] });
  } catch (err) {
    logger.error('Attendance notes error', { error: err.message });
    res.status(500).json({ error: 'Failed to update notes' });
  }
});

module.exports = router;
