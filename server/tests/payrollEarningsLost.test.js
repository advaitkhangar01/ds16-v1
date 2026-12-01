// server/tests/payrollEarningsLost.test.js
const pool = require('../db');
const { calculatePayrollForEmployee } = require('../utils/payroll');

describe('Payroll Earnings Lost Authoritative Calculation Tests', () => {
  let testUserId;

  beforeAll(async () => {
    const { rows } = await pool.query(
      `INSERT INTO users (name, username, password_hash, role, base_salary, hourly_rate)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [`Earnings Lost Test ${Date.now()}`, `loss_test_${Date.now()}`, 'hash123', 'employee', 30000.00, 0.00]
    );
    testUserId = rows[0].id;
  });

  afterAll(async () => {
    if (testUserId) {
      await pool.query('DELETE FROM attendance WHERE user_id = $1', [testUserId]);
      await pool.query('DELETE FROM users WHERE id = $1', [testUserId]);
    }
  });

  afterEach(async () => {
    if (testUserId) {
      await pool.query('DELETE FROM attendance WHERE user_id = $1', [testUserId]);
      await pool.query('DELETE FROM employee_leave_balance WHERE user_id = $1', [testUserId]);
      await pool.query('DELETE FROM leave_requests WHERE user_id = $1', [testUserId]);
    }
  });

  const defaultSettings = {
    office_start_time: '10:00',
    late_threshold_time: '10:15',
    half_day_cutoff_time: '13:00',
    late_penalty_rule_count: '3',
    late_penalty_rule_days: '0.15',
    min_working_hours: '9.0'
  };

  test('verifies earnings_lost matches attendance_shortfall + late_deduction_amount exactly once', async () => {
    // 30,000 base salary -> perDay = 1,000, hourly = 1000 / 9 = 111.11
    // Insert:
    // 3 late days (1, 2, 3 June 2026) -> 0.15 day penalty = ₹150
    const lateDates = ['2026-06-01', '2026-06-02', '2026-06-03'];
    for (const d of lateDates) {
      await pool.query(
        `INSERT INTO attendance (user_id, date, check_in, check_out, status, is_late, late_minutes, hours_worked)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [testUserId, d, `${d}T10:25:00+05:30`, `${d}T19:30:00+05:30`, 'working', true, 25, 9.08]
      );
    }

    // 1 half day (4 June 2026) with 5.0 hours worked -> normal_earnings = 5.0 * 111.11 = 555.55
    // Shortfall = 1000 - 555.55 = 444.45
    await pool.query(
      `INSERT INTO attendance (user_id, date, check_in, check_out, status, is_late, late_minutes, hours_worked)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [testUserId, '2026-06-04', '2026-06-04T13:00:00+05:30', '2026-06-04T18:00:00+05:30', 'half_day', false, 0, 5.00]
    );

    // 1 approved unpaid leave (5 June 2026) -> deduction = 1,000
    // Record in employee_leave_balance unpaid_leaves = 1
    await pool.query(
      `INSERT INTO employee_leave_balance (user_id, month, year, opening_balance, earned, leaves_taken, closing_balance, unpaid_leaves)
       VALUES ($1, 6, 2026, 0.00, 0.00, 1.00, 0.00, 1.00)`,
      [testUserId]
    );
    await pool.query(
      `INSERT INTO leave_requests (user_id, start_date, end_date, type, status, reason)
       VALUES ($1, '2026-06-05', '2026-06-05', 'full_day', 'approved', 'Unpaid personal work')`,
      [testUserId]
    );

    // 1 unapproved absence on 2026-06-08 (Monday) -> no attendance, no leave -> 1,000 shortfall
    // Evaluate as of 2026-06-08
    const res = await calculatePayrollForEmployee(testUserId, 6, 2026, defaultSettings, pool, '2026-06-08');

    // Expected components:
    // late penalty: 3 lates = 0.15 day * 1000 = 150
    expect(res.late_count).toBe(3);
    expect(res.late_deduction_amount).toBe(150.00);

    // unpaid leave: 1 day * 1000 = 1000
    expect(res.unpaid_leaves).toBe(1);

    // unapproved absence: 1 day (June 8) * 1000 = 1000
    // (June 6 Saturday had no attendance -> counted as absence 1000, June 7 Sunday -> paid 0 deduction)
    // shortfall must equal absenceDeduction + halfDayShortfall
    expect(res.attendance_shortfall).toBeGreaterThan(0);
    expect(res.earnings_lost).toBe(Math.round((res.attendance_shortfall + res.late_deduction_amount) * 100) / 100);

    // Verify present days count = regular (full days) + irregular (half days)
    expect(res.full_days_worked).toBe(3); // 1, 2, 3 June
    expect(res.half_days_worked).toBe(1); // 4 June
    expect(res.total_present).toBe(4); // 3 regular + 1 irregular = 4 present days
    expect(res.present_days).toBe(4);

    // Ensure overtime is not treated as a loss
    expect(res.earnings_lost).toBe(res.attendance_shortfall + res.late_deduction_amount);
  });

  test('verifies Present Days = Regular Days + Irregular Days and excludes absent, leave, sunday, holiday', async () => {
    // 2 regular days (June 1, 2)
    for (const d of ['2026-06-01', '2026-06-02']) {
      await pool.query(
        `INSERT INTO attendance (user_id, date, check_in, check_out, status, is_late, late_minutes, hours_worked)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [testUserId, d, `${d}T10:00:00+05:30`, `${d}T19:00:00+05:30`, 'completed', false, 0, 9.00]
      );
    }
    // 2 irregular days (June 3 check-in after cutoff, June 4 hours < 9)
    await pool.query(
      `INSERT INTO attendance (user_id, date, check_in, check_out, status, is_late, late_minutes, hours_worked)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [testUserId, '2026-06-03', '2026-06-03T13:30:00+05:30', '2026-06-03T19:00:00+05:30', 'half_day', false, 0, 5.50]
    );
    await pool.query(
      `INSERT INTO attendance (user_id, date, check_in, check_out, status, is_late, late_minutes, hours_worked)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [testUserId, '2026-06-04', '2026-06-04T10:00:00+05:30', '2026-06-04T14:00:00+05:30', 'half_day', false, 0, 4.00]
    );
    // 1 approved leave (June 5)
    await pool.query(
      `INSERT INTO leave_requests (user_id, start_date, end_date, type, status, reason)
       VALUES ($1, '2026-06-05', '2026-06-05', 'full_day', 'approved', 'Sick leave')`,
      [testUserId]
    );
    // Evaluate as of June 8 (June 7 Sunday, June 6 Saturday absent)
    const res = await calculatePayrollForEmployee(testUserId, 6, 2026, defaultSettings, pool, '2026-06-08');

    expect(res.full_days_worked).toBe(2);
    expect(res.half_days_worked).toBe(2);
    // Present Days MUST be 2 regular + 2 irregular = 4
    expect(res.total_present).toBe(4);
    expect(res.present_days).toBe(4);
    // Unmarked absent (June 6 Saturday) = 1, Leaves count (June 5) = 1, Sundays count (June 7) = 1
    expect(res.unmarked_absent_count).toBe(1);
    expect(res.leaves_count).toBe(1);
    expect(res.sundays_count).toBe(1);
  });

  test('hourly employee has 0 earnings_lost', async () => {
    const { rows: hRows } = await pool.query(
      `INSERT INTO users (name, username, password_hash, role, base_salary, hourly_rate)
       VALUES ('Hourly User', 'hourly_${Date.now()}', 'hash', 'employee', 0.00, 250.00)
       RETURNING id`
    );
    const hourlyId = hRows[0].id;
    try {
      const res = await calculatePayrollForEmployee(hourlyId, 6, 2026, defaultSettings, pool);
      expect(res.earnings_lost).toBe(0);
      expect(res.calculation_method).toBe('hourly');
    } finally {
      await pool.query('DELETE FROM users WHERE id = $1', [hourlyId]);
    }
  });
});
