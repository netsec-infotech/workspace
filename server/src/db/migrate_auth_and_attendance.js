const { pool } = require('./index');

async function migrateAuthAndAttendance() {
  const client = await pool.connect();
  try {
    console.log('Migrating Auth and Attendance tables in PostgreSQL...');
    await client.query('BEGIN');

    // 1. Roles table
    await client.query(`
      CREATE TABLE IF NOT EXISTS roles (
        id SERIAL PRIMARY KEY,
        name VARCHAR(50) UNIQUE NOT NULL,
        description TEXT,
        permissions JSONB DEFAULT '[]'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 2. Users table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        email VARCHAR(150) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'Employee',
        employee_id VARCHAR(50) UNIQUE,
        designation VARCHAR(150),
        department VARCHAR(100),
        avatar_img TEXT,
        phone VARCHAR(50),
        location VARCHAR(100) DEFAULT 'Vadodara, India',
        status VARCHAR(50) DEFAULT 'Active',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 3. Employee Attendance table
    await client.query(`
      CREATE TABLE IF NOT EXISTS employee_attendance (
        id SERIAL PRIMARY KEY,
        employee_id VARCHAR(50) NOT NULL,
        user_id INT REFERENCES users(id) ON DELETE CASCADE,
        date DATE NOT NULL,
        check_in VARCHAR(20),
        check_out VARCHAR(20),
        work_hours VARCHAR(20),
        break_time VARCHAR(20) DEFAULT '45m',
        status VARCHAR(50) NOT NULL DEFAULT 'Present',
        location VARCHAR(100) DEFAULT 'Office (Vadodara)',
        notes TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT unique_emp_date UNIQUE (employee_id, date)
      );
    `);

    // 4. Leave balances table
    await client.query(`
      CREATE TABLE IF NOT EXISTS leave_balances (
        id SERIAL PRIMARY KEY,
        employee_id VARCHAR(50) UNIQUE NOT NULL,
        casual_leave_used INT DEFAULT 6,
        casual_leave_total INT DEFAULT 12,
        sick_leave_used INT DEFAULT 4,
        sick_leave_total INT DEFAULT 8,
        earned_leave_used INT DEFAULT 10,
        earned_leave_total INT DEFAULT 18,
        comp_off_used INT DEFAULT 2,
        comp_off_total INT DEFAULT 6,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Seed Roles
    await client.query(`
      INSERT INTO roles (name, description, permissions)
      VALUES 
        ('Super Admin', 'Full system access across all departments and financial records', '["all"]'::jsonb),
        ('Admin', 'Administrator access for management, projects, and HRMS', '["admin", "projects", "hrms", "clients", "services"]'::jsonb),
        ('Employee', 'Standard employee dashboard, task management, attendance, leave, performance', '["employee_dashboard", "attendance", "leaves", "tasks", "projects", "calendar"]'::jsonb),
        ('HR Manager', 'HRMS operations, attendance approvals, payroll, employee records', '["hrms", "attendance", "payroll", "employees"]'::jsonb)
      ON CONFLICT (name) DO UPDATE 
      SET description = EXCLUDED.description, permissions = EXCLUDED.permissions;
    `);

    // Seed Users
    // 1) Super Admin: admin@netsecinfotech.com / Admin@123
    // 2) Employee Himanshu Chavda: himanshu@netsecinfotech.com (or employee@netsecinfotech.com) / Admin@123
    await client.query(`
      INSERT INTO users (name, email, password, role, employee_id, designation, department, avatar_img, phone, location, status)
      VALUES 
        (
          'NetSec Admin',
          'admin@netsecinfotech.com',
          'Admin@123',
          'Super Admin',
          'ADM001',
          'Super Administrator',
          'Executive',
          '',
          '+91 98765 43210',
          'Vadodara, India',
          'Active'
        ),
        (
          'Himanshu Chavda',
          'himanshu@netsecinfotech.com',
          'Admin@123',
          'Employee',
          'EMP001',
          'Full Stack Developer',
          'Development',
          '',
          '+91 98765 00000',
          'Vadodara, India',
          'Active'
        ),
        (
          'Himanshu Chavda',
          'employee@netsecinfotech.com',
          'Admin@123',
          'Employee',
          'EMP002',
          'Full Stack Developer',
          'Development',
          '',
          '+91 98765 00001',
          'Vadodara, India',
          'Active'
        )
      ON CONFLICT (email) DO UPDATE 
      SET password = EXCLUDED.password,
          role = EXCLUDED.role,
          designation = EXCLUDED.designation,
          department = EXCLUDED.department,
          employee_id = EXCLUDED.employee_id;
    `);

    // Get Himanshu user id
    const userRes = await client.query("SELECT id FROM users WHERE employee_id = 'EMP001'");
    const userId = userRes.rows[0]?.id || null;

    // Seed Leave Balances for EMP001 (matching screenshot: Casual 6/12, Sick 4/8, Earned 10/18, Comp Off 2/6)
    await client.query(`
      INSERT INTO leave_balances (employee_id, casual_leave_used, casual_leave_total, sick_leave_used, sick_leave_total, earned_leave_used, earned_leave_total, comp_off_used, comp_off_total)
      VALUES ('EMP001', 6, 12, 4, 8, 10, 18, 2, 6)
      ON CONFLICT (employee_id) DO UPDATE 
      SET casual_leave_used = 6, casual_leave_total = 12,
          sick_leave_used = 4, sick_leave_total = 8,
          earned_leave_used = 10, earned_leave_total = 18,
          comp_off_used = 2, comp_off_total = 6;
    `);

    // Seed May 2024 Attendance Records for EMP001 matching the screenshot exactly!
    // Screenshot details:
    // Total Working Days: 22 of 26 days (85%)
    // Present Days: 20 (85%)
    // Late Days: 2 (8%) -> Day 2, Day 21
    // Absent Days: 1 (4%) -> Day 6
    // On Leave: 3 (12%) -> Day 10, Day 24, Day 25
    // Holidays / Weekends: Sundays and Saturdays (May 4, 5, 11, 12, 18, 19, 26)
    // May 16 is selected: Check In: 09:02 AM, Check Out: 06:15 PM, Work Hours: 9h 13m, Status: Present
    // May 15: 09:18 AM, 06:05 PM, 8h 47m, Present
    // May 14: 09:35 AM, 06:20 PM, 8h 45m, Present
    // May 13: Absent (-)
    // May 12: 09:12 AM, 06:10 PM, 8h 58m, Present

    const may2024Records = [
      { day: '2024-05-01', in: '09:05 AM', out: '06:10 PM', hours: '9h 05m', status: 'Present', notes: 'Working on frontend components' },
      { day: '2024-05-02', in: '09:42 AM', out: '06:30 PM', hours: '8h 48m', status: 'Late', notes: 'Traffic delay on highway' },
      { day: '2024-05-03', in: '09:00 AM', out: '06:15 PM', hours: '9h 15m', status: 'Present', notes: 'Sprint review preparation' },
      { day: '2024-05-04', in: null, out: null, hours: null, status: 'Holiday', notes: 'Saturday Weekend' },
      { day: '2024-05-05', in: null, out: null, hours: null, status: 'Holiday', notes: 'Sunday Weekend' },
      { day: '2024-05-06', in: null, out: null, hours: null, status: 'Absent', notes: 'Emergency medical visit' },
      { day: '2024-05-07', in: '09:08 AM', out: '06:12 PM', hours: '9h 04m', status: 'Present', notes: 'Bug fixing for client portal' },
      { day: '2024-05-08', in: '09:01 AM', out: '06:10 PM', hours: '9h 09m', status: 'Present', notes: 'API integration' },
      { day: '2024-05-09', in: '09:10 AM', out: '06:20 PM', hours: '9h 10m', status: 'Present', notes: 'Security audit review' },
      { day: '2024-05-10', in: null, out: null, hours: null, status: 'Leave', notes: 'Casual Leave approved' },
      { day: '2024-05-11', in: null, out: null, hours: null, status: 'Holiday', notes: 'Saturday Weekend' },
      { day: '2024-05-12', in: '09:12 AM', out: '06:10 PM', hours: '8h 58m', status: 'Present', notes: 'Weekend deployment coverage' },
      { day: '2024-05-13', in: null, out: null, hours: null, status: 'Absent', notes: 'Sick leave unlogged / absent' },
      { day: '2024-05-14', in: '09:35 AM', out: '06:20 PM', hours: '8h 45m', status: 'Present', notes: 'Client meeting & feature delivery' },
      { day: '2024-05-15', in: '09:18 AM', out: '06:05 PM', hours: '8h 47m', status: 'Present', notes: 'Database schema migration' },
      { day: '2024-05-16', in: '09:02 AM', out: '06:15 PM', hours: '9h 13m', status: 'Present', notes: 'Work from office, client meeting' },
      { day: '2024-05-17', in: '09:04 AM', out: '06:14 PM', hours: '9h 10m', status: 'Present', notes: 'Code review' },
      { day: '2024-05-18', in: null, out: null, hours: null, status: 'Holiday', notes: 'Saturday Weekend' },
      { day: '2024-05-19', in: null, out: null, hours: null, status: 'Holiday', notes: 'Sunday Weekend' },
      { day: '2024-05-20', in: '09:00 AM', out: '06:15 PM', hours: '9h 15m', status: 'Present', notes: 'Production monitoring' },
      { day: '2024-05-21', in: '09:38 AM', out: '06:25 PM', hours: '8h 47m', status: 'Late', notes: 'Late check in due to rain' },
      { day: '2024-05-22', in: '09:05 AM', out: '06:10 PM', hours: '9h 05m', status: 'Present', notes: 'Feature enhancements' },
      { day: '2024-05-23', in: '09:02 AM', out: '06:18 PM', hours: '9h 16m', status: 'Present', notes: 'Cloud infrastructure setup' },
      { day: '2024-05-24', in: null, out: null, hours: null, status: 'Leave', notes: 'Earned leave' },
      { day: '2024-05-25', in: null, out: null, hours: null, status: 'Leave', notes: 'Earned leave' },
      { day: '2024-05-26', in: null, out: null, hours: null, status: 'Holiday', notes: 'Sunday Weekend' },
      { day: '2024-05-27', in: '09:03 AM', out: '06:12 PM', hours: '9h 09m', status: 'Present', notes: 'Backend services testing' },
      { day: '2024-05-28', in: '09:06 AM', out: '06:15 PM', hours: '9h 09m', status: 'Present', notes: 'Integration testing' },
      { day: '2024-05-29', in: '09:00 AM', out: '06:10 PM', hours: '9h 10m', status: 'Present', notes: 'Release candidate 2' },
      { day: '2024-05-30', in: '09:04 AM', out: '06:15 PM', hours: '9h 11m', status: 'Present', notes: 'Documentation update' },
      { day: '2024-05-31', in: '09:01 AM', out: '06:12 PM', hours: '9h 11m', status: 'Present', notes: 'Monthly retrospective' }
    ];

    for (const rec of may2024Records) {
      await client.query(`
        INSERT INTO employee_attendance 
          (employee_id, user_id, date, check_in, check_out, work_hours, break_time, status, location, notes)
        VALUES ($1, $2, $3, $4, $5, $6, '45m', $7, 'Office (Vadodara)', $8)
        ON CONFLICT (employee_id, date) DO UPDATE 
        SET check_in = EXCLUDED.check_in,
            check_out = EXCLUDED.check_out,
            work_hours = EXCLUDED.work_hours,
            status = EXCLUDED.status,
            notes = EXCLUDED.notes;
      `, ['EMP001', userId, rec.day, rec.in, rec.out, rec.hours, rec.status, rec.notes]);
    }

    // Also seed today's date if not in May 2024 so checking in today works right now
    const todayStr = new Date().toISOString().split('T')[0];
    await client.query(`
      INSERT INTO employee_attendance 
        (employee_id, user_id, date, check_in, check_out, work_hours, break_time, status, location, notes)
      VALUES ($1, $2, $3, '09:02 AM', '06:15 PM', '9h 13m', '45m', 'Present', 'Office (Vadodara)', 'Work from office, client meeting')
      ON CONFLICT (employee_id, date) DO NOTHING;
    `, ['EMP001', userId, todayStr]);

    await client.query('COMMIT');
    console.log('Auth and Attendance migration & seed completed successfully!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', err);
    throw err;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  migrateAuthAndAttendance()
    .then(() => process.exit(0))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}

module.exports = migrateAuthAndAttendance;
