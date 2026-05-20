
import sequelize from './config/database';

async function checkConstraints() {
  try {
    await sequelize.authenticate();
    console.log('DB Connected');

    const [results] = await sequelize.query(`
      SELECT
        conname AS constraint_name,
        confrelid::regclass AS referenced_table,
        af.attname AS referencing_column,
        cf.attname AS referenced_column
      FROM pg_constraint c
      JOIN pg_attribute af ON af.attnum = ANY(c.conkey) AND af.attrelid = c.conrelid
      JOIN pg_attribute cf ON cf.attnum = ANY(c.confkey) AND cf.attrelid = c.confrelid
      WHERE c.conrelid = 'documents'::regclass;
    `);

    console.log('Constraints on documents table:');
    console.table(results);

  } catch (error) {
    console.error('Check failed:', error);
  } finally {
    await sequelize.close();
  }
}

checkConstraints();
