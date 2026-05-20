import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export interface ExpenseAttributes {
  id: string;
  mission_request_id: string;
  employee_id: string;
  organization_id: string;
  description: string;
  amount: number;
  currency: string;
  expense_date: Date;
  receipt_urls?: string[] | null;
  status: 'pending' | 'verified' | 'rejected';
  rejection_reason?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ExpenseCreationAttributes
  extends Optional<ExpenseAttributes, 'id' | 'status' | 'currency'> {}

class Expense
  extends Model<ExpenseAttributes, ExpenseCreationAttributes>
  implements ExpenseAttributes {
  public id!: string;
  public mission_request_id!: string;
  public employee_id!: string;
  public organization_id!: string;
  public description!: string;
  public amount!: number;
  public currency!: string;
  public expense_date!: Date;
  public receipt_urls?: string[] | null;
  public status!: 'pending' | 'verified' | 'rejected';
  public rejection_reason?: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Expense.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    mission_request_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    employee_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    organization_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    description: { type: DataTypes.STRING, allowNull: false },
    amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    currency: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'USD' },
    expense_date: { type: DataTypes.DATEONLY, allowNull: false },
    receipt_urls: { 
      type: DataTypes.TEXT, 
      allowNull: true,
      get() {
        const val = this.getDataValue('receipt_urls' as any);
        return val ? JSON.parse(val as any) : [];
      },
      set(val: string[]) {
        this.setDataValue('receipt_urls' as any, JSON.stringify(val));
      }
    },
    status: {
      type: DataTypes.ENUM('pending', 'verified', 'rejected'),
      defaultValue: 'pending',
    },
    rejection_reason: { type: DataTypes.TEXT, allowNull: true },
  },
  {
    sequelize,
    tableName: 'expenses',
    modelName: 'Expense',
  }
);

export default Expense;
