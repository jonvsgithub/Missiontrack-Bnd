import { Router } from 'express';
import * as budgetCtrl from '../controllers/budget.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireRoles, requireActiveStatus } from '../middlewares/role.middleware';

const router = Router();
router.use(authenticate, requireActiveStatus, requireRoles('finance_officer', 'org_admin'));

router.get('/', budgetCtrl.getBudgets);
router.post('/', budgetCtrl.createBudget);
router.put('/:id', budgetCtrl.updateBudget);
router.get('/department/:id', budgetCtrl.getBudgetByDepartment);

export default router;
