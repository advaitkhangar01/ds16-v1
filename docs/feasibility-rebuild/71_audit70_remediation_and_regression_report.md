# DS16 — Controlled Remediation of Audit 70 Findings & Regression Report

**Document ID:** `docs/feasibility-rebuild/71_audit70_remediation_and_regression_report.md`  
**Reference Audit:** [`70_combined_update_integration_and_safety_audit.md`](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/70_combined_update_integration_and_safety_audit.md)  
**Date:** 2026-12-04  
**Production Deployment:** Not Authorized  
**Final Verdict:** **PASS (All Feasibility & Integration Suites Passing; 2 Pre-existing Non-Feasibility Failures Unchanged)**  

---

## 1. Root Cause of Both Defects

1. **Defect 1 — Stale Ground Floor `Parking` Classification on Configuration Change:**
   - In [`server/services/buildingHierarchyService.js:173-185`](file:///d:/Freelance/ds16-v1/server/services/buildingHierarchyService.js#L173-L185), `reconcileBuildingFloors()` updated `floor_name` and `floor_type`, but used `usage_type = COALESCE(usage_type, $4)` and left `height_meters`, `no_of_units`, `pline_area_sqm`, and `lobby_area_sqm` unchanged.
   - When switching Ground Floor from `stilt` (`usage_type: 'Parking'`) to `residential`, `commercial_shops`, or `mixed`, `usage_type` remained `'Parking'`, causing `isParkingOnlyFloor()` in `feasibilityEngine.js:326` to continue treating Ground Floor as parking-only (`P-Line = 0`, `Height = 0`, `Units = 0`).
2. **Defect 2 — Proposed Ancillary Validation Error Wording Regression:**
   - In [`server/services/feasibilityEngine.js:573-579`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L573-L579), changing `"cannot exceed Permissible..."` to `"exceeds Permissible... by ..."` broke the existing assertion `/exceed Permissible Residential Ancillary/i` in [`server/tests/businessRuleCorrections.test.js:109`](file:///d:/Freelance/ds16-v1/server/tests/businessRuleCorrections.test.js#L109).

---

## 2. Files Changed

- **Modified:**
  - [`server/services/buildingHierarchyService.js`](file:///d:/Freelance/ds16-v1/server/services/buildingHierarchyService.js#L173-L246): Updated `reconcileBuildingFloors()` to transition `usage_type`, `height_meters`, `no_of_units`, `pline_area_sqm`, `lobby_area_sqm`, and override flags cleanly when a floor transitions to/from `parking`, while preserving upper-floor manual properties and avoiding duplicate/deleted records.
  - [`server/services/feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L571-L581): Restored `"cannot exceed Permissible ..."` wording while retaining `(exceeded by X sq m)`.
  - [`server/tests/independentProposedAncillary.test.js`](file:///d:/Freelance/ds16-v1/server/tests/independentProposedAncillary.test.js#L136-L144): Aligned regex with the restored `"cannot exceed Permissible ... (exceeded by X sq m)"` wording.
- **Added:**
  - [`server/tests/groundFloorTransitionsAndRemediation.test.js`](file:///d:/Freelance/ds16-v1/server/tests/groundFloorTransitionsAndRemediation.test.js): End-to-end test covering all 8 Ground Floor transitions, parking-only invariants, upper-floor preservation, and RCC structural stage preservation.
  - `docs/feasibility-rebuild/71_audit70_remediation_and_regression_report.md` (this report).

---

## 3. Ground Floor Transition & Structural Schedule Results

Verified in [`server/tests/groundFloorTransitionsAndRemediation.test.js`](file:///d:/Freelance/ds16-v1/server/tests/groundFloorTransitionsAndRemediation.test.js) (`PASS`):
- **All 8 transitions verified:**
  1. `Stilt Parking` → `Residential` (`floor_type: 'habitable'`, `usage_type: 'Residential'`, `height_meters: 3`, `no_of_units >= 1`, `P-Line > 0`)
  2. `Stilt Parking` → `Commercial` (`floor_type: 'habitable'`, `usage_type: 'Commercial'`, `height_meters: 3.6`, `no_of_units >= 1`, `P-Line > 0`)
  3. `Stilt Parking` → `Mixed-use` (`floor_type: 'habitable'`, `P-Line > 0`)
  4. `Residential` → `Stilt Parking` (`floor_type: 'parking'`, `usage_type: 'Parking'`, `P-Line = 0`, `Height = 0`, `Lobby = 0`, `Units = 0`, `area_for_1_unit_raw = null`)
  5. `Commercial` → `Stilt Parking` (parking invariants verified)
  6. `Mixed-use` → `Stilt Parking` (parking invariants verified)
  7. `Parking + Security/Guard Rooms` → `Residential` (habitable invariants verified)
  8. `Residential` → `Parking + Security/Guard Rooms` (parking invariants verified)
- **Structural & Upper-Floor Safety:**
  - Floor count remained constant (no duplicates or deletions).
  - Upper-floor manual `no_of_units` (`4` on `floor_1`) preserved across all 8 transitions.
  - `RCC:GROUND:COL_CONCRETING`, `RCC:FLOOR_1:SLAB_SHUTTERING`, and `RCC:FLOOR_3:SLAB_CONCRETING` preserved in `timeline_tasks`.

---

## 4. Ancillary Validation & Full Regression Results

- **Ancillary Validation:** Both `tests/businessRuleCorrections.test.js` and `tests/independentProposedAncillary.test.js` **PASSED**.
- **Full Backend Jest Suite (`npx jest --runInBand --no-coverage --silent`):**
  - **42 of 44 suites passed, 454 of 456 tests passed** in `40.619s`.
  - **100% of feasibility, timeline, Cost Norms (`049`), Plot Area converter, Lobby/Mixed-Use isolation, Multi-plot Liaisoning, and Excel/PDF export suites passed.**
- **Client Production Build (`npm run build`):** **PASS** (`✓ built in 9.29s`, `2,975` modules transformed).

### Remaining Pre-existing Non-Feasibility Failures (Unchanged from Audit 70 Baseline)
1. `tests/tasks.test.js:169` (`accessControl.js:59` returns `"Access denied: you are not assigned to this task or its project"` before the route handler).
2. `tests/phase5ValidationAndAggregates.test.js:62` (`validate.js:14` defaults to Zod enforcement unless `ENFORCE_REQUEST_VALIDATION === 'false'`).

---

## 5. Git Diff & Safety Summary

- No production DB modifications, destructive migrations, resets, or reseeds were performed.
- Temporary Excel lock file `~$( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx` remains untracked and excluded.
- **Final Verdict:** **PASS** — Ready for controlled commit/deployment approval whenever authorized.
