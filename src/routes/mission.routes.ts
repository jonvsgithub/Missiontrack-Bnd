import { Router } from 'express';
import * as missionCtrl from '../controllers/mission.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireRoles, requireActiveStatus } from '../middlewares/role.middleware';
import upload from '../config/multer';

const router = Router();
router.use(authenticate, requireActiveStatus);

router.post('/', requireRoles('employee', 'manager'), upload.array('documents', 5), missionCtrl.submitMission);
router.get('/pending', requireRoles('manager', 'hr_officer', 'finance_officer'), missionCtrl.getPendingMissions);
router.get('/hr/dashboard', requireRoles('hr_officer'), missionCtrl.getHRDashboard);
router.get('/finance/dashboard', requireRoles('finance_officer'), missionCtrl.getFinanceDashboard);
router.get('/manager/dashboard', requireRoles('manager'), missionCtrl.getManagerDashboard);
router.get('/employee/dashboard', requireRoles('employee', 'manager'), missionCtrl.getEmployeeDashboard);
router.get('/org', requireRoles('org_admin', 'manager', 'hr_officer', 'finance_officer'), missionCtrl.getOrgMissions);
router.get('/', requireRoles('employee', 'manager'), missionCtrl.getMyMissions);
router.get('/:id', missionCtrl.getMissionById);
router.patch('/:id/cancel', requireRoles('employee', 'manager'), missionCtrl.cancelMission);
router.patch('/:id/resubmit', requireRoles('employee', 'manager'), upload.array('documents', 5), missionCtrl.resubmitMission);
router.delete('/:id', requireRoles('employee', 'manager'), missionCtrl.deleteMission);

export default router;
