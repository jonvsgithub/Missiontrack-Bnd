import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export interface ApprovalLogAttributes {
  id: string;
  mission_request_id: string;
  approver_id: string;
  approver_role: 'manager' | 'hr_officer' | 'finance_officer';
  action: 'approved' | 'rejected' | 'resubmitted';
  comment?: string | null;
  acted_at: Date;
  createdAt?: Date;
}

export interface ApprovalLogCreationAttributes
  extends Optional<ApprovalLogAttributes, 'id'> {}

class ApprovalLog
  extends Model<ApprovalLogAttributes, ApprovalLogCreationAttributes>
  implements ApprovalLogAttributes {
  public id!: string;
  public mission_request_id!: string;
  public approver_id!: string;
  public approver_role!: 'manager' | 'hr_officer' | 'finance_officer';
  public action!: 'approved' | 'rejected' | 'resubmitted';
  public comment?: string | null;
  public acted_at!: Date;
  public readonly createdAt!: Date;
}

ApprovalLog.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    mission_request_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'mission_requests', key: 'id' },
    },
    approver_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
    },
    approver_role: {
      type: DataTypes.ENUM('manager', 'hr_officer', 'finance_officer'),
      allowNull: false,
    },
    action: {
      type: DataTypes.ENUM('approved', 'rejected', 'resubmitted'),
      allowNull: false,
    },
    comment: { type: DataTypes.TEXT, allowNull: true },
    acted_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  {
    sequelize,
    tableName: 'approval_logs',
    modelName: 'ApprovalLog',
    updatedAt: false,
  }
);

export default ApprovalLog;
