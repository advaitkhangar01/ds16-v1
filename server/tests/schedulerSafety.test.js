// server/tests/schedulerSafety.test.js
// Verifies PostgreSQL advisory locks prevent duplicate job execution across concurrent workers.

const { runWithAdvisoryLock, JOB_LOCK_IDS } = require('../utils/scheduler');
const pool = require('../db');

describe('Scheduler Distributed Safety (PostgreSQL Advisory Locks)', () => {
  afterAll(async () => {
    await pool.end();
  });

  it('should have unique lock IDs for all scheduled jobs', () => {
    const ids = Object.values(JOB_LOCK_IDS);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });

  it('should allow only one concurrent worker to execute a locked job', async () => {
    let executions = 0;

    const slowJob = async () => {
      executions += 1;
      await new Promise((resolve) => setTimeout(resolve, 150));
      return 'done';
    };

    // Simulate two workers (or blue + green) triggering the same job simultaneously
    const [r1, r2] = await Promise.all([
      runWithAdvisoryLock('daily_auto_checkout', slowJob),
      runWithAdvisoryLock('daily_auto_checkout', slowJob),
    ]);

    expect(executions).toBe(1);
    const executedCount = [r1, r2].filter((r) => r.executed).length;
    const skippedCount = [r1, r2].filter((r) => r.skipped).length;
    expect(executedCount).toBe(1);
    expect(skippedCount).toBe(1);
  });

  it('should release the advisory lock after completion so the next run succeeds', async () => {
    const first = await runWithAdvisoryLock('cleanup_old_tasks', async () => 'first');
    const second = await runWithAdvisoryLock('cleanup_old_tasks', async () => 'second');

    expect(first).toEqual({ executed: true, result: 'first' });
    expect(second).toEqual({ executed: true, result: 'second' });
  });
});
