const bcrypt = require('bcryptjs');
const { pool } = require('./index');

const MIGRATION_VERSION = '001_production_v1';

async function runMigration() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Version tracking table
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(100) PRIMARY KEY,
        applied_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 2. Atomic document sequences
    await client.query(`
      CREATE TABLE IF NOT EXISTS document_sequences (
        seq_key VARCHAR(100) PRIMARY KEY,
        current_val BIGINT NOT NULL DEFAULT 0,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 3. Audit logs
    await client.query(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id BIGSERIAL PRIMARY KEY,
        user_id INT,
        actor_name VARCHAR(150),
        actor_email VARCHAR(150),
        action VARCHAR(100) NOT NULL,
        entity_type VARCHAR(100) NOT NULL,
        entity_id VARCHAR(100),
        metadata JSONB DEFAULT '{}'::jsonb,
        ip_address VARCHAR(80),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs (entity_type, entity_id);
      CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs (created_at DESC);
    `);

    // 4. Password reset tokens (hashed only)
    await client.query(`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash VARCHAR(255) NOT NULL UNIQUE,
        expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
        used_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 5. Files metadata table (real storage)
    await client.query(`
      CREATE TABLE IF NOT EXISTS files (
        id SERIAL PRIMARY KEY,
        file_uuid VARCHAR(80) UNIQUE NOT NULL,
        original_name VARCHAR(255) NOT NULL,
        storage_key VARCHAR(255) UNIQUE NOT NULL,
        storage_driver VARCHAR(30) DEFAULT 'local',
        mime_type VARCHAR(150) NOT NULL,
        size_bytes BIGINT NOT NULL,
        checksum VARCHAR(128),
        category VARCHAR(100) DEFAULT 'General',
        module VARCHAR(80) DEFAULT 'files',
        entity_type VARCHAR(80),
        entity_id VARCHAR(100),
        visibility VARCHAR(30) DEFAULT 'organization',
        owner_id INT,
        uploaded_by VARCHAR(150),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_files_module ON files (module, entity_id);
    `);

    // 6. Payment allocations & invoice reconciliation columns
    await client.query(`
      ALTER TABLE invoices
        ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(14, 2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS balance_due NUMERIC(14, 2),
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

      ALTER TABLE payments
        ADD COLUMN IF NOT EXISTS invoice_id INT;

      CREATE TABLE IF NOT EXISTS payment_allocations (
        id SERIAL PRIMARY KEY,
        payment_id INT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
        invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
        amount_applied NUMERIC(14, 2) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Backfill invoices.balance_due safely where null
    await client.query(`
      UPDATE invoices
      SET paid_amount = CASE WHEN status = 'Paid' THEN amount ELSE COALESCE(paid_amount, 0) END,
          balance_due = CASE WHEN status = 'Paid' THEN 0 ELSE GREATEST(amount - COALESCE(paid_amount, 0), 0) END
      WHERE balance_due IS NULL;
    `);

    // 7. Reports extra columns for real generated files
    await client.query(`
      ALTER TABLE reports
        ADD COLUMN IF NOT EXISTS file_id INT,
        ADD COLUMN IF NOT EXISTS file_path TEXT,
        ADD COLUMN IF NOT EXISTS parameters JSONB DEFAULT '{}'::jsonb;
    `);

    // 8. Tasks & comments (replaces tasksStore.ts localStorage)
    await client.query(`
      CREATE TABLE IF NOT EXISTS tasks (
        id SERIAL PRIMARY KEY,
        task_code VARCHAR(50) UNIQUE,
        title VARCHAR(255) NOT NULL,
        description TEXT DEFAULT '',
        project_id INT,
        project_name VARCHAR(200) DEFAULT 'Internal',
        priority VARCHAR(30) DEFAULT 'Medium',
        status VARCHAR(40) DEFAULT 'Pending',
        progress INT DEFAULT 0,
        department VARCHAR(100),
        task_type VARCHAR(100) DEFAULT 'General',
        assignee_id INT,
        assignee_name VARCHAR(150),
        assignees JSONB DEFAULT '[]'::jsonb,
        tags JSONB DEFAULT '[]'::jsonb,
        attachments JSONB DEFAULT '[]'::jsonb,
        start_date DATE,
        due_date DATE,
        created_by INT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS task_comments (
        id SERIAL PRIMARY KEY,
        task_id INT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        user_id INT,
        author_name VARCHAR(150) NOT NULL,
        comment TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 9. Calendar events (replaces mock calendar & localStorage)
    await client.query(`
      CREATE TABLE IF NOT EXISTS calendar_events (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT DEFAULT '',
        event_type VARCHAR(50) DEFAULT 'Meeting',
        start_at TIMESTAMP WITH TIME ZONE NOT NULL,
        end_at TIMESTAMP WITH TIME ZONE,
        all_day BOOLEAN DEFAULT FALSE,
        timezone VARCHAR(80) DEFAULT 'Asia/Kolkata',
        location VARCHAR(255),
        client_name VARCHAR(150),
        project_id INT,
        color VARCHAR(40) DEFAULT '#2563eb',
        participants JSONB DEFAULT '[]'::jsonb,
        reminder_minutes INT DEFAULT 30,
        visibility VARCHAR(30) DEFAULT 'organization',
        created_by INT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 10. HRMS Leave Management & Holidays
    await client.query(`
      CREATE TABLE IF NOT EXISTS leave_types (
        id SERIAL PRIMARY KEY,
        name VARCHAR(80) UNIQUE NOT NULL,
        code VARCHAR(20) UNIQUE NOT NULL,
        is_paid BOOLEAN DEFAULT TRUE,
        default_days INT DEFAULT 12,
        description TEXT,
        is_active BOOLEAN DEFAULT TRUE
      );

      CREATE TABLE IF NOT EXISTS leave_requests (
        id SERIAL PRIMARY KEY,
        employee_id VARCHAR(50) NOT NULL,
        user_id INT,
        employee_name VARCHAR(150) NOT NULL,
        department VARCHAR(100),
        leave_type VARCHAR(80) NOT NULL,
        is_paid BOOLEAN DEFAULT TRUE,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        days NUMERIC(5, 1) NOT NULL DEFAULT 1,
        reason TEXT,
        status VARCHAR(40) DEFAULT 'Pending',
        reviewed_by VARCHAR(150),
        reviewed_at TIMESTAMP WITH TIME ZONE,
        review_note TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS holidays (
        id SERIAL PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        holiday_date DATE UNIQUE NOT NULL,
        holiday_type VARCHAR(50) DEFAULT 'Public',
        description TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Seed structural leave types if empty
    const ltDefaults = [
      ['Casual Leave', 'CL', true, 12, 'Personal or short-notice leave'],
      ['Sick Leave', 'SL', true, 8, 'Medical or health-related leave'],
      ['Earned Leave', 'EL', true, 18, 'Accrued annual privilege leave'],
      ['Comp Off', 'CO', true, 6, 'Compensatory off for weekend/holiday work'],
      ['Unpaid Leave', 'LWP', false, 0, 'Leave without pay'],
    ];
    for (const [name, code, isPaid, days, desc] of ltDefaults) {
      await client.query(
        `INSERT INTO leave_types (name, code, is_paid, default_days, description)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (code) DO NOTHING`,
        [name, code, isPaid, days, desc]
      );
    }

    // 11. HRMS Documents & Company Policies
    await client.query(`
      CREATE TABLE IF NOT EXISTS hr_documents (
        id SERIAL PRIMARY KEY,
        employee_id VARCHAR(50),
        employee_name VARCHAR(150),
        title VARCHAR(255) NOT NULL,
        category VARCHAR(100) DEFAULT 'Employee Record',
        file_id INT,
        file_name VARCHAR(255),
        status VARCHAR(40) DEFAULT 'Pending Verification',
        expiry_date DATE,
        verified_by VARCHAR(150),
        verified_at TIMESTAMP WITH TIME ZONE,
        notes TEXT,
        uploaded_by VARCHAR(150),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS company_policies (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        category VARCHAR(100) DEFAULT 'General',
        version VARCHAR(30) DEFAULT '1.0',
        content TEXT,
        file_id INT,
        status VARCHAR(40) DEFAULT 'Active',
        effective_date DATE,
        requires_acknowledgement BOOLEAN DEFAULT TRUE,
        created_by VARCHAR(150),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS policy_acknowledgements (
        id SERIAL PRIMARY KEY,
        policy_id INT NOT NULL REFERENCES company_policies(id) ON DELETE CASCADE,
        user_id INT NOT NULL,
        user_name VARCHAR(150),
        acknowledged_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (policy_id, user_id)
      );
    `);

    // 12. Performance Reviews & Goals
    await client.query(`
      CREATE TABLE IF NOT EXISTS performance_cycles (
        id SERIAL PRIMARY KEY,
        name VARCHAR(150) UNIQUE NOT NULL,
        start_date DATE,
        end_date DATE,
        status VARCHAR(40) DEFAULT 'Active',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS performance_goals (
        id SERIAL PRIMARY KEY,
        cycle_id INT,
        employee_id VARCHAR(50) NOT NULL,
        employee_name VARCHAR(150) NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        target_value VARCHAR(100),
        current_value VARCHAR(100),
        progress INT DEFAULT 0,
        status VARCHAR(40) DEFAULT 'In Progress',
        due_date DATE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS performance_reviews (
        id SERIAL PRIMARY KEY,
        cycle_id INT,
        cycle_name VARCHAR(150),
        employee_id VARCHAR(50) NOT NULL,
        employee_name VARCHAR(150) NOT NULL,
        reviewer_name VARCHAR(150),
        self_assessment TEXT,
        manager_feedback TEXT,
        rating NUMERIC(3, 1),
        status VARCHAR(40) DEFAULT 'Draft',
        submitted_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 13. Recruitment / ATS
    await client.query(`
      CREATE TABLE IF NOT EXISTS job_openings (
        id SERIAL PRIMARY KEY,
        title VARCHAR(200) NOT NULL,
        department VARCHAR(100) NOT NULL,
        location VARCHAR(150) DEFAULT 'Hybrid',
        employment_type VARCHAR(60) DEFAULT 'Full Time',
        experience VARCHAR(80),
        salary_range VARCHAR(100),
        openings_count INT DEFAULT 1,
        description TEXT,
        status VARCHAR(40) DEFAULT 'Open',
        created_by VARCHAR(150),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS candidates (
        id SERIAL PRIMARY KEY,
        job_id INT REFERENCES job_openings(id) ON DELETE SET NULL,
        name VARCHAR(150) NOT NULL,
        email VARCHAR(150) NOT NULL,
        phone VARCHAR(50),
        stage VARCHAR(60) DEFAULT 'Applied',
        source VARCHAR(80) DEFAULT 'Direct',
        experience VARCHAR(80),
        expected_salary VARCHAR(80),
        resume_file_id INT,
        notes TEXT,
        rating NUMERIC(2, 1),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS interviews (
        id SERIAL PRIMARY KEY,
        candidate_id INT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
        interviewer_name VARCHAR(150) NOT NULL,
        scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
        mode VARCHAR(50) DEFAULT 'Video Call',
        location_or_link TEXT,
        status VARCHAR(40) DEFAULT 'Scheduled',
        feedback TEXT,
        rating NUMERIC(2, 1),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 14. Tickets extensions (comments, history, SLA)
    await client.query(`
      ALTER TABLE tickets
        ADD COLUMN IF NOT EXISTS description TEXT,
        ADD COLUMN IF NOT EXISTS sla_due_at TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS resolution_notes TEXT,
        ADD COLUMN IF NOT EXISTS escalated BOOLEAN DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

      CREATE TABLE IF NOT EXISTS ticket_comments (
        id SERIAL PRIMARY KEY,
        ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
        user_id INT,
        author_name VARCHAR(150) NOT NULL,
        comment TEXT NOT NULL,
        is_internal BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS ticket_history (
        id SERIAL PRIMARY KEY,
        ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
        actor_name VARCHAR(150),
        action VARCHAR(100) NOT NULL,
        details TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 15. Notifications
    await client.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id BIGSERIAL PRIMARY KEY,
        user_id INT NOT NULL,
        category VARCHAR(60) DEFAULT 'system',
        title VARCHAR(255) NOT NULL,
        message TEXT DEFAULT '',
        link VARCHAR(255),
        is_read BOOLEAN DEFAULT FALSE,
        read_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, is_read, created_at DESC);
    `);

    // 16. Team Chat (persisted)
    await client.query(`
      CREATE TABLE IF NOT EXISTS chat_channels (
        id SERIAL PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        channel_type VARCHAR(30) DEFAULT 'group',
        member_ids JSONB DEFAULT '[]'::jsonb,
        created_by INT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS chat_messages (
        id BIGSERIAL PRIMARY KEY,
        channel_id INT NOT NULL REFERENCES chat_channels(id) ON DELETE CASCADE,
        sender_id INT,
        sender_name VARCHAR(150) NOT NULL,
        body TEXT NOT NULL,
        file_id INT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_chat_channel ON chat_messages (channel_id, created_at ASC);
    `);

    // 17. Email Logs (never stores passwords/tokens)
    await client.query(`
      CREATE TABLE IF NOT EXISTS email_logs (
        id BIGSERIAL PRIMARY KEY,
        recipient VARCHAR(200) NOT NULL,
        subject VARCHAR(255) NOT NULL,
        template VARCHAR(80),
        provider VARCHAR(40),
        status VARCHAR(40) NOT NULL,
        error_message TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 18. Payroll extra metadata for payslip generation
    await client.query(`
      ALTER TABLE payroll_records
        ADD COLUMN IF NOT EXISTS paid_days NUMERIC(5, 1),
        ADD COLUMN IF NOT EXISTS unpaid_days NUMERIC(5, 1),
        ADD COLUMN IF NOT EXISTS overtime_amount NUMERIC(12, 2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS pf_deduction NUMERIC(12, 2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS esi_deduction NUMERIC(12, 2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS tds_deduction NUMERIC(12, 2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS approved_by VARCHAR(150),
        ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
    `);

    // 19. Seed document sequences safely from existing max values (prevents collisions)
    const ticketCount = await client.query('SELECT COALESCE(MAX(id), 0)::int AS m FROM tickets');
    const projectCount = await client.query('SELECT COALESCE(MAX(id), 0)::int AS m FROM projects');
    const invCount = await client.query("SELECT COALESCE(MAX(id), 0)::int AS m FROM invoices WHERE COALESCE(doc_type, 'invoice') = 'invoice'");
    const qtCount = await client.query("SELECT COALESCE(MAX(id), 0)::int AS m FROM invoices WHERE doc_type = 'quotation'");
    const payCount = await client.query('SELECT COALESCE(MAX(id), 0)::int AS m FROM payments');
    const taskCount = await client.query('SELECT COALESCE(MAX(id), 0)::int AS m FROM tasks');

    const now = new Date();
    const sy = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    const fy = `${String(sy).slice(-2)}-${String(sy + 1).slice(-2)}`;

    const seqSeeds = [
      ['ticket', Math.max(1000, ticketCount.rows[0].m + 100)],
      ['project', projectCount.rows[0].m],
      [`invoice_${fy}`, invCount.rows[0].m],
      [`quotation_${fy}`, qtCount.rows[0].m],
      [`receipt_${fy}`, payCount.rows[0].m],
      ['task', taskCount.rows[0].m],
    ];
    for (const [key, val] of seqSeeds) {
      await client.query(
        `INSERT INTO document_sequences (seq_key, current_val)
         VALUES ($1, $2)
         ON CONFLICT (seq_key) DO NOTHING`,
        [key, val]
      );
    }

    // 20. Hash any plaintext passwords in users table idempotently
    const usersRes = await client.query('SELECT id, password FROM users');
    let hashedCount = 0;
    for (const u of usersRes.rows) {
      const pw = String(u.password || '');
      const isBcrypt = /^\$2[aby]\$\d{2}\$/.test(pw);
      if (!isBcrypt && pw.length > 0) {
        const hash = await bcrypt.hash(pw, 12);
        await client.query('UPDATE users SET password = $1 WHERE id = $2', [hash, u.id]);
        hashedCount++;
      }
    }

    // 21. Strip stock images.unsplash.com URLs from live DB rows
    const cleanTargets = [
      ['users', 'avatar_img'],
      ['team_members', 'avatar_img'],
      ['team_members', 'avatar'],
      ['employees', 'avatar_img'],
      ['tickets', 'assignee_avatar'],
      ['payroll_records', 'avatar'],
    ];
    let cleanedAvatars = 0;
    for (const [table, col] of cleanTargets) {
      const res = await client.query(
        `UPDATE ${table} SET ${col} = NULL WHERE ${col} ILIKE '%images.unsplash.com%'`
      );
      cleanedAvatars += res.rowCount || 0;
    }

    // 22. Ensure default general chat channel exists
    const chCount = await client.query('SELECT COUNT(*)::int AS c FROM chat_channels');
    if (chCount.rows[0].c === 0) {
      await client.query(
        `INSERT INTO chat_channels (name, channel_type) VALUES ('General', 'group'), ('Announcements', 'group')`
      );
    }

    // 23. Record migration
    await client.query(
      `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
      [MIGRATION_VERSION]
    );

    await client.query('COMMIT');
    console.log(`Migration ${MIGRATION_VERSION} completed successfully!`);
    console.log(`- Plaintext passwords hashed: ${hashedCount}`);
    console.log(`- Unsplash avatar URLs cleaned: ${cleanedAvatars}`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration()
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
