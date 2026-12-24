const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate, isAdmin } = require('../middleware/auth');
const logger = require('../lib/logger');

// GET /api/calendar
router.get('/', authenticate, async (req, res) => {
  try {
    const { from, to, type } = req.query;
    let query = 'SELECT * FROM calendar_events WHERE 1=1';
    const params = [];

    if (!isAdmin(req.user)) {
      params.push(req.user.id);
      query += ` AND (visibility = 'organization' OR created_by = $${params.length})`;
    }
    if (from) {
      params.push(from);
      query += ` AND start_at >= $${params.length}`;
    }
    if (to) {
      params.push(to);
      query += ` AND start_at <= $${params.length}`;
    }
    if (type && type !== 'All') {
      params.push(type);
      query += ` AND event_type = $${params.length}`;
    }

    query += ' ORDER BY start_at ASC';
    const { rows } = await db.query(query, params);
    res.json(rows.map((r) => ({
      ...r,
      type: r.event_type,
      date: r.start_at ? new Date(r.start_at).toISOString().split('T')[0] : null,
      client: r.client_name,
    })));
  } catch (err) {
    logger.error('Error fetching calendar events', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch calendar events' });
  }
});

// POST /api/calendar
router.post('/', authenticate, async (req, res) => {
  try {
    const {
      title,
      description = '',
      event_type,
      type,
      start_at,
      date,
      end_at = null,
      all_day = false,
      timezone = 'Asia/Kolkata',
      location = null,
      client_name,
      client,
      project_id = null,
      color = '#2563eb',
      participants = [],
      reminder_minutes = 30,
      visibility = 'organization',
    } = req.body;

    if (!title) return res.status(400).json({ error: 'Event title is required' });
    const startVal = start_at || (date ? `${date}T09:00:00Z` : null);
    if (!startVal) return res.status(400).json({ error: 'start_at or date is required' });

    const { rows } = await db.query(
      `INSERT INTO calendar_events (
        title, description, event_type, start_at, end_at, all_day, timezone,
        location, client_name, project_id, color, participants, reminder_minutes,
        visibility, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15)
      RETURNING *`,
      [
        title,
        description,
        event_type || type || 'Meeting',
        startVal,
        end_at,
        Boolean(all_day),
        timezone,
        location,
        client_name || client || null,
        project_id,
        color,
        JSON.stringify(Array.isArray(participants) ? participants : []),
        reminder_minutes,
        visibility === 'private' ? 'private' : 'organization',
        req.user.id,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating calendar event', { error: err.message });
    res.status(500).json({ error: 'Failed to create calendar event' });
  }
});

// PUT /api/calendar/:id
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      title, description, event_type, type, start_at, end_at, all_day,
      timezone, location, client_name, color, participants, reminder_minutes, visibility,
    } = req.body;

    const { rows } = await db.query(
      `UPDATE calendar_events
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           event_type = COALESCE($3, event_type),
           start_at = COALESCE($4, start_at),
           end_at = COALESCE($5, end_at),
           all_day = COALESCE($6, all_day),
           timezone = COALESCE($7, timezone),
           location = COALESCE($8, location),
           client_name = COALESCE($9, client_name),
           color = COALESCE($10, color),
           participants = CASE WHEN $11::jsonb IS NOT NULL THEN $11::jsonb ELSE participants END,
           reminder_minutes = COALESCE($12, reminder_minutes),
           visibility = COALESCE($13, visibility),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $14
       RETURNING *`,
      [
        title ?? null,
        description ?? null,
        (event_type || type) ?? null,
        start_at ?? null,
        end_at ?? null,
        all_day !== undefined ? Boolean(all_day) : null,
        timezone ?? null,
        location ?? null,
        client_name ?? null,
        color ?? null,
        participants !== undefined ? JSON.stringify(participants) : null,
        reminder_minutes ?? null,
        visibility ?? null,
        id,
      ]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Event not found' });
    res.json(rows[0]);
  } catch (err) {
    logger.error('Error updating calendar event', { error: err.message });
    res.status(500).json({ error: 'Failed to update calendar event' });
  }
});

// DELETE /api/calendar/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { rowCount } = await db.query('DELETE FROM calendar_events WHERE id = $1', [id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Event not found' });
    res.json({ message: 'Event deleted successfully' });
  } catch (err) {
    logger.error('Error deleting calendar event', { error: err.message });
    res.status(500).json({ error: 'Failed to delete calendar event' });
  }
});

module.exports = router;
