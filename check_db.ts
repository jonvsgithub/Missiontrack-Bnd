import { Organization, Document, User } from './src/models';
import sequelize from './src/config/database';

async function checkDocs() {
  try {
    const org = await Organization.findOne({
      where: { name: 'Bank of Kigali Plc' }, // Based on the screenshot
      include: [
        { model: Document, as: 'documents' },
        { model: User, as: 'users' }
      ]
    });

    if (!org) {
      console.log('Organization "Bank of Kigali Plc" not found');
      return;
    }

    console.log('Organization found:', org.id);
    console.log('Status:', org.status);
    console.log('Documents count:', org.documents?.length || 0);
    
    if (org.documents) {
        org.documents.forEach((doc: any) => {
            console.log(' - Document:', doc.file_name, 'URL:', doc.file_url, 'OrgID:', doc.organization_id);
        });
    }

    const allDocs = await Document.findAll({ where: { organization_id: org.id } });
    console.log('All documents for this org_id in DB:', allDocs.length);

  } catch (err) {
    console.error(err);
  } finally {
    await sequelize.close();
  }
}

checkDocs();
