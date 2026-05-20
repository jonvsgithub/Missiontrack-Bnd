import request from 'supertest';
import app from '../../app';
import { User } from '../../models';
import bcrypt from 'bcryptjs';

jest.mock('../../services/email.service');

describe('Auth Integration Tests', () => {
  let testUser: User;
  const password = 'Password123!';

  beforeAll(async () => {
    // Create a unique test user
    const email = `test-${Date.now()}@example.com`;
    const hashedPassword = await bcrypt.hash(password, 12);
    
    testUser = await User.create({
      first_name: 'Test',
      last_name: 'User',
      email,
      password: hashedPassword,
      role: 'employee',
      status: 'active',
      email_verified: true,
      login_attempts: 0
    });
  });

  afterAll(async () => {
    if (testUser) {
      await testUser.destroy();
    }
  });

  describe('POST /api/v1/auth/login', () => {
    it('should login successfully with correct credentials', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: testUser.email,
          password: password
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.token).toBeDefined();
    });

    it('should fail with incorrect password and increment attempts', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: testUser.email,
          password: 'wrong-password'
        });

      expect(res.status).toBe(401);
      expect(res.body.message).toContain('attempts remaining');
      
      const updatedUser = await User.findByPk(testUser.id);
      expect(updatedUser?.login_attempts).toBe(1);
    });

    it('should lock the account after 5 failed attempts', async () => {
      // We already have 1 attempt from the previous test
      // Do 4 more
      for (let i = 0; i < 4; i++) {
        await request(app)
          .post('/api/v1/auth/login')
          .send({
            email: testUser.email,
            password: 'wrong-password'
          });
      }

      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: testUser.email,
          password: 'wrong-password'
        });

      expect(res.status).toBe(403);
      expect(res.body.message).toContain('Account is temporarily locked');
      
      const updatedUser = await User.findByPk(testUser.id);
      expect(updatedUser?.lock_until).toBeDefined();
    });
  });
});
