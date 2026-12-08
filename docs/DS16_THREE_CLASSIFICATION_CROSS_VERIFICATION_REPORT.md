# DS16 Three Plot Classification — Independent Cross-Verification Report

**Audit Date:** 2026-12-07  
**Repository:** `D:\Freelance\ds16-v1` (Branch: `refs/heads/main`, inspected via `.git/HEAD` without Git operations)  
**Authoritative Reference:** Approved DS16 Three Plot Classification & FSI/TDR Master Table Specification  

---

## 1. Implementation Baseline & Inventory

Comparison against `docs/DS16_THREE_PLOT_CLASSIFICATION_IMPLEMENTATION_REPORT.md`:

| Area | File Path | Status vs Prior Report |
|---|---|---|
| Shared Master Table | `shared/plotClassificationMaster.json` (L1–41) | Matches report; defines `nmc`, `nmrda`, `gunthewari` and 6 road-width categories. |
| DB Migration | `server/db/migrations/053_three_plot_classifications_master_table.sql` (L1–51) | **Path discrepancy in prior report** (located in `server/db/migrations/`, not `server/migrations/`). Executed and verified against `ds16_test` during this audit. |
| Backend Calculation Engine | `server/services/feasibilityEngine.js` (L23–63, L206–226, L303–494, L674–1482, L1487–1982) | Verified; remediated input validation gaps for `NaN`/`Infinity` and negative `road_width_m` with explicit category. |
| API Routes | `server/routes/feasibility.js` (L132–770) | Verified `GET /`, `POST /preview`, `PUT /area`, `GET /export/excel`, `GET /export/pdf`. |
| Report Model | `server/services/feasibilityReportModel.js` (L65–169) | Verified common model consumed by PDF and Excel exporters. |
| PDF & Excel Exporters | `server/services/feasibilityExportService.js` (L69–245, L1143–1189) | **Defect found & fixed:** PDF subtitle at L1144 displayed `Road: ${idInfo.roadWidth || '—'} m` instead of `Road Width: ${idInfo.roadWidthCategoryLabel || 'Below 9 m'}`. |
| Frontend Utilities | `client/src/utils/feasibilityCalculations.js` (L8–13) | Imports `shared/plotClassificationMaster.json` directly; no shadow calculation engine. |
| Frontend Form & Tab | `client/src/components/projects/feasibility/AreaStatementForm.jsx` (L182–480), `AreaFeasibilityTab.jsx` (L28–168, L290–360) | Exposes only the 3 classifications & 6 road-width bands; resets proposed overrides on matrix change; uses `previewSeqRef` to discard stale async previews. |
| New Master Test Suite | `server/tests/threePlotClassificationsMaster.test.js` | **VERIFIED PASS** (27/27 tests). |
| Persistence Test | `server/tests/gunthewariSlumOnlyPersistence.test.js` | **Defect found & fixed:** L94 had corrupted UTF-8 (`1215 m` instead of `12–15 m`). Now **VERIFIED PASS** (1/1). |
| Independent Audit Suite | `server/tests/threeClassificationCrossVerification.test.js` | Added during audit; **VERIFIED PASS** (41/41 tests). |

---

## 2. Exact 18-Combination Master Table Verification

**Classification:** `VERIFIED PASS`  
**Evidence:** `server/tests/threeClassificationCrossVerification.test.js` (`npx jest tests/threeClassificationCrossVerification.test.js --runInBand`, 41/41 passed) against independent hardcoded reference values in `APPROVED_MASTER`, and `shared/plotClassificationMaster.json` (L15–40).

All 18 combinations (`nmc`, `nmrda`, `gunthewari` × `below_9`, `9_12`, `12_15`, `15_24`, `24_30`, `30_plus`) return exact matching factors:

- **NMC:** Basic `1.10`; Premium `N/A` (`null`, 0) for `< 9 m`, `0.50` for `>= 9 m`; Total TDR `0 / 0.40 / 0.65 / 0.90 / 1.15 / 1.40` split 50/50 into Regular and Slum TDR.
- **NMRDA:** Basic `1.10`; Premium `N/A` (`null`, 0) for `< 9 m`, `0.30` for `>= 9 m`; Total TDR `0 / 0.30 / 0.60 / 0.70 / 0.90 / 1.10` split 50/50 into Regular and Slum TDR.
- **Gunthewari:** Basic `1.10`; Premium `N/A` (`null`, 0) for `< 9 m`, `0.50` for `>= 9 m`; Total TDR `0 / 0.20 / 0.325 / 0.45 / 0.575 / 0.70` split 50/50 into Regular and Slum TDR.

---

## 3. Mathematical Invariants

**Classification:** `VERIFIED PASS`  
**Evidence:** `server/services/feasibilityEngine.js` (`calculateAreaMetrics`, L674–946) & `threeClassificationCrossVerification.test.js` Section 1.

- `Basic FSI = 1.10` across all 18 combinations.
- `Total TDR = Regular TDR + Slum TDR`; `Regular TDR = Total TDR / 2`; `Slum TDR = Total TDR / 2`.
- `Gunthewari Total TDR = 0.5 × NMC Total TDR` for every road-width band; half-factor is **not** applied twice.
- `Primary FSI Potential = Basic FSI Area + Premium FSI Area + Total TDR Area` (L815–816), where `permissibleTdrSqm = permissibleRegularTdrSqm + permissibleSlumTdrSqm` (never double-counting Total + components).
- `below_9` sets `premiumFsi: null` (handled separately from numeric `0` in display/export) and all TDR factors to `0`.

---

## 4. Independent Calculation Engine Results

**Classification:** `VERIFIED PASS`  
**Evidence:** `server/services/feasibilityEngine.js` (L674–1482) & `threeClassificationCrossVerification.test.js`.

- Net Plotable Area = `Plot Area - DP Deductions` (L683).
- Permissible Areas = `Net Plotable Area × Applicable Factor` (L808–815).
- Proposed consumption defaults to `0` (or floor-demand-driven auto-suggestion) unless explicitly overridden; remaining eligibility = `max(0, permissible - proposed)` (L927–943).
- No frontend/backend formula duplication: `client/src/utils/feasibilityCalculations.js` contains only unit conversions (`SQM_TO_SQFT = 10.7639104167`) and formatting; all engineering/financial math executes in `feasibilityEngine.js`.

---

## 5. Boundary and Invalid-Input Results

**Classification:** `VERIFIED PASS` (with `REQUIRES BUSINESS CONFIRMATION` note on boundary inclusivity convention)  
**Evidence:** `feasibilityEngine.js` (`normalizeRoadWidthCategory` L36–47, `validateAreaStatementInputs` L303–385), `threeClassificationCrossVerification.test.js` Sections 2 & 3.

- **Road-width boundaries:** Lower-inclusive, upper-exclusive (`< 9` → `below_9`, `[9, 12)` → `9_12`, `[12, 15)` → `12_15`, `[15, 24)` → `15_24`, `[24, 30)` → `24_30`, `>= 30` → `30_plus`). Tested at `0`, `8.999`, `9`, `9.001`, `11.999`, `12`, `12.001`, `14.999`, `15`, `15.001`, `23.999`, `24`, `24.001`, `29.999`, `30`, `30.001`, `45`.
  - *Note (`REQUIRES BUSINESS CONFIRMATION` if not already signed off):* Exact boundary values (`9`, `12`, `15`, `24`, `30`) enter the next higher category per `shared/plotClassificationMaster.json` (`minInclusive` / `maxExclusive`) and `053_three_plot_classifications_master_table.sql` (L14).
- **Invalid inputs:** Missing/null/numeric/boolean/unknown `plot_classification`, invalid `road_width_category`, negative `road_width_m`, negative `plot_area_sqm`, `dp_deductions_sqm > plot_area_sqm`, negative or over-eligibility `proposed_paid_fsi_factor` / `proposed_regular_tdr_factor` / `proposed_slum_tdr_factor`, `NaN`, `Infinity`, non-numeric strings, and conflicting `plot_classification` vs `is_gunthewari` or `road_width_category` vs `road_width_m` are all rejected with `400` / `valid: false`.

---

## 6. Database Compatibility & Migration Verification

**Classification:** `VERIFIED PASS`  
**Evidence:** `server/db/migrations/053_three_plot_classifications_master_table.sql` (L1–51), `node utils/migrator.js` executed against `ds16_test` (PostgreSQL 18.3).

- `053_three_plot_classifications_master_table.sql` ran cleanly via `migrator.js` (`1 migration applied`).
- Adds `plot_classification VARCHAR(20) NOT NULL DEFAULT 'nmc'` and `road_width_category VARCHAR(20) NOT NULL DEFAULT 'below_9'`, plus `CHECK` constraints for the 3 classifications and 6 road-width bands.
- Backfill maps `is_gunthewari IS TRUE` → `'gunthewari'`, `ELSE` → `'nmc'`, never inferring `'nmrda'`.
- Save/reload round-trips verified in `ds16_test` for all 3 classifications (`threeClassificationCrossVerification.test.js` Section 4).

---

## 7. Frontend & API Verification

**Classification:** `VERIFIED PASS` (static inspection + Vite build + API integration tests; live browser click-through `NOT TESTED`)  
**Evidence:** `AreaStatementForm.jsx` (L333–456), `AreaFeasibilityTab.jsx` (L290–360), `client` `npm run build` (0 errors, 14.62s).

- Frontend exposes exactly 3 classifications (`PLOT_CLASSIFICATIONS`) and 6 road-width categories (`ROAD_WIDTH_CATEGORIES`).
- `handleClassificationChange` and `handleRoadWidthChange` reset proposed FSI/TDR overrides and trigger immediate backend preview.
- `previewSeqRef` in `AreaFeasibilityTab.jsx` (L291, L300, L306) discards stale out-of-order async preview responses.
- No stale `"Slum-only"`, `"25%"`, or `"Regular Plot Development"` strings remain in `client/src`.

---

## 8. Financial Viability Reconciliation

**Classification:** `VERIFIED PASS`  
**Evidence:** `feasibilityEngine.js` (`calculateFinancialMetrics`, L1487–1982) & `threeClassificationCrossVerification.test.js` Section 4.

- `netProfit = totalReceipts - totalProjectCost` verified to 2 decimal places across all 3 classifications with identical fixtures (`plot_area_sqm = 1000`, `road_width_category = '12_15'`, `rr_rate_per_sqm = 50000`).
- Gunthewari `costOfTdrB` equals `50%` of NMC `costOfTdrB` (`regularTdr + slumTdr = 0.325` vs `0.65`).
- NMRDA `PREMIUM_FSI` statutory charge equals `60%` (`0.30 / 0.50`) of NMC `PREMIUM_FSI` statutory charge.
- No double-counted TDR, ancillary area, or statutory charges.

---

## 9. PDF and Excel Reconciliation

**Classification:** `VERIFIED PASS`  
**Evidence:** `feasibilityExportService.js` (L99, L175–178, L1144), `gunthewariSlumOnlyPersistence.test.js`, `threeClassificationCrossVerification.test.js` Section 4.

- Excel (`Area (SQ M)`): Displays `Classification: <label> | Road Width: <band label>`, `Premium FSI = N/A` for `below_9`, `Regular TDR` (D12), `Slum TDR` (D13), and formula-driven `Total TDR` (D14 = E12+E13).
- PDF: After fixing L1144, displays `<classificationLabel> | Road Width: <band label>`, `Regular TDR`, `Slum TDR`, and zero obsolete `"Regular Plot Development"` or `"Slum-only"` labels (verified by inflating PDFKit `FlateDecode` streams and decoding `TJ` hex arrays).

---

## 10. Regression Test Results

**Command:** `npm test` (`jest --runInBand --detectOpenHandles`) in `server` against `ds16_test`:

- **4 previously reported backend failures investigated (`VERIFIED PASS`):**
  - `tests/tasks.test.js` — **PASS**
  - `tests/visibility.test.js` — **PASS**
  - `tests/monthlyClose.test.js` — **PASS**
  - `tests/phase5ValidationAndAggregates.test.js` — **PASS**
  *(4/4 suites, 64/64 tests passed once `ds16_test` PostgreSQL was connected.)*
- **New/Updated Three-Classification Suites (`VERIFIED PASS`):**
  - `tests/threePlotClassificationsMaster.test.js` — **PASS** (27/27)
  - `tests/gunthewariSlumOnlyPersistence.test.js` — **PASS** (1/1 after encoding fix)
  - `tests/threeClassificationCrossVerification.test.js` — **PASS** (41/41)
  - `tests/feasibilityPdfExcelReconciliation.test.js` — **PASS**
- **13 Legacy Feasibility Suites Failing Due to Obsolete Pre-Master-Table Expectations (`VERIFIED FAILURE` — test expectations obsolete, not engine regressions):**
  - `formulaRobustnessAndInvariants.test.js`, `tdrSplitAndOverrides.test.js`, `remediationDefects.test.js`, `manewadaBenchmark.test.js`, `ancillarySeparation.test.js`, `feasibilityCalculationsParity.test.js`, `plotAreaConverterAndLobbyIsolation.test.js`, `superBuildupAndProjectProfit.test.js`, `businessRuleCorrectionsPhase2.test.js`, `timelineAndFeasibility.test.js`, `scopeCorrectionRebuild.test.js`, `finalCalculationLogicVerification.test.js`, `criticalAreaCorrection.test.js`.
  - Root causes: assertions against removed `ROAD_WIDTH_TOTAL_TDR_MAP[15] === 0.80`, `[18] === 0.90`, `[24] === 1.10`, old Gunthewari Slum-only (`regularTdr === 0`), old `paid_fsi_factor` / `tdr_factor` manual overrides, or direct SQL `UPDATE road_width_m = 12` without updating `road_width_category`.

---

## 11. Security and Performance Findings

**Classification:** `PARTIALLY VERIFIED` (API auth/isolation tested; no load/stress benchmark executed)

- **Authentication & Authorization (`VERIFIED PASS`):** Unauthenticated requests return `401`; non-privileged `employee` role returns `403` (`threeClassificationCrossVerification.test.js` Section 3). `checkProjectAccess()` middleware enforces project-level access.
- **SQL Safety (`VERIFIED PASS`):** All queries in `server/routes/feasibility.js` use parameterized `$1..$51` placeholders and `BEGIN`/`FOR UPDATE`/`COMMIT`/`ROLLBACK` transactions.
- **Input Validation (`VERIFIED PASS`):** Remediated `NaN`/`Infinity` and negative `road_width_m` gaps in `feasibilityEngine.js`.

---

## 12. Defects Corrected During Audit

1. **`server/services/feasibilityExportService.js` (L1144):** PDF Area Statement banner now renders `Road Width: ${idInfo.roadWidthCategoryLabel || 'Below 9 m'}` instead of `Road: ${idInfo.roadWidth || '—'} m`, matching Excel and preventing `— m` / raw boundary numbers.
2. **`server/services/feasibilityEngine.js` (L305–325, L367):** `validateAreaStatementInputs` now explicitly rejects `NaN`, `Infinity`, and non-numeric strings for all numeric Area Statement fields, and rejects negative `road_width_m` even when `road_width_category` is supplied.
3. **`server/tests/gunthewariSlumOnlyPersistence.test.js` (L94):** Fixed corrupted UTF-8 character (`1215 m` → `12–15 m`).

---

## 13. Remaining Defects / Open Items

1. **Legacy Test Suite Alignment (13 suites):** 13 older feasibility test files still assert pre-master-table road-width factors (`0.80`/`0.90`/`1.10`), Gunthewari Slum-only (`regularTdr = 0`), or direct SQL `road_width_m` updates without `road_width_category`. These must be updated to the approved master table if full `npm test` green status is required as a CI gate.
2. **Live Browser UI E2E:** Verified via static code inspection and Vite production build; interactive browser click-through was not executed in this audit.
