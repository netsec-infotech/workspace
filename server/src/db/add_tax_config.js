const { pool } = require('./index');

async function addTaxConfigColumn() {
  const client = await pool.connect();
  try {
    console.log('Adding tax_config column to invoices table...');
    await client.query(`
      ALTER TABLE invoices 
      ADD COLUMN IF NOT EXISTS tax_config JSONB DEFAULT '{"taxType":"GST (India)","placeOfSupply":"Gujarat (24)","gstType":"CGST & SGST","addCess":false,"cessPercent":0,"isReverseCharge":false}';
    `);
    console.log('tax_config column added successfully!');
  } catch (err) {
    console.error('Error adding tax_config column:', err);
  } finally {
    client.release();
    pool.end();
  }
}

addTaxConfigColumn();
