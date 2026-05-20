import { Router } from 'express';
import * as docCtrl from '../controllers/document.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireActiveStatus } from '../middlewares/role.middleware';
import upload from '../config/multer';

const router = Router();
router.use(authenticate, requireActiveStatus);

router.post('/upload', upload.single('file'), docCtrl.uploadDocument);
router.get('/:referenceId', docCtrl.getDocumentsByReference);
router.delete('/:id', docCtrl.deleteDocument);

export default router;
