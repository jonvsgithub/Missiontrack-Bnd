import cron from 'node-cron';
import { Op } from 'sequelize';
import { MissionRequest, Organization, User, Budget, Department } from '../models';
import { sendApprovalPendingEmail } from '../services/email.service';
import { PENDING_REMINDER_HOURS, ORG_REMINDER_HOURS, BUDGET_WARNING_THRESHOLD, BUDGET_CRITICAL_THRESHOLD } from '../utils/constants';

export const startCronJobs = () => {
  // 1. Daily at 8:00 AM — Pending Approvals Reminder
  cron.schedule('0 8 * * *', async () => {
    try {
      const threshold = new Date(Date.now() - PENDING_REMINDER_HOURS * 3600 * 1000);

      // Find all pending missions older than threshold
      const pendingMissions = await MissionRequest.findAll({
        where: {
          status: { [Op.in]: ['pending_manager', 'pending_hr', 'pending_finance'] },
          updatedAt: { [Op.lte]: threshold },
        },
      });

      // Group missions by approver role and org
      const alerts = new Map<string, { role: string; orgId: string; count: number }>();

      for (const m of pendingMissions) {
        if (!m.current_approver_role) continue;
        const key = `${m.organization_id}_${m.current_approver_role}`;
        if (!alerts.has(key)) alerts.set(key, { role: m.current_approver_role, orgId: m.organization_id!, count: 0 });
        alerts.get(key)!.count++;
      }

      // Notify approvers
      for (const alert of alerts.values()) {
        const approvers = await User.findAll({
          where: { organization_id: alert.orgId, role: alert.role, status: 'active' },
        });
        await Promise.all(approvers.map(a =>
          sendApprovalPendingEmail(a.email, `${a.first_name} ${a.last_name}`, alert.count, alert.role).catch(() => {})
        ));
      }
      console.log('✅ Cron: Pending approval reminders sent.');
    } catch (err) { console.error('Cron error (Approvals):', err); }
  });

  // 2. Daily at 8:00 AM — Pending Org Registrations (Super Admin)
  cron.schedule('0 8 * * *', async () => {
    try {
      const threshold = new Date(Date.now() - ORG_REMINDER_HOURS * 3600 * 1000);
      const pendingOrgs = await Organization.count({
        where: { status: 'pending', createdAt: { [Op.lte]: threshold } },
      });

      if (pendingOrgs > 0) {
        const superAdmins = await User.findAll({ where: { role: 'super_admin' } });
        // Can reuse sendApprovalPendingEmail for this specific alert
        await Promise.all(superAdmins.map(sa =>
          sendApprovalPendingEmail(sa.email, sa.first_name, pendingOrgs, 'super_admin').catch(() => {})
        ));
      }
      console.log('✅ Cron: Pending org reminders sent.');
    } catch (err) { console.error('Cron error (Orgs):', err); }
  });

  // 3. Daily at 9:00 AM — Budget Alerts
  cron.schedule('0 9 * * *', async () => {
    try {
      const budgets = await Budget.findAll({
        where: { fiscal_year: new Date().getFullYear() },
        include: [{ model: Department, as: 'department' }],
      });

      for (const b of budgets) {
        const utilization = Number(b.allocated_amount) / Number(b.total_amount);
        if (utilization >= BUDGET_WARNING_THRESHOLD) {
          const orgAdmins = await User.findAll({
            where: { organization_id: b.organization_id, role: 'org_admin', status: 'active' },
          });
          // In real app, we'd send a specific budget email template here
          // For now, logging to console for demo
          console.log(`⚠️ Budget Alert: ${b.organization_id} - Utilization: ${(utilization * 100).toFixed(1)}%`);
        }
      }
      console.log('✅ Cron: Budget alerts checked.');
    } catch (err) { console.error('Cron error (Budgets):', err); }
  });

  console.log('🕒 Cron jobs initialized.');
};
