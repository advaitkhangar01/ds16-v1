# DS16 — Comprehensive Post-Update Robustness, Data Integrity & Safety Audit

**Audit ID:** 66  
**Document:** `docs/feasibility-rebuild/66_post_update_robustness_safety_audit.md`  
**Date:** 2026-12-04  
**Mode:** Independent Verification & Adversarial Testing (No application code or database modified)  
**Production Deployment:** Not Authorized  

---

## Executive Summary & Verdict

An independent code, schema, calculation, API security, frontend state, and export integrity audit was conducted on the latest DS16 feasibility updates (commits `a26f0d2` through `5c06e06` on branch `main`).

- **Automated Verification:**
  - **14 of 14 Feasibility Jest Suites passed** (`149 of 149` tests passed in `16.551s` using `--runInBand --no-coverage --silent`).
  - **Client Production Build (`npm run build` in `client/`):** **PASS** (`✓ built in 14.36s`, `2,974` modules transformed).
- **Overall Verdict:** **CONDITIONAL PASS (Remediation Required Before Production Deployment)**  
  Core calculation formulas, Lobby/TDR isolation, Plot Area single-source-of-truth, Permissible/Proposed Ancillary separation, Multi-plot Liaisoning Cost accounting isolation, and Excel/PDF export parity are **mathematically sound and verified**. However, independent adversarial inspection uncovered **1 High-severity functional defect** (stale `usage_type = 'Parking'` when switching Ground Floor from parking to habitable) and **3 Medium/Low-severity API/UI/repo hygiene findings** that should be remediated before controlled production deployment.

---

## 1. Audit Baseline (Git & Scope)

- **Branch:** `main` (clean working tree, up to date with `origin/main`)
- **HEAD Commit SHA:** `5c06e067da0471220baff85ade47898f66b7c68d` (`projects`, 2026-12-04)
- **Previous Major Baseline:** `a26f0d22c8d6268c9b94e15027da8a6d268c8b3f` (`attendance, area and Financial Viability`, 2026-12-02) and `2d06d4f592a171113f9174b7ebda4e6f08dee28b` (`plot`, 2026-12-03).
- **Changed Modules (`a26f0d2..5c06e06`):**
  - **Migrations (Additive + Down):** `046_area_and_financial_viability_corrections.sql`, `047_redevelopment_plots.sql`, `048_redevelopment_plot_liaisoning_cost.sql` (and `down/` scripts).
  - **Backend Services:** `server/services/buildingHierarchyService.js`, `server/services/feasibilityEngine.js`, `server/services/feasibilityExportService.js`, `server/services/feasibilityReportModel.js`.
  - **Backend Routes:** `server/routes/feasibility.js`, `server/routes/projects.js`.
  - **Frontend Components:** `client/src/pages/ProjectDetail.jsx`, `client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`, `client/src/components/projects/feasibility/AreaStatementForm.jsx`, `client/src/components/projects/feasibility/FinancialViabilityForm.jsx`, `client/src/components/projects/feasibility/RedevelopmentStatementSection.jsx`, `client/src/components/projects/timeline/TimelineSetup.jsx`, `client/src/utils/feasibilityCalculations.js`.
  - **Deployment & Docs:** `ecosystem.config.cjs`, `scripts/*.sh`, `docs/deployment/DS16_SAFE_DEPLOYMENT_GUIDE.md`, `docs/feasibility-rebuild/50..65_*.md`.
  - **Unrelated / Hygiene Observation:** Four binary sample/export files (`( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`, `DS16_Feasibility_Akshay_Gulhane_Dabha.xlsx`, `DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf`, `DS16_Feasibility_Report_PLot_No_146__Dabha.pdf`) were committed to the repository root in `2d06d4f`.

---

## 2. Ground Floor Parking — Functional & Structural Safety

### Verified Behaviour
- `generateStandardFloorHierarchy()` ([`buildingHierarchyService.js:25-117`](file:///d:/Freelance/ds16-v1/server/services/buildingHierarchyService.js#L25-L117)) was tested across all configurations:
  - `stilt` / `full_parking` / `parking_and_rooms` + `has_stilt_parking: true` → `Stilt Parking` (`floor_type: 'parking'`, `usage_type: 'Parking'`, `height_meters: 0`, `no_of_units: 0`, `is_habitable: false`).
  - `parking_and_rooms` + `has_stilt_parking: false` → `Ground Floor` (`floor_type: 'habitable'`, `usage_type: 'Residential'`, `height_meters: 3`, `no_of_units: 1`).
  - `commercial_shops` → `Ground Floor` (`floor_type: 'habitable'`, `usage_type: 'Commercial'`, `height_meters: 3.6`, `no_of_units: 1`).
  - `residential` → `Ground Floor` (`floor_type: 'habitable'`, `usage_type: 'Residential'`, `height_meters: 3`, `no_of_units: 1`).
  - `mixed` → `Ground Floor` (`floor_type: 'habitable'`, `usage_type: 'Residential'`, `height_meters: 3`, `no_of_units: 1`).
- In `feasibilityEngine.js`, parking-only floors strictly evaluate to `P-Line = 0`, `Lobby = 0`, `Height = 0` (for ground parking), `Units = 0`, and `area_for_1_unit_raw = null` (`—`).
- In [`timelineGenerator.js:460-990`](file:///d:/Freelance/ds16-v1/server/services/timelineGenerator.js#L460-L990), Ground Floor RCC columns (`RCC:GROUND:COL_*`), First Floor Slab (`RCC:FLOOR_1:SLAB_*`), and the 3rd habitable slab brickwork trigger (`rccSlabConcretingTasks[2]`) remain intact when `has_stilt_parking: true`.

### Findings
- **[HIGH] Finding 2.1 — Stale `usage_type = 'Parking'` when switching Ground Floor from Parking → Habitable:**  
  In [`buildingHierarchyService.js:173-185`](file:///d:/Freelance/ds16-v1/server/services/buildingHierarchyService.js#L173-L185), `reconcileBuildingFloors()` updates `floor_name` and `floor_type`, but executes `usage_type = COALESCE(usage_type, $4)` and does not reset `height_meters` or `no_of_units`.
  - When an existing project switches from `stilt` (`usage_type: 'Parking'`, `height_meters: 0`, `no_of_units: 0`) to `commercial_shops` or `residential`, `project_area_floors` retains `usage_type = 'Parking'`, `height_meters = 0`, and `no_of_units = 0`.
  - Because [`feasibilityEngine.js:326`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L326) checks `if (ftype === 'parking' || utype === 'parking') return true`, `calculateAreaMetrics()` **still classifies the Ground Floor as parking-only** (`P-Line = 0`, `Height = 0`, `Units = 0`). Independently reproduced via read-only simulation (`STALE_GF_AFTER_SWITCH: { is_parking: true, pline: 0, height: 0, units: 0 }`).
  - Conversely, switching from `habitable` → `stilt` leaves stale `usage_type`, `height_meters`, `no_of_units`, `pline_area_sqm`, and `lobby_area_sqm` in the DB (masked to `0` at runtime by `feasibilityEngine.js`).
- **[LOW] Finding 2.2 — `TimelineSetup.jsx` allows `commercial_shops` / `residential` + `has_stilt_parking: true`:**  
  In [`TimelineSetup.jsx:317-318`](file:///d:/Freelance/ds16-v1/client/src/components/projects/timeline/TimelineSetup.jsx#L317-L318), checking "Include Ground Floor Stilt Parking" after selecting `commercial_shops` sets `has_stilt_parking: true` while `ground_floor_config` remains `'commercial_shops'`. `timelineGenerator.js:460` labels the RCC zone `'Ground Floor (Stilt)'`, whereas `buildingHierarchyService.js:32-38` keeps it habitable Commercial (`3.60m`).

---

## 3. Lobby & TDR Calculation Isolation

### Verified Behaviour
- `buildAreaStatementPayload()` in [`AreaFeasibilityTab.jsx:176-222`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L176-L222) is shared by both `executePreview()` and `handleSaveAll()`, stripping manual `total_tdr_factor` / `slum_tdr_factor` / `tdr_factor` when `road_width_m` is set.
- Read-only adversarial testing of `lobby_area_pct` across `0`, `10`, `15`, `20`, `25`, `12.5`, `-1`, and `105` confirmed:
  - `0%` → `totalLobbyAreaSqm = 0`; `10%` → `158.4`; `15%` → `237.6`; `20%` → `316.8`; `25%` → `396`; `12.5%` → `198` (with `Stilt Parking` lobby strictly `0`).
  - `-1%` and `105%` → rejected by `validateAreaStatementInputs()` with `'Lobby Area Percentage must be between 0 and 100.'` (and HTTP `400` in `PUT /area`).
  - Across all valid lobby percentages, `eligibleTdrFactor` (`0.65`), `eligibleRegularTdrFactor` (`0.325`), `eligibleSlumTdrFactor` (`0.325`), `totalProposedTdrFactor` (`0`), `effectiveProposedPaidFsiFactor` (`0`), and `proposedTotalFsi` (`1.1`) remained **100% invariant**.
  - `validateAreaStatementInputs()` continues to enforce genuine TDR bounds (Road-width cap, Gunthewari 50% cap, `Lobby <= P-Line`).

---

## 4. Project Plot Area — Persistence & Dependency Safety

### Verified Behaviour
- `projects.area_sq_ft` is the canonical single source of truth:
  - [`ProjectDetail.jsx:233-247`](file:///d:/Freelance/ds16-v1/client/src/pages/ProjectDetail.jsx#L233-L247) and [`AreaFeasibilityTab.jsx:731-766`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L731-L766) edit Plot Area via `PATCH /api/projects/:id`.
  - [`server/routes/projects.js:189-248`](file:///d:/Freelance/ds16-v1/server/routes/projects.js#L189-L248) rejects non-positive/non-numeric `area_sq_ft` with HTTP `400` and atomically syncs `project_area_statements.plot_area_sqm = ROUND(area_sq_ft / 10.7639104167, 4)` inside a transaction.
  - [`server/routes/feasibility.js:140-149`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L140-L149) (`getRecalculatedFeasibility`) reconciles `plot_area_sqm` from `projects.area_sq_ft` on every load.
  - Dependent metrics (Net Plotable Area, Basic/Paid FSI, TDR, Permissible Ancillary, Cost of Plot) recalculate automatically while manual `proposed_residential_ancillary_sqm` / `proposed_commercial_ancillary_sqm` overrides persist (`hasResAncillaryBasisDrift` / `hasCommAncillaryBasisDrift` flags warn of basis drift without overwriting).

### Findings
- **[LOW] Finding 4.1 — Role mismatch on `PATCH /api/projects/:id` vs `requireFeasibilityEdit`:**  
  [`server/routes/projects.js:170-175`](file:///d:/Freelance/ds16-v1/server/routes/projects.js#L170-L175) restricts `PATCH /api/projects/:id` to `admin`, `design_head`, `project_head`, whereas `requireFeasibilityEdit` in [`server/routes/feasibility.js:46`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L46) also permits `accounts` and `back_office`. In `ProjectDetail.jsx`, `Edit Plot Area` is gated by `isPrivileged`, but in `AreaFeasibilityTab.jsx` if `canEdit` is true for `accounts`/`back_office`, clicking `Edit Plot Area` will return `403`.

---

## 5. Permissible & Proposed Ancillary Area

### Verified Behaviour
- **Permissible Ancillary:** `Residential Primary FSI × 60%` and `Commercial Primary FSI × 80%` (default factors) verified in [`AreaStatementForm.jsx:1077-1117`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L1077-L1117) and `feasibilityEngine.js`.
- **Proposed Ancillary:** Standalone table ([`AreaStatementForm.jsx:1120-1251`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L1120-L1251)) displays Suggested, Editable Proposed, Max Permissible, Balance, and Status (`Valid`, `Override`, `Basis Drift`, `Exceeds Max`).
- **Null vs Zero & Override Persistence:** Verified via `feasibilityEngine.js:1085-1102` and read-only simulation: `0` is preserved as an explicit zero override, `null` falls back to suggested, values exceeding permissible cap trigger HTTP `400` in `validateAreaStatementInputs()`, and upstream Plot Area changes (`1000 → 1500 sq m`) preserve the manual `250 sq m` override while flagging `hasResAncillaryBasisDrift: true`.
- **Floor-wise Reconciliation:** Parking-only floors contribute `0` ancillary; residential/commercial/mixed-use floors reconcile with proposed totals.

---

## 6. Formula Robustness & Numerical Accuracy

- Verified across `formulaRobustnessAndInvariants.test.js`, `finalCalculationLogicVerification.test.js`, and independent read-only checks:
  - Division-by-zero guards (`plotableAreaSqm > 0`, `totalUnitsCount > 0`, `targetPlineVal > 0`) are present.
  - `NULL` vs `0` semantics are explicitly preserved via `parseOptNum()` for ancillary overrides, `expected_profit_salable`, `liaisoning_cost`, and optional financial items.
  - No circular dependencies or double-counting observed in `calculateAreaMetrics()` or `calculateFinancialMetrics()`.

---

## 7. Multi-Plot Redevelopment & Liaisoning Cost

### Verified Behaviour
- Migration `048_redevelopment_plot_liaisoning_cost.sql` adds `liaisoning_cost NUMERIC(16, 2) DEFAULT NULL` with `CHECK (liaisoning_cost IS NULL OR liaisoning_cost >= 0)`.
- `evaluateRedevelopmentPlots()` ([`feasibilityEngine.js:2143-2155`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L2143-L2155)) cleanly distinguishes `unconfigured` (`null`), `explicit_zero` (`0`), and `manual` (`> 0`).
- `liaisoning_cost` does **not** enter Section C (`totalExpensesC`), `totalProjectCost`, `consultantsFees`, `advocate_fees`, `minor_expenses`, or `totalProfitAllPlots` (`SUM(expected_profit_salable)`).
- Appears consistently in UI ([`RedevelopmentStatementSection.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/RedevelopmentStatementSection.jsx)), `feasibilityReportModel.js`, Excel (`REDEVELOPMENT STATEMENT` tab), and PDF (Section 4).

---

## 8. API, Security & Authorization Audit

### Verified Behaviour
- Parameterized SQL queries (`$1, $2, ...`) used throughout `feasibility.js` and `projects.js` (no SQL injection vectors).
- Cross-project `PATCH /redevelopment-plots/:plotId` and `DELETE /redevelopment-plots/:plotId` enforce `WHERE id = $plotId AND project_id = $projectId` (returning `404`).
- `parseNonNegOptMoney()` rejects negative/non-finite monetary inputs with HTTP `400`.

### Findings
- **[MEDIUM] Finding 8.1 — Missing project-access check on `linked_project_id` in Redevelopment Plots:**  
  In [`server/routes/feasibility.js:2709-2717`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L2709-L2717), `GET /redevelopment-plots` returns `availableLinkProjects` across all projects (`WHERE p.id <> $1`) without filtering by user access. Similarly, `POST /redevelopment-plots` (line `2774`) and `PATCH /redevelopment-plots/:plotId` (line `2840`) only check `SELECT id FROM projects WHERE id = $1` for `linked_project_id`, without verifying `checkProjectAccess` on the target linked project.
- **[LOW] Finding 8.2 — Non-numeric `:plotId` or `order_index` causes HTTP `500` instead of `400`:**  
  In [`server/routes/feasibility.js:2813`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L2813), `2860`, and `2899`, `parseInt(req.params.plotId, 10)` and `parseInt(req.body.order_index, 10)` are not guarded against `NaN`, which passes `NaN` to PostgreSQL and triggers a `500` error instead of `400 Bad Request`.

---

## 9. Database & Migration Safety

- Migrations `046`, `047`, and `048` are strictly additive and backward-compatible (`ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `CREATE UNIQUE INDEX IF NOT EXISTS`), with matching `down/` rollback scripts.
- Existing records are preserved (`NULL` defaults for new optional fields; `046` backfills `cost_of_plot_rate_per_sqm` only where `NULL`/`0` and `cost_of_plot > 0`).
- Unique partial indexes `uq_redev_plots_active_identifier` and `uq_redev_plots_single_parent_source` prevent duplicate active plot identifiers and duplicate parent-project cost attribution.

---

## 10. Frontend State, Persistence & Export Integrity

- **Frontend State:** `AreaFeasibilityTab.jsx` uses `draftRef.current` + `previewSeqRef.current` sequence guards to prevent stale async preview responses from overwriting newer edits, and optimistic locking (`expected_version`) on save.
- **Responsive Layout:** Tables use `overflow-x-auto` containers; modals and drawers (`RedevelopmentStatementSection.jsx`, `AreaStatementForm.jsx`) remain accessible across viewport sizes.
- **Export Integrity:** Both Excel (`feasibilityExportService.js`) and PDF consume the single authoritative `feasibilityReportModel.js`, preserving `Not Entered` (`unconfigured`), `Unattributed`, `Unresolved`, and `₹0.00` (`explicit_zero`) without independent formula reimplementation.

---

## 11. Recommended Remediation Actions (Prioritized)

1. **[HIGH]** Fix `reconcileBuildingFloors()` in [`server/services/buildingHierarchyService.js:173-185`](file:///d:/Freelance/ds16-v1/server/services/buildingHierarchyService.js#L173-L185) so that when `ground_floor` changes between `parking` and `habitable`, `usage_type`, `height_meters`, and `no_of_units` are updated to match the new canonical classification (and cleared/reset appropriately when switching to `parking`).
2. **[MEDIUM]** Add user project-access validation for `linked_project_id` and `availableLinkProjects` in [`server/routes/feasibility.js:2709-2845`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L2709-L2845) (unless intentionally global for privileged roles, in which case document explicitly).
3. **[LOW]** Validate `Number.isInteger(plotId) && plotId > 0` and `order_index` in `redevelopment-plots` routes to return HTTP `400` on malformed IDs.
4. **[LOW]** Align `TimelineSetup.jsx` checkbox state when `ground_floor_config` is `commercial_shops` or `residential` so `has_stilt_parking` cannot conflict with a habitable ground config, and align `Edit Plot Area` visibility/permissions for `accounts`/`back_office` roles.
5. **[LOW]** Remove the four sample binary `.xlsx`/`.pdf` files committed at the repository root in `2d06d4f`.
