# DS16 — Root-Cause Audit: Four Critical Feasibility Defects

**Document ID:** `docs/feasibility-rebuild/64_four_feasibility_defects_root_cause_audit.md`  
**Date:** 2026-12-03  
**Scope:** Ground Floor Stilt Parking, Lobby/TDR Isolation, Project Plot Area Editing, and Separate Permissible vs. Proposed Ancillary Area Tables  
**Audit Mode:** Pre-implementation Root-Cause Analysis (No code modified during Phase 1)

---

## Defect 1 — Ground Floor Stilt Parking Receives Inappropriate P-Line Area & Height

- **Reproduction Steps:**
  1. Open Building Configuration ([`TimelineSetup.jsx:196-206`](file:///d:/Freelance/ds16-v1/client/src/components/projects/timeline/TimelineSetup.jsx#L196-L206)).
  2. Select `Ground Floor Configuration: Stilt Parking + Security / Guard Rooms` (`ground_floor_config = 'parking_and_rooms'`, the default) with `has_stilt_parking = true`.
  3. Generate/sync floors into Area Statement (`POST /feasibility/area/reconcile-floors` → `generateStandardFloorHierarchy`).
- **Actual Behaviour:**
  - `buildingHierarchyService.js:30-34` sets `isGroundHabitable = true` whenever `groundConfig === 'parking_and_rooms'`, creating `floor_name: 'Ground Floor'`, `floor_type: 'habitable'`, `usage_type: 'Residential'`, `height_meters: 3.00`, `no_of_units: 1`.
  - Additionally, `commercial_shops` and `residential` options in `TimelineSetup.jsx:203, 205` were NOT recognized as habitable in `buildingHierarchyService.js:34`, misclassifying them as `Stilt Parking`.
- **Expected Behaviour:**
  - `parking_and_rooms` (`Stilt Parking + Security / Guard Rooms`), `full_parking`, and `stilt` must classify the ground floor as **Parking-Only** (`floor_type: 'parking'`, `usage_type: 'Parking'`, `height_meters: 0`, `pline_area_sqm: 0`, `lobby_area_sqm: 0`, `no_of_units: 0`, `is_habitable: false`), while preserving the Ground Floor structural slab in `timelineGenerator.js`.
  - `commercial_shops`, `residential`, `habitable`, and `mixed` must classify the ground floor as habitable/mixed-use (`floor_type: 'habitable'`).
- **Affected Files:**
  - Frontend: [`TimelineSetup.jsx:196-207`](file:///d:/Freelance/ds16-v1/client/src/components/projects/timeline/TimelineSetup.jsx#L196-L207)
  - Backend: [`buildingHierarchyService.js:30-65`](file:///d:/Freelance/ds16-v1/server/services/buildingHierarchyService.js#L30-L65), [`feasibilityEngine.js:281-351`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L281-L351)
- **Proposed Correction:** Update `generateStandardFloorHierarchy()` in `buildingHierarchyService.js` to map `parking_and_rooms`, `full_parking`, and `stilt` to parking-only (`isGroundHabitable = false`) and map `commercial_shops`, `residential`, `habitable`, `mixed` to habitable (`isGroundHabitable = true`, preserving `Commercial` usage for `commercial_shops`), while keeping `timelineGenerator.js` structural slab generation intact.

---

## Defect 2 — Changing Lobby Percentage Triggers Unrelated TDR Validation Errors

- **Reproduction Steps:**
  1. Open a project with `road_width_m` set (e.g., `12m` or `15m`) or `is_gunthewari = true`, where the saved DB `project_area_statements` row holds legacy/raw `total_tdr_factor`, `regular_tdr_factor`, or `slum_tdr_factor` values.
  2. Change `Lobby Area Percentage` from `15%` to `20%` in `AreaStatementForm.jsx`.
- **Actual Behaviour:**
  - `handleUpdateStatement({ lobby_area_pct: 20 })` ([`AreaFeasibilityTab.jsx:340-368`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L340-L368)) runs `executePreview(nextDraft)` (`POST /feasibility/preview`), sending the **entire raw `statement` object** (including raw `total_tdr_factor`, `slum_tdr_factor`, and `regular_tdr_factor`).
  - Unlike `handleSaveAll()` ([`AreaFeasibilityTab.jsx:445-470`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L445-L470)), which strips `total_tdr_factor` / `slum_tdr_factor` when `road_width_m` is set and strips `regular_tdr_factor` when `is_gunthewari` is true, `executePreview()` sends those stale fields to `validateAreaStatementInputs()` ([`feasibilityEngine.js:457, 493, 511`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L457)), triggering a `400` TDR validation error even though only `lobby_area_pct` changed.
- **Expected Behaviour:**
  - Changing `lobby_area_pct` updates Suggested Lobby Area, Proposed Lobby Area, Saleable Area, and Unit Area immediately without modifying or failing on TDR eligibility/consumption.
- **Affected Files:**
  - Frontend: [`AreaFeasibilityTab.jsx:307-368, 445-489`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L307-L368)
  - Backend: [`feasibility.js:335-355`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L335-L355)
- **Proposed Correction:** Extract a shared `buildAreaStatementPayload(stmt, unitDisplay)` helper used by **both** `executePreview` and `handleSaveAll` so road-width-derived/Gunthewari TDR fields are sanitized identically, and ensure `POST /preview` in `feasibility.js` does not reject non-TDR edits due to stale legacy `total_tdr_factor`/`slum_tdr_factor` when `road_width_m` is active.

---

## Defect 3 — Project Plot Area Editing Not Working in Project Details & Sync Gaps

- **Reproduction Steps:**
  1. Navigate to `ProjectDetail.jsx` (Project Details header).
  2. Attempt to edit Plot Area (`area_sq_ft`).
- **Actual Behaviour:**
  - [`ProjectDetail.jsx:230`](file:///d:/Freelance/ds16-v1/client/src/pages/ProjectDetail.jsx#L230) renders `{project.area_sq_ft && <span>📏 {project.area_sq_ft} sq ft</span>}` as **static read-only text** with **no edit button or modal**.
  - Inside `AreaFeasibilityTab.jsx:736`, `submitEditPlotAreaModal()` reads `statement` from a stale closure instead of `draftRef.current.statement`.
  - Backend `PATCH /api/projects/:id` ([`projects.js:189, 225-238`](file:///d:/Freelance/ds16-v1/server/routes/projects.js#L189)) does not validate `area_sq_ft` (allowing negative or non-numeric strings).
- **Expected Behaviour:**
  - Project Details (`ProjectDetail.jsx`) must provide an authoritative Edit Plot Area control (`PATCH /projects/:id`) with validation (`> 0`, finite numeric), persisting `projects.area_sq_ft` and syncing `project_area_statements.plot_area_sqm`.
  - Area Statement retains its read-only inherited display + `"Edit in Project"` shortcut, and `AreaFeasibilityTab` automatically syncs when `project.area_sq_ft` changes.
- **Affected Files:**
  - Frontend: [`ProjectDetail.jsx:228-233`](file:///d:/Freelance/ds16-v1/client/src/pages/ProjectDetail.jsx#L228-L233), [`AreaFeasibilityTab.jsx:721-753`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L721-L753)
  - Backend: [`projects.js:179-242`](file:///d:/Freelance/ds16-v1/server/routes/projects.js#L179-L242)
- **Proposed Correction:** Add Plot Area edit modal/control in `ProjectDetail.jsx`, validate `area_sq_ft` in `PATCH /api/projects/:id` (rejecting negative/NaN with `400`), sync `draftRef.current.statement.plot_area_sqm` cleanly, and trigger `schedulePreview`.

---

## Defect 4 — Proposed Ancillary Area Not Implemented as a Separate Calculation & Editing Structure

- **Reproduction Steps:**
  1. Open `AreaStatementForm.jsx` (`Table A — Permissible Area Statement` and `Table B — Proposed Area Statement`).
- **Actual Behaviour:**
  - Ancillary Area rows are embedded inside `Table A` (`lines 756-776`) and `Table B` (`lines 855-1005`). There are no dedicated standalone **Permissible Ancillary Area** (`Use | Primary FSI | Factor | Permissible Ancillary`) and **Proposed Ancillary Area** (`Use | Suggested | Proposed (Editable) | Maximum Permissible | Balance`) tables showing Maximum Permissible, Remaining Permissible Balance, and Validation Status side by side.
- **Expected Behaviour:**
  - Separate **Permissible Ancillary Area** and **Proposed Ancillary Area** tables with Residential (60%), Commercial (80%), Total, Suggested, Editable Proposed, Maximum Permissible, Remaining Balance, Validation Status, Override Active / Basis Drift badges, and Reset-to-Suggested actions.
- **Affected Files:**
  - Frontend: [`AreaStatementForm.jsx:755-1005`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L755-L1005)
  - Backend: `feasibilityEngine.js` already computes `permissibleResidentialAncillarySqm`, `permissibleCommercialAncillarySqm`, `suggestedResidentialAncillarySqm`, `suggestedCommercialAncillarySqm`, `effectiveProposedResAncSqm`, `effectiveProposedCommAncSqm`, and `validateAreaStatementInputs` validates against permissible limits.
- **Proposed Correction:** Add dedicated **Permissible Ancillary Area** and **Proposed Ancillary Area** tables in `AreaStatementForm.jsx` backed by `areaMetrics` and `onUpdateStatement`, displaying Primary FSI, Factor (60%/80%), Suggested, Editable Proposed, Maximum Permissible, Remaining Balance, and Validation Status.
