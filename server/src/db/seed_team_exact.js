const { pool } = require('./index');

async function seedExactTeamMembers() {
  const client = await pool.connect();
  try {
    console.log('Migrating team_members table and seeding exact 12 members...');
    await client.query('BEGIN');

    // Add extra columns
    await client.query(`
      ALTER TABLE team_members 
      ADD COLUMN IF NOT EXISTS designation VARCHAR(100),
      ADD COLUMN IF NOT EXISTS phone VARCHAR(50),
      ADD COLUMN IF NOT EXISTS joined_date VARCHAR(50),
      ADD COLUMN IF NOT EXISTS avatar_img TEXT,
      ADD COLUMN IF NOT EXISTS avatar_initials VARCHAR(10),
      ADD COLUMN IF NOT EXISTS avatar_color VARCHAR(50);
    `);

    // Clear previous team members
    await client.query('DELETE FROM team_members;');

    // Reset sequence if exists
    try {
      await client.query('ALTER SEQUENCE team_members_id_seq RESTART WITH 1;');
    } catch (e) {
      // Sequence might be named differently
    }

    const members = [
      {
        name: 'Himanshu Chavda',
        designation: 'Project Manager',
        role: 'Admin',
        department: 'Management',
        email: 'himanshu@netsecinfotech.com',
        phone: '+91 98765 43210',
        status: 'Active',
        joined_date: '01 Aug 2024',
        avatar_img: '',
        avatar_initials: 'HC',
        avatar_color: 'bg-blue-600'
      },
      {
        name: 'Rahul Patel',
        designation: 'Senior Developer',
        role: 'Developer',
        department: 'Development',
        email: 'rahul@netsecinfotech.com',
        phone: '+91 98765 43211',
        status: 'Active',
        joined_date: '12 Aug 2024',
        avatar_img: null,
        avatar_initials: 'RP',
        avatar_color: 'bg-blue-600'
      },
      {
        name: 'Karan Shah',
        designation: 'UI/UX Designer',
        role: 'Designer',
        department: 'Design',
        email: 'karan@netsecinfotech.com',
        phone: '+91 98765 43212',
        status: 'Active',
        joined_date: '15 Aug 2024',
        avatar_img: null,
        avatar_initials: 'KS',
        avatar_color: 'bg-purple-600'
      },
      {
        name: 'Meet Joshi',
        designation: 'Mobile App Developer',
        role: 'Developer',
        department: 'Development',
        email: 'meet@netsecinfotech.com',
        phone: '+91 98765 43213',
        status: 'Active',
        joined_date: '20 Aug 2024',
        avatar_img: null,
        avatar_initials: 'MJ',
        avatar_color: 'bg-blue-600'
      },
      {
        name: 'Priya Sharma',
        designation: 'Business Analyst',
        role: 'Analyst',
        department: 'Business',
        email: 'priya@netsecinfotech.com',
        phone: '+91 98765 43214',
        status: 'Active',
        joined_date: '25 Aug 2024',
        avatar_img: '',
        avatar_initials: 'PS',
        avatar_color: 'bg-amber-600'
      },
      {
        name: 'Amit Trivedi',
        designation: 'System Administrator',
        role: 'IT Support',
        department: 'IT / Infrastructure',
        email: 'amit@netsecinfotech.com',
        phone: '+91 98765 43215',
        status: 'Active',
        joined_date: '28 Aug 2024',
        avatar_img: null,
        avatar_initials: 'AT',
        avatar_color: 'bg-blue-600'
      },
      {
        name: 'Divyesh Solanki',
        designation: 'Sales Executive',
        role: 'Sales',
        department: 'Sales & Marketing',
        email: 'divyesh@netsecinfotech.com',
        phone: '+91 98765 43216',
        status: 'Active',
        joined_date: '01 Sep 2024',
        avatar_img: null,
        avatar_initials: 'DS',
        avatar_color: 'bg-indigo-600'
      },
      {
        name: 'Neha Parmar',
        designation: 'HR Executive',
        role: 'HR',
        department: 'Human Resources',
        email: 'neha@netsecinfotech.com',
        phone: '+91 98765 43217',
        status: 'Inactive',
        joined_date: '10 Sep 2024',
        avatar_img: null,
        avatar_initials: 'NP',
        avatar_color: 'bg-blue-600'
      },
      {
        name: 'Vishal Kumar',
        designation: 'QA Engineer',
        role: 'Tester',
        department: 'Quality Assurance',
        email: 'vishal@netsecinfotech.com',
        phone: '+91 98765 43218',
        status: 'Active',
        joined_date: '12 Sep 2024',
        avatar_img: null,
        avatar_initials: 'VK',
        avatar_color: 'bg-blue-600'
      },
      {
        name: 'Sneha Mehta',
        designation: 'Content Writer',
        role: 'Content',
        department: 'Marketing',
        email: 'sneha@netsecinfotech.com',
        phone: '+91 98765 43219',
        status: 'Inactive',
        joined_date: '18 Sep 2024',
        avatar_img: null,
        avatar_initials: 'SM',
        avatar_color: 'bg-purple-600'
      },
      {
        name: 'Aarav Patel',
        designation: 'Cloud Solutions Architect',
        role: 'Developer',
        department: 'Development',
        email: 'aarav@netsecinfotech.com',
        phone: '+91 98765 43220',
        status: 'Active',
        joined_date: '20 Sep 2024',
        avatar_img: null,
        avatar_initials: 'AP',
        avatar_color: 'bg-blue-600'
      },
      {
        name: 'Dev Patel',
        designation: 'Database Administrator',
        role: 'Developer',
        department: 'Development',
        email: 'dev@netsecinfotech.com',
        phone: '+91 98765 43221',
        status: 'Active',
        joined_date: '25 Sep 2024',
        avatar_img: null,
        avatar_initials: 'DP',
        avatar_color: 'bg-indigo-600'
      }
    ];

    for (const m of members) {
      await client.query(`
        INSERT INTO team_members (
          name, designation, role, department, email, phone, status,
          joined_date, avatar_img, avatar_initials, avatar_color, avatar, dot_color
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      `, [
        m.name,
        m.designation,
        m.role,
        m.department,
        m.email,
        m.phone,
        m.status,
        m.joined_date,
        m.avatar_img,
        m.avatar_initials,
        m.avatar_color,
        m.avatar_initials,
        m.status === 'Active' ? 'green' : 'red'
      ]);
    }

    await client.query('COMMIT');
    console.log(`Successfully seeded ${members.length} team members!`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error seeding team members:', err);
  } finally {
    client.release();
    process.exit(0);
  }
}

seedExactTeamMembers();
