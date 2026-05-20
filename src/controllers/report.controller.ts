import { Request, Response } from 'express';
import { Op } from 'sequelize';
import sequelize from '../config/database';
import { sendSuccess, sendError } from '../utils/helpers';
import { MissionRequest, User, Budget, Expense, Department, ApprovalLog } from '../models';

// GET /api/v1/reports/org-admin  (also aliased as /reports/org)
export const getOrgAdminReport = async (req: Request, res: Response): Promise<void> => {
  try {
    const orgId = req.user!.organization_id!;
    const { year, department_id } = req.query;

    const selectedYear = year ? Number(year) : new Date().getFullYear();
    const yearStart = new Date(selectedYear, 0, 1);
    const yearEnd   = new Date(selectedYear + 1, 0, 1);

    const baseWhere: Record<string, unknown> = {
      organization_id: orgId,
      createdAt: { [Op.gte]: yearStart, [Op.lt]: yearEnd },
    };
    if (department_id && department_id !== 'all') {
      baseWhere.department_id = department_id;
    }

    // --------------- Parallel queries ---------------
    const [
      totalMissions, approvedMissions, rejectedMissions, pendingMissions,
      allMissions, byStatusRaw, byDeptRaw, trendsRaw, budgets, allExpenses
    ] = await Promise.all([
      MissionRequest.count({ where: baseWhere }),
      MissionRequest.count({ where: { ...baseWhere, status: 'approved' } }),
      MissionRequest.count({ where: { ...baseWhere, status: 'rejected' } }),
      MissionRequest.count({ where: { ...baseWhere, status: { [Op.in]: ['pending_manager', 'pending_hr', 'pending_finance'] } } }),

      // Full mission list for the table
      MissionRequest.findAll({
        where: baseWhere,
        include: [
          { model: User,       as: 'employee',   attributes: ['id', 'first_name', 'last_name'] },
          { model: Department, as: 'department',  attributes: ['id', 'name'] },
        ],
        order: [['createdAt', 'DESC']],
      }),

      // Status breakdown (for donut)
      MissionRequest.findAll({
        attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
        where: baseWhere,
        group: ['status'],
        raw: true,
      }),

      // Missions per department (for bar)
      MissionRequest.findAll({
        attributes: ['department_id', [sequelize.fn('COUNT', sequelize.col('MissionRequest.id')), 'count']],
        where: baseWhere,
        group: ['department_id', 'department.id', 'department.name'],
        include: [{ model: Department, as: 'department', attributes: ['name'] }],
        raw: false,
      }) as unknown as any[],

      // Monthly trend (for line chart)
      MissionRequest.findAll({
        attributes: [
          [sequelize.fn('EXTRACT', sequelize.literal('MONTH FROM "MissionRequest"."createdAt"')), 'month'],
          [sequelize.fn('COUNT', sequelize.col('MissionRequest.id')), 'count'],
        ],
        where: baseWhere,
        group: [sequelize.fn('EXTRACT', sequelize.literal('MONTH FROM "MissionRequest"."createdAt"'))],
        order: [[sequelize.fn('EXTRACT', sequelize.literal('MONTH FROM "MissionRequest"."createdAt"')), 'ASC']],
        raw: true,
      }) as unknown as any[],

      // Budgets per department (for budget vs expenses chart)
      Budget.findAll({
        where: { organization_id: orgId },
        include: [{ model: Department, as: 'department', attributes: ['name'] }],
      }) as unknown as any[],

      // Expenses joined with mission to get department
      Expense.findAll({
        where: { organization_id: orgId },
        attributes: ['amount', 'mission_request_id'],
        include: [{
          model: MissionRequest,
          as: 'mission',
          attributes: ['department_id'],
          required: true,
        }],
        raw: false,
      }) as unknown as any[],
    ]);

    // --------------- Shape the data ---------------
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    // Monthly trend → all 12 months
    const trendMap: Record<number, number> = {};
    trendsRaw.forEach((row: any) => {
      trendMap[Number(row.month)] = Number(row.count);
    });
    const monthlyTrend = MONTHS.map((name, i) => ({ name, missions: trendMap[i + 1] || 0 }));

    // By status → rename for chart
    const STATUS_LABEL: Record<string, string> = {
      approved: 'Approved',
      rejected: 'Rejected',
      pending_manager: 'Pending',
      pending_hr: 'Pending',
      pending_finance: 'Pending',
      cancelled: 'Cancelled',
      draft: 'Draft',
    };
    const statusBuckets: Record<string, number> = {};
    (byStatusRaw as any[]).forEach((row: any) => {
      const label = STATUS_LABEL[row.status] || row.status;
      statusBuckets[label] = (statusBuckets[label] || 0) + Number(row.count);
    });
    const missionsByStatus = Object.entries(statusBuckets).map(([name, value]) => ({ name, value }));

    // By department
    const missionsByDepartment = byDeptRaw.map((row: any) => ({
      name: row.get('department')?.name || 'Unknown',
      value: Number(row.get('count')),
    }));

    // Budget vs expenses per department
    const expenseByDept: Record<string, number> = {};
    allExpenses.forEach((e: any) => {
      // department_id comes via the mission association
      const deptId = e.mission?.department_id || (e.get ? e.get('mission')?.department_id : null);
      if (deptId) {
        expenseByDept[deptId] = (expenseByDept[deptId] || 0) + parseFloat(e.amount || 0);
      }
    });
    const budgetVsExpenses = budgets.map((b: any) => ({
      name: (b.get ? b.get('department')?.name : b.department?.name) || 'Unknown',
      budget: parseFloat(b.allocated_amount || b.total_amount || 0),
      expenses: expenseByDept[b.department_id] || 0,
    }));

    // Total budget utilized
    const totalBudgetUtilized = budgets.reduce((sum: number, b: any) => sum + parseFloat(b.allocated_amount || 0), 0);
    const primaryCurrency = budgets.length > 0 ? (budgets[0] as any).currency || 'USD' : 'USD';

    // Top destinations
    const destMap: Record<string, number> = {};
    (allMissions as any[]).forEach((m: any) => {
      const dest = m.destination || 'Unknown';
      destMap[dest] = (destMap[dest] || 0) + 1;
    });
    const topDestinations = Object.entries(destMap)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([destination, count]) => ({ destination, count }));

    // Flat missions list for table
    const missions = (allMissions as any[]).map((m: any) => ({
      id: m.id,
      employee: `${m.employee?.first_name || ''} ${m.employee?.last_name || ''}`.trim(),
      department: m.department?.name || 'Unknown',
      title: m.title,
      destination: m.destination,
      start_date: m.start_date,
      budget: parseFloat(m.estimated_budget || 0),
      currency: m.currency || primaryCurrency,
      status: m.status,
    }));

    sendSuccess(res, {
      overview: {
        totalMissions,
        approvedMissions,
        rejectedMissions,
        pendingMissions,
        totalBudgetUtilized,
        currency: primaryCurrency,
      },
      monthlyTrend,
      missionsByStatus,
      missionsByDepartment,
      budgetVsExpenses,
      topDestinations,
      missions,
    });
  } catch (err) {
    console.error('Report error:', err);
    sendError(res, 'Failed to generate report', 500);
  }
};

// GET /api/v1/reports/finance
export const getFinanceReport = async (req: Request, res: Response): Promise<void> => {
  try {
    const orgId = req.user!.organization_id!;
    const [budgetsRaw, totalExpenses, pendingExpenses, verifiedExpenses, monthlyExpenses, expenseByDeptRaw] = await Promise.all([
      Budget.findAll({ where: { organization_id: orgId }, include: [{ model: Department, as: 'department', attributes: ['name'] }] }),
      Expense.sum('amount', { where: { organization_id: orgId } }),
      Expense.count({ where: { organization_id: orgId, status: 'pending' } }),
      Expense.sum('amount', { where: { organization_id: orgId, status: 'verified' } }),
      Expense.findAll({
        attributes: [
          [sequelize.fn('DATE_TRUNC', 'month', sequelize.col('expense_date')), 'month'],
          [sequelize.fn('SUM', sequelize.col('amount')), 'total'],
        ],
        where: { organization_id: orgId, status: 'verified', createdAt: { [Op.gte]: new Date(Date.now() - 6 * 30 * 24 * 3600 * 1000) } },
        group: [sequelize.fn('DATE_TRUNC', 'month', sequelize.col('expense_date'))],
        order: [[sequelize.fn('DATE_TRUNC', 'month', sequelize.col('expense_date')), 'ASC']],
        raw: true,
      }),
      Expense.findAll({
        where: { organization_id: orgId, status: 'verified' },
        attributes: [[sequelize.fn('SUM', sequelize.col('amount')), 'totalSpent'], 'mission.department_id'],
        include: [{ model: MissionRequest, as: 'mission', attributes: ['department_id'], required: true }],
        group: ['mission.department_id'],
        raw: true,
      }) as unknown as any[],
    ]);

    const expenseMap: Record<string, number> = {};
    expenseByDeptRaw.forEach((row: any) => {
      expenseMap[row.department_id] = parseFloat(row.totalSpent || 0);
    });

    const budgets = budgetsRaw.map((b: any) => {
      const spent = expenseMap[b.department_id] || 0;
      return {
        ...b.toJSON(),
        spent_amount: spent,
        // We override remaining_amount with a calculated value for the report's "real data" accuracy
        // though ideally the DB field should be kept in sync by the expense verification logic.
        calculated_remaining: parseFloat(b.allocated_amount || 0) - spent
      };
    });

    sendSuccess(res, { 
      budgets, 
      stats: { 
        totalExpenses: totalExpenses || 0, 
        pendingCount: pendingExpenses, 
        verifiedExpenses: verifiedExpenses || 0,
        pendingExpenses: (totalExpenses || 0) - (verifiedExpenses || 0)
      }, 
      monthlyExpenses 
    });
  } catch (err) { 
    console.error('Finance report error:', err);
    sendError(res, 'Failed to generate finance report', 500); 
  }
};

// GET /api/v1/reports/manager
export const getManagerReport = async (req: Request, res: Response): Promise<void> => {
  try {
    const orgId = req.user!.organization_id!;
    const userId = req.user!.id;

    const [total, approved, rejected, pending, myApprovals] = await Promise.all([
      MissionRequest.count({ where: { organization_id: orgId } }),
      MissionRequest.count({ where: { organization_id: orgId, status: 'approved' } }),
      MissionRequest.count({ where: { organization_id: orgId, status: 'rejected' } }),
      MissionRequest.count({ where: { organization_id: orgId, status: 'pending_manager' } }),
      // Missions this specific manager has approved
      ApprovalLog.count({ where: { approver_id: userId, action: 'approved' } }),
    ]);

    // Fake department object so frontend doesn't break
    const dept = { name: 'All Departments' };

    sendSuccess(res, { 
      department: dept, 
      stats: { total, approved, rejected, pending, myApprovals } 
    });
  } catch { 
    sendError(res, 'Failed to generate manager report', 500); 
  }
};

// GET /api/v1/reports/hr
export const getHRReport = async (req: Request, res: Response): Promise<void> => {
try {
const orgId = req.user!.organization_id!;
const [
  totalEmployees,
  activeEmployees,
  inactiveEmployees,
  totalMissions,
  approvedMissions,
  rejectedMissions,
  pendingMissions,
  byDeptRaw,
  byStatusRaw,
] = await Promise.all([
  User.count({ where: { organization_id: orgId, role: { [Op.ne]: 'super_admin' } } }),
  User.count({ where: { organization_id: orgId, is_active: true, role: { [Op.ne]: 'super_admin' } } }),
  User.count({ where: { organization_id: orgId, is_active: false, role: { [Op.ne]: 'super_admin' } } }),
  MissionRequest.count({ where: { organization_id: orgId } }),
  MissionRequest.count({ where: { organization_id: orgId, status: 'approved' } }),
  MissionRequest.count({ where: { organization_id: orgId, status: 'rejected' } }),
  MissionRequest.count({ where: { organization_id: orgId, status: { [Op.in]: ['pending_manager', 'pending_hr', 'pending_finance'] } } }),

  // Missions per department
  MissionRequest.findAll({
    attributes: ['department_id', [sequelize.fn('COUNT', sequelize.col('MissionRequest.id')), 'count']],
    where: { organization_id: orgId },
    group: ['department_id', 'department.id', 'department.name'],
    include: [{ model: Department, as: 'department', attributes: ['name'] }],
    raw: false,
  }) as unknown as any[],

  // Missions by status
  MissionRequest.findAll({
    attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
    where: { organization_id: orgId },
    group: ['status'],
    raw: true,
  }),
]);

const missionsByDepartment = byDeptRaw.map((row: any) => ({
  name: row.get('department')?.name || 'Unassigned',
  missions: Number(row.get('count')),
}));

const STATUS_LABEL: Record<string, string> = {
  approved: 'Approved', rejected: 'Rejected',
  pending_manager: 'Pending', pending_hr: 'Pending',
  pending_finance: 'Pending', cancelled: 'Cancelled',
};
const statusBuckets: Record<string, number> = {};
(byStatusRaw as any[]).forEach((row: any) => {
  const label = STATUS_LABEL[row.status] || row.status;
  statusBuckets[label] = (statusBuckets[label] || 0) + Number(row.count);
});
const missionsByStatus = Object.entries(statusBuckets).map(([name, value]) => ({ name, value }));

sendSuccess(res, {
  employeeStats: { totalEmployees, activeEmployees, inactiveEmployees },
  missionStats: { totalMissions, approvedMissions, rejectedMissions, pendingMissions },
  missionsByDepartment,
  missionsByStatus,
});
} catch (err) {
console.error('HR Report error:', err);
sendError(res, 'Failed to generate HR report', 500);
}
};
