const pool = require('../db');
const monthlyCloseRoutes = require('../routes/monthlyClose');
const { executeMonthCloseInternal } = monthlyCloseRoutes;

// Deterministic 32-bit PostgreSQL advisory lock IDs per job
const JOB_LOCK_IDS = {
  monthly_close_check: 16001,
  monthly_close_startup_heal: 16002,
  daily_auto_checkout: 16003,
  hourly_auto_checkout: 16004,
  cleanup_old_tasks: 16005,
  cleanup_old_notifications: 16006,
};

const schedulerHandles = [];

/**
 * Executes an async job under a session-scoped PostgreSQL advisory lock.
 * Uses a dedicated client from the pool so lock & unlock share the same session.
 * If another worker or blue/green instance already holds the lock, skips cleanly.
 *
 * @param {string} jobName
 * @param {Function} fn
 * @returns {Promise<{ executed: boolean, skipped?: boolean, result?: any, error?: string }>}
 */
async function runWithAdvisoryLock(jobName, fn) {
  const lockId = JOB_LOCK_IDS[jobName] || 16099;
  let client;
  let acquired = false;

  try {
    client = await pool.connect();
    const { rows } = await client.query('SELECT pg_try_advisory_lock($1) AS acquired', [lockId]);
    acquired = Boolean(rows[0]?.acquired);

    if (!acquired) {
      return { executed: false, skipped: true };
    }

    const result = await fn(client);
    return { executed: true, result };
  } catch (err) {
    console.error(`[Scheduler] Job '${jobName}' (lock ${lockId}) failed:`, err.message);
    return { executed: false, error: err.message };
  } finally {
    if (client) {
      if (acquired) {
        try {
          await client.query('SELECT pg_advisory_unlock($1)', [lockId]);
        } catch (unlockErr) {
          console.error(`[Scheduler] Failed to unlock '${jobName}' (${lockId}):`, unlockErr.message);
        }
      }
      client.release();
    }
  }
}

/**
 * Calculates the previous month and year relative to a given date.
 */
function getPreviousMonthAndYear(date) {
  let prevMonth = date.getMonth(); // 0-indexed month of the date (0 = Jan, 1 = Feb, ..., 11 = Dec)
  let prevYear = date.getFullYear();
  if (prevMonth === 0) { // If current month is January (0), previous month is December (12) of the previous year
    prevMonth = 12;
    prevYear -= 1;
  }
  return { month: prevMonth, year: prevYear };
}

/**
 * Checks if a given month/year is already closed.
 */
async function isMonthClosed(month, year) {
  try {
    const { rows } = await pool.query(
      'SELECT id FROM monthly_closing_log WHERE month = $1 AND year = $2',
      [month, year]
    );
    return rows.length > 0;
  } catch (err) {
    console.error(`[Scheduler] Error checking closed status for ${month}/${year}:`, err.message);
    return false;
  }
}

/**
 * Core function to run the monthly close check and execution.
 * Triggered by the interval every minute.
 * Only fires the close at EXACTLY midnight (00:00) on the 1st of the month (IST).
 */
async function checkAndAutoCloseMonth() {
  const now = new Date();

  // Get timezone offset from env, default to 5.5 (Indian Standard Time, UTC+05:30)
  const tzOffsetHours = parseFloat(process.env.TIMEZONE_OFFSET_HOURS || '5.5');
  const localTime = new Date(now.getTime() + (tzOffsetHours * 60 * 60 * 1000));
  
  const localDay    = localTime.getUTCDate();
  const localHour   = localTime.getUTCHours();
  const localMinute = localTime.getUTCMinutes();
  const localMonth  = localTime.getUTCMonth(); // 0-indexed (0 = Jan, 1 = Feb, ..., 5 = June)
  const localYear   = localTime.getUTCFullYear();

  // We determine the target month to close (the previous month relative to local date)
  let prevMonth = localMonth; // If localMonth is 5 (June), prevMonth is 5 (May, 1-indexed)
  let prevYear = localYear;
  if (prevMonth === 0) { // If current local month is January (0), previous month is December (12) of previous year
    prevMonth = 12;
    prevYear -= 1;
  }

  // Fetch grace period settings (default: 3 days, closing on 4th of month at 00:00 IST)
  let graceDays = 3;
  try {
    const { rows: graceRows } = await pool.query("SELECT value FROM app_settings WHERE key = 'monthly_close_grace_days'");
    if (graceRows.length > 0) {
      graceDays = parseInt(graceRows[0].value) || 3;
    }
  } catch (err) {
    // fallback to 3
  }

  const targetCloseDay = graceDays + 1;

  // Trigger auto-close at midnight on the target close day (e.g. 4th of month at 00:00 IST)
  const isExactMidnightTarget = localDay === targetCloseDay && localHour === 0 && localMinute === 0;
  if (!isExactMidnightTarget) {
    return; // Silent — runs every minute
  }

  console.log(`[Scheduler] GRACE PERIOD TRIGGER: Target close day reached (${localDay}th). Attempting auto-close for ${prevMonth}/${prevYear}. Local time (UTC+${tzOffsetHours}): Day=${localDay}, Hour=${localHour}, Min=${localMinute}`);

  try {
    const closed = await isMonthClosed(prevMonth, prevYear);
    if (closed) {
      console.log(`[Scheduler] Month ${prevMonth}/${prevYear} is already closed. No action needed.`);
      return;
    }

    // Check if the period was explicitly unlocked or reversed by an admin in the past
    const { rows: unlockLogs } = await pool.query(
      'SELECT id FROM period_unlock_log WHERE month = $1 AND year = $2 LIMIT 1',
      [prevMonth, prevYear]
    );
    if (unlockLogs.length > 0) {
      console.log(`[Scheduler] Month ${prevMonth}/${prevYear} has admin unlock/reversal history. Skipping auto-close.`);
      return;
    }

    console.log(`[Scheduler] Month ${prevMonth}/${prevYear} is NOT closed. Starting automated close...`);
    const result = await executeMonthCloseInternal(prevMonth, prevYear, null, `Automated monthly close after ${graceDays}-day grace review period`);
    console.log(`[Scheduler] Automated close executed successfully for ${prevMonth}/${prevYear}!`, result);
  } catch (err) {
    console.error(`[Scheduler] Automated month close for ${prevMonth}/${prevYear} failed:`, err.message);
  }
}

/**
 * Self-healing startup check: runs once after server boot.
 * Only triggers auto-close if the server restarted within the first 7 days
 * of a new month and the previous month is still not closed.
 * This recovers from overnight downtime WITHOUT closing on every restart.
 */
async function startupSelfHealingCheck() {
  const now = new Date();
  const tzOffsetHours = parseFloat(process.env.TIMEZONE_OFFSET_HOURS || '5.5');
  const localTime = new Date(now.getTime() + (tzOffsetHours * 60 * 60 * 1000));

  const localDay   = localTime.getUTCDate();
  const localMonth = localTime.getUTCMonth(); // 0-indexed
  const localYear  = localTime.getUTCFullYear();

  // Only self-heal within the first 7 days of the month (grace window for missed midnight close)
  if (localDay > 7) {
    console.log(`[Scheduler] Startup self-heal: Day ${localDay} is outside grace window (1-7). Skipping.`);
    return;
  }

  // Determine previous month to close (1-indexed)
  let prevMonth = localMonth; // localMonth is 0-indexed, so this is the correct 1-indexed previous month
  let prevYear  = localYear;
  if (prevMonth === 0) {
    prevMonth = 12;
    prevYear -= 1;
  }

  console.log(`[Scheduler] Startup self-heal: Checking if ${prevMonth}/${prevYear} needs closing (day ${localDay} of new month)...`);
  try {
    const closed = await isMonthClosed(prevMonth, prevYear);
    if (closed) {
      console.log(`[Scheduler] Startup self-heal: ${prevMonth}/${prevYear} already closed. OK.`);
      return;
    }

    // Check if the period was explicitly unlocked or reversed by an admin in the past
    const { rows: unlockLogs } = await pool.query(
      'SELECT id FROM period_unlock_log WHERE month = $1 AND year = $2 LIMIT 1',
      [prevMonth, prevYear]
    );
    if (unlockLogs.length > 0) {
      console.log(`[Scheduler] Startup self-heal: Month ${prevMonth}/${prevYear} has admin unlock/reversal history. Skipping recovery close.`);
      return;
    }
    console.log(`[Scheduler] Startup self-heal: ${prevMonth}/${prevYear} NOT closed! Running recovery close...`);
    const result = await executeMonthCloseInternal(prevMonth, prevYear, null, 'Automated monthly close (startup recovery)');
    console.log(`[Scheduler] Startup self-heal: Recovery close completed for ${prevMonth}/${prevYear}!`, result);
  } catch (err) {
    console.error(`[Scheduler] Startup self-heal: Recovery close for ${prevMonth}/${prevYear} failed:`, err.message);
  }
}

async function checkAndAutoCheckoutDaily() {
  const now = new Date();
  const tzOffsetHours = parseFloat(process.env.TIMEZONE_OFFSET_HOURS || '5.5');
  const localTime = new Date(now.getTime() + (tzOffsetHours * 60 * 60 * 1000));
  const localHour   = localTime.getUTCHours();
  const localMinute = localTime.getUTCMinutes();

  if (localHour === 0 && localMinute === 0) {
    console.log('[Scheduler] Daily midnight trigger: Checking pending attendance records for auto-checkout...');
    try {
      const { autoCheckoutPendingRecords } = require('../routes/attendance');
      if (typeof autoCheckoutPendingRecords === 'function') {
        await autoCheckoutPendingRecords();
      }
    } catch (err) {
      console.error('[Scheduler] Error running daily auto-checkout:', err.message);
    }
  }
}

/**
 * Starts the centralized background scheduler with PostgreSQL advisory locks.
 * Safe to run across multiple workers and simultaneous blue-green instances.
 */
function startMonthlyCloseScheduler() {
  console.log('[Scheduler] Initializing centralized DS16 Scheduler (PostgreSQL advisory-lock protected)...');

  // 1. Run attendance auto-checkout recovery once after 5s
  schedulerHandles.push(
    setTimeout(() => {
      runWithAdvisoryLock('hourly_auto_checkout', async () => {
        const { autoCheckoutPendingRecords } = require('../routes/attendance');
        if (typeof autoCheckoutPendingRecords === 'function') {
          await autoCheckoutPendingRecords();
        }
      });
    }, 5000)
  );

  // 2. Run hourly attendance auto-checkout safety sweep
  schedulerHandles.push(
    setInterval(() => {
      runWithAdvisoryLock('hourly_auto_checkout', async () => {
        const { autoCheckoutPendingRecords } = require('../routes/attendance');
        if (typeof autoCheckoutPendingRecords === 'function') {
          await autoCheckoutPendingRecords();
        }
      });
    }, 60 * 60 * 1000)
  );

  // 3. Run self-healing startup check after 10s (only fires if within grace window on 1st-7th)
  schedulerHandles.push(
    setTimeout(() => {
      runWithAdvisoryLock('monthly_close_startup_heal', startupSelfHealingCheck);
    }, 10000)
  );

  // 4. Check every minute for exact midnight IST monthly close & daily auto-checkout
  schedulerHandles.push(
    setInterval(() => {
      runWithAdvisoryLock('monthly_close_check', checkAndAutoCloseMonth);
      runWithAdvisoryLock('daily_auto_checkout', checkAndAutoCheckoutDaily);
    }, 60 * 1000)
  );
}

/**
 * Clears all scheduler timers during graceful shutdown.
 */
function stopScheduler() {
  while (schedulerHandles.length > 0) {
    const handle = schedulerHandles.pop();
    clearTimeout(handle);
    clearInterval(handle);
  }
}

module.exports = {
  JOB_LOCK_IDS,
  runWithAdvisoryLock,
  startMonthlyCloseScheduler,
  stopScheduler,
  checkAndAutoCloseMonth,
  startupSelfHealingCheck,
  checkAndAutoCheckoutDaily
};
