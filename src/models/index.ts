import Organization from './Organization';
import User from './User';
import Department from './Department';
import MissionRequest from './MissionRequest';
import ApprovalLog from './ApprovalLog';
import Budget from './Budget';
import Expense from './Expense';
import Notification from './Notification';
import Invitation from './Invitation';
import Document from './Document';

// Organization associations
Organization.hasMany(User, { foreignKey: 'organization_id', as: 'users' });
Organization.hasMany(Department, { foreignKey: 'organization_id', as: 'departments' });
Organization.hasMany(MissionRequest, { foreignKey: 'organization_id', as: 'missions' });
Organization.hasMany(Budget, { foreignKey: 'organization_id', as: 'budgets' });
Organization.hasMany(Expense, { foreignKey: 'organization_id', as: 'expenses' });
Organization.hasMany(Invitation, { foreignKey: 'organization_id', as: 'invitations' });
Organization.hasMany(Document, { foreignKey: 'organization_id', as: 'documents' });
Organization.hasMany(Notification, { foreignKey: 'organization_id', as: 'notifications' });

// User associations
User.belongsTo(Organization, { foreignKey: 'organization_id', as: 'organization' });
User.belongsTo(Department, { foreignKey: 'department_id', as: 'department' });
User.hasMany(MissionRequest, { foreignKey: 'employee_id', as: 'missions' });
User.hasMany(ApprovalLog, { foreignKey: 'approver_id', as: 'approvalLogs' });
User.hasMany(Expense, { foreignKey: 'employee_id', as: 'expenses' });
User.hasMany(Notification, { foreignKey: 'user_id', as: 'notifications' });

// Department associations
Department.belongsTo(Organization, { foreignKey: 'organization_id', as: 'organization' });
Department.belongsTo(User, { foreignKey: 'manager_id', as: 'manager' });
Department.hasMany(User, { foreignKey: 'department_id', as: 'members' });
Department.hasMany(MissionRequest, { foreignKey: 'department_id', as: 'missions' });
Department.hasMany(Budget, { foreignKey: 'department_id', as: 'budgets' });

// MissionRequest associations
MissionRequest.belongsTo(Organization, { foreignKey: 'organization_id', as: 'organization' });
MissionRequest.belongsTo(User, { foreignKey: 'employee_id', as: 'employee' });
MissionRequest.belongsTo(Department, { foreignKey: 'department_id', as: 'department' });
MissionRequest.hasMany(ApprovalLog, { foreignKey: 'mission_request_id', as: 'approvalLogs' });
MissionRequest.hasMany(Expense, { foreignKey: 'mission_request_id', as: 'expenses' });
MissionRequest.hasMany(Document, { foreignKey: 'reference_id', as: 'documents', constraints: false });


// ApprovalLog associations
ApprovalLog.belongsTo(MissionRequest, { foreignKey: 'mission_request_id', as: 'mission' });
ApprovalLog.belongsTo(User, { foreignKey: 'approver_id', as: 'approver' });

// Budget associations
Budget.belongsTo(Organization, { foreignKey: 'organization_id', as: 'organization' });
Budget.belongsTo(Department, { foreignKey: 'department_id', as: 'department' });

// Expense associations
Expense.belongsTo(MissionRequest, { foreignKey: 'mission_request_id', as: 'mission' });
Expense.belongsTo(User, { foreignKey: 'employee_id', as: 'employee' });
Expense.belongsTo(Organization, { foreignKey: 'organization_id', as: 'organization' });

// Notification associations
Notification.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
Notification.belongsTo(Organization, { foreignKey: 'organization_id', as: 'organization' });

// Invitation associations
Invitation.belongsTo(Organization, { foreignKey: 'organization_id', as: 'organization' });
Invitation.belongsTo(Department, { foreignKey: 'department_id', as: 'department' });

// Document associations
Document.belongsTo(Organization, { foreignKey: 'organization_id', as: 'organization' });
Document.belongsTo(User, { foreignKey: 'uploaded_by', as: 'uploader' });

export {
  Organization,
  User,
  Department,
  MissionRequest,
  ApprovalLog,
  Budget,
  Expense,
  Notification,
  Invitation,
  Document,
};
