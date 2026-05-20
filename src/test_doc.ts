
import { Document, Organization, User } from './models';
import sequelize from './config/database';

async function testDoc() {
  try {
    await sequelize.authenticate();
    console.log('DB Connected');

    const org = await Organization.findOne();
    const user = await User.findOne();

    if (!org || !user) {
      console.log('No org or user found to test with');
      return;
    }

    console.log(`Testing with Org ID: ${org.id}, User ID: ${user.id}`);

    try {
      const doc = await Document.create({
        organization_id: org.id,
        uploaded_by: user.id,
        reference_id: org.id,
        reference_type: 'organization',
        document_type: 'business_license',
        file_name: 'test.pdf',
        file_url: '/uploads/test.pdf',
        file_size: 1024,
        mime_type: 'application/pdf'
      });
      console.log('Document created successfully:', doc.id);
      await doc.destroy();
      console.log('Test document cleaned up');
    } catch (err: any) {
      console.error('FAILED TO CREATE DOCUMENT:', err.message);
      if (err.errors) {
        err.errors.forEach((e: any) => console.error(` - Field ${e.path}: ${e.message}`));
      }
    }

  } catch (error) {
    console.error('Test script failed:', error);
  } finally {
    await sequelize.close();
  }
}

testDoc();
