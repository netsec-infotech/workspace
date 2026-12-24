const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const { generateInvoiceNumber } = require('../lib/sequences');
const logger = require('../lib/logger');

// Consolidated onto PostgreSQL `invoices` table (doc_type = 'quotation')
// Zero in-memory mock arrays.

// GET /api/quotations
router.get('/', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT id, invoice_no AS quotation_no, client_name, amount, issue_date AS created_at,
              due_date AS valid_until, status, items_count, items, bill_to, tax_config, notes, terms
       FROM invoices
       WHERE LOWER(COALESCE(doc_type, 'invoice')) = 'quotation'
       ORDER BY id DESC`
    );
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching quotations', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch quotations' });
  }
});

// POST /api/quotations
router.post('/', authenticate, async (req, res) => {
  try {
    const { client_name, amount, valid_until, items = [], bill_to = null, notes = null, terms = 'Valid for 30 Days' } = req.body;
    if (!client_name || amount === undefined) {
      return res.status(400).json({ error: 'client_name and amount are required' });
    }
    const invoiceNo = await generateInvoiceNumber('quotation');
    const today = new Date().toISOString().split('T')[0];
    const numericAmount = Number(String(amount).replace(/[^0-9.-]/g, '')) || 0;

    const { rows } = await db.query(
      `INSERT INTO invoices (invoice_no, client_name, amount, paid_amount, balance_due, status, issue_date, due_date, items_count, doc_type, items, bill_to, notes, terms)
       VALUES ($1,$2,$3,0,$3,'Sent',$4,$5,$6,'quotation',$7::jsonb,$8::jsonb,$9,$10)
       RETURNING id, invoice_no AS quotation_no, client_name, amount, issue_date AS created_at, due_date AS valid_until, status`,
      [
        invoiceNo,
        client_name,
        numericAmount,
        today,
        valid_until || today,
        items.length || 1,
        JSON.stringify(items),
        bill_to ? JSON.stringify(bill_to) : null,
        notes,
        terms,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating quotation', { error: err.message });
    res.status(500).json({ error: 'Failed to create quotation' });
  }
});

module.exports = router;
