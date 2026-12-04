# DS16 — Default Cost-A and Cost-B Rates with Editable Overrides

**Document ID:** `docs/feasibility-rebuild/68_cost_norms_default_rates_correction.md`  
**Date:** 2026-12-04  
**Production Deployment:** Not Authorized (local implementation and verification only)  

---

## 1. Default Initialization & Existing-Value Preservation

- **Approved Defaults:**
  - `Estimated Cost-A`: `₹15,000.00 / sq. mtr.` (`DEFAULT_ESTIMATED_COST_A_RATE = 15000.00`)
  - `Estimated Cost-B`: `₹26,620.00 / sq. mtr.` (`DEFAULT_ESTIMATED_COST_B_RATE = 26620.00`)
- **Database Schema ([`049_cost_norms_default_rates.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/049_cost_norms_default_rates.sql)):**
  - Additive `ALTER TABLE project_financial_viabilities` updating column `DEFAULT` to `15000.00` and `26620.00` for **new rows only** (with rollback [`049_cost_norms_default_rates.down.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/down/049_cost_norms_default_rates.down.sql)).
  - Existing project rows are untouched — custom saved rates and explicit `0.00` values are preserved.
- **Frontend UI ([`FinancialViabilityForm.jsx:337-366`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L337-L366)):**
  - Uses nullish coalescing (`financial.estimated_cost_a_rate ?? financialMetrics.estimatedCostARate ?? 15000` and `financial.estimated_cost_b_rate ?? financialMetrics.estimatedCostBRate ?? 26620`) so unconfigured rows display `15000.00` / `26620.00`, custom values display as saved, and explicit `0` displays as `0.00` without reverting to defaults.
- **API Persistence & Validation ([`server/routes/feasibility.js:1612-1667`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L1612-L1667)):**
  - `parseFinParam()` validates both rates independently, rejecting negative or malformed values with HTTP `400` and preserving `0` and decimals.

---

## 2. Calculation Dependencies & Export Verification

- **Backend Engine ([`server/services/feasibilityEngine.js:1607-1683`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1607-L1683)):**
  - `estimatedCostA = effectivePlineSqm * estimatedCostARate` → drives `SECURITY_DEPOSIT` (`min(1% × Cost-A, ₹75,000)`) and `STACKING_CHARGES` (`min(0.5% × Cost-A, ₹50,000)`).
  - `estimatedCostB = effectivePlineSqm * estimatedCostBRate` → drives `LABOUR_WELFARE_CESS` (`1% × Cost-B`).
  - No new formulas were introduced; existing statutory formulas were preserved unchanged.
- **Excel Export ([`server/services/feasibilityExportService.js:496-497`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L496-L497)):**
  - Updated fallback from `0` to `financialMetrics.estimatedCostARate ?? 15000` and `financialMetrics.estimatedCostBRate ?? 26620` when `financial.estimated_cost_a_rate` / `estimated_cost_b_rate` is `null`/`undefined`, while preserving explicit `0` (`parseNum(0, ...)` returns `0`).
- **PDF Export & Report Model:** Consumes `financialMetrics.estimatedCostARate` and `financialMetrics.estimatedCostBRate` via [`feasibilityReportModel.js:352-355`](file:///d:/Freelance/ds16-v1/server/services/feasibilityReportModel.js#L352-L355).

---

## 3. Test & Build Verification

- **New Test Suite ([`server/tests/costNormsDefaultRates.test.js`](file:///d:/Freelance/ds16-v1/server/tests/costNormsDefaultRates.test.js)):** Verifies new project defaults (`15000` / `26620`), independent editing, save/reload persistence, explicit zero preservation, negative/malformed `400` rejection, and Excel/PDF export parity.
- **Executed Jest Suites & Client Build:** Verified passing after final edits.
