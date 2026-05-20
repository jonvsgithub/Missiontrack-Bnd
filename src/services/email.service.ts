import transporter from '../config/email';

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
}

const baseTemplate = (content: string) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MissionTrack</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; background: #F8FAFC; color: #1e293b; }
    .wrapper { max-width: 600px; margin: 40px auto; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 32px rgba(30,58,95,0.10); }
    .header { background: linear-gradient(135deg, #1E3A5F 0%, #2563eb 100%); padding: 32px; text-align: center; }
    .logo { font-size: 24px; font-weight: 800; color: #fff; letter-spacing: -0.5px; }
    .logo span { color: #F97316; }
    .body { padding: 36px 40px; }
    .badge { display: inline-block; padding: 6px 16px; border-radius: 999px; font-size: 13px; font-weight: 600; margin-bottom: 20px; }
    .badge-success { background: #dcfce7; color: #15803d; }
    .badge-warning { background: #fef9c3; color: #854d0e; }
    .badge-danger { background: #fee2e2; color: #b91c1c; }
    .badge-info { background: #dbeafe; color: #1d4ed8; }
    h2 { font-size: 22px; font-weight: 700; color: #1E3A5F; margin-bottom: 12px; }
    p { font-size: 15px; line-height: 1.7; color: #475569; margin-bottom: 16px; }
    .detail-box { background: #F8FAFC; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; margin: 20px 0; }
    .detail-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
    .detail-row:last-child { border-bottom: none; }
    .detail-label { color: #64748b; font-weight: 500; }
    .detail-value { color: #1e293b; font-weight: 600; }
    .btn { display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #F97316, #ea580c); color: #fff; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 15px; margin: 16px 0; }
    .footer { text-align: center; padding: 24px 40px; background: #F8FAFC; border-top: 1px solid #e2e8f0; font-size: 12px; color: #94a3b8; }
    .reason-box { background: #fee2e2; border-left: 4px solid #EF4444; padding: 16px; border-radius: 8px; margin: 16px 0; }
    .reason-box p { color: #7f1d1d; margin: 0; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <div class="logo">Mission<span>Track</span></div>
    </div>
    <div class="body">${content}</div>
    <div class="footer">
      <p>© ${new Date().getFullYear()} MissionTrack · Employee Mission Management Platform</p>
      <p style="margin-top:4px;">This is an automated message, please do not reply.</p>
    </div>
  </div>
</body>
</html>
`;

export const sendEmail = async (options: EmailOptions): Promise<void> => {
  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM || 'MissionTrack <noreply@missiontrack.com>',
      to: options.to,
      subject: options.subject,
      html: options.html,
    });
  } catch (err) {
    console.error('Email send error:', err);
  }
};

// ─── Email Templates ───────────────────────────────────────────────────────

export const sendWelcomeEmail = async (to: string, name: string, orgName: string) => {
  await sendEmail({
    to,
    subject: '🎉 Welcome to MissionTrack! Your account is now active',
    html: baseTemplate(`
      <span class="badge badge-success">Account Approved</span>
      <h2>Welcome to MissionTrack, ${name}!</h2>
      <p>Great news! Your organization <strong>${orgName}</strong> has been approved and your account is now active. You can now log in and start managing your team's missions.</p>
      <a href="${process.env.FRONTEND_URL}/login" class="btn">Log In to MissionTrack</a>
    `),
  });
};

export const sendOrgRejectionEmail = async (to: string, name: string, orgName: string, reason: string) => {
  await sendEmail({
    to,
    subject: 'MissionTrack — Organization Review Update',
    html: baseTemplate(`
      <span class="badge badge-danger">Registration Not Approved</span>
      <h2>Hello ${name},</h2>
      <p>After reviewing your registration for <strong>${orgName}</strong>, we were unable to approve it at this time.</p>
      <div class="reason-box"><p><strong>Reason:</strong> ${reason}</p></div>
      <p>You may register again with updated documents or information.</p>
      <a href="${process.env.FRONTEND_URL}/register" class="btn">Re-Register</a>
    `),
  });
};

export const sendPasswordResetEmail = async (to: string, name: string, resetToken: string) => {
  const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;
  await sendEmail({
    to,
    subject: 'MissionTrack — Password Reset Request',
    html: baseTemplate(`
      <span class="badge badge-info">Password Reset</span>
      <h2>Reset your password, ${name}</h2>
      <p>We received a request to reset your password. Click the button below to set a new password. This link expires in <strong>1 hour</strong>.</p>
      <a href="${resetUrl}" class="btn">Reset Password</a>
      <p style="font-size:13px; color:#94a3b8;">If you didn't request this, please ignore this email.</p>
    `),
  });
};

export const sendEmailVerificationEmail = async (to: string, name: string, token: string) => {
  const verificationUrl = `${process.env.FRONTEND_URL}/verify-email?token=${token}`;
  await sendEmail({
    to,
    subject: 'MissionTrack — Please verify your email address',
    html: baseTemplate(`
      <span class="badge badge-info">Email Verification</span>
      <h2>Almost there, ${name}!</h2>
      <p>Thank you for registering your organization on MissionTrack. Please click the button below to verify your email address and complete your registration.</p>
      <div class="detail-box">
        <p style="margin-bottom:0; font-size:14px; text-align:center;">This link will expire in <strong>24 hours</strong>.</p>
      </div>
      <a href="${verificationUrl}" class="btn">Verify Email Address</a>
      <p style="font-size:13px; color:#94a3b8;">If you didn't create an account, you can safely ignore this email.</p>
    `),
  });
};

export const sendInvitationEmail = async (to: string, orgName: string, role: string, token: string) => {
  const acceptUrl = `${process.env.FRONTEND_URL}/accept-invitation/${token}`;
  await sendEmail({
    to,
    subject: `You're invited to join ${orgName} on MissionTrack`,
    html: baseTemplate(`
      <span class="badge badge-info">Team Invitation</span>
      <h2>You've been invited!</h2>
      <p><strong>${orgName}</strong> has invited you to join MissionTrack as a <strong>${role.replace('_', ' ')}</strong>.</p>
      <p>Click the button below to accept the invitation and set up your account. This invitation expires in <strong>48 hours</strong>.</p>
      <a href="${acceptUrl}" class="btn">Accept Invitation</a>
    `),
  });
};

export const sendMissionStatusEmail = async (
  to: string,
  name: string,
  missionTitle: string,
  status: string,
  comment?: string,
  stage?: string
) => {
  const isApproved = status === 'approved';
  const isRejected = status === 'rejected';
  const badgeClass = isApproved ? 'badge-success' : isRejected ? 'badge-danger' : 'badge-warning';
  const badgeText = isApproved ? 'Mission Approved ✓' : isRejected ? 'Mission Rejected' : 'Mission Update';

  const statusMessages: Record<string, string> = {
    pending_hr: `Your mission request has been approved by your manager and forwarded to HR for review.`,
    pending_finance: `Your mission request has been approved by HR and forwarded to Finance for final approval.`,
    approved: `🎉 Congratulations! Your mission request has been fully approved. You are cleared to proceed with your mission.`,
    rejected: `Your mission request was rejected${stage ? ` at the ${stage} stage` : ''}. ${comment ? `Reason: ${comment}` : ''}`,
  };

  const message = statusMessages[status] || `Your mission request status has been updated to: ${status}`;

  await sendEmail({
    to,
    subject: `MissionTrack — Mission Request Update: ${missionTitle}`,
    html: baseTemplate(`
      <span class="badge ${badgeClass}">${badgeText}</span>
      <h2>Hello ${name},</h2>
      <div class="detail-box">
        <div class="detail-row">
          <span class="detail-label">Mission</span>
          <span class="detail-value">${missionTitle}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Status</span>
          <span class="detail-value">${status.replace('_', ' ').toUpperCase()}</span>
        </div>
      </div>
      <p>${message}</p>
      ${isRejected && comment ? `<div class="reason-box"><p><strong>Comment:</strong> ${comment}</p></div>` : ''}
      <a href="${process.env.FRONTEND_URL}/dashboard" class="btn">View Dashboard</a>
    `),
  });
};

export const sendApprovalPendingEmail = async (
  to: string,
  name: string,
  count: number,
  role: string
) => {
  await sendEmail({
    to,
    subject: `MissionTrack — ${count} Pending Approval(s) Awaiting Your Review`,
    html: baseTemplate(`
      <span class="badge badge-warning">Pending Review</span>
      <h2>Hello ${name},</h2>
      <p>You have <strong>${count} pending mission request(s)</strong> that have been waiting for your review (${role.replace('_', ' ')}) for more than 48 hours.</p>
      <p>Please log in to MissionTrack to take action on these requests.</p>
      <a href="${process.env.FRONTEND_URL}/dashboard" class="btn">Review Now</a>
    `),
  });
};

export const sendNewMissionForApprovalEmail = async (
  to: string,
  name: string,
  employeeName: string,
  missionTitle: string
) => {
  await sendEmail({
    to,
    subject: `MissionTrack — New Mission Request for Approval: ${missionTitle}`,
    html: baseTemplate(`
      <span class="badge badge-info">Action Required</span>
      <h2>Hello ${name},</h2>
      <p><strong>${employeeName}</strong> has submitted a new mission request <strong>"${missionTitle}"</strong> which is now awaiting your review.</p>
      <p>Please log in to the dashboard to review and take action on this request.</p>
      <div class="detail-box">
        <div class="detail-row">
          <span class="detail-label">Employee</span>
          <span class="detail-value">${employeeName}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Mission</span>
          <span class="detail-value">${missionTitle}</span>
        </div>
      </div>
      <a href="${process.env.FRONTEND_URL}/dashboard" class="btn">Review Request</a>
    `),
  });
};

export const sendExpenseStatusEmail = async (
  to: string,
  name: string,
  missionTitle: string,
  status: string,
  reason?: string
) => {
  const isVerified = status === 'verified';
  const badgeClass = isVerified ? 'badge-success' : 'badge-danger';
  const badgeText = isVerified ? 'Expense Verified ✓' : 'Expense Rejected';

  await sendEmail({
    to,
    subject: `MissionTrack — Expense Report ${isVerified ? 'Verified' : 'Rejected'}: ${missionTitle}`,
    html: baseTemplate(`
      <span class="badge ${badgeClass}">${badgeText}</span>
      <h2>Hello ${name},</h2>
      <p>Your expense report for mission <strong>"${missionTitle}"</strong> has been ${status}.</p>
      ${!isVerified && reason ? `<div class="reason-box"><p><strong>Reason:</strong> ${reason}</p></div>` : ''}
      <a href="${process.env.FRONTEND_URL}/dashboard" class="btn">View Details</a>
    `),
  });
};

export const sendNewExpensePendingEmail = async (
  to: string,
  name: string,
  employeeName: string,
  missionTitle: string
) => {
  await sendEmail({
    to,
    subject: `MissionTrack — New Expense Report for Verification: ${missionTitle}`,
    html: baseTemplate(`
      <span class="badge badge-info">Expense Verification</span>
      <h2>Hello ${name},</h2>
      <p><strong>${employeeName}</strong> has submitted an expense report for mission <strong>"${missionTitle}"</strong> which requires your verification.</p>
      <a href="${process.env.FRONTEND_URL}/finance/expenses" class="btn">Verify Expenses</a>
    `),
  });
};

export const sendNewRegistrationEmail = async (to: string, orgName: string) => {
  await sendEmail({
    to,
    subject: `MissionTrack — New Organization Registration: ${orgName}`,
    html: baseTemplate(`
      <span class="badge badge-info">New Registration</span>
      <h2>New Organization Registered</h2>
      <p><strong>${orgName}</strong> has registered on MissionTrack and is awaiting your review and approval.</p>
      <a href="${process.env.FRONTEND_URL}/superadmin/organizations" class="btn">Review Registration</a>
    `),
  });
};
