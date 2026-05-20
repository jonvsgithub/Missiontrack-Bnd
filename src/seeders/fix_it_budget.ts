import dotenv from 'dotenv';
import sequelize from '../config/database';
import { Budget, Department } from '../models';

dotenv.config();

const fixItBudget = async () => {
  try {
    console.log('🔄 Repairing IT Department budget...');
    
    await sequelize.authenticate();

    // Find the IT department
    const itDept = await Department.findOne({
      where: { name: 'IT' }
    });

    if (!itDept) {
      console.log('❌ IT Department not found. Please check the name in the database.');
      return;
    }

    // Find the 2026 budget for IT
    const budget = await Budget.findOne({
      where: { 
        department_id: itDept.id,
        fiscal_year: 2026
      }
    });

    if (!budget) {
      console.log('❌ 2026 Budget for IT Department not found.');
      return;
    }

    // Reset to defaults: 0 allocated, 5000 remaining (Total 5000)
    await budget.update({
      allocated_amount: 0,
      remaining_amount: 5000,
      total_amount: 5000
    });

    console.log('✅ IT Department budget reset successfully:');
    console.log('   Total: 5000');
    console.log('   Allocated: 0');
    console.log('   Remaining: 5000');

  } catch (error) {
    console.error('❌ Repair error:', error);
  } finally {
    await sequelize.close();
  }
};

fixItBudget();
