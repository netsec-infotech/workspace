const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const logger = require('../lib/logger');

// GET /api/notifications
router.get('/', authenticate, async (req, res) => {
  try {
    const [listRes, countRes] = await Promise.all([
      db.query(
        'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50',
        [req.user.id]
      ),
      db.query(
        'SELECT COUNT(*)::int AS unread_count FROM notifications WHERE user_id = $1 AND is_read = FALSE',
        [req.user.id]
      ),
    ]);
    res.json({
      unreadCount: countRes.rows[0].unread_count,
      notifications: listRes.rows,
    });
  } catch (err) {
    logger.error('Error fetching notifications', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

// PATCH /api/notifications/read-all
router.patch('/read-all', authenticate, async (req, res) => {
  try {
    await db.query(
      'UPDATE notifications SET is_read = TRUE, read_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND is_read = FALSE',
      [req.user.id]
    );
    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    logger.error('Error marking notifications read', { error: err.message });
    res.status(500).json({ error: 'Failed to update notifications' });
  }
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query(
      'UPDATE notifications SET is_read = TRUE, read_at = CURRENT_TIMESTAMP WHERE id = $1 AND user_id = $2 RETURNING *',
      [req.params.id, req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Notification not found' });
    res.json(rows[0]);
  } catch (err) {
    logger.error('Error marking notification read', { error: err.message });
    res.status(500).json({ error: 'Failed to update notification' });
  }
});

module.exports = router;
