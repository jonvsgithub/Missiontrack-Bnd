import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export interface DocumentAttributes {
  id: string;
  organization_id: string;
  uploaded_by?: string | null;
  reference_id: string;
  reference_type: 'organization' | 'mission_request' | 'expense';
  document_type:
    | 'business_license'
    | 'business_certificate'
    | 'tax_document'
    | 'operating_license'
    | 'invitation'
    | 'conference_details'
    | 'authorization_letter'
    | 'expense_receipt'
    | 'other';
  file_name: string;
  file_url: string;
  file_size: number;
  mime_type: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface DocumentCreationAttributes
  extends Optional<DocumentAttributes, 'id'> {}

class Document
  extends Model<DocumentAttributes, DocumentCreationAttributes>
  implements DocumentAttributes {
  public id!: string;
  public organization_id!: string;
  public uploaded_by?: string | null;
  public reference_id!: string;
  public reference_type!: 'organization' | 'mission_request' | 'expense';
  public document_type!: DocumentAttributes['document_type'];
  public file_name!: string;
  public file_url!: string;
  public file_size!: number;
  public mime_type!: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Document.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    organization_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    uploaded_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    reference_id: { type: DataTypes.UUID, allowNull: false },
    reference_type: {
      type: DataTypes.ENUM('organization', 'mission_request', 'expense'),
      allowNull: false,
    },
    document_type: {
      type: DataTypes.ENUM(
        'business_license',
        'business_certificate',
        'tax_document',
        'operating_license',
        'invitation',
        'conference_details',
        'authorization_letter',
        'expense_receipt',
        'other'
      ),
      allowNull: false,
    },
    file_name: { type: DataTypes.STRING, allowNull: false },
    file_url: { type: DataTypes.STRING, allowNull: false },
    file_size: { type: DataTypes.INTEGER, allowNull: false },
    mime_type: { type: DataTypes.STRING, allowNull: false },
  },
  {
    sequelize,
    tableName: 'documents',
    modelName: 'Document',
  }
);

export default Document;
