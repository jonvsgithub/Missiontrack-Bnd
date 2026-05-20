import { Response } from 'express';
import { ApiResponse } from '../types';

export const sendSuccess = <T>(
  res: Response,
  data: T,
  message = 'Success',
  statusCode = 200,
  pagination?: ApiResponse['pagination']
) => {
  const response: ApiResponse<T> = { success: true, message, data };
  if (pagination) response.pagination = pagination;
  return res.status(statusCode).json(response);
};

export const sendError = (
  res: Response,
  message: string,
  statusCode = 400,
  error?: string
) => {
  const response: ApiResponse = { success: false, message, error };
  return res.status(statusCode).json(response);
};

export const getPaginationOptions = (page?: number, limit?: number) => {
  const p = Math.max(1, page || 1);
  const l = Math.min(100, Math.max(1, limit || 20));
  return { limit: l, offset: (p - 1) * l, page: p };
};

export const calcPagination = (total: number, page: number, limit: number) => ({
  total,
  page,
  limit,
  pages: Math.ceil(total / limit),
});

export const sanitizeUser = (user: Record<string, unknown>) => {
  const { password, reset_token, reset_token_expires, ...safe } = user;
  void password; void reset_token; void reset_token_expires;
  return safe;
};
