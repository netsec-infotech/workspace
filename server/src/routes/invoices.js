const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const { generateInvoiceNumber, nextSequence, getIndianFY } = require('../lib/sequences');
const { logAudit } = require('../lib/audit');
const logger = require('../lib/logger');

async function peekNextDocumentNumber(docType) {
  const isQuote = String(docType || '').toLowerCase() === 'quotation';
  const now = new Date();
  const fy = getIndianFY(now);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const seqKey = isQuote ? `quotation_${fy}` : `invoice_${fy}`;
  const { rows } = await db.query('SELECT current_val FROM document_sequences WHERE seq_key = $1', [seqKey]);
  const next = (rows[0] ? Number(rows[0].current_val) : 0) + 1;
  return isQuote
    ? `NETSEC/QT/${fy}/${mm}/${String(next).padStart(3, '0')}`
    : `NETSEC/${fy}/${mm}/${String(next).padStart(3, '0')}`;
}

async function getDefaultBankDetails() {
  try {
    const { rows } = await db.query("SELECT value FROM settings WHERE key = 'bank_accounts' LIMIT 1");
    if (rows.length > 0 && Array.isArray(rows[0].value)) {
      const def = rows[0].value.find((b) => b.isDefault) || rows[0].value[0];
      if (def) {
        return {
          accountName: def.accountHolder || '',
          accountNo: def.accountNumber || '',
          ifsc: def.ifsc || '',
          branch: def.branchName || def.branchAddress || '',
          bankName: def.bankName || '',
        };
      }
    }
  } catch (_) {}
  return null;
}

// GET /api/invoices/next-number?type=invoice|quotation
router.get('/next-number', authenticate, async (req, res) => {
  try {
    const nextNumber = await peekNextDocumentNumber(req.query.type || 'invoice');
    res.json({ nextNumber });
  } catch (err) {
    logger.error('Error calculating next document number', { error: err.message });
    res.status(500).json({ error: 'Failed to generate document number' });
  }
});

// GET /api/invoices
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, type, doc_type } = req.query;
    let query = 'SELECT * FROM invoices WHERE 1=1';
    const params = [];

    const selectedType = type || doc_type;
    if (selectedType && selectedType.toLowerCase() !== 'all') {
      params.push(selectedType.toLowerCase());
      query += ` AND LOWER(COALESCE(doc_type, 'invoice')) = $${params.length}`;
    }
    if (status && status !== 'All') {
      params.push(status);
      query += ` AND status = $${params.length}`;
    }

    query += ' ORDER BY id DESC';
    const { rows } = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching invoices', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
});

// GET /api/invoices/:id (with payment history)
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await db.query('SELECT * FROM invoices WHERE id = $1', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Document not found' });
    const inv = rows[0];
    const payRes = await db.query(
      'SELECT * FROM payments WHERE invoice_id = $1 OR invoice_no = $2 ORDER BY payment_date DESC, id DESC',
      [inv.id, inv.invoice_no]
    );
    res.json({ ...inv, payments: payRes.rows });
  } catch (err) {
    logger.error('Error fetching invoice detail', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch document' });
  }
});

// POST /api/invoices
router.post('/', authenticate, async (req, res) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const {
      client_name,
      amount,
      due_date,
      items_count,
      items,
      bill_to,
      notes,
      terms,
      doc_type = 'invoice',
      status,
      tax_config,
      invoice_no: customNo,
      bank_details,
    } = req.body;

    if (!client_name) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'client_name is required' });
    }

    const isQuotation = String(doc_type).toLowerCase() === 'quotation';
    let invoice_no = customNo;
    if (!invoice_no) {
      invoice_no = await generateInvoiceNumber(doc_type, client);
    } else {
      const existing = await client.query('SELECT id FROM invoices WHERE invoice_no = $1', [invoice_no]);
      if (existing.rows.length > 0) {
        invoice_no = await generateInvoiceNumber(doc_type, client);
      }
    }

    const numericAmount = Number(String(amount || 0).replace(/[^0-9.-]/g, '')) || 0;
    const today = new Date().toISOString().split('T')[0];
    const initialStatus = status || (isQuotation ? 'Sent' : 'Pending');
    const paidAmount = initialStatus === 'Paid' ? numericAmount : 0;
    const balanceDue = Math.max(0, numericAmount - paidAmount);

    const { rows } = await client.query(
      `INSERT INTO invoices (
        invoice_no, client_name, amount, paid_amount, balance_due, status,
        issue_date, due_date, items_count, doc_type, items, bill_to,
        tax_config, notes, terms, bank_details
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
      RETURNING *`,
      [
        invoice_no,
        client_name,
        numericAmount,
        paidAmount,
        balanceDue,
        initialStatus,
        today,
        due_date || today,
        items_count || (items ? items.length : 1),
        String(doc_type).toLowerCase(),
        items ? JSON.stringify(items) : null,
        bill_to ? JSON.stringify(bill_to) : null,
        tax_config ? JSON.stringify(tax_config) : null,
        notes || null,
        terms || null,
        bank_details ? JSON.stringify(bank_details) : null,
      ]
    );

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: isQuotation ? 'QUOTATION_CREATED' : 'INVOICE_CREATED',
      entityType: 'invoice',
      entityId: rows[0].id,
      metadata: { invoice_no, client_name, amount: numericAmount },
      ipAddress: req.ip,
      client,
    });

    await client.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error('Error creating invoice/quotation', { error: err.message });
    res.status(500).json({ error: 'Failed to create document' });
  } finally {
    client.release();
  }
});

// PUT /api/invoices/:id (edit invoice/quotation)
router.put('/:id', authenticate, async (req, res) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const { id } = req.params;
    const existingRes = await client.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [id]);
    if (existingRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Document not found' });
    }
    const existing = existingRes.rows[0];
    const {
      client_name, amount, due_date, items_count, items, bill_to,
      notes, terms, status, tax_config, bank_details,
    } = req.body;

    const newAmount = amount !== undefined ? (Number(String(amount).replace(/[^0-9.-]/g, '')) || 0) : Number(existing.amount || 0);
    const paidAmount = Number(existing.paid_amount || 0);
    const newBalance = Math.max(0, newAmount - paidAmount);

    const { rows } = await client.query(
      `UPDATE invoices
       SET client_name = COALESCE($1, client_name),
           amount = $2,
           balance_due = $3,
           due_date = COALESCE($4, due_date),
           items_count = COALESCE($5, items_count),
           items = CASE WHEN $6::jsonb IS NOT NULL THEN $6::jsonb ELSE items END,
           bill_to = CASE WHEN $7::jsonb IS NOT NULL THEN $7::jsonb ELSE bill_to END,
           notes = COALESCE($8, notes),
           terms = COALESCE($9, terms),
           status = COALESCE($10, status),
           tax_config = CASE WHEN $11::jsonb IS NOT NULL THEN $11::jsonb ELSE tax_config END,
           bank_details = CASE WHEN $12::jsonb IS NOT NULL THEN $12::jsonb ELSE bank_details END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $13
       RETURNING *`,
      [
        client_name ?? null,
        newAmount,
        newBalance,
        due_date ?? null,
        items_count ?? null,
        items !== undefined ? JSON.stringify(items) : null,
        bill_to !== undefined ? JSON.stringify(bill_to) : null,
        notes ?? null,
        terms ?? null,
        status ?? null,
        tax_config !== undefined ? JSON.stringify(tax_config) : null,
        bank_details !== undefined ? JSON.stringify(bank_details) : null,
        id,
      ]
    );

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'INVOICE_UPDATED',
      entityType: 'invoice',
      entityId: id,
      metadata: { invoice_no: existing.invoice_no, newAmount },
      ipAddress: req.ip,
      client,
    });

    await client.query('COMMIT');
    res.json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error('Error updating document', { error: err.message });
    res.status(500).json({ error: 'Failed to update document' });
  } finally {
    client.release();
  }
});

// POST /api/invoices/convert-from-quotation/:id
router.post('/convert-from-quotation/:id', authenticate, async (req, res) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const { id } = req.params;
    const { rows: quoteRows } = await client.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [id]);
    if (quoteRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Quotation not found' });
    }
    const quotation = quoteRows[0];
    const invoice_no = await generateInvoiceNumber('invoice', client);
    const today = new Date().toISOString().split('T')[0];

    let bankDetails = quotation.bank_details;
    if (typeof bankDetails === 'string') {
      try { bankDetails = JSON.parse(bankDetails); } catch (_) { bankDetails = null; }
    }
    if (!bankDetails) {
      bankDetails = await getDefaultBankDetails();
    }

    const numericAmount = Number(quotation.amount || 0);
    const refNotes = `Reference Quotation: ${quotation.invoice_no}. ${quotation.notes || ''}`.trim();

    const { rows: newInvRows } = await client.query(
      `INSERT INTO invoices (
        invoice_no, client_name, amount, paid_amount, balance_due, status,
        issue_date, due_date, items_count, doc_type, items, bill_to,
        tax_config, notes, terms, bank_details
      ) VALUES ($1,$2,$3,0,$3,'Pending',$4,$4,$5,'invoice',$6,$7,$8,$9,$10,$11)
      RETURNING *`,
      [
        invoice_no,
        quotation.client_name,
        numericAmount,
        today,
        quotation.items_count || 1,
        typeof quotation.items === 'string' ? quotation.items : JSON.stringify(quotation.items || []),
        typeof quotation.bill_to === 'string' ? quotation.bill_to : JSON.stringify(quotation.bill_to || null),
        typeof quotation.tax_config === 'string' ? quotation.tax_config : JSON.stringify(quotation.tax_config || null),
        refNotes,
        quotation.terms && quotation.terms !== 'Valid for 30 Days' ? quotation.terms : 'Due on Receipt',
        bankDetails ? JSON.stringify(bankDetails) : null,
      ]
    );

    await client.query("UPDATE invoices SET status = 'Accepted', updated_at = CURRENT_TIMESTAMP WHERE id = $1", [id]);

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'QUOTATION_CONVERTED',
      entityType: 'invoice',
      entityId: newInvRows[0].id,
      metadata: { quotationNo: quotation.invoice_no, invoiceNo: invoice_no },
      ipAddress: req.ip,
      client,
    });

    await client.query('COMMIT');
    res.status(201).json({
      message: 'Tax Invoice successfully created from quotation',
      invoice: newInvRows[0],
      quotationNo: quotation.invoice_no,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error('Error converting quotation to invoice', { error: err.message });
    res.status(500).json({ error: 'Failed to convert quotation to invoice' });
  } finally {
    client.release();
  }
});

// PATCH /api/invoices/:id/status
router.patch('/:id/status', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const { rows } = await db.query(
      `UPDATE invoices
       SET status = $1,
           paid_amount = CASE WHEN $1 = 'Paid' THEN amount ELSE paid_amount END,
           balance_due = CASE WHEN $1 = 'Paid' THEN 0 ELSE balance_due END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2 RETURNING *`,
      [status, id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Document not found' });

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'INVOICE_STATUS_CHANGED',
      entityType: 'invoice',
      entityId: id,
      metadata: { status },
      ipAddress: req.ip,
    });

    res.json(rows[0]);
  } catch (err) {
    logger.error('Error updating status', { error: err.message });
    res.status(500).json({ error: 'Failed to update status' });
  }
});

// DELETE /api/invoices/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await db.query('DELETE FROM invoices WHERE id = $1 RETURNING invoice_no', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Document not found' });

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'INVOICE_DELETED',
      entityType: 'invoice',
      entityId: id,
      metadata: { invoice_no: rows[0].invoice_no },
      ipAddress: req.ip,
    });

    res.json({ message: 'Document deleted successfully' });
  } catch (err) {
    logger.error('Error deleting document', { error: err.message });
    res.status(500).json({ error: 'Failed to delete document' });
  }
});

module.exports = router;
