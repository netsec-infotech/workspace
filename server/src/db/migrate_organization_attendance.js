const db = require('./index');

async function seedOrganizationAttendance() {
  console.log('Seeding organization attendance records...');
  const usersRes = await db.query(
    "SELECT id, employee_id, name, department, role FROM users WHERE employee_id IS NOT NULL ORDER BY id"
  );
  const users = usersRes.rows;

  const dates = [
    '2026-10-30', // today
    '2026-10-29',
    '2026-10-28',
    '2024-05-16', // user screenshot reference date
    '2024-05-15',
  ];

  for (const date of dates) {
    for (let i = 0; i < users.length; i++) {
      const u = users[i];
      let status = 'Present';
      let check_in = '09:05 AM';
      let check_out = '06:15 PM';
      let work_hours = '9h 10m';
      let location = 'Office';

      if (i % 6 === 3) {
        status = 'Late';
        check_in = '09:50 AM';
        check_out = '06:30 PM';
        work_hours = '8h 40m';
      } else if (i % 7 === 5) {
        status = 'On Leave';
        check_in = '-';
        check_out = '-';
        work_hours = '-';
        location = '-';
      } else if (i % 11 === 10) {
        status = 'Absent';
        check_in = '-';
        check_out = '-';
        work_hours = '-';
        location = '-';
      } else if (i % 4 === 2) {
        location = 'Remote';
      }

      await db.query(
        `INSERT INTO employee_attendance (employee_id, user_id, date, check_in, check_out, work_hours, break_time, status, location, notes)
         VALUES ($1, $2, $3, $4, $5, $6, '45m', $7, $8, 'Regular biometric check-in')
         ON CONFLICT (employee_id, date) DO UPDATE
         SET check_in = EXCLUDED.check_in,
             check_out = EXCLUDED.check_out,
             work_hours = EXCLUDED.work_hours,
             status = EXCLUDED.status,
             location = EXCLUDED.location`,
        [u.employee_id, u.id, date, check_in, check_out, work_hours, status, location]
      );
    }
  }

  console.log(`Successfully seeded attendance records for ${users.length} users across ${dates.length} dates!`);
  process.exit(0);
}

seedOrganizationAttendance().catch((err) => {
  console.error('Migration error:', err);
  process.exit(1);
});
