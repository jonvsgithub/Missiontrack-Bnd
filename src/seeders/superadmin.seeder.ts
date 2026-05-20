import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import sequelize from '../config/database';
import { User, Organization } from '../models';

dotenv.config();

const seedSuperAdmin = async () => {
  try {
    await sequelize.authenticate();
    await sequelize.sync({ alter: true });

    const email = process.env.SUPER_ADMIN_EMAIL || 'superadmin@missiontrack.com';

    const existing = await User.findOne({ where: { email } });
    if (existing) {
      console.log('✅ Super admin already exists:', email);
      return;
    }

    const hashedPassword = await bcrypt.hash(
      process.env.SUPER_ADMIN_PASSWORD || 'SuperAdmin@123',
      12
    );

    await User.create({
      first_name: process.env.SUPER_ADMIN_FIRST_NAME || 'Super',
      last_name: process.env.SUPER_ADMIN_LAST_NAME || 'Admin',
      email,
      password: hashedPassword,
      role: 'super_admin',
      status: 'active',
      organization_id: null,
      department_id: null,
    });

    console.log('✅ Super admin seeded successfully:', email);
  } catch (error) {
    console.error('❌ Seeder error:', error);
  } finally {
    await sequelize.close();
  }
};

seedSuperAdmin();
