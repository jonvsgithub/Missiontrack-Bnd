import { Router } from 'express';
import * as orgCtrl from '../controllers/organization.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireRoles, requireActiveStatus } from '../middlewares/role.middleware';

const router = Router();

router.use(authenticate, requireActiveStatus, requireRoles('super_admin'));

router.get('/organizations', orgCtrl.getAllOrganizations);
router.get('/analytics', orgCtrl.getPlatformAnalytics);
router.get('/organizations/:id', orgCtrl.getOrganizationById);
router.patch('/organizations/:id/approve', orgCtrl.approveOrganization);
router.patch('/organizations/:id/reject', orgCtrl.rejectOrganization);
router.patch('/organizations/:id/suspend', orgCtrl.suspendOrganization);
router.patch('/organizations/:id/reactivate', orgCtrl.reactivateOrganization);

export default router;
