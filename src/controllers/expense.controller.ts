import { Request, Response } from 'express';
import { Expense, MissionRequest, User, Budget } from '../models';
import { sendSuccess, sendError } from '../utils/helpers';
import { notifyExpenseApprover, notifyExpenseUpdate } from '../services/notification.service';

// POST /api/v1/expenses
export const submitExpense = async (req: Request, res: Response): Promise<void> => {
  try {
    const { mission_request_id, description, amount, currency, expense_date } = req.body;
    const user = req.user!;

    const mission = await MissionRequest.findOne({
      where: { id: mission_request_id, employee_id: user.id, status: 'approved' },
    });
    if (!mission) { sendError(res, 'Mission not found or not approved', 404); return; }

    let receipt_urls: string[] = [];
    if (req.files && Array.isArray(req.files)) {
      receipt_urls = (req.files as Express.Multer.File[]).map(file => `/uploads/${file.filename}`);
    }

    const expense = await Expense.create({
      mission_request_id, employee_id: user.id,
      organization_id: user.organization_id!,
      description, amount: parseFloat(amount),
      currency: currency || 'USD',
      expense_date: new Date(expense_date),
      receipt_urls, status: 'pending',
    });

    // Notify finance officers
    const financeOfficers = await User.findAll({
      where: { organization_id: user.organization_id!, role: 'finance_officer', status: 'active' },
    });
    const fullUser = await User.findByPk(user.id);
    await Promise.all(financeOfficers.map(fo =>
      notifyExpenseApprover({
        approverId: fo.id,
        orgId: user.organization_id!,
        missionTitle: mission.title,
        employeeName: `${fullUser?.first_name} ${fullUser?.last_name}`,
      })
    ));

    sendSuccess(res, expense, 'Expense submitted', 201);
  } catch { sendError(res, 'Failed to submit expense', 500); }
};

// GET /api/v1/expenses
export const getExpenses = async (req: Request, res: Response): Promise<void> => {
  try {
    const { status, mission_request_id } = req.query;
    const user = req.user!;
    const where: Record<string, unknown> = {};

    if (user.role === 'employee') {
      where.employee_id = user.id;
    } else {
      where.organization_id = user.organization_id!;
    }
    if (status) where.status = status;
    if (mission_request_id) where.mission_request_id = mission_request_id;

    const expenses = await Expense.findAll({
      where,
      include: [
        { model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name', 'email'] },
        { model: MissionRequest, as: 'mission', attributes: ['id', 'title'] },
      ],
      order: [['createdAt', 'DESC']],
    });
    sendSuccess(res, expenses);
  } catch { sendError(res, 'Failed to fetch expenses', 500); }
};

// PATCH /api/v1/expenses/:id/verify
export const verifyExpense = async (req: Request, res: Response): Promise<void> => {
  try {
    const expense = await Expense.findOne({
      where: { id: req.params.id, organization_id: req.user!.organization_id! },
      include: [{ model: MissionRequest, as: 'mission', attributes: ['title', 'department_id'] }],
    });
    if (!expense) { sendError(res, 'Expense not found', 404); return; }

    // Update budget if mission has department
    const mission = (expense as any).mission;
    if (mission && mission.department_id) {
      const budget = await Budget.findOne({
        where: {
          organization_id: req.user!.organization_id!,
          department_id: mission.department_id,
          fiscal_year: new Date(expense.expense_date).getFullYear()
        }
      });
      if (budget) {
        if (expense.status !== 'verified') {
          const amount = parseFloat(String(expense.amount));
          await budget.update({
            allocated_amount: parseFloat(String(budget.allocated_amount)) + amount,
            remaining_amount: parseFloat(String(budget.remaining_amount)) - amount
          });
        }
      }
    }

    await expense.update({ status: 'verified' });

    await notifyExpenseUpdate({
      employeeId: expense.employee_id,
      orgId: req.user!.organization_id!,
      missionTitle: (expense as any).mission?.title,
      status: 'verified',
    });
    sendSuccess(res, expense, 'Expense verified');
  } catch (err) {
    console.error('Verify expense error:', err);
    sendError(res, 'Failed to verify expense', 500);
  }
};

// PATCH /api/v1/expenses/:id/reject
export const rejectExpense = async (req: Request, res: Response): Promise<void> => {
  try {
    const { reason } = req.body;
    const expense = await Expense.findOne({
      where: { id: req.params.id, organization_id: req.user!.organization_id! },
      include: [{ model: MissionRequest, as: 'mission', attributes: ['title'] }],
    });
    if (!expense) { sendError(res, 'Expense not found', 404); return; }
    await expense.update({ status: 'rejected', rejection_reason: reason || null });

    await notifyExpenseUpdate({
      employeeId: expense.employee_id,
      orgId: req.user!.organization_id!,
      missionTitle: (expense as any).mission?.title,
      status: 'rejected',
      reason,
    });
    sendSuccess(res, expense, 'Expense rejected');
  } catch { sendError(res, 'Failed to reject expense', 500); }
};

// GET /api/v1/expenses/:id
export const getExpenseById = async (req: Request, res: Response): Promise<void> => {
  try {
    const expense = await Expense.findOne({
      where: { id: req.params.id, organization_id: req.user!.organization_id! },
      include: [
        { model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name', 'email'] },
        { model: MissionRequest, as: 'mission', attributes: ['id', 'title', 'destination', 'start_date', 'end_date', 'status'] },
      ],
    });
    if (!expense) { sendError(res, 'Expense not found', 404); return; }
    sendSuccess(res, expense);
  } catch { sendError(res, 'Failed to fetch expense details', 500); }
};
