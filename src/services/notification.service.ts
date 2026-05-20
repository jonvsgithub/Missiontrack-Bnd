import { Notification } from '../models';
import { sendMissionStatusEmail, sendApprovalPendingEmail, sendNewMissionForApprovalEmail, sendExpenseStatusEmail, sendNewExpensePendingEmail } from './email.service';
import User from '../models/User';

interface NotificationPayload {
  user_id: string;
  organization_id?: string | null;
  title: string;
  message: string;
  type: 'approval' | 'rejection' | 'reminder' | 'system';
}

export const createNotification = async (payload: NotificationPayload): Promise<void> => {
  try {
    await Notification.create(payload);

    // Send email to user
    const user = await User.findByPk(payload.user_id, {
      attributes: ['email', 'first_name', 'last_name'],
    });

    if (user) {
      // Fire email asynchronously - don't await to avoid blocking
      sendApprovalPendingEmail(
        user.email,
        `${user.first_name} ${user.last_name}`,
        0, // count not applicable for general notifications
        payload.type
      ).catch(() => {});
    }
  } catch (err) {
    console.error('Notification error:', err);
  }
};

export const notifyMissionUpdate = async (params: {
  employeeId: string;
  orgId: string;
  missionTitle: string;
  status: string;
  comment?: string;
  stage?: string;
}): Promise<void> => {
  try {
    const { employeeId, orgId, missionTitle, status, comment, stage } = params;

    const messages: Record<string, { title: string; message: string; type: 'approval' | 'rejection' | 'reminder' | 'system' }> = {
      pending_hr: {
        title: 'Mission Approved by Manager',
        message: `Your mission request "${missionTitle}" has been approved by your manager and forwarded to HR.`,
        type: 'approval',
      },
      pending_finance: {
        title: 'Mission Approved by HR',
        message: `Your mission request "${missionTitle}" has been approved by HR and forwarded to Finance.`,
        type: 'approval',
      },
      approved: {
        title: '🎉 Mission Fully Approved!',
        message: `Your mission request "${missionTitle}" is fully approved. You are cleared to proceed!`,
        type: 'approval',
      },
      rejected: {
        title: 'Mission Request Rejected',
        message: `Your mission request "${missionTitle}" was rejected${stage ? ` at the ${stage} stage` : ''}. ${comment ? `Reason: ${comment}` : ''}`,
        type: 'rejection',
      },
    };

    const notif = messages[status];
    if (!notif) return;

    await Notification.create({
      user_id: employeeId,
      organization_id: orgId,
      title: notif.title,
      message: notif.message,
      type: notif.type,
    });

    // Send email
    const user = await User.findByPk(employeeId, {
      attributes: ['email', 'first_name', 'last_name'],
    });
    if (user) {
      sendMissionStatusEmail(
        user.email,
        `${user.first_name} ${user.last_name}`,
        missionTitle,
        status,
        comment,
        stage
      ).catch(() => {});
    }
  } catch (err) {
    console.error('Notify mission update error:', err);
  }
};

export const notifyApprover = async (params: {
  approverId: string;
  orgId: string;
  missionTitle: string;
  employeeName: string;
  type: 'new' | 'resubmit';
}): Promise<void> => {
  try {
    const { approverId, orgId, missionTitle, employeeName, type } = params;

    const isResubmit = type === 'resubmit';
    await Notification.create({
      user_id: approverId,
      organization_id: orgId,
      title: isResubmit ? 'Mission Request Resubmitted' : 'New Mission Request Pending',
      message: isResubmit
        ? `${employeeName} has resubmitted a mission request "${missionTitle}" for your review.`
        : `${employeeName} submitted a mission request "${missionTitle}" awaiting your review.`,
      type: 'approval',
    });

    // Send email to approver
    const approver = await User.findByPk(approverId, {
      attributes: ['email', 'first_name', 'last_name'],
    });

    if (approver) {
      sendNewMissionForApprovalEmail(
        approver.email,
        `${approver.first_name} ${approver.last_name}`,
        employeeName,
        missionTitle
      ).catch(() => {});
    }
  } catch (err) {
    console.error('Notify approver error:', err);
  }
};

export const notifyExpenseApprover = async (params: {
  approverId: string;
  orgId: string;
  missionTitle: string;
  employeeName: string;
}): Promise<void> => {
  try {
    const { approverId, orgId, missionTitle, employeeName } = params;

    await Notification.create({
      user_id: approverId,
      organization_id: orgId,
      title: 'New Expense Awaiting Verification',
      message: `${employeeName} submitted an expense report for mission "${missionTitle}" awaiting your review.`,
      type: 'approval',
    });

    const approver = await User.findByPk(approverId, {
      attributes: ['email', 'first_name', 'last_name'],
    });

    if (approver) {
      sendNewExpensePendingEmail(
        approver.email,
        `${approver.first_name} ${approver.last_name}`,
        employeeName,
        missionTitle
      ).catch(() => {});
    }
  } catch (err) {
    console.error('Notify expense approver error:', err);
  }
};

export const notifyExpenseUpdate = async (params: {
  employeeId: string;
  orgId: string;
  missionTitle: string;
  status: 'verified' | 'rejected';
  reason?: string;
}): Promise<void> => {
  try {
    const { employeeId, orgId, missionTitle, status, reason } = params;

    await Notification.create({
      user_id: employeeId,
      organization_id: orgId,
      title: status === 'verified' ? 'Expense Verified' : 'Expense Rejected',
      message: status === 'verified'
        ? `Your expense report for mission "${missionTitle}" has been verified.`
        : `Your expense report for mission "${missionTitle}" was rejected. ${reason ? `Reason: ${reason}` : ''}`,
      type: status === 'verified' ? 'approval' : 'rejection',
    });

    const user = await User.findByPk(employeeId, {
      attributes: ['email', 'first_name', 'last_name'],
    });

    if (user) {
      sendExpenseStatusEmail(
        user.email,
        `${user.first_name} ${user.last_name}`,
        missionTitle,
        status,
        reason
      ).catch(() => {});
    }
  } catch (err) {
    console.error('Notify expense update error:', err);
  }
};
