const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/clients
router.get('/', async (req, res) => {
  try {
    const { search, status } = req.query;
    let query = 'SELECT * FROM clients WHERE 1=1';
    const params = [];

    if (status && status !== 'All') {
      params.push(status);
      query += ` AND status = $${params.length}`;
    }
    if (search) {
      params.push(`%${search}%`);
      query += ` AND (name ILIKE $${params.length} OR company ILIKE $${params.length} OR email ILIKE $${params.length})`;
    }

    query += ' ORDER BY id ASC';
    const { rows } = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error('Error fetching clients:', err);
    res.status(500).json({ error: 'Failed to fetch clients' });
  }
});

// POST /api/clients
router.post('/', async (req, res) => {
  try {
    const { name, company, email, phone, status, address, projects_count, gstin, pan } = req.body;
    const { rows } = await db.query(
      `INSERT INTO clients (name, company, email, phone, status, address, projects_count, gstin, pan)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [name, company, email, phone, status || 'Active', address, projects_count || 1, gstin || null, pan || null]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error('Error creating client:', err);
    res.status(500).json({ error: 'Failed to create client' });
  }
});

// PUT /api/clients/:id
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, company, email, phone, status, address, projects_count, gstin, pan } = req.body;
    const { rows } = await db.query(
      `UPDATE clients
       SET name = COALESCE($1, name),
           company = COALESCE($2, company),
           email = COALESCE($3, email),
           phone = COALESCE($4, phone),
           status = COALESCE($5, status),
           address = COALESCE($6, address),
           projects_count = COALESCE($7, projects_count),
           gstin = COALESCE($8, gstin),
           pan = COALESCE($9, pan)
       WHERE id = $10
       RETURNING *`,
      [name, company, email, phone, status, address, projects_count, gstin, pan, id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Client not found' });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error('Error updating client:', err);
    res.status(500).json({ error: 'Failed to update client' });
  }
});

// DELETE /api/clients/:id
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await db.query('DELETE FROM clients WHERE id = $1 RETURNING id', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Client not found' });
    }
    res.json({ message: 'Client deleted successfully', id: rows[0].id });
  } catch (err) {
    console.error('Error deleting client:', err);
    res.status(500).json({ error: 'Failed to delete client' });
  }
});

module.exports = router;
