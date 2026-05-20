import { Request, Response } from 'express';
import { MissionRequest, ApprovalLog, User, Budget, Department } from '../models';
import { sendSuccess, sendError } from '../utils/helpers';
import { notifyMissionUpdate, notifyApprover, createNotification } from '../services/notification.service';
import { BUDGET_WARNING_THRESHOLD, BUDGET_CRITICAL_THRESHOLD } from '../utils/constants';

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/approvals/pending
// Returns missions waiting for the current approver's action.
// For managers: only missions from their assigned department.
// For HR / Finance: all missions at their stage (org-wide).
// ─────────────────────────────────────────────────────────────────────────────
export const getPendingApprovals = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = req.user!;

    const validStages: Record<string, string> = {
      manager:          'pending_manager',
      hr_officer:       'pending_hr',
      finance_officer:  'pending_finance',
    };

    const currentStage = validStages[user.role];
    if (!currentStage) {
      sendError(res, 'Invalid role for approvals', 403);
      return;
    }

    // Managers only see missions from their department
    let departmentFilter: Record<string, unknown> = {};
    if (user.role === 'manager') {
      const dept = await Department.findOne({ where: { manager_id: user.id } });
      if (!dept) {
        // Manager has no department — return empty list
        sendSuccess(res, [], 'No department assigned to this manager');
        return;
      }
      departmentFilter = { department_id: dept.id };
    }

    const missions = await MissionRequest.findAll({
      where: {
        organization_id: user.organization_id!,
        status: currentStage,
        ...departmentFilter,
      },
      include: [
        { model: User,       as: 'employee',   attributes: ['id', 'first_name', 'last_name', 'email'] },
        { model: Department, as: 'department',  attributes: ['id', 'name'] },
      ],
      order: [['createdAt', 'ASC']],
    });

    sendSuccess(res, missions, 'Pending approvals fetched');
  } catch (err) {
    console.error('Get pending approvals error:', err);
    sendError(res, 'Failed to fetch pending approvals', 500);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/v1/approvals/:missionId/approve
// ─────────────────────────────────────────────────────────────────────────────
export const approveMission = async (req: Request, res: Response): Promise<void> => {
  try {
    const { comment, allocated_budget } = req.body;
    const user = req.user!;

    const mission = await MissionRequest.findOne({
      where: { id: req.params.missionId, organization_id: user.organization_id! },
      include: [{ model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name', 'email'] }],
    });
    if (!mission) { sendError(res, 'Mission not found', 404); return; }

    // ── Step 1: Validate approver stage ───────────────────────────────────────
    const validStages: Record<string, string> = {
      manager:         'pending_manager',
      hr_officer:      'pending_hr',
      finance_officer: 'pending_finance',
    };
    if (mission.status !== validStages[user.role]) {
      sendError(res, 'You cannot approve this mission at its current stage', 400);
      return;
    }

    // ── Step 2: Manager department check (Option B) ────────────────────────────
    // A manager can only approve missions that belong to their assigned department
    if (user.role === 'manager') {
      const dept = await Department.findOne({ where: { manager_id: user.id } });
      if (!dept || mission.department_id !== dept.id) {
        sendError(res, 'You can only approve missions from your assigned department', 403);
        return;
      }
    }

    // ── Step 3: Budget validation (Finance only) — BEFORE any DB update ────────
    let dept: InstanceType<typeof Department> | null = null;
    let budget: InstanceType<typeof Budget> | null = null;
    let finalAmount = 0;

    if (user.role === 'finance_officer') {
      dept = await Department.findByPk(mission.department_id);
      if (dept) {
        budget = await Budget.findOne({
          where: {
            organization_id: user.organization_id!,
            department_id: dept.id,
            fiscal_year: new Date().getFullYear(),
          },
        });
        if (budget) {
          finalAmount = parseFloat(String(allocated_budget ?? mission.estimated_budget));
          const remainingAmount = parseFloat(String(budget.remaining_amount));
          if (finalAmount > remainingAmount) {
            sendError(
              res,
              `Insufficient budget. The available budget for ${dept.name} is ${budget.currency} ${remainingAmount.toLocaleString()}. Please adjust the allocated amount.`,
              400
            );
            return;
          }
        }
      }
    }

    // ── Step 4: Determine next status ──────────────────────────────────────────
    const nextStatus: Record<string, string> = {
      manager:         'pending_hr',
      hr_officer:      'pending_finance',
      finance_officer: 'approved',
    };
    const nextApprover: Record<string, string | null> = {
      manager:         'hr_officer',
      hr_officer:      'finance_officer',
      finance_officer: null,
    };

    const newStatus  = nextStatus[user.role]  as MissionRequest['status'];
    const newApprover = nextApprover[user.role] as MissionRequest['current_approver_role'];

    // ── Step 5: Update mission record ──────────────────────────────────────────
    const updates: any = {
      status: newStatus as any,
      current_approver_role: newApprover as any,
    };
    if (user.role === 'finance_officer' && allocated_budget !== undefined) {
      updates.allocated_budget = parseFloat(String(allocated_budget));
    }
    await mission.update(updates);

    // ── Step 6: Log the approval ───────────────────────────────────────────────
    await ApprovalLog.create({
      mission_request_id: mission.id,
      approver_id:   user.id,
      approver_role: user.role as 'manager' | 'hr_officer' | 'finance_officer',
      action:        'approved',
      comment:       comment || null,
      acted_at:      new Date(),
    });

    // ── Step 7: Deduct from budget (Finance — fully approved) ──────────────────
    if (newStatus === 'approved' && budget && dept) {
      const remainingAmount = parseFloat(String(budget.remaining_amount));
      const newAllocated    = parseFloat(String(budget.allocated_amount)) + finalAmount;
      const newRemaining    = remainingAmount - finalAmount;
      await budget.update({ allocated_amount: newAllocated, remaining_amount: newRemaining });

      // Budget utilization alerts to org admins
      const utilization = newAllocated / parseFloat(String(budget.total_amount));
      const orgAdmins = await User.findAll({
        where: { organization_id: user.organization_id!, role: 'org_admin', status: 'active' },
      });

      if (utilization >= BUDGET_CRITICAL_THRESHOLD) {
        await Promise.all(orgAdmins.map(admin =>
          createNotification({
            user_id:         admin.id,
            organization_id: user.organization_id,
            title:   '⚠️ Critical Budget Alert',
            message: `${dept!.name} budget has exceeded 90% utilization. Only ${budget!.currency} ${newRemaining.toFixed(2)} remaining.`,
            type:    'reminder',
          })
        ));
      } else if (utilization >= BUDGET_WARNING_THRESHOLD) {
        await Promise.all(orgAdmins.map(admin =>
          createNotification({
            user_id:         admin.id,
            organization_id: user.organization_id,
            title:   '⚠️ Budget Warning',
            message: `${dept!.name} budget is at ${Math.round(utilization * 100)}% utilization. Only ${budget!.currency} ${newRemaining.toFixed(2)} remaining.`,
            type:    'reminder',
          })
        ));
      }
    }

    // ── Step 8: Notify employee & next approver ────────────────────────────────
    const employee = await User.findByPk(mission.employee_id);
    if (employee) {
      await notifyMissionUpdate({
        employeeId:   employee.id,
        orgId:        user.organization_id!,
        missionTitle: mission.title,
        status:       newStatus,
        comment,
      });
    }

    if (newApprover) {
      const nextApprovers = await User.findAll({
        where: { organization_id: user.organization_id!, role: newApprover, status: 'active' },
      });
      await Promise.all(nextApprovers.map(a =>
        notifyApprover({
          approverId:   a.id,
          orgId:        user.organization_id!,
          missionTitle: mission.title,
          employeeName: `${employee?.first_name} ${employee?.last_name}`,
          type:         'new',
        })
      ));
    }

    sendSuccess(res, { status: newStatus }, 'Mission approved successfully');
  } catch (err) {
    console.error(err);
    sendError(res, 'Failed to approve mission', 500);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/v1/approvals/:missionId/reject
// ─────────────────────────────────────────────────────────────────────────────
export const rejectMission = async (req: Request, res: Response): Promise<void> => {
  try {
    const { comment } = req.body;
    if (!comment) { sendError(res, 'Rejection comment is required', 400); return; }

    const user = req.user!;
    const mission = await MissionRequest.findOne({
      where: { id: req.params.missionId, organization_id: user.organization_id! },
    });
    if (!mission) { sendError(res, 'Mission not found', 404); return; }

    // ── Stage check ────────────────────────────────────────────────────────────
    const validStages: Record<string, string> = {
      manager:         'pending_manager',
      hr_officer:      'pending_hr',
      finance_officer: 'pending_finance',
    };
    if (mission.status !== validStages[user.role]) {
      sendError(res, 'You cannot reject this mission at its current stage', 400);
      return;
    }

    // ── Manager department check ───────────────────────────────────────────────
    if (user.role === 'manager') {
      const dept = await Department.findOne({ where: { manager_id: user.id } });
      if (!dept || mission.department_id !== dept.id) {
        sendError(res, 'You can only reject missions from your assigned department', 403);
        return;
      }
    }

    // ── Update mission ─────────────────────────────────────────────────────────
    await mission.update({
      status:               'rejected',
      current_approver_role: null,
      rejection_reason:     comment,
    });

    // ── Log the rejection ──────────────────────────────────────────────────────
    await ApprovalLog.create({
      mission_request_id: mission.id,
      approver_id:   user.id,
      approver_role: user.role as 'manager' | 'hr_officer' | 'finance_officer',
      action:        'rejected',
      comment,
      acted_at:      new Date(),
    });

    // ── Notify employee ────────────────────────────────────────────────────────
    const employee = await User.findByPk(mission.employee_id);
    if (employee) {
      await notifyMissionUpdate({
        employeeId:   employee.id,
        orgId:        user.organization_id!,
        missionTitle: mission.title,
        status:       'rejected',
        comment,
        stage:        user.role.replace('_', ' '),
      });
    }

    sendSuccess(res, { status: 'rejected' }, 'Mission rejected');
  } catch {
    sendError(res, 'Failed to reject mission', 500);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/approvals/history
// ─────────────────────────────────────────────────────────────────────────────
export const getApprovalHistory = async (req: Request, res: Response): Promise<void> => {
  try {
    const logs = await ApprovalLog.findAll({
      where: { approver_id: req.user!.id },
      include: [
        {
          model: MissionRequest,
          as:    'mission',
          include: [{ model: User, as: 'employee', attributes: ['id', 'first_name', 'last_name'] }],
        },
      ],
      order: [['acted_at', 'DESC']],
    });
    sendSuccess(res, logs);
  } catch {
    sendError(res, 'Failed to fetch approval history', 500);
  }
};