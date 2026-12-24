const db = require('./index');

async function migrateInvoicesNotes() {
  try {
    console.log('Adding notes and terms to invoices table...');
    await db.query(`
      ALTER TABLE invoices 
      ADD COLUMN IF NOT EXISTS notes TEXT,
      ADD COLUMN IF NOT EXISTS terms VARCHAR(100);
    `);
    console.log('Migration successful: notes and terms added to invoices.');
  } catch (err) {
    console.error('Migration error:', err);
  } finally {
    process.exit();
  }
}

migrateInvoicesNotes();
