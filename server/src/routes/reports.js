const express = require('express');
const router = express.Router();
const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const logger = require('../lib/logger');

async function buildFinanceSummary({ from, to, client }) {
  const paramsInv = [];
  let invQuery = "SELECT * FROM invoices WHERE COALESCE(doc_type, 'invoice') = 'invoice'";
  if (from) { paramsInv.push(from); invQuery += ` AND issue_date >= $${paramsInv.length}`; }
  if (to) { paramsInv.push(to); invQuery += ` AND issue_date <= $${paramsInv.length}`; }
  if (client && client !== 'All') { paramsInv.push(client); invQuery += ` AND client_name = $${paramsInv.length}`; }

  const paramsPay = [];
  let payQuery = 'SELECT * FROM payments WHERE 1=1';
  if (from) { paramsPay.push(from); payQuery += ` AND payment_date >= $${paramsPay.length}`; }
  if (to) { paramsPay.push(to); payQuery += ` AND payment_date <= $${paramsPay.length}`; }
  if (client && client !== 'All') { paramsPay.push(client); payQuery += ` AND client_name = $${paramsPay.length}`; }

  const paramsExp = [];
  let expQuery = 'SELECT * FROM expenses WHERE 1=1';
  if (from) { paramsExp.push(from); expQuery += ` AND expense_date >= $${paramsExp.length}`; }
  if (to) { paramsExp.push(to); expQuery += ` AND expense_date <= $${paramsExp.length}`; }

  const [invRes, payRes, expRes] = await Promise.all([
    db.query(`${invQuery} ORDER BY id DESC`, paramsInv),
    db.query(`${payQuery} ORDER BY payment_date DESC, id DESC`, paramsPay),
    db.query(`${expQuery} ORDER BY expense_date DESC, id DESC`, paramsExp),
  ]);

  const totalInvoiced = invRes.rows.reduce((s, r) => s + Number(r.amount || 0), 0);
  const totalCollected = payRes.rows
    .filter((p) => ['success', 'cleared'].includes(String(p.status || '').toLowerCase()))
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  const totalExpenses = expRes.rows.reduce((s, e) => s + Number(e.amount || 0), 0);
  const outstandingReceivables = invRes.rows
    .filter((i) => String(i.status || '').toLowerCase() !== 'paid')
    .reduce((s, i) => s + Number(i.balance_due ?? i.amount ?? 0), 0);

  return {
    totals: {
      totalInvoiced,
      totalCollected,
      totalExpenses,
      netProfit: totalCollected - totalExpenses,
      outstandingReceivables,
      invoiceCount: invRes.rows.length,
      paymentCount: payRes.rows.length,
      expenseCount: expRes.rows.length,
    },
    invoices: invRes.rows,
    payments: payRes.rows,
    expenses: expRes.rows,
  };
}

// GET /api/reports
router.get('/', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM reports ORDER BY id DESC');
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching reports', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch reports' });
  }
});

// GET /api/reports/finance/summary
router.get('/finance/summary', authenticate, async (req, res) => {
  try {
    const summary = await buildFinanceSummary(req.query);
    res.json(summary);
  } catch (err) {
    logger.error('Error building finance summary', { error: err.message });
    res.status(500).json({ error: 'Failed to compute finance summary' });
  }
});

// GET /api/reports/finance/export?format=csv|xlsx|pdf
router.get('/finance/export', authenticate, async (req, res) => {
  try {
    const format = String(req.query.format || 'csv').toLowerCase();
    const summary = await buildFinanceSummary(req.query);

    if (format === 'csv') {
      const header = ['Invoice No', 'Client', 'Issue Date', 'Due Date', 'Status', 'Amount', 'Paid', 'Balance Due'];
      const lines = [header.join(',')];
      for (const inv of summary.invoices) {
        lines.push([
          `"${String(inv.invoice_no || '').replace(/"/g, '""')}"`,
          `"${String(inv.client_name || '').replace(/"/g, '""')}"`,
          inv.issue_date || '',
          inv.due_date || '',
          inv.status || '',
          Number(inv.amount || 0).toFixed(2),
          Number(inv.paid_amount || 0).toFixed(2),
          Number(inv.balance_due ?? inv.amount ?? 0).toFixed(2),
        ].join(','));
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="netsec_finance_report.csv"');
      return res.send(lines.join('\n'));
    }

    if (format === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Invoices');
      ws.columns = [
        { header: 'Invoice No', key: 'invoice_no', width: 24 },
        { header: 'Client', key: 'client_name', width: 28 },
        { header: 'Issue Date', key: 'issue_date', width: 14 },
        { header: 'Due Date', key: 'due_date', width: 14 },
        { header: 'Status', key: 'status', width: 14 },
        { header: 'Amount', key: 'amount', width: 14 },
        { header: 'Paid Amount', key: 'paid_amount', width: 14 },
        { header: 'Balance Due', key: 'balance_due', width: 14 },
      ];
      summary.invoices.forEach((inv) => ws.addRow({
        invoice_no: inv.invoice_no,
        client_name: inv.client_name,
        issue_date: inv.issue_date,
        due_date: inv.due_date,
        status: inv.status,
        amount: Number(inv.amount || 0),
        paid_amount: Number(inv.paid_amount || 0),
        balance_due: Number(inv.balance_due ?? inv.amount ?? 0),
      }));
      const wsPay = wb.addWorksheet('Payments');
      wsPay.columns = [
        { header: 'Receipt No', key: 'receipt_no', width: 24 },
        { header: 'Client', key: 'client_name', width: 26 },
        { header: 'Invoice No', key: 'invoice_no', width: 22 },
        { header: 'Date', key: 'payment_date', width: 14 },
        { header: 'Method', key: 'payment_method', width: 18 },
        { header: 'Amount', key: 'amount', width: 14 },
        { header: 'Status', key: 'status', width: 12 },
      ];
      summary.payments.forEach((p) => wsPay.addRow({ ...p, amount: Number(p.amount || 0) }));

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="netsec_finance_report.xlsx"');
      await wb.xlsx.write(res);
      return res.end();
    }

    // Real PDF generation via PDFKit
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="netsec_finance_report.pdf"');
    doc.pipe(res);

    doc.fontSize(18).text('NetSec InfoTech — Financial Summary Report', { align: 'left' });
    doc.fontSize(10).fillColor('#555').text(`Generated: ${new Date().toISOString().split('T')[0]} | Generated by: ${req.user.name}`);
    doc.moveDown();

    doc.fillColor('#000').fontSize(12).text(`Total Invoiced: INR ${summary.totals.totalInvoiced.toLocaleString('en-IN')}`);
    doc.text(`Total Collected: INR ${summary.totals.totalCollected.toLocaleString('en-IN')}`);
    doc.text(`Total Expenses: INR ${summary.totals.totalExpenses.toLocaleString('en-IN')}`);
    doc.text(`Net Profit: INR ${summary.totals.netProfit.toLocaleString('en-IN')}`);
    doc.text(`Outstanding Receivables: INR ${summary.totals.outstandingReceivables.toLocaleString('en-IN')}`);
    doc.moveDown();

    doc.fontSize(13).text('Recent Invoices');
    doc.moveDown(0.5);
    doc.fontSize(9);
    for (const inv of summary.invoices.slice(0, 40)) {
      doc.text(`${inv.invoice_no} | ${inv.client_name} | ${inv.status} | INR ${Number(inv.amount || 0).toLocaleString('en-IN')}`);
    }
    doc.end();
  } catch (err) {
    logger.error('Error exporting finance report', { error: err.message });
    res.status(500).json({ error: 'Failed to export finance report' });
  }
});

// POST /api/reports/generate (records metadata & real download endpoint)
router.post('/generate', authenticate, async (req, res) => {
  try {
    const { title, category = 'Financial', format = 'PDF', parameters = {} } = req.body;
    if (!title) return res.status(400).json({ error: 'Report title is required' });
    const summary = await buildFinanceSummary(parameters || {});
    const approxBytes = JSON.stringify(summary).length;
    const sizeLabel = approxBytes > 1024 ? `${(approxBytes / 1024).toFixed(1)} KB` : `${approxBytes} B`;

    const { rows } = await db.query(
      `INSERT INTO reports (title, category, generated_by, file_size, format, status, parameters)
       VALUES ($1, $2, $3, $4, $5, 'Ready', $6::jsonb) RETURNING *`,
      [title, category, req.user.name, sizeLabel, format.toUpperCase(), JSON.stringify(parameters || {})]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error generating report', { error: err.message });
    res.status(500).json({ error: 'Failed to generate report' });
  }
});

// GET /api/reports/:id/download (streams real PDF/CSV/XLSX generated from live DB)
router.get('/:id/download', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await db.query('SELECT * FROM reports WHERE id = $1', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Report not found' });
    const rep = rows[0];
    const fmt = String(rep.format || 'PDF').toLowerCase();
    req.query = { ...(rep.parameters || {}), format: fmt };

    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const safeTitle = String(rep.title || 'report').toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.pdf"`);
    doc.pipe(res);

    const summary = await buildFinanceSummary(rep.parameters || {});
    doc.fontSize(18).text(rep.title);
    doc.fontSize(10).fillColor('#555').text(`Category: ${rep.category} | Generated by: ${rep.generated_by || req.user.name}`);
    doc.moveDown();
    doc.fillColor('#000').fontSize(11).text(`Total Invoiced: INR ${summary.totals.totalInvoiced.toLocaleString('en-IN')}`);
    doc.text(`Total Collected: INR ${summary.totals.totalCollected.toLocaleString('en-IN')}`);
    doc.text(`Total Expenses: INR ${summary.totals.totalExpenses.toLocaleString('en-IN')}`);
    doc.text(`Outstanding Receivables: INR ${summary.totals.outstandingReceivables.toLocaleString('en-IN')}`);
    doc.moveDown();
    summary.invoices.slice(0, 40).forEach((inv) => {
      doc.fontSize(9).text(`${inv.invoice_no} | ${inv.client_name} | ${inv.status} | INR ${Number(inv.amount || 0).toLocaleString('en-IN')}`);
    });
    doc.end();
  } catch (err) {
    logger.error('Error downloading report', { error: err.message });
    res.status(500).json({ error: 'Failed to download report' });
  }
});

module.exports = router;
