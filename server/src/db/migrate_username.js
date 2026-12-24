const path = require('path');
const db = require(path.resolve('server/src/db'));

async function migrateUsername() {
  console.log('Running username migration...');
  
  await db.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(100);
  `);
  
  await db.query(`
    ALTER TABLE team_members ADD COLUMN IF NOT EXISTS username VARCHAR(100);
  `);

  // Populate username for existing users if null
  const { rows } = await db.query("SELECT id, name, email FROM users WHERE username IS NULL");
  for (const u of rows) {
    const derived = u.email ? u.email.split('@')[0] : u.name.toLowerCase().replace(/\s+/g, '.');
    await db.query("UPDATE users SET username = $1 WHERE id = $2", [derived, u.id]);
    await db.query("UPDATE team_members SET username = $1 WHERE email = $2", [derived, u.email]);
  }

  console.log(`Updated username for ${rows.length} existing users.`);
  
  // Verify
  const sample = await db.query("SELECT id, name, email, username, role FROM users LIMIT 5");
  console.log('Sample users with username:', sample.rows);
  
  process.exit(0);
}

migrateUsername().catch((err) => {
  console.error('Migration error:', err);
  process.exit(1);
});
