const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { pool } = require('./index');

const MIGRATION_VERSION = '003_task_review_workflow_v3';

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Non-destructively extend tasks table with workflow & optimistic lock fields
    await client.query(`
      ALTER TABLE tasks
        ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS submitted_by INT,
        ADD COLUMN IF NOT EXISTS submitted_by_name VARCHAR(150),
        ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS approved_by INT,
        ADD COLUMN IF NOT EXISTS approved_by_name VARCHAR(150),
        ADD COLUMN IF NOT EXISTS latest_review_comment TEXT,
        ADD COLUMN IF NOT EXISTS review_round INT DEFAULT 0,
        ADD COLUMN IF NOT EXISTS version INT DEFAULT 1;
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_tasks_reviewer ON tasks (reviewer_id);
      CREATE INDEX IF NOT EXISTS idx_tasks_approval_state ON tasks (approval_state);
    `);

    // Immutable review & workflow transition audit history
    await client.query(`
      CREATE TABLE IF NOT EXISTS task_review_history (
        id BIGSERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        task_id INT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        action VARCHAR(60) NOT NULL,
        previous_status VARCHAR(60),
        new_status VARCHAR(60),
        actor_id INT,
        actor_name VARCHAR(150) NOT NULL,
        actor_role VARCHAR(80),
        comment TEXT DEFAULT '',
        round_number INT DEFAULT 0,
        metadata JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_task_review_history_task ON task_review_history (task_id, created_at ASC);
    `);

    // Ensure IN REVIEW and CHANGES REQUESTED exist in task_statuses
    const workflowStatuses = [
      { key: 'IN REVIEW', label: 'In Review', color: '#E9A23B', category: 'active', position: 3, is_default: false, is_closed: false },
      { key: 'CHANGES REQUESTED', label: 'Changes Requested', color: '#DC4545', category: 'active', position: 4, is_default: false, is_closed: false },
    ];
    for (const s of workflowStatuses) {
      await client.query(
        `INSERT INTO task_statuses (tenant_id, status_key, label, color, category, position, is_default, is_closed)
         VALUES (1, $1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (tenant_id, status_key) DO NOTHING`,
        [s.key, s.label, s.color, s.category, s.position, s.is_default, s.is_closed]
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
