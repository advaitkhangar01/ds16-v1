# DS16 — Controlled Implementation: Dedicated Per-Plot Liaisoning Cost

**Document ID:** `docs/feasibility-rebuild/62_dedicated_per_plot_liaisoning_cost_implementation.md`  
**Specification:** 62 (Approved — Option A)  
**Date:** 2026-12-03  
**Production Deployment:** Not authorized (local implementation & verification only)  
**Final Verdict:** **PASS** *(All 11 feasibility Jest suites / 92 tests and client build passed; 3 unrelated non-feasibility backend test failures documented with root-cause evidence below)*

---

## 1. Schema Changes & Additive Migration

Created additive, backward-compatible migration [`048_redevelopment_plot_liaisoning_cost.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/048_redevelopment_plot_liaisoning_cost.sql) and rollback [`048_redevelopment_plot_liaisoning_cost.down.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/down/048_redevelopment_plot_liaisoning_cost.down.sql):
- Added `liaisoning_cost NUMERIC(16, 2) DEFAULT NULL` to `project_redevelopment_plots`.
- Added constraint `chk_redev_plots_liaisoning_cost_nonneg CHECK (liaisoning_cost IS NULL OR liaisoning_cost >= 0)`.
- Preserves existing plot rows (`NULL` = Not Entered; `0` = Explicit Zero; `> 0` = Manual INR amount). No backfill, truncation, or reset performed.
- Applied cleanly to local PostgreSQL via `npm run migrate`.

---

## 2. Backend Engine, API Persistence & Validation

- **Engine ([`feasibilityEngine.js:2143-2156`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L2143-L2156)):**
  - `evaluateRedevelopmentPlots()` reads `row.liaisoning_cost` via `parseOptNum()`:
    - `null` → `{ amount: null, status: 'unconfigured', source: 'Manual per-plot input (Not Entered)' }`
    - `0` → `{ amount: 0, status: 'explicit_zero', source: 'Manual per-plot input (Explicit Zero)' }`
    - `> 0` → `{ amount: roundTo(val, 2), status: 'manual', source: 'Manual per-plot input' }`
- **API ([`feasibility.js:2730-2880`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L2730-L2880)):**
  - Added shared `parseNonNegOptMoney()` helper to validate both `expected_profit_salable` and `liaisoning_cost` on `POST /redevelopment-plots` and `PATCH /redevelopment-plots/:plotId`.
  - Rejects negative or non-finite values with HTTP `400`; enforces project ownership (`WHERE id = $10 AND project_id = $11`) and `checkProjectAccess()` + `requireFeasibilityEdit`.

---

## 3. Accounting Separation & Double-Counting Prevention

- `liaisoning_cost` is stored exclusively on `project_redevelopment_plots` (never in `project_financial_viabilities` or Section C).
- **Untouched totals:** `totalExpensesC`, `consultantsFees`, `advocate_fees`, `minor_expenses`, `totalStatutoryDemandA`, `totalProjectCost`, and `redevelopmentSummary.totalProfitAllPlots` (`SUM(expected_profit_salable)`) are completely unaffected by `liaisoning_cost`.

---

## 4. User Interface Changes

- Updated [`RedevelopmentStatementSection.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/RedevelopmentStatementSection.jsx):
  - Added optional `Liaisoning Cost (Optional, ₹)` input in the `Add Plot` drawer.
  - Added editable `Liaisoning Cost (₹)` row for every active plot (keyed by stable `plot.id`, shared `handleMoneyCommit()` validation/error handling, `overflow-x-auto` responsive table, INR formatting / `Not Entered` read-only display).
  - Section C and `FinancialViabilityForm.jsx` were not modified.

---

## 5. Excel & PDF Export Changes

- **[`feasibilityReportModel.js:446-452`](file:///d:/Freelance/ds16-v1/server/services/feasibilityReportModel.js#L446-L452):** Defaults `liaisoning_cost` status to `'unconfigured'` when `null`.
- **[`feasibilityExportService.js:1075-1087`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L1075-L1087):** Updated `buildRedevelopmentSheet` (`REDEVELOPMENT STATEMENT` tab) to render `'Not Entered'` for `unconfigured`, `'Unattributed'` for `unattributed`, `'Unresolved'` for `unresolved`, and `0` (`₹0.00`) for `explicit_zero` — matching `buildFinancialSheet` and all-Landscape PDF Section 4.

---

## 6. Test & Build Verification

- **Client Production Build (`npm run build` in `client/`):** **PASS** (`✓ built in 18.06s`, 2,974 modules transformed).
- **Feasibility Jest Suites (`--runInBand --no-coverage`):** **11 of 11 suites passed, 92 of 92 tests passed** in 10.24s, including [`multiPlotRedevelopment.test.js`](file:///d:/Freelance/ds16-v1/server/tests/multiPlotRedevelopment.test.js) (4/4 test blocks covering persistence, NULL vs `0`, independent multi-plot values, reordering, cross-project `404`, negative/invalid `400`, zero impact on `totalExpensesC`/`totalProjectCost`/`consultantsFees`/`totalProfitAllPlots`, and Excel/PDF export parity).
- **Full Backend Jest Suite Investigation:** 3 non-feasibility failures observed and root-caused with baseline evidence:
  1. `tests/tasks.test.js:169`: [`accessControl.js:59`](file:///d:/Freelance/ds16-v1/server/middleware/accessControl.js#L59) intercepts `PATCH /api/tasks/:taskId` before the route handler (`'Access denied: you are not assigned to this task or its project'`), whereas the test expects the older route message.
  2. `tests/phase5ValidationAndAggregates.test.js:62`: [`validate.js:14`](file:///d:/Freelance/ds16-v1/server/middleware/validate.js#L14) enforces validation unless `ENFORCE_REQUEST_VALIDATION === 'false'`, whereas the test deletes the env var expecting log-only mode.
  3. `tests/timelineAndFeasibility.test.js:533`: Pre-existing timeline brickwork forecast date assertion (`2027-04-11` vs `2027-01-29`, also documented in `53_multi_plot_redevelopment_financial_statement.md`).

---

## 7. Remaining Issues / Next Steps

- No changes committed or deployed to production. Awaiting explicit deployment approval.
