const express = require('express');
const router = express.Router();
const db = require('../db');

const DEFAULT_CATEGORIES = [
  { name: 'Salary', description: 'Employee salaries, stipends, and payroll payouts', icon: 'wallet', color: 'emerald', monthly_budget: 500000 },
  { name: 'Software', description: 'Software subscriptions, SaaS licenses, and tools', icon: 'laptop', color: 'indigo', monthly_budget: 50000 },
  { name: 'Infrastructure', description: 'Hosting, cloud servers, domains, and DevOps', icon: 'server', color: 'cyan', monthly_budget: 75000 },
  { name: 'Office', description: 'Rent, electricity, internet, and office supplies', icon: 'building', color: 'blue', monthly_budget: 100000 },
  { name: 'Marketing', description: 'Advertising, campaigns, events, and promotions', icon: 'megaphone', color: 'rose', monthly_budget: 60000 },
  { name: 'Travel', description: 'Business travel, client visits, lodging, and conveyance', icon: 'plane', color: 'amber', monthly_budget: 40000 },
  { name: 'Miscellaneous', description: 'Other operational and employee expenses', icon: 'tag', color: 'slate', monthly_budget: 25000 },
];

const RECURRENCE_MONTHLY_FACTOR = {
  'One Time': 0,
  'Daily': 30,
  'Weekly': 4.33,
  'Monthly': 1,
  'Quarterly': 1 / 3,
  'Yearly': 1 / 12,
};

function computeNextDueDate(baseDateStr, recurrence) {
  if (!recurrence || recurrence === 'One Time') return null;
  const d = baseDateStr ? new Date(baseDateStr) : new Date();
  if (isNaN(d.getTime())) return null;
  switch (recurrence) {
    case 'Daily':
      d.setDate(d.getDate() + 1);
      break;
    case 'Weekly':
      d.setDate(d.getDate() + 7);
      break;
    case 'Monthly':
      d.setMonth(d.getMonth() + 1);
      break;
    case 'Quarterly':
      d.setMonth(d.getMonth() + 3);
      break;
    case 'Yearly':
      d.setFullYear(d.getFullYear() + 1);
      break;
    default:
      return null;
  }
  return d.toISOString().split('T')[0];
}

function createAuditEntry(action, actor, note) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    action,
    actor: actor || 'Finance Admin',
    note: note || '',
    timestamp: new Date().toISOString(),
  };
}

let tableInitialized = false;
async function ensureTable() {
  if (tableInitialized) return;
  try {
    // 1. Core expenses table
    await db.query(`
      CREATE TABLE IF NOT EXISTS expenses (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        amount NUMERIC(12, 2) NOT NULL,
        expense_date DATE NOT NULL,
        payment_method VARCHAR(100) NOT NULL,
        paid_by VARCHAR(100) NOT NULL,
        project_client VARCHAR(255),
        team VARCHAR(100),
        description TEXT,
        is_reimbursable VARCHAR(10) DEFAULT 'No',
        recurrence VARCHAR(50) DEFAULT 'One Time',
        status VARCHAR(50) DEFAULT 'Pending',
        receipt_url TEXT,
        receipt_file_name VARCHAR(255),
        receipt_file_size VARCHAR(50),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 2. Extended columns for full Expense Management workflow
    await db.query(`
      ALTER TABLE expenses
        ADD COLUMN IF NOT EXISTS expense_type VARCHAR(40) DEFAULT 'Company Expense',
        ADD COLUMN IF NOT EXISTS employee_name VARCHAR(150),
        ADD COLUMN IF NOT EXISTS employee_id VARCHAR(50),
        ADD COLUMN IF NOT EXISTS project_id INTEGER,
        ADD COLUMN IF NOT EXISTS department VARCHAR(100),
        ADD COLUMN IF NOT EXISTS vendor_name VARCHAR(150),
        ADD COLUMN IF NOT EXISTS reference_no VARCHAR(100),
        ADD COLUMN IF NOT EXISTS reviewed_by VARCHAR(150),
        ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS approval_note TEXT,
        ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
        ADD COLUMN IF NOT EXISTS next_due_date DATE,
        ADD COLUMN IF NOT EXISTS is_recurring_active BOOLEAN DEFAULT TRUE,
        ADD COLUMN IF NOT EXISTS last_generated_at TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS parent_recurring_id INTEGER,
        ADD COLUMN IF NOT EXISTS audit_trail JSONB DEFAULT '[]'::jsonb;
    `);

    // 3. Expense categories table
    await db.query(`
      CREATE TABLE IF NOT EXISTS expense_categories (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) UNIQUE NOT NULL,
        description TEXT,
        icon VARCHAR(40) DEFAULT 'tag',
        color VARCHAR(30) DEFAULT 'blue',
        monthly_budget NUMERIC(12, 2) DEFAULT 0,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 4. Seed the 7 standard expense categories
    for (const cat of DEFAULT_CATEGORIES) {
      await db.query(
        `INSERT INTO expense_categories (name, description, icon, color, monthly_budget)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (name) DO NOTHING`,
        [cat.name, cat.description, cat.icon, cat.color, cat.monthly_budget]
      );
    }

    // 5. Normalize legacy category names cleanly (non-destructive)
    await db.query(`UPDATE expenses SET category = 'Office' WHERE category IN ('Office & Admin', 'Utilities')`);
    await db.query(`UPDATE expenses SET category = 'Infrastructure' WHERE category = 'IT & Software' AND LOWER(title) ~ '(aws|server|hosting|cloud|azure|gcp|domain|vps)'`);
    await db.query(`UPDATE expenses SET category = 'Software' WHERE category = 'IT & Software'`);
    await db.query(`UPDATE expenses SET category = 'Marketing' WHERE category = 'Marketing & Sales'`);
    await db.query(`UPDATE expenses SET category = 'Travel' WHERE category = 'Travel & Conveyance'`);
    await db.query(`UPDATE expenses SET category = 'Miscellaneous' WHERE category IN ('Employee Expense', 'Other')`);

    // 6. Backfill department, expense_type, employee_name, next_due_date, audit_trail
    await db.query(`
      UPDATE expenses
      SET department = COALESCE(NULLIF(team, ''), 'Operations')
      WHERE department IS NULL OR department = ''
    `);

    await db.query(`
      UPDATE expenses
      SET expense_type = 'Employee Claim',
          employee_name = CASE WHEN paid_by IS NOT NULL AND paid_by NOT IN ('Pending', 'Company Account', 'Finance Team') THEN paid_by ELSE employee_name END
      WHERE is_reimbursable = 'Yes' AND (expense_type IS NULL OR expense_type = 'Company Expense')
    `);

    // Backfill next_due_date for existing recurring expenses missing it
    const recurringRes = await db.query(
      `SELECT id, expense_date, recurrence FROM expenses WHERE recurrence IS NOT NULL AND recurrence != 'One Time' AND next_due_date IS NULL`
    );
    for (const row of recurringRes.rows) {
      const nextDue = computeNextDueDate(row.expense_date, row.recurrence);
      if (nextDue) {
        await db.query(`UPDATE expenses SET next_due_date = $1 WHERE id = $2`, [nextDue, row.id]);
      }
    }

    // Backfill audit_trail for legacy rows
    const trailRes = await db.query(
      `SELECT id, paid_by, status, created_at FROM expenses WHERE audit_trail IS NULL OR jsonb_array_length(audit_trail) = 0`
    );
    for (const row of trailRes.rows) {
      const entries = [
        {
          id: `init-${row.id}`,
          action: 'Created',
          actor: row.paid_by && row.paid_by !== 'Pending' ? row.paid_by : 'System',
          note: 'Expense record created',
          timestamp: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
        },
      ];
      if (row.status === 'Approved' || row.status === 'Paid') {
        entries.push({
          id: `status-${row.id}`,
          action: row.status,
          actor: 'Finance Admin',
          note: `Status set to ${row.status}`,
          timestamp: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
        });
      }
      await db.query(`UPDATE expenses SET audit_trail = $1::jsonb WHERE id = $2`, [JSON.stringify(entries), row.id]);
    }

    // 7. Seed initial expenses only if table is completely empty
    const countRes = await db.query('SELECT COUNT(*) FROM expenses');
    if (parseInt(countRes.rows[0].count, 10) === 0) {
      const initialExpenses = [
        ['Office Rent', 'Office', 45000, '2026-12-01', 'Bank Transfer', 'Company Account', '—', 'Finance', 'Monthly commercial lease payment', 'No', 'Monthly', 'Approved', 'Company Expense', null, null],
        ['AWS Production Hosting', 'Infrastructure', 12500, '2026-12-05', 'Credit Card', 'Company Account', 'Evegah Mobility', 'Engineering', 'EC2 & RDS production clusters', 'No', 'Monthly', 'Paid', 'Company Expense', null, null],
        ['Monthly Staff Salaries', 'Salary', 285000, '2026-12-01', 'Bank Transfer', 'Company Account', '—', 'Human Resources', 'Employee salaries for December', 'No', 'Monthly', 'Approved', 'Company Expense', null, null],
        ['Figma Team Subscription', 'Software', 3600, '2026-12-03', 'Credit Card', 'Company Account', '—', 'Design', 'Annual design software subscription', 'No', 'Yearly', 'Paid', 'Company Expense', null, null],
        ['Google Ads Campaign', 'Marketing', 18000, '2026-12-10', 'Credit Card', 'Pending', '—', 'Sales & Marketing', 'B2B cyber audit campaign', 'No', 'Monthly', 'Pending', 'Company Expense', null, null],
        ['Client Site Travel', 'Travel', 4800, '2026-12-12', 'UPI', 'Rahul Patel', 'Apex Global Logistics', 'Development', 'Travel to client site for audit presentation', 'Yes', 'One Time', 'Pending', 'Employee Claim', 'Rahul Patel', 'EMP002'],
        ['Team Working Lunch', 'Miscellaneous', 2400, '2026-12-14', 'UPI', 'Himanshu Chavda', '—', 'Management', 'Sprint completion team lunch', 'Yes', 'One Time', 'Approved', 'Employee Claim', 'Himanshu Chavda', 'EMP001'],
      ];
      for (const exp of initialExpenses) {
        const nextDue = computeNextDueDate(exp[3], exp[10]);
        const trail = [createAuditEntry('Created', exp[13] || exp[5] || 'Finance Admin', 'Initial expense entry')];
        await db.query(
          `INSERT INTO expenses (
            title, category, amount, expense_date, payment_method, paid_by,
            project_client, team, department, description, is_reimbursable,
            recurrence, status, expense_type, employee_name, employee_id,
            next_due_date, audit_trail, receipt_url, receipt_file_name, receipt_file_size
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18,$19,$20)`,
          [
            exp[0], exp[1], exp[2], exp[3], exp[4], exp[5],
            exp[6], exp[7], exp[8], exp[9], exp[10], exp[11],
            exp[12], exp[13], exp[14], nextDue, JSON.stringify(trail),
            '', 'invoice-receipt.pdf', '420 KB',
          ]
        );
      }
    }

    tableInitialized = true;
  } catch (err) {
    console.error('Error ensuring expenses schema:', err);
  }
}

// ============================================================
// CATEGORY ROUTES (must be mounted before /:id)
// ============================================================

// GET /api/expenses/categories
router.get('/categories', async (req, res) => {
  try {
    await ensureTable();
    const { rows } = await db.query(`
      SELECT
        c.*,
        COALESCE(COUNT(e.id), 0)::int AS expense_count,
        COALESCE(SUM(CASE WHEN e.status != 'Rejected' THEN e.amount ELSE 0 END), 0)::numeric(12,2) AS total_spent,
        COALESCE(SUM(CASE WHEN e.status = 'Pending' THEN e.amount ELSE 0 END), 0)::numeric(12,2) AS pending_amount
      FROM expense_categories c
      LEFT JOIN expenses e ON LOWER(e.category) = LOWER(c.name)
      GROUP BY c.id
      ORDER BY c.id ASC
    `);
    res.json(rows);
  } catch (err) {
    console.error('Error fetching expense categories:', err);
    res.status(500).json({ error: 'Failed to fetch expense categories' });
  }
});

// POST /api/expenses/categories
router.post('/categories', async (req, res) => {
  try {
    await ensureTable();
    const { name, description, icon, color, monthly_budget } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Category name is required' });
    }
    const { rows } = await db.query(
      `INSERT INTO expense_categories (name, description, icon, color, monthly_budget)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        name.trim(),
        (description || '').trim(),
        icon || 'tag',
        color || 'blue',
        parseFloat(monthly_budget) || 0,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A category with that name already exists' });
    }
    console.error('Error creating expense category:', err);
    res.status(500).json({ error: 'Failed to create expense category' });
  }
});

// PUT /api/expenses/categories/:id
router.put('/categories/:id', async (req, res) => {
  try {
    await ensureTable();
    const { id } = req.params;
    const { name, description, icon, color, monthly_budget, is_active } = req.body;

    const existing = await db.query('SELECT * FROM expense_categories WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Category not found' });
    }
    const oldName = existing.rows[0].name;

    const { rows } = await db.query(
      `UPDATE expense_categories SET
        name = COALESCE($1, name),
        description = COALESCE($2, description),
        icon = COALESCE($3, icon),
        color = COALESCE($4, color),
        monthly_budget = COALESCE($5, monthly_budget),
        is_active = COALESCE($6, is_active),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $7
      RETURNING *`,
      [
        name ? name.trim() : null,
        description !== undefined ? description.trim() : null,
        icon ?? null,
        color ?? null,
        monthly_budget !== undefined ? parseFloat(monthly_budget) || 0 : null,
        is_active !== undefined ? !!is_active : null,
        id,
      ]
    );

    // Keep expenses aligned when a category is renamed
    if (name && name.trim() && name.trim() !== oldName) {
      await db.query('UPDATE expenses SET category = $1 WHERE category = $2', [name.trim(), oldName]);
    }

    res.json(rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A category with that name already exists' });
    }
    console.error('Error updating expense category:', err);
    res.status(500).json({ error: 'Failed to update expense category' });
  }
});

// DELETE /api/expenses/categories/:id
router.delete('/categories/:id', async (req, res) => {
  try {
    await ensureTable();
    const { id } = req.params;
    const catRes = await db.query('SELECT * FROM expense_categories WHERE id = $1', [id]);
    if (catRes.rows.length === 0) {
      return res.status(404).json({ error: 'Category not found' });
    }
    const catName = catRes.rows[0].name;
    const usedRes = await db.query('SELECT COUNT(*)::int AS cnt FROM expenses WHERE LOWER(category) = LOWER($1)', [catName]);
    if (usedRes.rows[0].cnt > 0) {
      return res.status(409).json({
        error: `Cannot delete "${catName}" because ${usedRes.rows[0].cnt} expense(s) use this category. Reassign them first.`,
      });
    }
    await db.query('DELETE FROM expense_categories WHERE id = $1', [id]);
    res.json({ success: true, message: 'Category deleted' });
  } catch (err) {
    console.error('Error deleting expense category:', err);
    res.status(500).json({ error: 'Failed to delete expense category' });
  }
});

// ============================================================
// ANALYTICS / SUMMARY ROUTE (before /:id)
// ============================================================

// GET /api/expenses/summary
router.get('/summary', async (req, res) => {
  try {
    await ensureTable();
    const { rows } = await db.query('SELECT * FROM expenses');

    const totals = {
      totalAmount: 0,
      paidAmount: 0,
      approvedAmount: 0,
      pendingAmount: 0,
      rejectedAmount: 0,
      claimsCount: 0,
      claimsPendingCount: 0,
      claimsPendingAmount: 0,
      claimsReimbursableAmount: 0,
      recurringCount: 0,
      recurringActiveCount: 0,
      recurringMonthlyRunRate: 0,
      totalCount: rows.length,
    };

    const byCategoryMap = {};
    const byProjectMap = {};
    const byDepartmentMap = {};

    for (const r of rows) {
      const amt = parseFloat(r.amount) || 0;
      const status = r.status || 'Pending';
      const isRejected = status === 'Rejected';
      const isClaim = r.expense_type === 'Employee Claim' || r.is_reimbursable === 'Yes';

      if (!isRejected) totals.totalAmount += amt;
      if (status === 'Paid') totals.paidAmount += amt;
      else if (status === 'Approved') totals.approvedAmount += amt;
      else if (status === 'Pending') totals.pendingAmount += amt;
      else if (status === 'Rejected') totals.rejectedAmount += amt;

      if (isClaim) {
        totals.claimsCount += 1;
        if (status === 'Pending') {
          totals.claimsPendingCount += 1;
          totals.claimsPendingAmount += amt;
        }
        if (status === 'Approved') {
          totals.claimsReimbursableAmount += amt;
        }
      }

      if (r.recurrence && r.recurrence !== 'One Time') {
        totals.recurringCount += 1;
        if (r.is_recurring_active !== false) {
          totals.recurringActiveCount += 1;
          const factor = RECURRENCE_MONTHLY_FACTOR[r.recurrence] || 0;
          totals.recurringMonthlyRunRate += amt * factor;
        }
      }

      // Category aggregation
      const cat = r.category || 'Miscellaneous';
      if (!byCategoryMap[cat]) {
        byCategoryMap[cat] = { category: cat, count: 0, total: 0, pending: 0, approved: 0, paid: 0, rejected: 0 };
      }
      byCategoryMap[cat].count += 1;
      if (!isRejected) byCategoryMap[cat].total += amt;
      if (status === 'Pending') byCategoryMap[cat].pending += amt;
      else if (status === 'Approved') byCategoryMap[cat].approved += amt;
      else if (status === 'Paid') byCategoryMap[cat].paid += amt;
      else if (status === 'Rejected') byCategoryMap[cat].rejected += amt;

      // Project aggregation
      const proj = (r.project_client && r.project_client !== '—' && r.project_client.trim()) ? r.project_client.trim() : 'Unassigned / General';
      if (!byProjectMap[proj]) {
        byProjectMap[proj] = { project: proj, project_id: r.project_id || null, count: 0, total: 0, pending: 0, approved: 0, paid: 0, rejected: 0 };
      }
      byProjectMap[proj].count += 1;
      if (!isRejected) byProjectMap[proj].total += amt;
      if (status === 'Pending') byProjectMap[proj].pending += amt;
      else if (status === 'Approved') byProjectMap[proj].approved += amt;
      else if (status === 'Paid') byProjectMap[proj].paid += amt;
      else if (status === 'Rejected') byProjectMap[proj].rejected += amt;

      // Department aggregation
      const dept = (r.department && r.department.trim()) ? r.department.trim() : (r.team && r.team.trim() ? r.team.trim() : 'Unassigned');
      if (!byDepartmentMap[dept]) {
        byDepartmentMap[dept] = { department: dept, count: 0, total: 0, pending: 0, approved: 0, paid: 0, rejected: 0 };
      }
      byDepartmentMap[dept].count += 1;
      if (!isRejected) byDepartmentMap[dept].total += amt;
      if (status === 'Pending') byDepartmentMap[dept].pending += amt;
      else if (status === 'Approved') byDepartmentMap[dept].approved += amt;
      else if (status === 'Paid') byDepartmentMap[dept].paid += amt;
      else if (status === 'Rejected') byDepartmentMap[dept].rejected += amt;
    }

    res.json({
      totals,
      byCategory: Object.values(byCategoryMap).sort((a, b) => b.total - a.total),
      byProject: Object.values(byProjectMap).sort((a, b) => b.total - a.total),
      byDepartment: Object.values(byDepartmentMap).sort((a, b) => b.total - a.total),
    });
  } catch (err) {
    console.error('Error building expense summary:', err);
    res.status(500).json({ error: 'Failed to build expense summary' });
  }
});

// ============================================================
// CORE EXPENSE CRUD & WORKFLOW ROUTES
// ============================================================

// GET /api/expenses
router.get('/', async (req, res) => {
  try {
    await ensureTable();
    const { status, category, department, project, expense_type, recurrence, date_from, date_to, search } = req.query;
    let query = 'SELECT * FROM expenses WHERE 1=1';
    const params = [];

    if (status && status !== 'All') {
      params.push(status);
      query += ` AND status = $${params.length}`;
    }

    if (category && category !== 'All Categories' && category !== 'All') {
      params.push(category);
      query += ` AND LOWER(category) = LOWER($${params.length})`;
    }

    if (department && department !== 'All Departments' && department !== 'All Teams' && department !== 'All') {
      params.push(department);
      query += ` AND (LOWER(COALESCE(department, team, '')) = LOWER($${params.length}))`;
    }

    if (project && project !== 'All Projects' && project !== 'All') {
      if (project === 'Unassigned / General') {
        query += ` AND (project_client IS NULL OR project_client = '' OR project_client = '—')`;
      } else {
        params.push(project);
        query += ` AND LOWER(COALESCE(project_client, '')) = LOWER($${params.length})`;
      }
    }

    if (expense_type && expense_type !== 'All') {
      if (expense_type === 'Employee Claim') {
        query += ` AND (expense_type = 'Employee Claim' OR is_reimbursable = 'Yes')`;
      } else {
        params.push(expense_type);
        query += ` AND expense_type = $${params.length}`;
      }
    }

    if (recurrence && recurrence !== 'All') {
      if (recurrence === 'Recurring Only') {
        query += ` AND recurrence IS NOT NULL AND recurrence != 'One Time'`;
      } else {
        params.push(recurrence);
        query += ` AND recurrence = $${params.length}`;
      }
    }

    if (date_from) {
      params.push(date_from);
      query += ` AND expense_date >= $${params.length}`;
    }

    if (date_to) {
      params.push(date_to);
      query += ` AND expense_date <= $${params.length}`;
    }

    if (search && search.trim()) {
      params.push(`%${search.trim().toLowerCase()}%`);
      query += ` AND (
        LOWER(COALESCE(title, '')) LIKE $${params.length} OR
        LOWER(COALESCE(category, '')) LIKE $${params.length} OR
        LOWER(COALESCE(paid_by, '')) LIKE $${params.length} OR
        LOWER(COALESCE(employee_name, '')) LIKE $${params.length} OR
        LOWER(COALESCE(project_client, '')) LIKE $${params.length} OR
        LOWER(COALESCE(department, '')) LIKE $${params.length} OR
        LOWER(COALESCE(vendor_name, '')) LIKE $${params.length} OR
        LOWER(COALESCE(reference_no, '')) LIKE $${params.length} OR
        LOWER(COALESCE(description, '')) LIKE $${params.length}
      )`;
    }

    query += ' ORDER BY expense_date DESC, id DESC';
    const { rows } = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error('Error fetching expenses:', err);
    res.status(500).json({ error: 'Failed to fetch expenses' });
  }
});

// GET /api/expenses/:id
router.get('/:id', async (req, res) => {
  try {
    await ensureTable();
    const { id } = req.params;
    const { rows } = await db.query('SELECT * FROM expenses WHERE id = $1', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Expense not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error('Error fetching expense:', err);
    res.status(500).json({ error: 'Failed to fetch expense' });
  }
});

// POST /api/expenses
router.post('/', async (req, res) => {
  try {
    await ensureTable();
    const {
      title,
      category,
      amount,
      expense_date,
      payment_method,
      paid_by,
      project_client,
      project_id,
      team,
      department,
      vendor_name,
      reference_no,
      description,
      is_reimbursable,
      recurrence,
      status,
      expense_type,
      employee_name,
      employee_id,
      receipt_url,
      receipt_file_name,
      receipt_file_size,
      created_by,
      next_due_date,
    } = req.body;

    if (!title || !String(title).trim() || amount === undefined || amount === '' || isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) {
      return res.status(400).json({ error: 'Valid title and positive amount are required' });
    }

    // Receipt validation
    if (!receipt_file_name && !receipt_url) {
      return res.status(400).json({ error: 'Receipt / bill document is required for expenses' });
    }

    const effType = expense_type === 'Employee Claim' || is_reimbursable === 'Yes' ? 'Employee Claim' : 'Company Expense';
    const effReimbursable = effType === 'Employee Claim' ? 'Yes' : (is_reimbursable || 'No');
    const effDate = expense_date || new Date().toISOString().split('T')[0];
    const effRecurrence = recurrence || 'One Time';
    const effNextDue = effRecurrence !== 'One Time' ? (next_due_date || computeNextDueDate(effDate, effRecurrence)) : null;
    const effDept = (department || team || '').trim();
    const effPaidBy = paid_by || (effType === 'Employee Claim' ? (employee_name || 'Pending') : 'Company Account');
    const effStatus = status && ['Pending', 'Approved', 'Paid', 'Rejected'].includes(status)
      ? status
      : 'Pending';

    const actor = created_by || employee_name || (effPaidBy !== 'Pending' ? effPaidBy : 'Finance Admin');
    const audit = [
      createAuditEntry(
        effType === 'Employee Claim' ? 'Claim Submitted' : 'Created',
        actor,
        effType === 'Employee Claim'
          ? `Employee expense claim submitted by ${employee_name || effPaidBy} for ₹${parseFloat(amount).toLocaleString('en-IN')}`
          : `Expense recorded under ${category || 'Miscellaneous'} for ₹${parseFloat(amount).toLocaleString('en-IN')}`
      ),
    ];

    const result = await db.query(
      `INSERT INTO expenses (
        title, category, amount, expense_date, payment_method, paid_by,
        project_client, project_id, team, department, vendor_name, reference_no,
        description, is_reimbursable, recurrence, status, expense_type,
        employee_name, employee_id, next_due_date, is_recurring_active,
        receipt_url, receipt_file_name, receipt_file_size, audit_trail, updated_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25::jsonb,CURRENT_TIMESTAMP
      )
      RETURNING *`,
      [
        String(title).trim(),
        category || 'Miscellaneous',
        parseFloat(amount),
        effDate,
        payment_method || 'Bank Transfer',
        effPaidBy,
        project_client && String(project_client).trim() ? String(project_client).trim() : '—',
        project_id ? parseInt(project_id, 10) : null,
        effDept,
        effDept,
        vendor_name ? String(vendor_name).trim() : '',
        reference_no ? String(reference_no).trim() : '',
        description ? String(description).trim() : '',
        effReimbursable,
        effRecurrence,
        effStatus,
        effType,
        employee_name ? String(employee_name).trim() : null,
        employee_id ? String(employee_id).trim() : null,
        effNextDue,
        effRecurrence !== 'One Time',
        receipt_url || '',
        receipt_file_name || 'receipt-document.pdf',
        receipt_file_size || '—',
        JSON.stringify(audit),
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error creating expense:', err);
    res.status(500).json({ error: 'Failed to create expense' });
  }
});

// PUT /api/expenses/:id
router.put('/:id', async (req, res) => {
  try {
    await ensureTable();
    const { id } = req.params;

    const existingRes = await db.query('SELECT * FROM expenses WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    const existing = existingRes.rows[0];

    const {
      title,
      category,
      amount,
      expense_date,
      payment_method,
      paid_by,
      project_client,
      project_id,
      team,
      department,
      vendor_name,
      reference_no,
      description,
      is_reimbursable,
      recurrence,
      status,
      expense_type,
      employee_name,
      employee_id,
      receipt_url,
      receipt_file_name,
      receipt_file_size,
      next_due_date,
      updated_by,
    } = req.body;

    const effRecurrence = recurrence !== undefined ? recurrence : existing.recurrence;
    const effDate = expense_date !== undefined ? expense_date : existing.expense_date;
    let effNextDue = next_due_date !== undefined ? (next_due_date || null) : existing.next_due_date;
    if (effRecurrence === 'One Time') {
      effNextDue = null;
    } else if (!effNextDue) {
      effNextDue = computeNextDueDate(effDate, effRecurrence);
    }

    const effDept = department !== undefined ? department : (team !== undefined ? team : existing.department);
    const effType = expense_type !== undefined ? expense_type : existing.expense_type;
    const effReimbursable = effType === 'Employee Claim'
      ? 'Yes'
      : (is_reimbursable !== undefined ? is_reimbursable : existing.is_reimbursable);

    const prevTrail = Array.isArray(existing.audit_trail) ? existing.audit_trail : [];
    const newTrail = [
      ...prevTrail,
      createAuditEntry('Updated', updated_by || 'Finance Admin', 'Expense details updated'),
    ];

    const result = await db.query(
      `UPDATE expenses SET
        title = $1,
        category = $2,
        amount = $3,
        expense_date = $4,
        payment_method = $5,
        paid_by = $6,
        project_client = $7,
        project_id = $8,
        team = $9,
        department = $10,
        vendor_name = $11,
        reference_no = $12,
        description = $13,
        is_reimbursable = $14,
        recurrence = $15,
        status = $16,
        expense_type = $17,
        employee_name = $18,
        employee_id = $19,
        next_due_date = $20,
        receipt_url = $21,
        receipt_file_name = $22,
        receipt_file_size = $23,
        audit_trail = $24::jsonb,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $25
      RETURNING *`,
      [
        title !== undefined ? String(title).trim() : existing.title,
        category !== undefined ? category : existing.category,
        amount !== undefined ? parseFloat(amount) : existing.amount,
        effDate,
        payment_method !== undefined ? payment_method : existing.payment_method,
        paid_by !== undefined ? paid_by : existing.paid_by,
        project_client !== undefined ? (String(project_client).trim() || '—') : existing.project_client,
        project_id !== undefined ? (project_id ? parseInt(project_id, 10) : null) : existing.project_id,
        effDept,
        effDept,
        vendor_name !== undefined ? String(vendor_name).trim() : existing.vendor_name,
        reference_no !== undefined ? String(reference_no).trim() : existing.reference_no,
        description !== undefined ? String(description).trim() : existing.description,
        effReimbursable,
        effRecurrence,
        status && ['Pending', 'Approved', 'Paid', 'Rejected'].includes(status) ? status : existing.status,
        effType,
        employee_name !== undefined ? (employee_name ? String(employee_name).trim() : null) : existing.employee_name,
        employee_id !== undefined ? (employee_id ? String(employee_id).trim() : null) : existing.employee_id,
        effNextDue,
        receipt_url !== undefined ? receipt_url : existing.receipt_url,
        receipt_file_name !== undefined ? receipt_file_name : existing.receipt_file_name,
        receipt_file_size !== undefined ? receipt_file_size : existing.receipt_file_size,
        JSON.stringify(newTrail),
        id,
      ]
    );

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error updating expense:', err);
    res.status(500).json({ error: 'Failed to update expense' });
  }
});

// PATCH /api/expenses/:id/approve
router.patch('/:id/approve', async (req, res) => {
  try {
    await ensureTable();
    const { id } = req.params;
    const { reviewed_by, note } = req.body || {};

    const existingRes = await db.query('SELECT * FROM expenses WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    const existing = existingRes.rows[0];
    const actor = reviewed_by || 'Finance Admin';
    const prevTrail = Array.isArray(existing.audit_trail) ? existing.audit_trail : [];
    const newTrail = [
      ...prevTrail,
      createAuditEntry('Approved', actor, note || 'Expense approved for payout/recording'),
    ];

    const result = await db.query(
      `UPDATE expenses SET
        status = 'Approved',
        reviewed_by = $1,
        reviewed_at = CURRENT_TIMESTAMP,
        approval_note = $2,
        rejection_reason = NULL,
        audit_trail = $3::jsonb,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $4
      RETURNING *`,
      [actor, note || '', JSON.stringify(newTrail), id]
    );

    res.json({ success: true, message: 'Expense approved', expense: result.rows[0] });
  } catch (err) {
    console.error('Error approving expense:', err);
    res.status(500).json({ error: 'Failed to approve expense' });
  }
});

// PATCH /api/expenses/:id/reject
router.patch('/:id/reject', async (req, res) => {
  try {
    await ensureTable();
    const { id } = req.params;
    const { reviewed_by, reason } = req.body || {};

    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ error: 'Rejection reason is required' });
    }

    const existingRes = await db.query('SELECT * FROM expenses WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    const existing = existingRes.rows[0];
    const actor = reviewed_by || 'Finance Admin';
    const prevTrail = Array.isArray(existing.audit_trail) ? existing.audit_trail : [];
    const newTrail = [
      ...prevTrail,
      createAuditEntry('Rejected', actor, String(reason).trim()),
    ];

    const result = await db.query(
      `UPDATE expenses SET
        status = 'Rejected',
        reviewed_by = $1,
        reviewed_at = CURRENT_TIMESTAMP,
        rejection_reason = $2,
        audit_trail = $3::jsonb,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $4
      RETURNING *`,
      [actor, String(reason).trim(), JSON.stringify(newTrail), id]
    );

    res.json({ success: true, message: 'Expense rejected', expense: result.rows[0] });
  } catch (err) {
    console.error('Error rejecting expense:', err);
    res.status(500).json({ error: 'Failed to reject expense' });
  }
});

// PATCH /api/expenses/:id/resubmit
router.patch('/:id/resubmit', async (req, res) => {
  try {
    await ensureTable();
    const { id } = req.params;
    const { actor, note } = req.body || {};

    const existingRes = await db.query('SELECT * FROM expenses WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    const existing = existingRes.rows[0];
    const prevTrail = Array.isArray(existing.audit_trail) ? existing.audit_trail : [];
    const newTrail = [
      ...prevTrail,
      createAuditEntry('Resubmitted', actor || existing.employee_name || 'Employee', note || 'Resubmitted for approval'),
    ];

    const result = await db.query(
      `UPDATE expenses SET
        status = 'Pending',
        rejection_reason = NULL,
        audit_trail = $1::jsonb,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *`,
      [JSON.stringify(newTrail), id]
    );

    res.json({ success: true, message: 'Expense resubmitted for approval', expense: result.rows[0] });
  } catch (err) {
    console.error('Error resubmitting expense:', err);
    res.status(500).json({ error: 'Failed to resubmit expense' });
  }
});

// PATCH /api/expenses/:id/pay (Mark as Paid / Reimbursed)
router.patch('/:id/pay', async (req, res) => {
  try {
    await ensureTable();
    const { id } = req.params;
    const { paid_by, actor, note } = req.body || {};

    const existingRes = await db.query('SELECT * FROM expenses WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    const existing = existingRes.rows[0];
    const actionLabel = existing.expense_type === 'Employee Claim' ? 'Reimbursed' : 'Paid';
    const prevTrail = Array.isArray(existing.audit_trail) ? existing.audit_trail : [];
    const newTrail = [
      ...prevTrail,
      createAuditEntry(actionLabel, actor || 'Finance Admin', note || (existing.expense_type === 'Employee Claim' ? 'Claim reimbursed to employee' : 'Expense marked as paid')),
    ];

    const result = await db.query(
      `UPDATE expenses SET
        status = 'Paid',
        paid_by = CASE WHEN paid_by = 'Pending' THEN COALESCE($1, 'Company Account') ELSE paid_by END,
        audit_trail = $2::jsonb,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $3
      RETURNING *`,
      [paid_by || 'Company Account', JSON.stringify(newTrail), id]
    );

    res.json({ success: true, message: `Expense marked as ${actionLabel}`, expense: result.rows[0] });
  } catch (err) {
    console.error('Error marking expense as paid:', err);
    res.status(500).json({ error: 'Failed to mark expense as paid' });
  }
});

// PATCH /api/expenses/:id/toggle-recurring
router.patch('/:id/toggle-recurring', async (req, res) => {
  try {
    await ensureTable();
    const { id } = req.params;
    const existingRes = await db.query('SELECT * FROM expenses WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    const existing = existingRes.rows[0];
    const nextState = existing.is_recurring_active === false ? true : false;
    const prevTrail = Array.isArray(existing.audit_trail) ? existing.audit_trail : [];
    const newTrail = [
      ...prevTrail,
      createAuditEntry(
        nextState ? 'Recurring Resumed' : 'Recurring Paused',
        req.body?.actor || 'Finance Admin',
        nextState ? 'Recurring schedule resumed' : 'Recurring schedule paused'
      ),
    ];

    const result = await db.query(
      `UPDATE expenses SET
        is_recurring_active = $1,
        audit_trail = $2::jsonb,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $3
      RETURNING *`,
      [nextState, JSON.stringify(newTrail), id]
    );

    res.json({ success: true, expense: result.rows[0] });
  } catch (err) {
    console.error('Error toggling recurring status:', err);
    res.status(500).json({ error: 'Failed to toggle recurring expense' });
  }
});

// POST /api/expenses/:id/generate-recurring
router.post('/:id/generate-recurring', async (req, res) => {
  try {
    await ensureTable();
    const { id } = req.params;
    const actor = req.body?.actor || 'Finance Admin';

    const templateRes = await db.query('SELECT * FROM expenses WHERE id = $1', [id]);
    if (templateRes.rows.length === 0) {
      return res.status(404).json({ error: 'Recurring expense not found' });
    }
    const tpl = templateRes.rows[0];
    if (!tpl.recurrence || tpl.recurrence === 'One Time') {
      return res.status(400).json({ error: 'Expense is not configured as recurring' });
    }

    const genDate = tpl.next_due_date
      ? new Date(tpl.next_due_date).toISOString().split('T')[0]
      : new Date().toISOString().split('T')[0];
    const newNextDue = computeNextDueDate(genDate, tpl.recurrence);

    const newEntryTrail = [
      createAuditEntry(
        'Generated from Recurring',
        actor,
        `Auto-generated from recurring template #${tpl.id} (${tpl.recurrence})`
      ),
    ];

    const insertedRes = await db.query(
      `INSERT INTO expenses (
        title, category, amount, expense_date, payment_method, paid_by,
        project_client, project_id, team, department, vendor_name, reference_no,
        description, is_reimbursable, recurrence, status, expense_type,
        employee_name, employee_id, parent_recurring_id,
        receipt_url, receipt_file_name, receipt_file_size, audit_trail, updated_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'One Time','Pending',$15,$16,$17,$18,$19,$20,$21,$22::jsonb,CURRENT_TIMESTAMP
      )
      RETURNING *`,
      [
        tpl.title,
        tpl.category,
        tpl.amount,
        genDate,
        tpl.payment_method,
        'Pending',
        tpl.project_client,
        tpl.project_id,
        tpl.team,
        tpl.department,
        tpl.vendor_name,
        tpl.reference_no,
        tpl.description,
        tpl.is_reimbursable,
        tpl.expense_type || 'Company Expense',
        tpl.employee_name,
        tpl.employee_id,
        tpl.id,
        tpl.receipt_url,
        tpl.receipt_file_name,
        tpl.receipt_file_size,
        JSON.stringify(newEntryTrail),
      ]
    );

    // Update template next_due_date and audit_trail
    const tplTrail = [
      ...(Array.isArray(tpl.audit_trail) ? tpl.audit_trail : []),
      createAuditEntry('Next Entry Generated', actor, `Generated expense #${insertedRes.rows[0].id} for ${genDate}`),
    ];
    await db.query(
      `UPDATE expenses SET
        next_due_date = $1,
        last_generated_at = CURRENT_TIMESTAMP,
        audit_trail = $2::jsonb,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $3`,
      [newNextDue, JSON.stringify(tplTrail), tpl.id]
    );

    res.status(201).json({
      success: true,
      message: `Generated next occurrence for ${genDate}`,
      expense: insertedRes.rows[0],
      next_due_date: newNextDue,
    });
  } catch (err) {
    console.error('Error generating recurring expense:', err);
    res.status(500).json({ error: 'Failed to generate recurring entry' });
  }
});

// PATCH /api/expenses/:id/receipt (Upload or replace receipt)
router.patch('/:id/receipt', async (req, res) => {
  try {
    await ensureTable();
    const { id } = req.params;
    const { receipt_url, receipt_file_name, receipt_file_size, actor } = req.body;

    if (!receipt_file_name && !receipt_url) {
      return res.status(400).json({ error: 'Receipt file is required' });
    }

    const existingRes = await db.query('SELECT * FROM expenses WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    const existing = existingRes.rows[0];
    const prevTrail = Array.isArray(existing.audit_trail) ? existing.audit_trail : [];
    const newTrail = [
      ...prevTrail,
      createAuditEntry('Receipt Uploaded', actor || 'Finance Admin', `Attached ${receipt_file_name || 'receipt'}`),
    ];

    const result = await db.query(
      `UPDATE expenses SET
        receipt_url = $1,
        receipt_file_name = $2,
        receipt_file_size = $3,
        audit_trail = $4::jsonb,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $5
      RETURNING *`,
      [receipt_url || '', receipt_file_name || 'receipt-document.pdf', receipt_file_size || '—', JSON.stringify(newTrail), id]
    );

    res.json({ success: true, message: 'Receipt uploaded successfully', expense: result.rows[0] });
  } catch (err) {
    console.error('Error uploading receipt:', err);
    res.status(500).json({ error: 'Failed to upload receipt' });
  }
});

// DELETE /api/expenses/:id/receipt (Delete receipt only)
router.delete('/:id/receipt', async (req, res) => {
  try {
    await ensureTable();
    const { id } = req.params;

    const existingRes = await db.query('SELECT * FROM expenses WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    const existing = existingRes.rows[0];
    const prevTrail = Array.isArray(existing.audit_trail) ? existing.audit_trail : [];
    const newTrail = [
      ...prevTrail,
      createAuditEntry('Receipt Removed', 'Finance Admin', `Removed ${existing.receipt_file_name || 'receipt'}`),
    ];

    const result = await db.query(
      `UPDATE expenses SET
        receipt_url = NULL,
        receipt_file_name = NULL,
        receipt_file_size = NULL,
        audit_trail = $1::jsonb,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *`,
      [JSON.stringify(newTrail), id]
    );

    res.json({ success: true, message: 'Receipt deleted successfully', expense: result.rows[0] });
  } catch (err) {
    console.error('Error deleting receipt:', err);
    res.status(500).json({ error: 'Failed to delete receipt' });
  }
});

// DELETE /api/expenses/:id
router.delete('/:id', async (req, res) => {
  try {
    await ensureTable();
    const { id } = req.params;
    const result = await db.query('DELETE FROM expenses WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    res.json({ success: true, message: 'Expense deleted successfully' });
  } catch (err) {
    console.error('Error deleting expense:', err);
    res.status(500).json({ error: 'Failed to delete expense' });
  }
});

module.exports = router;
