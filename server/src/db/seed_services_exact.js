const { pool } = require('./index');

async function seedExactServices() {
  const client = await pool.connect();
  try {
    console.log('Seeding exact services matching reference UI...');
    await client.query('BEGIN');

    // Ensure columns exist
    await client.query(`
      ALTER TABLE services 
      ADD COLUMN IF NOT EXISTS starting_price VARCHAR(50) DEFAULT '₹25,000',
      ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS icon_type VARCHAR(50) DEFAULT 'globe',
      ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
    `);

    // Clear previous services
    await client.query('DELETE FROM services;');

    // Reset sequence if exists
    try {
      await client.query('ALTER SEQUENCE services_id_seq RESTART WITH 1;');
    } catch (e) {
      // Sequence may not be named services_id_seq or already handled
    }

    const services = [
      {
        name: 'Cloud & DevOps',
        category: 'Cloud Solutions',
        description: 'Scalable cloud infrastructure and DevOps solutions.',
        percentage: 28,
        active_projects: 4,
        color: '#2563eb',
        status: 'Active',
        starting_price: '₹40,000',
        tags: JSON.stringify(['AWS', 'Azure', 'Cloud Migration', 'DevOps']),
        icon_type: 'cloud',
        created_at: '2024-05-16T10:00:00Z',
      },
      {
        name: 'Cyber Security',
        category: 'Security',
        description: 'Secure your business with advanced security solutions.',
        percentage: 25,
        active_projects: 5,
        color: '#7c3aed',
        status: 'Active',
        starting_price: '₹35,000',
        tags: JSON.stringify(['VAPT', 'SOC', 'Firewall', 'Compliance']),
        icon_type: 'shield',
        created_at: '2024-05-12T10:00:00Z',
      },
      {
        name: 'Web Development',
        category: 'Development',
        description: 'Custom websites and web applications.',
        percentage: 30,
        active_projects: 6,
        color: '#0284c7',
        status: 'Active',
        starting_price: '₹25,000',
        tags: JSON.stringify(['React', 'Next.js', 'Laravel', 'WordPress']),
        icon_type: 'code',
        created_at: '2024-05-10T10:00:00Z',
      },
      {
        name: 'Mobile App Development',
        category: 'Development',
        description: 'Android & iOS mobile applications.',
        percentage: 20,
        active_projects: 3,
        color: '#2563eb',
        status: 'Active',
        starting_price: '₹50,000',
        tags: JSON.stringify(['Flutter', 'Android', 'iOS', 'Mobile App']),
        icon_type: 'smartphone',
        created_at: '2024-05-08T10:00:00Z',
      },
      {
        name: 'IT Support & AMC',
        category: 'IT Support',
        description: 'Onsite and remote IT support services.',
        percentage: 15,
        active_projects: 4,
        color: '#d97706',
        status: 'Active',
        starting_price: '₹15,000',
        tags: JSON.stringify(['AMC', 'Onsite Support', 'Remote', 'Hardware']),
        icon_type: 'wrench',
        created_at: '2024-05-05T10:00:00Z',
      },
      {
        name: 'Network Setup',
        category: 'Networking',
        description: 'Complete network design and implementation.',
        percentage: 12,
        active_projects: 2,
        color: '#db2777',
        status: 'Active',
        starting_price: '₹20,000',
        tags: JSON.stringify(['LAN', 'WiFi', 'Firewall', 'Router']),
        icon_type: 'network',
        created_at: '2024-05-02T10:00:00Z',
      },
      {
        name: 'E-Commerce Solutions',
        category: 'E-Commerce',
        description: 'Online store setup and marketplace integration.',
        percentage: 10,
        active_projects: 1,
        color: '#ca8a04',
        status: 'Inactive',
        starting_price: '₹28,000',
        tags: JSON.stringify(['Shopify', 'Amazon', 'Flipkart', 'Meesho']),
        icon_type: 'shopping-cart',
        created_at: '2024-04-28T10:00:00Z',
      },
      {
        name: 'Digital Marketing',
        category: 'Marketing',
        description: 'Grow your business with digital marketing.',
        percentage: 14,
        active_projects: 2,
        color: '#e11d48',
        status: 'Active',
        starting_price: '₹18,000',
        tags: JSON.stringify(['SEO', 'Social Media', 'Google Ads', 'Meta Ads']),
        icon_type: 'megaphone',
        created_at: '2024-04-25T10:00:00Z',
      },
      {
        name: 'UI/UX Design',
        category: 'Design',
        description: 'Modern and user-friendly designs.',
        percentage: 16,
        active_projects: 3,
        color: '#4f46e5',
        status: 'Active',
        starting_price: '₹22,000',
        tags: JSON.stringify(['UI/UX', 'Figma', 'Website', 'Mobile App']),
        icon_type: 'pen-tool',
        created_at: '2024-04-20T10:00:00Z',
      },
      {
        name: 'Database Services',
        category: 'Database',
        description: 'Database design, optimization and migration.',
        percentage: 12,
        active_projects: 2,
        color: '#dc2626',
        status: 'Active',
        starting_price: '₹30,000',
        tags: JSON.stringify(['PostgreSQL', 'MySQL', 'MongoDB', 'Migration']),
        icon_type: 'database',
        created_at: '2024-04-18T10:00:00Z',
      },
      {
        name: 'AI & Automation',
        category: 'Development',
        description: 'Custom AI models, chatbots and process automation.',
        percentage: 8,
        active_projects: 1,
        color: '#059669',
        status: 'Active',
        starting_price: '₹45,000',
        tags: JSON.stringify(['Python', 'LLM', 'Automation', 'LangChain']),
        icon_type: 'bot',
        created_at: '2024-04-15T10:00:00Z',
      },
      {
        name: 'Disaster Recovery & Backup',
        category: 'Security',
        description: 'Enterprise automated backup and disaster recovery.',
        percentage: 10,
        active_projects: 1,
        color: '#64748b',
        status: 'Inactive',
        starting_price: '₹25,000',
        tags: JSON.stringify(['Backup', 'Cloud', 'Disaster Recovery', 'Security']),
        icon_type: 'shield-check',
        created_at: '2024-04-10T10:00:00Z',
      },
    ];

    for (const s of services) {
      await client.query(
        `INSERT INTO services (name, category, description, percentage, active_projects, color, status, starting_price, tags, icon_type, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          s.name,
          s.category,
          s.description,
          s.percentage,
          s.active_projects,
          s.color,
          s.status,
          s.starting_price,
          s.tags,
          s.icon_type,
          s.created_at,
        ]
      );
    }

    await client.query('COMMIT');
    console.log('Successfully seeded 12 services matching reference design!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Failed to seed services:', err);
  } finally {
    client.release();
    process.exit(0);
  }
}

seedExactServices();
