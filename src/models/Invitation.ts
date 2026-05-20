import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export type InvitationRole = 'org_admin' | 'manager' | 'hr_officer' | 'finance_officer' | 'employee';

export interface InvitationAttributes {
  id: string;
  organization_id: string;
  email: string;
  role: InvitationRole;
  department_id?: string | null;
  job_title?: string | null;
  token: string;
  status: 'pending' | 'accepted' | 'expired';
  expires_at: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface InvitationCreationAttributes
  extends Optional<InvitationAttributes, 'id' | 'status'> {}

class Invitation
  extends Model<InvitationAttributes, InvitationCreationAttributes>
  implements InvitationAttributes {
  public id!: string;
  public organization_id!: string;
  public email!: string;
  public role!: InvitationRole;
  public department_id?: string | null;
  public job_title?: string | null;
  public token!: string;
  public status!: 'pending' | 'accepted' | 'expired';
  public expires_at!: Date;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Invitation.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    organization_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    email: { type: DataTypes.STRING, allowNull: false },
    role: {
      type: DataTypes.ENUM('org_admin', 'manager', 'hr_officer', 'finance_officer', 'employee'),
      allowNull: false,
    },
    department_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    job_title: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    token: { type: DataTypes.STRING, allowNull: false, unique: true },
    status: {
      type: DataTypes.ENUM('pending', 'accepted', 'expired'),
      defaultValue: 'pending',
    },
    expires_at: { type: DataTypes.DATE, allowNull: false },
  },
  {
    sequelize,
    tableName: 'invitations',
    modelName: 'Invitation',
  }
);

export default Invitation;
