const db = require('../db');
const logger = require('./logger');

async function logAudit({
  userId = null,
  actorName = 'System',
  actorEmail = null,
  action,
  entityType,
  entityId = null,
  metadata = {},
  ipAddress = null,
  client = null,
}) {
  try {
    const executor = client || db;
    await executor.query(
      `INSERT INTO audit_logs (user_id, actor_name, actor_email, action, entity_type, entity_id, metadata, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
      [
        userId,
        actorName,
        actorEmail,
        action,
        entityType,
        entityId !== null && entityId !== undefined ? String(entityId) : null,
        JSON.stringify(metadata || {}),
        ipAddress,
      ]
    );
  } catch (err) {
    logger.warn('Failed to write audit log', { action, entityType, error: err.message });
  }
}

module.exports = { logAudit };
