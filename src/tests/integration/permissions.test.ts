import request from 'supertest';
import app from '../../app';
import { MissionRequest, Department } from '../../models';
import { createTestOrg, createTestDept, createTestUser, getAuthToken } from '../testHelpers';

jest.mock('../../services/email.service');

describe('RBAC & Permission Enforcement Integration Tests', () => {
  let org1: any, org2: any, dept1: any, dept2: any;
  let manager1: any, employee2: any;
  let mgr1Token: string, emp2Token: string;

  beforeAll(async () => {
    org1 = await createTestOrg('Org 1');
    org2 = await createTestOrg('Org 2');
    dept1 = await createTestDept(org1.id, 'Dept 1');
    dept2 = await createTestDept(org2.id, 'Dept 2');
    
    manager1 = await createTestUser(org1.id, dept1.id, 'manager');
    employee2 = await createTestUser(org2.id, dept2.id, 'employee');

    await Department.update({ manager_id: manager1.id }, { where: { id: dept1.id } });

    mgr1Token = getAuthToken(manager1);
    emp2Token = getAuthToken(employee2);
  });

  afterAll(async () => {
    await MissionRequest.destroy({ where: { organization_id: [org1.id, org2.id] } });
  });

  it('should prevent a manager from approving a mission from a different organization', async () => {
    // 1. Employee 2 from Org 2 submits a mission
    const mission = await MissionRequest.create({
      organization_id: org2.id,
      department_id: dept2.id,
      employee_id: employee2.id,
      title: 'Org 2 Mission',
      purpose: 'Secret mission',
      destination: 'Unknown',
      start_date: new Date(),
      end_date: new Date(),
      estimated_budget: 1000,
      transport_mode: 'car',
      status: 'pending_manager'
    });

    // 2. Manager 1 from Org 1 tries to approve it
    const approveRes = await request(app)
      .post(`/api/v1/approvals/${mission.id}/approve`)
      .set('Authorization', `Bearer ${mgr1Token}`)
      .send({ comment: 'Illegal approval' });

    // Expecting 403 Forbidden or 404 Not Found (since it's not in their scope)
    expect(approveRes.status).toBeGreaterThanOrEqual(400); 
  });

  it('should prevent an employee from accessing professional reports', async () => {
    const reportRes = await request(app)
      .get('/api/v1/reports/finance')
      .set('Authorization', `Bearer ${emp2Token}`);

    expect(reportRes.status).toBe(403);
  });
});
