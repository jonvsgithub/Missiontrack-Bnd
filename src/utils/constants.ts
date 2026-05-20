export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  ORG_ADMIN: 'org_admin',
  MANAGER: 'manager',
  HR_OFFICER: 'hr_officer',
  FINANCE_OFFICER: 'finance_officer',
  EMPLOYEE: 'employee',
} as const;

export const MISSION_STATUS = {
  DRAFT: 'draft',
  PENDING_MANAGER: 'pending_manager',
  PENDING_HR: 'pending_hr',
  PENDING_FINANCE: 'pending_finance',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
} as const;

export const ORG_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SUSPENDED: 'suspended',
} as const;

export const INVITATION_EXPIRY_HOURS = 48;
export const RESET_TOKEN_EXPIRY_HOURS = 1;
export const PENDING_REMINDER_HOURS = 48;
export const ORG_REMINDER_HOURS = 24;
export const BUDGET_WARNING_THRESHOLD = 0.8; // 80%
export const BUDGET_CRITICAL_THRESHOLD = 0.9; // 90%
