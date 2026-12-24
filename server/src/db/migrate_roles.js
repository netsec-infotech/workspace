const db = require('./index');

async function migrateRoles() {
  try {
    console.log('--- Migrating Roles & Permissions in PostgreSQL ---');

    // Add status, user_count, icon_type if not exists
    await db.query(`
      ALTER TABLE roles 
      ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'Active',
      ADD COLUMN IF NOT EXISTS user_count INTEGER DEFAULT 0,
      ADD COLUMN IF NOT EXISTS icon_type VARCHAR(50) DEFAULT 'shield';
    `);

    // Master modules list matching sidebar and screenshot
    const allModules = [
      'dashboard', 'services', 'clients', 'projects', 'finance', 
      'invoices', 'expenses', 'payments', 'employees', 'attendance', 
      'leave', 'payroll', 'performance', 'recruitment', 'documents', 
      'policies', 'reports', 'settings', 'users_roles', 'team', 
      'tasks', 'calendar'
    ];

    function createPermMatrix(allowedKeys, readonlyKeys = []) {
      const matrix = {};
      allModules.forEach(mod => {
        if (allowedKeys.includes('all') || allowedKeys.includes(mod)) {
          const isReadonly = readonlyKeys.includes(mod);
          matrix[mod] = {
            view: true,
            create: !isReadonly,
            edit: !isReadonly,
            delete: !isReadonly && allowedKeys.includes('all'),
            export: true
          };
        } else {
          matrix[mod] = {
            view: false,
            create: false,
            edit: false,
            delete: false,
            export: false
          };
        }
      });
      return matrix;
    }

    const defaultRoles = [
      {
        name: 'Super Admin',
        description: 'Full system access with all permissions',
        status: 'Active',
        user_count: 5,
        icon_type: 'crown',
        permissions: createPermMatrix(['all'])
      },
      {
        name: 'Admin',
        description: 'Manage users, settings and overall operations',
        status: 'Active',
        user_count: 8,
        icon_type: 'settings',
        permissions: createPermMatrix(['dashboard', 'services', 'clients', 'projects', 'employees', 'attendance', 'leave', 'documents', 'policies', 'reports', 'settings', 'users_roles', 'team', 'tasks', 'calendar'])
      },
      {
        name: 'HR Manager',
        description: 'Manage employees, attendance and payroll',
        status: 'Active',
        user_count: 4,
        icon_type: 'users',
        permissions: createPermMatrix(['dashboard', 'employees', 'attendance', 'leave', 'payroll', 'performance', 'recruitment', 'documents', 'policies', 'reports'])
      },
      {
        name: 'Team Lead',
        description: 'Manage team members and tasks',
        status: 'Active',
        user_count: 6,
        icon_type: 'user-check',
        permissions: createPermMatrix(['dashboard', 'projects', 'employees', 'attendance', 'leave', 'performance', 'tasks', 'calendar'])
      },
      {
        name: 'Employee',
        description: 'Basic access for daily operations',
        status: 'Active',
        user_count: 18,
        icon_type: 'user',
        permissions: createPermMatrix(['dashboard', 'attendance', 'leave', 'documents', 'tasks', 'calendar'], ['dashboard', 'documents'])
      },
      {
        name: 'Client',
        description: 'Client portal access with limited permissions',
        status: 'Active',
        user_count: 3,
        icon_type: 'briefcase',
        permissions: createPermMatrix(['dashboard', 'projects', 'invoices', 'services', 'documents'], ['dashboard', 'projects', 'invoices', 'services', 'documents'])
      },
      {
        name: 'Finance Manager',
        description: 'Manage financial data and reports',
        status: 'Active',
        user_count: 2,
        icon_type: 'bar-chart',
        permissions: createPermMatrix(['dashboard', 'finance', 'invoices', 'expenses', 'payments', 'reports'])
      },
      {
        name: 'Custom Role - Support',
        description: 'Support team access',
        status: 'Inactive',
        user_count: 4,
        icon_type: 'headphones',
        permissions: createPermMatrix(['dashboard', 'clients', 'services', 'reports'], ['services', 'reports'])
      }
    ];

    for (const r of defaultRoles) {
      await db.query(`
        INSERT INTO roles (name, description, status, user_count, icon_type, permissions)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (name) DO UPDATE
        SET description = EXCLUDED.description,
            status = EXCLUDED.status,
            user_count = EXCLUDED.user_count,
            icon_type = EXCLUDED.icon_type,
            permissions = EXCLUDED.permissions
      `, [r.name, r.description, r.status, r.user_count, r.icon_type, JSON.stringify(r.permissions)]);
    }

    console.log('✓ Successfully seeded 8 roles matching screenshot.');
    process.exit(0);
  } catch (err) {
    console.error('Migration error:', err);
    process.exit(1);
  }
}

migrateRoles();
