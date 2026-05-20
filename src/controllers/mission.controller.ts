import { Request, Response } from 'express';
import { Op } from 'sequelize';
import sequelize from '../config/database';
import { MissionRequest, User, Department, ApprovalLog, Document, Expense } from '../models';
import { sendSuccess, sendError } from '../utils/helpers';
import { notifyMissionUpdate, notifyApprover } from '../services/notification.service';

// POST /api/v1/missions
export const submitMission = async (req: Request, res: Response): Promise<void> => {
  try {
    const { title, purpose, destination, start_date, end_date, estimated_budget, currency, transport_mode, accommodation_required, department_id } = req.body;
    const user = req.user!;

    // Manager submitting own mission → skip manager stage, go to HR
    const isManager = user.role === 'manager';
    const initialStatus = isManager ? 'pending_hr' : 'pending_manager';
    const currentApproverRole = isManager ? 'hr_officer' : 'manager';

    const deptId = department_id || user.department_id;
    if (!deptId) {
      sendError(res, 'Department assignment is required. Please contact your administrator if you are not assigned to a department.', 400);
      return;
    }

    const mission = await MissionRequest.create({
      organization_id: user.organization_id!,
      employee_id: user.id,
      department_id: deptId,
      title, purpose, destination,
      start_date: new Date(start_date),
      end_date: new Date(end_date),
      estimated_budget: parseFloat(String(estimated_budget || 0)),
      currency: currency || 'USD',
      transport_mode: transport_mode || 'car',
      accommodation_required: accommodation_required === true || accommodation_required === 'true' || accommodation_required === 1,
      status: initialStatus,
      current_approver_role: currentApproverRole,
    });

    // Handle file uploads
    if (req.files && Array.isArray(req.files)) {
      const files = req.files as Express.Multer.File[];
      const documentTypes = req.body.documentTypes || [];
      const typesArray = Array.isArray(documentTypes) ? documentTypes : [documentTypes];

      await Promise.all(files.map((file, index) =>
        Document.create({
          organization_id: user.organization_id!,
          uploaded_by: user.id,
          reference_id: mission.id,
          reference_type: 'mission_request',
          document_type: typesArray[index] || 'other',
          file_name: file.originalname,
          file_url: `/uploads/${file.filename}`,
          file_size: file.size,
          mime_type: file.mimetype,
        })
      ));
    }

    // Notify the approver
    const approverWhere: Record<string, unknown> = {
      organization_id: user.organization_id!,
      role: currentApproverRole,
      status: 'active',
    };

    let notificationsSent = false;
    if (!isManager && mission.department_id) {
      // Find the manager of this department
      const dept = await Department.findByPk(mission.department_id);
      if (dept?.manager_id) {
        const mgr = await User.findByPk(dept.manager_id);
        const fullUser = await User.findByPk(user.id);
        if (mgr) {
          await notifyApprover({
            approverId: mgr.id,
            orgId: user.organization_id!,
            missionTitle: title,
            employeeName: `${fullUser?.first_name} ${fullUser?.last_name}`,
            type: 'new',
          });
          notificationsSent = true;
        }
      }
    }

    // Fallback: Notify all users with the required role if no specific manager found
    if (!notificationsSent) {
      const approvers = await User.findAll({ where: approverWhere });
      const fullUser = await User.findByPk(user.id);
      await Promise.all(approvers.map(a =>
        notifyApprover({ approverId: a.id, orgId: user.organization_id!, missionTitle: title, employeeName: `${fullUser?.first_name} ${fullUser?.last_name}`, type: 'new' })
      ));
    }

    sendSuccess(res, mission, 'Mission request submitted', 201);
  } catch (err) { console.error(err); sendError(res, 'Failed to submit mission request', 500); }
};

// GET /api/v1/missions
export const getMyMissions = async (req: Request, res: Response): Promise<void> => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const where: Record<string, unknown> = { employee_id: req.user!.id };
    if (status) where.status = status;

    const offset = (Number(page) - 1) * Number(limit);
    const { count, rows } = await MissionRequest.findAndCountAll({
      where,
      limit: Number(limit), offset,
      include: [
        { model: Department, as: 'department', attributes: ['id', 'name'] },
        { model: ApprovalLog, as: 'approvalLogs', include: [{ model: User, as: 'approver', attributes: ['id', 'first_name', 'last_name', 'role'] }] },
      ],
      order: [['createdAt', 'DESC']],
    });
    sendSuccess(res, rows, 'Missions fetched', 200, { total: count, page: Number(page), limit: Number(limit), pages: Math.ceil(count / Number(limit)) });
  } catch { sendError(res, 'Failed to fetch missions', 500); }
};

// GET /api/v1/missions/:id
export const getMissionById = async (req: Request, res: Response): Promise<void> => {
  try {
    const where: Record<string, unknown> = { id: req.params.id };
    if (!['super_admin', 'org_admin'].includes(req.user!.role)) {
      where.organization_id = req.user!.organization_id!;
    }

    const mission = await MissionRequest.findOne({
      where,
      include: [
        { model: User, as: 'employee', attributes: { exclude: ['password', 'reset_token', 'reset_token_expires'] } },
        { model: Department, as: 'department', attributes: ['id', 'name'] },
        { model: ApprovalLog, as: 'approvalLogs', include: [{ model: User, as: 'approver', attributes: ['id', 'first_name', 'last_name', 'role', 'job_title'] }], order: [['acted_at', 'ASC']] },
        { model: Document, as: 'documents' },
      ],
    });
    if (!mission) { sendError(res, 'Mission not found', 404); return; }
    // Count total missions for this employee
    const totalMissions = await MissionRequest.count({
      where: { employee_id: mission.employee_id }
    });

    const missionData = mission.toJSON();
    (missionData as any).totalMissions = totalMissions;

    sendSuccess(res, missionData);
  } catch { sendError(res, 'Failed to fetch mission', 500); }
};

// GET /api/v1/missions/pending (for current approver)
export const getPendingMissions = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    let statusFilter: string;

    switch (user.role) {
      case 'manager': statusFilter = 'pending_manager'; break;
      case 'hr_officer': statusFilter = 'pending_hr'; break;
      case 'finance_officer': statusFilter = 'pending_finance'; break;
      default: sendError(res, 'Not an approver role', 403); return;
    }

    // For managers: only show missions from their assigned department
    let departmentFilter: Record<string, unknown> = {};
    if (user.role === 'manager') {
      const dept = await Department.findOne({ where: { manager_id: user.id } });
      if (!dept) {
        sendSuccess(res, [], 'No department assigned to this manager');
        return;
      }
      departmentFilter = { department_id: dept.id };
    }

    const missions = await MissionRequest.findAll({
      where: { organization_id: user.organization_id!, status: statusFilter, ...departmentFilter },
      include: [
        { model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name', 'email', 'job_title'] },
        { model: Department, as: 'department', attributes: ['id', 'name'] },
        { model: ApprovalLog, as: 'approvalLogs', include: [{ model: User, as: 'approver', attributes: ['id', 'first_name', 'last_name', 'role'] }] },
      ],
      order: [['createdAt', 'ASC']],
    });
    sendSuccess(res, missions);
  } catch { sendError(res, 'Failed to fetch pending missions', 500); }
};

// PATCH /api/v1/missions/:id/cancel
export const cancelMission = async (req: Request, res: Response): Promise<void> => {
  try {
    const mission = await MissionRequest.findOne({
      where: { id: req.params.id, employee_id: req.user!.id },
    });
    if (!mission) { sendError(res, 'Mission not found', 404); return; }
    if (!['pending_manager', 'draft'].includes(mission.status)) {
      sendError(res, 'Mission cannot be cancelled at this stage', 400); return;
    }
    await mission.update({ status: 'cancelled' });
    sendSuccess(res, null, 'Mission cancelled');
  } catch { sendError(res, 'Failed to cancel mission', 500); }
};

// PATCH /api/v1/missions/:id/resubmit
export const resubmitMission = async (req: Request, res: Response): Promise<void> => {
  try {
    const mission = await MissionRequest.findOne({
      where: { id: req.params.id, employee_id: req.user!.id },
    });
    if (!mission) { sendError(res, 'Mission not found', 404); return; }
    if (mission.status !== 'rejected') { sendError(res, 'Only rejected missions can be resubmitted', 400); return; }

    const user = await User.findByPk(req.user!.id);
    if (!user) { sendError(res, 'User not found', 404); return; }

    const { existingDocumentIds, documentTypes, ...updates } = req.body;
    const isManager = user.role === 'manager';

    // Parse numeric and boolean fields from FormData
    const formattedUpdates = {
      ...updates,
      estimated_budget: updates.estimated_budget ? parseFloat(String(updates.estimated_budget)) : mission.estimated_budget,
      accommodation_required: updates.accommodation_required === 'true' || updates.accommodation_required === true || updates.accommodation_required === 1,
      status: isManager ? 'pending_hr' : 'pending_manager',
      current_approver_role: isManager ? 'hr_officer' : 'manager',
      resubmission_count: mission.resubmission_count + 1,
      rejection_reason: null,
    };

    await mission.update(formattedUpdates);

    // Clear previous approval logs for this mission to reset the timeline
    await ApprovalLog.destroy({
      where: { mission_request_id: mission.id }
    });

    // Handle Document Updates
    // 1. Delete documents that were removed in the UI
    if (existingDocumentIds) {
      const keepIds = JSON.parse(existingDocumentIds);
      await Document.destroy({
        where: {
          reference_id: mission.id,
          reference_type: 'mission_request',
          id: { [Op.notIn]: keepIds }
        }
      });
    }

    // 2. Add new documents
    if (req.files && Array.isArray(req.files)) {
      const files = req.files as Express.Multer.File[];
      const typesArray = Array.isArray(documentTypes) ? documentTypes : [documentTypes];

      await Promise.all(files.map((file, index) =>
        Document.create({
          organization_id: user.organization_id!,
          uploaded_by: user.id,
          reference_id: mission.id,
          reference_type: 'mission_request',
          document_type: typesArray[index] || 'other',
          file_name: file.originalname,
          file_url: `/uploads/${file.filename}`,
          file_size: file.size,
          mime_type: file.mimetype,
        })
      ));
    }

    // Notify the approver
    let notificationsSent = false;
    if (!isManager && mission.department_id) {
        const dept = await Department.findByPk(mission.department_id);
        if (dept?.manager_id) {
            const mgr = await User.findByPk(dept.manager_id);
            if (mgr) {
                await notifyApprover({
                    approverId: mgr.id,
                    orgId: req.user!.organization_id!,
                    missionTitle: mission.title,
                    employeeName: `${user.first_name} ${user.last_name}`,
                    type: 'resubmit'
                });
                notificationsSent = true;
            }
        }
    }

    if (!notificationsSent) {
        const approvers = await User.findAll({ 
            where: { organization_id: user.organization_id!, role: (isManager ? 'hr_officer' : 'manager') as any, status: 'active' } 
        });
        await Promise.all(approvers.map(a =>
            notifyApprover({
                approverId: a.id,
                orgId: req.user!.organization_id!,
                missionTitle: mission.title,
                employeeName: `${user.first_name} ${user.last_name}`,
                type: 'resubmit'
            })
        ));
    }

    sendSuccess(res, mission, 'Mission resubmitted successfully');

  } catch (err) { console.error(err); sendError(res, 'Failed to resubmit mission', 500); }
};

// GET /api/v1/missions/org  (org admin and managers see all org missions)
export const getOrgMissions = async (req: Request, res: Response): Promise<void> => {
  try {
    const { status, department_id, page = 1, limit = 20 } = req.query;
    const where: Record<string, unknown> = { organization_id: req.user!.organization_id! };
    if (status) where.status = status;
    if (department_id) where.department_id = department_id;

    const offset = (Number(page) - 1) * Number(limit);
    const { count, rows } = await MissionRequest.findAndCountAll({
      where,
      limit: Number(limit), offset,
      include: [
        { model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name', 'email'] },
        { model: Department, as: 'department', attributes: ['id', 'name'] },
      ],
      order: [['createdAt', 'DESC']],
    });
    sendSuccess(res, rows, 'Missions fetched', 200, { total: count, page: Number(page), limit: Number(limit), pages: Math.ceil(count / Number(limit)) });
  } catch { sendError(res, 'Failed to fetch missions', 500); }
};

// GET /api/v1/missions/hr/dashboard
export const getHRDashboard = async (req: Request, res: Response): Promise<void> => {
  try {
    const orgId = req.user!.organization_id;
    if (!orgId) { sendError(res, 'Organization ID not found', 400); return; }

    const now = new Date();
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    // 1. Pending HR Verifications (missions with status pending_hr)
    const pendingVerifications = await MissionRequest.count({
      where: { organization_id: orgId, status: 'pending_hr' }
    });

    // 2. HR Activity this month (calculated from ApprovalLog where role is hr_officer)
    const hrApprovalsThisMonth = await ApprovalLog.count({
      where: {
        approver_role: 'hr_officer',
        action: 'approved',
        acted_at: { [Op.gte]: firstDayOfMonth }
      },
      include: [{
        model: MissionRequest,
        as: 'mission',
        where: { organization_id: orgId }
      }]
    });

    const hrRejectionsThisMonth = await ApprovalLog.count({
      where: {
        approver_role: 'hr_officer',
        action: 'rejected',
        acted_at: { [Op.gte]: firstDayOfMonth }
      },
      include: [{
        model: MissionRequest,
        as: 'mission',
        where: { organization_id: orgId }
      }]
    });

    // 3. Total active employees
    const totalEmployees = await User.count({
      where: { organization_id: orgId, role: 'employee', status: 'active' }
    });

    // 4. Pending Missions (List) - most recent 10
    const pendingMissionsList = await MissionRequest.findAll({
      where: { organization_id: orgId, status: 'pending_hr' },
      include: [
        { model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name', 'email'] },
        { model: Department, as: 'department', attributes: ['id', 'name'] }
      ],
      limit: 10,
      order: [['createdAt', 'DESC']]
    });

    // 5. Recent Activity (List) - most recent 10 HR approval log entries
    const recentActivity = await ApprovalLog.findAll({
      where: { approver_role: 'hr_officer' },
      include: [
        { model: User, as: 'approver', attributes: ['id', 'first_name', 'last_name'] },
        { 
          model: MissionRequest, 
          as: 'mission', 
          attributes: ['id', 'title', 'organization_id'],
          where: { organization_id: orgId },
          include: [{ model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name'] }]
        }
      ],
      limit: 10,
      order: [['acted_at', 'DESC']]
    });

    sendSuccess(res, {
      stats: {
        pendingVerifications,
        approvedThisMonth: hrApprovalsThisMonth,
        rejectedThisMonth: hrRejectionsThisMonth,
        totalEmployees
      },
      pendingMissions: pendingMissionsList,
      recentActivity
    });
  } catch (error) {
    console.error('HR Dashboard Error:', error);
    sendError(res, 'Failed to fetch HR dashboard data', 500);
  }
};

// GET /api/v1/missions/finance/dashboard
export const getFinanceDashboard = async (req: Request, res: Response): Promise<void> => {
  try {
    const orgId = req.user!.organization_id!;
    
    // 1. Pending Approvals (for Finance)
    const pendingApprovals = await MissionRequest.findAll({
      where: { organization_id: orgId, status: 'pending_finance' },
      include: [
        { model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name', 'email', 'job_title'] },
        { model: Department, as: 'department', attributes: ['id', 'name'] },
      ],
      limit: 10,
      order: [['createdAt', 'DESC']],
    });

    // 2. Dashboard Stats
    const now = new Date();
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    
    const approvedMissions = await MissionRequest.findAll({
      where: {
        organization_id: orgId,
        status: 'approved',
        updatedAt: { [Op.gte]: firstDayOfMonth }
      }
    });

    const mtdSpend = approvedMissions.reduce((sum, m) => sum + parseFloat(m.estimated_budget as any), 0);
    const approvedCount = await MissionRequest.count({ where: { organization_id: orgId, status: 'approved' } });
    const pendingFinanceCount = await MissionRequest.count({ where: { organization_id: orgId, status: 'pending_finance' } });

    // 3. Expense Stats
    const pendingClaimsCount = await Expense.count({ where: { organization_id: orgId, status: 'pending' } });
    const verifiedExpensesCount = await Expense.count({ where: { organization_id: orgId, status: 'verified' } });

    // 4. Recent Claims
    const recentClaims = await Expense.findAll({
      where: { organization_id: orgId },
      include: [
        { model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name'] }
      ],
      limit: 8,
      order: [['createdAt', 'DESC']]
    });

    sendSuccess(res, {
      stats: {
        mtdSpend,
        pendingApprovals: pendingFinanceCount,
        approvedMissions: approvedCount,
        pendingClaims: pendingClaimsCount,
        verifiedExpenses: verifiedExpensesCount
      },
      pendingApprovals,
      recentClaims
    });
  } catch (error) {
    console.error(error);
    sendError(res, 'Failed to fetch finance dashboard data', 500);
  }
};

// GET /api/v1/missions/employee/dashboard
export const getEmployeeDashboard = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;

    // 1. Stats
    const totalMissions = await MissionRequest.count({ where: { employee_id: userId } });
    const approvedMissions = await MissionRequest.count({ where: { employee_id: userId, status: 'approved' } });
    const pendingMissions = await MissionRequest.count({ 
      where: { 
        employee_id: userId, 
        status: { [Op.in]: ['pending_manager', 'pending_hr', 'pending_finance'] } 
      } 
    });
    const drafts = await MissionRequest.count({ where: { employee_id: userId, status: 'draft' } });

    // 2. Recent Missions
    const recentMissions = await MissionRequest.findAll({
      where: { employee_id: userId },
      limit: 5,
      order: [['createdAt', 'DESC']],
      include: [{ model: Department, as: 'department', attributes: ['id', 'name'] }]
    });

    // 3. Upcoming Missions (Approved and start_date in future)
    const upcomingMissions = await MissionRequest.findAll({
      where: { 
        employee_id: userId, 
        status: 'approved',
        start_date: { [Op.gt]: new Date() }
      },
      limit: 5,
      order: [['start_date', 'ASC']],
      include: [{ model: Department, as: 'department', attributes: ['id', 'name'] }]
    });

    // 4. Active Mission (Most recent pending)
    const activeMission = await MissionRequest.findOne({
      where: { 
        employee_id: userId, 
        status: { [Op.in]: ['pending_manager', 'pending_hr', 'pending_finance'] } 
      },
      order: [['createdAt', 'DESC']],
      include: [
        { model: Department, as: 'department', attributes: ['id', 'name'] }
      ]
    });

    sendSuccess(res, {
      stats: { totalMissions, approvedMissions, pendingMissions, drafts },
      recentMissions,
      upcomingMissions,
      activeMission
    });
  } catch (err) {
    console.error(err);
    sendError(res, 'Failed to fetch employee dashboard data', 500);
  }
};

// GET /api/v1/missions/manager/dashboard
export const getManagerDashboard = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const orgId = user.organization_id;
    if (!orgId) { sendError(res, 'Organization ID not found', 400); return; }

    const now = new Date();
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    // 1. Stats
    const managerDeptForCount = await Department.findOne({ where: { manager_id: user.id } });
const pendingApprovalsCount = await MissionRequest.count({
      where: { 
        organization_id: orgId, 
        status: 'pending_manager',
        ...(managerDeptForCount ? { department_id: managerDeptForCount.id } : {})
      }
    });

    const approvedThisMonth = await ApprovalLog.count({
      where: {
        approver_id: user.id,
        action: 'approved',
        acted_at: { [Op.between]: [firstDayOfMonth, lastDayOfMonth] }
      }
    });

    const rejectedThisMonth = await ApprovalLog.count({
      where: {
        approver_id: user.id,
        action: 'rejected',
        acted_at: { [Op.between]: [firstDayOfMonth, lastDayOfMonth] }
      }
    });

    const myRequestsCount = await MissionRequest.count({
      where: { employee_id: user.id }
    });

    
    // Only show missions from this manager's department
const managerDept = await Department.findOne({ where: { manager_id: user.id } });
const deptFilter = managerDept ? { department_id: managerDept.id } : {};

const pendingMissions = await MissionRequest.findAll({
      where: { organization_id: orgId, status: 'pending_manager', ...deptFilter },
      include: [
        { model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name', 'email'] },
        { model: Department, as: 'department', attributes: ['id', 'name'] }
      ],
      order: [['createdAt', 'ASC']]
    });

    // 3. Recent Department Missions (8 most recent)
    const recentDepartmentMissions = await MissionRequest.findAll({
      where: { organization_id: orgId },
      include: [
        { model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name'] },
        { model: Department, as: 'department', attributes: ['id', 'name'] }
      ],
      limit: 8,
      order: [['createdAt', 'DESC']]
    });

    // 4. Team Overview Metrics (Organization scope for this manager)
    // a. Total Team Missions this month
    const totalTeamMissionsMonth = await MissionRequest.count({
      where: {
        organization_id: orgId,
        createdAt: { [Op.between]: [firstDayOfMonth, lastDayOfMonth] }
      }
    });

    // b. Currently Traveling (Approved and date overlaps today)
    const today = new Date();
    const currentlyTraveling = await MissionRequest.count({
      where: {
        organization_id: orgId,
        status: 'approved',
        start_date: { [Op.lte]: today },
        end_date: { [Op.gte]: today }
      }
    });

    // c. Completed (Approved and end_date passed)
    const completedMissions = await MissionRequest.count({
      where: {
        organization_id: orgId,
        status: 'approved',
        end_date: { [Op.lt]: today }
      }
    });

    // d. Total Budget Requested this month
    const totalBudgetRequested = await MissionRequest.sum('estimated_budget', {
      where: {
        organization_id: orgId,
        createdAt: { [Op.between]: [firstDayOfMonth, lastDayOfMonth] }
      }
    });

    sendSuccess(res, {
      stats: {
        pendingApprovals: pendingApprovalsCount,
        approvedThisMonth,
        rejectedThisMonth,
        myRequests: myRequestsCount
      },
      pendingMissions,
      recentDepartmentMissions,
      teamOverview: {
        totalMissions: totalTeamMissionsMonth,
        currentlyTraveling,
        completed: completedMissions,
        totalBudget: totalBudgetRequested || 0
      }
    });

  } catch (error) {
    console.error('Manager Dashboard Error:', error);
    sendError(res, 'Failed to fetch manager dashboard data', 500);
  }
};

// DELETE /api/v1/missions/:id
export const deleteMission = async (req: Request, res: Response): Promise<void> => {
  try {
    const mission = await MissionRequest.findOne({
      where: { id: req.params.id, employee_id: req.user!.id },
    });
    if (!mission) { sendError(res, 'Mission not found', 404); return; }
    
    // Only allow deleting drafts or potentially rejected missions if the user wants to start over
    if (!['draft', 'rejected', 'cancelled'].includes(mission.status)) {
      sendError(res, 'Only drafts, rejected or cancelled missions can be deleted', 400);
      return;
    }

    await mission.destroy();
    sendSuccess(res, null, 'Mission deleted successfully');
  } catch (err) {
    console.error(err);
    sendError(res, 'Failed to delete mission', 500);
  }
};
