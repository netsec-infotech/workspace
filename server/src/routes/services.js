const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/services
router.get('/', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM services ORDER BY id ASC');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching services:', err);
    res.status(500).json({ error: 'Failed to fetch services' });
  }
});

// GET /api/services/:id
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await db.query('SELECT * FROM services WHERE id = $1', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Service not found' });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error('Error fetching service:', err);
    res.status(500).json({ error: 'Failed to fetch service' });
  }
});

// POST /api/services
router.post('/', async (req, res) => {
  try {
    const {
      name,
      category,
      description,
      detailed_description,
      features,
      platforms,
      is_featured,
      display_order,
      active_projects,
      color,
      status,
      starting_price,
      tags,
      icon_type,
    } = req.body;

    const formattedTags = Array.isArray(tags) ? JSON.stringify(tags) : (tags || '[]');
    const formattedFeatures = Array.isArray(features) ? JSON.stringify(features) : (features || '[]');
    const formattedPlatforms = Array.isArray(platforms) ? JSON.stringify(platforms) : (platforms || '[]');

    const { rows } = await db.query(
      `INSERT INTO services (
        name, category, description, detailed_description, features, platforms,
        is_featured, display_order, active_projects, color, status, starting_price, tags, icon_type
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING *`,
      [
        name,
        category || 'Cloud Solutions',
        description || '',
        detailed_description || '',
        formattedFeatures,
        formattedPlatforms,
        is_featured || false,
        display_order || 0,
        active_projects || 0,
        color || '#2563eb',
        status || 'Active',
        starting_price || '₹25,000',
        formattedTags,
        icon_type || 'cloud',
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error('Error creating service:', err);
    res.status(500).json({ error: 'Failed to create service' });
  }
});

// PUT /api/services/:id
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      category,
      description,
      detailed_description,
      features,
      platforms,
      is_featured,
      display_order,
      active_projects,
      color,
      status,
      starting_price,
      tags,
      icon_type,
    } = req.body;

    const formattedTags = tags !== undefined ? (Array.isArray(tags) ? JSON.stringify(tags) : tags) : null;
    const formattedFeatures = features !== undefined ? (Array.isArray(features) ? JSON.stringify(features) : features) : null;
    const formattedPlatforms = platforms !== undefined ? (Array.isArray(platforms) ? JSON.stringify(platforms) : platforms) : null;

    const { rows } = await db.query(
      `UPDATE services 
       SET name = COALESCE($1, name),
           category = COALESCE($2, category),
           description = COALESCE($3, description),
           detailed_description = COALESCE($4, detailed_description),
           features = COALESCE($5, features),
           platforms = COALESCE($6, platforms),
           is_featured = COALESCE($7, is_featured),
           display_order = COALESCE($8, display_order),
           active_projects = COALESCE($9, active_projects),
           color = COALESCE($10, color),
           status = COALESCE($11, status),
           starting_price = COALESCE($12, starting_price),
           tags = COALESCE($13, tags),
           icon_type = COALESCE($14, icon_type)
       WHERE id = $15 RETURNING *`,
      [
        name,
        category,
        description,
        detailed_description,
        formattedFeatures,
        formattedPlatforms,
        is_featured,
        display_order,
        active_projects,
        color,
        status,
        starting_price,
        formattedTags,
        icon_type,
        id,
      ]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Service not found' });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error('Error updating service:', err);
    res.status(500).json({ error: 'Failed to update service' });
  }
});

// PATCH /api/services/:id/status
router.patch('/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const { rows } = await db.query(
      'UPDATE services SET status = $1 WHERE id = $2 RETURNING *',
      [status, id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Service not found' });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error('Error updating service status:', err);
    res.status(500).json({ error: 'Failed to update service status' });
  }
});

// DELETE /api/services/:id
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { rowCount } = await db.query('DELETE FROM services WHERE id = $1', [id]);
    if (rowCount === 0) {
      return res.status(404).json({ error: 'Service not found' });
    }
    res.json({ message: 'Service deleted successfully' });
  } catch (err) {
    console.error('Error deleting service:', err);
    res.status(500).json({ error: 'Failed to delete service' });
  }
});

module.exports = router;
