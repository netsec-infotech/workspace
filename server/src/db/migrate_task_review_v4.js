const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { pool } = require('./index');

const MIGRATION_VERSION = '005_task_review_reject_v4';

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      ALTER TABLE tasks
        ADD COLUMN IF NOT EXISTS submission_summary TEXT,
        ADD COLUMN IF NOT EXISTS submission_attachments JSONB DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS rejected_by INT,
        ADD COLUMN IF NOT EXISTS rejected_by_name VARCHAR(150),
        ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
    `);

    await client.query(`
      ALTER TABLE task_review_history
        ADD COLUMN IF NOT EXISTS entry_type VARCHAR(40) DEFAULT 'transition',
        ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT '[]'::jsonb;
    `);

    await client.query(`
      INSERT INTO task_statuses (tenant_id, status_key, label, color, category, position, is_default, is_closed)
      VALUES (1, 'REJECTED', 'Rejected', '#DC4545', 'cancelled', 9, FALSE, TRUE)
      ON CONFLICT (tenant_id, status_key) DO NOTHING;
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
