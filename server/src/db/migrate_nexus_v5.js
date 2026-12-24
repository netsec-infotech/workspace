const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { pool } = require('./index');

const MIGRATION_VERSION = '005_nexus_crm_followups_scraper';

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      CREATE TABLE IF NOT EXISTS crm_followups (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        lead_id INT NOT NULL REFERENCES crm_leads(id) ON DELETE CASCADE,
        assigned_to_id INT,
        assigned_to_name VARCHAR(150) NOT NULL,
        followup_type VARCHAR(40) DEFAULT 'Call',
        due_date DATE NOT NULL,
        due_time VARCHAR(20) DEFAULT '11:00',
        notes TEXT DEFAULT '',
        status VARCHAR(30) DEFAULT 'Pending',
        completed_at TIMESTAMP WITH TIME ZONE,
        created_by INT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_crm_followups_lead ON crm_followups (lead_id);
      CREATE INDEX IF NOT EXISTS idx_crm_followups_due ON crm_followups (due_date, status);

      CREATE TABLE IF NOT EXISTS crm_scraper_jobs (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        job_name VARCHAR(180) NOT NULL,
        industry VARCHAR(120) DEFAULT '',
        country VARCHAR(100) DEFAULT 'India',
        city VARCHAR(100) DEFAULT '',
        keywords TEXT DEFAULT '',
        target_urls JSONB DEFAULT '[]'::jsonb,
        status VARCHAR(40) DEFAULT 'Completed',
        leads_found INT DEFAULT 0,
        leads_imported INT DEFAULT 0,
        results JSONB DEFAULT '[]'::jsonb,
        created_by INT,
        created_by_name VARCHAR(150),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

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
