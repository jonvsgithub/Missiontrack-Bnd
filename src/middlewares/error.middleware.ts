import { Request, Response, NextFunction } from 'express';
import { sendError } from '../utils/helpers';

export const errorHandler = (
  err: Error & { statusCode?: number },
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal server error';
  console.error(`[ERROR] ${statusCode}: ${message}`);
  sendError(res, message, statusCode);
};

export const notFound = (_req: Request, res: Response): void => {
  sendError(res, 'Route not found', 404);
};
