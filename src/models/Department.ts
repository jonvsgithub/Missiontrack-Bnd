import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export interface DepartmentAttributes {
  id: string;
  organization_id: string;
  name: string;
  description?: string | null;
  manager_id?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface DepartmentCreationAttributes
  extends Optional<DepartmentAttributes, 'id'> {}

class Department
  extends Model<DepartmentAttributes, DepartmentCreationAttributes>
  implements DepartmentAttributes {
  public id!: string;
  public organization_id!: string;
  public name!: string;
  public description?: string | null;
  public manager_id?: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Department.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    organization_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    name: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    manager_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'departments',
    modelName: 'Department',
  }
);

export default Department;
