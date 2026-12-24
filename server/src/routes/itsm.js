const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const logger = require('../lib/logger');

function getTenantId(req) {
  return Number(req.user?.tenant_id || 1);
}

// GET /api/itsm/meta
router.get('/meta', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const [ticketStats, assetStats, slaCount, kbCount] = await Promise.all([
      db.query(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE LOWER(status) IN ('open','new','in progress','pending'))::int AS open_count,
           COUNT(*) FILTER (WHERE LOWER(status) IN ('resolved','closed','completed'))::int AS resolved_count,
           COUNT(*) FILTER (WHERE assigned_to IS NULL OR TRIM(assigned_to) = '' OR LOWER(assigned_to) = 'unassigned')::int AS unassigned_count,
           COUNT(*) FILTER (WHERE LOWER(priority) IN ('urgent','critical','high') AND LOWER(status) NOT IN ('resolved','closed','completed'))::int AS critical_count
         FROM tickets`
      ),
      db.query(
        `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'Active')::int AS active
         FROM itsm_assets WHERE tenant_id = $1`,
        [tenantId]
      ),
      db.query('SELECT COUNT(*)::int AS cnt FROM itsm_sla_policies WHERE tenant_id = $1 AND is_active = TRUE', [tenantId]),
      db.query('SELECT COUNT(*)::int AS cnt FROM itsm_kb_articles WHERE tenant_id = $1 AND is_published = TRUE', [tenantId]),
    ]);
    res.json({
      tickets: ticketStats.rows[0],
      assets: assetStats.rows[0],
      slaPolicies: slaCount.rows[0].cnt,
      kbArticles: kbCount.rows[0].cnt,
    });
  } catch (err) {
    logger.error('ITSM meta error', { error: err.message });
    res.status(500).json({ error: 'Failed to load ITSM metadata' });
  }
});

// GET /api/itsm/reports
router.get('/reports', authenticate, async (req, res) => {
  try {
    const [byStatus, byPriority, byCategory] = await Promise.all([
      db.query(`SELECT COALESCE(NULLIF(status,''),'Open') AS status, COUNT(*)::int AS count FROM tickets GROUP BY status ORDER BY count DESC`),
      db.query(`SELECT COALESCE(NULLIF(priority,''),'Medium') AS priority, COUNT(*)::int AS count FROM tickets GROUP BY priority ORDER BY count DESC`),
      db.query(`SELECT COALESCE(NULLIF(category,''),'General') AS category, COUNT(*)::int AS count FROM tickets GROUP BY category ORDER BY count DESC LIMIT 10`),
    ]);
    res.json({ byStatus: byStatus.rows, byPriority: byPriority.rows, byCategory: byCategory.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load ITSM reports' });
  }
});

// SLA Policies CRUD
router.get('/sla-policies', authenticate, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM itsm_sla_policies WHERE tenant_id = $1 ORDER BY response_minutes ASC', [getTenantId(req)]);
  res.json(rows);
});

router.post('/sla-policies', authenticate, async (req, res) => {
  const { name, priority = 'Medium', response_minutes = 60, resolution_minutes = 480, business_hours_only = true } = req.body;
  if (!name) return res.status(400).json({ error: 'Policy name is required' });
  const { rows } = await db.query(
    `INSERT INTO itsm_sla_policies (tenant_id, name, priority, response_minutes, resolution_minutes, business_hours_only)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (tenant_id, name) DO UPDATE SET response_minutes = EXCLUDED.response_minutes, resolution_minutes = EXCLUDED.resolution_minutes
     RETURNING *`,
    [getTenantId(req), name, priority, Number(response_minutes), Number(resolution_minutes), Boolean(business_hours_only)]
  );
  res.status(201).json(rows[0]);
});

router.delete('/sla-policies/:id', authenticate, async (req, res) => {
  await db.query('DELETE FROM itsm_sla_policies WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
  res.json({ success: true });
});

// IT Assets CRUD
router.get('/assets', authenticate, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM itsm_assets WHERE tenant_id = $1 ORDER BY id ASC', [getTenantId(req)]);
  res.json(rows);
});

router.post('/assets', authenticate, async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.name || !b.asset_tag) return res.status(400).json({ error: 'Asset tag and name are required' });
    const { rows } = await db.query(
      `INSERT INTO itsm_assets (tenant_id, asset_tag, name, asset_type, vendor, model, ip_address, assigned_to, location, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [getTenantId(req), b.asset_tag, b.name, b.asset_type || 'Server', b.vendor || '', b.model || '', b.ip_address || '', b.assigned_to || 'IT Infra', b.location || 'HQ', b.status || 'Active']
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create asset' });
  }
});

router.delete('/assets/:id', authenticate, async (req, res) => {
  await db.query('DELETE FROM itsm_assets WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
  res.json({ success: true });
});

// Knowledge Base CRUD
router.get('/kb', authenticate, async (req, res) => {
  const { search } = req.query;
  const tenantId = getTenantId(req);
  if (search) {
    const { rows } = await db.query(
      `SELECT * FROM itsm_kb_articles WHERE tenant_id = $1 AND (title ILIKE $2 OR content ILIKE $2 OR category ILIKE $2) ORDER BY updated_at DESC`,
      [tenantId, `%${search}%`]
    );
    return res.json(rows);
  }
  const { rows } = await db.query('SELECT * FROM itsm_kb_articles WHERE tenant_id = $1 ORDER BY updated_at DESC', [tenantId]);
  res.json(rows);
});

router.post('/kb', authenticate, async (req, res) => {
  const { title, category = 'General', content, tags = [] } = req.body;
  if (!title || !content) return res.status(400).json({ error: 'Title and content are required' });
  const { rows } = await db.query(
    `INSERT INTO itsm_kb_articles (tenant_id, title, category, content, tags, author_name)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6) RETURNING *`,
    [getTenantId(req), title, category, content, JSON.stringify(tags), req.user.name]
  );
  res.status(201).json(rows[0]);
});

router.delete('/kb/:id', authenticate, async (req, res) => {
  await db.query('DELETE FROM itsm_kb_articles WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
  res.json({ success: true });
});

// AI Triage Assist for any ticket
router.post('/tickets/:id/classify', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM tickets WHERE id = $1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Ticket not found' });
    const t = rows[0];
    const text = `${t.title || ''} ${t.subtitle || ''} ${t.description || ''}`.toLowerCase();

    let suggestedPriority = 'Medium';
    let suggestedCategory = t.category || 'IT Support';
    if (/down|outage|breach|ransomware|critical|urgent|firewall|brute/.test(text)) {
      suggestedPriority = 'Urgent';
      suggestedCategory = 'Cybersecurity / Incident';
    } else if (/vpn|network|server|latency|slow|crash/.test(text)) {
      suggestedPriority = 'High';
      suggestedCategory = 'Network Infrastructure';
    } else if (/password|mfa|login|access/.test(text)) {
      suggestedPriority = 'Medium';
      suggestedCategory = 'Access Control';
    }

    const kbRes = await db.query(
      'SELECT id, title, category FROM itsm_kb_articles WHERE tenant_id = $1 ORDER BY id ASC LIMIT 2',
      [getTenantId(req)]
    );

    res.json({
      requiresApproval: true,
      suggestedPriority,
      suggestedCategory,
      relatedArticles: kbRes.rows,
      draftReply: `Hello ${t.client_name || 'Customer'},\n\nThank you for contacting NetSec Global Security Support regarding "${t.title}". We have classified this ticket as ${suggestedPriority} priority under ${suggestedCategory}. Our engineering team is reviewing it now and will update you within our SLA window.\n\nRegards,\n${req.user.name}`,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to classify ticket' });
  }
});

// Bulk Delete endpoints for ITSM
router.post('/tickets/bulk-delete', authenticate, async (req, res) => {
  const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (!ids.length) return res.status(400).json({ error: 'No ticket IDs provided' });
  const result = await db.query('DELETE FROM tickets WHERE id = ANY($1::int[])', [ids]);
  res.json({ deleted: result.rowCount || 0 });
});

router.post('/assets/bulk-delete', authenticate, async (req, res) => {
  const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (!ids.length) return res.status(400).json({ error: 'No asset IDs provided' });
  const result = await db.query('DELETE FROM itsm_assets WHERE id = ANY($1::int[]) AND tenant_id = $2', [ids, getTenantId(req)]);
  res.json({ deleted: result.rowCount || 0 });
});

router.post('/kb/bulk-delete', authenticate, async (req, res) => {
  const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (!ids.length) return res.status(400).json({ error: 'No article IDs provided' });
  const result = await db.query('DELETE FROM itsm_kb_articles WHERE id = ANY($1::int[]) AND tenant_id = $2', [ids, getTenantId(req)]);
  res.json({ deleted: result.rowCount || 0 });
});

module.exports = router;
