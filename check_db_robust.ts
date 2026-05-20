import { Organization, Document, User } from './src/models';
import sequelize from './src/config/database';

async function check() {
  try {
    const orgs = await Organization.findAll();
    console.log('Total Organizations:', orgs.length);
    orgs.forEach(o => console.log(`- ${o.name} (${o.status}) ID: ${o.id}`));

    const targetOrg = orgs.find(o => o.name.includes('Bank of Kigali'));
    if (!targetOrg) {
      console.log('Target organization not found');
      return;
    }

    console.log('\n--- Details for Bank of Kigali ---');
    const fullOrg = await Organization.findByPk(targetOrg.id, {
      include: [
        { model: User, as: 'users' },
        { model: Document, as: 'documents' }
      ]
    });

    if (fullOrg) {
      console.log('Users found:', (fullOrg as any).users?.length || 0);
      console.log('Documents found via association:', (fullOrg as any).documents?.length || 0);
    }

    const docsManual = await Document.findAll({
      where: { organization_id: targetOrg.id }
    });
    console.log('Documents found via manual query (organization_id):', docsManual.length);

    const docsByRef = await Document.findAll({
      where: { reference_id: targetOrg.id, reference_type: 'organization' }
    });
    console.log('Documents found via manual query (reference_id/type):', docsByRef.length);

    if (docsManual.length > 0) {
        console.log('First Doc Details:', JSON.stringify(docsManual[0], null, 2));
    }

  } catch (err) {
    console.error('Error in script:', err);
  } finally {
    await sequelize.close();
  }
}

check();
