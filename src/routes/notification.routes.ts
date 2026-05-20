import { Router } from 'express';
import * as notifCtrl from '../controllers/notification.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireActiveStatus } from '../middlewares/role.middleware';

const router = Router();
router.use(authenticate, requireActiveStatus);

router.get('/', notifCtrl.getNotifications);
router.patch('/read-all', notifCtrl.markAllAsRead);
router.patch('/:id/read', notifCtrl.markAsRead);

export default router;
