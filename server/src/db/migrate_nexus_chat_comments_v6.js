const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { pool } = require('./index');

const MIGRATION_VERSION = '006_nexus_chat_comments_v6';

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Enhance task_comments with attachments & mentions
    await client.query(`
      ALTER TABLE task_comments
        ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS mentions JSONB DEFAULT '[]'::jsonb;
    `);

    // Ensure chat_channels & chat_messages have rich metadata
    await client.query(`
      ALTER TABLE chat_channels
        ADD COLUMN IF NOT EXISTS code VARCHAR(20) DEFAULT 'GRP',
        ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '',
        ADD COLUMN IF NOT EXISTS department VARCHAR(100) DEFAULT 'General',
        ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS icon_color VARCHAR(30) DEFAULT '#2563EB',
        ADD COLUMN IF NOT EXISTS created_by_name VARCHAR(150) DEFAULT 'NetSec Admin',
        ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

      ALTER TABLE chat_messages
        ADD COLUMN IF NOT EXISTS file_name VARCHAR(255),
        ADD COLUMN IF NOT EXISTS file_size VARCHAR(40),
        ADD COLUMN IF NOT EXISTS file_mime VARCHAR(120),
        ADD COLUMN IF NOT EXISTS mentions JSONB DEFAULT '[]'::jsonb;
    `);

    // Seed starter internal channels ONLY if empty
    const chCount = await client.query('SELECT COUNT(*)::int AS cnt FROM chat_channels');
    if (chCount.rows[0].cnt === 0) {
      const userRes = await client.query('SELECT id, name FROM users ORDER BY id ASC LIMIT 2');
      const u1 = userRes.rows[0] || { id: 1, name: 'NetSec Admin' };
      const u2 = userRes.rows[1] || u1;
      const memberIds = [...new Set([u1.id, u2.id])];

      const starterChannels = [
        { name: 'Development Team', type: 'group', code: 'DEV', dept: 'Engineering', color: '#7157DB', desc: 'Backend APIs, frontend screens, database migrations & releases.', tags: ['API', 'Next.js', 'PostgreSQL'] },
        { name: 'Design Team', type: 'group', code: 'DSN', dept: 'Design', color: '#F97316', desc: 'UI/UX product design, NEXUS design system & component reviews.', tags: ['UI/UX', 'NEXUS', 'Design'] },
        { name: 'SOC & Security Ops', type: 'group', code: 'SOC', dept: 'Cybersecurity', color: '#10B981', desc: 'Security alerts, incident triage, firewall changes & audits.', tags: ['SIEM', 'SOC', 'Firewall'] },
        { name: 'General', type: 'group', code: 'GEN', dept: 'Company', color: '#2563EB', desc: 'Company-wide announcements and daily coordination.', tags: ['General', 'Updates'] },
      ];

      for (const ch of starterChannels) {
        const ins = await client.query(
          `INSERT INTO chat_channels (name, channel_type, code, department, icon_color, description, tags, member_ids, created_by, created_by_name)
           VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10) RETURNING id`,
          [ch.name, ch.type, ch.code, ch.dept, ch.color, ch.desc, JSON.stringify(ch.tags), JSON.stringify(memberIds), u1.id, u1.name]
        );
        await client.query(
          `INSERT INTO chat_messages (channel_id, sender_id, sender_name, body)
           VALUES ($1,$2,$3,$4)`,
          [ins.rows[0].id, u1.id, u1.name, `Welcome to ${ch.name}! Use @name to mention teammates and the paperclip to share files or images.`]
        );
      }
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
