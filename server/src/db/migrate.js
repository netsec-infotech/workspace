const { pool } = require('./index');

async function migrate() {
  const client = await pool.connect();
  try {
    console.log('Starting migration on netsec_db...');
    await client.query('BEGIN');

    // Clients table
    await client.query(`
      CREATE TABLE IF NOT EXISTS clients (
        id SERIAL PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        company VARCHAR(150) NOT NULL,
        email VARCHAR(150) NOT NULL,
        phone VARCHAR(50),
        status VARCHAR(50) DEFAULT 'Active',
        projects_count INT DEFAULT 1,
        address VARCHAR(255),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Services table
    await client.query(`
      CREATE TABLE IF NOT EXISTS services (
        id SERIAL PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        category VARCHAR(100) NOT NULL,
        description TEXT,
        percentage INT DEFAULT 0,
        active_projects INT DEFAULT 0,
        color VARCHAR(20) DEFAULT '#2563eb',
        status VARCHAR(50) DEFAULT 'Active',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Projects table
    await client.query(`
      CREATE TABLE IF NOT EXISTS projects (
        id SERIAL PRIMARY KEY,
        project_code VARCHAR(50),
        title VARCHAR(200) NOT NULL,
        category VARCHAR(100) NOT NULL,
        service VARCHAR(120),
        status VARCHAR(50) NOT NULL DEFAULT 'In Progress',
        progress INT DEFAULT 0,
        start_date VARCHAR(50),
        due_date VARCHAR(50),
        days_left VARCHAR(80),
        budget VARCHAR(50),
        client_name VARCHAR(150),
        project_manager VARCHAR(150),
        team_members JSONB DEFAULT '[]'::jsonb,
        description TEXT,
        icon_bg VARCHAR(80) DEFAULT 'bg-blue-600',
        icon_type VARCHAR(80) DEFAULT 'globe',
        project_type VARCHAR(80) DEFAULT 'External (Client)',
        priority VARCHAR(50) DEFAULT 'Medium',
        estimated_hours VARCHAR(50) DEFAULT '160',
        tags JSONB DEFAULT '[]'::jsonb,
        thumbnail TEXT,
        settings JSONB DEFAULT '{"enableTaskManagement":true,"enableFileSharing":true,"setAsConfidential":false,"sendEmailNotifications":true}'::jsonb,
        tasks JSONB DEFAULT '[]'::jsonb,
        files JSONB DEFAULT '[]'::jsonb,
        activity_log JSONB DEFAULT '[]'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Tickets table
    await client.query(`
      CREATE TABLE IF NOT EXISTS tickets (
        id SERIAL PRIMARY KEY,
        ticket_no VARCHAR(50) NOT NULL UNIQUE,
        title VARCHAR(255) NOT NULL,
        client_name VARCHAR(150),
        priority VARCHAR(50) DEFAULT 'Medium',
        status VARCHAR(50) DEFAULT 'Open',
        category VARCHAR(100),
        assigned_to VARCHAR(100),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Security Alerts table
    await client.query(`
      CREATE TABLE IF NOT EXISTS security_alerts (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        target VARCHAR(200) NOT NULL,
        severity VARCHAR(50) NOT NULL,
        source_ip VARCHAR(100),
        status VARCHAR(50) DEFAULT 'Active',
        time_ago VARCHAR(50) DEFAULT 'Just now',
        description TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Team Members table
    await client.query(`
      CREATE TABLE IF NOT EXISTS team_members (
        id SERIAL PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        role VARCHAR(150) NOT NULL,
        email VARCHAR(150) NOT NULL,
        avatar VARCHAR(255),
        status VARCHAR(50) DEFAULT 'Active',
        dot_color VARCHAR(50) DEFAULT 'green',
        department VARCHAR(100),
        recent_activity TEXT,
        activity_time VARCHAR(50),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Invoices table
    await client.query(`
      CREATE TABLE IF NOT EXISTS invoices (
        id SERIAL PRIMARY KEY,
        invoice_no VARCHAR(50) NOT NULL UNIQUE,
        client_name VARCHAR(150) NOT NULL,
        amount NUMERIC(10, 2) NOT NULL,
        status VARCHAR(50) DEFAULT 'Pending',
        issue_date VARCHAR(50),
        due_date VARCHAR(50),
        items_count INT DEFAULT 1,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Reports table
    await client.query(`
      CREATE TABLE IF NOT EXISTS reports (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        generated_by VARCHAR(150),
        file_size VARCHAR(50),
        format VARCHAR(20) DEFAULT 'PDF',
        status VARCHAR(50) DEFAULT 'Generated',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Timeline Chart Data for Project Overview
    await client.query(`
      CREATE TABLE IF NOT EXISTS project_timeline (
        id SERIAL PRIMARY KEY,
        label VARCHAR(50) NOT NULL,
        completed INT NOT NULL DEFAULT 0,
        in_progress INT NOT NULL DEFAULT 0,
        display_order INT NOT NULL
      );
    `);

    // Settings table
    await client.query(`
      CREATE TABLE IF NOT EXISTS settings (
        id SERIAL PRIMARY KEY,
        key VARCHAR(100) UNIQUE NOT NULL,
        value JSONB NOT NULL,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await client.query('COMMIT');
    console.log('Migration completed successfully!');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    client.release();
    pool.end();
  }
}

migrate();
