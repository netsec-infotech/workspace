const express = require('express');
const router = express.Router();
const PDFDocument = require('pdfkit');
const db = require('../db');
const { authenticate, isAdmin } = require('../middleware/auth');
const logger = require('../lib/logger');

function currentMonthLabel() {
  return new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function parseCurrency(val) {
  if (typeof val === 'number') return val;
  return Number(String(val || '0').replace(/[^0-9.-]/g, '')) || 0;
}

// GET /api/payroll
router.get('/', authenticate, async (req, res) => {
  try {
    const month = req.query.month || currentMonthLabel();
    const { department, status } = req.query;

    let query = 'SELECT * FROM payroll_records WHERE month = $1';
    const params = [month];

    if (!isAdmin(req.user)) {
      params.push(req.user.employee_id || '');
      query += ` AND employee_id = $${params.length}`;
    } else {
      if (department && department !== 'All Departments') {
        params.push(department); query += ` AND department = $${params.length}`;
      }
      if (status && status !== 'All Status') {
        params.push(status); query += ` AND status = $${params.length}`;
      }
    }
    query += ' ORDER BY id ASC';

    const { rows } = await db.query(query, params);
    const totalPayroll = rows.reduce((s, r) => s + Number(r.net_salary || 0), 0);

    res.json({
      month,
      summary: {
        totalEmployees: rows.length,
        totalPayroll,
        paidCount: rows.filter((r) => r.status === 'Paid').length,
        pendingCount: rows.filter((r) => r.status === 'Pending').length,
        holdCount: rows.filter((r) => r.status === 'Hold').length,
      },
      records: rows.map((r) => ({
        id: r.id,
        empId: r.employee_id,
        name: r.name,
        avatar: r.avatar || null,
        department: r.department,
        basicSalary: Number(r.basic_salary || 0),
        allowances: Number(r.allowances || 0),
        deductions: Number(r.deductions || 0),
        pfDeduction: Number(r.pf_deduction || 0),
        esiDeduction: Number(r.esi_deduction || 0),
        tdsDeduction: Number(r.tds_deduction || 0),
        netSalary: Number(r.net_salary || 0),
        status: r.status,
      })),
    });
  } catch (err) {
    logger.error('Error fetching payroll', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch payroll data' });
  }
});

// PUT /api/payroll/:id/status
router.put('/:id/status', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'HR/Admin access required' });
    const { status } = req.body;
    if (!status) return res.status(400).json({ error: 'Status is required' });

    const { rows } = await db.query(
      `UPDATE payroll_records
       SET status = $1, approved_by = $2, approved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3 RETURNING *`,
      [status, req.user.name, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Payroll record not found' });
    res.json({ success: true, record: rows[0] });
  } catch (err) {
    logger.error('Error updating payroll status', { error: err.message });
    res.status(500).json({ error: 'Failed to update payroll status' });
  }
});

// POST /api/payroll/generate (computed from employees.monthly_salary)
router.post('/generate', authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'HR/Admin access required' });
    const month = req.body?.month || currentMonthLabel();

    const empRes = await db.query(
      `SELECT employee_id, name, department, avatar_img, monthly_salary FROM employees WHERE LOWER(COALESCE(status, 'Active')) != 'inactive'`
    );
    let generated = 0;

    for (const e of empRes.rows) {
      const monthly = parseCurrency(e.monthly_salary);
      if (monthly <= 0) continue; // Do not fabricate flat salaries
      const basic = Math.round(monthly * 0.6);
      const allowances = monthly - basic;
      const pf = Math.round(Math.min(basic, 15000) * 0.12);
      const esi = monthly <= 21000 ? Math.round(monthly * 0.0075) : 0;
      const deductions = pf + esi;
      const net = Math.max(0, basic + allowances - deductions);

      const ins = await db.query(
        `INSERT INTO payroll_records (
          employee_id, name, department, avatar, basic_salary, allowances,
          deductions, pf_deduction, esi_deduction, net_salary, status, month
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Pending',$11)
        ON CONFLICT (employee_id, month) DO NOTHING`,
        [e.employee_id, e.name, e.department || 'General', e.avatar_img || null, basic, allowances, deductions, pf, esi, net, month]
      );
      if (ins.rowCount > 0) generated++;
    }

    res.json({ success: true, message: `Payroll processed for ${month}`, generatedCount: generated });
  } catch (err) {
    logger.error('Error generating payroll', { error: err.message });
    res.status(500).json({ error: 'Failed to generate payroll' });
  }
});

// GET /api/payroll/:id/payslip (real server-side PDF payslip)
router.get('/:id/payslip', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM payroll_records WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Payroll record not found' });
    const r = rows[0];

    if (!isAdmin(req.user) && r.employee_id !== req.user.employee_id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="payslip_${r.employee_id}_${r.month.replace(/\s+/g, '_')}.pdf"`);
    doc.pipe(res);

    doc.fontSize(20).text('NetSec InfoTech — Salary Payslip');
    doc.fontSize(11).fillColor('#555').text(`Pay Period: ${r.month}`);
    doc.moveDown();

    doc.fillColor('#000').fontSize(12);
    doc.text(`Employee Name: ${r.name}`);
    doc.text(`Employee ID: ${r.employee_id}`);
    doc.text(`Department: ${r.department}`);
    doc.text(`Status: ${r.status}`);
    doc.moveDown();

    doc.fontSize(13).text('Earnings & Deductions');
    doc.fontSize(11);
    doc.text(`Basic Salary: INR ${Number(r.basic_salary || 0).toLocaleString('en-IN')}`);
    doc.text(`Allowances: INR ${Number(r.allowances || 0).toLocaleString('en-IN')}`);
    doc.text(`PF Deduction: INR ${Number(r.pf_deduction || 0).toLocaleString('en-IN')}`);
    doc.text(`ESI Deduction: INR ${Number(r.esi_deduction || 0).toLocaleString('en-IN')}`);
    doc.text(`Total Deductions: INR ${Number(r.deductions || 0).toLocaleString('en-IN')}`);
    doc.moveDown();
    doc.fontSize(14).text(`Net Payable Salary: INR ${Number(r.net_salary || 0).toLocaleString('en-IN')}`);
    doc.end();
  } catch (err) {
    logger.error('Error generating payslip', { error: err.message });
    res.status(500).json({ error: 'Failed to generate payslip' });
  }
});

module.exports = router;
