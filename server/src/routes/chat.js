const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const logger = require('../lib/logger');

// GET /api/chat/channels
router.get('/channels', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT c.*,
              (SELECT body FROM chat_messages m WHERE m.channel_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
              (SELECT sender_name FROM chat_messages m WHERE m.channel_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_sender,
              (SELECT created_at FROM chat_messages m WHERE m.channel_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_at,
              (SELECT COUNT(*)::int FROM chat_messages m WHERE m.channel_id = c.id) AS message_count
       FROM chat_channels c
       ORDER BY COALESCE((SELECT MAX(created_at) FROM chat_messages m WHERE m.channel_id = c.id), c.created_at) DESC, c.id ASC`
    );
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching chat channels', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch channels' });
  }
});

// POST /api/chat/channels
router.post('/channels', authenticate, async (req, res) => {
  try {
    const {
      name,
      channel_type = 'group',
      member_ids = [],
      department = 'General',
      description = '',
      code = '',
      tags = [],
      icon_color = '#2563EB',
    } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Channel name is required' });
    const finalCode = (code || String(name).trim().slice(0, 3)).toUpperCase();
    const members = Array.isArray(member_ids) ? [...new Set([...member_ids.map(Number).filter(Boolean), req.user.id])] : [req.user.id];

    const { rows } = await db.query(
      `INSERT INTO chat_channels (name, channel_type, code, department, description, tags, icon_color, member_ids, created_by, created_by_name)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8::jsonb,$9,$10) RETURNING *`,
      [
        String(name).trim(),
        channel_type,
        finalCode,
        department,
        description,
        JSON.stringify(Array.isArray(tags) ? tags : []),
        icon_color,
        JSON.stringify(members),
        req.user.id,
        req.user.name,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating channel', { error: err.message });
    res.status(500).json({ error: 'Failed to create channel' });
  }
});

// PATCH /api/chat/channels/:id
router.patch('/channels/:id', authenticate, async (req, res) => {
  try {
    const { name, description, department, tags, member_ids } = req.body;
    const { rows } = await db.query(
      `UPDATE chat_channels
       SET name = COALESCE($1, name),
           description = COALESCE($2, description),
           department = COALESCE($3, department),
           tags = CASE WHEN $4::jsonb IS NOT NULL THEN $4::jsonb ELSE tags END,
           member_ids = CASE WHEN $5::jsonb IS NOT NULL THEN $5::jsonb ELSE member_ids END
       WHERE id = $6 RETURNING *`,
      [
        name ?? null,
        description ?? null,
        department ?? null,
        tags !== undefined ? JSON.stringify(tags) : null,
        member_ids !== undefined ? JSON.stringify(member_ids) : null,
        req.params.id,
      ]
    );
    if (!rows.length) return res.status(404).json({ error: 'Channel not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update channel' });
  }
});

// DELETE /api/chat/channels/:id
router.delete('/channels/:id', authenticate, async (req, res) => {
  try {
    await db.query('DELETE FROM chat_channels WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete channel' });
  }
});

// GET /api/chat/channels/:id/messages
router.get('/channels/:id/messages', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query(
      'SELECT * FROM chat_messages WHERE channel_id = $1 ORDER BY created_at ASC LIMIT 300',
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching messages', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

// GET /api/chat/channels/:id/files
router.get('/channels/:id/files', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT id, file_id, file_name, file_size, file_mime, sender_name, created_at
       FROM chat_messages
       WHERE channel_id = $1 AND file_id IS NOT NULL
       ORDER BY created_at DESC LIMIT 50`,
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch shared files' });
  }
});

// POST /api/chat/channels/:id/messages
router.post('/channels/:id/messages', authenticate, async (req, res) => {
  try {
    const {
      body = '',
      file_id = null,
      file_name = null,
      file_size = null,
      file_mime = null,
      mentions = [],
    } = req.body;
    if (!String(body).trim() && !file_id) {
      return res.status(400).json({ error: 'Message body or file is required' });
    }
    const { rows } = await db.query(
      `INSERT INTO chat_messages (channel_id, sender_id, sender_name, body, file_id, file_name, file_size, file_mime, mentions)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb) RETURNING *`,
      [
        req.params.id,
        req.user.id,
        req.user.name,
        String(body || '').trim(),
        file_id,
        file_name,
        file_size,
        file_mime,
        JSON.stringify(Array.isArray(mentions) ? mentions : []),
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error sending message', { error: err.message });
    res.status(500).json({ error: 'Failed to send message' });
  }
});

module.exports = router;
