const { pool } = require('./index');

async function updateInvoicesQuotations() {
  const client = await pool.connect();
  try {
    console.log('Adding doc_type to invoices and seeding quotations...');
    await client.query('BEGIN');

    await client.query(`
      ALTER TABLE invoices 
      ADD COLUMN IF NOT EXISTS doc_type VARCHAR(50) DEFAULT 'invoice';
    `);

    // Ensure all existing invoices have doc_type = 'invoice'
    await client.query(`
      UPDATE invoices SET doc_type = 'invoice' WHERE doc_type IS NULL OR doc_type = '';
    `);

    // Check if sample quotations already exist
    const { rows } = await client.query(`SELECT COUNT(*) FROM invoices WHERE doc_type = 'quotation'`);
    if (parseInt(rows[0].count) === 0) {
      console.log('Seeding sample quotations in invoices table...');
      
      const sampleQuotations = [
        {
          invoice_no: 'NETSEC/QT/26-27/08/01',
          client_name: '3B Films Limited',
          amount: 93633.00,
          status: 'Sent',
          issue_date: '2026-08-19',
          due_date: '2026-09-19',
          items_count: 3,
          doc_type: 'quotation',
          items: JSON.stringify([
            {
              description: 'Office 2024 Professional Plus',
              subDescription: 'License key',
              hsnSac: '852351',
              qty: 1.0,
              rate: 72850.0,
              cgstPercent: 9,
              sgstPercent: 9,
            },
            {
              description: 'Service Charge',
              subDescription: 'Visit Charge',
              hsnSac: '998313',
              qty: 1.0,
              rate: 2500.0,
              cgstPercent: 9,
              sgstPercent: 9,
            },
            {
              description: 'Service Charge',
              subDescription: 'Online Support',
              hsnSac: '998313',
              qty: 1.0,
              rate: 4000.0,
              cgstPercent: 9,
              sgstPercent: 9,
            },
          ]),
          bill_to: JSON.stringify({
            name: '3B Films Limited',
            address: 'Block No 1241 to 1244, Moje: Masar, Padra Jambusar Highway, Dist:, Masar 391421 Gujarat India',
            gstin: '24AAACZ7769A1Z9',
            placeOfSupply: 'Gujarat (24)',
          }),
        },
        {
          invoice_no: 'QTN-2024-001',
          client_name: 'TechCorp Solutions',
          amount: 450000.00,
          status: 'Accepted',
          issue_date: '2024-05-14',
          due_date: '2024-06-15',
          items_count: 2,
          doc_type: 'quotation',
          items: JSON.stringify([
            {
              description: 'Enterprise Cyber Security & Firewall Overhaul',
              subDescription: 'Next-Gen Perimeter Protection',
              hsnSac: '998313',
              qty: 1.0,
              rate: 250000.0,
              cgstPercent: 9,
              sgstPercent: 9,
            },
            {
              description: 'SIEM & SOC 24/7 Monitoring Configuration',
              subDescription: 'Annual Managed Security Service',
              hsnSac: '998313',
              qty: 1.0,
              rate: 131355.93,
              cgstPercent: 9,
              sgstPercent: 9,
            },
          ]),
          bill_to: JSON.stringify({
            name: 'TechCorp Solutions',
            address: 'Sector 62, Cyber Gateway, Noida, Uttar Pradesh, India',
            gstin: '09AAACT1234F1Z8',
            placeOfSupply: 'Uttar Pradesh (09)',
          }),
        },
        {
          invoice_no: 'QTN-2024-002',
          client_name: 'EduTech Innovations',
          amount: 820000.00,
          status: 'Sent',
          issue_date: '2024-05-15',
          due_date: '2024-06-20',
          items_count: 2,
          doc_type: 'quotation',
          items: JSON.stringify([
            {
              description: 'Cloud Infrastructure Migration & Kubernetes Setup',
              subDescription: 'Multi-AZ Cluster Architecture',
              hsnSac: '998314',
              qty: 1.0,
              rate: 550000.0,
              cgstPercent: 9,
              sgstPercent: 9,
            },
            {
              description: 'DevOps CI/CD Automation & Security Hardening',
              subDescription: 'GitOps Pipeline Integration',
              hsnSac: '998313',
              qty: 1.0,
              rate: 144915.25,
              cgstPercent: 9,
              sgstPercent: 9,
            },
          ]),
          bill_to: JSON.stringify({
            name: 'EduTech Innovations',
            address: 'Whitefield Main Road, Bangalore, Karnataka, India, 560066',
            gstin: '29AABCE9876C1Z2',
            placeOfSupply: 'Karnataka (29)',
          }),
        },
        {
          invoice_no: 'QTN-2024-003',
          client_name: 'Global Secure Ltd.',
          amount: 375000.00,
          status: 'Draft',
          issue_date: '2024-05-16',
          due_date: '2024-06-30',
          items_count: 1,
          doc_type: 'quotation',
          items: JSON.stringify([
            {
              description: 'Annual Vulnerability Assessment & Pen-Testing Retainer',
              subDescription: 'External Network & Web App VAPT',
              hsnSac: '998313',
              qty: 1.0,
              rate: 317796.61,
              cgstPercent: 9,
              sgstPercent: 9,
            },
          ]),
          bill_to: JSON.stringify({
            name: 'Global Secure Ltd.',
            address: 'Bandra-Kurla Complex, Mumbai, Maharashtra, India, 400051',
            gstin: '27AABCG4321D1Z5',
            placeOfSupply: 'Maharashtra (27)',
          }),
        },
      ];

      for (const q of sampleQuotations) {
        await client.query(
          `INSERT INTO invoices (invoice_no, client_name, amount, status, issue_date, due_date, items_count, doc_type, items, bill_to)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [q.invoice_no, q.client_name, q.amount, q.status, q.issue_date, q.due_date, q.items_count, q.doc_type, q.items, q.bill_to]
        );
      }
    }

    await client.query('COMMIT');
    console.log('Invoices and Quotations unified successfully!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error updating invoices/quotations:', err);
  } finally {
    client.release();
    pool.end();
  }
}

updateInvoicesQuotations();
