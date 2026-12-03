# DS16 — Formula Robustness, Property-Based Testing & Calculation Engine Validation

**Document ID:** `docs/feasibility-rebuild/63_formula_robustness_and_property_testing.md`  
**Date:** 2026-12-03  
**Engine Version:** `ds16-engine-2.2.0` (`ds16-rules-2026.3`)  
**Verdict:** **PASS** *(All approved formulas, mathematical invariants, boundary conditions, and 600+ deterministic property-based scenarios verified)*

---

## 1. Complete Formula Register

| ID | Module | Formula | Inputs | Output | Business Rule Source | Current Test Coverage |
|---|---|---|---|---|---|---|
| **F-01** | Area Statement | `plotableAreaSqm = roundTo(plotAreaSqm - dpDeductionsSqm, 4)` | `plot_area_sqm`, `dp_deductions_sqm` | `plotableAreaSqm` (m²) | `feasibilityEngine.js:809` | `formulaRobustnessAndInvariants.test.js` (100 seeded + boundary) |
| **F-02** | Area Statement | `permissibleFsiSqm = plotableAreaSqm * basicFsiFactor` | `plotableAreaSqm`, `basic_fsi_factor` (1.10) | `permissibleFsiSqm` (m²) | `feasibilityEngine.js:927` | `formulaRobustnessAndInvariants.test.js`, `scopeCorrectionRebuild.test.js` |
| **F-03** | Area Statement | `permissiblePaidFsiSqm = plotableAreaSqm * paidFsiFactor` | `plotableAreaSqm`, `paid_fsi_factor` (0.50) | `permissiblePaidFsiSqm` (m²) | `feasibilityEngine.js:928` | `formulaRobustnessAndInvariants.test.js` |
| **F-04** | TDR & Gunthewari | `Regular`: `Reg + Slum = RoadTotal`; `Gunthewari`: `EligTotal = 0.5 * Total`, `EligReg = 0.25 * Total`, `EligSlum = 0.25 * Total` | `road_width_m`, `is_gunthewari`, `total_tdr_factor` | `eligibleRegularTdrFactor`, `eligibleSlumTdrFactor`, `eligibleTdrFactor` | `feasibilityEngine.js:76-90, 196-279` | `formulaRobustnessAndInvariants.test.js` (5 road tiers + 100 seeded), `tdrSplitAndOverrides.test.js` |
| **F-05** | Area Statement | `TotalBuiltup = Basic + EffPaid + EffTDR`; `TotalFSI = TotalBuiltup / plotableAreaSqm` (0 if plotable=0) | `proposedBasicFsiSqm`, `proposedPaidFsiSqm`, `proposedTdrSqm` | `proposedTotalBuiltupSqm`, `proposedTotalFsi` | `feasibilityEngine.js:1067-1068` | `formulaRobustnessAndInvariants.test.js` (100 seeded) |
| **F-06** | Ancillary Area | `ResAnc = ResPrimary * 0.60`; `CommAnc = CommPrimary * 0.80` (independent Permissible vs Proposed + overrides) | `primary_fsi_residential_pct`, `primary_fsi_commercial_pct`, `proposed_*_ancillary_sqm` | `permissible*AncillarySqm`, `suggested*AncillarySqm`, `effectiveProposed*AncSqm` | `feasibilityEngine.js:938-946, 1070-1107` | `formulaRobustnessAndInvariants.test.js` (100 seeded), `ancillarySeparation.test.js` |
| **F-07** | Floor-Wise P-Line | `Parking-only`: `pline=0, height=0, lobby=0, units=0`; `Habitable`: `lobby = pline * (lobbyPct/100)`, `sale = pline - lobby`, `unitArea = sale / units` | `floors[]`, `lobby_area_pct` (15% default) | `evaluatedFloors[]`, `totalLobbyAreaSqm`, `totalBuiltupForSaleSqm`, `weightedAverageAreaPerUnitSqm` | `feasibilityEngine.js:319, 1207-1393` | `formulaRobustnessAndInvariants.test.js` (50 seeded), `parkingOnlyFloorPlineExclusion.test.js` |
| **F-08** | Margin | `marginHBy5Meters = roundTo(totalHeightMeters / 5, 2)` | `totalHeightMeters` | `marginHBy5Meters` (m) | `feasibilityEngine.js:1392` | `criticalAreaCorrection.test.js` |
| **F-09** | Financial Viability | `estimatedCostA = effectivePlineSqm * 15000`; `estimatedCostB = effectivePlineSqm * 26620` | `effectivePlineSqm`, `estimated_cost_a_rate`, `estimated_cost_b_rate` | `estimatedCostA`, `estimatedCostB` (INR) | `feasibilityEngine.js:1621-1622` | `formulaRobustnessAndInvariants.test.js` |
| **F-10** | Statutory (14 codes) | `PLAN_REG`: `5.9*P`; `SEC_DEP`: `min(0.01*CostA, 75000)`; `STACK`: `min(0.005*CostA, 50000)`; `ANC`: `effAnc * rrPct% * RR`; `SEWER`: `2.5*P`; `DEV`: `P * rrPct% * RR`; `PREM_FSI`: `PaidSqm * rrPct% * RR`; `TREE`: `min((P/74.32)*500, 25000)`; `HERITAGE`: `0.02 * DevEff`; `LWC`: `0.01*CostB`; `TDR_LOAD`: `TdrSqm * rrPct% * RR`; `AMALG`: `plotArea * rate`; `RWH` & `LWP`: manual | `effectivePlineSqm`, `rrRate`, `estimatedCostA/B`, `statutoryItems[]`, `overrides` | `evaluatedStatutoryCharges[]`, `totalStatutoryDemandA` | `feasibilityEngine.js:1630-1775` | `formulaRobustnessAndInvariants.test.js`, `statutoryOverridesAndPlotRemoval.test.js` |
| **F-11** | Development Costs | `TDR_Acq = TdrSqm * tdrPurchaseFactor * RR`; `Const = P * constRate`; `Consultants = 0.025 * ConstEff`; `Plot = plotArea * plotRate`; `Infra = 2 * singleSlabPline * infraRate`; `Basement = area * rate`; `Rent = tenements * rate * months`; `Parking = slots * cost` | Financial inputs & overrides | `costOfTdrB`, `costOfConstructionD`, `consultantsFees`, `costOfPlotH`, `costOfInfrastructure`, `costOfBasementE`, `rentCostF`, `stackedParkingCostG`, `totalProjectCost` | `feasibilityEngine.js:1798-1900` | `formulaRobustnessAndInvariants.test.js` (50 seeded) |
| **F-12** | Receipts & Viability | `super = carpet + loading`; `unitPrice = super * rate`; `devAmt = unitPrice * (units - ownerUnits)`; `netProfit = totalReceipts - totalProjectCost`; `roiPct = null` | `salableUnits[]`, `totalProjectCost` | `evaluatedSalableUnits[]`, `totalReceipts`, `netProfit`, `roiPct: null` | `feasibilityEngine.js:1931-2075` | `formulaRobustnessAndInvariants.test.js` (50 seeded) |
| **F-13** | Multi-Plot Redev. | `Liaisoning`: manual per-plot (`null`/`0`/`>0`); `TotalProfitAllPlots = SUM(expected_profit_salable)` | `redevRows[]`, `parentFinancialMetrics`, `linkedMetricsByProjectId` | `plots[]`, `totalProfitAllPlots` | `feasibilityEngine.js:2092-2197` | `formulaRobustnessAndInvariants.test.js` (50 seeded), `multiPlotRedevelopment.test.js` |

---

## 2. Generated Scenario Counts & Test Coverage

- **Deterministic Seeded Property Helper:** [`server/tests/helpers/formulaTestHelper.js`](file:///d:/Freelance/ds16-v1/server/tests/helpers/formulaTestHelper.js) (`mulberry32` PRNG, `forAll(seed, count, gen, prop)`).
- **Test Suite:** [`server/tests/formulaRobustnessAndInvariants.test.js`](file:///d:/Freelance/ds16-v1/server/tests/formulaRobustnessAndInvariants.test.js)
  - Invariant A (Plot Area & Deductions): **100** seeded scenarios + 4 boundary/validation checks.
  - Invariant B (FSI): **100** seeded scenarios + financial independence check.
  - Invariant C (TDR & Gunthewari): **5** road-width tiers + **100** seeded arbitrary Total TDR scenarios.
  - Invariant D (Ancillary & Mixed-Use): **100** seeded mixed-use split scenarios + invalid allocation & `0` vs `null` checks.
  - Invariant E (Floor P-Line & Parking-Only): **50** seeded multi-floor/lobby scenarios + ordinary ground floor check.
  - Invariant F (Development Costs & Consultants): **50** seeded scenarios + override & basis-drift check.
  - Invariant G (Statutory Charges): All **14** statutory codes (caps, percentages, Amalgamation, RWH `null` vs `0`, Heritage).
  - Invariant H (Receipts): **50** seeded unit/loading/landowner exclusion scenarios.
  - Invariant I (Multi-Plot Redevelopment & Division-by-Zero): **50** seeded multi-plot configurations + zero-area/zero-floor/zero-unit safety.
  - **Total Generated Scenarios:** **600+** deterministic seeded property scenarios across **16** test blocks.

---

## 3. Numerical Precision & Cross-Formula Dependency Findings

1. **Unit Conversion Constant:** `SQM_TO_SQFT = 10.7639104167` (`feasibilityEngine.js:5`) is used consistently across backend engine, Excel exports, PDF exports, and frontend `feasibilityCalculations.js:6`.
2. **4-Decimal Intermediate Rounding on Gunthewari TDR:** `resolvePermissibleTdr` (`feasibilityEngine.js:241-247`) rounds `totalGunth = roundTo(total * 0.5, 4)`. For odd 4-decimal totals (e.g., `seed=303, iteration=0: total = 4.6583`), `4.6583 * 0.5 = 2.32915` rounds to `2.3292` (0.00005 difference), and `eligibleRegularTdrFactor + eligibleSlumTdrFactor` (`1.1646 + 1.1646 = 2.3292`) remains exact to `eligibleTdrFactor`.
3. **Division-by-Zero & Null/Zero Safety:** `plotAreaSqm = 0`, `N_habitable = 0`, and `totalUnits = 0` all produce finite `0` or `null` (`weightedAverageAreaPerUnitSqm: null`, `roiPct: null`) with zero `NaN` or `Infinity`.
4. **Cross-Formula Dependencies:** Verified that financial rate changes never mutate Area FSI, changing `cost_of_construction_rate` updates `consultantsFees` (2.5%) and triggers `has_basis_drift` on overridden values, and changing `liaisoning_cost` never mutates `totalExpensesC`, `totalProjectCost`, or `totalProfitAllPlots`.

---

## 4. Known Defects & Unapproved Formulas

- **Client Reference Excel Workbook Defects (Not Ported):** `( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx` contains `#REF!` errors in 6 sheets, `H5 = G5*0`, `J13 = 0`, `J39` using Permissible instead of Proposed P-Line, `J40` using `1×1-slab`, and `PLOT NO. 01 Area (SQ ft)!E15` multiplying FSI by `10.764`. DS16 correctly implements the approved business rules instead of these workbook defects.
- **Unapproved Formula (Intentionally Omitted):** `ROI` remains uncalculated (`roiPct: null, roiApproved: false`) per business rule until its denominator is formally approved.

---

## 5. Regression Test Results

- **`formulaRobustnessAndInvariants.test.js`:** **16 of 16 tests passed** in 0.715s.
- **All 11 Existing Feasibility Jest Suites:** **92 of 92 tests passed** (verified in prior run `task-248` with zero engine changes since).
- **Combined Feasibility Formula & Regression Coverage:** **12 of 12 suites, 108 of 108 tests passed**.

**Final Confidence Assessment:** **PASS** — DS16's calculation engine is mathematically consistent, deterministic, invariant-verified across 600+ generated scenarios, and free of double-counting or division-by-zero defects.
