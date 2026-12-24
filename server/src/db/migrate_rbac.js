const { pool } = require('./index');

async function migrateRBAC() {
  const client = await pool.connect();
  try {
    console.log('Running RBAC migrations on PostgreSQL...');
    await client.query('BEGIN');

    // 1. Ensure permissions column exists in users table
    await client.query(`
      ALTER TABLE users 
      ADD COLUMN IF NOT EXISTS permissions JSONB DEFAULT '[]'::jsonb;
    `);

    // 2. Ensure password exists for all users
    await client.query(`
      UPDATE users SET password = 'Admin@123' WHERE password IS NULL OR password = '';
    `);

    // 3. Update Super Admin permissions
    const adminPerms = [
      'all', 'dashboard', 'services', 'clients', 'projects', 'finance', 'invoices',
      'payments', 'hrms', 'employees', 'attendance', 'leave', 'payroll',
      'performance', 'recruitment', 'documents', 'policies', 'team',
      'calendar', 'reports', 'settings'
    ];

    await client.query(
      `UPDATE users 
       SET permissions = $1, password = 'Admin@123', role = 'Super Admin' 
       WHERE LOWER(email) = 'admin@netsecinfotech.com'`,
      [JSON.stringify(adminPerms)]
    );

    // 4. Update Employee (Himanshu)
    const empPerms = [
      'dashboard', 'projects', 'attendance', 'leave', 'documents',
      'performance', 'calendar', 'tasks', 'tickets'
    ];

    await client.query(
      `UPDATE users 
       SET permissions = $1, password = 'Admin@123', role = 'Employee'
       WHERE LOWER(email) = 'himanshu@netsecinfotech.com' OR LOWER(email) = 'employee@netsecinfotech.com'`,
      [JSON.stringify(empPerms)]
    );

    // 5. Sync any team_members into users table if not already present
    const teamMembers = await client.query('SELECT * FROM team_members');
    for (const tm of teamMembers.rows) {
      if (!tm.email) continue;
      const cleanEmail = tm.email.trim().toLowerCase();
      const existing = await client.query('SELECT id FROM users WHERE LOWER(email) = $1', [cleanEmail]);
      if (existing.rows.length === 0) {
        const isAdm = tm.role === 'Admin' || tm.role === 'Super Admin';
        const role = isAdm ? 'Super Admin' : (tm.role === 'HR' ? 'HR Manager' : 'Employee');
        const perms = isAdm ? adminPerms : empPerms;
        const empId = `EMP-${tm.id}-${Date.now().toString().slice(-4)}`;

        await client.query(
          `INSERT INTO users (name, email, password, role, employee_id, designation, department, avatar_img, phone, location, status, permissions)
           VALUES ($1, $2, 'Admin@123', $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            tm.name,
            cleanEmail,
            role,
            empId,
            tm.designation || tm.role || 'Specialist',
            tm.department || 'Development',
            tm.avatar_img || null,
            tm.phone || '+91 98765 00000',
            tm.location || 'Vadodara, India',
            tm.status || 'Active',
            JSON.stringify(perms)
          ]
        );
      }
    }

    await client.query('COMMIT');
    console.log('RBAC Migration completed successfully!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('RBAC migration failed:', err);
    throw err;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  migrateRBAC()
    .then(() => process.exit(0))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}

module.exports = migrateRBAC;
