import sequelize from './config/database';

async function fix() {
  try {
    console.log('Attempting to drop problematic constraints...');
    await sequelize.query('ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_department_id_fkey1"');
    await sequelize.query('ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_department_id_fkey"');
    console.log('✅ Constraints dropped (if they existed).');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error fixing DB:', err);
    process.exit(1);
  }
}

fix();
