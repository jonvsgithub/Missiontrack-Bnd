import request from 'supertest';
import app from '../../app';
import { MissionRequest, Expense, Budget } from '../../models';
import { createTestOrg, createTestDept, createTestUser, getAuthToken } from '../testHelpers';

jest.mock('../../services/email.service');

describe('Reporting Accuracy Integration Tests', () => {
  let org: any, dept: any, employee: any, finance: any;
  let finToken: string;

  beforeAll(async () => {
    org = await createTestOrg('Reporting Corp');
    dept = await createTestDept(org.id, 'IT Dept');
    employee = await createTestUser(org.id, dept.id, 'employee');
    finance = await createTestUser(org.id, null, 'finance_officer');
    finToken = getAuthToken(finance);

    // Initial Budget
    await Budget.create({
      organization_id: org.id,
      department_id: dept.id,
      fiscal_year: new Date().getFullYear(),
      total_amount: 10000,
      remaining_amount: 10000,
      currency: 'USD'
    });

    // Create 2 verified expenses
    const mission = await MissionRequest.create({
      organization_id: org.id,
      department_id: dept.id,
      employee_id: employee.id,
      title: 'Mission 1',
      purpose: 'Desc',
      destination: 'City',
      start_date: new Date(),
      end_date: new Date(),
      estimated_budget: 1000,
      transport_mode: 'car',
      status: 'approved'
    });

    await Expense.create({
      mission_request_id: mission.id,
      employee_id: employee.id,
      organization_id: org.id,
      description: 'Exp 1',
      amount: 500,
      expense_date: new Date(),
      status: 'verified'
    });

    await Expense.create({
      mission_request_id: mission.id,
      employee_id: employee.id,
      organization_id: org.id,
      description: 'Exp 2',
      amount: 300,
      expense_date: new Date(),
      status: 'verified'
    });
  });

  afterAll(async () => {
    await Expense.destroy({ where: { organization_id: org.id } });
    await MissionRequest.destroy({ where: { organization_id: org.id } });
    await Budget.destroy({ where: { organization_id: org.id } });
  });

  it('should return accurate financial report data', async () => {
    const res = await request(app)
      .get('/api/v1/reports/finance')
      .set('Authorization', `Bearer ${finToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    
    // The report should show total verified expenses as 800
    // (500 + 300)
    expect(Number(res.body.data.stats.totalExpenses)).toBe(800);
    
    // Check department breakdown
    const deptBudget = res.body.data.budgets.find((b: any) => b.department_id === dept.id);
    expect(deptBudget).toBeDefined();
    expect(Number(deptBudget.spent_amount)).toBe(800);
  });
});
