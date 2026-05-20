import request from 'supertest';
import app from '../../app';
import { MissionRequest, ApprovalLog, Department } from '../../models';
import { createTestOrg, createTestDept, createTestUser, getAuthToken } from '../testHelpers';

jest.mock('../../services/email.service');

describe('Mission Lifecycle Integration Tests', () => {
  let org: any, dept: any;
  let employee: any, manager: any, hr: any, finance: any;
  let empToken: string, mgrToken: string, hrToken: string, finToken: string;

  beforeAll(async () => {
    org = await createTestOrg();
    dept = await createTestDept(org.id);
    
    employee = await createTestUser(org.id, dept.id, 'employee');
    manager = await createTestUser(org.id, dept.id, 'manager');
    hr = await createTestUser(org.id, null, 'hr_officer');
    finance = await createTestUser(org.id, null, 'finance_officer');

    // Link manager to department!
    await Department.update({ manager_id: manager.id }, { where: { id: dept.id } });

    empToken = getAuthToken(employee);
    mgrToken = getAuthToken(manager);
    hrToken = getAuthToken(hr);
    finToken = getAuthToken(finance);
  });

  afterAll(async () => {
    if (org?.id) {
      await MissionRequest.destroy({ where: { organization_id: org.id } });
    }
    if (employee?.id && manager?.id && hr?.id && finance?.id) {
      await ApprovalLog.destroy({ where: { approver_id: [employee.id, manager.id, hr.id, finance.id] } });
    }
    // Cleanup users, dept, org...
  });

  it('should successfully move a mission through the full approval chain', async () => {
    // 1. Employee submits mission
    const missionData = {
      title: 'Business Trip to London',
      purpose: 'Annual conference',
      destination: 'London',
      start_date: new Date(Date.now() + 86400000).toISOString(),
      end_date: new Date(Date.now() + 86400000 * 3).toISOString(),
      estimated_budget: 1500,
      transport_mode: 'flight'
    };

    const submitRes = await request(app)
      .post('/api/v1/missions')
      .set('Authorization', `Bearer ${empToken}`)
      .send(missionData);

    expect(submitRes.status).toBe(201);
    const missionId = submitRes.body.data.id;
    expect(submitRes.body.data.status).toBe('pending_manager');

    // 2. Manager approves
    const mgrApproveRes = await request(app)
      .post(`/api/v1/approvals/${missionId}/approve`)
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ comment: 'Approved by manager' });

    expect(mgrApproveRes.status).toBe(200);
    expect(mgrApproveRes.body.data.status).toBe('pending_hr');

    // 3. HR approves
    const hrApproveRes = await request(app)
      .post(`/api/v1/approvals/${missionId}/approve`)
      .set('Authorization', `Bearer ${hrToken}`)
      .send({ comment: 'Approved by HR' });

    expect(hrApproveRes.status).toBe(200);
    expect(hrApproveRes.body.data.status).toBe('pending_finance');

    // 4. Finance approves
    const finApproveRes = await request(app)
      .post(`/api/v1/approvals/${missionId}/approve`)
      .set('Authorization', `Bearer ${finToken}`)
      .send({ comment: 'Approved by Finance' });

    expect(finApproveRes.status).toBe(200);
    expect(finApproveRes.body.data.status).toBe('approved');
  });

  it('should stop the lifecycle if a manager rejects', async () => {
     // Submit new mission
     const missionRes = await request(app)
      .post('/api/v1/missions')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: 'Training Session',
        purpose: 'New skills',
        destination: 'Local Office',
        start_date: new Date(Date.now() + 86400000).toISOString(),
        end_date: new Date(Date.now() + 86400000 * 2).toISOString(),
        estimated_budget: 200,
        transport_mode: 'car'
      });

    const missionId = missionRes.body.data.id;

    // Manager rejects
    const rejectRes = await request(app)
      .post(`/api/v1/approvals/${missionId}/reject`)
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ comment: 'Budget too tight this month' });

    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe('rejected');

    // Verify HR can no longer approve it (integration/permission check)
    const hrAttempt = await request(app)
      .post(`/api/v1/approvals/${missionId}/approve`)
      .set('Authorization', `Bearer ${hrToken}`)
      .send({ comment: 'Trying to approve rejected mission' });

    expect(hrAttempt.status).toBe(400); // Or whatever error code is used for invalid state transitions
  });
});
