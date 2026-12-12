# DS16 — Phase 3 & 6: Excel Golden-Master Test Report

**Source Workbook:** `Sample Financial Viability Asolkar Sir.xlsx`  
**Reference Engine:** Microsoft Excel 16.0 COM (`CalculateFullRebuild()` / `CalculateFull()`)  
**Fixtures Directory:** `server/tests/fixtures/excel-golden-master/`  
**Test Suite:** `server/tests/excelGoldenMaster.test.js`

---

## 1. Golden-Master Fixtures Generated from Excel COM

| Fixture | Scenario | Plot Area | Key Excel Verified Outputs |
|---|---|---|---|
| `01_asolkar_baseline.json` | Asolkar Plot 82 Baseline | `270 m²` | Prop P-Line `926.64 m²`, Cost A `13,899,600`, Cost B `24,667,156.80`, Cat A `3,227,294.18`, Cat B `1,969,897.05`, Cat C `925,000`, Cat D `18,532,800`, Cat F `1,080,000`, Cat G `2,000,000`, Cat H `13,500,000`, Total Cost `41,234,991.23` (with capped SecDep `75k` & Stacking `50k`) |
| `02_large_plot_caps_hit.json` | Large Plot (Caps Hit) | `1500 m²` | SecDep capped `75,000`, Stacking capped `50,000`, Tree Plantation capped `25,000` |
| `03_small_plot_below_caps.json` | Small Plot (Below Caps) | `100 m²` | SecDep `51,480` (<75k), Stacking `25,740` (<50k), Tree Plantation `2,308.93` (<25k) |

---

## 2. Test Execution Results

Command executed from `server/`:
```powershell
npx jest tests/excelGoldenMaster.test.js tests/feasibilityCalculationsParity.test.js tests/formulaRobustnessAndInvariants.test.js tests/businessRuleCorrectionsPhase2.test.js tests/scopeCorrectionRebuild.test.js tests/calcEngineFoundation.test.js tests/calcEngineReload.test.js --runInBand
```

| Test Suite | Tests | Passed | Failed | Notes |
|---|---|---|---|---|
| `tests/excelGoldenMaster.test.js` | 15 | 15 | 0 | All Excel COM golden-master, edge-case, reconciliation, receipts, override & traceability checks pass |
| `tests/feasibilityCalculationsParity.test.js` | 7 | 7 | 0 | Updated `1076.39` -> `1076.4` for Excel `10.764` parity |
| `tests/formulaRobustnessAndInvariants.test.js` | 12 | 12 | 0 | Updated `SQM_TO_SQFT` & unrounded `super_buildup_area_sqft_exact` check |
| `tests/businessRuleCorrectionsPhase2.test.js` | 10 | 10 | 0 | Updated legacy non-Excel defaults to Excel values |
| `tests/scopeCorrectionRebuild.test.js` | 6 | 6 | 0 | Updated `10.764` constant check |
| `tests/calcEngineFoundation.test.js` | 4 | 4 | 0 | `calcEngine` unit tests |
| `tests/calcEngineReload.test.js` | 8 | 8 | 0 | `calcEngine` reload & persistence tests |
| **TOTAL** | **62** | **62** | **0** | **100% pass rate** |
