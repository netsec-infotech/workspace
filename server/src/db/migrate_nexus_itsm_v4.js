const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { pool } = require('./index');

const MIGRATION_VERSION = '004_nexus_itsm_v4';

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      CREATE TABLE IF NOT EXISTS itsm_sla_policies (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        name VARCHAR(120) NOT NULL,
        priority VARCHAR(30) NOT NULL,
        response_minutes INT NOT NULL DEFAULT 60,
        resolution_minutes INT NOT NULL DEFAULT 480,
        business_hours_only BOOLEAN DEFAULT TRUE,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(tenant_id, name)
      );

      CREATE TABLE IF NOT EXISTS itsm_assets (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        asset_tag VARCHAR(60) UNIQUE NOT NULL,
        name VARCHAR(180) NOT NULL,
        asset_type VARCHAR(80) NOT NULL DEFAULT 'Server',
        vendor VARCHAR(120) DEFAULT '',
        model VARCHAR(120) DEFAULT '',
        ip_address VARCHAR(60) DEFAULT '',
        assigned_to VARCHAR(150) DEFAULT 'IT Infrastructure',
        location VARCHAR(120) DEFAULT 'Vadodara HQ',
        status VARCHAR(40) DEFAULT 'Active',
        warranty_expiry DATE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS itsm_kb_articles (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        title VARCHAR(220) NOT NULL,
        category VARCHAR(100) DEFAULT 'General',
        content TEXT NOT NULL,
        tags JSONB DEFAULT '[]'::jsonb,
        author_name VARCHAR(150) DEFAULT 'NetSec Team',
        views INT DEFAULT 0,
        is_published BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Seed SLA Policies
    const slaSeeds = [
      ['Critical / P1 Incident', 'Urgent', 15, 120, false],
      ['High Priority SLA', 'High', 60, 360, false],
      ['Standard Business SLA', 'Medium', 240, 1440, true],
      ['Low Priority Request', 'Low', 480, 2880, true],
    ];
    for (const [name, priority, resp, res, bh] of slaSeeds) {
      await client.query(
        `INSERT INTO itsm_sla_policies (tenant_id, name, priority, response_minutes, resolution_minutes, business_hours_only)
         VALUES (1, $1, $2, $3, $4, $5) ON CONFLICT (tenant_id, name) DO NOTHING`,
        [name, priority, resp, res, bh]
      );
    }

    // Seed IT Assets
    const assetCount = await client.query('SELECT COUNT(*)::int AS cnt FROM itsm_assets');
    if (assetCount.rows[0].cnt === 0) {
      const assets = [
        ['AST-001', 'Primary FortiGate 200F Firewall', 'Firewall', 'Fortinet', 'FG-200F', '10.0.0.1', 'SOC Team', 'Vadodara DC', 'Active'],
        ['AST-002', 'NetSec Core ERP Server', 'Server', 'Dell', 'PowerEdge R750', '10.0.1.10', 'DevOps', 'Vadodara DC', 'Active'],
        ['AST-003', 'SIEM Log Collector Node', 'Server', 'HP', 'ProLiant DL380', '10.0.1.25', 'SOC Team', 'Mumbai Cloud', 'Active'],
        ['AST-004', 'Core Distribution Switch', 'Switch', 'Cisco', 'Catalyst 9300', '10.0.0.5', 'NOC Team', 'Vadodara HQ', 'Active'],
        ['AST-005', 'Backup NAS Storage Cluster', 'Storage', 'Synology', 'RS2423+', '10.0.2.40', 'Infra Team', 'Vadodara DC', 'Maintenance'],
      ];
      for (const a of assets) {
        await client.query(
          `INSERT INTO itsm_assets (tenant_id, asset_tag, name, asset_type, vendor, model, ip_address, assigned_to, location, status)
           VALUES (1,$1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (asset_tag) DO NOTHING`,
          a
        );
      }
    }

    // Seed KB Articles
    const kbCount = await client.query('SELECT COUNT(*)::int AS cnt FROM itsm_kb_articles');
    if (kbCount.rows[0].cnt === 0) {
      const kbs = [
        ['Troubleshooting VPN Latency & Disconnects', 'Network', '1. Verify client internet bandwidth and packet loss.\n2. Check FortiGate IPsec/SSL tunnel health metrics.\n3. Review ISP peering and failover to secondary WireGuard gateway.\n4. Restart client tunnel service and collect logs.', ['vpn', 'network', 'latency']],
        ['Password Reset & MFA Re-enrollment SOP', 'Access Control', '1. Verify user identity through registered phone/manager approval.\n2. Issue one-time reset link from User Admin console.\n3. Clear stale MFA tokens and force re-enrollment on next login.', ['mfa', 'password', 'security']],
        ['Responding to High-Severity Brute Force Alerts', 'Cybersecurity', '1. Identify source IP and target endpoint in SIEM console.\n2. Block offending source IP on perimeter firewall.\n3. Audit recent authentication logs for lateral movement.\n4. Notify client SOC contact with incident summary.', ['siem', 'firewall', 'incident']],
        ['Monthly Backup Restoration Drill Checklist', 'Infrastructure', '1. Select latest encrypted PostgreSQL snapshot.\n2. Restore to isolated staging container.\n3. Verify table row counts and application health endpoint.\n4. Document RTO/RPO metrics in compliance log.', ['backup', 'postgres', 'compliance']],
      ];
      for (const [title, cat, content, tags] of kbs) {
        await client.query(
          `INSERT INTO itsm_kb_articles (tenant_id, title, category, content, tags, author_name)
           VALUES (1,$1,$2,$3,$4::jsonb,'NetSec SOC')`,
          [title, cat, content, JSON.stringify(tags)]
        );
      }
    }

    await client.query(
      `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
      [MIGRATION_VERSION]
    );

    await client.query('COMMIT');
    console.log(`Migration ${MIGRATION_VERSION} completed successfully!`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(`Migration ${MIGRATION_VERSION} failed:`, err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

run();
