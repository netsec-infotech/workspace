const express = require('express');
const router = express.Router();
const db = require('../db');

// Helper to format DB row to front-end EmployeeRecord
function mapRowToEmployee(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    name: row.name,
    email: row.email,
    phone: row.phone,
    alternatePhone: row.alternate_phone || '',
    employeeId: row.employee_id,
    designation: row.designation,
    department: row.department,
    workType: row.work_type,
    joiningDate: row.joining_date,
    experience: row.experience,
    status: row.status,
    role: row.role,
    accessLevel: row.access_level,
    lastLogin: row.last_login,
    tags: row.tags || [],
    avatarImg: row.avatar_img || undefined,
    avatarInitials: row.avatar_initials || 'EM',
    avatarBg: row.avatar_bg || 'bg-blue-600',
    reportingManager: row.reporting_manager || '',
    location: row.location || '',
    dob: row.dob || '',
    gender: row.gender || '',
    bloodGroup: row.blood_group || '',
    employmentType: row.employment_type || 'Full Time',
    probationPeriod: row.probation_period || '3 Months',
    confirmationDate: row.confirmation_date || '',
    address: row.address || '',
    city: row.city || '',
    state: row.state || '',
    country: row.country || 'India',
    pincode: row.pincode || '',
    monthlySalary: row.monthly_salary || '₹85,000',
    annualCtc: row.annual_ctc || '₹5,10,000',
    performanceScore: row.performance_score || 85,
    performanceRating: row.performance_rating || 'Very Good',
    attendanceSummary: row.attendance_summary || { present: 20, absent: 3, halfDay: 2, leave: 0 },
    leaveSummary: row.leave_summary || { total: 12, used: 6, remaining: 6 },
  };
}

// GET /api/employees
router.get('/', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM employees ORDER BY id ASC');
    res.json(rows.map(mapRowToEmployee));
  } catch (err) {
    console.error('Error fetching employees:', err);
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
});

// GET /api/employees/:id
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const isNum = !isNaN(parseInt(id, 10)) && String(parseInt(id, 10)) === String(id);
    let query = 'SELECT * FROM employees WHERE employee_id ILIKE $1';
    let params = [id];
    if (isNum) {
      query = 'SELECT * FROM employees WHERE id = $1 OR employee_id ILIKE $2';
      params = [parseInt(id, 10), id];
    }
    const { rows } = await db.query(query, params);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json(mapRowToEmployee(rows[0]));
  } catch (err) {
    console.error('Error fetching employee:', err);
    res.status(500).json({ error: 'Failed to fetch employee' });
  }
});

// POST /api/employees
router.post('/', async (req, res) => {
  try {
    const body = req.body;
    const initials = body.name
      ? body.name.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()
      : 'EM';

    const tagsJson = JSON.stringify(
      body.tags || [
        { text: body.role || 'Team Lead', color: 'bg-purple-50 text-purple-700' },
        { text: body.department || 'Management', color: 'bg-blue-50 text-blue-700' },
        { text: body.employmentType || 'Full Time', color: 'bg-slate-100 text-slate-700' },
      ]
    );

    const attendanceSummaryJson = JSON.stringify(
      body.attendanceSummary || { present: 20, absent: 3, halfDay: 2, leave: 0 }
    );
    const leaveSummaryJson = JSON.stringify(
      body.leaveSummary || { total: 12, used: 6, remaining: 6 }
    );

    const query = `
      INSERT INTO employees (
        name, email, phone, alternate_phone, employee_id, designation, department,
        work_type, joining_date, experience, status, role, access_level, last_login,
        tags, avatar_img, avatar_initials, avatar_bg, reporting_manager, location,
        dob, gender, blood_group, employment_type, probation_period, confirmation_date,
        address, city, state, country, pincode, monthly_salary, annual_ctc,
        performance_score, performance_rating, attendance_summary, leave_summary
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
        $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26,
        $27, $28, $29, $30, $31, $32, $33, $34, $35, $36, $37
      ) RETURNING *;
    `;

    const values = [
      body.name,
      body.email,
      body.phone,
      body.alternatePhone || '',
      body.employeeId,
      body.designation || 'Staff',
      body.department || 'Management',
      body.workType || 'Office',
      body.joiningDate || '01 Jan 2024',
      body.experience || '1.0 Year',
      body.status || 'Active',
      body.role || 'Team Lead',
      body.accessLevel || 'Management',
      body.lastLogin || 'Just now',
      tagsJson,
      body.avatarImg || null,
      initials,
      body.avatarBg || 'bg-blue-600',
      body.reportingManager || '',
      body.location || `${body.city || 'Vadodara'}, ${body.state || 'Gujarat'}`,
      body.dob || '',
      body.gender || 'Male',
      body.bloodGroup || 'B+',
      body.employmentType || 'Full Time',
      body.probationPeriod || '3 Months',
      body.confirmationDate || '',
      body.address || '',
      body.city || '',
      body.state || '',
      body.country || 'India',
      body.pincode || '',
      body.monthlySalary || '₹85,000',
      body.annualCtc || '₹5,10,000',
      body.performanceScore || 85,
      body.performanceRating || 'Very Good',
      attendanceSummaryJson,
      leaveSummaryJson,
    ];

    const { rows } = await db.query(query, values);
    res.status(201).json(mapRowToEmployee(rows[0]));
  } catch (err) {
    console.error('Error creating employee:', err);
    res.status(500).json({ error: 'Failed to create employee' });
  }
});

// PUT /api/employees/:id
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const isNum = !isNaN(parseInt(id, 10)) && String(parseInt(id, 10)) === String(id);
    let checkQuery = 'SELECT * FROM employees WHERE employee_id ILIKE $1';
    let checkParams = [id];
    if (isNum) {
      checkQuery = 'SELECT * FROM employees WHERE id = $1 OR employee_id ILIKE $2';
      checkParams = [parseInt(id, 10), id];
    }
    const existing = await db.query(checkQuery, checkParams);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    const current = existing.rows[0];

    const initials = body.name
      ? body.name.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()
      : current.avatar_initials;

    const tagsJson = body.tags ? JSON.stringify(body.tags) : current.tags;

    const updateQuery = `
      UPDATE employees SET
        name = COALESCE($1, name),
        email = COALESCE($2, email),
        phone = COALESCE($3, phone),
        alternate_phone = COALESCE($4, alternate_phone),
        employee_id = COALESCE($5, employee_id),
        designation = COALESCE($6, designation),
        department = COALESCE($7, department),
        work_type = COALESCE($8, work_type),
        joining_date = COALESCE($9, joining_date),
        experience = COALESCE($10, experience),
        status = COALESCE($11, status),
        role = COALESCE($12, role),
        access_level = COALESCE($13, access_level),
        last_login = COALESCE($14, last_login),
        tags = $15,
        avatar_img = COALESCE($16, avatar_img),
        avatar_initials = $17,
        reporting_manager = COALESCE($18, reporting_manager),
        location = COALESCE($19, location),
        dob = COALESCE($20, dob),
        gender = COALESCE($21, gender),
        blood_group = COALESCE($22, blood_group),
        employment_type = COALESCE($23, employment_type),
        probation_period = COALESCE($24, probation_period),
        confirmation_date = COALESCE($25, confirmation_date),
        address = COALESCE($26, address),
        city = COALESCE($27, city),
        state = COALESCE($28, state),
        country = COALESCE($29, country),
        pincode = COALESCE($30, pincode),
        monthly_salary = COALESCE($31, monthly_salary),
        annual_ctc = COALESCE($32, annual_ctc),
        performance_score = COALESCE($33, performance_score),
        performance_rating = COALESCE($34, performance_rating),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $35
      RETURNING *;
    `;

    const values = [
      body.name,
      body.email,
      body.phone,
      body.alternatePhone,
      body.employeeId,
      body.designation,
      body.department,
      body.workType,
      body.joiningDate,
      body.experience,
      body.status,
      body.role,
      body.accessLevel,
      body.lastLogin,
      tagsJson,
      body.avatarImg,
      initials,
      body.reportingManager,
      body.location,
      body.dob,
      body.gender,
      body.bloodGroup,
      body.employmentType,
      body.probationPeriod,
      body.confirmationDate,
      body.address,
      body.city,
      body.state,
      body.country,
      body.pincode,
      body.monthlySalary,
      body.annualCtc,
      body.performanceScore,
      body.performanceRating,
      current.id,
    ];

    const { rows } = await db.query(updateQuery, values);
    res.json(mapRowToEmployee(rows[0]));
  } catch (err) {
    console.error('Error updating employee:', err);
    res.status(500).json({ error: 'Failed to update employee' });
  }
});

// DELETE /api/employees/:id
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const isNum = !isNaN(parseInt(id, 10)) && String(parseInt(id, 10)) === String(id);
    let delQuery = 'DELETE FROM employees WHERE employee_id ILIKE $1 RETURNING *';
    let params = [id];
    if (isNum) {
      delQuery = 'DELETE FROM employees WHERE id = $1 OR employee_id ILIKE $2 RETURNING *';
      params = [parseInt(id, 10), id];
    }
    const { rows } = await db.query(delQuery, params);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json({ message: 'Employee deleted successfully', deleted: mapRowToEmployee(rows[0]) });
  } catch (err) {
    console.error('Error deleting employee:', err);
    res.status(500).json({ error: 'Failed to delete employee' });
  }
});

module.exports = router;
