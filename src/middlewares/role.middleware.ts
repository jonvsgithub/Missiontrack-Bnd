import { Request, Response, NextFunction } from 'express';
import { sendError } from '../utils/helpers';
import { UserRole } from '../types';

export const requireRoles = (...roles: UserRole[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, 'Not authenticated', 401);
      return;
    }
    if (!roles.includes(req.user.role)) {
      sendError(res, 'Insufficient permissions', 403);
      return;
    }
    next();
  };
};

export const requireActiveStatus = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.user) {
    sendError(res, 'Not authenticated', 401);
    return;
  }
  if (req.user.status !== 'active') {
    sendError(res, 'Account is not active. Please contact your administrator.', 403);
    return;
  }
  next();
};
