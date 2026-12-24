const { pool } = require('./index');

async function migratePayments() {
  const client = await pool.connect();
  try {
    console.log('Creating payments table and seeding records in netsec_db...');
    await client.query('BEGIN');

    await client.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id SERIAL PRIMARY KEY,
        receipt_no VARCHAR(50) UNIQUE NOT NULL,
        client_name VARCHAR(150) NOT NULL,
        client_gstin VARCHAR(50),
        invoice_no VARCHAR(100),
        amount NUMERIC(12, 2) NOT NULL,
        payment_date VARCHAR(50) NOT NULL,
        payment_method VARCHAR(50) NOT NULL DEFAULT 'NEFT / RTGS',
        transaction_ref VARCHAR(100),
        status VARCHAR(50) DEFAULT 'Success',
        bank_account VARCHAR(100) DEFAULT 'IndusInd Bank A/c 257990287281',
        notes TEXT,
        recorded_by VARCHAR(100) DEFAULT 'Accounts Admin',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Check count
    const { rows } = await client.query('SELECT COUNT(*) FROM payments');
    if (parseInt(rows[0].count) === 0) {
      console.log('Seeding initial payment records...');
      const samplePayments = [
        {
          receipt_no: 'NETSEC/REC/24-25/001',
          client_name: '3B Films Limited',
          client_gstin: '24AAACZ7769A1Z9',
          invoice_no: 'NETSEC/26-27/08/03',
          amount: 93633.00,
          payment_date: '2026-08-19',
          payment_method: 'NEFT / RTGS',
          transaction_ref: 'INDBR52026081912440',
          status: 'Success',
          notes: 'Full payment for Office 2024 & Technical Support',
          recorded_by: 'Priya Patel (Finance)',
        },
        {
          receipt_no: 'NETSEC/REC/24-25/002',
          client_name: 'Quantum FinTech Labs',
          client_gstin: '24AAACQ8812B1Z1',
          invoice_no: 'INV-2024-041',
          amount: 18200.00,
          payment_date: '2024-05-15',
          payment_method: 'Bank Transfer',
          transaction_ref: 'HDFCR92024051509122',
          status: 'Success',
          notes: 'SOC Monitoring Milestone 1 Payment',
          recorded_by: 'Accounts Admin',
        },
        {
          receipt_no: 'NETSEC/REC/24-25/003',
          client_name: 'Novus Retailers Corp',
          client_gstin: '24AAACN4431C1Z3',
          invoice_no: 'INV-2024-042',
          amount: 34500.00,
          payment_date: '2024-05-18',
          payment_method: 'NEFT / RTGS',
          transaction_ref: 'ICICIR1202405183301',
          status: 'Success',
          notes: 'Cloud Migration & Azure Setup settlement',
          recorded_by: 'Accounts Admin',
        },
        {
          receipt_no: 'NETSEC/REC/24-25/004',
          client_name: 'Vanguard Media Group',
          client_gstin: '24AAACV7721D1Z5',
          invoice_no: 'INV-2024-046',
          amount: 15600.00,
          payment_date: '2024-05-24',
          payment_method: 'Corporate Cheque',
          transaction_ref: 'CHQ-882190',
          status: 'Cleared',
          notes: 'Q1 Firewall Maintenance SLA',
          recorded_by: 'Priya Patel (Finance)',
        },
        {
          receipt_no: 'NETSEC/REC/24-25/005',
          client_name: 'TechCorp Solutions',
          client_gstin: '09AAACT1234F1Z8',
          invoice_no: 'QTN-2024-001',
          amount: 225000.00,
          payment_date: '2024-05-20',
          payment_method: 'NEFT / RTGS',
          transaction_ref: 'SBINR52024052088194',
          status: 'Success',
          notes: '50% Advance for Enterprise Firewall Overhaul',
          recorded_by: 'Accounts Admin',
        },
        {
          receipt_no: 'NETSEC/REC/24-25/006',
          client_name: 'EduTech Innovations',
          client_gstin: '29AABCE9876C1Z2',
          invoice_no: 'QTN-2024-002',
          amount: 410000.00,
          payment_date: '2024-05-22',
          payment_method: 'NEFT / RTGS',
          transaction_ref: 'KOTAKR3202405220019',
          status: 'Success',
          notes: 'Milestone 1 Advance: Kubernetes & Cloud Infrastructure',
          recorded_by: 'Accounts Admin',
        },
        {
          receipt_no: 'NETSEC/REC/24-25/007',
          client_name: 'Apex Global Logistics',
          client_gstin: '24AAACA1190E1Z7',
          invoice_no: 'INV-2024-043',
          amount: 12400.00,
          payment_date: '2024-05-26',
          payment_method: 'UPI / IMPS',
          transaction_ref: 'UPI/414619082210@axis',
          status: 'Processing',
          notes: 'Pen-testing fee under bank reconciliation',
          recorded_by: 'Priya Patel (Finance)',
        },
        {
          receipt_no: 'NETSEC/REC/24-25/008',
          client_name: 'Zenith Health Solutions',
          client_gstin: '24AAACZ9920F1Z9',
          invoice_no: 'INV-2024-044',
          amount: 28000.00,
          payment_date: '2024-05-28',
          payment_method: 'Corporate Cheque',
          transaction_ref: 'CHQ-441029',
          status: 'Processing',
          notes: 'HIPAA Security Audit Cheque submitted to clearing',
          recorded_by: 'Accounts Admin',
        },
        {
          receipt_no: 'NETSEC/REC/24-25/009',
          client_name: 'Solaria Energy Systems',
          client_gstin: '24AAACS3340G1Z2',
          invoice_no: 'INV-2024-045',
          amount: 8900.00,
          payment_date: '2024-05-10',
          payment_method: 'UPI / IMPS',
          transaction_ref: 'UPI/413009182390@icici',
          status: 'Failed',
          notes: 'Transaction timed out from client side, retry pending',
          recorded_by: 'Accounts Admin',
        },
      ];

      for (const p of samplePayments) {
        await client.query(
          `INSERT INTO payments (receipt_no, client_name, client_gstin, invoice_no, amount, payment_date, payment_method, transaction_ref, status, notes, recorded_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            p.receipt_no,
            p.client_name,
            p.client_gstin,
            p.invoice_no,
            p.amount,
            p.payment_date,
            p.payment_method,
            p.transaction_ref,
            p.status,
            p.notes,
            p.recorded_by,
          ]
        );
      }
    }

    await client.query('COMMIT');
    console.log('Payments table migrated and seeded successfully!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error migrating payments table:', err);
  } finally {
    client.release();
    pool.end();
  }
}

migratePayments();
