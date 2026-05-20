import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export interface OrganizationAttributes {
  id: string;
  name: string;
  industry: string;
  country: string;
  address: string;
  company_size?: string;
  website?: string;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  rejection_reason?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface OrganizationCreationAttributes
  extends Optional<OrganizationAttributes, 'id' | 'status'> {}

class Organization
  extends Model<OrganizationAttributes, OrganizationCreationAttributes>
  implements OrganizationAttributes {
  public id!: string;
  public name!: string;
  public industry!: string;
  public country!: string;
  public address!: string;
  public company_size?: string;
  public website?: string;
  public status!: 'pending' | 'approved' | 'rejected' | 'suspended';
  public rejection_reason?: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Organization.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    industry: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    country: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    address: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    company_size: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    website: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('pending', 'approved', 'rejected', 'suspended'),
      defaultValue: 'pending',
      allowNull: false,
    },
    rejection_reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'organizations',
    modelName: 'Organization',
  }
);

export default Organization;
