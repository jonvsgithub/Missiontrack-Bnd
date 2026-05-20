import { Router } from 'express';
import * as reportCtrl from '../controllers/report.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireRoles, requireActiveStatus } from '../middlewares/role.middleware';

const router = Router();
router.use(authenticate, requireActiveStatus);

router.get('/org', requireRoles('org_admin'), reportCtrl.getOrgAdminReport);
router.get('/org-admin', requireRoles('org_admin'), reportCtrl.getOrgAdminReport);
router.get('/finance', requireRoles('finance_officer'), reportCtrl.getFinanceReport);
router.get('/manager', requireRoles('manager'), reportCtrl.getManagerReport);
router.get('/hr', requireRoles('hr_officer'), reportCtrl.getHRReport);
router.get('/superadmin', requireRoles('super_admin'), reportCtrl.getOrgAdminReport);

export default router;
