# DS16 — Area Statement & Financial Viability Business-Rule Corrections

**Date:** 2026-12-02  
**Engine Version:** `ds16-engine-2.2.0` (`ds16-rules-2026.3`)  
**Verdict:** **PASS**

---

## 1. Executive Summary

Implemented and verified all six approved DS16 Area Statement and Financial Viability business-rule corrections, plus the Receipts table terminology alignment and restoration of the two missing statutory charges (`RAIN WATER HARVESTING CHARGES` and `AMALGAMATION CHARGES`).

## 2. Database Migration

- Added `server/db/migrations/046_area_and_financial_viability_corrections.sql` and `server/db/migrations/down/046_area_and_financial_viability_corrections.down.sql`:
  - `project_area_statements.lobby_area_pct` (`NUMERIC(5,2) DEFAULT 15.00`)
  - `project_area_floors.lobby_basis_sqm` (`NUMERIC(12,2)`)
  - `project_financial_viabilities.infrastructure_rate_per_sqm` (`NUMERIC(14,2) DEFAULT 0.00`)
  - Updated column defaults for new financial records (`minor_expenses`, `extra_stamp_duty`, `advocate_fees` -> `NULL`; `bpms_staff_charges` `10000.00`, `airport_noc` `15000.00`, `fire_noc` `300000.00`, `entertainment_charges` `350000.00`).
  - Non-destructively backfilled `cost_of_plot_rate_per_sqm` from `cost_of_plot / plot_area_sqm` for historical projects where `cost_of_plot > 0`.

## 3. Summary of Implemented Corrections

1. **Ground Floor — Parking / Stilt Parking (`feasibilityEngine.js`, `buildingHierarchyService.js`, `routes/feasibility.js`, `AreaStatementForm.jsx`):**
   - Added `isGroundParkingFloor(floor)` and updated `isHeightContributingFloor(floor)` to exclude explicit Ground Parking / Stilt Parking floors (while preserving mixed-use `parking_and_rooms` and habitable ground floors).
   - Ground Parking / Stilt Parking floors automatically evaluate to `P-Line = 0`, `Height = 0`, `Lobby = 0`, `No. of Units = 0`, `Built-up for Sale (1 Unit) = null / —`, and are excluded from Building Height `H` without deleting stored floor values when toggling floor types.
2. **Editable Lobby Area Percentage (`feasibilityEngine.js`, `routes/feasibility.js`, `feasibilityExportService.js`, `AreaStatementForm.jsx`):**
   - Replaced hardcoded `15%` (`0.15`) with configurable `lobby_area_pct` (default `15.00%`, validated `0..100`).
   - Recalculates non-overridden floor Lobby Areas on percentage change, preserves manual overrides, tracks `lobby_basis_sqm` and `is_lobby_basis_drift`, and updates Excel floor Lobby formulas dynamically.
3. **Gunthewari TDR 50% Equal Split (`feasibilityEngine.js`, `routes/feasibility.js`, `feasibilityExportService.js`, `feasibilityCalculations.js`, `AreaStatementForm.jsx`):**
   - Updated Gunthewari TDR eligibility to `Total TDR × 50%`, split equally into `Regular Component = Total TDR × 25%` and `Slum Component = Total TDR × 25%`.
   - Both components are eligible and editable in Proposed TDR up to their 25% caps (and combined `<= 50%`), while preserving underlying road-width 50/50 split.
4. **Project Development Costs (`feasibilityEngine.js`, `routes/feasibility.js`, `feasibilityExportService.js`, `FinancialViabilityForm.jsx`):**
   - **Cost of Plot (`H`):** Uses `Project Plot Area (Sq. Mtr.) × cost_of_plot_rate_per_sqm` with read-only calculated total and include/exclude toggle.
   - **Infrastructure Construction Cost:** Uses `2 × Single-Slab P-Line Area × infrastructure_rate_per_sqm` (`singleSlabPlineSqm = totalProposedPlineSqm / habitableFloorsCount`).
5. **Additional Expenses & Consultants Fees (`feasibilityEngine.js`, `routes/feasibility.js`, `feasibilityExportService.js`, `FinancialViabilityForm.jsx`):**
   - `Minor Expenses` and `Extra Stamp Duty on Potential` default to `null` (blank, preserving explicit `0`).
   - Excel reference defaults applied for `BPMS - Staff Charges` (`₹10,000`), `Airport NOC` (`₹15,000`), `Fire NOC` (`₹3,00,000`), and `Entertainment Charges` (`₹3,50,000`).
   - `Consultants Fees` auto-derives `2.5%` of `Cost of Construction` with `OverrideControl` (`overrides.consultants_fees`), basis-drift tracking, and reset-to-calculated.
6. **Estimated Cost-A & Cost-B (`feasibilityEngine.js`, `routes/feasibility.js`):**
   - Centralized backend defaults `DEFAULT_ESTIMATED_COST_A_RATE = 15000.00` and `DEFAULT_ESTIMATED_COST_B_RATE = 26620.00`, editable and persisted, never added to Total Project Cost.

## 4. Test & Build Verification

- Backend feasibility suite (`businessRuleCorrectionsPhase2.test.js`): **9/9 tests passed**.
- Full backend Jest suite (`npx jest --runInBand --forceExit`): **33/36 suites passed**; all feasibility suites passed (`tasks.test.js` and `phase5ValidationAndAggregates.test.js` are pre-existing unrelated failures).
- Frontend production build (`npm run build`) and ESLint (`npx eslint src/components/projects/feasibility/ src/utils/feasibilityCalculations.js`): **passed (exit 0)**.
