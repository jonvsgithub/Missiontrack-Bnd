import sequelize from '../config/database';
import { User, Organization } from '../models';

beforeAll(async () => {
  // Wait for DB connection
  try {
    await sequelize.authenticate();
    // In a real test environment, we would use a separate DB and sync it
    // For this demonstration, we'll ensure we don't drop production data!
    if (process.env.NODE_ENV === 'test') {
       // await sequelize.sync({ force: false }); 
    }
  } catch (error) {
    console.error('Unable to connect to the database:', error);
  }
});

afterAll(async () => {
  await sequelize.close();
});
