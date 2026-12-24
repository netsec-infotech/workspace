const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate, isAdmin } = require('../middleware/auth');
const logger = require('../lib/logger');

// GET /api/search?q=<term>
router.get('/', authenticate, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json({ results: [] });
    const like = `%${q}%`;

    const queries = [
      db.query(
        `SELECT id, title, client_name, 'project' AS type, CONCAT('/projects/', id) AS href
         FROM projects WHERE title ILIKE $1 OR client_name ILIKE $1 OR COALESCE(project_code, '') ILIKE $1 LIMIT 5`,
        [like]
      ),
      db.query(
        `SELECT id, company AS title, name AS subtitle, 'client' AS type, '/clients' AS href
         FROM clients WHERE company ILIKE $1 OR name ILIKE $1 OR email ILIKE $1 LIMIT 5`,
        [like]
      ),
      db.query(
        `SELECT id, title, project_name AS subtitle, 'task' AS type, '/team/my-tasks' AS href
         FROM tasks WHERE title ILIKE $1 OR COALESCE(project_name, '') ILIKE $1 LIMIT 5`,
        [like]
      ),
      db.query(
        `SELECT id, title, ticket_no AS subtitle, 'ticket' AS type, CONCAT('/tickets/', id) AS href
         FROM tickets WHERE title ILIKE $1 OR ticket_no ILIKE $1 OR COALESCE(client_name, '') ILIKE $1 LIMIT 5`,
        [like]
      ),
    ];

    if (isAdmin(req.user)) {
      queries.push(
        db.query(
          `SELECT id, invoice_no AS title, client_name AS subtitle, COALESCE(doc_type, 'invoice') AS type, '/invoices' AS href
           FROM invoices WHERE invoice_no ILIKE $1 OR client_name ILIKE $1 LIMIT 5`,
          [like]
        ),
        db.query(
          `SELECT id, name AS title, designation AS subtitle, 'employee' AS type, CONCAT('/hrms/employees/', id) AS href
           FROM employees WHERE name ILIKE $1 OR email ILIKE $1 OR employee_id ILIKE $1 LIMIT 5`,
          [like]
        )
      );
    }

    const results = await Promise.all(queries);
    const flat = results.flatMap((r) => r.rows);
    res.json({ query: q, count: flat.length, results: flat });
  } catch (err) {
    logger.error('Global search error', { error: err.message });
    res.status(500).json({ error: 'Search failed' });
  }
});

module.exports = router;
