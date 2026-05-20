import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export interface NotificationAttributes {
  id: string;
  user_id: string;
  organization_id?: string | null;
  title: string;
  message: string;
  type: 'approval' | 'rejection' | 'reminder' | 'system';
  is_read: boolean;
  createdAt?: Date;
}

export interface NotificationCreationAttributes
  extends Optional<NotificationAttributes, 'id' | 'is_read'> {}

class Notification
  extends Model<NotificationAttributes, NotificationCreationAttributes>
  implements NotificationAttributes {
  public id!: string;
  public user_id!: string;
  public organization_id?: string | null;
  public title!: string;
  public message!: string;
  public type!: 'approval' | 'rejection' | 'reminder' | 'system';
  public is_read!: boolean;
  public readonly createdAt!: Date;
}

Notification.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    organization_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    title: { type: DataTypes.STRING, allowNull: false },
    message: { type: DataTypes.TEXT, allowNull: false },
    type: {
      type: DataTypes.ENUM('approval', 'rejection', 'reminder', 'system'),
      allowNull: false,
      defaultValue: 'system',
    },
    is_read: { type: DataTypes.BOOLEAN, defaultValue: false },
  },
  {
    sequelize,
    tableName: 'notifications',
    modelName: 'Notification',
    updatedAt: false,
  }
);

export default Notification;
