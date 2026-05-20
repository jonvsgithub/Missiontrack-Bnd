import { Op } from 'sequelize';
import { MissionRequest, User, Department, ApprovalLog, Document, Expense } from '../models';
import { notifyApprover } from './notification.service';
import Express from 'express';

// ─── Helpers ────────────────────────────────────────────────────────────────

async function notifyNextApprover(
  isManager: boolean,
  approverRole: string,
  departmentId: number | null,
  missionTitle: string,
  employeeName: string,
  orgId: number,
  type: 'new' | 'resubmit'
) {
  if (!isManager && departmentId) {
    const dept = await Department.findByPk(departmentId);
    if (dept?.manager_id) {
      const mgr = await User.findByPk(dept.manager_id);
      if (mgr) {
        await notifyApprover({ approverId: mgr.id, orgId, missionTitle, employeeName, type });
        return;
      }
    }
  }
  // fallback: notify all with that role
  const approvers = await User.findAll({ where: { organization_id: orgId, role: approverRole, status: 'active' } });
  await Promise.all(approvers.map(a =>
    notifyApprover({ approverId: a.id, orgId, missionTitle, employeeName, type })
  ));
}

async function handleFileUploads(
  files: Express.Multer.File[],
  documentTypes: string | string[],
  missionId: number,
  userId: number,
  orgId: number
) {
  const typesArray = Array.isArray(documentTypes) ? documentTypes : [documentTypes];
  await Promise.all(files.map((file, index) =>
    Document.create({
      organization_id: orgId,
      uploaded_by: userId,
      reference_id: missionId,
      reference_type: 'mission_request',
      document_type: typesArray[index] || 'other',
      file_name: file.originalname,
      file_url: `/uploads/${file.filename}`,
      file_size: file.size,
      mime_type: file.mimetype,
    })
  ));
}

// ─── Submit ──────────────────────────────────────────────────────────────────

export async function submitMissionService(body: any, user: any, files?: Express.Multer.File[]) {
  const { title, purpose, destination, start_date, end_date, estimated_budget, currency, transport_mode, accommodation_required, department_id } = body;

  const isManager = user.role === 'manager';
  const initialStatus = isManager ? 'pending_hr' : 'pending_manager';
  const currentApproverRole = isManager ? 'hr_officer' : 'manager';
  const deptId = department_id || user.department_id;

  if (!deptId) throw { status: 400, message: 'Department assignment is required. Please contact your administrator if you are not assigned to a department.' };

  const mission = await MissionRequest.create({
    organization_id: user.organization_id,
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

  if (files?.length) {
    await handleFileUploads(files, body.documentTypes || [], mission.id, user.id, user.organization_id);
  }

  const fullUser = await User.findByPk(user.id);
  await notifyNextApprover(isManager, currentApproverRole, deptId, title, `${fullUser?.first_name} ${fullUser?.last_name}`, user.organization_id, 'new');

  return mission;
}

// ─── Get my missions ─────────────────────────────────────────────────────────

export async function getMyMissionsService(userId: number, query: any) {
  const { status, page = 1, limit = 20 } = query;
  const where: Record<string, unknown> = { employee_id: userId };
  if (status) where.status = status;
  const offset = (Number(page) - 1) * Number(limit);
  return MissionRequest.findAndCountAll({
    where, limit: Number(limit), offset,
    include: [
      { model: Department, as: 'department', attributes: ['id', 'name'] },
      { model: ApprovalLog, as: 'approvalLogs', include: [{ model: User, as: 'approver', attributes: ['id', 'first_name', 'last_name', 'role'] }] },
    ],
    order: [['createdAt', 'DESC']],
  });
}

// ─── Get mission by id ───────────────────────────────────────────────────────

export async function getMissionByIdService(missionId: string, user: any) {
  const where: Record<string, unknown> = { id: missionId };
  if (!['super_admin', 'org_admin'].includes(user.role)) {
    where.organization_id = user.organization_id;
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
  if (!mission) return null;
  const totalMissions = await MissionRequest.count({ where: { employee_id: mission.employee_id } });
  const missionData = mission.toJSON();
  (missionData as any).totalMissions = totalMissions;
  return missionData;
}

// ─── Get pending missions ────────────────────────────────────────────────────

export async function getPendingMissionsService(user: any) {
  const statusMap: Record<string, string> = { manager: 'pending_manager', hr_officer: 'pending_hr', finance_officer: 'pending_finance' };
  const statusFilter = statusMap[user.role];
  if (!statusFilter) throw { status: 403, message: 'Not an approver role' };

  let departmentFilter: Record<string, unknown> = {};
  if (user.role === 'manager') {
    const dept = await Department.findOne({ where: { manager_id: user.id } });
    if (!dept) return [];
    departmentFilter = { department_id: dept.id };
  }

  return MissionRequest.findAll({
    where: { organization_id: user.organization_id, status: statusFilter, ...departmentFilter },
    include: [
      { model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name', 'email', 'job_title'] },
      { model: Department, as: 'department', attributes: ['id', 'name'] },
      { model: ApprovalLog, as: 'approvalLogs', include: [{ model: User, as: 'approver', attributes: ['id', 'first_name', 'last_name', 'role'] }] },
    ],
    order: [['createdAt', 'ASC']],
  });
}

// ─── Cancel mission ──────────────────────────────────────────────────────────

export async function cancelMissionService(missionId: string, userId: number) {
  const mission = await MissionRequest.findOne({ where: { id: missionId, employee_id: userId } });
  if (!mission) throw { status: 404, message: 'Mission not found' };
  if (!['pending_manager', 'draft'].includes(mission.status)) throw { status: 400, message: 'Mission cannot be cancelled at this stage' };
  await mission.update({ status: 'cancelled' });
}

// ─── Resubmit mission ────────────────────────────────────────────────────────

export async function resubmitMissionService(missionId: string, userId: number, body: any, files?: Express.Multer.File[]) {
  const mission = await MissionRequest.findOne({ where: { id: missionId, employee_id: userId } });
  if (!mission) throw { status: 404, message: 'Mission not found' };
  if (mission.status !== 'rejected') throw { status: 400, message: 'Only rejected missions can be resubmitted' };

  const user = await User.findByPk(userId);
  if (!user) throw { status: 404, message: 'User not found' };

  const { existingDocumentIds, documentTypes, ...updates } = body;
  const isManager = user.role === 'manager';

  await mission.update({
    ...updates,
    estimated_budget: updates.estimated_budget ? parseFloat(String(updates.estimated_budget)) : mission.estimated_budget,
    accommodation_required: updates.accommodation_required === 'true' || updates.accommodation_required === true || updates.accommodation_required === 1,
    status: isManager ? 'pending_hr' : 'pending_manager',
    current_approver_role: isManager ? 'hr_officer' : 'manager',
    resubmission_count: mission.resubmission_count + 1,
    rejection_reason: null,
  });

  await ApprovalLog.destroy({ where: { mission_request_id: mission.id } });

  if (existingDocumentIds) {
    const keepIds = JSON.parse(existingDocumentIds);
    await Document.destroy({ where: { reference_id: mission.id, reference_type: 'mission_request', id: { [Op.notIn]: keepIds } } });
  }

  if (files?.length) {
    await handleFileUploads(files, documentTypes || [], mission.id, user.id, user.organization_id!);
  }

  const approverRole = isManager ? 'hr_officer' : 'manager';
  await notifyNextApprover(isManager, approverRole, mission.department_id, mission.title, `${user.first_name} ${user.last_name}`, user.organization_id!, 'resubmit');

  return mission;
}

// ─── Org missions ─────────────────────────────────────────────────────────────

export async function getOrgMissionsService(orgId: number, query: any) {
  const { status, department_id, page = 1, limit = 20 } = query;
  const where: Record<string, unknown> = { organization_id: orgId };
  if (status) where.status = status;
  if (department_id) where.department_id = department_id;
  const offset = (Number(page) - 1) * Number(limit);
  return MissionRequest.findAndCountAll({
    where, limit: Number(limit), offset,
    include: [
      { model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name', 'email'] },
      { model: Department, as: 'department', attributes: ['id', 'name'] },
    ],
    order: [['createdAt', 'DESC']],
  });
}

// ─── HR Dashboard ─────────────────────────────────────────────────────────────

export async function getHRDashboardService(orgId: number) {
  const now = new Date();
  const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [pendingVerifications, hrApprovalsThisMonth, hrRejectionsThisMonth, totalEmployees, pendingMissionsList, recentActivity] = await Promise.all([
    MissionRequest.count({ where: { organization_id: orgId, status: 'pending_hr' } }),
    ApprovalLog.count({ where: { approver_role: 'hr_officer', action: 'approved', acted_at: { [Op.gte]: firstDayOfMonth } }, include: [{ model: MissionRequest, as: 'mission', where: { organization_id: orgId } }] }),
    ApprovalLog.count({ where: { approver_role: 'hr_officer', action: 'rejected', acted_at: { [Op.gte]: firstDayOfMonth } }, include: [{ model: MissionRequest, as: 'mission', where: { organization_id: orgId } }] }),
    User.count({ where: { organization_id: orgId, role: 'employee', status: 'active' } }),
    MissionRequest.findAll({ where: { organization_id: orgId, status: 'pending_hr' }, include: [{ model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name', 'email'] }, { model: Department, as: 'department', attributes: ['id', 'name'] }], limit: 10, order: [['createdAt', 'DESC']] }),
    ApprovalLog.findAll({ where: { approver_role: 'hr_officer' }, include: [{ model: User, as: 'approver', attributes: ['id', 'first_name', 'last_name'] }, { model: MissionRequest, as: 'mission', attributes: ['id', 'title', 'organization_id'], where: { organization_id: orgId }, include: [{ model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name'] }] }], limit: 10, order: [['acted_at', 'DESC']] }),
  ]);

  return { stats: { pendingVerifications, approvedThisMonth: hrApprovalsThisMonth, rejectedThisMonth: hrRejectionsThisMonth, totalEmployees }, pendingMissions: pendingMissionsList, recentActivity };
}

// ─── Finance Dashboard ───────────────────────────────────────────────────────

export async function getFinanceDashboardService(orgId: number) {
  const now = new Date();
  const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [pendingApprovals, approvedMissions, approvedCount, pendingFinanceCount, pendingClaimsCount, verifiedExpensesCount, recentClaims] = await Promise.all([
    MissionRequest.findAll({ where: { organization_id: orgId, status: 'pending_finance' }, include: [{ model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name', 'email', 'job_title'] }, { model: Department, as: 'department', attributes: ['id', 'name'] }], limit: 10, order: [['createdAt', 'DESC']] }),
    MissionRequest.findAll({ where: { organization_id: orgId, status: 'approved', updatedAt: { [Op.gte]: firstDayOfMonth } } }),
    MissionRequest.count({ where: { organization_id: orgId, status: 'approved' } }),
    MissionRequest.count({ where: { organization_id: orgId, status: 'pending_finance' } }),
    Expense.count({ where: { organization_id: orgId, status: 'pending' } }),
    Expense.count({ where: { organization_id: orgId, status: 'verified' } }),
    Expense.findAll({ where: { organization_id: orgId }, include: [{ model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name'] }], limit: 8, order: [['createdAt', 'DESC']] }),
  ]);

  const mtdSpend = approvedMissions.reduce((sum, m) => sum + parseFloat(m.estimated_budget as any), 0);
  return { stats: { mtdSpend, pendingApprovals: pendingFinanceCount, approvedMissions: approvedCount, pendingClaims: pendingClaimsCount, verifiedExpenses: verifiedExpensesCount }, pendingApprovals, recentClaims };
}

// ─── Employee Dashboard ───────────────────────────────────────────────────────

export async function getEmployeeDashboardService(userId: number) {
  const today = new Date();
  const [totalMissions, approvedMissions, pendingMissions, drafts, recentMissions, upcomingMissions, activeMission] = await Promise.all([
    MissionRequest.count({ where: { employee_id: userId } }),
    MissionRequest.count({ where: { employee_id: userId, status: 'approved' } }),
    MissionRequest.count({ where: { employee_id: userId, status: { [Op.in]: ['pending_manager', 'pending_hr', 'pending_finance'] } } }),
    MissionRequest.count({ where: { employee_id: userId, status: 'draft' } }),
    MissionRequest.findAll({ where: { employee_id: userId }, limit: 5, order: [['createdAt', 'DESC']], include: [{ model: Department, as: 'department', attributes: ['id', 'name'] }] }),
    MissionRequest.findAll({ where: { employee_id: userId, status: 'approved', start_date: { [Op.gt]: today } }, limit: 5, order: [['start_date', 'ASC']], include: [{ model: Department, as: 'department', attributes: ['id', 'name'] }] }),
    MissionRequest.findOne({ where: { employee_id: userId, status: { [Op.in]: ['pending_manager', 'pending_hr', 'pending_finance'] } }, order: [['createdAt', 'DESC']], include: [{ model: Department, as: 'department', attributes: ['id', 'name'] }] }),
  ]);
  return { stats: { totalMissions, approvedMissions, pendingMissions, drafts }, recentMissions, upcomingMissions, activeMission };
}

// ─── Manager Dashboard ────────────────────────────────────────────────────────

export async function getManagerDashboardService(user: any) {
  const orgId = user.organization_id;
  const now = new Date();
  const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const today = new Date();

  const managerDept = await Department.findOne({ where: { manager_id: user.id } });
  const deptFilter = managerDept ? { department_id: managerDept.id } : {};

  const [pendingApprovalsCount, approvedThisMonth, rejectedThisMonth, myRequestsCount, pendingMissions, recentDepartmentMissions, totalTeamMissionsMonth, currentlyTraveling, completedMissions, totalBudgetRequested] = await Promise.all([
    MissionRequest.count({ where: { organization_id: orgId, status: 'pending_manager', ...deptFilter } }),
    ApprovalLog.count({ where: { approver_id: user.id, action: 'approved', acted_at: { [Op.between]: [firstDayOfMonth, lastDayOfMonth] } } }),
    ApprovalLog.count({ where: { approver_id: user.id, action: 'rejected', acted_at: { [Op.between]: [firstDayOfMonth, lastDayOfMonth] } } }),
    MissionRequest.count({ where: { employee_id: user.id } }),
    MissionRequest.findAll({ where: { organization_id: orgId, status: 'pending_manager', ...deptFilter }, include: [{ model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name', 'email'] }, { model: Department, as: 'department', attributes: ['id', 'name'] }], order: [['createdAt', 'ASC']] }),
    MissionRequest.findAll({ where: { organization_id: orgId }, include: [{ model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name'] }, { model: Department, as: 'department', attributes: ['id', 'name'] }], limit: 8, order: [['createdAt', 'DESC']] }),
    MissionRequest.count({ where: { organization_id: orgId, createdAt: { [Op.between]: [firstDayOfMonth, lastDayOfMonth] } } }),
    MissionRequest.count({ where: { organization_id: orgId, status: 'approved', start_date: { [Op.lte]: today }, end_date: { [Op.gte]: today } } }),
    MissionRequest.count({ where: { organization_id: orgId, status: 'approved', end_date: { [Op.lt]: today } } }),
    MissionRequest.sum('estimated_budget', { where: { organization_id: orgId, createdAt: { [Op.between]: [firstDayOfMonth, lastDayOfMonth] } } }),
  ]);

  return { stats: { pendingApprovals: pendingApprovalsCount, approvedThisMonth, rejectedThisMonth, myRequests: myRequestsCount }, pendingMissions, recentDepartmentMissions, teamOverview: { totalMissions: totalTeamMissionsMonth, currentlyTraveling, completed: completedMissions, totalBudget: totalBudgetRequested || 0 } };
}

// ─── Delete mission ───────────────────────────────────────────────────────────

export async function deleteMissionService(missionId: string, userId: number) {
  const mission = await MissionRequest.findOne({ where: { id: missionId, employee_id: userId } });
  if (!mission) throw { status: 404, message: 'Mission not found' };
  if (!['draft', 'rejected', 'cancelled'].includes(mission.status)) throw { status: 400, message: 'Only drafts, rejected or cancelled missions can be deleted' };
  await mission.destroy();
}