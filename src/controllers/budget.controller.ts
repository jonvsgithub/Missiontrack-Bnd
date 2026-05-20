import { Request, Response } from 'express';
import { Budget, Department } from '../models';
import { sendSuccess, sendError } from '../utils/helpers';

// GET /api/v1/budgets
export const getBudgets = async (req: Request, res: Response): Promise<void> => {
  try {
    const budgets = await Budget.findAll({
      where: { organization_id: req.user!.organization_id! },
      include: [{ model: Department, as: 'department', attributes: ['id', 'name'] }],
      order: [['fiscal_year', 'DESC']],
    });
    sendSuccess(res, budgets);
  } catch { sendError(res, 'Failed to fetch budgets', 500); }
};

// POST /api/v1/budgets
export const createBudget = async (req: Request, res: Response): Promise<void> => {
  try {
    const { department_id, fiscal_year, total_amount, currency } = req.body;

    const existing = await Budget.findOne({
      where: { organization_id: req.user!.organization_id!, department_id, fiscal_year },
    });
    if (existing) { sendError(res, 'Budget already exists for this department and fiscal year', 409); return; }

    const budget = await Budget.create({
      organization_id: req.user!.organization_id!,
      department_id, fiscal_year: parseInt(fiscal_year),
      total_amount: parseFloat(total_amount),
      allocated_amount: 0,
      remaining_amount: parseFloat(total_amount),
      currency: currency || 'USD',
    });
    sendSuccess(res, budget, 'Budget created', 201);
  } catch { sendError(res, 'Failed to create budget', 500); }
};

// PUT /api/v1/budgets/:id
export const updateBudget = async (req: Request, res: Response): Promise<void> => {
  try {
    const budget = await Budget.findOne({
      where: { id: req.params.id, organization_id: req.user!.organization_id! },
    });
    if (!budget) { sendError(res, 'Budget not found', 404); return; }

    const { total_amount, currency } = req.body;
    const newTotal = parseFloat(total_amount);
    const newRemaining = newTotal - parseFloat(String(budget.allocated_amount));
    await budget.update({ total_amount: newTotal, remaining_amount: newRemaining, currency });
    sendSuccess(res, budget, 'Budget updated');
  } catch { sendError(res, 'Failed to update budget', 500); }
};

// GET /api/v1/budgets/department/:id
export const getBudgetByDepartment = async (req: Request, res: Response): Promise<void> => {
  try {
    const budget = await Budget.findOne({
      where: { department_id: req.params.id, organization_id: req.user!.organization_id!, fiscal_year: new Date().getFullYear() },
      include: [{ model: Department, as: 'department' }],
    });
    sendSuccess(res, budget);
  } catch { sendError(res, 'Failed to fetch department budget', 500); }
};
