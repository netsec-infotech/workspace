const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const { nextSequence } = require('../lib/sequences');
const logger = require('../lib/logger');

function getTenantId(req) {
  return Number(req.user?.tenant_id || 1);
}

function computeLeadScore(lead) {
  let score = 35;
  if (lead.business_email) score += 12;
  if (lead.business_phone) score += 10;
  if (lead.website) score += 8;
  if (lead.service_requirements && String(lead.service_requirements).length > 15) score += 15;
  if (Number(lead.deal_value || 0) >= 500000) score += 12;
  else if (Number(lead.deal_value || 0) >= 200000) score += 7;
  const ind = String(lead.industry || '').toLowerCase();
  if (/bank|fintech|health|cyber|manufactur|telecom|saas/.test(ind)) score += 8;
  return Math.min(100, Math.max(0, score));
}

async function logLeadActivity(tenantId, leadId, user, type, summary) {
  try {
    await db.query(
      `INSERT INTO crm_activities (tenant_id, lead_id, user_id, actor_name, activity_type, summary)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [tenantId, leadId, user?.id || null, user?.name || 'System', type, summary]
    );
  } catch (err) {
    logger.warn('Failed to log CRM activity', { leadId, error: err.message });
  }
}

// GET /api/crm/meta
router.get('/meta', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const [stages, campaigns, summary, companiesCount, contactsCount, suppressionCount] = await Promise.all([
      db.query('SELECT * FROM crm_stages WHERE tenant_id = $1 ORDER BY position ASC', [tenantId]),
      db.query('SELECT * FROM crm_campaigns WHERE tenant_id = $1 ORDER BY id ASC', [tenantId]),
      db.query(
        `SELECT
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE))::int AS total_leads,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) IN ('QUALIFIED','MEETING SCHEDULED','PROPOSAL SENT','NEGOTIATION'))::int AS qualified_leads,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) = 'WON')::int AS won_deals,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) = 'LOST')::int AS lost_deals,
           COALESCE(SUM(deal_value) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) NOT IN ('LOST')), 0)::numeric(14,2) AS pipeline_value,
           COALESCE(SUM(deal_value) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) = 'WON'), 0)::numeric(14,2) AS won_value,
           COUNT(*) FILTER (WHERE NOT COALESCE(is_archived, FALSE) AND UPPER(stage) NOT IN ('WON','LOST') AND follow_up_date <= CURRENT_DATE)::int AS due_followups,
           COALESCE(AVG(lead_score) FILTER (WHERE NOT COALESCE(is_archived, FALSE)), 0)::numeric(5,1) AS avg_score
         FROM crm_leads WHERE tenant_id = $1`,
        [tenantId]
      ),
      db.query('SELECT COUNT(*)::int AS cnt FROM crm_companies WHERE tenant_id = $1', [tenantId]),
      db.query('SELECT COUNT(*)::int AS cnt FROM crm_contacts WHERE tenant_id = $1', [tenantId]),
      db.query('SELECT COUNT(*)::int AS cnt FROM crm_suppression_list WHERE tenant_id = $1', [tenantId]),
    ]);

    res.json({
      stages: stages.rows,
      campaigns: campaigns.rows,
      summary: {
        ...summary.rows[0],
        companies: companiesCount.rows[0].cnt,
        contacts: contactsCount.rows[0].cnt,
        suppressed: suppressionCount.rows[0].cnt,
      },
    });
  } catch (err) {
    logger.error('Error loading CRM meta', { error: err.message });
    res.status(500).json({ error: 'Failed to load CRM metadata' });
  }
});

// GET /api/crm/reports
router.get('/reports', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const [byStage, bySource, byIndustry] = await Promise.all([
      db.query(
        `SELECT stage, COUNT(*)::int AS count, COALESCE(SUM(deal_value), 0)::numeric(14,2) AS value
         FROM crm_leads WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE)
         GROUP BY stage ORDER BY count DESC`,
        [tenantId]
      ),
      db.query(
        `SELECT COALESCE(NULLIF(lead_source, ''), 'Unknown') AS source, COUNT(*)::int AS count,
                COALESCE(SUM(deal_value), 0)::numeric(14,2) AS value
         FROM crm_leads WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE)
         GROUP BY source ORDER BY count DESC`,
        [tenantId]
      ),
      db.query(
        `SELECT COALESCE(NULLIF(industry, ''), 'Other') AS industry, COUNT(*)::int AS count
         FROM crm_leads WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE)
         GROUP BY industry ORDER BY count DESC LIMIT 10`,
        [tenantId]
      ),
    ]);
    res.json({ byStage: byStage.rows, bySource: bySource.rows, byIndustry: byIndustry.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load CRM reports' });
  }
});

// GET /api/crm/leads/export/csv
router.get('/leads/export/csv', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT lead_code, company_name, contact_person, business_email, business_phone, city, country,
              industry, company_size, lead_source, stage, lead_score, deal_value, follow_up_date, consent_status
       FROM crm_leads WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE) ORDER BY created_at DESC`,
      [getTenantId(req)]
    );
    const headers = ['Code', 'Company', 'Contact', 'Email', 'Phone', 'City', 'Country', 'Industry', 'Size', 'Source', 'Stage', 'Score', 'Deal Value', 'Follow-Up', 'Consent'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push([
        r.lead_code, r.company_name, r.contact_person, r.business_email, r.business_phone,
        r.city, r.country, r.industry, r.company_size, r.lead_source, r.stage,
        r.lead_score, r.deal_value, r.follow_up_date ? String(r.follow_up_date).slice(0, 10) : '', r.consent_status,
      ].map(esc).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="netsec-crm-leads.csv"');
    res.send(lines.join('\n'));
  } catch (err) {
    res.status(500).json({ error: 'Failed to export CRM CSV' });
  }
});

// GET /api/crm/leads
router.get('/leads', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const { stage, source, industry, search } = req.query;
    let query = 'SELECT * FROM crm_leads WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE)';
    const params = [tenantId];

    if (stage && stage !== 'All') {
      params.push(String(stage).toUpperCase());
      query += ` AND UPPER(stage) = $${params.length}`;
    }
    if (source && source !== 'All') {
      params.push(source);
      query += ` AND lead_source = $${params.length}`;
    }
    if (industry && industry !== 'All') {
      params.push(industry);
      query += ` AND industry = $${params.length}`;
    }
    if (search) {
      params.push(`%${search}%`);
      query += ` AND (company_name ILIKE $${params.length} OR contact_person ILIKE $${params.length} OR business_email ILIKE $${params.length} OR lead_code ILIKE $${params.length} OR city ILIKE $${params.length})`;
    }
    query += ' ORDER BY position ASC, created_at DESC';
    const { rows } = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching leads', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch leads' });
  }
});

// GET /api/crm/leads/:id
router.get('/leads/:id', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const { rows } = await db.query('SELECT * FROM crm_leads WHERE id = $1 AND tenant_id = $2', [req.params.id, tenantId]);
    if (!rows.length) return res.status(404).json({ error: 'Lead not found' });
    const acts = await db.query('SELECT * FROM crm_activities WHERE lead_id = $1 ORDER BY created_at DESC LIMIT 50', [req.params.id]);
    res.json({ ...rows[0], activities: acts.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch lead' });
  }
});

// POST /api/crm/leads
router.post('/leads', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const b = req.body || {};
    if (!b.company_name || !String(b.company_name).trim()) {
      return res.status(400).json({ error: 'Company name is required' });
    }

    // Suppression check
    if (b.business_email) {
      const email = String(b.business_email).trim().toLowerCase();
      const domain = email.split('@')[1] || '';
      const sup = await db.query(
        'SELECT 1 FROM crm_suppression_list WHERE tenant_id = $1 AND LOWER(email_or_domain) IN ($2, $3)',
        [tenantId, email, domain]
      );
      if (sup.rowCount > 0) {
        return res.status(409).json({ error: 'Contact email/domain is on the suppression list' });
      }
    }

    const seq = await nextSequence('lead');
    const leadCode = `LED-${String(seq).padStart(4, '0')}`;
    const score = b.lead_score !== undefined ? Number(b.lead_score) : computeLeadScore(b);

    const { rows } = await db.query(
      `INSERT INTO crm_leads (
        tenant_id, lead_code, company_name, contact_person, business_email, business_phone,
        website, country, city, industry, company_size, lead_source, service_requirements,
        owner_id, owner_name, lead_score, stage, deal_value, follow_up_date,
        consent_status, provenance, notes, tags, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23::jsonb,$24)
      RETURNING *`,
      [
        tenantId, leadCode, String(b.company_name).trim(), b.contact_person || '',
        b.business_email || '', b.business_phone || '', b.website || '',
        b.country || 'India', b.city || '', b.industry || '', b.company_size || '',
        b.lead_source || 'Manual Entry', b.service_requirements || '',
        req.user.id, b.owner_name || req.user.name, score,
        String(b.stage || 'NEW').toUpperCase(), Number(b.deal_value || 0),
        b.follow_up_date || null, b.consent_status || 'Legitimate Interest',
        b.provenance || 'Manual Entry', b.notes || '', JSON.stringify(b.tags || []), req.user.id,
      ]
    );
    await logLeadActivity(tenantId, rows[0].id, req.user, 'created', `Created lead ${leadCode} (Score: ${score})`);
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating lead', { error: err.message });
    res.status(500).json({ error: 'Failed to create lead' });
  }
});

// PUT /api/crm/leads/:id
router.put('/leads/:id', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const b = req.body || {};
    const prevRes = await db.query('SELECT * FROM crm_leads WHERE id = $1 AND tenant_id = $2', [req.params.id, tenantId]);
    if (!prevRes.rows.length) return res.status(404).json({ error: 'Lead not found' });
    const prev = prevRes.rows[0];

    const { rows } = await db.query(
      `UPDATE crm_leads
       SET company_name = COALESCE($1, company_name),
           contact_person = COALESCE($2, contact_person),
           business_email = COALESCE($3, business_email),
           business_phone = COALESCE($4, business_phone),
           website = COALESCE($5, website),
           city = COALESCE($6, city),
           country = COALESCE($7, country),
           industry = COALESCE($8, industry),
           company_size = COALESCE($9, company_size),
           lead_source = COALESCE($10, lead_source),
           service_requirements = COALESCE($11, service_requirements),
           lead_score = COALESCE($12, lead_score),
           stage = COALESCE($13, stage),
           deal_value = COALESCE($14, deal_value),
           follow_up_date = CASE WHEN $15::boolean THEN $16::date ELSE follow_up_date END,
           consent_status = COALESCE($17, consent_status),
           notes = COALESCE($18, notes),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $19 AND tenant_id = $20
       RETURNING *`,
      [
        b.company_name ?? null, b.contact_person ?? null, b.business_email ?? null,
        b.business_phone ?? null, b.website ?? null, b.city ?? null, b.country ?? null,
        b.industry ?? null, b.company_size ?? null, b.lead_source ?? null,
        b.service_requirements ?? null, b.lead_score !== undefined ? Number(b.lead_score) : null,
        b.stage ? String(b.stage).toUpperCase() : null,
        b.deal_value !== undefined ? Number(b.deal_value) : null,
        b.follow_up_date !== undefined, b.follow_up_date || null,
        b.consent_status ?? null, b.notes ?? null, req.params.id, tenantId,
      ]
    );
    if (b.stage && String(b.stage).toUpperCase() !== String(prev.stage).toUpperCase()) {
      await logLeadActivity(tenantId, req.params.id, req.user, 'stage_changed', `Moved from ${prev.stage} to ${String(b.stage).toUpperCase()}`);
    }
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update lead' });
  }
});

// PATCH /api/crm/leads/:id/stage (Kanban drag-and-drop)
router.patch('/leads/:id/stage', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const stage = String(req.body.stage || 'NEW').toUpperCase();
    const { rows } = await db.query(
      `UPDATE crm_leads SET stage = $1, position = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3 AND tenant_id = $4 RETURNING *`,
      [stage, Number(req.body.position || 0), req.params.id, tenantId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Lead not found' });
    await logLeadActivity(tenantId, req.params.id, req.user, 'stage_changed', `Moved lead to ${stage}`);
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to move lead stage' });
  }
});

// POST /api/crm/leads/:id/activities
router.post('/leads/:id/activities', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const { activity_type = 'note', summary } = req.body;
    if (!summary || !String(summary).trim()) return res.status(400).json({ error: 'Activity summary is required' });
    const { rows } = await db.query(
      `INSERT INTO crm_activities (tenant_id, lead_id, user_id, actor_name, activity_type, summary)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [tenantId, req.params.id, req.user.id, req.user.name, activity_type, String(summary).trim()]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to add activity' });
  }
});

// POST /api/crm/leads/:id/ai-draft — structured human-approval outreach draft
router.post('/leads/:id/ai-draft', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const { rows } = await db.query('SELECT * FROM crm_leads WHERE id = $1 AND tenant_id = $2', [req.params.id, tenantId]);
    if (!rows.length) return res.status(404).json({ error: 'Lead not found' });
    const l = rows[0];
    const firstName = (l.contact_person || 'Team').split(' ')[0];
    const reqText = l.service_requirements || 'managed IT & cybersecurity services';

    const emailSubject = `Strengthening ${l.company_name}'s IT & Security Posture`;
    const emailBody = `Hi ${firstName},\n\nI noticed ${l.company_name} operates in ${l.industry || 'your sector'}${l.city ? ` (${l.city})` : ''}. At NetSec Global Security, we help organizations streamline ${reqText} with 24x7 monitoring, SLA-backed response, and zero-trust best practices.\n\nWould you be open to a quick 15-minute discovery call next week to review your current priorities?\n\nBest regards,\n${req.user.name}\nNetSec Global Security`;

    const whatsappDraft = `Hi ${firstName}, this is ${req.user.name} from NetSec Global Security. Reaching out regarding ${reqText} for ${l.company_name}. Would a brief 15-min call this week work to share a tailored assessment?`;

    await logLeadActivity(tenantId, l.id, req.user, 'ai_draft', 'Generated AI outreach draft (awaiting human approval)');

    res.json({
      requiresApproval: true,
      leadScore: l.lead_score,
      sentiment: l.lead_score >= 75 ? 'High Intent / Strong ICP Match' : 'Moderate Fit — Needs Qualification',
      email: { subject: emailSubject, body: emailBody },
      whatsapp: { message: whatsappDraft },
      nextBestAction: l.stage === 'NEW' ? 'Send intro email & schedule discovery call' : 'Share tailored proposal & follow up in 48h',
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to generate AI outreach draft' });
  }
});

// POST /api/crm/leads/bulk-import — with duplicate detection & suppression enforcement
router.post('/leads/bulk-import', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const items = Array.isArray(req.body.leads) ? req.body.leads : [];
    if (!items.length) return res.status(400).json({ error: 'No leads supplied' });

    let imported = 0;
    let skippedDuplicate = 0;
    let skippedSuppressed = 0;

    for (const item of items) {
      if (!item.company_name) continue;
      const email = item.business_email ? String(item.business_email).trim().toLowerCase() : '';
      if (email) {
        const domain = email.split('@')[1] || '';
        const sup = await db.query(
          'SELECT 1 FROM crm_suppression_list WHERE tenant_id = $1 AND LOWER(email_or_domain) IN ($2, $3)',
          [tenantId, email, domain]
        );
        if (sup.rowCount > 0) { skippedSuppressed++; continue; }

        const dup = await db.query(
          'SELECT 1 FROM crm_leads WHERE tenant_id = $1 AND LOWER(business_email) = $2 AND NOT COALESCE(is_archived, FALSE)',
          [tenantId, email]
        );
        if (dup.rowCount > 0) { skippedDuplicate++; continue; }
      }

      const seq = await nextSequence('lead');
      const leadCode = `LED-${String(seq).padStart(4, '0')}`;
      const score = computeLeadScore(item);
      await db.query(
        `INSERT INTO crm_leads (
          tenant_id, lead_code, company_name, contact_person, business_email, business_phone,
          city, country, industry, company_size, lead_source, service_requirements,
          owner_id, owner_name, lead_score, stage, deal_value, consent_status, provenance, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'NEW',$16,'Pending Verification','Bulk Import',$13)`,
        [
          tenantId, leadCode, String(item.company_name).trim(), item.contact_person || '',
          email, item.business_phone || '', item.city || '', item.country || 'India',
          item.industry || '', item.company_size || '', item.lead_source || 'Bulk Import',
          item.service_requirements || '', req.user.id, req.user.name, score, Number(item.deal_value || 0),
        ]
      );
      imported++;
    }

    res.json({ imported, skippedDuplicate, skippedSuppressed });
  } catch (err) {
    logger.error('Bulk lead import failed', { error: err.message });
    res.status(500).json({ error: 'Bulk import failed' });
  }
});

// DELETE /api/crm/leads/:id
router.delete('/leads/:id', authenticate, async (req, res) => {
  try {
    await db.query('DELETE FROM crm_leads WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete lead' });
  }
});

// Companies
router.get('/companies', authenticate, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM crm_companies WHERE tenant_id = $1 ORDER BY created_at DESC', [getTenantId(req)]);
  res.json(rows);
});

router.post('/companies', authenticate, async (req, res) => {
  const { name, industry = '', company_size = '', city = '', country = 'India', email = '', phone = '', website = '' } = req.body;
  if (!name) return res.status(400).json({ error: 'Company name required' });
  const { rows } = await db.query(
    `INSERT INTO crm_companies (tenant_id, name, industry, company_size, city, country, email, phone, website)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [getTenantId(req), name, industry, company_size, city, country, email, phone, website]
  );
  res.status(201).json(rows[0]);
});

// Contacts
router.get('/contacts', authenticate, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM crm_contacts WHERE tenant_id = $1 ORDER BY created_at DESC', [getTenantId(req)]);
  res.json(rows);
});

// Campaigns
router.post('/campaigns', authenticate, async (req, res) => {
  try {
    const { name, industry = '', target_city = '', target_country = 'India', keywords = '', icp_size = '50-500' } = req.body;
    if (!name) return res.status(400).json({ error: 'Campaign name required' });
    const { rows } = await db.query(
      `INSERT INTO crm_campaigns (tenant_id, name, industry, target_city, target_country, keywords, icp_size, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'Active')
       ON CONFLICT (tenant_id, name) DO UPDATE SET industry = EXCLUDED.industry, keywords = EXCLUDED.keywords, status = 'Active'
       RETURNING *`,
      [getTenantId(req), name, industry, target_city, target_country, keywords, icp_size]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save campaign' });
  }
});

router.delete('/campaigns/:id', authenticate, async (req, res) => {
  try {
    await db.query('DELETE FROM crm_campaigns WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete campaign' });
  }
});

router.post('/campaigns/:id/launch', authenticate, async (req, res) => {
  try {
    const { rows } = await db.query(
      `UPDATE crm_campaigns SET status = 'Ready (API Connector Required)', last_run_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND tenant_id = $2 RETURNING *`,
      [req.params.id, getTenantId(req)]
    );
    if (!rows.length) return res.status(404).json({ error: 'Campaign not found' });
    res.json({
      campaign: rows[0],
      message: 'Campaign configured. Connect authorized Google Places or LinkedIn API credentials in Integrations to enable live prospect discovery.',
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to launch campaign' });
  }
});

// Suppression list
router.get('/suppression', authenticate, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM crm_suppression_list WHERE tenant_id = $1 ORDER BY created_at DESC', [getTenantId(req)]);
  res.json(rows);
});

router.post('/suppression', authenticate, async (req, res) => {
  const { email_or_domain, reason = 'Opt-out' } = req.body;
  if (!email_or_domain) return res.status(400).json({ error: 'Email or domain is required' });
  const { rows } = await db.query(
    `INSERT INTO crm_suppression_list (tenant_id, email_or_domain, reason)
     VALUES ($1,$2,$3) ON CONFLICT (tenant_id, email_or_domain) DO NOTHING RETURNING *`,
    [getTenantId(req), String(email_or_domain).trim().toLowerCase(), reason]
  );
  res.status(201).json(rows[0] || { message: 'Already suppressed' });
});

router.delete('/suppression/:id', authenticate, async (req, res) => {
  await db.query('DELETE FROM crm_suppression_list WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
  res.json({ success: true });
});

// ======================== BULK DELETE ========================
router.post('/leads/bulk-delete', authenticate, async (req, res) => {
  try {
    const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
    if (!ids.length) return res.status(400).json({ error: 'No IDs provided' });
    const result = await db.query('DELETE FROM crm_leads WHERE id = ANY($1::int[]) AND tenant_id = $2', [ids, getTenantId(req)]);
    res.json({ deleted: result.rowCount || 0 });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete leads' });
  }
});

router.post('/companies/bulk-delete', authenticate, async (req, res) => {
  try {
    const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
    if (!ids.length) return res.status(400).json({ error: 'No IDs provided' });
    const result = await db.query('DELETE FROM crm_companies WHERE id = ANY($1::int[]) AND tenant_id = $2', [ids, getTenantId(req)]);
    res.json({ deleted: result.rowCount || 0 });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete companies' });
  }
});

router.delete('/companies/:id', authenticate, async (req, res) => {
  await db.query('DELETE FROM crm_companies WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
  res.json({ success: true });
});

router.post('/contacts/bulk-delete', authenticate, async (req, res) => {
  try {
    const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
    if (!ids.length) return res.status(400).json({ error: 'No IDs provided' });
    const result = await db.query('DELETE FROM crm_contacts WHERE id = ANY($1::int[]) AND tenant_id = $2', [ids, getTenantId(req)]);
    res.json({ deleted: result.rowCount || 0 });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete contacts' });
  }
});

// ======================== TEAM FOLLOW-UPS ========================
router.get('/leads/:id/followups', authenticate, async (req, res) => {
  const { rows } = await db.query(
    'SELECT * FROM crm_followups WHERE lead_id = $1 AND tenant_id = $2 ORDER BY due_date ASC, due_time ASC',
    [req.params.id, getTenantId(req)]
  );
  res.json(rows);
});

router.post('/leads/:id/followups', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const { assigned_to_id = null, assigned_to_name, followup_type = 'Call', due_date, due_time = '11:00', notes = '' } = req.body;
    if (!due_date) return res.status(400).json({ error: 'Follow-up date is required' });
    const assigneeName = assigned_to_name || req.user.name;
    const { rows } = await db.query(
      `INSERT INTO crm_followups (tenant_id, lead_id, assigned_to_id, assigned_to_name, followup_type, due_date, due_time, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [tenantId, req.params.id, assigned_to_id || req.user.id, assigneeName, followup_type, due_date, due_time, notes, req.user.id]
    );
    await db.query('UPDATE crm_leads SET follow_up_date = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND tenant_id = $3', [due_date, req.params.id, tenantId]);
    await logLeadActivity(tenantId, req.params.id, req.user, 'followup_scheduled', `Scheduled ${followup_type} follow-up with ${assigneeName} for ${due_date} ${due_time}`);
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating follow-up', { error: err.message });
    res.status(500).json({ error: 'Failed to schedule follow-up' });
  }
});

router.patch('/followups/:id', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const status = req.body.status || 'Completed';
    const { rows } = await db.query(
      `UPDATE crm_followups
       SET status = $1,
           completed_at = CASE WHEN $1 = 'Completed' THEN CURRENT_TIMESTAMP ELSE NULL END
       WHERE id = $2 AND tenant_id = $3 RETURNING *`,
      [status, req.params.id, tenantId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Follow-up not found' });
    await logLeadActivity(tenantId, rows[0].lead_id, req.user, 'followup_updated', `Marked ${rows[0].followup_type} follow-up as ${status}`);
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update follow-up' });
  }
});

router.delete('/followups/:id', authenticate, async (req, res) => {
  await db.query('DELETE FROM crm_followups WHERE id = $1 AND tenant_id = $2', [req.params.id, getTenantId(req)]);
  res.json({ success: true });
});

// ======================== AI LEAD SCRAPER & ENRICHMENT ========================
router.get('/scraper/jobs', authenticate, async (req, res) => {
  const { rows } = await db.query(
    'SELECT id, job_name, industry, country, city, keywords, status, leads_found, leads_imported, results, created_by_name, created_at FROM crm_scraper_jobs WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 30',
    [getTenantId(req)]
  );
  res.json(rows);
});

router.post('/scraper/run', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const {
      job_name,
      industry = 'Cybersecurity',
      country = 'India',
      city = '',
      keywords = '',
      target_urls = [],
    } = req.body || {};

    const cleanUrls = (Array.isArray(target_urls) ? target_urls : String(target_urls || '').split(/\r?\n|,/))
      .map((u) => String(u).trim())
      .filter((u) => u && /^https?:\/\//i.test(u) || (u && /^[a-z0-9.-]+\.[a-z]{2,}/i.test(u)))
      .slice(0, 15);

    const results = [];

    // Safely inspect ONLY user-provided public URLs (respects timeouts, no auth/CAPTCHA bypass)
    for (const rawUrl of cleanUrls) {
      const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
      let hostname = rawUrl;
      try { hostname = new URL(url).hostname.replace(/^www\./, ''); } catch {}
      const inferredCompany = hostname.split('.')[0].replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

      let title = '';
      let email = '';
      let phone = '';
      let description = '';
      let fetchStatus = 'enriched';

      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const resp = await fetch(url, {
          signal: controller.signal,
          headers: { 'User-Agent': 'NetSecWorkspaceLeadResearchBot/1.0 (+https://netsecinfotech.com)' },
        });
        clearTimeout(timer);
        if (resp.ok) {
          const html = (await resp.text()).slice(0, 150000);
          const titleMatch = html.match(/<title[^>]*>([^<]{2,120})<\/title>/i);
          if (titleMatch) title = titleMatch[1].replace(/\s+/g, ' ').trim();
          const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{5,220})["']/i);
          if (descMatch) description = descMatch[1].trim();
          const mailMatch = html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
          if (mailMatch && !/png|jpg|svg|webp|sentry|example/i.test(mailMatch[0])) email = mailMatch[0].toLowerCase();
          const telMatch = html.match(/tel:([+\d][\d\s-]{6,18})/i);
          if (telMatch) phone = telMatch[1].trim();
        } else {
          fetchStatus = `http_${resp.status}`;
        }
      } catch (e) {
        fetchStatus = 'unreachable';
      }

      const candidate = {
        company_name: title ? title.split(/[|\-–—]/)[0].trim().slice(0, 100) : inferredCompany,
        website: url,
        business_email: email,
        business_phone: phone,
        city: city || '',
        country: country || 'India',
        industry,
        service_requirements: keywords || description.slice(0, 140),
        lead_source: 'AI Web Scraper',
        provenance: `Public Website Metadata (${fetchStatus})`,
        deal_value: 250000,
      };
      candidate.lead_score = computeLeadScore(candidate);
      results.push(candidate);
    }

    // Fallback / supplemental internal discovery when no URLs provided:
    // match existing crm_companies & clients by industry/city/keywords so the user always gets real DB results
    if (results.length === 0) {
      const kwPattern = `%${String(city || industry || '').trim()}%`;
      const [compRes, clientRes] = await Promise.all([
        db.query(
          `SELECT name, website, email, phone, city, country, industry
           FROM crm_companies
           WHERE tenant_id = $1 AND ($2 = '%%' OR industry ILIKE $2 OR city ILIKE $2 OR name ILIKE $2)
           LIMIT 10`,
          [tenantId, kwPattern]
        ),
        db.query(
          `SELECT company AS name, email, phone, address AS city
           FROM clients
           LIMIT 5`
        ),
      ]);

      const seen = new Set();
      for (const row of [...compRes.rows, ...clientRes.rows]) {
        const key = String(row.email || row.name || '').toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const candidate = {
          company_name: row.name,
          website: row.website || '',
          business_email: row.email || '',
          business_phone: row.phone || '',
          city: row.city || city || '',
          country: row.country || country || 'India',
          industry: row.industry || industry,
          service_requirements: keywords || `${industry} consultation`,
          lead_source: 'AI Lead Engine',
          provenance: 'Internal Database Match (Provide public URLs for live web enrichment)',
          deal_value: 250000,
        };
        candidate.lead_score = computeLeadScore(candidate);
        results.push(candidate);
      }
    }

    const name = job_name || `${industry} — ${city || country}`;
    const { rows } = await db.query(
      `INSERT INTO crm_scraper_jobs (tenant_id, job_name, industry, country, city, keywords, target_urls, status, leads_found, leads_imported, results, created_by, created_by_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,0,$10::jsonb,$11,$12)
       RETURNING *`,
      [
        tenantId, name, industry, country, city, keywords,
        JSON.stringify(cleanUrls),
        results.length > 0 ? 'Completed' : 'Completed (0 matches)',
        results.length, JSON.stringify(results), req.user.id, req.user.name,
      ]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Scraper run error', { error: err.message });
    res.status(500).json({ error: 'Failed to run scraper job' });
  }
});

router.post('/scraper/jobs/:id/import', authenticate, async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const jobRes = await db.query('SELECT * FROM crm_scraper_jobs WHERE id = $1 AND tenant_id = $2', [req.params.id, tenantId]);
    if (!jobRes.rows.length) return res.status(404).json({ error: 'Job not found' });
    const job = jobRes.rows[0];
    const items = Array.isArray(req.body.items) && req.body.items.length ? req.body.items : (job.results || []);

    let imported = 0;
    let skipped = 0;
    for (const item of items) {
      if (!item.company_name) continue;
      const email = item.business_email ? String(item.business_email).trim().toLowerCase() : '';
      if (email) {
        const domain = email.split('@')[1] || '';
        const sup = await db.query('SELECT 1 FROM crm_suppression_list WHERE tenant_id = $1 AND LOWER(email_or_domain) IN ($2,$3)', [tenantId, email, domain]);
        if (sup.rowCount > 0) { skipped++; continue; }
        const dup = await db.query('SELECT 1 FROM crm_leads WHERE tenant_id = $1 AND LOWER(business_email) = $2 AND NOT COALESCE(is_archived, FALSE)', [tenantId, email]);
        if (dup.rowCount > 0) { skipped++; continue; }
      }
      const seq = await nextSequence('lead');
      const leadCode = `LED-${String(seq).padStart(4, '0')}`;
      const score = computeLeadScore(item);
      await db.query(
        `INSERT INTO crm_leads (
          tenant_id, lead_code, company_name, website, business_email, business_phone,
          country, city, industry, lead_source, service_requirements, owner_id, owner_name,
          lead_score, stage, deal_value, consent_status, provenance, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'AI Web Scraper',$10,$11,$12,$13,'NEW',$14,'Pending Verification',$15,$11)`,
        [
          tenantId, leadCode, item.company_name, item.website || '', email, item.business_phone || '',
          item.country || 'India', item.city || '', item.industry || job.industry || '',
          item.service_requirements || job.keywords || '', req.user.id, req.user.name,
          score, Number(item.deal_value || 250000), item.provenance || 'Public Website Metadata',
        ]
      );
      imported++;
    }

    await db.query('UPDATE crm_scraper_jobs SET leads_imported = leads_imported + $1 WHERE id = $2', [imported, job.id]);
    res.json({ imported, skipped });
  } catch (err) {
    res.status(500).json({ error: 'Failed to import scraper results' });
  }
});

module.exports = router;
