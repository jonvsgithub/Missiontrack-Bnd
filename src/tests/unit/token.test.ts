import { generateToken, verifyToken } from '../../utils/token';

describe('Token Utilities', () => {
  const mockPayload = {
    id: 'user-123',
    email: 'test@example.com',
    role: 'employee' as any,
    organization_id: 'org-123',
    department_id: null,
    status: 'active' as any,
  };

  beforeAll(() => {
    process.env.JWT_SECRET = 'test-secret';
  });

  it('should generate a valid JWT token', () => {
    const token = generateToken(mockPayload);
    expect(token).toBeDefined();
    expect(typeof token).toBe('string');
  });

  it('should verify a valid token and return the payload', () => {
    const token = generateToken(mockPayload);
    const decoded = verifyToken(token);
    
    expect(decoded.id).toBe(mockPayload.id);
    expect(decoded.email).toBe(mockPayload.email);
    expect(decoded.role).toBe(mockPayload.role);
  });

  it('should throw an error for an invalid token', () => {
    expect(() => verifyToken('invalid-token')).toThrow();
  });
});
