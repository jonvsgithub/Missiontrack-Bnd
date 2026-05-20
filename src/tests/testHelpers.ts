import { Organization, Department, User } from '../models';
import bcrypt from 'bcryptjs';
import { generateToken } from '../utils/token';

export const createTestOrg = async (name = 'Test Organization') => {
  return await Organization.create({
    name,
    industry: 'Technology',
    country: 'Testland',
    address: '123 Test St',
    company_size: '11-50',
    status: 'approved',
  });
};

export const createTestDept = async (organization_id: string, name = 'Test Department') => {
  return await Department.create({
    organization_id,
    name,
    description: 'A department for testing',
  });
};

export const createTestUser = async (
  organization_id: string,
  department_id: string | null,
  role: any,
  email?: string
) => {
  const password = await bcrypt.hash('Password123!', 12);
  return await User.create({
    organization_id,
    department_id,
    first_name: 'Test',
    last_name: role,
    email: email || `test-${role}-${Date.now()}@example.com`,
    password,
    role,
    status: 'active',
    email_verified: true,
  });
};

export const getAuthToken = (user: User) => {
  return generateToken({
    id: user.id,
    email: user.email,
    role: user.role,
    organization_id: user.organization_id || null,
    department_id: user.department_id || null,
    status: user.status,
  });
};
