const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { pool } = require('./index');

const MIGRATION_VERSION = '008_release_2_1_omnichannel';

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      CREATE TABLE IF NOT EXISTS omni_channels (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        channel_key VARCHAR(40) NOT NULL,
        name VARCHAR(120) NOT NULL,
        provider VARCHAR(80) NOT NULL,
        status VARCHAR(40) DEFAULT 'awaiting_credentials',
        account_label VARCHAR(150) DEFAULT '',
        config JSONB DEFAULT '{}'::jsonb,
        required_env JSONB DEFAULT '[]'::jsonb,
        last_verified_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(tenant_id, channel_key)
      );

      CREATE TABLE IF NOT EXISTS omni_conversations (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        channel_type VARCHAR(40) NOT NULL,
        external_id VARCHAR(180),
        customer_name VARCHAR(180) NOT NULL,
        customer_company VARCHAR(180) DEFAULT '',
        customer_email VARCHAR(160) DEFAULT '',
        customer_phone VARCHAR(60) DEFAULT '',
        assigned_to_id INT,
        assigned_to_name VARCHAR(150) DEFAULT 'Unassigned',
        status VARCHAR(30) DEFAULT 'Open',
        priority VARCHAR(20) DEFAULT 'Normal',
        unread_count INT DEFAULT 0,
        linked_lead_id INT REFERENCES crm_leads(id) ON DELETE SET NULL,
        tags JSONB DEFAULT '[]'::jsonb,
        last_message TEXT DEFAULT '',
        last_message_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_omni_conv_tenant ON omni_conversations (tenant_id, channel_type, status);

      CREATE TABLE IF NOT EXISTS omni_messages (
        id BIGSERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        conversation_id INT NOT NULL REFERENCES omni_conversations(id) ON DELETE CASCADE,
        external_message_id VARCHAR(180),
        channel_type VARCHAR(40) NOT NULL,
        direction VARCHAR(20) NOT NULL DEFAULT 'inbound',
        sender_name VARCHAR(150) NOT NULL,
        body TEXT NOT NULL,
        message_type VARCHAR(30) DEFAULT 'text',
        delivery_status VARCHAR(40) DEFAULT 'received',
        metadata JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS omni_templates (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        name VARCHAR(120) NOT NULL,
        channel_type VARCHAR(40) DEFAULT 'whatsapp',
        category VARCHAR(60) DEFAULT 'Sales',
        body TEXT NOT NULL,
        is_approved BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS omni_automation_rules (
        id SERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        name VARCHAR(160) NOT NULL,
        trigger_event VARCHAR(80) NOT NULL,
        keyword VARCHAR(120) DEFAULT '',
        action_type VARCHAR(80) NOT NULL,
        is_active BOOLEAN DEFAULT TRUE,
        run_count INT DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS omni_webhook_events (
        id BIGSERIAL PRIMARY KEY,
        tenant_id INT DEFAULT 1,
        channel_type VARCHAR(40) NOT NULL,
        external_event_id VARCHAR(200) UNIQUE NOT NULL,
        payload JSONB DEFAULT '{}'::jsonb,
        processed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const channels = [
      ['whatsapp', 'WhatsApp Business', 'Meta Cloud API', 'awaiting_credentials', ['WHATSAPP_TOKEN', 'WHATSAPP_PHONE_ID']],
      ['instagram', 'Instagram Business', 'Meta Graph API', 'awaiting_credentials', ['META_APP_ID', 'META_IG_ACCESS_TOKEN']],
      ['facebook', 'Facebook Messenger', 'Meta Graph API', 'awaiting_credentials', ['META_APP_ID', 'META_PAGE_ACCESS_TOKEN']],
      ['gmail', 'Gmail / Google Workspace', 'Google OAuth 2.0', 'awaiting_credentials', ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']],
      ['outlook', 'Microsoft 365 Outlook', 'Microsoft Graph API', 'awaiting_credentials', ['MS_CLIENT_ID', 'MS_CLIENT_SECRET']],
      ['webchat', 'Website Live Chat', 'NetSec Embed Widget', 'operational', []],
    ];
    for (const [key, name, provider, status, reqEnv] of channels) {
      await client.query(
        `INSERT INTO omni_channels (tenant_id, channel_key, name, provider, status, required_env)
         VALUES (1, $1, $2, $3, $4, $5::jsonb)
         ON CONFLICT (tenant_id, channel_key) DO NOTHING`,
        [key, name, provider, status, JSON.stringify(reqEnv)]
      );
    }

    const tplCnt = await client.query('SELECT COUNT(*)::int AS cnt FROM omni_templates');
    if (tplCnt.rows[0].cnt === 0) {
      await client.query(`
        INSERT INTO omni_templates (tenant_id, name, channel_type, category, body, is_approved)
        VALUES
          (1, 'Intro Discovery Call', 'whatsapp', 'Sales', 'Hello {{name}}, thanks for reaching out to NetSec Global Security! Would you like to schedule a quick 15-min call to discuss your IT & cybersecurity requirements?', TRUE),
          (1, 'Proposal Follow-Up', 'email', 'Sales', 'Hi {{name}}, just checking in on the proposal we shared for {{company}}. Happy to walk through any questions or tailor the scope.', TRUE),
          (1, 'Support Ticket Received', 'webchat', 'Support', 'Thanks for contacting NetSec Support! Our engineering team has received your inquiry and will respond within our SLA window.', TRUE);
      `);
    }

    const autoCnt = await client.query('SELECT COUNT(*)::int AS cnt FROM omni_automation_rules');
    if (autoCnt.rows[0].cnt === 0) {
      await client.query(`
        INSERT INTO omni_automation_rules (tenant_id, name, trigger_event, keyword, action_type, is_active)
        VALUES
          (1, 'Auto-tag Cybersecurity Inquiries', 'incoming_message', 'firewall,soc,security', 'add_tag', TRUE),
          (1, 'Unassigned Conversation Alert', 'conversation_unassigned', '', 'notify_manager', TRUE);
      `);
    }

    const convCnt = await client.query('SELECT COUNT(*)::int AS cnt FROM omni_conversations');
    if (convCnt.rows[0].cnt === 0) {
      const leadRes = await client.query('SELECT id, company_name, contact_person, business_email, business_phone FROM crm_leads ORDER BY id ASC LIMIT 1');
      const l = leadRes.rows[0] || { id: null, company_name: 'Sample Prospect', contact_person: 'Website Visitor', business_email: 'visitor@example.com', business_phone: '+91 98000 00000' };
      const ins = await client.query(
        `INSERT INTO omni_conversations (tenant_id, channel_type, customer_name, customer_company, customer_email, customer_phone, status, priority, unread_count, linked_lead_id, tags, last_message)
         VALUES (1, 'webchat', $1, $2, $3, $4, 'Open', 'High', 1, $5, $6::jsonb, $7) RETURNING id`,
        [l.contact_person, l.company_name, l.business_email, l.business_phone, l.id, JSON.stringify(['Sales', 'Cybersecurity']), 'We need network infrastructure & firewall support for our office.']
      );
      await client.query(
        `INSERT INTO omni_messages (tenant_id, conversation_id, channel_type, direction, sender_name, body, delivery_status)
         VALUES (1, $1, 'webchat', 'inbound', $2, 'We need network infrastructure & firewall support for our office.', 'received')`,
        [ins.rows[0].id, l.contact_person]
      );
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
