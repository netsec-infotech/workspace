const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const { nextSequence } = require('../lib/sequences');
const logger = require('../lib/logger');

function getTenantId(req) {
  return Number(req.user?.tenant_id || 1);
}

function checkEnvConfigured(channelKey) {
  if (channelKey === 'webchat') return true;
  if (channelKey === 'whatsapp') return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);
  if (channelKey === 'instagram') return Boolean(process.env.META_APP_ID && process.env.META_IG_ACCESS_TOKEN);
  if (channelKey === 'facebook') return Boolean(process.env.META_APP_ID && process.env.META_PAGE_ACCESS_TOKEN);
  if (channelKey === 'gmail') return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  if (channelKey === 'outlook') return Boolean(process.env.MS_CLIENT_ID && process.env.MS_CLIENT_SECRET);
  return false;
}

// GET /api/omnichannel/meta
router.get('/meta', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const [counts, channels] = await Promise.all([
      db.query(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE unread_count > 0)::int AS unread,
           COUNT(*) FILTER (WHERE assigned_to_id IS NULL)::int AS unassigned,
           COUNT(*) FILTER (WHERE status = 'Open')::int AS open_count,
           COUNT(*) FILTER (WHERE status = 'Archived')::int AS archived_count
         FROM omni_conversations WHERE tenant_id = $1`,
        [tenantId]
      ),
      db.query('SELECT * FROM omni_channels WHERE tenant_id = $1 ORDER BY id ASC', [tenantId]),
    ]);
    res.json({ summary: counts.rows[0], channels: channels.rows });
  } catch (err) {
    logger.error('Omnichannel meta error', { error: err.message });
    res.status(500).json({ error: 'Failed to load omnichannel metadata' });
  }
});

// Channels
router.get('/channels', authenticate, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM omni_channels WHERE tenant_id = $1 ORDER BY id ASC', [getTenantId(req)]);
  res.json(rows.map((c) => ({ ...c, env_configured: checkEnvConfigured(c.channel_key) })));
});

router.post('/channels/:id/verify', authenticate, async (req, res) => {
  const tenantId = getTenantId(req);
  const { rows } = await db.query('SELECT * FROM omni_channels WHERE id = $1 AND tenant_id = $2', [req.params.id, tenantId]);
  if (!rows.length) return res.status(404).json({ error: 'Channel not found' });
  const ch = rows[0];
  const configured = checkEnvConfigured(ch.channel_key);
  const status = ch.channel_key === 'webchat' ? 'operational' : (configured ? 'configured' : 'awaiting_credentials');
  await db.query('UPDATE omni_channels SET status = $1, last_verified_at = CURRENT_TIMESTAMP WHERE id = $2', [status, ch.id]);
  res.json({
    channel: ch.name,
    status,
    verified: configured,
    message: configured
      ? `${ch.name} credentials detected.`
      : `Missing required environment variables: ${(ch.required_env || []).join(', ')}`,
  });
});

// Conversations
router.get('/conversations', authenticate, async (req, res) => {
  const tenantId = getTenantId(req);
  const { channel, status, filter, search } = req.query;
  let query = `
    SELECT c.*, l.lead_code, l.lead_score, l.deal_value, l.stage AS lead_stage
    FROM omni_conversations c
    LEFT JOIN crm_leads l ON l.id = c.linked_lead_id
    WHERE c.tenant_id = $1
  `;
  const params = [tenantId];

  if (channel && channel !== 'all') {
    params.push(channel);
    query += ` AND c.channel_type = $${params.length}`;
  }
  if (status && status !== 'all') {
    params.push(status);
    query += ` AND c.status = $${params.length}`;
  }
  if (filter === 'unassigned') query += ' AND c.assigned_to_id IS NULL';
  if (filter === 'mine') { params.push(req.user.id); query += ` AND c.assigned_to_id = $${params.length}`; }
  if (filter === 'unread') query += ' AND c.unread_count > 0';
  if (search) {
    params.push(`%${search}%`);
    query += ` AND (c.customer_name ILIKE $${params.length} OR c.customer_company ILIKE $${params.length} OR c.last_message ILIKE $${params.length})`;
  }
  query += ' ORDER BY c.last_message_at DESC';
  const { rows } = await db.query(query, params);
  res.json(rows);
});

router.get('/conversations/:id', authenticate, async (req, res) => {
  const tenantId = getTenantId(req);
  const { rows } = await db.query(
    `SELECT c.*, l.lead_code, l.lead_score, l.deal_value, l.stage AS lead_stage
     FROM omni_conversations c
     LEFT JOIN crm_leads l ON l.id = c.linked_lead_id
     WHERE c.id = $1 AND c.tenant_id = $2`,
    [req.params.id, tenantId]
  );
  if (!rows.length) return res.status(404).json({ error: 'Conversation not found' });
  const msgs = await db.query('SELECT * FROM omni_messages WHERE conversation_id = $1 ORDER BY created_at ASC', [req.params.id]);
  await db.query('UPDATE omni_conversations SET unread_count = 0 WHERE id = $1', [req.params.id]);
  res.json({ ...rows[0], messages: msgs.rows });
});

router.patch('/conversations/:id', authenticate, async (req, res) => {
  const { status, assigned_to_id, assigned_to_name, priority, tags } = req.body;
  const { rows } = await db.query(
    `UPDATE omni_conversations
     SET status = COALESCE($1, status),
         assigned_to_id = COALESCE($2, assigned_to_id),
         assigned_to_name = COALESCE($3, assigned_to_name),
         priority = COALESCE($4, priority),
         tags = CASE WHEN $5::jsonb IS NOT NULL THEN $5::jsonb ELSE tags END
     WHERE id = $6 AND tenant_id = $7 RETURNING *`,
    [status ?? null, assigned_to_id ?? null, assigned_to_name ?? null, priority ?? null, tags !== undefined ? JSON.stringify(tags) : null, req.params.id, getTenantId(req)]
  );
  res.json(rows[0] || {});
});

router.post('/conversations/:id/messages', authenticate, async (req, res) => {
  const tenantId = getTenantId(req);
  const { body, direction = 'outbound' } = req.body;
  if (!body || !String(body).trim()) return res.status(400).json({ error: 'Message body is required' });
  const convRes = await db.query('SELECT * FROM omni_conversations WHERE id = $1 AND tenant_id = $2', [req.params.id, tenantId]);
  if (!convRes.rows.length) return res.status(404).json({ error: 'Conversation not found' });
  const conv = convRes.rows[0];
  const externalOk = checkEnvConfigured(conv.channel_type);
  const deliveryStatus = direction === 'note' ? 'internal' : (conv.channel_type === 'webchat' ? 'delivered' : (externalOk ? 'queued' : 'saved_draft_awaiting_credentials'));

  const { rows } = await db.query(
    `INSERT INTO omni_messages (tenant_id, conversation_id, channel_type, direction, sender_name, body, delivery_status)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [tenantId, conv.id, conv.channel_type, direction, req.user.name, String(body).trim(), deliveryStatus]
  );
  if (direction !== 'note') {
    await db.query('UPDATE omni_conversations SET last_message = $1, last_message_at = CURRENT_TIMESTAMP WHERE id = $2', [String(body).trim(), conv.id]);
  }
  res.status(201).json(rows[0]);
});

router.post('/conversations/:id/convert-to-lead', authenticate, async (req, res) => {
  const tenantId = getTenantId(req);
  const convRes = await db.query('SELECT * FROM omni_conversations WHERE id = $1 AND tenant_id = $2', [req.params.id, tenantId]);
  if (!convRes.rows.length) return res.status(404).json({ error: 'Conversation not found' });
  const c = convRes.rows[0];
  if (c.linked_lead_id) return res.json({ alreadyLinked: true, leadId: c.linked_lead_id });

  const seq = await nextSequence('lead');
  const leadCode = `LED-${String(seq).padStart(4, '0')}`;
  const leadIns = await db.query(
    `INSERT INTO crm_leads (tenant_id, lead_code, company_name, contact_person, business_email, business_phone, lead_source, service_requirements, owner_id, owner_name, lead_score, stage, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,65,'NEW',$9) RETURNING *`,
    [tenantId, leadCode, c.customer_company || `${c.customer_name} Inquiry`, c.customer_name, c.customer_email || '', c.customer_phone || '', `Omnichannel (${c.channel_type})`, c.last_message || '', req.user.id, req.user.name]
  );
  await db.query('UPDATE omni_conversations SET linked_lead_id = $1 WHERE id = $2', [leadIns.rows[0].id, c.id]);
  res.status(201).json({ lead: leadIns.rows[0] });
});

router.post('/conversations/:id/ai-suggest', authenticate, async (req, res) => {
  const tenantId = getTenantId(req);
  const convRes = await db.query('SELECT * FROM omni_conversations WHERE id = $1 AND tenant_id = $2', [req.params.id, tenantId]);
  if (!convRes.rows.length) return res.status(404).json({ error: 'Conversation not found' });
  const c = convRes.rows[0];
  const text = String(c.last_message || '').toLowerCase();
  const isSecurity = /firewall|soc|security|network|audit|vpn|cloud/.test(text);
  res.json({
    requiresApproval: true,
    intent: isSecurity ? 'Sales Inquiry — Managed IT / Security' : 'General Inquiry',
    sentiment: 'Positive / Engaged',
    recommendedAction: c.linked_lead_id ? 'Update CRM lead & schedule discovery call' : 'Convert conversation to CRM lead',
    suggestedReply: `Hello ${c.customer_name}, thank you for contacting NetSec Global Security! We would be happy to assist with ${isSecurity ? 'your network & cybersecurity requirements' : 'your inquiry'}. Would you be available for a quick 15-minute consultation today or tomorrow?`,
  });
});

// Templates
router.get('/templates', authenticate, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM omni_templates WHERE tenant_id = $1 ORDER BY id ASC', [getTenantId(req)]);
  res.json(rows);
});
router.post('/templates', authenticate, async (req, res) => {
  const { name, channel_type = 'whatsapp', category = 'Sales', body } = req.body;
  if (!name || !body) return res.status(400).json({ error: 'Name and body are required' });
  const { rows } = await db.query(
    `INSERT INTO omni_templates (tenant_id, name, channel_type, category, body) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [getTenantId(req), name, channel_type, category, body]
  );
  res.status(201).json(rows[0]);
});
router.delete('/templates/:id', authenticate, async (req, res) => {
  await db.query('DELETE FROM omni_templates WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
  res.json({ success: true });
});

// Automations
router.get('/automations', authenticate, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM omni_automation_rules WHERE tenant_id = $1 ORDER BY id ASC', [getTenantId(req)]);
  res.json(rows);
});
router.post('/automations', authenticate, async (req, res) => {
  const { name, trigger_event = 'incoming_message', keyword = '', action_type = 'notify_manager' } = req.body;
  if (!name) return res.status(400).json({ error: 'Rule name is required' });
  const { rows } = await db.query(
    `INSERT INTO omni_automation_rules (tenant_id, name, trigger_event, keyword, action_type) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [getTenantId(req), name, trigger_event, keyword, action_type]
  );
  res.status(201).json(rows[0]);
});
router.patch('/automations/:id', authenticate, async (req, res) => {
  const { rows } = await db.query(
    'UPDATE omni_automation_rules SET is_active = $1 WHERE id = $2 AND tenant_id = $3 RETURNING *',
    [Boolean(req.body.is_active), req.params.id, getTenantId(req)]
  );
  res.json(rows[0] || {});
});
router.delete('/automations/:id', authenticate, async (req, res) => {
  await db.query('DELETE FROM omni_automation_rules WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
  res.json({ success: true });
});

// Analytics
router.get('/analytics', authenticate, async (req, res) => {
  const tenantId = getTenantId(req);
  const [byChannel, byStatus] = await Promise.all([
    db.query('SELECT channel_type AS channel, COUNT(*)::int AS count FROM omni_conversations WHERE tenant_id=$1 GROUP BY channel_type', [tenantId]),
    db.query('SELECT status, COUNT(*)::int AS count FROM omni_conversations WHERE tenant_id=$1 GROUP BY status', [tenantId]),
  ]);
  res.json({ byChannel: byChannel.rows, byStatus: byStatus.rows });
});

// Idempotent webhook receiver
router.post('/webhooks/:channel', async (req, res) => {
  try {
    const channel = req.params.channel;
    const eventId = req.body?.event_id || req.headers['x-webhook-event-id'] || `${channel}-${Date.now()}`;
    const dup = await db.query(
      'INSERT INTO omni_webhook_events (tenant_id, channel_type, external_event_id, payload) VALUES (1, $1, $2, $3::jsonb) ON CONFLICT (external_event_id) DO NOTHING RETURNING id',
      [channel, String(eventId), JSON.stringify(req.body || {})]
    );
    if (dup.rowCount === 0) return res.json({ status: 'duplicate_ignored' });
    res.json({ status: 'accepted', eventId });
  } catch (err) {
    res.status(500).json({ error: 'Webhook processing error' });
  }
});

module.exports = router;
