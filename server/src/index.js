const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const db = require('./db');
const logger = require('./lib/logger');
const jwt = require('jsonwebtoken');
const { authenticate, JWT_SECRET } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 5000;
const isProd = process.env.NODE_ENV === 'production';

// Trust first proxy so req.ip reflects real client IP behind reverse proxy / Next.js rewrites
app.set('trust proxy', 1);

// Security headers
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(logger.requestIdMiddleware);

// CORS restricted via ALLOWED_ORIGINS env var
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin) || (!isProd && /^http:\/\/localhost:\d+$/.test(origin))) {
      return callback(null, true);
    }
    return callback(new Error('Origin not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-Webhook-Secret'],
}));

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ limit: '2mb', extended: true }));
app.use(morgan(isProd ? 'combined' : 'dev'));

// Development-only API request diagnostics & repeat-burst detector (never logs tokens/cookies/passwords)
if (!isProd) {
  const recentApiHits = new Map();
  app.use('/api', (req, res, next) => {
    const startNs = process.hrtime.bigint();
    const endpoint = req.originalUrl.split('?')[0];
    const key = `${req.method}:${endpoint}`;
    const now = Date.now();

    const hits = (recentApiHits.get(key) || []).filter((t) => now - t < 2000);
    hits.push(now);
    recentApiHits.set(key, hits);

    if (hits.length === 15) {
      logger.warn('Repeated API request burst detected', {
        requestId: req.requestId,
        method: req.method,
        endpoint,
        hitsIn2s: hits.length,
        caller: req.headers['x-client-caller'] || req.headers.referer || 'unknown',
      });
    }

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      if (res.statusCode >= 400 || durationMs > 500) {
        logger.info('API diagnostic', {
          requestId: req.requestId,
          method: req.method,
          endpoint,
          status: res.statusCode,
          durationMs: Number(durationMs.toFixed(2)),
          caller: req.headers['x-client-caller'] || 'browser',
        });
      }
    });
    next();
  });
}

// Helper: safe key combining authenticated user id (if valid JWT) or client IP
function getRateLimitKey(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const raw = authHeader.slice(7).trim();
    try {
      const payload = jwt.verify(raw, JWT_SECRET);
      if (payload && payload.sub) {
        return `user:${payload.sub}`;
      }
    } catch (_) {
      // Invalid/expired token falls back to IP-based limiting
    }
  }
  return `ip:${req.ip || 'unknown'}`;
}

function makeLimitHandler(limiterName, message) {
  return (req, res, _next, options) => {
    const retryAfterSec = Math.ceil((options.windowMs || 15 * 60 * 1000) / 1000);
    res.set('Retry-After', String(retryAfterSec));
    logger.warn('Rate limit exceeded', {
      limiter: limiterName,
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl || req.path,
      ip: req.ip,
    });
    res.status(429).json({ error: message, retryAfter: retryAfterSec });
  };
}

// Separate rate limiters (no double-limiting between authLimiter and apiLimiter)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isProd ? 25 : 200,
  standardHeaders: true,
  legacyHeaders: false,
  handler: makeLimitHandler('authLimiter', 'Too many authentication attempts. Please try again later.'),
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isProd ? 600 : 5000,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { keyGeneratorIpFallback: false },
  keyGenerator: getRateLimitKey,
  skip: (req) =>
    req.path === '/health' ||
    req.path === '/auth/login' ||
    req.path === '/auth/forgot-password',
  handler: makeLimitHandler('apiLimiter', 'Too many requests. Please slow down and try again shortly.'),
});

app.use('/api/', apiLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);

// Route imports
const authRoutes = require('./routes/auth');
const statsRoutes = require('./routes/stats');
const projectsRoutes = require('./routes/projects');
const servicesRoutes = require('./routes/services');
const clientsRoutes = require('./routes/clients');
const ticketsRoutes = require('./routes/tickets');
const alertsRoutes = require('./routes/alerts');
const teamRoutes = require('./routes/team');
const invoicesRoutes = require('./routes/invoices');
const reportsRoutes = require('./routes/reports');
const settingsRoutes = require('./routes/settings');
const quotationsRoutes = require('./routes/quotations');
const calendarRoutes = require('./routes/calendar');
const filesRoutes = require('./routes/files');
const paymentsRoutes = require('./routes/payments');
const attendanceRoutes = require('./routes/attendance');
const payrollRoutes = require('./routes/payroll');
const employeesRoutes = require('./routes/employees');
const expensesRoutes = require('./routes/expenses');
const tasksRoutes = require('./routes/tasks');
const leavesRoutes = require('./routes/leaves');
const hrmsDocsRoutes = require('./routes/hrmsDocs');
const organizationRoutes = require('./routes/organization');
const dashboardEngineRoutes = require('./routes/dashboardEngine');
const performanceRoutes = require('./routes/performance');
const recruitmentRoutes = require('./routes/recruitment');
const notificationsRoutes = require('./routes/notifications');
const searchRoutes = require('./routes/search');
const chatRoutes = require('./routes/chat');
const crmRoutes = require('./routes/crm');
const crmR2Routes = require('./routes/crm_r2');
const itsmRoutes = require('./routes/itsm');
const omniRoutes = require('./routes/omnichannel');

// Public health check with real DB probe
app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({
      status: 'online',
      system: 'NetSec InfoTech Backend API',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    logger.error('Health check DB failure', { error: err.message });
    res.status(503).json({
      status: 'degraded',
      system: 'NetSec InfoTech Backend API',
      database: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
});

// Auth routes (login/forgot/reset public; others enforce auth internally)
app.use('/api/auth', authRoutes);

// Alerts webhook is secret-authenticated; rest of /api/alerts requires JWT internally
app.use('/api/alerts', alertsRoutes);

// Protected API routes
app.use('/api/employees', authenticate, employeesRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/payroll', payrollRoutes);
app.use('/api/expenses', authenticate, expensesRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/projects', authenticate, projectsRoutes);
app.use('/api/services', authenticate, servicesRoutes);
app.use('/api/clients', authenticate, clientsRoutes);
app.use('/api/tickets', ticketsRoutes);
app.use('/api/team', authenticate, teamRoutes);
app.use('/api/invoices', invoicesRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/settings', authenticate, settingsRoutes);
app.use('/api/quotations', quotationsRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/files', filesRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/tasks', tasksRoutes);
app.use('/api/leaves', leavesRoutes);
app.use('/api/hrms', hrmsDocsRoutes);
app.use('/api/organization', authenticate, organizationRoutes);
app.use('/api/dashboard', authenticate, dashboardEngineRoutes);
app.use('/api/performance', performanceRoutes);
app.use('/api/recruitment', recruitmentRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/crm', crmRoutes);
app.use('/api/crm/r2', crmR2Routes);
app.use('/api/itsm', itsmRoutes);
app.use('/api/omnichannel', omniRoutes);

// Fallback 404
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Error handling middleware (never leaks stack traces in production)
app.use((err, req, res, next) => {
  logger.error('Unhandled server error', {
    requestId: req.requestId,
    method: req.method,
    path: req.path,
    error: err.message,
  });
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    error: isProd && status >= 500 ? 'Internal server error' : (err.message || 'Internal server error'),
    requestId: req.requestId,
  });
});

async function ensureDefaultAdmin() {
  try {
    const email = (process.env.BOOTSTRAP_ADMIN_EMAIL || 'admin@netsecinfotech.com').toLowerCase();
    const adminCheck = await db.query(
      `SELECT id FROM users WHERE LOWER(email) = $1 OR LOWER(username) = 'admin'`,
      [email]
    );
    if (adminCheck.rows.length === 0) {
      const bootstrapPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
      if (!bootstrapPassword) {
        logger.warn('No admin user found and BOOTSTRAP_ADMIN_PASSWORD is not set; skipping auto-seed.');
        return;
      }
      const passwordHash = await bcrypt.hash(bootstrapPassword, 12);
      await db.query(
        `INSERT INTO users (name, username, email, password, role, employee_id, designation, department, phone, location, status, permissions)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Active',$11)`,
        [
          'NetSec Admin',
          'admin',
          email,
          passwordHash,
          'Super Admin',
          'ADM001',
          'Super Administrator',
          'Executive',
          '',
          '',
          JSON.stringify(['all']),
        ]
      );
      logger.info('Bootstrap Super Admin account created from environment variables');
    }
  } catch (err) {
    logger.warn('Bootstrap admin check notice', { error: err.message });
  }
}

if (require.main === module) {
  app.listen(PORT, () => {
    logger.info(`NetSec InfoTech Backend running on http://localhost:${PORT}`, { env: process.env.NODE_ENV || 'development' });
    ensureDefaultAdmin();
  });
}

module.exports = app;
