# DS16 — Post-Implementation Integration & Data Safety Verification

**Document ID:** `docs/feasibility-rebuild/70_combined_update_integration_and_safety_audit.md`  
**Date:** 2026-12-04  
**Mode:** Strictly Read-Only Audit (no source code, database records, migrations, exports, or configuration modified)  
**Production Deployment:** Not Authorized  
**Final Verdict:** **CONDITIONAL PASS**  

---

## 1. Executive Summary

An independent read-only integration and data safety audit was conducted across all recent DS16 feasibility commits (`127e22f`, `da3a232`) and current unstaged working-tree updates (Bidirectional Plot Area Converter, Lobby vs Mixed-Use Validation Isolation, Default Cost-A/Cost-B Rates Migration `049`, and Independently Editable Residential & Commercial Proposed Ancillary Areas).

- **Full Backend Jest Suite (`npx jest --runInBand --no-coverage --silent`):** **40 of 43 suites passed, 452 of 455 tests passed** (`43.211s`).
  - **1 new regression (`tests/businessRuleCorrections.test.js:109`):** Error-message wording change in [`feasibilityEngine.js:573`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L573) (`exceeds Permissible...` vs expected `/exceed Permissible/i`).
  - **2 pre-existing non-feasibility failures:** `tests/tasks.test.js:169` and `tests/phase5ValidationAndAggregates.test.js:62` (root-caused below).
- **Client Production Build (`npm run build`):** **PASS** (`✓ built in 9.87s`, `2,975` modules). *(Note: `client/package.json` has no automated unit test script; `lint` and `build` only.)*
- **All New & Targeted Feasibility Suites:** `independentProposedAncillary.test.js`, `costNormsDefaultRates.test.js`, `plotAreaConverterAndLobbyIsolation.test.js`, `fourFeasibilityDefectsFix.test.js`, `multiPlotRedevelopment.test.js`, `feasibilityPdfExcelReconciliation.test.js`, `formulaRobustnessAndInvariants.test.js`, `scopeCorrectionRebuild.test.js`, `businessRuleCorrectionsPhase2.test.js`, `parkingOnlyFloorPlineExclusion.test.js`, `projectPlotAreaReconciliation.test.js`, `finalCalculationLogicVerification.test.js`, `criticalAreaCorrection.test.js`, `statutoryOverridesAndPlotRemoval.test.js`, `dynamicBuildingGenerator.test.js`, `equalPlineDistribution.test.js`, `timelineAndFeasibility.test.js` — **ALL PASSED**.

---

## 2. Git Inventory & Data Safety

### Recent Committed Changes (`5c06e06..HEAD`)
- `127e22f` (`area`), `da3a232` (`projects`):
  - Modified: `client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`, `client/src/components/projects/feasibility/AreaStatementForm.jsx`, `client/src/pages/ProjectDetail.jsx`, `client/src/pages/ProjectsPage.jsx`, `client/src/utils/feasibilityCalculations.js`, `server/routes/feasibility.js`, `server/routes/projects.js`, `server/services/feasibilityEngine.js`.
  - Added: `client/src/components/projects/feasibility/BidirectionalPlotAreaInput.jsx`, `server/tests/plotAreaConverterAndLobbyIsolation.test.js`, `docs/feasibility-rebuild/66_post_update_robustness_safety_audit.md`, `docs/feasibility-rebuild/67_lobby_and_mixed_use_validation_isolation.md`.

### Current Unstaged Working-Tree Changes
- **Modified (4 files, `+161 / -117` lines):**
  - [`client/src/components/projects/feasibility/AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx)
  - [`client/src/components/projects/feasibility/FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx)
  - [`server/services/feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js)
  - [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js)
- **Untracked Files (7 items):**
  - Migrations: `server/db/migrations/049_cost_norms_default_rates.sql`, `server/db/migrations/down/049_cost_norms_default_rates.down.sql`
  - Tests: `server/tests/costNormsDefaultRates.test.js`, `server/tests/independentProposedAncillary.test.js`
  - Docs: `docs/feasibility-rebuild/68_cost_norms_default_rates_correction.md`, `docs/feasibility-rebuild/69_independent_proposed_ancillary_area_correction.md`
  - **Temporary Local Artifact (DO NOT COMMIT):** `~$( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx` (`165` bytes, `Hidden, Archive`, Microsoft Excel owner lock file created `2026-12-04 14:59:29`). Left untouched during this read-only audit.

---

## 3. Feature & Formula Verification

### A. Independently Editable Proposed Ancillary Areas
- **UI & Input Behaviour ([`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx)):**
  - Both Residential and Commercial Proposed Ancillary inputs are editable whenever `canEdit` is true (in both Table B and the Proposed Ancillary Area Table).
  - `AreaUnitInput` supports `nullable={true}`: clearing to `''` resets to `null` (suggested), while `0` persists explicit zero.
  - Switching `building_use` no longer silently wipes `proposed_residential_ancillary_sqm` or `proposed_commercial_ancillary_sqm`.
  - Negative balances (`Max Permissible − Proposed`) are displayed unclamped with `Exceeds by <amount>` status badges without overwriting user input.
- **Permissible & Validation ([`feasibilityEngine.js:550-582`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L550-L582)):**
  - Residential cap = `Residential Primary FSI × 60%`; Commercial cap = `Commercial Primary FSI × 80%`.
  - Independent cap checks prevent unused Residential capacity from compensating for Commercial excess (and vice versa).
  - Upstream Plot Area / FSI changes update suggested and permissible values while preserving manual overrides.
- **Floor-Wise Reconciliation & Parking Exclusion:**
  - Parking-only floors strictly contribute `0` ancillary; Commercial and Residential floors reconcile with their respective proposed totals (`independentProposedAncillary.test.js` verified).

### B. Cost Norms Migration 049
- **Schema Check (Read-Only `information_schema.columns`):**
  - `project_financial_viabilities.estimated_cost_a_rate` default = `15000.00`
  - `project_financial_viabilities.estimated_cost_b_rate` default = `26620.00`
- **Data Safety:** `049_cost_norms_default_rates.sql` only alters column `DEFAULT` values for new rows; zero existing rows modified. `049_cost_norms_default_rates.down.sql` restores `DEFAULT 0.00` without touching saved data.
- **UI & Export:** `FinancialViabilityForm.jsx` uses `??` nullish coalescing (preserving explicit `0`), and `feasibilityExportService.js:496-497` falls back to `financialMetrics.estimatedCostARate ?? 15000` / `26620` instead of `0`.

### C. Concurrent Changes (Plot Area Converter, Lobby/Mixed-Use Isolation, Ground Floor Stilt)
- **Bidirectional Plot Area Converter:** `BidirectionalPlotAreaInput.jsx` uses the single `SQM_TO_SQFT = 10.7639104167` constant from `feasibilityCalculations.js`; `PATCH /api/projects/:id` persists canonical `plot_area_sqm` (`NUMERIC(14,4)`) and derives `area_sq_ft` to 4 decimals without round-trip drift.
- **Lobby & Mixed-Use Isolation:** Non-allocation edits (`lobby_area_pct`) bypass the Mixed-Use `> 0%` check in draft preview (`skipMixedAllocValidation: true`), while allocation edits and `PUT /area` saves continue enforcing strict Mixed-Use rules.
- **Exports (`feasibilityReportModel.js` & `feasibilityExportService.js`):** Verified parity across Proposed Res/Comm Ancillary, Permissible Ancillary, Cost-A/B, Plot Area, Lobby, TDR, Ground-floor parking, and Multi-plot Liaisoning Cost (`NULL` vs `0`).

---

## 4. Detailed Findings & Failing Test Investigation

| Severity | Finding | Evidence / Root Cause |
|---|---|---|
| **MEDIUM** | **Regression in `tests/businessRuleCorrections.test.js:109`** | [`feasibilityEngine.js:573,579`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L573-L579) changed `"cannot exceed Permissible ..."` to `"exceeds Permissible ... by ..."`, breaking the existing assertion `/exceed Permissible Residential Ancillary/i` (missing `s`). Fix: restore `"cannot exceed Permissible ... (exceeded by X sq m)"`. |
| **HIGH (Carryover from Audit 66)** | **Stale `usage_type = 'Parking'` on Ground Floor Parking → Habitable switch** | [`buildingHierarchyService.js:179`](file:///d:/Freelance/ds16-v1/server/services/buildingHierarchyService.js#L179) uses `usage_type = COALESCE(usage_type, $4)` and does not reset `height_meters` / `no_of_units` when switching Ground Floor from `stilt` to `commercial_shops` / `residential`. |
| **LOW (Pre-existing)** | **`tests/tasks.test.js:169` failure** | [`accessControl.js:59`](file:///d:/Freelance/ds16-v1/server/middleware/accessControl.js#L59) intercepts `PATCH /api/tasks/:taskId` for unassigned users (`"Access denied: you are not assigned to this task or its project"`) before the route handler's `"Only task creator or Admin can modify task details"`. |
| **LOW (Pre-existing)** | **`tests/phase5ValidationAndAggregates.test.js:62` failure** | [`validate.js:14`](file:///d:/Freelance/ds16-v1/server/middleware/validate.js#L14) enforces Zod unless `ENFORCE_REQUEST_VALIDATION === 'false'`, whereas the test deletes the env var expecting log-only mode (`"Validation failed"` vs `"project_id and title are required"`). |
| **LOW (Hygiene)** | **Untracked Excel lock file in repo root** | `~$( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx` (`165` bytes, `Hidden`) is a temporary Excel lock file; must not be staged or committed. |

---

## 5. Final Verdict & Pre-Commit Checklist

**Verdict: CONDITIONAL PASS**  
Before committing or deploying to production:
1. Update [`feasibilityEngine.js:573,579`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L573-L579) to `"cannot exceed Permissible ... (exceeded by ...)"` and re-run `businessRuleCorrections.test.js` + `independentProposedAncillary.test.js` so **all** feasibility suites pass (`41/43` or `43/43` if pre-existing non-feasibility tests are also aligned).
2. Remediate the carryover `buildingHierarchyService.js` Ground Floor `usage_type` transition bug from Audit 66.
3. Close Excel / exclude `~$( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx` before `git add`.
