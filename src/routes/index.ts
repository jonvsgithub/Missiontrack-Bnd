import { Router } from 'express';
import authRoutes from './auth.routes';
import orgRoutes from './organization.routes';
import deptRoutes from './department.routes';
import userRoutes from './user.routes';
import missionRoutes from './mission.routes';
import approvalRoutes from './approval.routes';
import budgetRoutes from './budget.routes';
import expenseRoutes from './expense.routes';
import notificationRoutes from './notification.routes';
import documentRoutes from './document.routes';
import reportRoutes from './report.routes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/superadmin', orgRoutes); // Both org and analytics under superadmin
router.use('/org/departments', deptRoutes);
router.use('/org', userRoutes);
router.use('/missions', missionRoutes);
router.use('/approvals', approvalRoutes);
router.use('/budgets', budgetRoutes);
router.use('/expenses', expenseRoutes);
router.use('/notifications', notificationRoutes);
router.use('/documents', documentRoutes);
router.use('/reports', reportRoutes);

export default router;
