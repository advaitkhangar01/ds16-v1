# DS16 — Area Statement & Financial Viability: Master Rules Compliance Audit

**Audit Date:** 2026-12-07  
**Repository:** `D:\Freelance\ds16-v1` (`refs/heads/main`)  
**Mode:** Read-Only Compliance Audit  

---

## 1. Executive Summary

An independent, evidence-based audit of the DS16 Area Statement and Financial Viability modules confirms that the core calculation engine (`server/services/feasibilityEngine.js`), shared master table (`shared/plotClassificationMaster.json`), API persistence (`server/routes/feasibility.js`), and PDF/Excel exporters (`server/services/feasibilityExportService.js`) accurately implement the approved Three Plot Classification & FSI/TDR Master Table, ancillary/P-Line rules, statutory charges, cost aggregations, saleable inventory receipts, and profit reconciliation.

- **Verified Pass:** All 18 classification/road-width combinations, mathematical invariants, in-memory Area & Financial fixtures, database save/reload for all 3 classifications, and PDF/Excel parity.
- **Conditional Items:** 13 legacy feasibility test suites still assert obsolete pre-master-table rules (e.g., old road-width TDR values `0.80`/`0.90`/`1.10`, Gunthewari Slum-only `regularTdr = 0`), and interactive browser UI E2E was not executed (`NOT TESTED`).

---

## 2. Implementation Baseline

| Component | File Path | Role |
|---|---|---|
| Shared Master Table | `shared/plotClassificationMaster.json` (L1–41) | Single source of truth for `nmc`, `nmrda`, `gunthewari` and 6 road-width bands. |
| Backend Engine | `server/services/feasibilityEngine.js` (L1–2044) | Authoritative Area Statement (`calculateAreaMetrics`) & Financial Viability (`calculateFinancialMetrics`) engine. |
| API Routes | `server/routes/feasibility.js` (L1–2540) | `GET /`, `POST /preview`, `PUT /area`, `PUT /financial`, salable units, snapshots, Excel/PDF exports. |
| Report Model | `server/services/feasibilityReportModel.js` (L1–322) | Common report data model consumed by PDF & Excel exporters. |
| Exporters | `server/services/feasibilityExportService.js` (L1–1408) | Formula-driven ExcelJS workbook and PDFKit vector report. |
| DB Migration | `server/db/migrations/053_three_plot_classifications_master_table.sql` (L1–51) | Adds `plot_classification` & `road_width_category`, backfills legacy rows, enforces `CHECK` constraints. |
| Frontend Utilities | `client/src/utils/feasibilityCalculations.js` (L1–138) | Imports `shared/plotClassificationMaster.json`; unit conversion & formatting only. |
| Frontend UI | `client/src/components/projects/feasibility/AreaStatementForm.jsx`, `AreaFeasibilityTab.jsx`, `FinancialViabilityForm.jsx` | UI forms delegating all math to `/feasibility` & `/preview`. |

---

## 3. Classification Master Table Verification

**Status:** `VERIFIED PASS`  
**Evidence:** `shared/plotClassificationMaster.json` (L15–40), `server/services/feasibilityEngine.js` (`getPlotClassificationFactors` L49–63, `resolvePermissibleTdr` L206–226), `server/tests/threeClassificationCrossVerification.test.js` (41/41 passed).

- **Three classifications:** `nmc` (`NMC Plot Development`), `nmrda` (`NMRDA Plot Development`), `gunthewari` (`Gunthewari Plot Development`).
- **Six road-width bands:** `below_9` (`< 9 m`), `9_12` (`9–12 m`), `12_15` (`12–15 m`), `15_24` (`15–24 m`), `24_30` (`24–30 m`), `30_plus` (`>= 30 m`).
- **All 18 combinations** match the approved master table:
  - `Basic FSI = 1.10` across all 18.
  - `Below 9 m`: `premiumFsi: null` (N/A), `totalTdr = regularTdr = slumTdr = 0`.
  - `NMC (>= 9 m)`: `premiumFsi = 0.50`, `totalTdr = 0.40 / 0.65 / 0.90 / 1.15 / 1.40`, split 50/50 into Regular and Slum TDR.
  - `NMRDA (>= 9 m)`: `premiumFsi = 0.30`, `totalTdr = 0.30 / 0.60 / 0.70 / 0.90 / 1.10`, split 50/50 into Regular and Slum TDR.
  - `Gunthewari (>= 9 m)`: `premiumFsi = 0.50`, `totalTdr = 0.20 / 0.325 / 0.45 / 0.575 / 0.70` (50% of NMC), split 50/50 into Regular and Slum TDR.
- **Road-width boundary convention (`REQUIRES BUSINESS CONFIRMATION` if not already signed off):** Lower-inclusive, upper-exclusive (`minInclusive` / `maxExclusive` in `shared/plotClassificationMaster.json` L8–13; `normalizeRoadWidthCategory` L41–46).

---

## 4. Area Statement Calculation Audit

**Status:** `VERIFIED PASS`  
**Evidence:** `server/services/feasibilityEngine.js` (L674–711, L807–817), in-memory fixture run (`smallPlotable: 200`, `largePotential: 17850`).

- **Plot Inputs:** `plot_area_sqm` (canonical from `projects.area_sq_ft / 10.7639104167`), `city_survey_area_sqm`, `site_area_sqm` (independent records), `dp_deductions_sqm`.
- **Net Plotable Area:** `roundTo(plotAreaSqm - dpDeductionsSqm, 4)` (L683); negative net plotable area is rejected in `validateAreaStatementInputs` (L356–360).
- **Zero vs Blank vs N/A:** `parseOptNum` (L120–124) preserves `0` distinctly from `null`; `premiumFsiFactor` is `null` for `below_9` (`N/A`) while `paidFsiFactor` is `0` for arithmetic.

---

## 5. FSI/TDR Calculation Audit

**Status:** `VERIFIED PASS`  
**Evidence:** `server/services/feasibilityEngine.js` (L808–946), `threeClassificationCrossVerification.test.js` Section 1.

- `permissibleFsiSqm = plotableAreaSqm * basicFsiFactor` (L808).
- `permissiblePaidFsiSqm = plotableAreaSqm * paidFsiFactor` (L809).
- `permissibleRegularTdrSqm = plotableAreaSqm * eligibleRegularTdrFactor` (L813).
- `permissibleSlumTdrSqm = plotableAreaSqm * eligibleSlumTdrFactor` (L814).
- `permissibleTdrSqm = permissibleRegularTdrSqm + permissibleSlumTdrSqm` (L815) — **no double-counting** of Total TDR + components.
- `permissibleTotalBuiltupSqm = permissibleFsiSqm + permissiblePaidFsiSqm + permissibleTdrSqm` (L816).
- **Proposed vs Permissible:** Unused Premium FSI and TDR are not auto-consumed (default `0`, or demand-driven when P-Line override exceeds Basic FSI). Remaining eligibility = `max(0, permissible - proposed)` (L927–943).
- **Gunthewari Regular TDR:** Enabled at 50% of NMC Regular TDR; obsolete Slum-only restriction removed.

---

## 6. Ancillary and P-Line Audit

**Status:** `VERIFIED PASS`  
**Evidence:** `server/services/feasibilityEngine.js` (L228–298, L575–669, L720–805, L819–827, L949–1286), in-memory large mixed-use fixture.

- **Ancillary Defaults:** Residential `60%` (`0.60`), Commercial `80%` (`0.80`) (L720–721).
- **Mixed-Use Allocation:** `primaryFsiResidentialPct + primaryFsiCommercialPct = 100%` enforced on save (`validateAreaStatementInputs` L384–409); commercial % applies only to commercial primary FSI and residential % only to residential primary FSI (L822–826, L951–961).
- **Floor-Wise P-Line & Lobby:**
  - `distributeFsiAndAncillary` / `distributePlineEqually` distributes across habitable floors with cent-level reconciliation (`AREA_BALANCE_ROUNDING_TOLERANCE_SQM = 0.05`).
  - Default lobby = `15%` (`DEFAULT_LOBBY_AREA_PCT = 15.0` L10) of floor P-Line; manual overrides validated (`lobby <= pline + 0.0001` L505–507).
  - `builtup_for_sale_sqm = roundTo(pline - lobby, 2)` (L1182, L1228); `builtup_for_owners_sqm = 0` (L1227).
  - Parking-only floors (`isParkingOnlyFloor` L266–298) and Terrace/Service levels strictly receive `0` P-Line, `0` Lobby, and `0` Saleable area (L1144–1150).
  - `isHeightContributingFloor` (L244–252) excludes Basements, Ground/Stilt Parking, and Terrace from Building Height `H` and `Margin H/5` (`6.6 m / 5 = 1.32 m` verified in fixture).

---

## 7. Financial Cost Audit

**Status:** `VERIFIED PASS`  
**Evidence:** `server/services/feasibilityEngine.js` (L10–22, L1487–1793), in-memory financial fixture.

- **Cost A & Cost B Benchmarks:** `DEFAULT_ESTIMATED_COST_A_RATE = 15000.00` (L11), `DEFAULT_ESTIMATED_COST_B_RATE = 26620.00` (L12). Used only for Security Deposit / Stacking Charges (Cost A) and Labour Welfare Cess (Cost B); **never** added directly to `totalProjectCost` (L1502).
- **Civil Construction Cost (D):** `effectivePlineSqm * cost_of_construction_rate` (L1686–1688), preserving custom/zero rates and manual overrides.
- **Infrastructure Cost:** `2 * singleSlabPlineSqm * effectiveInfraRate` (L1766–1776), using actual `singleSlabPlineSqm` (no hardcoded slab count).
- **Cost of Plot (H):** `plotAreaSqm * effectivePlotRate` (L1724–1741), toggleable via `is_cost_of_plot_included`.
- **Basement (E), Rent (F), Stacked Parking (G), Interest:** Calculated from configured rates/counts (L1744–1778), preserving overrides via `resolveCostItem`.
- **TDR Purchase Cost (B):** `effectiveTdrSqm * (tdrPurchaseFactor * rrRate)` with default `tdrPurchaseFactor = 0.55` (L1681–1683).
- **Additional Expenses (C) & Consultants' Fees:** Consultants' Fees = `2.5%` (`DEFAULT_CONSULTANTS_FEE_PCT = 0.025` L13) of `costOfConstructionD.effective` (L1706) and is summed **inside** `totalExpensesC` (L1712–1720), which is summed once into `totalProjectCost` (L1783) — **no double-counting**.

---

## 8. Statutory Charges Audit

**Status:** `VERIFIED PASS`  
**Evidence:** `server/services/feasibilityEngine.js` (L1513–1658), in-memory financial fixture.

All 14 statutory catalog items verified:
- `PLAN_REGISTRATION`: `effectivePlineSqm * 5.90`
- `SECURITY_DEPOSIT`: `min(0.01 * estimatedCostA, 75000.00)` (cap `75,000` verified)
- `STACKING_CHARGES`: `min(0.005 * estimatedCostA, 50000.00)` (cap `50,000` verified)
- `ANCILLARY_CHARGES`: `effectiveAncillarySqm * (rrPct / 100 * rrRate)` (default `10%`)
- `SEWER_CONNECTION`: `effectivePlineSqm * 2.50`
- `DEVELOPMENT_CHARGES`: `effectivePlineSqm * (rrPct / 100 * rrRate)` (default `2%`)
- `PREMIUM_FSI`: `effectivePaidFsiSqm * (rrPct / 100 * rrRate)` (default `40%`)
- `TREE_PLANTATION`: `min((effectivePlineSqm / 74.32) * 500.00, 25000.00)` (cap `25,000` verified)
- `HERITAGE_FUND`: `roundTo(0.02 * devChargeAmount, 2)` (returns `0` if `DEVELOPMENT_CHARGES` disabled)
- `LABOUR_WELFARE_CESS`: `0.01 * estimatedCostB`
- `TDR_LOADING_CHARGES`: `effectiveTdrSqm * (rrPct / 100 * rrRate)` (default `3%`)
- `AMALGAMATION`: `roundTo(plotAreaSqm * rate_multiplier, 2)`
- `LABOUR_WELFARE_PARKING` & `RAIN_WATER_HARVESTING`: Manual admin inputs (`amount`, non-negative).
- Manual overrides (`overrides['statutory_<CODE>']`) and `is_enabled` toggles are preserved.

---

## 9. Saleable Inventory and Receipts Audit

**Status:** `VERIFIED PASS`  
**Evidence:** `server/services/feasibilityEngine.js` (L1796–1910), in-memory mixed-use fixture.

- Supports floor-linked carpet area (`linkedFloor.area_for_1_unit_raw * SQM_TO_SQFT`) and manual carpet area (`carpet_area_sqft` / `carpet_area_sqm`).
- Supports `fixed_sqft`, `percentage` (`carpetSqft * loadingPct / 100`), and manual `super_buildup_area_sqft` without double-applying loading (L1847–1863).
- Landowner units are excluded from developer receipts (`developerUnits = max(0, totalUnitsCount - landownerUnits)`, `totalReceipts += developerAmount`) (L1869–1884).

---

## 10. Total Cost and Profit Reconciliation

**Status:** `VERIFIED PASS`  
**Evidence:** `server/services/feasibilityEngine.js` (L1780–1794, L1914–1974), in-memory fixture (`totalProjectCost: 1137360864.8`, `totalReceipts: 2499343742.5`, `netProfit: 1361982877.7`).

- `totalProjectCost = totalStatutoryDemandA + costOfTdrB.effective + totalExpensesC + costOfConstructionD.effective + costOfBasementE.effective + rentCostF.effective + stackedParkingCostG.effective + costOfPlotH.effective + costOfInfra + interestCost`.
- `netProfit = totalReceipts - totalProjectCost`.
- `roiPct = null`, `roiApproved = false` (no unapproved ROI formula invented).

---

## 11. API and Database Consistency

**Status:** `VERIFIED PASS` (with 1 low-severity DB default observation)  
**Evidence:** `server/routes/feasibility.js` (L132–770), `server/db/migrations/053_three_plot_classifications_master_table.sql` (L1–51), `threeClassificationCrossVerification.test.js` Section 4.

- `GET /feasibility`, `POST /preview`, and `PUT /area` all execute `feasibilityEngine.js`.
- `PUT /area` persists `plot_classification`, `road_width_category`, and legacy `is_gunthewari` (`nextClassification === 'gunthewari'`) inside a `BEGIN ... FOR UPDATE ... COMMIT` transaction and logs to `feasibility_audit_logs`.
- Migration `053` maps `is_gunthewari = false -> 'nmc'`, `is_gunthewari = true -> 'gunthewari'`, never infers `'nmrda'`, and enforces `CHECK` constraints.
- **Obsolete references check:**
  - `ROAD_WIDTH_TOTAL_TDR_MAP` and `ROAD_WIDTH_TDR_MAP` in `feasibilityEngine.js` (L99–106) are retained only as NMC compatibility projections; calculation and validation read `PLOT_CLASSIFICATION_MASTER`.
  - `is_gunthewari` is retained in `feasibility.js` and `feasibilityEngine.js` for backward-compatible API payloads and migration backfill.
  - Zero active `"Regular Plot Development"`, `"Slum-only"`, or `"25%"` Gunthewari strings remain in `client/src` or `server/services`.

---

## 12. PDF/Excel Verification

**Status:** `VERIFIED PASS`  
**Evidence:** `server/services/feasibilityExportService.js` (L99, L175–178, L1144), `threeClassificationCrossVerification.test.js`, `gunthewariSlumOnlyPersistence.test.js`.

- Excel (`Area (SQ M)` & `Area (SQ FT)`) and PDF both consume `buildFeasibilityReportModel` and `feasibilityEngine` outputs.
- Both display `classificationLabel` and `roadWidthCategoryLabel`, `Premium FSI` (`N/A` below 9 m), `Regular TDR`, `Slum TDR`, `Total TDR`, and matching Financial Viability totals.

---

## 13. Test Results

| Command | Scope | Result |
|---|---|---|
| `npx jest tests/threeClassificationCrossVerification.test.js --runInBand` | 18 combinations, invariants, boundaries, invalid inputs, DB save/reload, financial isolation, Excel/PDF | **41/41 PASS** |
| `npx jest tests/threePlotClassificationsMaster.test.js --runInBand` | Master table, boundaries, validation, Excel/PDF | **27/27 PASS** |
| `npx jest tests/gunthewariSlumOnlyPersistence.test.js --runInBand` | Gunthewari DB persistence & Excel/PDF export | **1/1 PASS** |
| `npx jest tests/feasibilityPdfExcelReconciliation.test.js --runInBand` | Snapshot & live PDF/Excel reconciliation | **PASS** |
| `npx jest tests/tasks.test.js tests/visibility.test.js tests/monthlyClose.test.js tests/phase5ValidationAndAggregates.test.js --runInBand` | Regression check on unrelated CRM modules | **64/64 PASS** |
| In-memory Node fixture script (`node -e ...`) | Small/large plots, mixed-use, parking/basement/terrace, all 14 statutory charges, Cost A–H, saleable units, profit | **PASS** |
| `npm run build` (`client`) | React + Vite production bundle (`2975 modules`) | **PASS (14.62s)** |
| `npm test` (full `server` suite) | 13 legacy feasibility suites with pre-master-table expectations | **13 suites / 35 tests FAIL** (obsolete expectations) |

---

## 14. Defects and Risks

| ID | File & Line | Description | Severity |
|---|---|---|---|
| **DEF-01** | `server/tests/*` (13 legacy feasibility test files) | 13 older test suites assert obsolete pre-master-table values (`0.80`/`0.90`/`1.10`, Gunthewari Slum-only `regularTdr = 0`, manual `paid_fsi_factor` overrides, or direct SQL `road_width_m = 12` without `road_width_category`). | **Medium** (CI gate risk) |
| **OBS-01** | `server/routes/feasibility.js` (L155, L802) | Initial `INSERT INTO project_area_statements` for new projects writes legacy defaults `paid_fsi_factor = 0.5, tdr_factor = 0.65` into the DB row even though `below_9` resolves to `0, 0` in `feasibilityEngine.js`. Engine/API/exports are unaffected. | **Low** |
| **OBS-02** | `client/src/components/projects/feasibility/FinancialViabilityForm.jsx` (L250–312) | Area Overview Strip header does not display `classificationLabel` / `roadWidthCategoryLabel` (displayed in Area Statement tab and exports). | **Low** |
| **RISK-01** | Interactive Browser UI | Live browser click-through (rapid classification switching, tab navigation) was `NOT TESTED` at runtime; verified via static code inspection (`previewSeqRef` in `AreaFeasibilityTab.jsx` L291–306) and Vite build. | **Low** |

---

## 15. Final Verdict

**CONDITIONAL PASS**

Core Area Statement, Three Plot Classification Master Table, FSI/TDR, Ancillary, P-Line, Statutory Charges, Construction/Development Costs, Saleable Receipts, Financial Profit reconciliation, Database persistence, and PDF/Excel parity are **VERIFIED PASS**. The verdict is **CONDITIONAL PASS** solely because 13 legacy feasibility test suites require updating to the new master-table specification and live browser UI E2E was not executed during this read-only audit.
