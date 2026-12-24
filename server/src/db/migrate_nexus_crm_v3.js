const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { pool } = require('./index');

const MIGRATION_VERSION = '003_nexus_crm_v3';

const DEFAULT_STAGES = [
  { key: 'NEW', label: 'New', color: '#64748B', position: 0, is_won: false, is_lost: false },
  { key: 'CONTACTED', label: 'Contacted', color: '#2563EB', position: 1, is_won: false, is_lost: false },
  { key: 'QUALIFIED', label: 'Qualified', color: '#7157DB', position: 2, is_won: false, is_lost: false },
  { key: 'MEETING SCHEDULED', label: 'Meeting Scheduled', color: '#E9A23B', position: 3, is_won: false, is_lost: false },
  { key: 'PROPOSAL SENT', label: 'Proposal Sent', color: '#F97316', position: 4, is_won: false, is_lost: false },
  { key: 'NEGOTIATION', label: 'Negotiation', color: '#2E1A47', position: 5, is_won: false, is_lost: false },
  { key: 'WON', label: 'Won', color: '#10B981', position: 6, is_won: true, is_lost: false },
  { key: 'LOST', label: 'Lost', color: '#DC2626', position: 7, is_won: false, is_lost: true },
];

const CAMPAIGN_TEMPLATES = [
  { name: 'IT Support', industry: 'General Enterprise', keywords: 'managed it support, helpdesk, desktop support', icp_size: '50-500', score_boost: 10 },
  { name: 'NOC Services', industry: 'Telecom & ISP', keywords: '24x7 noc, network monitoring, uptime sla', icp_size: '100-1000', score_boost: 15 },
  { name: 'Network Infrastructure', industry: 'Multi-Branch Enterprise', keywords: 'cisco, fortinet, lan wan, sd-wan, cabling', icp_size: '50-1000', score_boost: 12 },
  { name: 'Cybersecurity', industry: 'BFSI & SaaS', keywords: 'soc, siem, vapt, iso 27001, zero trust', icp_size: '50-2000', score_boost: 20 },
  { name: 'Firewall Management', industry: 'Mid-Market Enterprise', keywords: 'palo alto, fortigate, sophos, perimeter security', icp_size: '25-500', score_boost: 15 },
  { name: 'Managed IT Services', industry: 'SME & Growth', keywords: 'msp, annual maintenance contract, amc it', icp_size: '25-300', score_boost: 12 },
  { name: 'Cloud Services', industry: 'Technology & Retail', keywords: 'aws, azure, cloud migration, backup dr', icp_size: '50-1000', score_boost: 15 },
  { name: 'Hospitality IT', industry: 'Hotels & Resorts', keywords: 'hotel wifi, pms security, guest network', icp_size: '50-500', score_boost: 10 },
  { name: 'Banking IT', industry: 'Banking & FinTech', keywords: 'rbi compliance, pci-dss, core banking security', icp_size: '100-5000', score_boost: 20 },
  { name: 'Manufacturing IT', industry: 'Manufacturing & Industrial', keywords: 'ot security, scada, erp network, plant wifi', icp_size: '100-2000', score_boost: 15 },
];

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      CREATE TABLE IF NOT EXISTS crm_stages (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        stage_key VARCHAR(60) NOT NULL,
        label VARCHAR(80) NOT NULL,
        color VARCHAR(30) DEFAULT '#64748B',
        position INT DEFAULT 0,
        is_won BOOLEAN DEFAULT FALSE,
        is_lost BOOLEAN DEFAULT FALSE,
        UNIQUE(tenant_id, stage_key)
      );

      CREATE TABLE IF NOT EXISTS crm_companies (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        name VARCHAR(200) NOT NULL,
        website VARCHAR(255),
        industry VARCHAR(120),
        company_size VARCHAR(60),
        country VARCHAR(100) DEFAULT 'India',
        city VARCHAR(100),
        phone VARCHAR(60),
        email VARCHAR(150),
        notes TEXT DEFAULT '',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS crm_contacts (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        company_id INT REFERENCES crm_companies(id) ON DELETE SET NULL,
        company_name VARCHAR(200),
        full_name VARCHAR(150) NOT NULL,
        designation VARCHAR(120),
        email VARCHAR(150),
        phone VARCHAR(60),
        linkedin_url VARCHAR(255),
        consent_status VARCHAR(40) DEFAULT 'Legitimate Interest',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS crm_leads (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        lead_code VARCHAR(50) UNIQUE,
        company_name VARCHAR(200) NOT NULL,
        contact_person VARCHAR(150),
        business_email VARCHAR(150),
        business_phone VARCHAR(60),
        website VARCHAR(255),
        country VARCHAR(100) DEFAULT 'India',
        city VARCHAR(100),
        industry VARCHAR(120),
        company_size VARCHAR(60),
        lead_source VARCHAR(100) DEFAULT 'Inbound',
        service_requirements TEXT DEFAULT '',
        owner_id INT,
        owner_name VARCHAR(150),
        lead_score INT DEFAULT 50,
        stage VARCHAR(60) DEFAULT 'NEW',
        deal_value NUMERIC(14, 2) DEFAULT 0,
        follow_up_date DATE,
        consent_status VARCHAR(60) DEFAULT 'Pending Verification',
        provenance VARCHAR(150) DEFAULT 'Manual Entry',
        notes TEXT DEFAULT '',
        tags JSONB DEFAULT '[]'::jsonb,
        attachments JSONB DEFAULT '[]'::jsonb,
        position INT DEFAULT 0,
        is_archived BOOLEAN DEFAULT FALSE,
        created_by INT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_crm_leads_tenant ON crm_leads (tenant_id);
      CREATE INDEX IF NOT EXISTS idx_crm_leads_stage ON crm_leads (stage);
      CREATE INDEX IF NOT EXISTS idx_crm_leads_email ON crm_leads (LOWER(business_email));

      CREATE TABLE IF NOT EXISTS crm_activities (
        id BIGSERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        lead_id INT NOT NULL REFERENCES crm_leads(id) ON DELETE CASCADE,
        user_id INT,
        actor_name VARCHAR(150) NOT NULL,
        activity_type VARCHAR(50) DEFAULT 'note',
        summary TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS crm_campaigns (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        name VARCHAR(150) NOT NULL,
        industry VARCHAR(120),
        target_country VARCHAR(100) DEFAULT 'India',
        target_city VARCHAR(100),
        keywords TEXT DEFAULT '',
        icp_size VARCHAR(60) DEFAULT '50-500',
        status VARCHAR(40) DEFAULT 'Template',
        leads_discovered INT DEFAULT 0,
        score_boost INT DEFAULT 10,
        last_run_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(tenant_id, name)
      );

      CREATE TABLE IF NOT EXISTS crm_suppression_list (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        email_or_domain VARCHAR(200) NOT NULL,
        reason VARCHAR(200) DEFAULT 'Opt-out',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(tenant_id, email_or_domain)
      );
    `);

    for (const s of DEFAULT_STAGES) {
      await client.query(
        `INSERT INTO crm_stages (tenant_id, stage_key, label, color, position, is_won, is_lost)
         VALUES (1, $1, $2, $3, $4, $5, $6)
         ON CONFLICT (tenant_id, stage_key) DO NOTHING`,
        [s.key, s.label, s.color, s.position, s.is_won, s.is_lost]
      );
    }

    for (const c of CAMPAIGN_TEMPLATES) {
      await client.query(
        `INSERT INTO crm_campaigns (tenant_id, name, industry, keywords, icp_size, score_boost, status)
         VALUES (1, $1, $2, $3, $4, $5, 'Template')
         ON CONFLICT (tenant_id, name) DO NOTHING`,
        [c.name, c.industry, c.keywords, c.icp_size, c.score_boost]
      );
    }

    const leadCount = await client.query('SELECT COUNT(*)::int AS cnt FROM crm_leads');
    if (leadCount.rows[0].cnt === 0) {
      const userRes = await client.query('SELECT id, name FROM users ORDER BY id ASC LIMIT 1');
      const owner = userRes.rows[0] || { id: 1, name: 'NetSec Admin' };
      const today = new Date();
      const fmt = (offset) => {
        const d = new Date(today);
        d.setDate(d.getDate() + offset);
        return d.toISOString().slice(0, 10);
      };

      const seedLeads = [
        { code: 'LED-1001', company: 'Apex FinServe Pvt Ltd', contact: 'Rohan Mehta', email: 'rohan.mehta@apexfinserve.example', phone: '+91 98250 11223', city: 'Mumbai', industry: 'Banking & FinTech', size: '250-500', source: 'Website Inbound', req: 'SOC monitoring, ISO 27001 readiness & firewall hardening', score: 92, stage: 'NEGOTIATION', value: 850000, follow: fmt(1) },
        { code: 'LED-1002', company: 'Gujarat MedCare Hospitals', contact: 'Dr. Kavita Shah', email: 'it@gujaratmedcare.example', phone: '+91 98791 44556', city: 'Vadodara', industry: 'Healthcare', size: '500-1000', source: 'Referral', req: 'Network segmentation, ransomware protection & backup DR', score: 84, stage: 'PROPOSAL SENT', value: 620000, follow: fmt(2) },
        { code: 'LED-1003', company: 'Aura Grand Resorts', contact: 'Vikram Desai', email: 'ops@auragrand.example', phone: '+91 98240 88990', city: 'Udaipur', industry: 'Hospitality', size: '100-250', source: 'Google Places Research', req: 'Managed guest Wi-Fi, FortiGate deployment & 24x7 support', score: 71, stage: 'MEETING SCHEDULED', value: 340000, follow: fmt(3) },
        { code: 'LED-1004', company: 'VoltEdge Manufacturing', contact: 'Sandeep Patel', email: 'sandeep@voltedgemfg.example', phone: '+91 97260 33445', city: 'Ahmedabad', industry: 'Manufacturing', size: '500-1000', source: 'LinkedIn Outreach', req: 'OT/IT network security audit & plant Wi-Fi upgrade', score: 78, stage: 'QUALIFIED', value: 520000, follow: fmt(4) },
        { code: 'LED-1005', company: 'NovaCloud Retail Tech', contact: 'Neha Joshi', email: 'neha@novacloud.example', phone: '+91 98980 22110', city: 'Bengaluru', industry: 'SaaS & E-Commerce', size: '50-100', source: 'Website Inbound', req: 'Cloud security posture assessment & VAPT', score: 66, stage: 'CONTACTED', value: 280000, follow: fmt(2) },
        { code: 'LED-1006', company: 'Horizon Logistics Group', contact: 'Arjun Nair', email: 'arjun@horizonlogistics.example', phone: '+91 98450 66778', city: 'Pune', industry: 'Logistics', size: '250-500', source: 'Partner Lead', req: 'Multi-branch SD-WAN & centralized NOC monitoring', score: 88, stage: 'WON', value: 960000, follow: fmt(-2) },
        { code: 'LED-1007', company: 'Zenith EduTech Campus', contact: 'Priya Iyer', email: 'admin@zenithedutech.example', phone: '+91 98111 77889', city: 'Noida', industry: 'Education', size: '100-250', source: 'Campaign Import', req: 'Campus firewall refresh & endpoint security', score: 54, stage: 'NEW', value: 195000, follow: fmt(6) },
      ];

      let pos = 0;
      for (const l of seedLeads) {
        const res = await client.query(
          `INSERT INTO crm_leads (
            tenant_id, lead_code, company_name, contact_person, business_email, business_phone,
            country, city, industry, company_size, lead_source, service_requirements,
            owner_id, owner_name, lead_score, stage, deal_value, follow_up_date,
            consent_status, provenance, position, created_by
          ) VALUES (1,$1,$2,$3,$4,$5,'India',$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'Legitimate Interest','Seeded Verified Sample',$17,$11)
          RETURNING id`,
          [l.code, l.company, l.contact, l.email, l.phone, l.city, l.industry, l.size, l.source, l.req, owner.id, owner.name, l.score, l.stage, l.value, l.follow, pos++]
        );
        await client.query(
          `INSERT INTO crm_activities (tenant_id, lead_id, user_id, actor_name, activity_type, summary)
           VALUES (1, $1, $2, $3, 'created', $4)`,
          [res.rows[0].id, owner.id, owner.name, `Lead ${l.code} added via ${l.source}`]
        );
        await client.query(
          `INSERT INTO crm_companies (tenant_id, name, industry, company_size, country, city, phone, email)
           VALUES (1, $1, $2, $3, 'India', $4, $5, $6)`,
          [l.company, l.industry, l.size, l.city, l.phone, l.email]
        );
        await client.query(
          `INSERT INTO crm_contacts (tenant_id, company_name, full_name, email, phone)
           VALUES (1, $1, $2, $3, $4)`,
          [l.company, l.contact, l.email, l.phone]
        );
      }
      await client.query(
        `INSERT INTO document_sequences (seq_key, current_val)
         VALUES ('lead', 1007)
         ON CONFLICT (seq_key) DO UPDATE SET current_val = GREATEST(document_sequences.current_val, 1007)`
      );
    }

    await client.query(
      `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
      [MIGRATION_VERSION]
    );

    await client.query('COMMIT');
    console.log(`Migration ${MIGRATION_VERSION} completed successfully!`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(`Migration ${MIGRATION_VERSION} failed:`, err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

run();
