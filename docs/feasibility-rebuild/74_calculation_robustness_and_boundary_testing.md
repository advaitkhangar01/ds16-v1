# DS16 — Comprehensive Calculation Robustness, Boundary & Regression Testing

**Document ID:** `docs/feasibility-rebuild/74_calculation_robustness_and_boundary_testing.md`  
**Date:** 2026-12-04  
**Mode:** Strictly Diagnostic & Read-Only (no DS16 formulas, production DB, or source code modified)  
**Production Deployment:** Not Authorized  
**Overall Verdict:** **CONDITIONAL PASS**  

---

## 1. Executive Summary

Following the Excel-to-DS16 reconciliation in Audit 73, a comprehensive, deterministic automated robustness, boundary, interaction, and export-consistency verification was executed against the authoritative DS16 calculation engine.

- **Automated Robustness Runner ([`server/scripts/test-calculation-robustness.js`](file:///d:/Freelance/ds16-v1/server/scripts/test-calculation-robustness.js)):** **64 / 65 PASS, 0 FAIL, 1 BLOCKED, 0 SKIPPED** (`98.46%` pass rate across `65` scenarios; `64 / 64` executable in-scope scenarios passed).
  - **1 BLOCKED (`F-03`):** Automated UDCPR parking-area derivation for `LABOUR_WELFARE_PARKING` (`BLOCKED — BUSINESS RULE CONFIRMATION REQUIRED`; `calculateParkingRequirements()` is excluded from DS16 scope and `LABOUR_WELFARE_PARKING` is a manual admin input).
- **Full Backend Jest Regression Suite:** **42 of 44 suites passed, 454 of 456 tests passed** in `63.162s` (`--runInBand --no-coverage --silent`).
  - **100% of feasibility, timeline, Ground Floor transitions, Cost Norms (`049`), Plot Area converter, Lobby/Mixed-Use isolation, Multi-plot Liaisoning, and Excel/PDF export suites passed.**
  - Only the 2 pre-existing non-feasibility failures (`tests/tasks.test.js:169` and `tests/phase5ValidationAndAggregates.test.js:62`) remain.
- **Client Production Build (`npm run build`):** **PASS** (`✓ built in 19.39s`, `2,975` modules transformed).

---

## 2. Scope, Baseline & Limitations

- **Baseline Workbook:** `( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`  
  **SHA-256:** `3886B938F77A913B4B772395A37C38BA82222DB6706B8B24E9CD4FD6FC0B0D80`
- **Baseline Fixture:** Exact 25 mapped inputs from [`server/scripts/reconcile-excel-ds16.js`](file:///d:/Freelance/ds16-v1/server/scripts/reconcile-excel-ds16.js) (`36/45` direct passes, `9` explained Excel/rule differences, `0` DS16 defects).
- **Limitations:**
  - `calculateParkingRequirements()` returns `{ excludedFromScope: true }`, so automated UDCPR car/scooter/area norms cannot be verified without a confirmed business rule.
  - Frontend (`client/package.json`) has no automated unit test runner (`build` and `lint` only); frontend-backend parity is verified via `buildFeasibilityReportModel()`, `POST /feasibility/preview` integration tests, and Vite production build.

---

## 3. Authoritative Calculation Architecture Inventory

| Calculation ID | Calculation Name | Source File | Function | Units | Coverage Status |
|---|---|---|---|---|---|
| `CALC-01` | Plot Area, DP & Net Plotable Area | `server/services/feasibilityEngine.js` | `calculateAreaMetrics` | sq m / sq ft | Covered |
| `CALC-02` | Basic, Paid & TDR Eligibility / Consumption | `server/services/feasibilityEngine.js` | `calculateAreaMetrics`, `deriveTdrSplit` | FSI / sq m | Covered |
| `CALC-03` | Ancillary Area (60% Res / 80% Comm) | `server/services/feasibilityEngine.js` | `calculateAreaMetrics`, `validateAreaStatementInputs` | sq m | Covered |
| `CALC-04` | Floor Hierarchy & Ground Floor Classification | `server/services/buildingHierarchyService.js` | `generateStandardFloorHierarchy`, `reconcileBuildingFloors` | floors / m | Covered |
| `CALC-05` | Floor-wise P-Line, Lobby & Saleable/Unit | `server/services/feasibilityEngine.js` | `calculateAreaMetrics`, `distributeFsiAndAncillary` | sq m / sq ft | Covered |
| `CALC-06` | Parking Requirements (UDCPR) | `server/services/feasibilityEngine.js` | `calculateParkingRequirements` | excluded | Blocked (Out of Scope) |
| `CALC-07` | Cost Norms (Cost-A / Cost-B) | `server/services/feasibilityEngine.js` | `calculateFinancialMetrics` | INR / sq m | Covered |
| `CALC-08` | Statutory Charges (14 items + caps) | `server/services/feasibilityEngine.js` | `calculateFinancialMetrics` | INR | Covered |
| `CALC-09` | Development Costs (H, D, Infra, E, F, G) & Section C | `server/services/feasibilityEngine.js` | `calculateFinancialMetrics` | INR | Covered |
| `CALC-10` | Receipts, Super Built-up & Landowner Exclusions | `server/services/feasibilityEngine.js` | `calculateFinancialMetrics` | sq ft / INR | Covered |
| `CALC-11` | Multi-Plot Redevelopment & Liaisoning Cost | `server/services/feasibilityEngine.js` | `evaluateRedevelopmentPlots` | INR | Covered |
| `CALC-12` | Report Model, Excel & PDF Exports | `server/services/feasibilityReportModel.js`, `feasibilityExportService.js` | `buildFeasibilityReportModel`, `generateFeasibilityExcelBuffer`, `generateFeasibilityPdfBuffer` | XLSX / PDF | Covered |

**Calculation Coverage:** `11 / 12` calculation domains covered (`91.7%`; `1` domain `CALC-06` explicitly excluded from DS16 scope).

---

## 4. Scenario, Boundary & Interaction Matrix Summary

| Module | Scenarios | Pass | Fail | Blocked | Key Verifications |
|---|---:|---:|---:|---:|---|
| A. Plot Area & DP Deductions | 7 | 7 | 0 | 0 | Baseline `532.2743`, small/large, `DP = Plot`, `DP > Plot` rejected, negative rejected, `0.05 - 0.01 = 0.04` |
| B. FSI & TDR | 5 | 5 | 0 | 0 | `0` TDR (`1.1`), Max Road `24m` (`2.70`), Gunthewari 50% (`0.325`), exceeding rejected, TDR cost (`8,250,000`) |
| C. Floor-Wise Area Statement | 9 | 9 | 0 | 0 | `G+1`..`G+6` Stilt, Ground Commercial (`3.6m`), Ground Residential (`3.0m`), Basement (`0m`) + Upper Parking (`3m`) |
| D. Ancillary Area | 4 | 4 | 0 | 0 | 60% Res (`1350`), 80% Comm (`1800`), no cross-compensation (`60/40`), explicit `0` preserved |
| E. Lobby Area | 3 | 3 | 0 | 0 | `0%` Lobby = full P-Line saleable, `15% → 25%` TDR/FSI isolated, `Lobby > P-Line` rejected |
| F. Parking | 3 | 2 | 0 | 1 | `excludedFromScope` verified, Stacked `10 × 200k = 2M`, **F-03 BLOCKED** (manual `LABOUR_WELFARE_PARKING`) |
| G. Construction & Infra | 3 | 3 | 0 | 0 | 3-floor Infra = `2 × singleSlab × rate`, defaults `15,000`/`26,620`, explicit `0` preserved |
| H. Additional Expenses | 2 | 2 | 0 | 0 | Defaults (`10k+15k+300k+350k`) + `2.5%` Consultants, manual override preserved on cost change |
| I. Statutory Charges | 14 | 14 | 0 | 0 | All 14 charges verified including `₹75,000` Security Deposit cap, `₹50,000` Stacking cap, `₹25,000` Tree cap |
| J. Receipts & Saleable Area | 1 | 1 | 0 | 0 | Res/Comm units with landowner exclusion (`unit_count` total minus `landowner_unit_count`) |
| K. Multi-Plot Redevelopment | 1 | 1 | 0 | 0 | 4 plots, `SUM(Expected Profit) = 4,000,000`, Liaisoning `NULL` vs `0` vs positive |
| Phase D. Input Integrity | 9 | 9 | 0 | 0 | `undefined`, `null`, `""`, `0`, `"0"`, `-5` (rejected), `0.0001`, `1e7`, `10.7639104167` round-trip |
| Phase E. Interactions | 3 | 3 | 0 | 0 | Lobby isolation, Plot+DP+Basic FSI, Cost-A cap threshold interaction |
| Phase G. Export Consistency | 1 | 1 | 0 | 0 | `buildFeasibilityReportModel`, Excel `C8`/`C9`, and PDF `%PDF` buffer parity |
| **TOTAL** | **65** | **64** | **0** | **1** | **64/64 executable scenarios PASS; 1 BLOCKED** |

---

## 5. Persistence, Regression & Export Consistency

- **Persistence & Lifecycle:** Verified via existing isolated PostgreSQL Jest suites (`groundFloorTransitionsAndRemediation.test.js`, `costNormsDefaultRates.test.js`, `independentProposedAncillary.test.js`, `plotAreaConverterAndLobbyIsolation.test.js`, `multiPlotRedevelopment.test.js`, `projectPlotAreaReconciliation.test.js`) — all **PASSED**.
- **Full Backend Jest Suite:** **42 / 44 suites passed (454 / 456 tests)** in `63.162s`.
  - Pre-existing non-feasibility failures unchanged: `tests/tasks.test.js:169` (`accessControl.js:59`) and `tests/phase5ValidationAndAggregates.test.js:62` (`validate.js:14`).
- **Client Production Build:** **PASS** (`✓ built in 19.39s`, `2,975` modules).

---

## 6. Generated Machine-Readable & Human-Readable Reports

- [`server/scripts/test-calculation-robustness.js`](file:///d:/Freelance/ds16-v1/server/scripts/test-calculation-robustness.js)
- [`server/scripts/reports/calculation-robustness-results.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/calculation-robustness-results.json)
- [`server/scripts/reports/calculation-robustness-results.txt`](file:///d:/Freelance/ds16-v1/server/scripts/reports/calculation-robustness-results.txt)
- [`server/scripts/reports/calculation-dependency-matrix.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/calculation-dependency-matrix.json)

---

## 7. Business-Rule Confirmation Register & Final Verdict

- **Open Business-Rule Item (`F-03`):** Confirm whether `LABOUR_WELFARE_PARKING` should remain a manual admin input or derive automatically from a new UDCPR parking-area module (`calculateParkingRequirements()` is currently `excludedFromScope: true`).
- **Final Verdict:** **CONDITIONAL PASS** — Zero calculation defects in DS16's in-scope engine; all 64 executable robustness, boundary, interaction, and export scenarios passed, and all feasibility/timeline Jest suites passed (`454/456` backend tests overall).
