# DS16 — Excel Formula Correction Report

**Date:** 2026-12-12  
**Scope:** Confirmed DS16 discrepancies against `Sample Financial Viability Asolkar Sir.xlsx` (no broad rewrite; targeted fixes only).

---

## Summary of Corrections Applied

| # | File Modified | Discrepancy Corrected | Reason Required |
|---|---|---|---|
| 1 | `server/services/feasibilityEngine.js` | `SQM_TO_SQFT = 10.764` (was `10.7639104167`) | Match Excel `='Area (SQ M)'!<cell>*10.764` across all ft² outputs. |
| 2 | `client/src/utils/feasibilityCalculations.js` | `SQM_TO_SQFT = 10.764` (was `10.7639104167`) | Keep frontend display converter aligned with backend & Excel. |
| 3 | `server/services/feasibilityEngine.js` | `effectivePlineSqm` defaults to `table1ProposedPlineTotalExactSqm` (`J6`) unless `area_basis_source === 'floor_wise'` | Excel `FINANCIAL VIABILITY!E8, E9, E13, E17, E18, E20, G37` all reference `=J6`. |
| 4 | `server/services/feasibilityEngine.js`, `server/routes/feasibility.js` | `AMALGAMATION` `rate_multiplier` defaults to `200` (was `0`) | Match Excel `J24 = 200 * C4` (`54,000.00` for `270 m²`), while preserving explicit `0`. |
| 5 | `server/services/feasibilityEngine.js` | `LABOUR_WELFARE_PARKING` computes `parking_area_sqm * estimatedCostBRate * 0.01` | Match Excel `J25 = (E25 * D9) * 0.01` (`59,895.00`). |
| 6 | `server/services/feasibilityEngine.js` | `DEFAULT_ADDITIONAL_EXPENSES` updated to `{ bpms: 100000, airport: 25000, fire: 500000, ent: 300000 }` and `DEFAULT_CONSULTANTS_FEE_PCT = 0` | Match Excel `J30:J35 = 925,000` (Excel has no 2.5% consultants fee). |
| 7 | `server/services/feasibilityEngine.js` | `effectiveAreaForPricing = superSqft` (removed premature 2dp rounding) | Match Excel `H50 = E50 * G50` (`20,303,800.38`) and `I50 = 60,911,401.14` without `₹58.86` error. |
| 8 | `server/services/feasibilityEngine.js` | Added `reconciliations` (`F34..F39`) & `calculationTrace` metadata | Expose Dividing Factor `1.6`, `paid_fsi_required_sqm`, and full formula traceability. |
| 9 | `server/services/feasibilityEngine.js`, `server/routes/feasibility.js`, `client/src/components/projects/feasibility/FinancialViabilityForm.jsx` | Fixed loading `not_configured`, stale `super_buildup_area_sqft` resurrection, and UI `null -> 0` coercion | Preserve `null` until user enters %, keep `0` only when entered, and preserve unit-level overrides. |
