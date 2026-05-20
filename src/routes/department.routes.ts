import { Router } from 'express';
import * as deptCtrl from '../controllers/department.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireRoles, requireActiveStatus } from '../middlewares/role.middleware';

const router = Router();

router.use(authenticate, requireActiveStatus);

router.get('/', requireRoles('org_admin', 'finance_officer', 'hr_officer'), deptCtrl.getDepartments);
router.post('/', requireRoles('org_admin'), deptCtrl.createDepartment);
router.put('/:id', requireRoles('org_admin'), deptCtrl.updateDepartment);
router.delete('/:id', requireRoles('org_admin'), deptCtrl.deleteDepartment);

export default router;
