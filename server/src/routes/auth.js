const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../db');
const {
  signToken,
  authenticate,
  requireAdmin,
  requireSuperAdmin,
  isSuperAdmin,
} = require('../middleware/auth');
const { logAudit } = require('../lib/audit');
const { sendEmail } = require('../lib/email');
const logger = require('../lib/logger');

const SAFE_USER_COLS =
  'id, name, username, email, role, employee_id, designation, department, avatar_img, phone, location, status, permissions, created_at';

function parsePermissions(perms) {
  if (typeof perms === 'string') {
    try { return JSON.parse(perms); } catch (_) { return []; }
  }
  return perms || [];
}

function hasModuleAccess(perms, modKey) {
  if (!perms) return false;
  if (Array.isArray(perms)) return perms.includes('all') || perms.includes(modKey);
  if (typeof perms === 'object') return Boolean(perms.all || perms[modKey]?.view);
  return false;
}

function computeRedirect(user) {
  if (isSuperAdmin(user) || String(user.role || '').toLowerCase() === 'admin') {
    return '/';
  }
  const perms = user.permissions;
  if (hasModuleAccess(perms, 'dashboard') || hasModuleAccess(perms, 'dashboard_analytics')) return '/';
  if (hasModuleAccess(perms, 'tasks') || hasModuleAccess(perms, 'my_tasks')) return '/team/my-tasks';
  if (hasModuleAccess(perms, 'team_chat')) return '/team/chat';
  if (hasModuleAccess(perms, 'team') || hasModuleAccess(perms, 'team_view')) return '/team';
  if (hasModuleAccess(perms, 'attendance')) return '/hrms/attendance';
  if (hasModuleAccess(perms, 'leave') || hasModuleAccess(perms, 'leaves')) return '/hrms/leave';
  if (hasModuleAccess(perms, 'employees')) return '/hrms/employees';
  if (hasModuleAccess(perms, 'projects') || hasModuleAccess(perms, 'project_board')) return '/projects';
  if (hasModuleAccess(perms, 'invoices')) return '/invoices';
  if (hasModuleAccess(perms, 'services')) return '/services';
  if (hasModuleAccess(perms, 'clients')) return '/clients';
  if (hasModuleAccess(perms, 'calendar')) return '/calendar';
  return '/profile';
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const inputIdentifier = req.body.username || req.body.email || req.body.identifier;
    const inputPassword = req.body.password;

    if (!inputIdentifier || !inputPassword) {
      return res.status(400).json({ error: 'Email/username and password are required' });
    }

    const cleanInput = String(inputIdentifier).trim().toLowerCase();
    const cleanPassword = String(inputPassword);

    const result = await db.query(
      `SELECT id, name, username, email, password, role, employee_id, designation, department, avatar_img, phone, location, status, permissions
       FROM users
       WHERE LOWER(email) = $1
          OR LOWER(username) = $1
          OR LOWER(employee_id) = $1
       LIMIT 1`,
      [cleanInput]
    );

    if (result.rows.length === 0) {
      logger.warn('Failed login attempt (user not found)', { identifier: cleanInput, ip: req.ip });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = result.rows[0];
    const storedPassword = String(user.password || '');
    const isBcrypt = /^\$2[aby]\$\d{2}\$/.test(storedPassword);
    const valid = isBcrypt ? await bcrypt.compare(cleanPassword, storedPassword) : false;

    if (!valid) {
      logger.warn('Failed login attempt (bad password)', { userId: user.id, ip: req.ip });
      await logAudit({
        userId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        action: 'LOGIN_FAILED',
        entityType: 'auth',
        entityId: user.id,
        ipAddress: req.ip,
      });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (user.status && user.status.toLowerCase() === 'inactive') {
      return res.status(403).json({ error: 'This account is inactive. Please contact an administrator.' });
    }

    delete user.password;
    user.permissions = parsePermissions(user.permissions);

    if (
      !user.permissions ||
      (Array.isArray(user.permissions) && user.permissions.length === 0) ||
      (typeof user.permissions === 'object' && !Array.isArray(user.permissions) && Object.keys(user.permissions).length === 0)
    ) {
      const roleRes = await db.query('SELECT permissions FROM roles WHERE LOWER(name) = LOWER($1)', [user.role]);
      if (roleRes.rows.length > 0 && roleRes.rows[0].permissions) {
        user.permissions = parsePermissions(roleRes.rows[0].permissions);
      }
    }

    const redirect = computeRedirect(user);
    user.redirect = redirect;
    const token = signToken(user);

    await logAudit({
      userId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      action: 'LOGIN_SUCCESS',
      entityType: 'auth',
      entityId: user.id,
      ipAddress: req.ip,
    });

    res.json({
      message: 'Login successful',
      token,
      redirect,
      user,
    });
  } catch (err) {
    logger.error('Login error', { error: err.message });
    res.status(500).json({ error: 'Authentication service error' });
  }
});

// POST /api/auth/logout
router.post('/logout', authenticate, async (req, res) => {
  await logAudit({
    userId: req.user.id,
    actorName: req.user.name,
    actorEmail: req.user.email,
    action: 'LOGOUT',
    entityType: 'auth',
    entityId: req.user.id,
    ipAddress: req.ip,
  });
  res.json({ message: 'Logged out successfully' });
});

// GET /api/auth/me (strictly reads verified JWT user)
router.get('/me', authenticate, async (req, res) => {
  res.json(req.user);
});

// GET /api/auth/profile — strictly read-only merged user + employee profile
router.get('/profile', authenticate, async (req, res) => {
  try {
    const empRes = await db.query(
      `SELECT employee_id, designation, department, phone, joining_date,
              reporting_manager, status, location, avatar_img
       FROM employees
       WHERE (LOWER(email) = LOWER($1) OR ($2::text IS NOT NULL AND employee_id = $2::text))
       LIMIT 1`,
      [req.user.email || '', req.user.employee_id || null]
    );
    const emp = empRes.rows[0] || {};
    res.json({
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      employee_id: emp.employee_id || req.user.employee_id || '—',
      phone: emp.phone || req.user.phone || '—',
      department: emp.department || req.user.department || '—',
      designation: emp.designation || req.user.designation || req.user.role || '—',
      reporting_manager: emp.reporting_manager || '—',
      joining_date: emp.joining_date || null,
      status: emp.status || req.user.status || 'Active',
      location: emp.location || req.user.location || '—',
      avatar_img: emp.avatar_img || req.user.avatar_img || '',
      read_only: true,
    });
  } catch (err) {
    logger.error('Error loading read-only profile', { error: err.message });
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

// Explicitly block self-service profile modification for EVERY user (including Super Admin)
const blockSelfProfileEdit = (req, res) => {
  res.status(403).json({
    error: 'Profile is strictly read-only. Profile updates must be performed through authorized administrative employee management.',
  });
};
router.put('/profile', authenticate, blockSelfProfileEdit);
router.patch('/profile', authenticate, blockSelfProfileEdit);
router.put('/me', authenticate, blockSelfProfileEdit);
router.patch('/me', authenticate, blockSelfProfileEdit);

// POST /api/auth/change-password
router.post('/change-password', authenticate, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required' });
    }
    if (String(newPassword).length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long' });
    }

    const userRes = await db.query('SELECT id, password FROM users WHERE id = $1', [req.user.id]);
    if (userRes.rows.length === 0) return res.status(404).json({ error: 'User not found' });

    const matches = await bcrypt.compare(String(currentPassword), String(userRes.rows[0].password || ''));
    if (!matches) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    const hash = await bcrypt.hash(String(newPassword), 12);
    await db.query('UPDATE users SET password = $1 WHERE id = $2', [hash, req.user.id]);

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'PASSWORD_CHANGED',
      entityType: 'auth',
      entityId: req.user.id,
      ipAddress: req.ip,
    });

    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    logger.error('Change password error', { error: err.message });
    res.status(500).json({ error: 'Failed to change password' });
  }
});

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ error: 'Email address is required' });
    }

    const userRes = await db.query('SELECT id, name, email FROM users WHERE LOWER(email) = $1 LIMIT 1', [email]);
    // Always return generic success message to prevent account enumeration
    const genericMsg = 'If an account exists with that email, a password reset link has been sent.';

    if (userRes.rows.length === 0) {
      return res.json({ message: genericMsg });
    }

    const user = userRes.rows[0];
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await db.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [user.id, tokenHash, expiresAt]
    );

    const appUrl = process.env.APP_URL || 'http://localhost:3000';
    const resetLink = `${appUrl}/login?resetToken=${rawToken}`;

    await sendEmail({
      to: user.email,
      subject: 'NetSec InfoTech ERP — Password Reset Request',
      template: 'password_reset',
      text: `Hello ${user.name},\n\nUse the following link within 1 hour to reset your password:\n${resetLink}\n\nIf you did not request this, please ignore this email.`,
      html: `<p>Hello ${user.name},</p><p>Click the link below within 1 hour to reset your NetSec ERP password:</p><p><a href="${resetLink}">${resetLink}</a></p><p>If you did not request this, please ignore this email.</p>`,
    });

    await logAudit({
      userId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'auth',
      entityId: user.id,
      ipAddress: req.ip,
    });

    res.json({ message: genericMsg });
  } catch (err) {
    logger.error('Forgot password error', { error: err.message });
    res.status(500).json({ error: 'Unable to process password reset request' });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  try {
    const { token, newPassword } = req.body || {};
    if (!token || !newPassword) {
      return res.status(400).json({ error: 'Reset token and new password are required' });
    }
    if (String(newPassword).length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long' });
    }

    const tokenHash = crypto.createHash('sha256').update(String(token)).digest('hex');
    const tokRes = await db.query(
      `SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = $1`,
      [tokenHash]
    );

    if (tokRes.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired reset token' });
    }
    const row = tokRes.rows[0];
    if (row.used_at || new Date(row.expires_at) < new Date()) {
      return res.status(400).json({ error: 'Invalid or expired reset token' });
    }

    const hash = await bcrypt.hash(String(newPassword), 12);
    await db.query('UPDATE users SET password = $1 WHERE id = $2', [hash, row.user_id]);
    await db.query('UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE id = $1', [row.id]);

    await logAudit({
      userId: row.user_id,
      action: 'PASSWORD_RESET_COMPLETED',
      entityType: 'auth',
      entityId: row.user_id,
      ipAddress: req.ip,
    });

    res.json({ message: 'Password has been reset successfully. You may now sign in.' });
  } catch (err) {
    logger.error('Reset password error', { error: err.message });
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

const SYSTEM_ROLES = new Set(['super admin', 'super administrator', 'admin', 'administrator', 'employee']);

// GET /api/auth/roles
router.get('/roles', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT r.*,
              COALESCE((
                SELECT COUNT(*)::int FROM users u WHERE LOWER(u.role) = LOWER(r.name)
              ), 0) AS user_count
       FROM roles r
       ORDER BY r.id ASC`
    );
    res.json(result.rows);
  } catch (err) {
    logger.error('Fetch roles error', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

// GET /api/auth/roles/:id
router.get('/roles/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query(
      `SELECT r.*,
              COALESCE((
                SELECT COUNT(*)::int FROM users u WHERE LOWER(u.role) = LOWER(r.name)
              ), 0) AS user_count
       FROM roles r
       WHERE r.id = $1`,
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    logger.error('Fetch role by id error', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch role' });
  }
});

// POST /api/auth/roles
router.post('/roles', authenticate, requireAdmin, async (req, res) => {
  try {
    const { name, description, status = 'Active', icon_type = 'shield', permissions = {} } = req.body;
    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'Role name is required' });
    }

    if (cleanName.toLowerCase() === 'super admin' && !isSuperAdmin(req.user)) {
      return res.status(403).json({ error: 'Only a Super Admin can create or modify the Super Admin role' });
    }

    const existing = await db.query('SELECT id FROM roles WHERE LOWER(name) = LOWER($1)', [cleanName]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: `Role "${cleanName}" already exists` });
    }

    const result = await db.query(
      `INSERT INTO roles (name, description, status, user_count, icon_type, permissions)
       VALUES ($1, $2, $3, 0, $4, $5)
       RETURNING *`,
      [cleanName, description || '', status, icon_type, JSON.stringify(permissions)]
    );

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'ROLE_CREATED',
      entityType: 'role',
      entityId: result.rows[0].id,
      metadata: { name: result.rows[0].name },
      ipAddress: req.ip,
    });

    res.status(201).json({ message: 'Role created successfully', role: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A role with this name already exists' });
    }
    logger.error('Create role error', { error: err.message });
    res.status(500).json({ error: 'Failed to create role' });
  }
});

// PUT /api/auth/roles/:id
router.put('/roles/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, status, permissions, icon_type } = req.body;

    const existingRes = await db.query('SELECT * FROM roles WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }
    const existingRole = existingRes.rows[0];
    const existingLower = String(existingRole.name || '').toLowerCase();
    const isProtectedSuperAdmin = existingLower === 'super admin' || existingLower === 'super administrator';

    if (isProtectedSuperAdmin && !isSuperAdmin(req.user)) {
      return res.status(403).json({ error: 'Only a Super Admin can modify the Super Admin role' });
    }

    if (isProtectedSuperAdmin && status && String(status).toLowerCase() === 'inactive') {
      return res.status(400).json({ error: `System-protected role "${existingRole.name}" cannot be deactivated` });
    }

    const cleanName = name !== undefined && name !== null ? String(name).trim() : null;
    if (cleanName && cleanName.toLowerCase() !== existingLower && SYSTEM_ROLES.has(existingLower)) {
      return res.status(400).json({ error: `System role "${existingRole.name}" cannot be renamed` });
    }

    if (cleanName && cleanName.toLowerCase() !== existingLower) {
      const dup = await db.query('SELECT id FROM roles WHERE LOWER(name) = LOWER($1) AND id <> $2', [cleanName, id]);
      if (dup.rows.length > 0) {
        return res.status(409).json({ error: `Role "${cleanName}" already exists` });
      }
    }

    const result = await db.query(
      `UPDATE roles
       SET name = COALESCE($1, name),
           description = COALESCE($2, description),
           status = COALESCE($3, status),
           icon_type = COALESCE($4, icon_type),
           permissions = CASE WHEN $5::jsonb IS NOT NULL THEN $5::jsonb ELSE permissions END
       WHERE id = $6
       RETURNING *`,
      [
        cleanName,
        description ?? null,
        status ?? null,
        icon_type ?? null,
        permissions ? JSON.stringify(permissions) : null,
        id,
      ]
    );

    const updated = result.rows[0];
    let updatedUsersCount = 0;
    const prevStatus = String(existingRole.status || 'Active').toLowerCase();
    const nextStatus = String(updated.status || 'Active').toLowerCase();

    // When role is deactivated, revoke effective permissions from assigned users (preserve role config)
    if (nextStatus === 'inactive' && !isProtectedSuperAdmin) {
      const revokeRes = await db.query(
        'UPDATE users SET permissions = $1::jsonb WHERE LOWER(role) = LOWER($2)',
        [JSON.stringify({}), existingRole.name]
      );
      updatedUsersCount = revokeRes.rowCount || 0;
      await db.query(
        'UPDATE team_members SET permissions = $1::jsonb WHERE LOWER(role) = LOWER($2)',
        [JSON.stringify({}), existingRole.name]
      ).catch(() => {});
    } else if (permissions !== undefined && permissions !== null) {
      // Active role: automatically propagate updated role permissions to all assigned users
      const syncUsersRes = await db.query(
        'UPDATE users SET permissions = $1::jsonb WHERE LOWER(role) = LOWER($2)',
        [JSON.stringify(permissions), existingRole.name]
      );
      updatedUsersCount = syncUsersRes.rowCount || 0;
      await db.query(
        'UPDATE team_members SET permissions = $1::jsonb WHERE LOWER(role) = LOWER($2)',
        [JSON.stringify(permissions), existingRole.name]
      ).catch(() => {});
    } else if (prevStatus === 'inactive' && nextStatus === 'active') {
      // Reactivated: restore configured permissions to all assigned users
      const restoreRes = await db.query(
        'UPDATE users SET permissions = $1::jsonb WHERE LOWER(role) = LOWER($2)',
        [JSON.stringify(updated.permissions || {}), existingRole.name]
      );
      updatedUsersCount = restoreRes.rowCount || 0;
      await db.query(
        'UPDATE team_members SET permissions = $1::jsonb WHERE LOWER(role) = LOWER($2)',
        [JSON.stringify(updated.permissions || {}), existingRole.name]
      ).catch(() => {});
    }

    // If a custom role was renamed, keep assigned users' role name in sync
    if (cleanName && cleanName.toLowerCase() !== existingLower) {
      await db.query('UPDATE users SET role = $1 WHERE LOWER(role) = LOWER($2)', [cleanName, existingRole.name]);
      await db.query('UPDATE team_members SET role = $1 WHERE LOWER(role) = LOWER($2)', [cleanName, existingRole.name]).catch(() => {});
    }

    const countRes = await db.query(
      'SELECT COUNT(*)::int AS user_count FROM users WHERE LOWER(role) = LOWER($1)',
      [updated.name]
    );
    updated.user_count = countRes.rows[0]?.user_count || 0;

    const auditAction =
      prevStatus !== nextStatus
        ? nextStatus === 'inactive'
          ? 'ROLE_DEACTIVATED'
          : 'ROLE_ACTIVATED'
        : 'ROLE_UPDATED';

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: auditAction,
      entityType: 'role',
      entityId: id,
      metadata: { name: updated.name, status: updated.status, updatedUsersCount },
      ipAddress: req.ip,
    });

    res.json({
      message: 'Role updated successfully',
      role: updated,
      updated_users_count: updatedUsersCount,
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A role with this name already exists' });
    }
    logger.error('Update role error', { error: err.message });
    res.status(500).json({ error: 'Failed to update role' });
  }
});

// PATCH /api/auth/roles/:id/status — activate or deactivate a role with audit logging
router.patch('/roles/:id/status', authenticate, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const desired = String(req.body?.status || '').trim();
    if (desired !== 'Active' && desired !== 'Inactive') {
      return res.status(400).json({ error: 'Status must be "Active" or "Inactive"' });
    }

    const existingRes = await db.query('SELECT * FROM roles WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }
    const role = existingRes.rows[0];
    const roleLower = String(role.name || '').toLowerCase();
    const isProtected = roleLower === 'super admin' || roleLower === 'super administrator';

    if (isProtected && desired === 'Inactive') {
      return res.status(400).json({ error: `System-protected role "${role.name}" cannot be deactivated` });
    }

    const updRes = await db.query(
      'UPDATE roles SET status = $1 WHERE id = $2 RETURNING *',
      [desired, id]
    );
    const updated = updRes.rows[0];

    const effectivePerms = desired === 'Inactive' ? {} : (updated.permissions || {});
    const syncUsers = await db.query(
      'UPDATE users SET permissions = $1::jsonb WHERE LOWER(role) = LOWER($2)',
      [JSON.stringify(effectivePerms), role.name]
    );
    await db.query(
      'UPDATE team_members SET permissions = $1::jsonb WHERE LOWER(role) = LOWER($2)',
      [JSON.stringify(effectivePerms), role.name]
    ).catch(() => {});

    const countRes = await db.query(
      'SELECT COUNT(*)::int AS user_count FROM users WHERE LOWER(role) = LOWER($1)',
      [updated.name]
    );
    updated.user_count = countRes.rows[0]?.user_count || 0;

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: desired === 'Inactive' ? 'ROLE_DEACTIVATED' : 'ROLE_ACTIVATED',
      entityType: 'role',
      entityId: id,
      metadata: { name: updated.name, status: desired, updatedUsersCount: syncUsers.rowCount || 0 },
      ipAddress: req.ip,
    });

    res.json({
      message: `Role "${updated.name}" is now ${desired}.`,
      role: updated,
      updated_users_count: syncUsers.rowCount || 0,
    });
  } catch (err) {
    logger.error('Toggle role status error', { error: err.message });
    res.status(500).json({ error: 'Failed to update role status' });
  }
});

// DELETE /api/auth/roles/:id
router.delete('/roles/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const roleRes = await db.query('SELECT * FROM roles WHERE id = $1', [id]);
    if (roleRes.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }

    const role = roleRes.rows[0];
    const roleLower = String(role.name || '').toLowerCase();
    if (SYSTEM_ROLES.has(roleLower)) {
      return res.status(400).json({ error: `System-critical role "${role.name}" cannot be deleted` });
    }

    const assignedRes = await db.query(
      'SELECT COUNT(*)::int AS count FROM users WHERE LOWER(role) = LOWER($1)',
      [role.name]
    );
    const assignedCount = assignedRes.rows[0]?.count || 0;
    if (assignedCount > 0) {
      return res.status(409).json({
        error: `Cannot delete role "${role.name}" because it is assigned to ${assignedCount} user(s). Reassign those users first.`,
      });
    }

    await db.query('DELETE FROM roles WHERE id = $1', [id]);

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'ROLE_DELETED',
      entityType: 'role',
      entityId: id,
      metadata: { name: role.name },
      ipAddress: req.ip,
    });

    res.json({ message: 'Role deleted successfully', deleted: role });
  } catch (err) {
    logger.error('Delete role error', { error: err.message });
    res.status(500).json({ error: 'Failed to delete role' });
  }
});

// POST /api/auth/roles/:id/duplicate
router.post('/roles/:id/duplicate', authenticate, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const sourceRoleRes = await db.query('SELECT * FROM roles WHERE id = $1', [id]);
    if (sourceRoleRes.rows.length === 0) {
      return res.status(404).json({ error: 'Source role not found' });
    }

    const src = sourceRoleRes.rows[0];
    const newName = `${src.name} (Copy ${Date.now().toString().slice(-4)})`;

    const result = await db.query(
      `INSERT INTO roles (name, description, status, user_count, icon_type, permissions)
       VALUES ($1, $2, 'Active', 0, $3, $4)
       RETURNING *`,
      [newName, src.description, src.icon_type, JSON.stringify(src.permissions)]
    );

    res.status(201).json({ message: 'Role duplicated successfully', role: result.rows[0] });
  } catch (err) {
    logger.error('Duplicate role error', { error: err.message });
    res.status(500).json({ error: 'Failed to duplicate role' });
  }
});

// GET /api/auth/users
router.get('/users', authenticate, async (req, res) => {
  try {
    const result = await db.query(`SELECT ${SAFE_USER_COLS} FROM users ORDER BY id ASC`);
    res.json(result.rows);
  } catch (err) {
    logger.error('Fetch users error', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// POST /api/auth/users
router.post('/users', authenticate, requireAdmin, async (req, res) => {
  try {
    const {
      name,
      username,
      email,
      password,
      role = 'Employee',
      employee_id,
      designation,
      department = 'Development',
      avatar_img,
      phone,
      location = '',
      status = 'Active',
      permissions,
      reporting_manager = '',
      joining_date = '',
      employment_type = 'Full Time',
    } = req.body;

    if (!name || !String(name).trim() || !email || !String(email).trim()) {
      return res.status(400).json({ error: 'Name and email are required' });
    }
    if (String(role).toLowerCase() === 'super admin' && !isSuperAdmin(req.user)) {
      return res.status(403).json({ error: 'Only a Super Admin can assign the Super Admin role' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please provide a valid email address' });
    }

    const cleanUsername = username && username.trim()
      ? username.trim().toLowerCase()
      : cleanEmail.split('@')[0];

    const rawPassword = password && String(password).trim()
      ? String(password).trim()
      : crypto.randomBytes(12).toString('base64url');
    if (rawPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long' });
    }
    const passwordHash = await bcrypt.hash(rawPassword, 12);

    const usernameConflict = await db.query(
      'SELECT id FROM users WHERE LOWER(username) = $1',
      [cleanUsername]
    );
    if (usernameConflict.rows.length > 0) {
      return res.status(409).json({ error: `Username "${cleanUsername}" is already taken.` });
    }

    const emailConflict = await db.query(
      'SELECT id FROM users WHERE LOWER(email) = $1',
      [cleanEmail]
    );
    if (emailConflict.rows.length > 0) {
      return res.status(409).json({ error: `Email "${cleanEmail}" is already registered.` });
    }

    // Block assigning an inactive role to a newly created user
    const roleCheck = await db.query('SELECT status, permissions FROM roles WHERE LOWER(name) = LOWER($1) LIMIT 1', [role]);
    if (roleCheck.rows.length > 0 && String(roleCheck.rows[0].status || 'Active').toLowerCase() === 'inactive') {
      return res.status(400).json({ error: `Cannot assign inactive role "${role}". Activate the role or choose an active role.` });
    }

    // Inherit permissions from assigned role when not explicitly provided
    let resolvedPermissions = permissions;
    const isEmptyPerms =
      resolvedPermissions === undefined ||
      resolvedPermissions === null ||
      (Array.isArray(resolvedPermissions) && resolvedPermissions.length === 0) ||
      (typeof resolvedPermissions === 'object' && !Array.isArray(resolvedPermissions) && Object.keys(resolvedPermissions).length === 0);
    if (isEmptyPerms) {
      resolvedPermissions = roleCheck.rows.length > 0 && roleCheck.rows[0].permissions
        ? roleCheck.rows[0].permissions
        : [];
    }

    let finalEmpId = (employee_id || '').trim() || `EMP-${Date.now().toString().slice(-5)}`;
    const empConflict = await db.query('SELECT id FROM users WHERE employee_id = $1', [finalEmpId]);
    if (empConflict.rows.length > 0) {
      finalEmpId = `${finalEmpId}-${Date.now().toString().slice(-4)}`;
    }

    const result = await db.query(
      `INSERT INTO users (name, username, email, password, role, employee_id, designation, department, avatar_img, phone, location, status, permissions)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING ${SAFE_USER_COLS}`,
      [
        name.trim(),
        cleanUsername,
        cleanEmail,
        passwordHash,
        role,
        finalEmpId,
        designation || role,
        department,
        avatar_img || null,
        phone || '',
        location,
        status,
        JSON.stringify(resolvedPermissions),
      ]
    );

    // Sync into team_members safely
    try {
      await db.query(
        `INSERT INTO team_members (name, username, email, role, designation, department, employee_id, phone, location, status, permissions, reporting_manager, joined_date, employment_type)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT DO NOTHING`,
        [
          name.trim(),
          cleanUsername,
          cleanEmail,
          role,
          designation || role,
          department,
          finalEmpId,
          phone || '',
          location,
          status,
          JSON.stringify(resolvedPermissions),
          reporting_manager || '',
          joining_date || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          employment_type || 'Full Time',
        ]
      );
    } catch (_) {}

    await sendEmail({
      to: cleanEmail,
      subject: 'Welcome to NetSec InfoTech ERP',
      template: 'user_invite',
      text: `Hello ${name.trim()},\n\nYour NetSec ERP account has been created with email ${cleanEmail}. Please contact your administrator or use Forgot Password to set your password.`,
    }).catch(() => {});

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'USER_CREATED',
      entityType: 'user',
      entityId: result.rows[0].id,
      metadata: { email: cleanEmail, role },
      ipAddress: req.ip,
    });

    res.status(201).json({
      message: 'User created successfully',
      user: result.rows[0],
    });
  } catch (err) {
    logger.error('Error creating user', { error: err.message });
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// GET /api/auth/users/:id (never returns password)
router.get('/users/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const isNum = /^\d+$/.test(String(id));
    const result = isNum
      ? await db.query(`SELECT ${SAFE_USER_COLS} FROM users WHERE id = $1 OR employee_id ILIKE $2`, [parseInt(id, 10), id])
      : await db.query(`SELECT ${SAFE_USER_COLS} FROM users WHERE employee_id ILIKE $1`, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    logger.error('Fetch user by id error', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

// PUT /api/auth/users/:id
router.put('/users/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const isNum = /^\d+$/.test(String(id));
    const existing = isNum
      ? await db.query(`SELECT ${SAFE_USER_COLS} FROM users WHERE id = $1 OR employee_id ILIKE $2`, [parseInt(id, 10), id])
      : await db.query(`SELECT ${SAFE_USER_COLS} FROM users WHERE employee_id ILIKE $1`, [id]);

    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const target = existing.rows[0];
    const superAdmin = isSuperAdmin(req.user);

    // Security policy: only Super Admin can modify profile details
    if (!superAdmin) {
      return res.status(403).json({ error: 'Only a Super Admin can modify profile details.' });
    }
    const admin = superAdmin;

    const {
      name,
      username,
      email,
      password,
      employee_id,
      role,
      designation,
      department,
      avatar_img,
      status,
      permissions,
      phone,
      location,
    } = req.body;

    // Prevent duplicate email or username when updating
    const cleanEmail = email !== undefined && email !== null && String(email).trim()
      ? String(email).trim().toLowerCase()
      : null;
    if (cleanEmail && cleanEmail !== String(target.email || '').toLowerCase()) {
      const dupEmail = await db.query(
        'SELECT id FROM users WHERE LOWER(email) = $1 AND id <> $2',
        [cleanEmail, target.id]
      );
      if (dupEmail.rows.length > 0) {
        return res.status(409).json({ error: `Email "${cleanEmail}" is already registered.` });
      }
    }

    const cleanUsername = username !== undefined && username !== null && String(username).trim()
      ? String(username).trim().toLowerCase()
      : null;
    if (cleanUsername && cleanUsername !== String(target.username || '').toLowerCase()) {
      const dupUser = await db.query(
        'SELECT id FROM users WHERE LOWER(username) = $1 AND id <> $2',
        [cleanUsername, target.id]
      );
      if (dupUser.rows.length > 0) {
        return res.status(409).json({ error: `Username "${cleanUsername}" is already taken.` });
      }
    }

    // Prevent non-admins from escalating privileges or status
    const safeRole = admin ? (role ?? null) : null;
    const safeStatus = admin ? (status ?? null) : null;
    let safePermissions = admin && permissions ? JSON.stringify(permissions) : null;
    const safeEmpId = admin ? (employee_id ?? null) : null;

    if (safeRole && String(safeRole).toLowerCase() === 'super admin' && !isSuperAdmin(req.user)) {
      return res.status(403).json({ error: 'Only a Super Admin can grant the Super Admin role' });
    }

    // Block assigning an inactive role & auto-replace permissions when role changes
    if (safeRole && String(safeRole).toLowerCase() !== String(target.role || '').toLowerCase()) {
      const nextRoleRes = await db.query(
        'SELECT status, permissions FROM roles WHERE LOWER(name) = LOWER($1) LIMIT 1',
        [safeRole]
      );
      if (nextRoleRes.rows.length > 0) {
        if (String(nextRoleRes.rows[0].status || 'Active').toLowerCase() === 'inactive') {
          return res.status(400).json({ error: `Cannot assign inactive role "${safeRole}". Activate the role first.` });
        }
        // Replace old role permissions with the new role's permissions unless explicitly overridden
        if (!safePermissions) {
          safePermissions = JSON.stringify(nextRoleRes.rows[0].permissions || {});
        }
      }
    }

    let passwordHash = null;
    if (password && String(password).trim()) {
      if (!admin) {
        return res.status(403).json({ error: 'Use /api/auth/change-password to update your password' });
      }
      if (String(password).trim().length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters long' });
      }
      passwordHash = await bcrypt.hash(String(password).trim(), 12);
    }

    const result = await db.query(
      `UPDATE users
       SET name = COALESCE($1, name),
           email = COALESCE($2, email),
           employee_id = COALESCE($3, employee_id),
           role = COALESCE($4, role),
           designation = COALESCE($5, designation),
           department = COALESCE($6, department),
           status = COALESCE($7, status),
           phone = COALESCE($8, phone),
           location = COALESCE($9, location),
           permissions = CASE WHEN $10::jsonb IS NOT NULL THEN $10::jsonb ELSE permissions END,
           username = COALESCE($11, username),
           avatar_img = COALESCE($12, avatar_img),
           password = COALESCE($13, password)
       WHERE id = $14
       RETURNING ${SAFE_USER_COLS}`,
      [
        name ?? null,
        cleanEmail,
        safeEmpId,
        safeRole,
        designation ?? null,
        department ?? null,
        safeStatus,
        phone ?? null,
        location ?? null,
        safePermissions,
        cleanUsername,
        avatar_img ?? null,
        passwordHash,
        target.id,
      ]
    );

    // Best-effort sync to team_members
    await db.query(
      `UPDATE team_members
       SET name = COALESCE($1, name),
           email = COALESCE($2, email),
           role = COALESCE($3, role),
           designation = COALESCE($4, designation),
           department = COALESCE($5, department),
           status = COALESCE($6, status),
           phone = COALESCE($7, phone),
           location = COALESCE($8, location)
       WHERE LOWER(email) = LOWER($9) OR (employee_id IS NOT NULL AND employee_id = $10)`,
      [
        name ?? null,
        cleanEmail,
        safeRole,
        designation ?? null,
        department ?? null,
        safeStatus,
        phone ?? null,
        location ?? null,
        target.email,
        target.employee_id,
      ]
    ).catch(() => {});

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'USER_UPDATED',
      entityType: 'user',
      entityId: target.id,
      ipAddress: req.ip,
    });

    res.json({ message: 'User updated successfully', user: result.rows[0] });
  } catch (err) {
    logger.error('Error updating user', { error: err.message });
    res.status(500).json({ error: 'Failed to update user' });
  }
});

// DELETE /api/auth/users/:id
router.delete('/users/:id', authenticate, requireSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const isNum = /^\d+$/.test(String(id));
    const existing = isNum
      ? await db.query('SELECT id, name, email, employee_id FROM users WHERE id = $1 OR employee_id ILIKE $2', [parseInt(id, 10), id])
      : await db.query('SELECT id, name, email, employee_id FROM users WHERE employee_id ILIKE $1', [id]);

    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const target = existing.rows[0];
    if (target.id === req.user.id) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }

    await db.query('DELETE FROM users WHERE id = $1', [target.id]);
    await db.query('DELETE FROM team_members WHERE LOWER(email) = LOWER($1)', [target.email]).catch(() => {});

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'USER_DELETED',
      entityType: 'user',
      entityId: target.id,
      metadata: { email: target.email },
      ipAddress: req.ip,
    });

    res.json({ message: 'User deleted successfully', deleted: target });
  } catch (err) {
    logger.error('Error deleting user', { error: err.message });
    res.status(500).json({ error: 'Failed to delete user' });
  }
});

module.exports = router;
