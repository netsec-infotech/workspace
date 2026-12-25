const jwt = require('jsonwebtoken');
const db = require('../db');
const logger = require('../lib/logger');

const JWT_SECRET = process.env.JWT_SECRET || (
  process.env.NODE_ENV === 'production'
    ? (() => { throw new Error('JWT_SECRET must be set in production'); })()
    : 'netsec_dev_jwt_secret_change_in_production_32chars'
);
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';

function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      employee_id: user.employee_id || null,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

function isSuperAdmin(user) {
  if (!user) return false;
  const role = String(user.role || '').trim().toLowerCase();
  if (role === 'super admin' || role === 'super administrator') return true;
  if (Array.isArray(user.permissions) && user.permissions.some((p) => String(p).toLowerCase() === 'all')) return true;
  if (user.permissions && typeof user.permissions === 'object' && !Array.isArray(user.permissions) && user.permissions.all) return true;
  return false;
}

function isAdmin(user) {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;
  const role = String(user.role || '').toLowerCase();
  return role === 'admin' || role === 'administrator' || role === 'hr manager' || role === 'manager';
}

function hasPermission(user, moduleKey, action = 'view') {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;

  const perms = user.permissions;
  const key = String(moduleKey || '').toLowerCase();
  const act = String(action || 'view').toLowerCase();

  if (Array.isArray(perms)) {
    const lower = perms.map((p) => String(p).toLowerCase());
    if (lower.includes('all')) return true;
    if (lower.includes(`${key}:${act}`) || lower.includes(`${key}_${act}`)) return true;
    if (lower.includes(key)) return true;
    // Aliases
    if (key === 'invoices' && lower.includes('finance')) return true;
    if (key === 'payments' && (lower.includes('finance') || lower.includes('invoices'))) return true;
    if (key === 'expenses' && lower.includes('finance')) return true;
    if (key === 'employees' && lower.includes('hrms')) return true;
    if (key === 'attendance' && lower.includes('hrms')) return true;
    if (key === 'payroll' && lower.includes('hrms')) return true;
    if (key === 'leaves' && (lower.includes('hrms') || lower.includes('leave'))) return true;
    if (key === 'team' && lower.includes('users_roles')) return true;
    return false;
  }

  if (perms && typeof perms === 'object') {
    if (perms.all) return true;
    const mod = perms[key] || perms[moduleKey];
    if (mod === true) return true;
    if (mod && typeof mod === 'object') {
      if (mod[act] !== undefined) return Boolean(mod[act]);
      return Boolean(mod.view && act === 'view');
    }
  }

  return false;
}

async function loadUserFromToken(token) {
  const payload = jwt.verify(token, JWT_SECRET);
  const { rows } = await db.query(
    `SELECT id, name, username, email, role, employee_id, designation, department, avatar_img, phone, location, status, permissions
     FROM users WHERE id = $1`,
    [payload.sub]
  );
  if (rows.length === 0) return null;
  const user = rows[0];
  if (String(user.status || '').toLowerCase() === 'inactive') return null;

  if (typeof user.permissions === 'string') {
    try { user.permissions = JSON.parse(user.permissions); } catch (_) {}
  }

  // Always check live role status so deactivating a role immediately revokes access
  const roleRes = await db.query(
    'SELECT status, permissions FROM roles WHERE LOWER(name) = LOWER($1) LIMIT 1',
    [user.role]
  );
  const roleRow = roleRes.rows[0];
  const roleLower = String(user.role || '').trim().toLowerCase();
  const isProtectedSuperAdmin = roleLower === 'super admin' || roleLower === 'super administrator';

  if (roleRow && String(roleRow.status || 'Active').toLowerCase() === 'inactive' && !isProtectedSuperAdmin) {
    user.permissions = {};
    user.role_inactive = true;
    return user;
  }

  if (
    !user.permissions ||
    (Array.isArray(user.permissions) && user.permissions.length === 0) ||
    (typeof user.permissions === 'object' && !Array.isArray(user.permissions) && Object.keys(user.permissions).length === 0)
  ) {
    if (roleRow && roleRow.permissions) {
      user.permissions = roleRow.permissions;
    }
  }
  return user;
}

function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  // Support token query param strictly for authenticated file downloads from browser links
  if (req.query && req.query.token && req.path.includes('/download')) {
    return String(req.query.token);
  }
  return null;
}

async function authenticate(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      logger.warn('Auth rejected: missing token', {
        requestId: req.requestId,
        method: req.method,
        path: req.originalUrl || req.path,
        ip: req.ip,
        reason: 'missing_token',
      });
      return res.status(401).json({ error: 'Authentication required' });
    }
    const user = await loadUserFromToken(token);
    if (!user) {
      logger.warn('Auth rejected: inactive or missing user session', {
        requestId: req.requestId,
        method: req.method,
        path: req.originalUrl || req.path,
        ip: req.ip,
        reason: 'session_invalid',
      });
      return res.status(401).json({ error: 'Invalid or expired session' });
    }
    req.user = user;
    next();
  } catch (err) {
    const reason = err && err.name === 'TokenExpiredError' ? 'token_expired' : 'token_invalid';
    logger.warn('Auth rejected: JWT verification failed', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl || req.path,
      ip: req.ip,
      reason,
    });
    return res.status(401).json({ error: reason === 'token_expired' ? 'Session expired' : 'Invalid or expired token' });
  }
}

function requireSuperAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (!isSuperAdmin(req.user)) {
    return res.status(403).json({ error: 'Super Admin access required' });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (!isAdmin(req.user)) {
    return res.status(403).json({ error: 'Administrator access required' });
  }
  next();
}

function requirePermission(moduleKey, action = 'view') {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (hasPermission(req.user, moduleKey, action) || (action === 'view' && isAdmin(req.user))) {
      return next();
    }
    return res.status(403).json({ error: `Forbidden: missing ${moduleKey}:${action} permission` });
  };
}

module.exports = {
  JWT_SECRET,
  JWT_EXPIRES_IN,
  signToken,
  isSuperAdmin,
  isAdmin,
  hasPermission,
  authenticate,
  requireSuperAdmin,
  requireAdmin,
  requirePermission,
};
