const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../db');
const { requireAdmin, requireSuperAdmin, isSuperAdmin } = require('../middleware/auth');

// GET /api/team
router.get('/', async (req, res) => {
  try {
    const { limit, department, role, status, search } = req.query;
    let query = 'SELECT * FROM team_members WHERE 1=1';
    const params = [];

    if (department && department !== 'All' && department !== 'All Departments') {
      params.push(department);
      query += ` AND department = $${params.length}`;
    }

    if (role && role !== 'All' && role !== 'All Roles') {
      params.push(role);
      query += ` AND role = $${params.length}`;
    }

    if (status && status !== 'All' && status !== 'All Status') {
      params.push(status);
      query += ` AND status = $${params.length}`;
    }

    if (search) {
      params.push(`%${search}%`);
      query += ` AND (name ILIKE $${params.length} OR email ILIKE $${params.length} OR designation ILIKE $${params.length} OR role ILIKE $${params.length})`;
    }

    query += ' ORDER BY id ASC';

    if (limit) {
      params.push(parseInt(limit, 10));
      query += ` LIMIT $${params.length}`;
    }

    const { rows } = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error('Error fetching team members:', err);
    res.status(500).json({ error: 'Failed to fetch team members' });
  }
});

// GET /api/team/:id
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await db.query('SELECT * FROM team_members WHERE id = $1', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Member not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error('Error fetching team member:', err);
    res.status(500).json({ error: 'Failed to fetch member' });
  }
});

// POST /api/team
router.post('/', requireAdmin, async (req, res) => {
  try {
    const {
      name,
      username,
      designation,
      role,
      department,
      email,
      password,
      phone,
      status,
      joined_date,
      avatar_img,
      employee_id,
      reporting_manager,
      bio,
      access_level,
      permissions,
      employment_type,
      location,
      work_email,
      additional_notes
    } = req.body;

    if (!name || !String(name).trim() || !email || !String(email).trim()) {
      return res.status(400).json({ error: 'Name and email are required' });
    }
    if (role && String(role).toLowerCase() === 'super admin' && !isSuperAdmin(req.user)) {
      return res.status(403).json({ error: 'Only a Super Admin can assign the Super Admin role' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanName = String(name).trim();

    const initials = cleanName
      ? cleanName.split(' ').map((n) => n[0]).join('').substring(0, 2).toUpperCase()
      : 'TM';

    const cleanUsername = username && username.trim()
      ? username.trim().toLowerCase()
      : cleanEmail.split('@')[0];

    const dupCheck = await db.query(
      'SELECT id FROM team_members WHERE LOWER(email) = $1 OR LOWER(username) = $2',
      [cleanEmail, cleanUsername]
    );
    if (dupCheck.rows.length > 0) {
      return res.status(409).json({ error: 'A team member with this email or username already exists' });
    }

    const rawPassword = password && String(password).trim()
      ? String(password).trim()
      : crypto.randomBytes(12).toString('base64url');
    if (rawPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long' });
    }
    const passwordHash = await bcrypt.hash(rawPassword, 12);

    const { rows } = await db.query(
      `INSERT INTO team_members (
        name, username, designation, role, department, email, phone, status,
        joined_date, avatar_img, avatar_initials, avatar_color, avatar, dot_color,
        employee_id, reporting_manager, bio, access_level, permissions,
        employment_type, location, work_email, additional_notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'bg-blue-600', $10, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21) RETURNING *`,
      [
        cleanName,
        cleanUsername,
        designation || role || 'Specialist',
        role || 'Developer',
        department || 'Development',
        cleanEmail,
        phone || '',
        status || 'Active',
        joined_date || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        avatar_img || null,
        initials,
        status === 'Inactive' ? 'red' : 'green',
        employee_id || null,
        reporting_manager || '',
        bio || '',
        access_level || 'Standard User',
        JSON.stringify(permissions || ['Dashboard', 'Team']),
        employment_type || 'Full Time',
        location || 'Vadodara, India',
        work_email || null,
        additional_notes || ''
      ]
    );

    // Sync into users table with securely hashed password so the user can log in
    try {
      await db.query(
        `INSERT INTO users (name, username, email, password, role, employee_id, designation, department, avatar_img, phone, location, status, permissions)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         ON CONFLICT (email) DO UPDATE
         SET name = EXCLUDED.name,
             username = EXCLUDED.username,
             role = EXCLUDED.role,
             employee_id = EXCLUDED.employee_id,
             designation = EXCLUDED.designation,
             department = EXCLUDED.department,
             permissions = EXCLUDED.permissions`,
        [
          cleanName,
          cleanUsername,
          cleanEmail,
          passwordHash,
          role || 'Employee',
          employee_id || null,
          designation || role || 'Specialist',
          department || 'Development',
          avatar_img || null,
          phone || '',
          location || 'Vadodara, India',
          status || 'Active',
          JSON.stringify(permissions || ['dashboard'])
        ]
      );
    } catch (uErr) {
      console.warn('Sync to users notice:', uErr.message);
    }

    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Team member with this email or username already exists' });
    }
    console.error('Error adding team member:', err);
    res.status(500).json({ error: 'Failed to add team member' });
  }
});

// PUT /api/team/:id — restricted to Super Admin for profile details
router.put('/:id', requireSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      designation,
      role,
      department,
      email,
      phone,
      status,
      joined_date,
      avatar_img,
      employee_id,
      reporting_manager,
      bio,
      access_level,
      permissions,
      employment_type,
      location,
      work_email,
      additional_notes
    } = req.body;

    const { rows } = await db.query(
      `UPDATE team_members
       SET name = COALESCE($1, name),
           designation = COALESCE($2, designation),
           role = COALESCE($3, role),
           department = COALESCE($4, department),
           email = COALESCE($5, email),
           phone = COALESCE($6, phone),
           status = COALESCE($7, status),
           joined_date = COALESCE($8, joined_date),
           avatar_img = COALESCE($9, avatar_img),
           dot_color = CASE WHEN $7 = 'Inactive' THEN 'red' ELSE 'green' END,
           employee_id = COALESCE($10, employee_id),
           reporting_manager = COALESCE($11, reporting_manager),
           bio = COALESCE($12, bio),
           access_level = COALESCE($13, access_level),
           permissions = CASE WHEN $14::jsonb IS NOT NULL THEN $14::jsonb ELSE permissions END,
           employment_type = COALESCE($15, employment_type),
           location = COALESCE($16, location),
           work_email = COALESCE($17, work_email),
           additional_notes = COALESCE($18, additional_notes)
       WHERE id = $19 RETURNING *`,
      [
        name,
        designation,
        role,
        department,
        email,
        phone,
        status,
        joined_date,
        avatar_img,
        employee_id,
        reporting_manager,
        bio,
        access_level,
        permissions ? JSON.stringify(permissions) : null,
        employment_type,
        location,
        work_email,
        additional_notes,
        id
      ]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Member not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error('Error updating team member:', err);
    res.status(500).json({ error: 'Failed to update member' });
  }
});

// DELETE /api/team/:id
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    await db.query('DELETE FROM team_members WHERE id = $1', [id]);
    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting team member:', err);
    res.status(500).json({ error: 'Failed to delete member' });
  }
});

module.exports = router;
