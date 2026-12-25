const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { pool } = require('./index');

const MIGRATION_VERSION = '006_task_settings_v5';

const SYSTEM_STATUS_KEYS = [
  'OPEN',
  'TO DO',
  'IN PROGRESS',
  'IN REVIEW',
  'CHANGES REQUESTED',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
];

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      ALTER TABLE task_statuses
        ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '',
        ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
        ADD COLUMN IF NOT EXISTS is_system BOOLEAN DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS created_by INT,
        ADD COLUMN IF NOT EXISTS updated_by INT,
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
    `);

    await client.query(`
      UPDATE task_statuses
      SET is_system = TRUE
      WHERE UPPER(status_key) = ANY($1::text[]);
    `, [SYSTEM_STATUS_KEYS]);

    await client.query(`
      ALTER TABLE task_labels
        ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '',
        ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
        ADD COLUMN IF NOT EXISTS created_by INT,
        ADD COLUMN IF NOT EXISTS updated_by INT,
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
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
