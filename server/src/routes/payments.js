const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const { generateReceiptNumber } = require('../lib/sequences');
const { logAudit } = require('../lib/audit');
const logger = require('../lib/logger');

async function reconcileInvoice(client, invoiceNoOrId) {
  if (!invoiceNoOrId) return null;
  const isId = typeof invoiceNoOrId === 'number' || /^\d+$/.test(String(invoiceNoOrId));
  const invRes = isId
    ? await client.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [Number(invoiceNoOrId)])
    : await client.query('SELECT * FROM invoices WHERE invoice_no = $1 FOR UPDATE', [String(invoiceNoOrId)]);

  if (invRes.rows.length === 0) return null;
  const inv = invRes.rows[0];

  const sumRes = await client.query(
    `SELECT COALESCE(SUM(amount), 0)::numeric AS total_paid
     FROM payments
     WHERE (invoice_id = $1 OR invoice_no = $2)
       AND LOWER(status) IN ('success', 'cleared')`,
    [inv.id, inv.invoice_no]
  );

  const paidAmount = Number(sumRes.rows[0].total_paid || 0);
  const invAmount = Number(inv.amount || 0);
  const balanceDue = Math.max(0, Number((invAmount - paidAmount).toFixed(2)));
  const newStatus = balanceDue <= 0 && invAmount > 0
    ? 'Paid'
    : paidAmount > 0
      ? 'Partially Paid'
      : 'Pending';

  const updated = await client.query(
    `UPDATE invoices
     SET paid_amount = $1, balance_due = $2, status = $3, updated_at = CURRENT_TIMESTAMP
     WHERE id = $4 RETURNING *`,
    [paidAmount, balanceDue, newStatus, inv.id]
  );
  return updated.rows[0];
}

// GET /api/payments/stats
router.get('/stats', authenticate, async (req, res) => {
  try {
    const { rows: allPayments } = await db.query('SELECT * FROM payments');

    const totalCollected = allPayments
      .filter((p) => ['success', 'cleared'].includes(String(p.status || '').toLowerCase()))
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const pendingClearance = allPayments
      .filter((p) => String(p.status || '').toLowerCase() === 'processing')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const failedAmount = allPayments
      .filter((p) => String(p.status || '').toLowerCase() === 'failed')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const methodCounts = {};
    allPayments.forEach((p) => {
      const m = p.payment_method || 'Other';
      methodCounts[m] = (methodCounts[m] || 0) + Number(p.amount || 0);
    });

    res.json({
      total_collected: totalCollected,
      pending_clearance: pendingClearance,
      failed_amount: failedAmount,
      total_transactions: allPayments.length,
      successful_count: allPayments.filter((p) => ['success', 'cleared'].includes(String(p.status || '').toLowerCase())).length,
      processing_count: allPayments.filter((p) => String(p.status || '').toLowerCase() === 'processing').length,
      failed_count: allPayments.filter((p) => String(p.status || '').toLowerCase() === 'failed').length,
      unique_clients: new Set(allPayments.map((p) => p.client_name)).size,
      method_breakdown: methodCounts,
    });
  } catch (err) {
    logger.error('Error fetching payment stats', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch payment stats' });
  }
});

// GET /api/payments
router.get('/', authenticate, async (req, res) => {
  try {
    const { client, status, method, search } = req.query;
    let query = 'SELECT * FROM payments WHERE 1=1';
    const params = [];

    if (client && client !== 'All') { params.push(client); query += ` AND client_name = $${params.length}`; }
    if (status && status !== 'All') { params.push(status); query += ` AND status = $${params.length}`; }
    if (method && method !== 'All') { params.push(method); query += ` AND payment_method = $${params.length}`; }
    if (search) {
      params.push(`%${search}%`);
      query += ` AND (client_name ILIKE $${params.length} OR receipt_no ILIKE $${params.length} OR transaction_ref ILIKE $${params.length} OR invoice_no ILIKE $${params.length})`;
    }

    query += ' ORDER BY payment_date DESC, id DESC';
    const { rows } = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching payments', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch payments' });
  }
});

// POST /api/payments (transactional reconciliation)
router.post('/', authenticate, async (req, res) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const {
      client_name,
      client_gstin = null,
      invoice_no = null,
      invoice_id = null,
      amount,
      payment_date,
      payment_method = 'NEFT / RTGS',
      transaction_ref,
      status = 'Success',
      notes = '',
      receipt_no: customReceipt,
    } = req.body;

    const numericAmount = Number(amount);
    if (!client_name || !numericAmount || numericAmount <= 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'client_name and positive amount are required' });
    }

    // Prevent duplicate transaction_ref
    if (transaction_ref && String(transaction_ref).trim()) {
      const dup = await client.query('SELECT id FROM payments WHERE transaction_ref = $1', [String(transaction_ref).trim()]);
      if (dup.rows.length > 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: `Duplicate transaction reference "${transaction_ref}"` });
      }
    }

    let resolvedInvoiceId = invoice_id ? Number(invoice_id) : null;
    let resolvedInvoiceNo = invoice_no || null;
    if (resolvedInvoiceId || resolvedInvoiceNo) {
      const invLookup = resolvedInvoiceId
        ? await client.query('SELECT id, invoice_no FROM invoices WHERE id = $1 FOR UPDATE', [resolvedInvoiceId])
        : await client.query('SELECT id, invoice_no FROM invoices WHERE invoice_no = $1 FOR UPDATE', [resolvedInvoiceNo]);
      if (invLookup.rows.length > 0) {
        resolvedInvoiceId = invLookup.rows[0].id;
        resolvedInvoiceNo = invLookup.rows[0].invoice_no;
      }
    }

    const receipt_no = customReceipt || await generateReceiptNumber(client);
    const today = payment_date || new Date().toISOString().split('T')[0];

    const { rows } = await client.query(
      `INSERT INTO payments (
        receipt_no, client_name, client_gstin, invoice_no, invoice_id,
        amount, payment_date, payment_method, transaction_ref, status, notes, recorded_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      RETURNING *`,
      [
        receipt_no,
        client_name,
        client_gstin,
        resolvedInvoiceNo,
        resolvedInvoiceId,
        numericAmount,
        today,
        payment_method,
        transaction_ref || `REF-${Date.now()}`,
        status,
        notes || 'Payment recorded via ERP',
        req.user.name,
      ]
    );

    const payment = rows[0];
    let updatedInvoice = null;
    if (resolvedInvoiceId) {
      if (['success', 'cleared'].includes(String(status).toLowerCase())) {
        await client.query(
          `INSERT INTO payment_allocations (payment_id, invoice_id, amount_applied) VALUES ($1, $2, $3)`,
          [payment.id, resolvedInvoiceId, numericAmount]
        );
      }
      updatedInvoice = await reconcileInvoice(client, resolvedInvoiceId);
    }

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'PAYMENT_RECORDED',
      entityType: 'payment',
      entityId: payment.id,
      metadata: { receipt_no, amount: numericAmount, invoice_no: resolvedInvoiceNo, invoiceStatus: updatedInvoice?.status },
      ipAddress: req.ip,
      client,
    });

    await client.query('COMMIT');
    res.status(201).json({ ...payment, reconciled_invoice: updatedInvoice });
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error('Error recording payment', { error: err.message });
    res.status(500).json({ error: 'Failed to record payment' });
  } finally {
    client.release();
  }
});

// DELETE /api/payments/:id (reconciles linked invoice inside transaction)
router.delete('/:id', authenticate, async (req, res) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const { id } = req.params;
    const delRes = await client.query('DELETE FROM payments WHERE id = $1 RETURNING *', [id]);
    if (delRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Payment record not found' });
    }
    const deleted = delRes.rows[0];
    if (deleted.invoice_id || deleted.invoice_no) {
      await reconcileInvoice(client, deleted.invoice_id || deleted.invoice_no);
    }

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'PAYMENT_DELETED',
      entityType: 'payment',
      entityId: id,
      metadata: { receipt_no: deleted.receipt_no, amount: deleted.amount },
      ipAddress: req.ip,
      client,
    });

    await client.query('COMMIT');
    res.json({ message: 'Payment record deleted and invoice reconciled' });
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error('Error deleting payment', { error: err.message });
    res.status(500).json({ error: 'Failed to delete payment' });
  } finally {
    client.release();
  }
});

module.exports = router;
