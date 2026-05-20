import { UserRole, UserStatus } from '../models/User';
import { MissionStatus, TransportMode, ApproverRole } from '../models/MissionRequest';

export interface JwtPayload {
  id: string;
  email: string;
  role: UserRole;
  organization_id: string | null;
  department_id: string | null;
  status: UserStatus;
}

export interface AuthRequest extends Express.Request {
  user?: JwtPayload;
}

export interface PaginationQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  sort?: string;
  order?: 'ASC' | 'DESC';
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
  pagination?: {
    total: number;
    page: number;
    limit: number;
    pages: number;
  };
}

export {
  UserRole,
  UserStatus,
  MissionStatus,
  TransportMode,
  ApproverRole,
};
