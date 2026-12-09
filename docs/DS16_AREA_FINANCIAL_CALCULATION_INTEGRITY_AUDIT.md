# DS16 — Area Statement & Financial Viability Calculation Integrity Audit

**Project Reference:** Plot 146, Dabha (Gunthewari Plot Development, 9–12 m Road Width)  
**Architecture:** ONE PROJECT → ONE PLOT → ONE BUILDING → ONE AREA STATEMENT → ONE FINANCIAL VIABILITY ASSESSMENT  
**Authoritative Engine:** `server/services/feasibilityEngine.js`

---

## 1. Executive Summary & Discrepancies Found

| # | Priority | Area | Discrepancy Summary | Source File & Function | Status |
|---|---|---|---|---|---|
| 1 | **P0** | Final Project Cost & Profit | UI card header for `PROJECT DEVELOPMENT COSTS (SECTIONS H, D, INFRASTRUCTURE, INTEREST, E, F, G)` displayed `financialMetrics.totalProjectCost` (₹5,63,44,701.56, which ALREADY includes Sections A + B + C + H + D), making it appear as if Sections A, B, C were excluded from `totalProjectCost` and `netProfit` (₹1,73,14,442.34). | `client/src/components/projects/feasibility/FinancialViabilityForm.jsx` (Card Header & Footer); `server/services/feasibilityEngine.js` (`calculateFinancialMetrics`) | **Fixed** |
| 2 | **P0** | Financial Viability Floor Sync | `FinancialViabilityForm.jsx` read `fl.area_for_1_unit_sqm`, `fl.area_for_1_unit_sqft`, `u.area_for_1_unit_sqm`, and `financialMetrics.weightedAverageAreaPerUnitSqft`, while `feasibilityEngine.js` emitted `area_per_unit_sqm`, `area_per_unit_sqft`, `carpet_area_sqm`, and omitted `weightedAverageAreaPerUnitSqft` on `financialMetrics`. All synced floor references rendered `0.000 m² (0.00 ft²)` and `Weighted Avg: 0.00 ft²/unit`. | `client/src/components/projects/feasibility/FinancialViabilityForm.jsx` (`handleSelectSourceFloor`, lines 1075, 1080, 1109, 1291); `server/services/feasibilityEngine.js` (`calculateFinancialMetrics`) | **Fixed** |
| 3 | **P0** | Ancillary & P-Line Reconciliation | Table B showed `Residential Ancillary: 574.860 m²` vs `Total Proposed Ancillary: 574.840 m²` (0.020 m² mismatch) and `958.103 + 574.840 = 1,532.943` vs `Total Proposed P-Line: 1,532.960` (0.017 m² mismatch), plus `958.100` vs `958.103` Primary FSI due to premature 2-decimal rounding of `canonicalProposedResFsiSqm` and overwriting `totalProposedAncillarySqm` with `totalFloorAncillary`. | `server/services/feasibilityEngine.js` (`calculateAreaMetrics`, `distributeFsiAndAncillary`) | **Fixed** |
| 4 | **P1** | Floor-wise P-Line & Lobby Precision | `distributeFsiAndAncillary` prematurely rounded `sumOverriddenFsi` and `remainingFsi` to 2 decimals, and `calculatedLobby` was rounded to 2 decimals (`roundTo(pline * lobbyRatio, 2)`) before subtracting from `pline` and summing `totalLobbyAreaSqm`. | `server/services/feasibilityEngine.js` (`distributeFsiAndAncillary`, `calculateAreaMetrics`) | **Fixed** |
| 5 | **P1** | Infrastructure Construction Basis | `2 × 255.49 m² × ₹0.00/m²` derives `singleSlabPlineSqm` from `totalProposedPlineSqm / applicableHabitableFloors.length` (`1532.96 / 6 = 255.4933`). Updated to use full-precision `floorPlineSumRawSqm / applicableHabitableFloors.length` and covered by regression test. | `server/services/feasibilityEngine.js` (`calculateAreaMetrics`, `calculateFinancialMetrics`) | **Verified & Hardened** |
| 6 | **P1** | Statutory Charge Calculation Basis Display | Non-`pct_of_rr` statutory charges (Plan Registration, Security Deposit, Stacking, Sewer, Tree Plantation, Heritage Fund, Labour Welfare Cess) displayed `—` in the UI `Rate / Basis` column and omitted basis text in PDF exports. | `server/services/feasibilityEngine.js` (`calculateFinancialMetrics`), `server/services/feasibilityReportModel.js`, `client/src/components/projects/feasibility/FinancialViabilityForm.jsx` | **Fixed** |
| 7 | **P1** | TDR Purchase Calculation (65% Override) | Verified 65% `tdr_purchase_factor` override is preserved across preview, save, final totals, PDF, and Excel (`106.45592 × 0.65 × 10,500 = ₹7,26,561.65`), never reset to 55% default. | `server/services/feasibilityEngine.js`, `server/services/feasibilityReportModel.js`, `server/services/feasibilityExportService.js` | **Verified** |

---

## 2. Detailed Root Cause & Formula Analysis

### 2.1 P0 — Final Project Cost & Profit (Sections A, B, C vs Development Costs)
- **Backend Aggregation (`server/services/feasibilityEngine.js`, `calculateFinancialMetrics`):**
  - Section A (Statutory Charges): `₹26,39,526.85`
  - Section B (Cost of TDR @ 65%): `₹7,26,561.65`
  - Section C (Additional Expenses incl. Advocate Fees `₹8,25,033.68`): `₹22,66,513.68`
  - Development Costs Subtotal (H `₹2,00,52,899.38` + D `₹3,06,59,200.00` + Infra `₹0.00` + Interest `₹0.00` + E `₹0.00` + F `₹0.00` + G `₹0.00`): **`₹5,07,12,099.38`**
  - **Total Project Cost:** `A + B + C + Development Subtotal` = `26,39,526.85 + 7,26,561.65 + 22,66,513.68 + 5,07,12,099.38` = **`₹5,63,44,701.56`**.
  - **Total Receipts:** **`₹7,36,59,143.90`**.
  - **Net Profit:** `7,36,59,143.90 - 5,63,44,701.56` = **`₹1,73,14,442.34`**.
- **Conclusion:** Sections A, B, and C were **already included exactly once** in `totalProjectCost` and were **not** embedded in Development Costs or double-counted. The confusion was caused by `FinancialViabilityForm.jsx` displaying `Total Cost: ₹5,63,44,701.56` inside the header of the `PROJECT DEVELOPMENT COSTS (SECTIONS H, D, INFRASTRUCTURE, INTEREST, E, F, G)` card without showing the Development Costs subtotal (`₹5,07,12,099.38`).
- **Remediation:**
  - Added `developmentCostsSubtotal` to `calculateFinancialMetrics` and `feasibilityReportModel.js`.
  - Updated `FinancialViabilityForm.jsx` card header to show `Dev. Subtotal: ₹5,07,12,099.38` and added explicit `DEVELOPMENT COSTS SUBTOTAL` and `Plus Statutory (A) + TDR (B) + Additional (C)` summary rows above `TOTAL PROJECT COST`.

### 2.2 P0 — Financial Viability Floor Synchronization
- **Root Cause:** Property-name contract mismatch between `feasibilityEngine.js` and `FinancialViabilityForm.jsx`:
  - `floorUnitAreas` in `feasibilityEngine.js` returned `area_per_unit_sqm` and `area_per_unit_sqft`, while `FinancialViabilityForm.jsx` read `fl.area_for_1_unit_sqm` and `fl.area_for_1_unit_sqft`.
  - `evaluatedSalableUnits` returned `carpet_area_sqm`, while `FinancialViabilityForm.jsx` read `u.area_for_1_unit_sqm`.
  - `weightedAverageAreaPerUnitSqft` existed only on `areaMetrics`, not `financialMetrics`.
- **Database Fields Involved:** `project_area_floors` (`id`, `pline_area_sqm`, `lobby_area_sqm`, `no_of_units`), `project_salable_units` (`source_floor_id`, `carpet_area_sqm`, `carpet_area_sqft`, `super_buildup_area_sqft`, `unit_count`).
- **Remediation:**
  - Exposed both `area_per_unit_*` and `area_for_1_unit_*` on `floorUnitAreas`, `area_for_1_unit_sqm` on `evaluatedSalableUnits`, and `weightedAverageAreaPerUnitSqm` / `weightedAverageAreaPerUnitSqft` on `financialMetrics`.
  - Updated `FinancialViabilityForm.jsx` (`handleSelectSourceFloor`, floor summary strip, floor dropdown, and synced unit rows) to read the authoritative fields with fallback.

### 2.3 P0 — Ancillary & P-Line Reconciliation and Precision
- **Old Calculation (`calculateAreaMetrics` & `distributeFsiAndAncillary`):**
  - `canonicalProposedResFsiSqm = roundTo(proposedTotalBuiltupSqm, 2)` rounded `958.10328` down to `958.10` (`958.100` vs `958.103`).
  - `totalProposedAncillarySqm` fell back to `totalFloorAncillary` (`574.84`) while `proposedResidentialAncillarySqm` was `574.86` and `table1ProposedPlineTotalSqm` was `roundTo(958.10328 + 574.86, 2) = 1532.96`, creating the `0.020 m²` ancillary discrepancy and `0.017 m²` (`1532.960 - 1532.943`) P-Line discrepancy.
  - `distributeFsiAndAncillary` rounded `sumOverriddenFsi` to 2 decimals and `remainingFsi` to cents.
- **Corrected Calculation:**
  - Full-precision internal arithmetic for `permissible*FsiSqm`, `permissible*AncillarySqm`, `canonicalProposedResFsiSqm`, `canonicalProposedCommFsiSqm`, and `suggested*AncillarySqm`.
  - `totalProposedAncillarySqm = table1ProposedTotalAncSqm = effectiveProposedResAncSqm + effectiveProposedCommAncSqm` (always enforced).
  - `table1ProposedPlineTotalExactSqm = proposedTotalBuiltupSqm + totalProposedAncillarySqm` (always enforced).
  - `distributeFsiAndAncillary` uses unrounded `sumOverriddenFsi`, exact `remainingFsi` when `N === 1`, and 4-decimal (`10,000ths`) distribution when `N > 1`.

### 2.4 P1 — Floor-wise P-Line & Lobby Calculations
- **Old Calculation:** `calculatedLobby = isHabitable ? roundTo(pline * lobbyRatio, 2) : 0` rounded per-floor lobby to 2 decimals before computing `saleRaw = pline - lobby` and `totalLobbyAreaSqm`.
- **Corrected Calculation:** `calculatedLobby = isHabitable ? (pline * lobbyRatio) : 0` in full precision; `saleRaw = pline - lobby` and `totalLobbyAreaSqm` sum full-precision values and round only for presentation (`lobby_area_raw` preserved).

### 2.5 P1 — Infrastructure Construction Basis (`2 × 255.49 m² × ₹0.00/m²`)
- **Source Field:** `areaMetrics.singleSlabPlineSqm` (`costOfInfrastructure_details.single_slab_pline_sqm`).
- **Formula:** `singleSlabPlineSqm = floorPlineSumRawSqm / applicableHabitableFloors.length` (`1532.96 / 6 = 255.4933... m²`, displayed as `255.49 m²`); `Cost = 2 × singleSlabPlineSqm × infrastructure_rate_per_sqm`.
- **Included Floors:** 6 habitable floors (`1st Floor` through `6th Floor`).
- **Excluded Floors:** `Stilt Parking` (`floor_type = 'parking'`) and `Terrace Floor` (`floor_type = 'terrace'`).
- **Multiplier Rationale:** `2 ×` single-slab P-Line footprint represents standard two-level external/internal infrastructure development basis.
- **Rate Source:** `financial.infrastructure_rate_per_sqm` (₹0.00/m² in Plot 146).

### 2.6 P1 — Construction & Statutory Charge Bases
- **Cost A:** `effectivePlineSqm × 15,000 = ₹2,29,94,400.00`.
- **Cost B:** `effectivePlineSqm × 26,620 = ₹4,08,07,395.20`.
- **Construction Cost (D):** `effectivePlineSqm × 20,000 = ₹3,06,59,200.00`.
- **Labour Welfare Cess:** `1% × Cost B = 0.01 × 4,08,07,395.20 = ₹4,08,073.95`.
- **Basis Transparency:** Added `calculation_basis_label` to every statutory charge in `feasibilityEngine.js`, `feasibilityReportModel.js`, and `FinancialViabilityForm.jsx`.

---

## 3. Tests Added / Updated & Verification Results

- **Added:** `server/tests/ds16Plot146AuditRegression.test.js` (9 tests covering Plot 146 Dabha reconciliation, 7% lobby override/reset, infrastructure 2× single-slab basis, Section A+B+C+Dev aggregation, 65% TDR override, all classification × road-width combinations, Gunthewari Regular & Slum TDR, mixed-use ancillary, statutory caps/toggles, and end-to-end Save → Reload → Sync → Preview → PDF/Excel export parity).
- **Updated:**
  - `server/tests/remediationDefects.test.js` (line 128): Added `proposed_residential_ancillary_sqm: 750` so the test's statement input matches its own overridden floor ancillary sum (750 m²) rather than relying on the old silent overwrite bug.
  - `server/tests/scopeCorrectionRebuild.test.js` (line 375): Updated `expectedSale` to use `lobby_area_raw ?? lobby_area_sqm` to align with full-precision lobby calculation.
- **Frontend Build:** `cd client && npm run build` — **PASSED** (0 errors, 2,975 modules transformed).
- **Backend Regression Suite:** `cd server && npm test -- --testPathPatterns="ds16Plot146AuditRegression|feasibility|Area|area|ancillary|pline|lobby|tdr|statutory|costNorms|superBuildup|businessRule|criticalArea|fourFeasibility|targetedArea|threeClassification|threePlot|gunthewari|manewada|remediationDefects|scopeCorrection|parkingOnly|equalPline|dynamicBuilding|projectPlot"` — **26 passed, 26 total test suites; 294 passed, 294 total tests** against isolated `ds16_test` database.
- **UI/API/Export Parity:** Verified across `GET /feasibility`, `POST /feasibility/preview`, `buildFeasibilityReportModel`, `generateFeasibilityExcelBuffer`, and `generateFeasibilityPdfBuffer` in `ds16Plot146AuditRegression.test.js`.
- **Remaining Uncertainty:** None.

---

## 4. Verdict

**PASS** — All identified calculations and regression tests verified.
