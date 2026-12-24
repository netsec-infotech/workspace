const { pool } = require('./index');

async function seedExactProjects() {
  const client = await pool.connect();
  try {
    console.log('Migrating projects table schema and seeding exact 24 projects...');
    await client.query('BEGIN');

    // Ensure columns exist
    await client.query(`
      ALTER TABLE projects 
      ADD COLUMN IF NOT EXISTS project_code VARCHAR(50),
      ADD COLUMN IF NOT EXISTS service VARCHAR(100),
      ADD COLUMN IF NOT EXISTS description TEXT,
      ADD COLUMN IF NOT EXISTS project_manager VARCHAR(100) DEFAULT 'Himanshu Chavda',
      ADD COLUMN IF NOT EXISTS team_members JSONB DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS icon_bg VARCHAR(50) DEFAULT 'bg-emerald-600',
      ADD COLUMN IF NOT EXISTS icon_type VARCHAR(50) DEFAULT 'portal',
      ADD COLUMN IF NOT EXISTS days_left VARCHAR(50);
    `);

    // Clear previous projects
    await client.query('DELETE FROM projects;');

    // Reset sequence if exists
    try {
      await client.query('ALTER SEQUENCE projects_id_seq RESTART WITH 1;');
    } catch (e) {
      // Sequence might be named differently or already 1
    }

    const projects = [
      {
        project_code: 'PRJ-001',
        title: 'Evegah Mobility Portal',
        client_name: 'Evegah Mobility Pvt. Ltd.',
        service: 'Web Development',
        category: 'Web Development',
        status: 'In Progress',
        progress: 70,
        start_date: '2026-08-01',
        due_date: '2026-10-15',
        days_left: '45 days left',
        budget: '₹4,50,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Aarav Patel', role: 'Full Stack Dev', avatar: '' },
          { name: 'Priya Shah', role: 'UI/UX Designer', avatar: '' },
          { name: 'Rohan Desai', role: 'Backend Dev', avatar: '' }
        ]),
        description: 'Complete rental management portal for Evegah Mobility including admin panel, rider app, employee app, and SaaS multi-tenant platform.',
        icon_bg: 'bg-emerald-500',
        icon_type: 'portal'
      },
      {
        project_code: 'PRJ-002',
        title: 'PINA Engineering Website',
        client_name: 'PINA Engineering Company',
        service: 'Website Development',
        category: 'Website Development',
        status: 'In Progress',
        progress: 45,
        start_date: '2026-08-15',
        due_date: '2026-10-30',
        days_left: '60 days left',
        budget: '₹2,80,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Vivek Mehta', role: 'Frontend Dev', avatar: '' },
          { name: 'Neha Sharma', role: 'QA Engineer', avatar: '' }
        ]),
        description: 'Corporate engineering website with interactive product showcase, CAD file downloads, and client RFQ quotation engine.',
        icon_bg: 'bg-purple-600',
        icon_type: 'building'
      },
      {
        project_code: 'PRJ-003',
        title: 'BUPL 2025 Website',
        client_name: 'Baroda Unity Premier League',
        service: 'Web Development',
        category: 'Web Development',
        status: 'Completed',
        progress: 100,
        start_date: '2026-07-01',
        due_date: '2026-09-15',
        days_left: 'Completed',
        budget: '₹3,20,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Jay Parmar', role: 'Lead Dev', avatar: '' },
          { name: 'Kunal Joshi', role: 'Full Stack Dev', avatar: '' },
          { name: 'Dev Patel', role: 'Database Admin', avatar: '' },
          { name: 'Sneha Rao', role: 'UI Designer', avatar: '' }
        ]),
        description: 'Tournament portal featuring live ball-by-ball score updates, player statistics, auction management, and ticket booking.',
        icon_bg: 'bg-emerald-600',
        icon_type: 'trophy'
      },
      {
        project_code: 'PRJ-004',
        title: 'NetSec Infotech Website',
        client_name: 'NetSec Infotech',
        service: 'Website Development',
        category: 'Website Development',
        status: 'In Progress',
        progress: 80,
        start_date: '2026-08-05',
        due_date: '2026-10-25',
        days_left: '30 days left',
        budget: '₹2,50,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Aarav Patel', role: 'Frontend Dev', avatar: '' },
          { name: 'Rohan Desai', role: 'Backend Dev', avatar: '' },
          { name: 'Neha Sharma', role: 'Content Strategist', avatar: '' }
        ]),
        description: 'Official agency website revamp with modern SaaS aesthetics, service catalog, interactive client portal, and automated billing.',
        icon_bg: 'bg-blue-600',
        icon_type: 'globe'
      },
      {
        project_code: 'PRJ-005',
        title: 'GINNIE Hyperlocal App',
        client_name: 'GINNIE',
        service: 'Mobile App',
        category: 'Mobile App',
        status: 'Planning',
        progress: 10,
        start_date: '2026-09-10',
        due_date: '2026-12-20',
        days_left: '90 days left',
        budget: '₹5,50,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Priya Shah', role: 'Mobile Dev', avatar: '' },
          { name: 'Jay Parmar', role: 'Backend Dev', avatar: '' },
          { name: 'Kunal Joshi', role: 'Flutter Lead', avatar: '' },
          { name: 'Dev Patel', role: 'API Architect', avatar: '' }
        ]),
        description: 'Hyperlocal delivery and discovery iOS and Android application with real-time tracking, vendor store management, and wallet.',
        icon_bg: 'bg-indigo-600',
        icon_type: 'smartphone'
      },
      {
        project_code: 'PRJ-006',
        title: 'Digital Rakshak App',
        client_name: 'Internal',
        service: 'Mobile App',
        category: 'Mobile App',
        status: 'On Hold',
        progress: 25,
        start_date: '2026-06-15',
        due_date: '2026-11-30',
        days_left: 'On Hold',
        budget: '₹1,80,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Vivek Mehta', role: 'Mobile Dev', avatar: '' }
        ]),
        description: 'Cybersecurity awareness and citizen safety incident reporting mobile application designed for regional community alerts.',
        icon_bg: 'bg-amber-500',
        icon_type: 'shield'
      },
      {
        project_code: 'PRJ-007',
        title: 'Evegah Rider App',
        client_name: 'Evegah Mobility',
        service: 'Mobile App',
        category: 'Mobile App',
        status: 'In Progress',
        progress: 60,
        start_date: '2026-09-01',
        due_date: '2026-11-10',
        days_left: '55 days left',
        budget: '₹3,60,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Priya Shah', role: 'React Native Dev', avatar: '' },
          { name: 'Kunal Joshi', role: 'IoT Integrator', avatar: '' },
          { name: 'Rohan Desai', role: 'Backend API', avatar: '' }
        ]),
        description: 'Cross-platform rider and driver navigation mobile app integrated with Bluetooth IoT EV scooter unlock and telematics.',
        icon_bg: 'bg-teal-500',
        icon_type: 'navigation'
      },
      {
        project_code: 'PRJ-008',
        title: 'Servec Infrastructure Setup',
        client_name: 'Internal',
        service: 'IT Infrastructure',
        category: 'IT Infrastructure',
        status: 'Completed',
        progress: 100,
        start_date: '2026-05-10',
        due_date: '2026-08-05',
        days_left: 'Completed',
        budget: '₹4,00,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Vivek Mehta', role: 'System Admin', avatar: '' },
          { name: 'Jay Parmar', role: 'Network Engineer', avatar: '' }
        ]),
        description: 'Internal bare-metal server cluster architecture setup, Proxmox hypervisor configuration, and 10Gbps local LAN routing.',
        icon_bg: 'bg-emerald-600',
        icon_type: 'server'
      },
      {
        project_code: 'PRJ-009',
        title: 'Active Directory Migration',
        client_name: '3BFILMS',
        service: 'IT Infrastructure',
        category: 'IT Infrastructure',
        status: 'In Progress',
        progress: 50,
        start_date: '2026-09-01',
        due_date: '2026-10-28',
        days_left: '40 days left',
        budget: '₹1,90,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Kunal Joshi', role: 'Cloud Architect', avatar: '' },
          { name: 'Dev Patel', role: 'Active Directory Admin', avatar: '' },
          { name: 'Rohan Desai', role: 'DevOps Engineer', avatar: '' }
        ]),
        description: 'Hybrid Active Directory migration to Azure Entra ID with single sign-on (SSO), MFA enforcement, and group policy rollouts.',
        icon_bg: 'bg-purple-600',
        icon_type: 'database'
      },
      {
        project_code: 'PRJ-010',
        title: 'E-commerce Listing Setup',
        client_name: 'Various Clients',
        service: 'E-commerce',
        category: 'E-commerce',
        status: 'In Progress',
        progress: 35,
        start_date: '2026-09-15',
        due_date: '2026-11-15',
        days_left: '55 days left',
        budget: '₹1,50,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Neha Sharma', role: 'Catalog Manager', avatar: '' },
          { name: 'Priya Shah', role: 'Frontend Dev', avatar: '' }
        ]),
        description: 'Automated product listing, Amazon and Shopify catalog sync, inventory reconciliation, and webhook integration.',
        icon_bg: 'bg-rose-500',
        icon_type: 'shopping'
      },
      {
        project_code: 'PRJ-011',
        title: 'Smart Logistics Dispatcher',
        client_name: 'Apex Global Logistics',
        service: 'Cloud Services',
        category: 'Cloud Services',
        status: 'In Progress',
        progress: 65,
        start_date: '2026-08-20',
        due_date: '2026-11-22',
        days_left: '62 days left',
        budget: '₹4,20,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Aarav Patel', role: 'Cloud Architect', avatar: '' }
        ]),
        description: 'Real-time telemetry and automated route dispatching engine running on AWS ECS and serverless Lambda microservices.',
        icon_bg: 'bg-blue-600',
        icon_type: 'cloud'
      },
      {
        project_code: 'PRJ-012',
        title: 'FinTech Payment Gateway',
        client_name: 'Quantum FinTech Labs',
        service: 'Cyber Security',
        category: 'Cyber Security',
        status: 'In Progress',
        progress: 55,
        start_date: '2026-08-25',
        due_date: '2026-12-05',
        days_left: '75 days left',
        budget: '₹6,00,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Dev Patel', role: 'Security Engineer', avatar: '' },
          { name: 'Rohan Desai', role: 'Core Dev', avatar: '' }
        ]),
        description: 'PCI-DSS certified payment orchestration gateway with tokenized credit card vaults and biometric approval webhooks.',
        icon_bg: 'bg-emerald-600',
        icon_type: 'shield'
      },
      {
        project_code: 'PRJ-013',
        title: 'CRM Pipeline Automation',
        client_name: 'Novus Retailers Corp',
        service: 'Web Development',
        category: 'Web Development',
        status: 'In Progress',
        progress: 40,
        start_date: '2026-09-05',
        due_date: '2026-12-12',
        days_left: '82 days left',
        budget: '₹2,60,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Vivek Mehta', role: 'Frontend Dev', avatar: '' }
        ]),
        description: 'Automated deal stage tracking, WhatsApp notification triggers, and client lead scoring algorithm.',
        icon_bg: 'bg-purple-600',
        icon_type: 'globe'
      },
      {
        project_code: 'PRJ-014',
        title: 'Warehouse Barcode Scanner',
        client_name: 'Zenith Health Solutions',
        service: 'IT Infrastructure',
        category: 'IT Infrastructure',
        status: 'In Progress',
        progress: 75,
        start_date: '2026-07-20',
        due_date: '2026-11-18',
        days_left: '58 days left',
        budget: '₹3,40,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Kunal Joshi', role: 'Systems Lead', avatar: '' }
        ]),
        description: 'Zebra Android barcode handheld scanner application synced directly to ERP for real-time stock audits.',
        icon_bg: 'bg-amber-600',
        icon_type: 'database'
      },
      {
        project_code: 'PRJ-015',
        title: 'Kubernetes Cluster Setup',
        client_name: 'CloudScale Tech',
        service: 'Cloud Services',
        category: 'Cloud Services',
        status: 'In Progress',
        progress: 30,
        start_date: '2026-09-12',
        due_date: '2026-12-30',
        days_left: '100 days left',
        budget: '₹4,80,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Jay Parmar', role: 'DevOps Lead', avatar: '' }
        ]),
        description: 'High-availability multi-region Kubernetes cluster deployment with GitOps ArgoCD workflows.',
        icon_bg: 'bg-cyan-600',
        icon_type: 'cloud'
      },
      {
        project_code: 'PRJ-016',
        title: 'Network Security Audit',
        client_name: 'Quantum FinTech Labs',
        service: 'Cyber Security',
        category: 'Cyber Security',
        status: 'Completed',
        progress: 100,
        start_date: '2026-04-10',
        due_date: '2026-06-10',
        days_left: 'Completed',
        budget: '₹2,50,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Dev Patel', role: 'Pentester', avatar: '' }
        ]),
        description: 'Comprehensive network penetration testing and vulnerability assessment across external and internal endpoints.',
        icon_bg: 'bg-emerald-600',
        icon_type: 'shield'
      },
      {
        project_code: 'PRJ-017',
        title: 'Zero Trust Firewall Deployment',
        client_name: 'CyberSphere Defense',
        service: 'IT Infrastructure',
        category: 'IT Infrastructure',
        status: 'Completed',
        progress: 100,
        start_date: '2026-03-01',
        due_date: '2026-04-28',
        days_left: 'Completed',
        budget: '₹3,10,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Jay Parmar', role: 'Network Architect', avatar: '' }
        ]),
        description: 'Next-generation Fortinet firewall cluster deployment with zero-trust network access (ZTNA) policies.',
        icon_bg: 'bg-emerald-600',
        icon_type: 'shield'
      },
      {
        project_code: 'PRJ-018',
        title: 'Multi-Tenant SaaS Billing',
        client_name: 'SaaSify Inc',
        service: 'Web Development',
        category: 'Web Development',
        status: 'Completed',
        progress: 100,
        start_date: '2026-05-01',
        due_date: '2026-07-14',
        days_left: 'Completed',
        budget: '₹4,00,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Aarav Patel', role: 'Full Stack Dev', avatar: '' }
        ]),
        description: 'Stripe usage-based meter billing engine with automated invoice generation and tax calculation.',
        icon_bg: 'bg-emerald-600',
        icon_type: 'globe'
      },
      {
        project_code: 'PRJ-019',
        title: 'Enterprise Email Migration',
        client_name: 'Omega Corp',
        service: 'IT Infrastructure',
        category: 'IT Infrastructure',
        status: 'Completed',
        progress: 100,
        start_date: '2026-04-15',
        due_date: '2026-06-02',
        days_left: 'Completed',
        budget: '₹1,75,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Vivek Mehta', role: 'IT Admin', avatar: '' }
        ]),
        description: 'Migration of 650+ mailboxes from on-premises Exchange to Microsoft 365 with zero downtime.',
        icon_bg: 'bg-emerald-600',
        icon_type: 'server'
      },
      {
        project_code: 'PRJ-020',
        title: 'E-Commerce Redesign',
        client_name: 'Novus Retailers Corp',
        service: 'Web Development',
        category: 'Web Development',
        status: 'Completed',
        progress: 100,
        start_date: '2026-03-15',
        due_date: '2026-05-15',
        days_left: 'Completed',
        budget: '₹3,50,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Priya Shah', role: 'Designer', avatar: '' }
        ]),
        description: 'Complete storefront overhaul with Next.js App Router, Tailwind CSS, and sub-second page loads.',
        icon_bg: 'bg-emerald-600',
        icon_type: 'shopping'
      },
      {
        project_code: 'PRJ-021',
        title: 'Cloud Storage Optimization',
        client_name: 'DataVault Labs',
        service: 'Cloud Services',
        category: 'Cloud Services',
        status: 'Completed',
        progress: 100,
        start_date: '2026-06-01',
        due_date: '2026-08-20',
        days_left: 'Completed',
        budget: '₹2,20,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Rohan Desai', role: 'Cloud Eng', avatar: '' }
        ]),
        description: 'AWS S3 intelligent-tiering and lifecycle rule optimization, saving 42% on monthly infrastructure bills.',
        icon_bg: 'bg-emerald-600',
        icon_type: 'cloud'
      },
      {
        project_code: 'PRJ-022',
        title: 'Telehealth Video App',
        client_name: 'MediCare Plus',
        service: 'Mobile App',
        category: 'Mobile App',
        status: 'On Hold',
        progress: 15,
        start_date: '2026-07-01',
        due_date: '2026-11-20',
        days_left: 'On Hold',
        budget: '₹4,50,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Vivek Mehta', role: 'WebRTC Dev', avatar: '' }
        ]),
        description: 'HIPAA-compliant WebRTC encrypted video calling mobile app for remote doctor-patient consultations.',
        icon_bg: 'bg-amber-600',
        icon_type: 'smartphone'
      },
      {
        project_code: 'PRJ-023',
        title: 'Legacy ERP Database Refactor',
        client_name: 'Heritage Industries',
        service: 'Software Development',
        category: 'Software Development',
        status: 'On Hold',
        progress: 20,
        start_date: '2026-06-10',
        due_date: '2026-10-31',
        days_left: 'On Hold',
        budget: '₹3,80,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Dev Patel', role: 'DBA', avatar: '' }
        ]),
        description: 'Modernizing Oracle 11g stored procedures and triggers to PostgreSQL 16 with microservices access layer.',
        icon_bg: 'bg-amber-600',
        icon_type: 'database'
      },
      {
        project_code: 'PRJ-024',
        title: 'HIPAA Compliance Audit',
        client_name: 'Zenith Health Solutions',
        service: 'Cyber Security',
        category: 'Cyber Security',
        status: 'Overdue',
        progress: 85,
        start_date: '2026-07-01',
        due_date: '2026-09-25',
        days_left: '9 days overdue',
        budget: '₹2,90,000',
        project_manager: 'Himanshu Chavda',
        team_members: JSON.stringify([
          { name: 'Himanshu Chavda', role: 'Project Manager', avatar: '' },
          { name: 'Dev Patel', role: 'Lead Auditor', avatar: '' },
          { name: 'Rohan Desai', role: 'Security Analyst', avatar: '' }
        ]),
        description: 'Health data privacy audit, access log trail review, and cryptographic verification for regulatory compliance.',
        icon_bg: 'bg-rose-600',
        icon_type: 'shield'
      }
    ];

    for (const p of projects) {
      await client.query(`
        INSERT INTO projects (
          project_code, title, client_name, service, category, status,
          progress, start_date, due_date, days_left, budget, project_manager,
          team_members, description, icon_bg, icon_type
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      `, [
        p.project_code,
        p.title,
        p.client_name,
        p.service,
        p.category,
        p.status,
        p.progress,
        p.start_date,
        p.due_date,
        p.days_left,
        p.budget,
        p.project_manager,
        p.team_members,
        p.description,
        p.icon_bg,
        p.icon_type
      ]);
    }

    await client.query('COMMIT');
    console.log(`Successfully seeded ${projects.length} exact projects!`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error seeding projects:', err);
  } finally {
    client.release();
    process.exit(0);
  }
}

seedExactProjects();
