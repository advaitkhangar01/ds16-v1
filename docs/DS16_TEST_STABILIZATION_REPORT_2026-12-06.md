# DS16 Test Stabilization Report — 2026-12-06

## 1. Executive summary

**PASS.** The four targeted backend suites now pass, the full backend suite passes, Gunthewari persistence/calculation/export regressions pass, client lint exits successfully, and the client production build passes. Three additive migrations were applied only to the isolated local `ds16_test` database. Verified Gunthewari formulas and authorization rules were preserved.

## 2. Initial test baseline

The supplied 2026-12-05 audit recorded 45 suites, with 41 passing and 4 failing; 441 tests passed and 17 failed. Independent reproductions against the verified `ds16_test` database confirmed the same four failing areas. The current checkout includes the additional Gunthewari persistence integration suite, so the final full run contains 46 suites and 459 tests.

## 3. Root cause of each reported failure

### `tasks.test.js`

The route and its metadata guard were correct. `otherEmployee` was not assigned to the project or included in `task_participants`, so `checkProjectAccess` returned its access-denied response before the request reached the more specific creator/admin metadata guard. The test expected the latter message. The fixture now includes that user as a task participant, preserving the access check while exercising the intended metadata restriction.

### `visibility.test.js`

`projects.js` queries `project_vendors`, but neither the base schema nor any existing migration created that relation. `ds16_test` had the `vendors` table but no equivalent assignment relation. Added the expected project/vendor join table, cascading foreign keys, composite primary key, and vendor lookup index to the base schema and an additive migration. Existing route authorization was unchanged.

### `monthlyClose.test.js`

The active database had the legacy `monthly_closing_log` shape (`financial_snapshot`, verification fields), while the live close workflow uses `had_pending_payroll`, pending-payroll counts/amounts, `close_reason`, and `snapshot`. Earlier migrations used `CREATE TABLE IF NOT EXISTS`, which did not add those fields when the legacy table already existed. Added an additive alignment migration and updated the base schema. Existing `financial_snapshot` values are copied into the new `snapshot` column only when the latter is still its empty default; all legacy columns remain intact. The close, unlock, relock, and period-lock safeguards were not changed.

### `phase5ValidationAndAggregates.test.js`

The test signed a JWT for hard-coded user ID 1, which did not exist in `ds16_test`. Authentication correctly loads the user record from the database and does not trust the role claim in the token. The test now creates and removes a synthetic admin fixture and uses the existing `signToken` helper. That exposed a second schema defect: the finance transactions aggregate selects `payroll.created_at`, absent from both the test database and base payroll schema. Added that column with a default through an additive migration. The test's log-only case also now explicitly sets `ENFORCE_REQUEST_VALIDATION=false`, matching the documented mode; enforced validation remains covered separately.

## 4. Exact corrections made

- Corrected the task authorization fixture so its request reaches the creator/admin metadata check.
- Added `project_vendors` to the base schema and created migration `050_project_vendors.sql`.
- Added the active monthly-close columns to the base schema and created migration `051_monthly_close_workflow_columns.sql`, preserving legacy fields and existing snapshot payloads.
- Added `payroll.created_at` to the base schema and created migration `052_payroll_created_at.sql`.
- Replaced stale Gunthewari Excel assertions expecting two 25% allocations with checks for prohibited Regular TDR and the Slum-only allocation.
- Changed the phase 5 test to use a real temporary admin row and explicit log-only validation mode.
- Added lint clarifications only; these do not change client runtime behavior.

## 5. Files modified for this stabilization

- `server/tests/tasks.test.js`
- `server/tests/phase5ValidationAndAggregates.test.js`
- `server/tests/businessRuleCorrectionsPhase2.test.js`
- `server/db/schema.sql`
- `server/db/migrations/050_project_vendors.sql`
- `server/db/migrations/051_monthly_close_workflow_columns.sql`
- `server/db/migrations/052_payroll_created_at.sql`
- `client/src/components/projects/feasibility/AreaFeasibilityTab.jsx` (lint-only comment)
- `client/src/context/NotificationContext.jsx` (lint-only comments/directive)
- `docs/DS16_TEST_STABILIZATION_REPORT_2026-12-06.md`

Pre-existing uncommitted feasibility/Gunthewari implementation and other user changes were retained. Only the stale assertions in the existing business-rule test were changed.

## 6. Database changes

Applied migrations `050_project_vendors.sql`, `051_monthly_close_workflow_columns.sql`, and `052_payroll_created_at.sql` only to `ds16_test`. Before migration, the active URL was verified to use local `localhost:5432`, the connection reported `current_database() = ds16_test`, and the migration table showed only these three migrations pending. No migration or data operation targeted `ds16` or production.

## 7. Focused test results

| Suite | Result |
| --- | ---: |
| `tasks.test.js` | 10/10 passed |
| `visibility.test.js` | 32/32 passed |
| `monthlyClose.test.js` | 18/18 passed |
| `phase5ValidationAndAggregates.test.js` | 4/4 passed |
| `gunthewariSlumOnlyPersistence.test.js` | 1/1 passed |
| `formulaRobustnessAndInvariants.test.js` | 16/16 passed |
| `feasibilityCalculationsParity.test.js` | 7/7 passed |
| `feasibilityPdfExcelReconciliation.test.js` | 3/3 passed |
| `businessRuleCorrectionsPhase2.test.js` | 9/9 passed |

## 8. Full backend result

`npm test` in `server`: **46 suites passed; 459 tests passed; 0 failed.**

## 9. Gunthewari regression result

The persistence/API/export integration passed, including rejection of non-zero proposed Regular TDR, save/reload, recalculation, Excel output, and PDF generation. Formula/invariant, calculation-parity, export-reconciliation, and business-rule regression suites also passed. The verified rule remains Regular TDR `0` and applicable Slum TDR allocation (including `0.325` for the 12 m example).

## 10. Client checks

- `npm run lint`: passed with 20 warnings and 0 errors.
- `npm run build`: passed.

## 11. Remaining issues

No test failures remain. ESLint reports 20 warnings in existing client code; these do not fail the lint command. The build reports stale Browserslist data as an advisory notice.

## 12. Production safety confirmation

All database-backed tests, metadata diagnostics, and migrations used `ds16_test`. The test configuration loaded `server/.env.test`, required `TEST_DATABASE_URL`, rejected non-test database names, and did not fall back to `server/.env`. No production database, production data, deployment, SSH, Git mutation, PM2, or Nginx operation was used.

## 13. Final verdict

**PASS** — all required backend, Gunthewari, lint, and build checks pass; database isolation remained fail-closed; no production system was touched.
