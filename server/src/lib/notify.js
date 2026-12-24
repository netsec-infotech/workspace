const db = require('../db');
const logger = require('./logger');

async function createNotification({
  userId = null,
  roleTarget = null,
  category = 'system',
  title,
  message = '',
  link = null,
}) {
  try {
    if (userId) {
      await db.query(
        `INSERT INTO notifications (user_id, category, title, message, link)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, category, title, message, link]
      );
    } else if (roleTarget) {
      const users = await db.query(
        `SELECT id FROM users WHERE LOWER(role) = LOWER($1) AND LOWER(COALESCE(status, 'Active')) != 'inactive'`,
        [roleTarget]
      );
      for (const u of users.rows) {
        await db.query(
          `INSERT INTO notifications (user_id, category, title, message, link)
           VALUES ($1, $2, $3, $4, $5)`,
          [u.id, category, title, message, link]
        );
      }
    } else {
      const admins = await db.query(
        `SELECT id FROM users WHERE LOWER(role) IN ('super admin', 'admin', 'super administrator')`
      );
      for (const u of admins.rows) {
        await db.query(
          `INSERT INTO notifications (user_id, category, title, message, link)
           VALUES ($1, $2, $3, $4, $5)`,
          [u.id, category, title, message, link]
        );
      }
    }
  } catch (err) {
    logger.warn('Failed to create notification', { title, error: err.message });
  }
}

module.exports = { createNotification };
