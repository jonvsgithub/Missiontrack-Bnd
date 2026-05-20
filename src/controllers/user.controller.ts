import { Request, Response } from 'express';
import { Op } from 'sequelize';
import { User, Department, Invitation, MissionRequest } from '../models';
import sequelize from '../config/database';
import { sendSuccess, sendError } from '../utils/helpers';
import { v4 as uuidv4 } from 'uuid';
import { sendInvitationEmail } from '../services/email.service';

// GET /api/v1/org/employees
export const getEmployees = async (req: Request, res: Response): Promise<void> => {
  try {
    const { search, role, status, department_id } = req.query;
    const where: Record<string, unknown> = {
      organization_id: req.user!.organization_id!,
      role: { [Op.ne]: 'super_admin' },
    };

    if (search) {
      where[Op.or as unknown as string] = [
        { first_name: { [Op.iLike]: `%${search}%` } },
        { last_name: { [Op.iLike]: `%${search}%` } },
        { email: { [Op.iLike]: `%${search}%` } },
      ];
    }
    if (role) where.role = role;
    if (status) where.status = status;
    if (department_id) where.department_id = department_id;

    const employees = await User.findAll({
      where,
      attributes: { 
        exclude: ['password', 'reset_token', 'reset_token_expires'],
        include: [
          [
            sequelize.literal(`(
              SELECT COUNT(*)
              FROM mission_requests AS mission
              WHERE
                mission.employee_id = "User".id
            )`),
            'mission_count'
          ],
          [
            sequelize.literal(`(
              SELECT COUNT(*)
              FROM mission_requests AS mission
              WHERE
                mission.employee_id = "User".id
                AND mission.status = 'approved'
            )`),
            'approved_count'
          ],
          [
            sequelize.literal(`(
              SELECT COUNT(*)
              FROM mission_requests AS mission
              WHERE
                mission.employee_id = "User".id
                AND mission.status IN ('pending_manager', 'pending_hr', 'pending_finance')
            )`),
            'pending_count'
          ],
          [
            sequelize.literal(`(
              SELECT COUNT(*)
              FROM mission_requests AS mission
              WHERE
                mission.employee_id = "User".id
                AND mission.status = 'rejected'
            )`),
            'rejected_count'
          ]
        ]
      },
      include: [{ model: Department, as: 'department', attributes: ['id', 'name'] }],
      order: [['createdAt', 'DESC']],
    });
    sendSuccess(res, employees);
  } catch (err) { 
    console.error('Fetch employees error:', err);
    sendError(res, 'Failed to fetch employees', 500); 
  }
};

// PATCH /api/v1/org/employees/:id/update
export const updateEmployee = async (req: Request, res: Response): Promise<void> => {
  try {
    const { role, department_id, job_title } = req.body;

    const user = await User.findOne({
      where: { id: req.params.id, organization_id: req.user!.organization_id! },
    });

    if (!user) {
      sendError(res, 'Employee not found', 404);
      return;
    }

    if (user.role === 'org_admin' || user.role === 'super_admin') {
      sendError(res, 'Cannot edit organization administrators', 403);
      return;
    }

    const allowedRoles = ['employee', 'manager', 'hr_officer', 'finance_officer'];
    if (role && !allowedRoles.includes(role)) {
      sendError(res, 'Invalid role specified', 400);
      return;
    }

    const updates: Record<string, any> = {};
    if (role) updates.role = role;
    if (job_title !== undefined) updates.job_title = job_title;
    if (department_id !== undefined) updates.department_id = department_id || null;

    await user.update(updates);

    const updated = await User.findOne({
      where: { id: req.params.id },
      attributes: { exclude: ['password', 'reset_token', 'reset_token_expires'] },
      include: [{ model: Department, as: 'department', attributes: ['id', 'name'] }],
    });

    sendSuccess(res, updated, 'Employee updated successfully');
  } catch (err) {
    console.error('Update employee error:', err);
    sendError(res, 'Failed to update employee', 500);
  }
};


// PATCH /api/v1/org/employees/:id/deactivate
export const deactivateEmployee = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await User.findOne({
      where: { id: req.params.id, organization_id: req.user!.organization_id! },
    });
    
    if (!user) {
      sendError(res, 'Employee not found', 404);
      return;
    }

    if (user.role === 'org_admin' || user.role === 'super_admin') {
      sendError(res, 'You cannot deactivate this user.', 403);
      return;
    }

    await user.update({ is_active: false });
    sendSuccess(res, null, 'Employee deactivated successfully.');
  } catch (err) {
    console.error('Deactivate error:', err);
    sendError(res, 'Failed to deactivate employee', 500);
  }
};



// PATCH /api/v1/org/employees/:id/reactivate
export const reactivateEmployee = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await User.findOne({
      where: { id: req.params.id, organization_id: req.user!.organization_id! },
    });
    
    if (!user) {
      sendError(res, 'Employee not found', 404);
      return;
    }

    await user.update({ is_active: true });
    sendSuccess(res, null, 'Employee reactivated successfully.');
  } catch (err) {
    console.error('Reactivate error:', err);
    sendError(res, 'Failed to reactivate employee', 500);
  }
};

// GET /api/v1/org/employees/:id
export const getEmployeeById = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await User.findOne({
      where: { id: req.params.id, organization_id: req.user!.organization_id! },
      attributes: { exclude: ['password', 'reset_token', 'reset_token_expires'] },
      include: [{ model: Department, as: 'department' }],
    });
    if (!user) { sendError(res, 'Employee not found', 404); return; }
    sendSuccess(res, user);
  } catch { sendError(res, 'Failed to fetch employee', 500); }
};

// GET /api/v1/org/invitations
export const getInvitations = async (req: Request, res: Response): Promise<void> => {
  try {
    const invitations = await Invitation.findAll({
      where: { organization_id: req.user!.organization_id! },
      include: [{ model: Department, as: 'department', attributes: ['id', 'name'] }],
      order: [['createdAt', 'DESC']],
    });
    sendSuccess(res, invitations);
  } catch { sendError(res, 'Failed to fetch invitations', 500); }
};

// POST /api/v1/org/employees/invite
export const inviteEmployee = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, role, department_id, job_title } = req.body;
    const { organization_id } = req.user!;

    // 1. Validate
    if (!email || !role) {
      sendError(res, 'Email and role are required', 400);
      return;
    }

    // 2. Check if user already exists
    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      sendError(res, 'A user with this email already exists', 409);
      return;
    }

    // 3. Check for pending invitation
    const pendingInv = await Invitation.findOne({ 
      where: { email, organization_id: organization_id as string, status: 'pending' } 
    });
    if (pendingInv) {
      sendError(res, 'An invitation is already pending for this email', 409);
      return;
    }

    // 4. Create Invitation
    const token = uuidv4();
    const expires_at = new Date();
    expires_at.setHours(expires_at.getHours() + 48); // 48 hours

    const invitation = await Invitation.create({
      organization_id: organization_id!,
      department_id: department_id || null,
      job_title: job_title || null,
      email,
      role,
      token,
      expires_at,
      status: 'pending'
    });

    // 5. Send Email
    const org = await Invitation.findOne({ 
        where: { id: invitation.id },
        include: ['organization']
    });
    const orgName = (org as any)?.organization?.name || 'MissionTrack';

    sendInvitationEmail(email, orgName, role, token).catch(err => {
      console.error('Failed to send invitation email:', err);
    });

    sendSuccess(res, invitation, 'Invitation sent successfully', 201);
  } catch (err) {
    console.error('Invite error:', err);
    sendError(res, 'Failed to send invitation', 500);
  }
};

// DELETE /api/v1/org/invitations/:id
export const cancelInvitation = async (req: Request, res: Response): Promise<void> => {
  try {
    const inv = await Invitation.findOne({
      where: { id: req.params.id, organization_id: req.user!.organization_id!, status: 'pending' },
    });
    if (!inv) { sendError(res, 'Invitation not found or already processed', 404); return; }
    await inv.update({ status: 'expired' });
    sendSuccess(res, null, 'Invitation cancelled');
  } catch { sendError(res, 'Failed to cancel invitation', 500); }
};
