import sequelize from './src/config/database';
import { Organization, User, MissionRequest } from './src/models';

async function checkCounts() {
  try {
    await sequelize.authenticate();
    const totalOrgs = await Organization.count();
    const pendingOrgs = await Organization.count({ where: { status: 'pending' } });
    const approvedOrgs = await Organization.count({ where: { status: 'approved' } });
    const suspendedOrgs = await Organization.count({ where: { status: 'suspended' } });
    const rejectedOrgs = await Organization.count({ where: { status: 'rejected' } });
    const totalUsers = await User.count({ where: { role: { $ne: 'super_admin' } } });
    const totalMissions = await MissionRequest.count();

    console.log('Database Counts:');
    console.log('Total Orgs:', totalOrgs);
    console.log('Pending Orgs:', pendingOrgs);
    console.log('Approved Orgs:', approvedOrgs);
    console.log('Suspended Orgs:', suspendedOrgs);
    console.log('Rejected Orgs:', rejectedOrgs);
    console.log('Total Users (excluding super_admin):', totalUsers);
    console.log('Total Missions:', totalMissions);

  } catch (error) {
    console.error('Error checking counts:', error);
  } finally {
    await sequelize.close();
  }
}

checkCounts();
