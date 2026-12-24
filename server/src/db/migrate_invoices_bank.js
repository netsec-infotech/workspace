const db = require('./index');

async function migrate() {
  try {
    await db.query(`
      ALTER TABLE invoices ADD COLUMN IF NOT EXISTS bank_details JSONB;
    `);
    console.log('Successfully added bank_details JSONB column to invoices table.');
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
}

migrate();
