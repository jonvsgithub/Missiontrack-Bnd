import { Request, Response } from 'express';
import { Op } from 'sequelize';
import { Organization, User, MissionRequest, Document, Notification } from '../models';
import { sendSuccess, sendError } from '../utils/helpers';
import { sendWelcomeEmail, sendOrgRejectionEmail } from '../services/email.service';
import sequelize from '../config/database';

// GET /api/v1/superadmin/organizations
export const getAllOrganizations = async (req: Request, res: Response): Promise<void> => {
  try {
    const { status, search, page = 1, limit = 20 } = req.query;
    const where: Record<string, unknown> = {};

    if (status) where.status = status;
    if (search) where.name = { [Op.iLike]: `%${search}%` };

    const offset = (Number(page) - 1) * Number(limit);
    const { count, rows } = await Organization.findAndCountAll({
      where,
      limit: Number(limit),
      offset,
      order: [['createdAt', 'DESC']],
      attributes: {
        include: [
          [sequelize.literal('(SELECT COUNT(*) FROM users WHERE users.organization_id = "Organization".id)'), 'user_count'],
          [sequelize.literal('(SELECT COUNT(*) FROM mission_requests WHERE mission_requests.organization_id = "Organization".id)'), 'mission_count']
        ]
      },
      include: [{ model: User, as: 'users', attributes: ['id', 'first_name', 'last_name', 'email', 'role'], where: { role: 'org_admin' }, required: false }],
    });

    sendSuccess(res, rows, 'Organizations fetched', 200, {
      total: count, page: Number(page), limit: Number(limit), pages: Math.ceil(count / Number(limit)),
    });
  } catch (err) {
    console.error('Fetch Organizations Error:', err);
    sendError(res, 'Failed to fetch organizations', 500);
  }
};

// GET /api/v1/superadmin/organizations/:id
export const getOrganizationById = async (req: Request, res: Response): Promise<void> => {
  try {
    const org = await Organization.findByPk(req.params.id, {
      include: [
        { model: User, as: 'users', attributes: { exclude: ['password', 'reset_token', 'reset_token_expires'] } },
        { model: Document, as: 'documents' },
      ],
    });
    if (!org) { sendError(res, 'Organization not found', 404); return; }
    sendSuccess(res, org);
  } catch (err) {
    console.error('Fetch Organization ID Error:', err);
    sendError(res, 'Failed to fetch organization', 500);
  }
};

// PATCH /api/v1/superadmin/organizations/:id/approve
export const approveOrganization = async (req: Request, res: Response): Promise<void> => {
  try {
    const org = await Organization.findByPk(req.params.id);
    if (!org) { sendError(res, 'Organization not found', 404); return; }
    if (org.status !== 'pending') { sendError(res, 'Organization is not pending', 400); return; }

    await org.update({ status: 'approved' });

    // Activate the org admin
    const admin = await User.findOne({ where: { organization_id: org.id, role: 'org_admin' } });
    if (admin) {
      await admin.update({ status: 'active' });
      sendWelcomeEmail(admin.email, admin.first_name, org.name).catch(() => {});
    }

    sendSuccess(res, { status: 'approved' }, 'Organization approved successfully');
  } catch { sendError(res, 'Failed to approve organization', 500); }
};

// PATCH /api/v1/superadmin/organizations/:id/reject
export const rejectOrganization = async (req: Request, res: Response): Promise<void> => {
  try {
    const { reason } = req.body;
    if (!reason) { sendError(res, 'Rejection reason is required', 400); return; }

    const org = await Organization.findByPk(req.params.id);
    if (!org) { sendError(res, 'Organization not found', 404); return; }

    await org.update({ status: 'rejected', rejection_reason: reason });

    const admin = await User.findOne({ where: { organization_id: org.id, role: 'org_admin' } });
    if (admin) {
      sendOrgRejectionEmail(admin.email, admin.first_name, org.name, reason).catch(() => {});
    }

    sendSuccess(res, { status: 'rejected' }, 'Organization rejected');
  } catch { sendError(res, 'Failed to reject organization', 500); }
};

// PATCH /api/v1/superadmin/organizations/:id/suspend
export const suspendOrganization = async (req: Request, res: Response): Promise<void> => {
  try {
    const org = await Organization.findByPk(req.params.id);
    if (!org) { sendError(res, 'Organization not found', 404); return; }
    await org.update({ status: 'suspended' });
    sendSuccess(res, { status: 'suspended' }, 'Organization suspended');
  } catch { sendError(res, 'Failed to suspend organization', 500); }
};

// PATCH /api/v1/superadmin/organizations/:id/reactivate
export const reactivateOrganization = async (req: Request, res: Response): Promise<void> => {
  try {
    const org = await Organization.findByPk(req.params.id);
    if (!org) { sendError(res, 'Organization not found', 404); return; }
    await org.update({ status: 'approved' });
    sendSuccess(res, { status: 'approved' }, 'Organization reactivated');
  } catch { sendError(res, 'Failed to reactivate organization', 500); }
};

// GET /api/v1/superadmin/analytics
export const getPlatformAnalytics = async (_req: Request, res: Response): Promise<void> => {
  try {
    const [totalOrgs, pendingOrgs, approvedOrgs, suspendedOrgs, totalUsers, totalMissions] = await Promise.all([
      Organization.count(),
      Organization.count({ where: { status: 'pending' } }),
      Organization.count({ where: { status: 'approved' } }),
      Organization.count({ where: { status: { [Op.in]: ['suspended', 'rejected'] } } }),
      User.count({ where: { role: { [Op.ne]: 'super_admin' } } }),
      MissionRequest.count(),
    ]);

    // Monthly Growth for current year
    const currentYear = new Date().getFullYear();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    
    // Using a raw query for better cross-dialect month grouping or simple Sequelize literal
    const monthlyGrowthRaw = await Organization.findAll({
      attributes: [
        [sequelize.fn('EXTRACT', sequelize.literal('MONTH FROM "createdAt"')), 'month'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      ],
      where: sequelize.where(sequelize.fn('EXTRACT', sequelize.literal('YEAR FROM "createdAt"')), currentYear),
      group: [sequelize.fn('EXTRACT', sequelize.literal('MONTH FROM "createdAt"'))],
      order: [[sequelize.fn('EXTRACT', sequelize.literal('MONTH FROM "createdAt"')), 'ASC']],
      raw: true,
    }) as any[];

    // Map to all 12 months
    const monthlyGrowth = monthNames.map((name, index) => {
      const dbMonth = monthlyGrowthRaw.find(m => parseInt(m.month) === index + 1);
      return {
        month: name,
        organizations: dbMonth ? parseInt(dbMonth.count) : 0
      };
    });

    // By industry
    const byIndustry = await Organization.findAll({
      attributes: ['industry', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
      group: ['industry'],
      raw: true,
    });

    sendSuccess(res, {
      stats: { 
        totalOrganizations: totalOrgs, 
        pendingOrganizations: pendingOrgs, 
        activeOrganizations: approvedOrgs, 
        suspendedOrganizations: suspendedOrgs, 
        totalUsers, 
        totalMissionRequests: totalMissions 
      },
      monthlyGrowth,
      byIndustry
    });
  } catch (err) {
    console.error('Fetch Analytics Error:', err);
    sendError(res, 'Failed to fetch analytics', 500);
  }
};

// GET /api/v1/org/dashboard
export const getOrgDashboard = async (req: Request, res: Response): Promise<void> => {
  try {
    const orgId = req.user!.organization_id;
    if (!orgId) {
      sendError(res, 'Organization ID not found', 400);
      return;
    }

    const now = new Date();
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const Budget = sequelize.model('Budget');
    const Department = sequelize.model('Department');

    // 1. Stats
    const [totalEmployees, totalDepartments, activeMissions, pendingApprovals, approvedThisMonth] = await Promise.all([
      User.count({ where: { organization_id: orgId, role: { [Op.ne]: 'org_admin' }, status: 'active' } }),
      Department.count({ where: { organization_id: orgId } }),
      MissionRequest.count({ 
        where: { 
          organization_id: orgId, 
          status: { [Op.in]: ['pending_manager', 'pending_hr', 'pending_finance'] } 
        } 
      }),
      MissionRequest.count({ 
        where: { 
          organization_id: orgId, 
          status: { [Op.in]: ['pending_manager', 'pending_hr', 'pending_finance'] } 
        } 
      }),
      MissionRequest.count({
        where: {
          organization_id: orgId,
          status: 'approved',
          updatedAt: { [Op.gte]: firstDayOfMonth }
        }
      })
    ]);

    // 2. Total Budget Utilized (sum of allocated_amount across all org budgets)
    const budgets = await Budget.findAll({
      where: { organization_id: orgId },
      attributes: ['allocated_amount', 'currency'],
      raw: true
    }) as any[];

    const totalBudgetUtilized = budgets.reduce((sum: number, b: any) => sum + parseFloat(b.allocated_amount || 0), 0);
    const primaryCurrency = budgets.length > 0 ? (budgets[0] as any).currency : 'USD';

    // 3. Recent Missions (8 most recent)
    const recentMissions = await MissionRequest.findAll({
      where: { organization_id: orgId },
      include: [
        { model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name', 'email'] },
        { model: Department, as: 'department', attributes: ['id', 'name'] }
      ],
      limit: 8,
      order: [['createdAt', 'DESC']]
    });

    sendSuccess(res, {
      stats: {
        totalEmployees,
        totalDepartments,
        activeMissions,
        pendingApprovals,
        approvedThisMonth,
        totalBudgetUtilized,
        primaryCurrency
      },
      recentMissions
    });
  } catch (err) {
    console.error('Org Dashboard Error:', err);
    sendError(res, 'Failed to fetch organization dashboard data', 500);
  }
};
