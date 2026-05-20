import { Router } from 'express';
import * as approvalCtrl from '../controllers/approval.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireRoles, requireActiveStatus } from '../middlewares/role.middleware';

const router = Router();
router.use(authenticate, requireActiveStatus);

router.get('/pending', requireRoles('manager', 'hr_officer', 'finance_officer'), approvalCtrl.getPendingApprovals);
router.post('/:missionId/approve', requireRoles('manager', 'hr_officer', 'finance_officer'), approvalCtrl.approveMission);
router.post('/:missionId/reject', requireRoles('manager', 'hr_officer', 'finance_officer'), approvalCtrl.rejectMission);
router.get('/history', requireRoles('manager', 'hr_officer', 'finance_officer'), approvalCtrl.getApprovalHistory);

export default router;
