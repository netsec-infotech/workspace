const { pool } = require('./index');

async function migrateServiceFields() {
  const client = await pool.connect();
  try {
    console.log('Migrating extra fields to services table...');
    await client.query(`
      ALTER TABLE services 
      ADD COLUMN IF NOT EXISTS detailed_description TEXT,
      ADD COLUMN IF NOT EXISTS features JSONB DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS platforms JSONB DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS display_order INTEGER DEFAULT 0;
    `);
    console.log('Migration successful!');
  } catch (err) {
    console.error('Migration failed:', err);
  } finally {
    client.release();
    process.exit(0);
  }
}

migrateServiceFields();
