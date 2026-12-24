const db = require('./index');

async function migrateClientsTax() {
  try {
    console.log('Migrating clients table to include gstin and pan...');
    await db.query(`
      ALTER TABLE clients 
      ADD COLUMN IF NOT EXISTS gstin VARCHAR(50),
      ADD COLUMN IF NOT EXISTS pan VARCHAR(50);
    `);

    // Update existing clients with realistic sample tax / pan details if empty
    const updates = [
      {
        company: 'Apex Logistics LLC',
        name: 'Apex Global Logistics',
        gstin: '24AAACA1234B1Z2',
        pan: 'AAACA1234B',
        address: 'Plot 45, GIDC Industrial Estate, Makarpura, Vadodara, Gujarat 390010',
        phone: '+91 98251 01920',
        email: 'accounts@apexlogistics.com'
      },
      {
        company: 'Zenith Medical Group',
        name: 'Zenith Health Solutions',
        gstin: '24AAACZ5678C1Z4',
        pan: 'AAACZ5678C',
        address: 'Zenith Towers, Ring Road, Surat, Gujarat 395002',
        phone: '+91 98252 01840',
        email: 'billing@zenithhealth.org'
      },
      {
        company: 'Quantum Financial Inc',
        name: 'Quantum FinTech Labs',
        gstin: '27AABCO9999M1Z1',
        pan: 'AABCO9999M',
        address: 'Bandra-Kurla Complex, Bandra East, Mumbai, Maharashtra 400051',
        phone: '+91 98253 01770',
        email: 'finance@quantumfin.io'
      },
      {
        company: 'AeroDynamics Tech',
        name: 'AeroDynamics Aerospace',
        gstin: '29AABCA4321K1Z9',
        pan: 'AABCA4321K',
        address: 'Aerospace Park, Devanahalli, Bengaluru, Karnataka 560300',
        phone: '+91 98254 01380',
        email: 'accounts@aerodynamics.com'
      },
      {
        company: 'Novus Retail chain',
        name: 'Novus Retailers Corp',
        gstin: '24AABCN1122D1Z5',
        pan: 'AABCN1122D',
        address: 'CG Road, Navrangpura, Ahmedabad, Gujarat 380009',
        phone: '+91 98255 01520',
        email: 'billing@novusretail.com'
      },
      {
        company: 'CyberSphere Inc',
        name: 'CyberSphere Defense',
        gstin: '07AAACC7890E1Z6',
        pan: 'AAACC7890E',
        address: 'Connaught Place, Barakhamba Road, New Delhi, Delhi 110001',
        phone: '+91 98256 01990',
        email: 'accounts@cybersphere.net'
      },
      {
        company: 'Solaria Green Power',
        name: 'Solaria Energy Systems',
        gstin: '24AABCS3344F1Z7',
        pan: 'AABCS3344F',
        address: 'Solar Park Road, Charanka, Patan, Gujarat 385535',
        phone: '+91 98257 01440',
        email: 'finance@solariaenergy.com'
      },
      {
        company: 'Vanguard Publishing',
        name: 'Vanguard Media Group',
        gstin: '27AABCV5566G1Z8',
        pan: 'AABCV5566G',
        address: 'Lower Parel, Senapati Bapat Marg, Mumbai, Maharashtra 400013',
        phone: '+91 98258 01630',
        email: 'accounts@vanguardmedia.com'
      }
    ];

    for (const u of updates) {
      await db.query(`
        UPDATE clients 
        SET gstin = COALESCE(gstin, $1),
            pan = COALESCE(pan, $2),
            address = COALESCE($3, address),
            phone = COALESCE($4, phone),
            email = COALESCE($5, email)
        WHERE company ILIKE $6 OR name ILIKE $7
      `, [u.gstin, u.pan, u.address, u.phone, u.email, `%${u.company}%`, `%${u.name}%`]);
    }

    // Ensure '3B Films Limited' is in the clients table so it can be selected/matched too!
    const { rows: existing3B } = await db.query(
      `SELECT id FROM clients WHERE company ILIKE '%3B Films%' OR name ILIKE '%3B Films%'`
    );
    if (existing3B.length === 0) {
      await db.query(
        `INSERT INTO clients (name, company, email, phone, status, projects_count, address, gstin, pan)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          '3B Films Limited',
          '3B Films Limited',
          'accounts@3bfilms.com',
          '+91 98250 12345',
          'Active',
          3,
          'Block No 1241 to 1244, Moje: Masar, Padra Jambusar Highway, Dist:, Masar 391421 Gujarat India',
          '24AAACZ7769A1Z9',
          'AAACZ7769A'
        ]
      );
      console.log('Inserted 3B Films Limited into clients table.');
    } else {
      await db.query(`
        UPDATE clients 
        SET gstin = '24AAACZ7769A1Z9',
            pan = 'AAACZ7769A',
            address = 'Block No 1241 to 1244, Moje: Masar, Padra Jambusar Highway, Dist:, Masar 391421 Gujarat India',
            phone = '+91 98250 12345',
            email = 'accounts@3bfilms.com'
        WHERE company ILIKE '%3B Films%' OR name ILIKE '%3B Films%'
      `);
    }

    console.log('Client tax migration completed successfully.');
  } catch (err) {
    console.error('Migration error:', err);
  } finally {
    process.exit();
  }
}

migrateClientsTax();
