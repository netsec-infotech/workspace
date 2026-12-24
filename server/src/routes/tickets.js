const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const { generateTicketNumber } = require('../lib/sequences');
const { logAudit } = require('../lib/audit');
const logger = require('../lib/logger');

// GET /api/tickets
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, priority, client_name, project, search } = req.query;
    let query = 'SELECT * FROM tickets WHERE 1=1';
    const params = [];

    if (status && status !== 'All') { params.push(status); query += ` AND status = $${params.length}`; }
    if (priority && priority !== 'All') { params.push(priority); query += ` AND priority = $${params.length}`; }
    if (client_name && client_name !== 'All' && client_name !== 'All Clients') {
      params.push(client_name); query += ` AND client_name = $${params.length}`;
    }
    if (project && project !== 'All' && project !== 'All Projects') {
      params.push(project); query += ` AND project = $${params.length}`;
    }
    if (search) {
      params.push(`%${search}%`);
      query += ` AND (title ILIKE $${params.length} OR ticket_no ILIKE $${params.length} OR client_name ILIKE $${params.length} OR COALESCE(subtitle, '') ILIKE $${params.length} OR COALESCE(project, '') ILIKE $${params.length})`;
    }

    query += ' ORDER BY id DESC';
    const { rows } = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching tickets', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch tickets' });
  }
});

// POST /api/tickets
router.post('/', authenticate, async (req, res) => {
  try {
    const {
      title, subtitle = '', description = '', client_name, project = 'General',
      priority = 'Medium', category = 'Support', assigned_to = null, sla_due_at = null,
    } = req.body;
    if (!title) return res.status(400).json({ error: 'Ticket title is required' });

    const ticket_no = await generateTicketNumber();
    const created_date = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

    const { rows } = await db.query(
      `INSERT INTO tickets (
        ticket_no, title, subtitle, description, client_name, project,
        priority, status, category, assigned_to, created_date, sla_due_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,'Open',$8,$9,$10,$11)
      RETURNING *`,
      [ticket_no, title, subtitle, description, client_name || null, project, priority, category, assigned_to || req.user.name, created_date, sla_due_at]
    );

    await db.query(
      `INSERT INTO ticket_history (ticket_id, actor_name, action, details) VALUES ($1,$2,'Created',$3)`,
      [rows[0].id, req.user.name, `Ticket ${ticket_no} opened`]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating ticket', { error: err.message });
    res.status(500).json({ error: 'Failed to create ticket' });
  }
});

// GET /api/tickets/:id (with comments & history)
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await db.query('SELECT * FROM tickets WHERE id = $1', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Ticket not found' });
    const [commentsRes, historyRes] = await Promise.all([
      db.query('SELECT * FROM ticket_comments WHERE ticket_id = $1 ORDER BY created_at ASC', [id]),
      db.query('SELECT * FROM ticket_history WHERE ticket_id = $1 ORDER BY created_at DESC', [id]),
    ]);
    res.json({ ...rows[0], comments: commentsRes.rows, history: historyRes.rows });
  } catch (err) {
    logger.error('Error fetching ticket', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch ticket' });
  }
});

// PUT /api/tickets/:id (saves all permitted fields)
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      title, subtitle, description, client_name, project, priority,
      category, assigned_to, status, resolution_notes, escalated, sla_due_at,
    } = req.body;

    const { rows } = await db.query(
      `UPDATE tickets
       SET title = COALESCE($1, title),
           subtitle = COALESCE($2, subtitle),
           description = COALESCE($3, description),
           client_name = COALESCE($4, client_name),
           project = COALESCE($5, project),
           priority = COALESCE($6, priority),
           category = COALESCE($7, category),
           assigned_to = COALESCE($8, assigned_to),
           status = COALESCE($9, status),
           resolution_notes = COALESCE($10, resolution_notes),
           escalated = COALESCE($11, escalated),
           sla_due_at = COALESCE($12, sla_due_at),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $13 RETURNING *`,
      [
        title ?? null, subtitle ?? null, description ?? null, client_name ?? null,
        project ?? null, priority ?? null, category ?? null, assigned_to ?? null,
        status ?? null, resolution_notes ?? null, escalated !== undefined ? Boolean(escalated) : null,
        sla_due_at ?? null, id,
      ]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Ticket not found' });

    await db.query(
      `INSERT INTO ticket_history (ticket_id, actor_name, action, details) VALUES ($1,$2,'Updated',$3)`,
      [id, req.user.name, `Status: ${rows[0].status}, Priority: ${rows[0].priority}`]
    );

    res.json(rows[0]);
  } catch (err) {
    logger.error('Error updating ticket', { error: err.message });
    res.status(500).json({ error: 'Failed to update ticket' });
  }
});

// POST /api/tickets/:id/comments
router.post('/:id/comments', authenticate, async (req, res) => {
  try {
    const { comment, is_internal = false } = req.body;
    if (!comment || !String(comment).trim()) {
      return res.status(400).json({ error: 'Comment text is required' });
    }
    const { rows } = await db.query(
      `INSERT INTO ticket_comments (ticket_id, user_id, author_name, comment, is_internal)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [req.params.id, req.user.id, req.user.name, String(comment).trim(), Boolean(is_internal)]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error adding ticket comment', { error: err.message });
    res.status(500).json({ error: 'Failed to add comment' });
  }
});

// DELETE /api/tickets/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { rowCount } = await db.query('DELETE FROM tickets WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Ticket not found' });
    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'TICKET_DELETED',
      entityType: 'ticket',
      entityId: req.params.id,
      ipAddress: req.ip,
    });
    res.json({ message: 'Ticket deleted successfully' });
  } catch (err) {
    logger.error('Error deleting ticket', { error: err.message });
    res.status(500).json({ error: 'Failed to delete ticket' });
  }
});

module.exports = router;
