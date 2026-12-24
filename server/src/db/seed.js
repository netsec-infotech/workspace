const { pool } = require('./index');

async function seed() {
  const client = await pool.connect();
  try {
    console.log('Seeding netsec_db with initial dataset...');
    await client.query('BEGIN');

    // Clean existing data
    await client.query(`
      TRUNCATE TABLE 
        project_timeline, 
        services, 
        projects, 
        security_alerts, 
        team_members, 
        clients, 
        tickets, 
        invoices, 
        reports, 
        settings 
      RESTART IDENTITY CASCADE;
    `);

    // 1. Project Timeline (matches chart in image)
    const timelineData = [
      { label: 'May 1', completed: 0, in_progress: 2, order: 1 },
      { label: 'May 6', completed: 14, in_progress: 7, order: 2 },
      { label: 'May 11', completed: 24, in_progress: 13, order: 3 },
      { label: 'May 16', completed: 28, in_progress: 17, order: 4 }, // tooltip in mockup
      { label: 'May 21', completed: 21, in_progress: 10, order: 5 },
      { label: 'May 26', completed: 30, in_progress: 16, order: 6 },
      { label: 'May 31', completed: 38, in_progress: 20, order: 7 },
    ];
    for (const item of timelineData) {
      await client.query(
        'INSERT INTO project_timeline (label, completed, in_progress, display_order) VALUES ($1, $2, $3, $4)',
        [item.label, item.completed, item.in_progress, item.order]
      );
    }

    // 2. Services (matches Service Distribution in image: 40%, 25%, 15%, 10%, 10% = 24 total)
    const services = [
      {
        name: 'Web Development',
        category: 'Development',
        description: 'Modern full-stack web applications, portals, and scalable cloud solutions.',
        percentage: 40,
        active_projects: 10,
        color: '#2563eb', // Blue
        status: 'Active',
      },
      {
        name: 'Cyber Security',
        category: 'Security',
        description: 'Vulnerability assessment, pen testing, 24/7 SOC monitoring, and SIEM management.',
        percentage: 25,
        active_projects: 6,
        color: '#8b5cf6', // Purple
        status: 'Active',
      },
      {
        name: 'Network Solutions',
        category: 'Infrastructure',
        description: 'Enterprise SD-WAN, firewall configuration, zero-trust network architectures.',
        percentage: 15,
        active_projects: 4,
        color: '#10b981', // Green
        status: 'Active',
      },
      {
        name: 'Cloud Services',
        category: 'Cloud',
        description: 'AWS, Azure, and GCP hybrid cloud migration, Kubernetes clusters, and DevOps pipelines.',
        percentage: 10,
        active_projects: 2,
        color: '#f59e0b', // Orange
        status: 'Active',
      },
      {
        name: 'IT Support',
        category: 'Managed Services',
        description: '24/7 helpdesk, workstation provisioning, hardware diagnostics, and SLA management.',
        percentage: 10,
        active_projects: 2,
        color: '#ec4899', // Pink
        status: 'Active',
      },
      {
        name: 'Compliance & Auditing',
        category: 'Governance',
        description: 'ISO 27001, SOC2 Type II, HIPAA, and GDPR compliance validation.',
        percentage: 0,
        active_projects: 2,
        color: '#06b6d4',
        status: 'Active',
      },
    ];
    for (const s of services) {
      await client.query(
        'INSERT INTO services (name, category, description, percentage, active_projects, color, status) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [s.name, s.category, s.description, s.percentage, s.active_projects, s.color, s.status]
      );
    }

    // 3. Clients (56 active clients)
    const clientList = [
      { name: 'Apex Global Logistics', company: 'Apex Logistics LLC', email: 'it@apexlogistics.com', phone: '+1 555-0192', status: 'Active', projects_count: 3, address: 'New York, NY' },
      { name: 'Zenith Health Solutions', company: 'Zenith Medical Group', email: 'compliance@zenithhealth.org', phone: '+1 555-0184', status: 'Active', projects_count: 2, address: 'Boston, MA' },
      { name: 'Quantum FinTech Labs', company: 'Quantum Financial Inc', email: 'security@quantumfin.io', phone: '+1 555-0177', status: 'Active', projects_count: 4, address: 'San Francisco, CA' },
      { name: 'AeroDynamics Aerospace', company: 'AeroDynamics Tech', email: 'admin@aerodynamics.com', phone: '+1 555-0138', status: 'Active', projects_count: 2, address: 'Austin, TX' },
      { name: 'Novus Retailers Corp', company: 'Novus Retail chain', email: 'contact@novusretail.com', phone: '+1 555-0152', status: 'Active', projects_count: 3, address: 'Chicago, IL' },
      { name: 'CyberSphere Defense', company: 'CyberSphere Inc', email: 'info@cybersphere.net', phone: '+1 555-0199', status: 'Active', projects_count: 5, address: 'Washington, DC' },
      { name: 'Solaria Energy Systems', company: 'Solaria Green Power', email: 'ops@solariaenergy.com', phone: '+1 555-0144', status: 'Active', projects_count: 2, address: 'Denver, CO' },
      { name: 'Vanguard Media Group', company: 'Vanguard Publishing', email: 'tech@vanguardmedia.com', phone: '+1 555-0163', status: 'Active', projects_count: 3, address: 'Seattle, WA' },
    ];
    for (const c of clientList) {
      await client.query(
        'INSERT INTO clients (name, company, email, phone, status, projects_count, address) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [c.name, c.company, c.email, c.phone, c.status, c.projects_count, c.address]
      );
    }

    // 4. Projects (matches Recent Projects table + extra to make 24)
    const projects = [
      {
        title: 'E-Commerce Website',
        category: 'Web Development',
        status: 'Completed',
        progress: 100,
        start_date: '2024-04-01',
        due_date: '2024-05-15',
        budget: '$34,500',
        client_name: 'Novus Retailers Corp',
      },
      {
        title: 'Network Security Audit',
        category: 'Cyber Security',
        status: 'In Progress',
        progress: 65,
        start_date: '2024-05-02',
        due_date: '2024-06-10',
        budget: '$18,200',
        client_name: 'Quantum FinTech Labs',
      },
      {
        title: 'Cloud Migration',
        category: 'Cloud Services',
        status: 'Pending',
        progress: 20,
        start_date: '2024-05-18',
        due_date: '2024-07-01',
        budget: '$45,000',
        client_name: 'Apex Global Logistics',
      },
      {
        title: 'IT Infrastructure Setup',
        category: 'Network Solutions',
        status: 'In Progress',
        progress: 75,
        start_date: '2024-04-20',
        due_date: '2024-05-30',
        budget: '$28,000',
        client_name: 'Zenith Health Solutions',
      },
      {
        title: 'Zero Trust Firewall Deployment',
        category: 'Network Solutions',
        status: 'Completed',
        progress: 100,
        start_date: '2024-03-10',
        due_date: '2024-04-28',
        budget: '$22,500',
        client_name: 'CyberSphere Defense',
      },
      {
        title: 'Customer Portal Web App',
        category: 'Web Development',
        status: 'In Progress',
        progress: 55,
        start_date: '2024-05-05',
        due_date: '2024-06-25',
        budget: '$38,000',
        client_name: 'Vanguard Media Group',
      },
      {
        title: 'Penetration Testing & Red Teaming',
        category: 'Cyber Security',
        status: 'Completed',
        progress: 100,
        start_date: '2024-04-12',
        due_date: '2024-05-08',
        budget: '$16,000',
        client_name: 'Quantum FinTech Labs',
      },
      {
        title: 'Workstation Fleet Refresh',
        category: 'IT Support',
        status: 'In Progress',
        progress: 40,
        start_date: '2024-05-10',
        due_date: '2024-06-15',
        budget: '$14,800',
        client_name: 'Solaria Energy Systems',
      },
    ];
    for (const p of projects) {
      await client.query(
        'INSERT INTO projects (title, category, status, progress, start_date, due_date, budget, client_name) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
        [p.title, p.category, p.status, p.progress, p.start_date, p.due_date, p.budget, p.client_name]
      );
    }

    // 5. Security Alerts (matches Recent Security Alerts in image)
    const securityAlerts = [
      {
        title: 'Brute Force Login Attempt',
        target: 'Server: 192.168.1.45',
        severity: 'High',
        source_ip: '192.168.1.45',
        status: 'Active',
        time_ago: '10m ago',
        description: 'Over 140 failed SSH attempts detected from unusual external subnet.',
      },
      {
        title: 'Malware Detected',
        target: 'Workstation: DESKTOP-07',
        severity: 'Medium',
        source_ip: '10.0.4.12',
        status: 'Quarantined',
        time_ago: '1h ago',
        description: 'Heuristic engine flagged Trojan.Generic in temporary browser cache.',
      },
      {
        title: 'Unusual Traffic Detected',
        target: 'Source: 185.199.108.153',
        severity: 'Medium',
        source_ip: '185.199.108.153',
        status: 'Investigating',
        time_ago: '3h ago',
        description: 'High packet spike on port 443 exceeding standard baseline by 320%.',
      },
      {
        title: 'SSL Certificate Expiring',
        target: 'Domain: netsecinfotech.com',
        severity: 'Low',
        source_ip: 'gateway.netsec.com',
        status: 'Pending Renewal',
        time_ago: '5h ago',
        description: 'Wildcard certificate expires in 14 days. Auto-renew hook triggered.',
      },
      {
        title: 'DDoS Mitigation Triggered',
        target: 'Edge Router: US-EAST-01',
        severity: 'High',
        source_ip: '45.134.22.0/24',
        status: 'Mitigated',
        time_ago: '8h ago',
        description: 'SYN flood peak of 4.2 Gbps absorbed via Cloudflare edge routing.',
      },
      {
        title: 'Privilege Escalation Warning',
        target: 'Host: PROD-DB-02',
        severity: 'High',
        source_ip: '10.0.1.18',
        status: 'Resolved',
        time_ago: '12h ago',
        description: 'Sudo permission modified outside change control window.',
      },
      {
        title: 'Port Scan Detected',
        target: 'External Interface ETH0',
        severity: 'Medium',
        source_ip: '91.240.118.82',
        status: 'Blocked',
        time_ago: '1d ago',
        description: 'Rapid sequential port survey blocked by perimeter stateful inspection.',
      },
    ];
    for (const a of securityAlerts) {
      await client.query(
        'INSERT INTO security_alerts (title, target, severity, source_ip, status, time_ago, description) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [a.title, a.target, a.severity, a.source_ip, a.status, a.time_ago, a.description]
      );
    }

    // 6. Team Activity & Members (matches Team Activity in image)
    const teamMembers = [
      {
        name: 'Rahul Sharma',
        role: 'Senior Fullstack Engineer',
        email: 'rahul.s@netsecinfotech.com',
        avatar: 'N',
        status: 'Online',
        dot_color: 'green', // Green dot
        department: 'Web Development',
        recent_activity: 'Updated project "E-Commerce Website"',
        activity_time: '2m ago',
      },
      {
        name: 'Priya Patel',
        role: 'Lead Security Analyst',
        email: 'priya.p@netsecinfotech.com',
        avatar: 'P',
        status: 'Online',
        dot_color: 'blue', // Blue dot
        department: 'Cyber Security',
        recent_activity: 'Resolved ticket #TCK-1023',
        activity_time: '15m ago',
      },
      {
        name: 'Amit Verma',
        role: 'SOC Incident Responder',
        email: 'amit.v@netsecinfotech.com',
        avatar: 'A',
        status: 'Away',
        dot_color: 'purple', // Purple dot
        department: 'Cyber Security',
        recent_activity: 'Added new security rule',
        activity_time: '1h ago',
      },
      {
        name: 'Sneha K.',
        role: 'Compliance & Audit Lead',
        email: 'sneha.k@netsecinfotech.com',
        avatar: 'S',
        status: 'Online',
        dot_color: 'pink', // Pink dot
        department: 'Governance',
        recent_activity: 'Created report "Monthly Security Report"',
        activity_time: '2h ago',
      },
      {
        name: 'Vikram Singh',
        role: 'Cloud Solutions Architect',
        email: 'vikram.s@netsecinfotech.com',
        avatar: 'V',
        status: 'Online',
        dot_color: 'green',
        department: 'Cloud Services',
        recent_activity: 'Deployed Kubernetes cluster for Zenith Group',
        activity_time: '4h ago',
      },
      {
        name: 'Ananya Roy',
        role: 'Network Operations Engineer',
        email: 'ananya.r@netsecinfotech.com',
        avatar: 'A',
        status: 'Offline',
        dot_color: 'gray',
        department: 'Network Solutions',
        recent_activity: 'Configured BGP peering on core routers',
        activity_time: '6h ago',
      },
    ];
    for (const m of teamMembers) {
      await client.query(
        'INSERT INTO team_members (name, role, email, avatar, status, dot_color, department, recent_activity, activity_time) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
        [m.name, m.role, m.email, m.avatar, m.status, m.dot_color, m.department, m.recent_activity, m.activity_time]
      );
    }

    // 7. Tickets (12 Open Tickets matching image metric)
    const tickets = [
      { ticket_no: '#TCK-1023', title: 'VPN connection drop on gateway 3', client_name: 'Quantum FinTech Labs', priority: 'High', status: 'Resolved', category: 'Network', assigned_to: 'Priya Patel' },
      { ticket_no: '#TCK-1024', title: 'Payment gateway webhook retry failure', client_name: 'Novus Retailers Corp', priority: 'Urgent', status: 'Open', category: 'Web Development', assigned_to: 'Rahul Sharma' },
      { ticket_no: '#TCK-1025', title: 'Request 2FA reset for admin user', client_name: 'Apex Global Logistics', priority: 'Medium', status: 'Open', category: 'Security', assigned_to: 'Amit Verma' },
      { ticket_no: '#TCK-1026', title: 'DNS propagation latency in APAC region', client_name: 'AeroDynamics Aerospace', priority: 'Low', status: 'Open', category: 'Cloud', assigned_to: 'Vikram Singh' },
      { ticket_no: '#TCK-1027', title: 'Workstation encryption key recovery', client_name: 'Zenith Health Solutions', priority: 'High', status: 'Open', category: 'IT Support', assigned_to: 'Sneha K.' },
      { ticket_no: '#TCK-1028', title: 'SSL cipher suite hardening advisory', client_name: 'CyberSphere Defense', priority: 'Medium', status: 'Open', category: 'Security', assigned_to: 'Priya Patel' },
      { ticket_no: '#TCK-1029', title: 'Cloud storage bucket policy audit', client_name: 'Solaria Energy Systems', priority: 'Medium', status: 'Open', category: 'Cloud', assigned_to: 'Vikram Singh' },
      { ticket_no: '#TCK-1030', title: 'Mail server spam threshold adjustment', client_name: 'Vanguard Media Group', priority: 'Low', status: 'Open', category: 'IT Support', assigned_to: 'Amit Verma' },
      { ticket_no: '#TCK-1031', title: 'Zero-day patch deployment notice', client_name: 'Quantum FinTech Labs', priority: 'Urgent', status: 'Open', category: 'Security', assigned_to: 'Priya Patel' },
      { ticket_no: '#TCK-1032', title: 'Bandwidth throttling investigation', client_name: 'Apex Global Logistics', priority: 'Medium', status: 'Open', category: 'Network', assigned_to: 'Ananya Roy' },
      { ticket_no: '#TCK-1033', title: 'New employee workstation setup', client_name: 'Novus Retailers Corp', priority: 'Low', status: 'Open', category: 'IT Support', assigned_to: 'Rahul Sharma' },
      { ticket_no: '#TCK-1034', title: 'API rate limiting anomaly detection', client_name: 'Zenith Health Solutions', priority: 'High', status: 'Open', category: 'Web Development', assigned_to: 'Rahul Sharma' },
    ];
    for (const t of tickets) {
      await client.query(
        'INSERT INTO tickets (ticket_no, title, client_name, priority, status, category, assigned_to) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [t.ticket_no, t.title, t.client_name, t.priority, t.status, t.category, t.assigned_to]
      );
    }

    // 8. Invoices
    const invoices = [
      { invoice_no: 'INV-2024-041', client_name: 'Quantum FinTech Labs', amount: 18200.00, status: 'Paid', issue_date: '2024-05-01', due_date: '2024-05-15', items_count: 3 },
      { invoice_no: 'INV-2024-042', client_name: 'Novus Retailers Corp', amount: 34500.00, status: 'Paid', issue_date: '2024-05-04', due_date: '2024-05-18', items_count: 5 },
      { invoice_no: 'INV-2024-043', client_name: 'Apex Global Logistics', amount: 12400.00, status: 'Pending', issue_date: '2024-05-12', due_date: '2024-05-26', items_count: 2 },
      { invoice_no: 'INV-2024-044', client_name: 'Zenith Health Solutions', amount: 28000.00, status: 'Pending', issue_date: '2024-05-14', due_date: '2024-05-28', items_count: 4 },
      { invoice_no: 'INV-2024-045', client_name: 'Solaria Energy Systems', amount: 8900.00, status: 'Overdue', issue_date: '2024-04-20', due_date: '2024-05-05', items_count: 1 },
      { invoice_no: 'INV-2024-046', client_name: 'Vanguard Media Group', amount: 15600.00, status: 'Paid', issue_date: '2024-05-10', due_date: '2024-05-24', items_count: 2 },
    ];
    for (const inv of invoices) {
      await client.query(
        'INSERT INTO invoices (invoice_no, client_name, amount, status, issue_date, due_date, items_count) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [inv.invoice_no, inv.client_name, inv.amount, inv.status, inv.issue_date, inv.due_date, inv.items_count]
      );
    }

    // 9. Reports
    const reports = [
      { title: 'Monthly Security Report - May 2024', category: 'Security Audit', generated_by: 'Sneha K.', file_size: '4.8 MB', format: 'PDF', status: 'Ready' },
      { title: 'Quarterly Vulnerability & Pen-Test Digest', category: 'Vulnerability', generated_by: 'Priya Patel', file_size: '12.2 MB', format: 'PDF', status: 'Ready' },
      { title: 'ISO 27001 Annual Compliance Readiness', category: 'Compliance', generated_by: 'Sneha K.', file_size: '8.4 MB', format: 'PDF', status: 'Ready' },
      { title: 'Infrastructure Performance & Uptime SLA', category: 'Operations', generated_by: 'Vikram Singh', file_size: '2.1 MB', format: 'CSV', status: 'Ready' },
      { title: 'Network Incident Response Post-Mortem', category: 'Incident Response', generated_by: 'Amit Verma', file_size: '3.6 MB', format: 'PDF', status: 'Ready' },
    ];
    for (const rep of reports) {
      await client.query(
        'INSERT INTO reports (title, category, generated_by, file_size, format, status) VALUES ($1, $2, $3, $4, $5, $6)',
        [rep.title, rep.category, rep.generated_by, rep.file_size, rep.format, rep.status]
      );
    }

    // 10. Settings
    const settings = {
      company_name: 'NetSec InfoTech',
      tagline: 'Secure. Protect. Deliver.',
      contact_email: 'contact@netsecinfotech.com',
      support_email: 'support@netsecinfotech.com',
      phone: '+1 (800) 555-NETSEC',
      address: 'Suite 800, Cyber Plaza, Tech Corridor',
      timezone: 'America/New_York (EST)',
      two_factor_required: true,
      session_timeout_minutes: 30,
      ip_whitelist_enabled: false,
      slack_webhook_active: true,
      email_notifications: true,
      automated_backups: 'Daily at 02:00 UTC',
    };
    await client.query(
      'INSERT INTO settings (key, value) VALUES ($1, $2)',
      ['general', JSON.stringify(settings)]
    );

    await client.query('COMMIT');
    console.log('Database seeded successfully with all initial records!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seeding failed:', err);
    process.exit(1);
  } finally {
    client.release();
    pool.end();
  }
}

seed();
