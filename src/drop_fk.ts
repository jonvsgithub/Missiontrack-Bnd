
import sequelize from './config/database';

async function fixDb() {
  try {
    await sequelize.authenticate();
    console.log('DB Connected');

    console.log('Attempting to drop constraint documents_reference_id_fkey...');
    await sequelize.query('ALTER TABLE documents DROP CONSTRAINT IF EXISTS documents_reference_id_fkey');
    console.log('Constraint dropped successfully (if it existed)');

    // Also check if there's any other constraint on reference_id
    const [results] = await sequelize.query(`
      SELECT conname 
      FROM pg_constraint 
      WHERE conrelid = 'documents'::regclass 
      AND conname LIKE '%reference_id%';
    `);
    
    if (results.length > 0) {
      console.log('Found additional constraints on reference_id:', results);
      for (const row of results as any[]) {
        console.log(`Dropping ${row.conname}...`);
        await sequelize.query(`ALTER TABLE documents DROP CONSTRAINT IF EXISTS "${row.conname}"`);
      }
    }

    console.log('Database fix complete.');

  } catch (error) {
    console.error('Fix failed:', error);
  } finally {
    await sequelize.close();
  }
}

fixDb();
