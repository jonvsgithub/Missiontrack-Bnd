import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export interface BudgetAttributes {
  id: string;
  organization_id: string;
  department_id: string;
  fiscal_year: number;
  total_amount: number;
  allocated_amount: number;
  remaining_amount: number;
  currency: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface BudgetCreationAttributes
  extends Optional<BudgetAttributes, 'id' | 'allocated_amount' | 'currency' | 'remaining_amount'> {}

class Budget
  extends Model<BudgetAttributes, BudgetCreationAttributes>
  implements BudgetAttributes {
  public id!: string;
  public organization_id!: string;
  public department_id!: string;
  public fiscal_year!: number;
  public total_amount!: number;
  public allocated_amount!: number;
  public remaining_amount!: number;
  public currency!: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Budget.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    organization_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    department_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    fiscal_year: { type: DataTypes.INTEGER, allowNull: false },
    total_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    allocated_amount: { type: DataTypes.DECIMAL(14, 2), defaultValue: 0 },
    remaining_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    currency: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'USD' },
  },
  {
    sequelize,
    tableName: 'budgets',
    modelName: 'Budget',
  }
);

export default Budget;
