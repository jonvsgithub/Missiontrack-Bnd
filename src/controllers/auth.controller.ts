import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { User, Organization, Invitation, Document } from '../models';
import { generateToken } from '../utils/token';
import { sendSuccess, sendError } from '../utils/helpers';
import {
  sendWelcomeEmail,
  sendPasswordResetEmail,
  sendInvitationEmail,
  sendNewRegistrationEmail,
  sendEmailVerificationEmail,
} from '../services/email.service';

// POST /api/v1/auth/register-organization
export const registerOrganization = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      // Company info
      name, industry, country, address, company_size, website,
      // Rep info
      first_name, last_name, email, phone, job_title,
      // Password
      password,
    } = req.body;

    // Check if email already used
    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      sendError(res, 'An account with this email already exists', 409);
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const verificationExpires = new Date(Date.now() + 24 * 3600000); // 24 hours

    // Create organization with pending status
    const org = await Organization.create({
      name, industry, country, address, company_size, website,
      status: 'pending',
    });

    // Create rep user — inactive until email verified AND org approved
    const user = await User.create({
      organization_id: org.id,
      first_name, last_name, email, phone, job_title,
      password: hashedPassword,
      role: 'org_admin',
      status: 'inactive',
      email_verified: false,
      verification_token: verificationToken,
      verification_token_expires: verificationExpires,
    });

    // Send verification email
    try {
      await sendEmailVerificationEmail(email, first_name, verificationToken);
    } catch (emailErr) {
      console.error('Verification email failed:', emailErr);
    }

    // Handle uploaded documents if any
    const rawFiles = req.files;
    let files: Express.Multer.File[] = [];

    if (Array.isArray(rawFiles)) {
      files = rawFiles;
    } else if (rawFiles && typeof rawFiles === 'object') {
      files = (rawFiles as any).documents || [];
    }

    if (files.length > 0) {
      const docTypes = req.body.document_types
        ? (Array.isArray(req.body.document_types) ? req.body.document_types : [req.body.document_types])
        : [];

      try {
        await Promise.all(
          files.map((file, i) =>
            Document.create({
              organization_id: org.id,
              uploaded_by: user.id,
              reference_id: org.id,
              reference_type: 'organization',
              document_type: docTypes[i] || 'business_license',
              file_name: file.originalname,
              file_url: `/uploads/${file.filename}`,
              file_size: file.size,
              mime_type: file.mimetype,
            })
          )
        );
      } catch (docErr) {
        console.error('Document saving failed:', docErr);
      }
    }

    // Notify super admin
    try {
      const superAdmin = await User.findOne({ where: { role: 'super_admin' } });
      if (superAdmin) {
        sendNewRegistrationEmail(superAdmin.email, name).catch(() => {});
      }
    } catch (emailErr) {
      console.error('Notification email failed:', emailErr);
    }

    sendSuccess(
      res,
      { organization_id: org.id, status: org.status },
      'Registration submitted successfully. Awaiting admin approval.',
      201
    );
  } catch (err) {
    console.error('Registration core error:', err);
    sendError(res, 'Registration failed. Please contact support.', 500);
  }
};

// POST /api/v1/auth/login
export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({
      where: { email },
      include: [{ model: Organization, as: 'organization', attributes: ['status', 'name'] }],
    });

    if (!user) {
      sendError(res, 'Invalid email or password', 401);
      return;
    }

    // Check if account is locked
    if (user.lock_until && user.lock_until > new Date()) {
      const remainingMinutes = Math.ceil((user.lock_until.getTime() - Date.now()) / 60000);
      sendError(res, `Account is temporarily locked due to multiple failed attempts. Please try again in ${remainingMinutes} minutes.`, 403);
      return;
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      // Increment login attempts
      const newAttempts = user.login_attempts + 1;
      const updates: any = { login_attempts: newAttempts };
      
      if (newAttempts >= 5) {
        updates.lock_until = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes lockout
      }
      
      await user.update(updates);
      
      const remainingAttempts = 5 - newAttempts;
      const message = remainingAttempts > 0 
        ? `Invalid email or password. ${remainingAttempts} attempts remaining before lockout.`
        : 'Invalid email or password. Account has been locked for 15 minutes.';
        
      sendError(res, message, 401);
      return;
    }

    // Reset attempts on successful login
    if (user.login_attempts > 0 || user.lock_until) {
      await user.update({ login_attempts: 0, lock_until: null });
    }

    // Check org status for non-super-admin
    if (user.role !== 'super_admin' && user.organization_id) {
      const org = await Organization.findByPk(user.organization_id);
      if (org && org.status === 'pending') {
        sendError(res, 'Your organization is pending admin approval. Please wait for approval before logging in.', 403);
        return;
      }
      if (org && org.status === 'rejected') {
        sendError(res, 'Your organization registration was rejected. Please re-register.', 403);
        return;
      }
      if (org && org.status === 'suspended') {
        sendError(res, 'Your organization has been suspended. Please contact support.', 403);
        return;
      }
    }

    if (user.role !== 'super_admin' && !user.email_verified) {
      sendError(res, 'Please verify your email address before logging in.', 403);
      return;
    }

    if (user.status !== 'active') {
      sendError(res, 'Your account is not active. Please contact your administrator.', 403);
      return;
    }

    if (user.is_active === false) {
      sendError(res, 'Your account has been deactivated. Please contact your HR department.', 403);
      return;
    }

    const token = generateToken({
      id: user.id,
      email: user.email,
      role: user.role,
      organization_id: user.organization_id || null,
      department_id: user.department_id || null,
      status: user.status,
    });

    sendSuccess(res, {
      token,
      user: {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        role: user.role,
        status: user.status,
        organization_id: user.organization_id,
        department_id: user.department_id,
        organization: (user as any).organization
      },
    }, 'Login successful');
  } catch (err) {
    console.error(err);
    sendError(res, 'Login failed', 500);
  }
};

// POST /api/v1/auth/forgot-password
export const forgotPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ where: { email } });

    // Always respond with success to prevent email enumeration
    if (!user) {
      sendSuccess(res, null, 'If an account with that email exists, a reset link has been sent.');
      return;
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetExpires = new Date(Date.now() + 3600000); // 1 hour

    await user.update({
      reset_token: resetToken,
      reset_token_expires: resetExpires,
    });

    await sendPasswordResetEmail(email, user.first_name, resetToken);

    sendSuccess(res, null, 'If an account with that email exists, a reset link has been sent.');
  } catch (err) {
    console.error(err);
    sendError(res, 'Failed to process request', 500);
  }
};

// POST /api/v1/auth/reset-password
export const resetPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { token, password } = req.body;

    const user = await User.findOne({ where: { reset_token: token } });

    if (!user || !user.reset_token_expires || user.reset_token_expires < new Date()) {
      sendError(res, 'Invalid or expired reset token', 400);
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    await user.update({
      password: hashedPassword,
      reset_token: null,
      reset_token_expires: null,
    });

    sendSuccess(res, null, 'Password reset successfully. You can now log in.');
  } catch (err) {
    console.error(err);
    sendError(res, 'Password reset failed', 500);
  }
};

// POST /api/v1/auth/verify-email
export const verifyEmail = async (req: Request, res: Response): Promise<void> => {
  try {
    const { token } = req.body;
    const user = await User.findOne({
      where: {
        verification_token: token,
        verification_token_expires: { [Symbol.for('gte') as any]: new Date() }
      }
    });

    if (!user) {
      sendError(res, 'Invalid or expired verification token', 400);
      return;
    }

    await user.update({
      email_verified: true,
      verification_token: null,
      verification_token_expires: null,
      // If was inactive, might stay inactive until org approved, but user is verified
    });

    sendSuccess(res, null, 'Email verified successfully. You can now log in once your organization is approved.');
  } catch (err) {
    console.error('Email verification error:', err);
    sendError(res, 'Verification failed', 500);
  }
};

// POST /api/v1/auth/accept-invitation/:token
export const acceptInvitation = async (req: Request, res: Response): Promise<void> => {
  try {
    const { token } = req.params;
    const { first_name, last_name, phone, password, job_title } = req.body;

    const invitation = await Invitation.findOne({ where: { token, status: 'pending' } });

    if (!invitation) {
      sendError(res, 'Invalid or expired invitation', 400);
      return;
    }

    if (invitation.expires_at < new Date()) {
      await invitation.update({ status: 'expired' });
      sendError(res, 'This invitation has expired', 400);
      return;
    }

    // Check if user with this email already exists
    const existingUser = await User.findOne({ where: { email: invitation.email } });
    if (existingUser) {
      sendError(res, 'An account with this email already exists', 409);
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      organization_id: invitation.organization_id,
      department_id: invitation.department_id || null,
      first_name, last_name, phone,
      job_title: job_title || invitation.job_title || null,
      email: invitation.email,
      password: hashedPassword,
      role: invitation.role,
      status: 'active',
      email_verified: true, // Marked as verified because they accepted the invitation via email
    });

    await invitation.update({ status: 'accepted' });

    const jwtToken = generateToken({
      id: user.id,
      email: user.email,
      role: user.role,
      organization_id: user.organization_id || null,
      department_id: user.department_id || null,
      status: user.status,
    });

    sendSuccess(res, {
      token: jwtToken,
      user: {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        role: user.role,
        status: user.status,
        organization_id: user.organization_id,
      },
    }, 'Invitation accepted. Welcome to MissionTrack!', 201);
  } catch (err) {
    console.error(err);
    sendError(res, 'Failed to accept invitation', 500);
  }
};

// POST /api/v1/auth/invite (org admin invites user)
export const sendInvite = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, role, department_id } = req.body;
    const adminUser = req.user!;

    // Check if already invited or user exists
    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      sendError(res, 'A user with this email already exists', 409);
      return;
    }

    if (!adminUser.organization_id) {
      sendError(res, 'Organization not found', 404);
      return;
    }

    const org = await Organization.findByPk(adminUser.organization_id);
    if (!org) {
      sendError(res, 'Organization not found', 404);
      return;
    }

    const token = uuidv4();
    const expiresAt = new Date(Date.now() + 48 * 3600 * 1000); // 48 hours

    await Invitation.create({
      organization_id: adminUser.organization_id!,
      email,
      role,
      department_id: department_id || null,
      token,
      status: 'pending',
      expires_at: expiresAt,
    });

    await sendInvitationEmail(email, org.name, role, token);

    sendSuccess(res, { email, role }, 'Invitation sent successfully', 201);
  } catch (err) {
    console.error(err);
    sendError(res, 'Failed to send invitation', 500);
  }
};

// GET /api/v1/auth/invitation/:token
export const getInvitationByToken = async (req: Request, res: Response): Promise<void> => {
  try {
    const { token } = req.params;
    const invitation = await Invitation.findOne({ 
      where: { token, status: 'pending' },
      attributes: ['email', 'role', 'department_id', 'job_title', 'expires_at'],
      include: [{ model: Organization, as: 'organization', attributes: ['name'] }]
    });

    if (!invitation) {
      sendError(res, 'Invalid or expired invitation', 404);
      return;
    }

    if (invitation.expires_at < new Date()) {
      await invitation.update({ status: 'expired' });
      sendError(res, 'This invitation has expired', 400);
      return;
    }

    sendSuccess(res, invitation);
  } catch (err) {
    console.error(err);
    sendError(res, 'Failed to fetch invitation details', 500);
  }
};

// GET /api/v1/auth/me
export const getMe = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await User.findByPk(req.user!.id, {
      attributes: { exclude: ['password', 'reset_token', 'reset_token_expires', 'verification_token', 'verification_token_expires', 'login_attempts', 'lock_until'] },
      include: [
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'status'] },
      ],
    });

    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    sendSuccess(res, user);
  } catch (err) {
    console.error(err);
    sendError(res, 'Failed to fetch user', 500);
  }
};
