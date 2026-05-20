import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export type MissionStatus =
  | 'draft'
  | 'pending_manager'
  | 'pending_hr'
  | 'pending_finance'
  | 'approved'
  | 'rejected'
  | 'cancelled';

export type TransportMode = 'car' | 'bus' | 'flight' | 'train' | 'other';
export type ApproverRole = 'manager' | 'hr_officer' | 'finance_officer';

export interface MissionRequestAttributes {
  id: string;
  organization_id: string;
  employee_id: string;
  department_id: string;
  title: string;
  purpose: string;
  destination: string;
  start_date: Date;
  end_date: Date;
  estimated_budget: number;
  currency: string;
  transport_mode: TransportMode;
  accommodation_required: boolean;
  status: MissionStatus;
  current_approver_role?: ApproverRole | null;
  resubmission_count: number;
  rejection_reason?: string | null;
  allocated_budget?: number | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface MissionRequestCreationAttributes
  extends Optional<MissionRequestAttributes, 'id' | 'status' | 'resubmission_count' | 'currency' | 'accommodation_required' | 'current_approver_role' | 'rejection_reason' | 'allocated_budget'> {}

class MissionRequest
  extends Model<MissionRequestAttributes, MissionRequestCreationAttributes>
  implements MissionRequestAttributes {
  public id!: string;
  public organization_id!: string;
  public employee_id!: string;
  public department_id!: string;
  public title!: string;
  public purpose!: string;
  public destination!: string;
  public start_date!: Date;
  public end_date!: Date;
  public estimated_budget!: number;
  public currency!: string;
  public transport_mode!: TransportMode;
  public accommodation_required!: boolean;
  public status!: MissionStatus;
  public current_approver_role?: ApproverRole | null;
  public resubmission_count!: number;
  public rejection_reason?: string | null;
  public allocated_budget?: number | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;

  // Associations (lazy types or any if complex)
  public documents?: any[];
  public employee?: any;
  public department?: any;
}

MissionRequest.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    organization_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    employee_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    department_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    title: { type: DataTypes.STRING, allowNull: false },
    purpose: { type: DataTypes.TEXT, allowNull: false },
    destination: { type: DataTypes.STRING, allowNull: false },
    start_date: { type: DataTypes.DATEONLY, allowNull: false },
    end_date: { type: DataTypes.DATEONLY, allowNull: false },
    estimated_budget: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    currency: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'USD' },
    transport_mode: {
      type: DataTypes.ENUM('car', 'bus', 'flight', 'train', 'other'),
      allowNull: false,
    },
    accommodation_required: { type: DataTypes.BOOLEAN, defaultValue: false },
    status: {
      type: DataTypes.ENUM('draft','pending_manager','pending_hr','pending_finance','approved','rejected','cancelled'),
      defaultValue: 'pending_manager',
      allowNull: false,
    },
    current_approver_role: {
      type: DataTypes.ENUM('manager', 'hr_officer', 'finance_officer'),
      allowNull: true,
    },
    resubmission_count: { type: DataTypes.INTEGER, defaultValue: 0 },
    rejection_reason: { type: DataTypes.TEXT, allowNull: true },
    allocated_budget: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
  },
  {
    sequelize,
    tableName: 'mission_requests',
    modelName: 'MissionRequest',
  }
);

export default MissionRequest;
