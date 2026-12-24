const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { pool } = require('./index');

const MIGRATION_VERSION = '007_release_2_crm';

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Extend crm_leads strictly additively
    await client.query(`
      ALTER TABLE crm_leads
        ADD COLUMN IF NOT EXISTS lead_grade VARCHAR(24) DEFAULT 'MEDIUM',
        ADD COLUMN IF NOT EXISTS expected_close_date DATE,
        ADD COLUMN IF NOT EXISTS probability INT DEFAULT 25,
        ADD COLUMN IF NOT EXISTS lost_reason TEXT;
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS crm_scoring_rules (
        id SERIAL PRIMARY KEY,
        tenant_id INT UNIQUE DEFAULT 1,
        weight_email INT DEFAULT 15,
        weight_phone INT DEFAULT 10,
        weight_website INT DEFAULT 10,
        weight_requirements INT DEFAULT 20,
        weight_deal_value INT DEFAULT 20,
        weight_industry_fit INT DEFAULT 15,
        weight_engagement INT DEFAULT 10,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS crm_meetings (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        lead_id INT REFERENCES crm_leads(id) ON DELETE SET NULL,
        company_name VARCHAR(200),
        title VARCHAR(220) NOT NULL,
        meeting_type VARCHAR(40) DEFAULT 'Video Call',
        scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
        duration_minutes INT DEFAULT 30,
        location_or_link VARCHAR(255) DEFAULT '',
        attendees JSONB DEFAULT '[]'::jsonb,
        owner_id INT,
        owner_name VARCHAR(150),
        status VARCHAR(30) DEFAULT 'Scheduled',
        notes TEXT DEFAULT '',
        outcome TEXT DEFAULT '',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS crm_quotations (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        quote_no VARCHAR(60) UNIQUE NOT NULL,
        lead_id INT REFERENCES crm_leads(id) ON DELETE SET NULL,
        company_name VARCHAR(200) NOT NULL,
        contact_name VARCHAR(150) DEFAULT '',
        quote_date DATE DEFAULT CURRENT_DATE,
        valid_until DATE,
        items JSONB DEFAULT '[]'::jsonb,
        subtotal NUMERIC(14, 2) DEFAULT 0,
        discount NUMERIC(14, 2) DEFAULT 0,
        tax_rate NUMERIC(5, 2) DEFAULT 18,
        tax_amount NUMERIC(14, 2) DEFAULT 0,
        total_amount NUMERIC(14, 2) DEFAULT 0,
        payment_terms VARCHAR(200) DEFAULT '50% advance, 50% on delivery',
        notes TEXT DEFAULT '',
        status VARCHAR(30) DEFAULT 'Draft',
        created_by INT,
        created_by_name VARCHAR(150),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS crm_automation_rules (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        name VARCHAR(160) NOT NULL,
        trigger_event VARCHAR(80) NOT NULL,
        condition_field VARCHAR(80) DEFAULT '',
        condition_operator VARCHAR(20) DEFAULT '',
        condition_value VARCHAR(120) DEFAULT '',
        action_type VARCHAR(80) NOT NULL,
        action_config JSONB DEFAULT '{}'::jsonb,
        is_active BOOLEAN DEFAULT TRUE,
        run_count INT DEFAULT 0,
        last_run_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS crm_automation_executions (
        id BIGSERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        rule_id INT REFERENCES crm_automation_rules(id) ON DELETE SET NULL,
        rule_name VARCHAR(160),
        idempotency_key VARCHAR(180) UNIQUE,
        lead_id INT,
        status VARCHAR(30) DEFAULT 'Success',
        details TEXT DEFAULT '',
        executed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS crm_sales_targets (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        user_id INT,
        salesperson_name VARCHAR(150) NOT NULL,
        target_month VARCHAR(20) NOT NULL,
        revenue_target NUMERIC(14, 2) DEFAULT 1000000,
        leads_target INT DEFAULT 20,
        deals_target INT DEFAULT 5,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(tenant_id, salesperson_name, target_month)
      );

      CREATE TABLE IF NOT EXISTS crm_ai_assistant_logs (
        id BIGSERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        user_id INT,
        prompt TEXT NOT NULL,
        response_summary TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await client.query(`INSERT INTO crm_scoring_rules (tenant_id) VALUES (1) ON CONFLICT (tenant_id) DO NOTHING`);

    // Backfill lead_grade accurately from lead_score
    await client.query(`
      UPDATE crm_leads
      SET lead_grade = CASE
        WHEN lead_score >= 90 THEN 'HOT'
        WHEN lead_score >= 75 THEN 'HIGH POTENTIAL'
        WHEN lead_score >= 50 THEN 'MEDIUM'
        WHEN lead_score >= 25 THEN 'LOW'
        ELSE 'UNQUALIFIED'
      END
      WHERE lead_grade IS NULL OR lead_grade = 'MEDIUM';
    `);

    // Seed starter automation rules only if empty
    const autoCnt = await client.query('SELECT COUNT(*)::int AS cnt FROM crm_automation_rules');
    if (autoCnt.rows[0].cnt === 0) {
      await client.query(`
        INSERT INTO crm_automation_rules (tenant_id, name, trigger_event, condition_field, condition_operator, condition_value, action_type, action_config, is_active)
        VALUES
          (1, 'Hot Lead Immediate Alert', 'lead_created', 'lead_score', '>=', '85', 'create_notification', '{"message":"High-score lead requires immediate outreach"}'::jsonb, TRUE),
          (1, 'Overdue Follow-Up Reminder', 'followup_overdue', '', '', '', 'create_notification', '{"message":"Overdue CRM follow-up detected"}'::jsonb, TRUE),
          (1, 'Qualified Deal Task Creation', 'stage_changed', 'stage', '=', 'QUALIFIED', 'create_task', '{"priority":"HIGH","title":"Prepare discovery proposal"}'::jsonb, TRUE);
      `);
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
