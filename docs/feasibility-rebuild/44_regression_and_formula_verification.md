# DS16 — Regression Protection & Formula Verification Report

**Document ID:** `docs/feasibility-rebuild/44_regression_and_formula_verification.md`  
**Audit Date:** 2026-12-01  
**Scope:** Automated Test Execution Results, Section 8 Coverage Matrix, and Regression Gaps  

---

## 1. Observed Automated Test Execution Results

Executed command in `server/`:
```powershell
npx jest --runInBand tests/criticalAreaCorrection.test.js tests/equalPlineDistribution.test.js tests/feasibilityCalculationsParity.test.js tests/finalCalculationLogicVerification.test.js tests/manewadaBenchmark.test.js tests/parkingOnlyFloorPlineExclusion.test.js tests/phase5ValidationAndAggregates.test.js tests/projectPlotAreaReconciliation.test.js tests/remediationDefects.test.js tests/scopeCorrectionRebuild.test.js tests/statutoryOverridesAndPlotRemoval.test.js tests/tdrSplitAndOverrides.test.js tests/timelineAndFeasibility.test.js
```

**Observed Summary:**
- **Test Suites:** 11 passed, 2 failed, 13 total
- **Tests:** 182 passed, 2 failed, 184 total
- **All 11 dedicated Feasibility suites PASSED (100%).**

### Suite-by-Suite Breakdown
| Test Suite | Status | Scope Covered |
|---|---|---|
| `tests/criticalAreaCorrection.test.js` | **PASS** | Net Plotable Area, Paid FSI non-auto-consumption, 5-tier TDR 50/50 split & 9m heal, Gunthewari preservation, Mixed-Use 60/40 ancillary, Floor P-Line 6-col unit math, Balance ±0.05 tolerance, API & Excel/PDF export |
| `tests/equalPlineDistribution.test.js` | **PASS** | Building hierarchy generation, equal P-Line distribution with cent reconciliation, floor P-Line overrides & inconsistency flagging, zero-unit floor safety, Row H override |
| `tests/feasibilityCalculationsParity.test.js` | **PASS** | Backend vs frontend utility parity (`SQM_TO_SQFT`, `ROAD_WIDTH_*`, `isParkingOnlyFloor`, `deriveTdrSplit`) |
| `tests/finalCalculationLogicVerification.test.js` | **PASS** | End-to-end calculation logic verification across Area Statement, Financial Viability, and Excel/PDF exports |
| `tests/manewadaBenchmark.test.js` | **PASS** | Real-world Manewada benchmark workbook verification |
| `tests/parkingOnlyFloorPlineExclusion.test.js` | **PASS** | Parking-only floor exclusion (`P-Line=0`, `Lobby=0`, `Units=0`), rejection of non-zero P-Line/overrides on parking floors, Excel/PDF export verification |
| `tests/projectPlotAreaReconciliation.test.js` | **PASS** | Single source of truth `projects.area_sq_ft` → `plot_area_sqm`, historical snapshot preservation |
| `tests/remediationDefects.test.js` | **PASS** | Explicit `0` preservation, Cost B decoupling, snapshots, statutory overrides |
| `tests/scopeCorrectionRebuild.test.js` | **PASS** | Scope-corrected API routes (`GET`, `PUT /area`, `409` optimistic locking, `PUT /financial`, `salable-units`, `reconcile-floors`, `floors/batch`, Excel/PDF exports) |
| `tests/statutoryOverridesAndPlotRemoval.test.js` | **PASS** | Cost of Plot lump-sum & toggle, TDR Loading 3%, Heritage 2% of effective Dev Charges, `has_basis_drift`, `LABOUR_WELFARE_PARKING` manual input |
| `tests/tdrSplitAndOverrides.test.js` | **PASS** | 50/50 TDR split across 9m–24m (24m = `1.10`), Regular TDR override & Slum remainder, rejection of invalid bounds, Section B/D/E/F/G/H overrides |
| `tests/phase5ValidationAndAggregates.test.js` | **FAIL** *(Non-Feasibility)* | Failed in `TaskCreate` log-only Zod validation test (`Expected: "project_id and title are required"`, `Received: "Validation failed"`) |
| `tests/timelineAndFeasibility.test.js` | **FAIL** *(Timeline section)* | Failed in Timeline reactive trigger (`Expected: "2027-04-11"`, `Received: "2027-01-29"`), not in Feasibility calculations |

---

## 2. Section 8 Regression Coverage Audit

| Section 8 Scenario | Current Coverage | Status | Gaps / Required Additions (Post-Approval) |
|---|---|---|---|
| Normal values | `manewadaBenchmark.test.js`, `finalCalculationLogicVerification.test.js` | **PASS** | — |
| Boundary values | `criticalAreaCorrection.test.js`, `tdrSplitAndOverrides.test.js` | **PASS** | — |
| Explicit zero (`0`) | `remediationDefects.test.js`, `tdrSplitAndOverrides.test.js` | **PASS** | Add test for `basement_area_sqm = 0` when legacy `cost_of_basement > 0` in DB |
| Null values | `remediationDefects.test.js`, `criticalAreaCorrection.test.js` | **PASS** | — |
| Invalid negative inputs | `criticalAreaCorrection.test.js`, `tdrSplitAndOverrides.test.js` | **PASS** | — |
| Values exceeding permissible limits | `criticalAreaCorrection.test.js`, `tdrSplitAndOverrides.test.js` | **PASS** | — |
| Mixed-use allocations | `criticalAreaCorrection.test.js` | **PASS** | Add test for independent Proposed Residential/Commercial Ancillary editing once §4.4 is implemented |
| Regular and Gunthewari TDR | `criticalAreaCorrection.test.js`, `tdrSplitAndOverrides.test.js` | **PASS** | — |
| Road-width changes | `criticalAreaCorrection.test.js` | **PASS** | — |
| Overrides & Reset to calculated | `statutoryOverridesAndPlotRemoval.test.js`, `tdrSplitAndOverrides.test.js`, `equalPlineDistribution.test.js` | **PASS** | Add test asserting `F19` formula in Excel matches `is_proposed_pline_overridden` |
| Parking-only floors | `parkingOnlyFloorPlineExclusion.test.js` | **PASS** | — |
| Multiple floor configurations | `equalPlineDistribution.test.js` | **PASS** | — |
| Unit counts (`0`, integer, multi-floor) | `criticalAreaCorrection.test.js`, `equalPlineDistribution.test.js` | **PASS** | — |
| Cost inclusion/exclusion (Plot, Statutory) | `statutoryOverridesAndPlotRemoval.test.js` | **PASS** | — |
| Owner inventory allocation | `scopeCorrectionRebuild.test.js`, `finalCalculationLogicVerification.test.js` | **PASS** | — |
| Save and reload | `scopeCorrectionRebuild.test.js` | **PASS** | Add test verifying `handleSaveAll` version resilience if `PUT /financial` fails |
| Excel export | `criticalAreaCorrection.test.js`, `scopeCorrectionRebuild.test.js` | **PARTIAL** | Add assertions for Row H override `F19`, `ROUND(D{r}*G{r},2)` in Receipts `H{r}`, `printArea`, and **ROI exclusion** |
| PDF export | `criticalAreaCorrection.test.js`, `scopeCorrectionRebuild.test.js` | **PARTIAL** | Existing tests only check HTTP 200 & `%PDF` magic bytes; add page-count & orientation assertions (no trailing blank pages, Portrait preserved, **ROI exclusion**) |
| Snapshot versioning (§10) | `remediationDefects.test.js` | **MISSING** | Add tests asserting `engine_version`, `business_rule_version`, and `config_version` on saved snapshots |
| ROI Prohibition (§4.11) | *(None — `scopeCorrectionRebuild.test.js` asserts `roiPct`)* | **CONFLICT** | Update tests to verify ROI is NOT calculated/rendered/exported until denominator is approved |
