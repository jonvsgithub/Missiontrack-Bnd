import { Request, Response } from 'express';
import { Document } from '../models';
import { sendSuccess, sendError } from '../utils/helpers';
import path from 'path';
import fs from 'fs';

// POST /api/v1/documents/upload
export const uploadDocument = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.file) { sendError(res, 'No file uploaded', 400); return; }
    const { reference_id, reference_type, document_type } = req.body;

    const doc = await Document.create({
      organization_id: req.user!.organization_id!,
      uploaded_by: req.user!.id,
      reference_id, reference_type, document_type: document_type || 'other',
      file_name: req.file.originalname,
      file_url: `/uploads/${req.file.filename}`,
      file_size: req.file.size,
      mime_type: req.file.mimetype,
    });
    sendSuccess(res, doc, 'Document uploaded', 201);
  } catch { sendError(res, 'Failed to upload document', 500); }
};

// GET /api/v1/documents/:referenceId
export const getDocumentsByReference = async (req: Request, res: Response): Promise<void> => {
  try {
    const docs = await Document.findAll({
      where: { reference_id: req.params.referenceId },
      order: [['createdAt', 'DESC']],
    });
    sendSuccess(res, docs);
  } catch { sendError(res, 'Failed to fetch documents', 500); }
};

// DELETE /api/v1/documents/:id
export const deleteDocument = async (req: Request, res: Response): Promise<void> => {
  try {
    const doc = await Document.findOne({
      where: { id: req.params.id, uploaded_by: req.user!.id },
    });
    if (!doc) { sendError(res, 'Document not found', 404); return; }

    // Remove file from disk
    const filePath = path.join(__dirname, '../../uploads', path.basename(doc.file_url));
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    await doc.destroy();
    sendSuccess(res, null, 'Document deleted');
  } catch { sendError(res, 'Failed to delete document', 500); }
};
