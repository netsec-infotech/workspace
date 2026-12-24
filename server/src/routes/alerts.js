const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate, isAdmin } = require('../middleware/auth');
const { logAudit } = require('../lib/audit');
const logger = require('../lib/logger');

// POST /api/alerts/webhook (authenticated SIEM webhook ingestion)
router.post('/webhook', async (req, res) => {
  const configuredSecret = process.env.SIEM_WEBHOOK_SECRET;
  const providedSecret = req.headers['x-webhook-secret'];
  if (!configuredSecret || providedSecret !== configuredSecret) {
    return res.status(401).json({ error: 'Invalid webhook secret' });
  }
  try {
    const { title, target, severity = 'Medium', source_ip = null, description = '' } = req.body;
    if (!title || !target) {
      return res.status(400).json({ error: 'title and target are required' });
    }
    const { rows } = await db.query(
      `INSERT INTO security_alerts (title, target, severity, source_ip, status, time_ago, description)
       VALUES ($1,$2,$3,$4,'Active','Just now',$5) RETURNING *`,
      [title, target, severity, source_ip, description]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('SIEM webhook error', { error: err.message });
    res.status(500).json({ error: 'Failed to ingest alert' });
  }
});

// GET /api/alerts (with pagination & filtering)
router.get('/', authenticate, async (req, res) => {
  try {
    const { limit, offset = 0, severity, status } = req.query;
    let query = 'SELECT * FROM security_alerts WHERE 1=1';
    const params = [];

    if (severity && severity !== 'All') { params.push(severity); query += ` AND severity = $${params.length}`; }
    if (status && status !== 'All') { params.push(status); query += ` AND status = $${params.length}`; }

    query += ' ORDER BY id DESC';
    if (limit) {
      params.push(parseInt(limit, 10));
      query += ` LIMIT $${params.length}`;
      params.push(parseInt(offset, 10) || 0);
      query += ` OFFSET $${params.length}`;
    }

    const { rows } = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching alerts', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch alerts' });
  }
});

// PATCH /api/alerts/:id/status
router.patch('/:id/status', authenticate, async (req, res) => {
  try {
    const { status } = req.body;
    const { rows } = await db.query(
      'UPDATE security_alerts SET status = $1 WHERE id = $2 RETURNING *',
      [status, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Alert not found' });

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'ALERT_STATUS_UPDATED',
      entityType: 'security_alert',
      entityId: req.params.id,
      metadata: { status },
      ipAddress: req.ip,
    });
    res.json(rows[0]);
  } catch (err) {
    logger.error('Error updating alert', { error: err.message });
    res.status(500).json({ error: 'Failed to update alert' });
  }
});

// POST /api/alerts
router.post('/', authenticate, async (req, res) => {
  try {
    const { title, target, severity = 'Medium', source_ip = null, description = '' } = req.body;
    if (!title || !target) return res.status(400).json({ error: 'title and target are required' });
    const { rows } = await db.query(
      `INSERT INTO security_alerts (title, target, severity, source_ip, status, time_ago, description)
       VALUES ($1,$2,$3,$4,'Active','Just now',$5) RETURNING *`,
      [title, target, severity, source_ip, description]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating alert', { error: err.message });
    res.status(500).json({ error: 'Failed to create alert' });
  }
});

// DELETE /api/alerts/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Administrator access required' });
    const { rowCount } = await db.query('DELETE FROM security_alerts WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Alert not found' });
    res.json({ message: 'Alert deleted' });
  } catch (err) {
    logger.error('Error deleting alert', { error: err.message });
    res.status(500).json({ error: 'Failed to delete alert' });
  }
});

module.exports = router;
