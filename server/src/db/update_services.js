const { pool } = require('./index');

async function updateServices() {
  const client = await pool.connect();
  try {
    console.log('Updating services table...');
    await client.query('BEGIN');

    await client.query(`
      ALTER TABLE services 
      ADD COLUMN IF NOT EXISTS starting_price VARCHAR(50) DEFAULT '₹25,000',
      ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS icon_type VARCHAR(50) DEFAULT 'globe';
    `);

    // Clean and re-seed the exact 12 services from the reference design
    await client.query('DELETE FROM services;');

    const initialServices = [
      {
        name: 'Website Development',
        category: 'Web Development',
        description: 'Modern, responsive and high-performance websites tailored to your business needs.',
        percentage: 32,
        active_projects: 4,
        color: '#2563eb',
        status: 'Active',
        starting_price: '₹25,000',
        tags: JSON.stringify(['Website', 'Business', 'Custom']),
        icon_type: 'globe',
      },
      {
        name: 'Mobile App Development',
        category: 'Mobile App Development',
        description: 'Android & iOS mobile applications with scalable and secure architecture.',
        percentage: 20,
        active_projects: 3,
        color: '#8b5cf6',
        status: 'Active',
        starting_price: '₹50,000',
        tags: JSON.stringify(['Android', 'iOS', 'Flutter', 'Native']),
        icon_type: 'smartphone',
      },
      {
        name: 'Cyber Security Solutions',
        category: 'Cyber Security',
        description: 'Protect your business with advanced security solutions and risk assessment.',
        percentage: 25,
        active_projects: 5,
        color: '#7c3aed',
        status: 'Active',
        starting_price: '₹30,000',
        tags: JSON.stringify(['VAPT', 'Security Audit', 'Threat Detection']),
        icon_type: 'shield',
      },
      {
        name: 'Cloud & DevOps',
        category: 'Cloud Solutions',
        description: 'Scalable cloud infrastructure and DevOps solutions for better performance.',
        percentage: 18,
        active_projects: 3,
        color: '#3b82f6',
        status: 'Active',
        starting_price: '₹40,000',
        tags: JSON.stringify(['AWS', 'Azure', 'Cloud Migration']),
        icon_type: 'cloud',
      },
      {
        name: 'IT Infrastructure',
        category: 'IT Infrastructure',
        description: 'Complete IT infrastructure setup and management for your organization.',
        percentage: 15,
        active_projects: 2,
        color: '#a855f7',
        status: 'In Development',
        starting_price: '₹35,000',
        tags: JSON.stringify(['Network', 'Server', 'Infrastructure']),
        icon_type: 'server',
      },
      {
        name: 'E-commerce Solutions',
        category: 'E-commerce Solutions',
        description: 'End-to-end e-commerce solutions to grow your online business.',
        percentage: 12,
        active_projects: 2,
        color: '#10b981',
        status: 'Active',
        starting_price: '₹28,000',
        tags: JSON.stringify(['Shopify', 'WordPress', 'Marketplace']),
        icon_type: 'shopping-cart',
      },
      {
        name: 'Consulting & Training',
        category: 'Consulting & Training',
        description: 'Expert consulting and hands-on training for your team.',
        percentage: 10,
        active_projects: 1,
        color: '#059669',
        status: 'Active',
        starting_price: '₹15,000',
        tags: JSON.stringify(['Training', 'Workshops', 'IT Consulting']),
        icon_type: 'graduation-cap',
      },
      {
        name: 'Support & Maintenance',
        category: 'Support & Maintenance',
        description: 'Ongoing support and maintenance to keep your systems running smoothly.',
        percentage: 15,
        active_projects: 3,
        color: '#0284c7',
        status: 'Active',
        starting_price: '₹10,000',
        tags: JSON.stringify(['AMC', 'Technical Support', 'Monitoring']),
        icon_type: 'wrench',
      },
      // Additional 4 services to complete 12 services matching category distribution
      {
        name: 'Custom Web Applications',
        category: 'Web Development',
        description: 'Bespoke web platforms, client portals, and microservices architecture.',
        percentage: 14,
        active_projects: 2,
        color: '#2563eb',
        status: 'Active',
        starting_price: '₹45,000',
        tags: JSON.stringify(['React', 'Next.js', 'PostgreSQL', 'APIs']),
        icon_type: 'globe',
      },
      {
        name: 'Enterprise ERP Solutions',
        category: 'Web Development',
        description: 'Integrated enterprise resource planning software tailored for SMEs.',
        percentage: 10,
        active_projects: 1,
        color: '#2563eb',
        status: 'Active',
        starting_price: '₹75,000',
        tags: JSON.stringify(['ERP', 'Accounting', 'Inventory', 'CRM']),
        icon_type: 'globe',
      },
      {
        name: 'Cross-Platform Mobile Suite',
        category: 'Mobile App Development',
        description: 'Unified cross-platform enterprise app suite with offline synchronization.',
        percentage: 8,
        active_projects: 1,
        color: '#8b5cf6',
        status: 'In Development',
        starting_price: '₹60,000',
        tags: JSON.stringify(['Flutter', 'React Native', 'Offline-First']),
        icon_type: 'smartphone',
      },
      {
        name: 'Penetration Testing & VAPT',
        category: 'Cyber Security',
        description: 'Deep network and application penetration testing with certified OSCP reports.',
        percentage: 16,
        active_projects: 2,
        color: '#7c3aed',
        status: 'Active',
        starting_price: '₹35,000',
        tags: JSON.stringify(['VAPT', 'OWASP Top 10', 'Compliance']),
        icon_type: 'shield',
      },
    ];

    for (const s of initialServices) {
      await client.query(
        `INSERT INTO services (name, category, description, percentage, active_projects, color, status, starting_price, tags, icon_type)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [s.name, s.category, s.description, s.percentage, s.active_projects, s.color, s.status, s.starting_price, s.tags, s.icon_type]
      );
    }

    await client.query('COMMIT');
    console.log('Services updated and 12 entries seeded successfully!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error updating services:', err);
  } finally {
    client.release();
    pool.end();
  }
}

updateServices();
