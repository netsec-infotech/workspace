const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const { nextSequence } = require('../lib/sequences');
const { createNotification } = require('../lib/notify');
const logger = require('../lib/logger');

function getTenantId(req) {
  return Number(req.user?.tenant_id || 1);
}

function gradeForScore(score) {
  if (score >= 90) return 'HOT';
  if (score >= 75) return 'HIGH POTENTIAL';
  if (score >= 50) return 'MEDIUM';
  if (score >= 25) return 'LOW';
  return 'UNQUALIFIED';
}

// GET /api/crm/r2/dashboard — full Release 2 analytics
router.get('/dashboard', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const [kpis, byStage, bySource, byIndustry, byCountry, monthlyQuotes] = await Promise.all([
      db.query(
        `SELECT
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE))::int AS total_leads,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) = 'NEW')::int AS new_leads,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) = 'QUALIFIED')::int AS qualified_leads,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) = 'CONTACTED')::int AS contacted_leads,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) = 'MEETING SCHEDULED')::int AS meetings_scheduled,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) = 'PROPOSAL SENT')::int AS proposals_sent,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) = 'WON')::int AS won_deals,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) = 'LOST')::int AS lost_deals,
           COALESCE(SUM(deal_value) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) NOT IN ('LOST')), 0)::numeric(14,2) AS pipeline_value,
           COALESCE(SUM(deal_value * COALESCE(probability, 25) / 100.0) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) NOT IN ('WON','LOST')), 0)::numeric(14,2) AS weighted_revenue,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) NOT IN ('WON','LOST') AND follow_up_date = CURRENT_DATE)::int AS followups_today,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) NOT IN ('WON','LOST') AND follow_up_date < CURRENT_DATE)::int AS followups_overdue
         FROM crm_leads WHERE tenant_id = $1`,
        [tenantId]
      ),
      db.query(`SELECT stage, COUNT(*)::int AS count, COALESCE(SUM(deal_value),0)::numeric(14,2) AS value FROM crm_leads WHERE tenant_id=$1 AND NOT COALESCE(is_archived,FALSE) GROUP BY stage ORDER BY count DESC`, [tenantId]),
      db.query(`SELECT COALESCE(NULLIF(lead_source,''),'Other') AS source, COUNT(*)::int AS count FROM crm_leads WHERE tenant_id=$1 AND NOT COALESCE(is_archived,FALSE) GROUP BY source ORDER BY count DESC`, [tenantId]),
      db.query(`SELECT COALESCE(NULLIF(industry,''),'Other') AS industry, COUNT(*)::int AS count FROM crm_leads WHERE tenant_id=$1 AND NOT COALESCE(is_archived,FALSE) GROUP BY industry ORDER BY count DESC LIMIT 10`, [tenantId]),
      db.query(`SELECT COALESCE(NULLIF(country,''),'India') AS country, COUNT(*)::int AS count FROM crm_leads WHERE tenant_id=$1 AND NOT COALESCE(is_archived,FALSE) GROUP BY country ORDER BY count DESC LIMIT 10`, [tenantId]),
      db.query(`SELECT status, COUNT(*)::int AS count, COALESCE(SUM(total_amount),0)::numeric(14,2) AS amount FROM crm_quotations WHERE tenant_id=$1 GROUP BY status`, [tenantId]),
    ]);

    const k = kpis.rows[0];
    const convRate = k.total_leads > 0 ? Number(((k.won_deals / k.total_leads) * 100).toFixed(1)) : 0;

    res.json({
      kpis: { ...k, conversion_rate: convRate },
      byStage: byStage.rows,
      bySource: bySource.rows,
      byIndustry: byIndustry.rows,
      byCountry: byCountry.rows,
      quotations: monthlyQuotes.rows,
    });
  } catch (err) {
    logger.error('R2 dashboard error', { error: err.message });
    res.status(500).json({ error: 'Failed to load CRM R2 dashboard' });
  }
});

// ======================== MEETINGS ========================
router.get('/meetings', authenticate, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM crm_meetings WHERE tenant_id = $1 ORDER BY scheduled_at DESC LIMIT 100', [getTenantId(req)]);
  res.json(rows);
});

router.post('/meetings', authenticate, async (req, res) => {
  const b = req.body || {};
  if (!b.title || !b.scheduled_at) return res.status(400).json({ error: 'Title and scheduled time are required' });
  const { rows } = await db.query(
    `INSERT INTO crm_meetings (tenant_id, lead_id, company_name, title, meeting_type, scheduled_at, duration_minutes, location_or_link, owner_id, owner_name, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [getTenantId(req), b.lead_id || null, b.company_name || '', b.title, b.meeting_type || 'Video Call', b.scheduled_at, Number(b.duration_minutes || 30), b.location_or_link || '', req.user.id, req.user.name, b.notes || '']
  );
  res.status(201).json(rows[0]);
});

router.put('/meetings/:id', authenticate, async (req, res) => {
  const b = req.body || {};
  const { rows } = await db.query(
    `UPDATE crm_meetings SET status = COALESCE($1, status), outcome = COALESCE($2, outcome), notes = COALESCE($3, notes)
     WHERE id = $4 AND tenant_id = $5 RETURNING *`,
    [b.status ?? null, b.outcome ?? null, b.notes ?? null, req.params.id, getTenantId(req)]
  );
  res.json(rows[0] || {});
});

router.delete('/meetings/:id', authenticate, async (req, res) => {
  await db.query('DELETE FROM crm_meetings WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
  res.json({ success: true });
});

// ======================== CRM QUOTATIONS ========================
router.get('/quotations', authenticate, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM crm_quotations WHERE tenant_id = $1 ORDER BY created_at DESC', [getTenantId(req)]);
  res.json(rows);
});

router.post('/quotations', authenticate, async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.company_name) return res.status(400).json({ error: 'Company name is required' });
    const items = Array.isArray(b.items) ? b.items : [];
    const subtotal = items.reduce((acc, it) => acc + Number(it.qty || 1) * Number(it.unit_price || 0), 0);
    const discount = Number(b.discount || 0);
    const taxRate = Number(b.tax_rate ?? 18);
    const taxable = Math.max(0, subtotal - discount);
    const taxAmount = Number(((taxable * taxRate) / 100).toFixed(2));
    const totalAmount = Number((taxable + taxAmount).toFixed(2));

    const seq = await nextSequence('crm_quote');
    const quoteNo = `QT-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;

    const { rows } = await db.query(
      `INSERT INTO crm_quotations (
        tenant_id, quote_no, lead_id, company_name, contact_name, valid_until, items,
        subtotal, discount, tax_rate, tax_amount, total_amount, payment_terms, notes, status, created_by, created_by_name
      ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,'Draft',$15,$16) RETURNING *`,
      [
        getTenantId(req), quoteNo, b.lead_id || null, b.company_name, b.contact_name || '',
        b.valid_until || null, JSON.stringify(items), subtotal.toFixed(2), discount.toFixed(2),
        taxRate, taxAmount, totalAmount, b.payment_terms || '50% advance, 50% on delivery',
        b.notes || '', req.user.id, req.user.name,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Create quotation error', { error: err.message });
    res.status(500).json({ error: 'Failed to create quotation' });
  }
});

router.put('/quotations/:id', authenticate, async (req, res) => {
  const { status } = req.body;
  const { rows } = await db.query(
    `UPDATE crm_quotations SET status = COALESCE($1, status), updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND tenant_id = $3 RETURNING *`,
    [status ?? null, req.params.id, getTenantId(req)]
  );
  res.json(rows[0] || {});
});

router.delete('/quotations/:id', authenticate, async (req, res) => {
  await db.query('DELETE FROM crm_quotations WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
  res.json({ success: true });
});

// ======================== AUTOMATION RULES ========================
router.get('/automations', authenticate, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM crm_automation_rules WHERE tenant_id = $1 ORDER BY id ASC', [getTenantId(req)]);
  res.json(rows);
});

router.post('/automations', authenticate, async (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.trigger_event || !b.action_type) return res.status(400).json({ error: 'Name, trigger, and action are required' });
  const { rows } = await db.query(
    `INSERT INTO crm_automation_rules (tenant_id, name, trigger_event, condition_field, condition_operator, condition_value, action_type, action_config, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,TRUE) RETURNING *`,
    [getTenantId(req), b.name, b.trigger_event, b.condition_field || '', b.condition_operator || '', b.condition_value || '', b.action_type, JSON.stringify(b.action_config || {})]
  );
  res.status(201).json(rows[0]);
});

router.patch('/automations/:id', authenticate, async (req, res) => {
  const { rows } = await db.query(
    `UPDATE crm_automation_rules SET is_active = $1 WHERE id = $2 AND tenant_id = $3 RETURNING *`,
    [Boolean(req.body.is_active), req.params.id, getTenantId(req)]
  );
  res.json(rows[0] || {});
});

router.delete('/automations/:id', authenticate, async (req, res) => {
  await db.query('DELETE FROM crm_automation_rules WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
  res.json({ success: true });
});

router.get('/automations/logs', authenticate, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM crm_automation_executions WHERE tenant_id = $1 ORDER BY executed_at DESC LIMIT 50', [getTenantId(req)]);
  res.json(rows);
});

router.post('/automations/run-overdue', authenticate, async (req, res) => {
  const tenantId = getTenantId(req);
  const today = new Date().toISOString().slice(0, 10);
  const overdue = await db.query(
    `SELECT id, lead_code, company_name, owner_id FROM crm_leads
     WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE) AND UPPER(stage) NOT IN ('WON','LOST') AND follow_up_date < CURRENT_DATE`,
    [tenantId]
  );

  let triggered = 0;
  for (const l of overdue.rows) {
    const key = `overdue:${l.id}:${today}`;
    const ins = await db.query(
      `INSERT INTO crm_automation_executions (tenant_id, rule_name, idempotency_key, lead_id, status, details)
       VALUES ($1, 'Overdue Follow-Up Reminder', $2, $3, 'Success', $4)
       ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
      [tenantId, key, l.id, `Reminder issued for ${l.lead_code} (${l.company_name})`]
    );
    if (ins.rowCount > 0) {
      triggered++;
      if (l.owner_id) {
        await createNotification({
          userId: l.owner_id,
          category: 'crm',
          title: `Overdue follow-up: ${l.company_name}`,
          message: `${l.lead_code} requires follow-up action`,
          link: `/crm/leads/${l.id}`,
        }).catch(() => {});
      }
    }
  }
  await db.query(`UPDATE crm_automation_rules SET run_count = run_count + $1, last_run_at = CURRENT_TIMESTAMP WHERE tenant_id = $2 AND trigger_event = 'followup_overdue'`, [triggered, tenantId]);
  res.json({ scanned: overdue.rowCount, triggered });
});

// ======================== SCORING RULES ========================
router.get('/scoring-rules', authenticate, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM crm_scoring_rules WHERE tenant_id = $1 LIMIT 1', [getTenantId(req)]);
  res.json(rows[0] || {});
});

router.put('/scoring-rules', authenticate, async (req, res) => {
  const b = req.body || {};
  const { rows } = await db.query(
    `UPDATE crm_scoring_rules
     SET weight_email = COALESCE($1, weight_email),
         weight_phone = COALESCE($2, weight_phone),
         weight_website = COALESCE($3, weight_website),
         weight_requirements = COALESCE($4, weight_requirements),
         weight_deal_value = COALESCE($5, weight_deal_value),
         weight_industry_fit = COALESCE($6, weight_industry_fit),
         updated_at = CURRENT_TIMESTAMP
     WHERE tenant_id = $7 RETURNING *`,
    [b.weight_email, b.weight_phone, b.weight_website, b.weight_requirements, b.weight_deal_value, b.weight_industry_fit, getTenantId(req)]
  );
  res.json(rows[0] || {});
});

router.post('/scoring/recalculate', authenticate, async (req, res) => {
  const tenantId = getTenantId(req);
  const rulesRes = await db.query('SELECT * FROM crm_scoring_rules WHERE tenant_id = $1 LIMIT 1', [tenantId]);
  const r = rulesRes.rows[0] || { weight_email: 15, weight_phone: 10, weight_website: 10, weight_requirements: 20, weight_deal_value: 20, weight_industry_fit: 15 };
  const leadsRes = await db.query('SELECT * FROM crm_leads WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE)', [tenantId]);
  for (const l of leadsRes.rows) {
    let score = 10;
    if (l.business_email) score += Number(r.weight_email || 15);
    if (l.business_phone) score += Number(r.weight_phone || 10);
    if (l.website) score += Number(r.weight_website || 10);
    if (l.service_requirements && l.service_requirements.length > 10) score += Number(r.weight_requirements || 20);
    if (Number(l.deal_value || 0) >= 250000) score += Number(r.weight_deal_value || 20);
    if (/bank|fintech|health|cyber|manufactur|telecom|saas/i.test(l.industry || '')) score += Number(r.weight_industry_fit || 15);
    score = Math.min(100, Math.max(0, score));
    await db.query('UPDATE crm_leads SET lead_score = $1, lead_grade = $2 WHERE id = $3', [score, gradeForScore(score), l.id]);
  }
  res.json({ recalculated: leadsRes.rowCount });
});

// ======================== TEAM PERFORMANCE & TARGETS ========================
router.get('/team-performance', authenticate, async (req, res) => {
  const tenantId = getTenantId(req);
  const [perf, targets] = await Promise.all([
    db.query(
      `SELECT COALESCE(NULLIF(owner_name,''), 'Unassigned') AS salesperson,
              COUNT(*)::int AS total_leads,
              COUNT(*) FILTER (WHERE UPPER(stage) = 'QUALIFIED')::int AS qualified,
              COUNT(*) FILTER (WHERE UPPER(stage) = 'WON')::int AS won_deals,
              COALESCE(SUM(deal_value) FILTER (WHERE UPPER(stage) = 'WON'), 0)::numeric(14,2) AS won_value,
              COALESCE(SUM(deal_value) FILTER (WHERE UPPER(stage) NOT IN ('LOST')), 0)::numeric(14,2) AS pipeline_value
       FROM crm_leads WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE)
       GROUP BY salesperson ORDER BY won_value DESC, pipeline_value DESC`,
      [tenantId]
    ),
    db.query('SELECT * FROM crm_sales_targets WHERE tenant_id = $1 ORDER BY target_month DESC', [tenantId]),
  ]);
  res.json({ leaderboard: perf.rows, targets: targets.rows });
});

router.post('/targets', authenticate, async (req, res) => {
  const { salesperson_name, target_month, revenue_target = 1000000, leads_target = 20, deals_target = 5 } = req.body;
  if (!salesperson_name || !target_month) return res.status(400).json({ error: 'Salesperson and month are required' });
  const { rows } = await db.query(
    `INSERT INTO crm_sales_targets (tenant_id, salesperson_name, target_month, revenue_target, leads_target, deals_target)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (tenant_id, salesperson_name, target_month) DO UPDATE SET revenue_target=EXCLUDED.revenue_target, leads_target=EXCLUDED.leads_target, deals_target=EXCLUDED.deals_target
     RETURNING *`,
    [getTenantId(req), salesperson_name, target_month, Number(revenue_target), Number(leads_target), Number(deals_target)]
  );
  res.status(201).json(rows[0]);
});

// ======================== AI SALES ASSISTANT ========================
router.post('/assistant', authenticate, async (req, res) => {
  const tenantId = getTenantId(req);
  const prompt = String(req.body.prompt || '').trim();
  if (!prompt) return res.status(400).json({ error: 'Prompt is required' });
  const p = prompt.toLowerCase();

  let title = 'CRM Intelligence Summary';
  let summary = '';
  let records = [];

  if (p.includes('overdue') || p.includes('follow')) {
    const r = await db.query(`SELECT id, lead_code, company_name, contact_person, stage, follow_up_date, deal_value FROM crm_leads WHERE tenant_id=$1 AND NOT COALESCE(is_archived,FALSE) AND UPPER(stage) NOT IN ('WON','LOST') AND follow_up_date <= CURRENT_DATE ORDER BY follow_up_date ASC LIMIT 10`, [tenantId]);
    title = 'Leads Requiring Follow-Up';
    summary = `Found ${r.rowCount} lead(s) with follow-ups due today or overdue.`;
    records = r.rows;
  } else if (p.includes('hot') || p.includes('high') || p.includes('top')) {
    const r = await db.query(`SELECT id, lead_code, company_name, industry, city, lead_score, stage, deal_value FROM crm_leads WHERE tenant_id=$1 AND NOT COALESCE(is_archived,FALSE) AND lead_score >= 75 ORDER BY lead_score DESC, deal_value DESC LIMIT 10`, [tenantId]);
    title = 'High-Potential & Hot Leads';
    summary = `Found ${r.rowCount} high-scoring lead(s) (score ≥ 75).`;
    records = r.rows;
  } else if (p.includes('won') || p.includes('closed') || p.includes('revenue')) {
    const r = await db.query(`SELECT id, lead_code, company_name, industry, deal_value, stage FROM crm_leads WHERE tenant_id=$1 AND UPPER(stage)='WON' ORDER BY deal_value DESC LIMIT 10`, [tenantId]);
    const total = r.rows.reduce((a, b) => a + Number(b.deal_value || 0), 0);
    title = 'Won Deals & Revenue';
    summary = `You have ${r.rowCount} won deal(s) totaling ₹${total.toLocaleString('en-IN')}.`;
    records = r.rows;
  } else {
    const r = await db.query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE UPPER(stage)='WON')::int AS won, COALESCE(SUM(deal_value) FILTER (WHERE UPPER(stage) NOT IN ('LOST')),0)::numeric(14,2) AS pipeline FROM crm_leads WHERE tenant_id=$1 AND NOT COALESCE(is_archived,FALSE)`, [tenantId]);
    const row = r.rows[0];
    title = 'Live Pipeline Snapshot';
    summary = `Total active leads: ${row.total} · Won deals: ${row.won} · Pipeline value: ₹${Number(row.pipeline).toLocaleString('en-IN')}. Try asking about "overdue follow-ups", "hot leads", or "won revenue".`;
    const sample = await db.query(`SELECT id, lead_code, company_name, stage, lead_score, deal_value FROM crm_leads WHERE tenant_id=$1 AND NOT COALESCE(is_archived,FALSE) ORDER BY lead_score DESC LIMIT 5`, [tenantId]);
    records = sample.rows;
  }

  await db.query(`INSERT INTO crm_ai_assistant_logs (tenant_id, user_id, prompt, response_summary) VALUES ($1,$2,$3,$4)`, [tenantId, req.user.id, prompt, summary]).catch(() => {});
  res.json({ title, summary, records, generatedAt: new Date().toISOString() });
});

// ======================== INTEGRATION STATUS (Honest) ========================
router.get('/integrations/status', authenticate, async (req, res) => {
  res.json([
    { key: 'smtp_email', name: 'Email (SMTP / Gmail / M365)', status: process.env.SMTP_HOST ? 'configured' : 'awaiting_credentials', requiredEnv: ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'] },
    { key: 'whatsapp_cloud', name: 'WhatsApp Business Cloud API', status: process.env.WHATSAPP_TOKEN ? 'configured' : 'awaiting_credentials', requiredEnv: ['WHATSAPP_TOKEN', 'WHATSAPP_PHONE_ID'] },
    { key: 'google_places', name: 'Google Places Lead API', status: process.env.GOOGLE_PLACES_API_KEY ? 'configured' : 'awaiting_credentials', requiredEnv: ['GOOGLE_PLACES_API_KEY'] },
    { key: 'linkedin_api', name: 'LinkedIn Authorized Research API', status: process.env.LINKEDIN_CLIENT_ID ? 'configured' : 'awaiting_credentials', requiredEnv: ['LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET'] },
    { key: 'public_web_enrichment', name: 'Public Website Metadata Enricher', status: 'operational', requiredEnv: [] },
    { key: 'file_storage', name: 'Document Storage (Local / S3)', status: 'operational', requiredEnv: [] },
  ]);
});

module.exports = router;
