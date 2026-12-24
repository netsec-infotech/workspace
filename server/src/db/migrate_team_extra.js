const { pool } = require('./index');

async function migrateExtraTeamFields() {
  const client = await pool.connect();
  try {
    console.log('Adding extra fields for Add Team Member...');
    await client.query(`
      ALTER TABLE team_members 
      ADD COLUMN IF NOT EXISTS employee_id VARCHAR(50),
      ADD COLUMN IF NOT EXISTS reporting_manager VARCHAR(100),
      ADD COLUMN IF NOT EXISTS bio TEXT,
      ADD COLUMN IF NOT EXISTS access_level VARCHAR(50) DEFAULT 'Standard User',
      ADD COLUMN IF NOT EXISTS permissions JSONB DEFAULT '["Dashboard", "Team"]',
      ADD COLUMN IF NOT EXISTS employment_type VARCHAR(50) DEFAULT 'Full Time',
      ADD COLUMN IF NOT EXISTS location VARCHAR(100) DEFAULT 'Vadodara, India',
      ADD COLUMN IF NOT EXISTS work_email VARCHAR(150),
      ADD COLUMN IF NOT EXISTS additional_notes TEXT;
    `);
    console.log('Migration of extra team fields successful!');
  } catch (err) {
    console.error('Migration failed:', err);
  } finally {
    client.release();
    process.exit(0);
  }
}

migrateExtraTeamFields();
