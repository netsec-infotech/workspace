const { pool } = require('./index');

async function migrateExtraProjectFields() {
  const client = await pool.connect();
  try {
    console.log('Adding extra fields for Add New Project...');
    await client.query(`
      ALTER TABLE projects 
      ADD COLUMN IF NOT EXISTS project_type VARCHAR(50) DEFAULT 'External (Client)',
      ADD COLUMN IF NOT EXISTS priority VARCHAR(50) DEFAULT 'Medium',
      ADD COLUMN IF NOT EXISTS estimated_hours VARCHAR(50) DEFAULT '160',
      ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS thumbnail TEXT,
      ADD COLUMN IF NOT EXISTS settings JSONB DEFAULT '{"enableTaskManagement":true,"enableFileSharing":true,"setAsConfidential":false,"sendEmailNotifications":true}';
    `);
    console.log('Migration of extra project fields successful!');
  } catch (err) {
    console.error('Migration failed:', err);
  } finally {
    client.release();
    process.exit(0);
  }
}

migrateExtraProjectFields();
