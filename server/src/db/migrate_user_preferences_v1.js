const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { pool } = require('./index');

const MIGRATION_VERSION = '004_user_preferences_v1';

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      CREATE TABLE IF NOT EXISTS user_preferences (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        user_id INT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        appearance_mode VARCHAR(20) DEFAULT 'light',
        notify_task_assigned BOOLEAN DEFAULT TRUE,
        notify_task_deadline BOOLEAN DEFAULT TRUE,
        notify_task_review BOOLEAN DEFAULT TRUE,
        notify_task_approval BOOLEAN DEFAULT TRUE,
        notify_general BOOLEAN DEFAULT TRUE,
        language VARCHAR(40) DEFAULT 'English',
        timezone VARCHAR(80) DEFAULT 'Asia/Kolkata',
        date_format VARCHAR(30) DEFAULT 'DD/MM/YYYY',
        default_dashboard VARCHAR(60) DEFAULT '/',
        default_task_view VARCHAR(40) DEFAULT 'list',
        sidebar_collapsed BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_user_preferences_user ON user_preferences (user_id);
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
