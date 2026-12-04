# DS16 — Lobby Percentage & Mixed-Use Validation Isolation + Bidirectional Plot Area Converter

**Document ID:** `docs/feasibility-rebuild/67_lobby_and_mixed_use_validation_isolation.md`  
**Date:** 2026-12-04  
**Production Deployment:** Not Authorized (local implementation and regression testing only)  

---

## 1. Root Cause: Lobby Percentage Triggering Mixed-Use FSI Validation Error

### Event Flow Traced
1. User edits **Lobby Area %** in [`AreaStatementForm.jsx:1268-1279`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L1268-L1279), which calls `onUpdateStatement({ lobby_area_pct: v })`.
2. `handleUpdateStatement()` in [`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx) merges `{ lobby_area_pct: v }` into the full `statement` draft and calls `validateAreaDraftClient(candidate)`.
3. **Exact Frontend Validation Function:** `validateAreaDraftClient()` in [`AreaFeasibilityTab.jsx:56-72`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L56-L72) unconditionally checked:
   ```js
   if (stmt.building_use === 'Mixed Use') {
     ...
     if (resPct === null || commPct === null || resPct <= 0 || commPct <= 0) {
       return 'For Mixed Use buildings, both Residential % and Commercial % must be greater than 0% (select Residential or Commercial for single-use).';
     }
   }
   ```
   When a project had `building_use = 'Mixed Use'`, `primary_fsi_residential_pct = 100`, `primary_fsi_commercial_pct = 0`, `handleUpdateStatement` rejected the lobby edit and displayed the Mixed-Use error.
4. **Exact Backend Validation Function:** Even if the client allowed the preview call, `POST /api/projects/:projectId/feasibility/preview` in [`server/routes/feasibility.js:350`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L350) called `validateAreaStatementInputs()` in [`server/services/feasibilityEngine.js:404-430`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L404-L430), which also rejected `Mixed Use` with `100% / 0%` with HTTP `400`.

---

## 2. Dependency Isolation & Files Changed

### A. Lobby & Mixed-Use Validation Isolation
- **[`client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx):**
  - Added `options.skipMixedAllocCheck` to `validateAreaDraftClient()`.
  - In `handleUpdateStatement()`, `touchesAllocation` is `true` only when `building_use`, `primary_fsi_residential_pct`, `primary_fsi_commercial_pct`, or `is_mixed_alloc_edit` is modified. Non-allocation edits (such as `lobby_area_pct`) bypass the Mixed-Use `> 0%` check during draft preview, while `handleSaveAll()` still runs full validation.
  - `executePreview()` passes `skipMixedAllocValidation: true` when `touchesAllocation` is `false`.
- **[`client/src/components/projects/feasibility/AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L449-L469):**
  - Added inline validation message directly beneath the Residential % / Commercial % inputs when `building_use === 'Mixed Use'` has `0%` or totals `≠ 100%`, without blocking unrelated lobby edits or auto-reclassifying the project.
- **[`server/services/feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L356-L405) & [`server/routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L350-L353):**
  - `validateAreaStatementInputs(statement, floors, { skipMixedAllocValidation })` allows `POST /preview` to compute lobby updates on legacy `100/0` Mixed-Use records when `skipMixedAllocValidation: true` is passed.
  - `PUT /area` (save/persistence) continues calling `validateAreaStatementInputs(candidate)` **without** any skip, preserving strict backend Mixed-Use validation.

### B. Bidirectional Sq. Mtr. / Sq. Ft. Plot Area Converter
- **[`client/src/utils/feasibilityCalculations.js`](file:///d:/Freelance/ds16-v1/client/src/utils/feasibilityCalculations.js):**
  - Centralized `sqmToSqft`, `sqftToSqm`, `formatConverterArea`, and `parseStrictAreaInput` using the single `SQM_TO_SQFT = 10.7639104167` constant.
- **[`client/src/components/projects/feasibility/BidirectionalPlotAreaInput.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/BidirectionalPlotAreaInput.jsx):**
  - Reusable, responsive (`grid-cols-1 sm:grid-cols-2`) synchronized Sq. Mtr. and Sq. Ft. inputs with single internal state, strict numeric validation, empty vs zero preservation, and no infinite update loops.
- **Applied Across All Plot Area Forms:**
  - [`client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx) (Edit Project Plot Area modal)
  - [`client/src/pages/ProjectDetail.jsx`](file:///d:/Freelance/ds16-v1/client/src/pages/ProjectDetail.jsx) (Edit Project Plot Area modal)
  - [`client/src/pages/ProjectsPage.jsx`](file:///d:/Freelance/ds16-v1/client/src/pages/ProjectsPage.jsx) (Create Project modal)
- **[`server/routes/projects.js`](file:///d:/Freelance/ds16-v1/server/routes/projects.js#L178-L265):**
  - `PATCH /api/projects/:id` accepts canonical `plot_area_sqm` (and remains backward-compatible with `area_sq_ft`), persisting `project_area_statements.plot_area_sqm` (`NUMERIC(14,4)`) and deriving `projects.area_sq_ft` to 4 decimals (`SQM_TO_SQFT`) to eliminate round-trip drift.

---

## 3. Test Results

- **New Regression Suite ([`server/tests/plotAreaConverterAndLobbyIsolation.test.js`](file:///d:/Freelance/ds16-v1/server/tests/plotAreaConverterAndLobbyIsolation.test.js)):** Covers bidirectional conversion (`25,000 Sq. Ft. = 2,322.5760 Sq. Mtr.`), repeated switching precision, empty/zero/negative/malformed validation, canonical DB persistence & reload, Mixed-Use `100/0` lobby preview isolation, strict save validation, `60/40` & `80/20` Mixed-Use, and manual lobby override/reset.
- **All 15 Feasibility Jest Suites + Client Production Build:** Executed and verified after final edits.

---

## 4. Remaining Issues

- None within the scope of these two tasks. Production deployment remains unauthorized pending separate approval.
