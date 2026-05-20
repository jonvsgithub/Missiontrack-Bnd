import { Organization, User } from './models';

async function testQuery() {
  try {
    console.log('Testing Organization fetch with include...');
    const orgs = await Organization.findAndCountAll({
      include: [{ 
        model: User, 
        as: 'users', 
        attributes: ['id', 'first_name', 'last_name', 'email', 'role'], 
        where: { role: 'org_admin' }, 
        required: false 
      }],
      limit: 5
    });
    console.log('✅ Found', orgs.count, 'organizations.');
    console.log('Data sample:', JSON.stringify(orgs.rows[0], null, 2));
    process.exit(0);
  } catch (err) {
    console.error('❌ Query failed:', err);
    process.exit(1);
  }
}

testQuery();
