import { Router } from 'express';
import * as userCtrl from '../controllers/user.controller';
import * as orgCtrl from '../controllers/organization.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireRoles, requireActiveStatus } from '../middlewares/role.middleware';

const router = Router();

router.use(authenticate, requireActiveStatus);
router.get('/dashboard', requireRoles('org_admin'), orgCtrl.getOrgDashboard);
router.post('/invite', requireRoles('org_admin'), userCtrl.inviteEmployee);
router.get('/', requireRoles('org_admin', 'manager', 'hr_officer', 'finance_officer'), userCtrl.getEmployees);
router.get('/invitations', requireRoles('org_admin'), userCtrl.getInvitations);
router.delete('/invitations/:id', requireRoles('org_admin'), userCtrl.cancelInvitation);
router.get('/:id', requireRoles('org_admin', 'manager', 'hr_officer', 'finance_officer'), userCtrl.getEmployeeById);
router.patch('/:id/deactivate', requireRoles('org_admin', 'hr_officer'), userCtrl.deactivateEmployee);
router.patch('/:id/reactivate', requireRoles('org_admin', 'hr_officer'), userCtrl.reactivateEmployee);
router.patch('/employees/:id/update', requireRoles('org_admin', 'hr_officer'), userCtrl.updateEmployee);


export default router;
