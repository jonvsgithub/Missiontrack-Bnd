import { Request, Response } from 'express';
import { Op } from 'sequelize';
import { Department, User } from '../models';
import { sendSuccess, sendError } from '../utils/helpers';

// GET /api/v1/org/departments
export const getDepartments = async (req: Request, res: Response): Promise<void> => {
  try {
    const departments = await Department.findAll({
      where: { organization_id: req.user!.organization_id! },
      include: [
        { model: User, as: 'manager', attributes: ['id', 'first_name', 'last_name', 'email'] },
        { model: User, as: 'members', attributes: ['id', 'first_name', 'last_name', 'role', 'status'] },
      ],
      order: [['name', 'ASC']],
    });
    sendSuccess(res, departments);
  } catch { sendError(res, 'Failed to fetch departments', 500); }
};

// POST /api/v1/org/departments
export const createDepartment = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, description, manager_id } = req.body;
    const dept = await Department.create({
      organization_id: req.user!.organization_id!,
      name, description, manager_id: manager_id || null,
    });
    // Update manager's department
    if (manager_id) {
      await User.update({ department_id: dept.id }, { where: { id: manager_id } });
    }
    sendSuccess(res, dept, 'Department created', 201);
  } catch { sendError(res, 'Failed to create department', 500); }
};

// PUT /api/v1/org/departments/:id
export const updateDepartment = async (req: Request, res: Response): Promise<void> => {
  try {
    const dept = await Department.findOne({
      where: { id: req.params.id, organization_id: req.user!.organization_id! },
    });
    if (!dept) { sendError(res, 'Department not found', 404); return; }
    const { name, description, manager_id } = req.body;
    await dept.update({ name, description, manager_id: manager_id || null });
    sendSuccess(res, dept, 'Department updated');
  } catch { sendError(res, 'Failed to update department', 500); }
};

// DELETE /api/v1/org/departments/:id
export const deleteDepartment = async (req: Request, res: Response): Promise<void> => {
  try {
    const dept = await Department.findOne({
      where: { id: req.params.id, organization_id: req.user!.organization_id! },
    });
    if (!dept) { sendError(res, 'Department not found', 404); return; }
    await dept.destroy();
    sendSuccess(res, null, 'Department deleted');
  } catch { sendError(res, 'Failed to delete department', 500); }
};
