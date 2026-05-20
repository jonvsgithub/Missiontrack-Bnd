import request from 'supertest';
import app from '../../app';
import { MissionRequest, Expense, Budget } from '../../models';
import { createTestOrg, createTestDept, createTestUser, getAuthToken } from '../testHelpers';

jest.mock('../../services/email.service');

describe('Budget Synchronization Integration Tests', () => {
  let org: any, dept: any, employee: any, finance: any;
  let finToken: string;
  let budget: any;

  beforeAll(async () => {
    org = await createTestOrg('Finance Testing Corp');
    dept = await createTestDept(org.id, 'Finance Department');
    employee = await createTestUser(org.id, dept.id, 'employee');
    finance = await createTestUser(org.id, null, 'finance_officer');
    finToken = getAuthToken(finance);

    // Initial Budget: 5000
    budget = await Budget.create({
      organization_id: org.id,
      department_id: dept.id,
      fiscal_year: new Date().getFullYear(),
      total_amount: 5000,
      remaining_amount: 5000,
      currency: 'USD'
    });
  });

  afterAll(async () => {
    await Expense.destroy({ where: { organization_id: org.id } });
    await MissionRequest.destroy({ where: { organization_id: org.id } });
    await Budget.destroy({ where: { organization_id: org.id } });
  });

  it('should deduct from budget when an expense is verified', async () => {
    // 1. Create an approved mission
    const mission = await MissionRequest.create({
      organization_id: org.id,
      department_id: dept.id,
      employee_id: employee.id,
      title: 'Sales Trip',
      purpose: 'Prospecting',
      destination: 'New York',
      start_date: new Date(),
      end_date: new Date(),
      estimated_budget: 1000,
      transport_mode: 'flight',
      status: 'approved'
    });

    // 2. Submit an expense for 1200
    const expenseData = {
      mission_request_id: mission.id,
      description: 'Hotel and Fligths',
      amount: 1200,
      expense_date: new Date(),
    };

    const expenseRes = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${getAuthToken(employee)}`)
      .send(expenseData);

    expect(expenseRes.status).toBe(201);
    const expenseId = expenseRes.body.data.id;

    // 3. Finance officer verifies the expense
    const verifyRes = await request(app)
      .patch(`/api/v1/expenses/${expenseId}/verify`)
      .set('Authorization', `Bearer ${finToken}`)
      .send({ status: 'verified' });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.status).toBe('verified');

    // 4. Check Budget Balance
    const updatedBudget = await Budget.findByPk(budget.id);
    // remaining_amount should be 5000 - 1200 = 3800
    // allocated_amount should be 1200
    expect(Number(updatedBudget?.remaining_amount)).toBe(3800);
    expect(Number(updatedBudget?.allocated_amount)).toBe(1200);
  });
});
