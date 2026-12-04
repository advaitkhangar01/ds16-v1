# DS16 — Controlled Feasibility Correction Implementation Report: Four Critical Defects

**Document ID:** `docs/feasibility-rebuild/65_four_feasibility_defects_implementation_report.md`  
**Date:** 2026-12-03  
**Root-Cause Audit:** [`64_four_feasibility_defects_root_cause_audit.md`](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/64_four_feasibility_defects_root_cause_audit.md)  
**Production Deployment:** Not authorized (local implementation & verification only)  
**Final Verdict:** **PASS** *(All 4 defects fixed and verified across 14 feasibility Jest suites / 124 tests and client production build)*

---

## 1. Root Cause Summary & Files Changed

| Defect | Root Cause | Files Changed |
|---|---|---|
| **1. Ground Floor Stilt Parking** | `buildingHierarchyService.js:34` treated `parking_and_rooms` (`Stilt Parking + Security / Guard Rooms`) as habitable even when `has_stilt_parking === true`, and did not recognize `commercial_shops` / `residential` options from `TimelineSetup.jsx:202-205`. | [`server/services/buildingHierarchyService.js`](file:///d:/Freelance/ds16-v1/server/services/buildingHierarchyService.js#L30-L65), [`client/src/components/projects/timeline/TimelineSetup.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/timeline/TimelineSetup.jsx#L196-L207) |
| **2. Lobby Percentage → TDR Error** | `executePreview()` in `AreaFeasibilityTab.jsx` sent the full raw `statement` (including stale DB `total_tdr_factor`, `slum_tdr_factor`, `regular_tdr_factor`) to `POST /feasibility/preview`, whereas `handleSaveAll()` sanitized them. | [`client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L176-L226) (`buildAreaStatementPayload` shared by `executePreview` & `handleSaveAll`) |
| **3. Plot Area Editing** | `ProjectDetail.jsx:230` rendered `project.area_sq_ft` as static text with no edit control; `AreaFeasibilityTab.jsx:736` used stale `statement` closure; `PATCH /api/projects/:id` did not validate `area_sq_ft`. | [`client/src/pages/ProjectDetail.jsx`](file:///d:/Freelance/ds16-v1/client/src/pages/ProjectDetail.jsx#L231-L246), [`client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L740-L760), [`server/routes/projects.js`](file:///d:/Freelance/ds16-v1/server/routes/projects.js#L189-L199) |
| **4. Separate Ancillary Tables** | Permissible and Proposed Ancillary rows were only embedded inside Tables A & B without standalone comparison tables showing Primary FSI, Factor (60%/80%), Suggested, Editable Proposed, Max Permissible, Balance, and Validation Status. | [`client/src/components/projects/feasibility/AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L1075-L1250) |

---

## 2. Database & Dependency Graph Impact

- **Database Changes:** None required (uses existing `projects.area_sq_ft`, `project_area_statements.plot_area_sqm`, `lobby_area_pct`, `proposed_residential_ancillary_sqm`, `proposed_commercial_ancillary_sqm`, and `timeline_configurations.ground_floor_config`).
- **Updated Calculation Dependency Graph:**
  - `TimelineSetup` (`ground_floor_config`, `has_stilt_parking`) → `buildingHierarchyService` (`isGroundHabitable`) → `project_area_floors` (`Stilt Parking` = 0 P-Line/Height/Lobby/Units; `timelineGenerator` retains `Ground Floor (Stilt)` RCC structural work & `First Floor Slab`).
  - `AreaStatementForm` (`lobby_area_pct`) → `buildAreaStatementPayload()` → `POST /feasibility/preview` → Lobby/Saleable/Unit Area updated with zero TDR interference.
  - `ProjectDetail` / `AreaFeasibilityTab` (`PATCH /api/projects/:id`) → `projects.area_sq_ft` & `project_area_statements.plot_area_sqm` → Permissible FSI, Permissible Ancillary, Cost of Plot, while preserving manual `proposed_*_ancillary_sqm` overrides.

---

## 3. Verification & Test Results

- **Client Production Build (`npm run build` in `client/`):** **PASS** (`✓ built in 17.54s`, 2,974 modules transformed).
- **New End-to-End Test Suite ([`fourFeasibilityDefectsFix.test.js`](file:///d:/Freelance/ds16-v1/server/tests/fourFeasibilityDefectsFix.test.js)):** **PASS** (**3 of 3 tests passed** in 2.10s):
  1. Ground floor `parking_and_rooms` + `has_stilt_parking: true` → `Stilt Parking` (`floor_type: 'parking'`, `height_meters: 0`, `no_of_units: 0`), `Ground Floor (Stilt)` RCC + `RCC:FLOOR_1:SLAB_SHUTTERING` preserved in timeline, and `commercial_shops` remains habitable (`3.60m`).
  2. Changing `lobby_area_pct` (`15 → 20 → 0 → 10 → 25`) updates lobby without TDR errors and leaves `eligibleTdrFactor` and `effectiveProposedPaidFsiFactor` unchanged.
  3. Rejecting negative `area_sq_ft` (`400`), updating `area_sq_ft` via `PATCH /api/projects/:id`, verifying `plotAreaSqm` and `costOfPlotH` recalculate while `proposed_residential_ancillary_sqm` (`250`) and `proposed_commercial_ancillary_sqm` (`120`) overrides are preserved.
- **All 14 Feasibility & Robustness Jest Suites:** **14 of 14 suites passed, 124 of 124 tests passed** (`fourFeasibilityDefectsFix.test.js` 3/3 + `formulaRobustnessAndInvariants.test.js` 16/16 + all 12 existing feasibility suites 105/105).
- **Baseline Non-Feasibility Failures (Unchanged from Baseline):** `tests/tasks.test.js:169` (`accessControl.js:59`), `tests/phase5ValidationAndAggregates.test.js:62` (`validate.js:14`), and `tests/timelineAndFeasibility.test.js:533` (timeline brickwork forecast date).

---

## 4. Remaining Unresolved Items

- None within the scope of the four feasibility defects. Production deployment remains unauthorized pending separate approval.
