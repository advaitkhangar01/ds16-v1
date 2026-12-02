# Scheduler Safety Audit — DS16

## 1. Pre-Remediation Findings

An audit of `server/index.js` and `server/utils/scheduler.js` identified the following concurrency and duplication risks:

1. **Duplicate `autoCheckoutPendingRecords` Execution:**
   - `server/index.js` registered `setInterval(autoCheckout, 1h)` and `setTimeout(autoCheckout, 5000)`.
   - `server/utils/scheduler.js` (`startMonthlyCloseScheduler`) also registered `setTimeout(autoCheckoutPendingRecords, 5000)` and `checkAndAutoCheckoutDaily()` at `00:00` IST.
2. **Insufficient Multi-Process Guard:**
   - `NODE_APP_INSTANCE === '0'` only distinguishes workers within a single PM2 app. During blue-green deployment, both `ds16-blue` and `ds16-green` have `NODE_APP_INSTANCE === '0'`, causing both instances to run monthly close, auto-checkout, and cleanup jobs simultaneously.

## 2. Implemented Safeguards (`server/utils/scheduler.js` & `server/index.js`)

1. **Single Centralized Scheduler:**
   - Removed the duplicate `autoCheckout` `setInterval`/`setTimeout` from `server/index.js`.
   - All scheduled jobs are controlled by `DS16_SCHEDULER_ENABLED !== 'false'` and cleanly cleared on `SIGTERM`/`SIGINT` via `stopScheduler()`.
2. **PostgreSQL Session-Scoped Advisory Locks (`runWithAdvisoryLock`):**
   - Uses a dedicated checked-out client (`pool.connect()`) so `pg_try_advisory_lock($1)` and `pg_advisory_unlock($1)` always execute on the exact same PostgreSQL session.
   - If a worker crashes, PostgreSQL automatically releases the session lock when the connection closes.
   - Deterministic 32-bit lock IDs:
     - `monthly_close_check`: `16001`
     - `monthly_close_startup_heal`: `16002`
     - `daily_auto_checkout`: `16003`
     - `hourly_auto_checkout`: `16004`
     - `cleanup_old_tasks`: `16005`
     - `cleanup_old_notifications`: `16006`

## 3. Verification (`server/tests/schedulerSafety.test.js`)

- Verified all job lock IDs are unique.
- Verified two concurrent invocations of `runWithAdvisoryLock('daily_auto_checkout', ...)` result in **1 execution** and **1 clean skip**.
- Verified the lock is released on completion so subsequent runs succeed.
