import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export type UserRole = 'super_admin' | 'org_admin' | 'manager' | 'hr_officer' | 'finance_officer' | 'employee';
export type UserStatus = 'active' | 'inactive' | 'suspended';

export interface UserAttributes {
  id: string;
  organization_id?: string | null;
  department_id?: string | null;
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  phone?: string | null;
  job_title?: string | null;
  role: UserRole;
  status: UserStatus;
  email_verified: boolean;
  verification_token?: string | null;
  verification_token_expires?: Date | null;
  login_attempts: number;
  lock_until?: Date | null;
  reset_token?: string | null;
  reset_token_expires?: Date | null;
  is_active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface UserCreationAttributes
  extends Optional<UserAttributes, 'id' | 'status' | 'is_active' | 'email_verified' | 'login_attempts' | 'lock_until' | 'verification_token' | 'verification_token_expires' | 'reset_token' | 'reset_token_expires'> {}

class User
  extends Model<UserAttributes, UserCreationAttributes>
  implements UserAttributes {
  public id!: string;
  public organization_id?: string | null;
  public department_id?: string | null;
  public first_name!: string;
  public last_name!: string;
  public email!: string;
  public password!: string;
  public phone?: string | null;
  public job_title?: string | null;
  public role!: UserRole;
  public status!: UserStatus;
  public email_verified!: boolean;
  public verification_token?: string | null;
  public verification_token_expires?: Date | null;
  public login_attempts!: number;
  public lock_until?: Date | null;
  public reset_token?: string | null;
  public reset_token_expires?: Date | null;
  public is_active!: boolean;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;

  get fullName(): string {
    return `${this.first_name} ${this.last_name}`;
  }
}

User.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    organization_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    department_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    first_name: { type: DataTypes.STRING, allowNull: false },
    last_name: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false, unique: true },
    password: { type: DataTypes.STRING, allowNull: false },
    phone: { type: DataTypes.STRING, allowNull: true },
    job_title: { type: DataTypes.STRING, allowNull: true },
    role: {
      type: DataTypes.ENUM('super_admin', 'org_admin', 'manager', 'hr_officer', 'finance_officer', 'employee'),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('active', 'inactive', 'suspended'),
      defaultValue: 'inactive',
      allowNull: false,
    },
    email_verified: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    verification_token: { type: DataTypes.STRING, allowNull: true },
    verification_token_expires: { type: DataTypes.DATE, allowNull: true },
    login_attempts: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    lock_until: { type: DataTypes.DATE, allowNull: true },
    reset_token: { type: DataTypes.STRING, allowNull: true },
    reset_token_expires: { type: DataTypes.DATE, allowNull: true },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: 'users',
    modelName: 'User',
  }
);

export default User;
