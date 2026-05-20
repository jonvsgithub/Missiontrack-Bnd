import { Router } from 'express';
import * as authCtrl from '../controllers/auth.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireRoles } from '../middlewares/role.middleware';
import upload from '../config/multer';
import { authRateLimiter, registrationRateLimiter } from '../middlewares/rateLimit.middleware';

const router = Router();


router.post('/register-organization', registrationRateLimiter, upload.array('documents', 5), authCtrl.registerOrganization);
router.post('/login', authRateLimiter, authCtrl.login);
router.post('/forgot-password', authRateLimiter, authCtrl.forgotPassword);
router.post('/reset-password', authCtrl.resetPassword);
router.post('/verify-email', authCtrl.verifyEmail);
router.post('/accept-invitation/:token', authCtrl.acceptInvitation);
router.get('/invitation/:token', authCtrl.getInvitationByToken);
router.get('/me', authenticate, authCtrl.getMe);
router.post('/invite', authenticate, requireRoles('org_admin'), authCtrl.sendInvite);

export default router;
