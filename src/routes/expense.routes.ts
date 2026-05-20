import { Router } from 'express';
import * as expenseCtrl from '../controllers/expense.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireRoles, requireActiveStatus } from '../middlewares/role.middleware';
import upload from '../config/multer';

const router = Router();
router.use(authenticate, requireActiveStatus);

router.post('/', requireRoles('employee', 'manager'), upload.array('receipts', 10), expenseCtrl.submitExpense);
router.get('/', expenseCtrl.getExpenses);
router.get('/:id', expenseCtrl.getExpenseById);
router.patch('/:id/verify', requireRoles('finance_officer'), expenseCtrl.verifyExpense);
router.patch('/:id/reject', requireRoles('finance_officer'), expenseCtrl.rejectExpense);

export default router;
