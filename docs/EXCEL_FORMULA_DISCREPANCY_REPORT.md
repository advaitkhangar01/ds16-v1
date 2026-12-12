# DS16 — Phase 4: Excel Formula Discrepancy Report

**Authoritative Reference:** `Sample Financial Viability Asolkar Sir.xlsx` (recalculated via Microsoft Excel 16.0 COM).  
**Live Engine Audited:** `server/services/feasibilityEngine.js` (imported by `server/routes/feasibility.js`, `feasibilityExportService.js`, `feasibilityReportModel.js`, `buildingHierarchyService.js`).

---

## 1. Architectural Root Cause of Previous Failures

1. **Dual Disconnected Backend Engines:** `server/services/calcEngine/` was implemented and tested in `calcEngineFoundation.test.js` / `calcEngineReload.test.js`, **but `server/routes/feasibility.js` still imports `server/services/feasibilityEngine.js`**. Changes made to `calcEngine/` never executed on live API requests.

---

## 2. Formula-by-Formula Discrepancies Identified & Corrected

### Discrepancy 1: `m² -> ft²` Conversion Constant (`SQM_TO_SQFT`)
- **Excel Formula:** `='Area (SQ M)'!<cell>*10.764` (`PLOT NO. 01 Area (SQ ft)!E6:F18`, `FINANCIAL VIABILITY!N21`, `D50:D52`)
- **Existing DS16 Formula:** `SQM_TO_SQFT = 10.7639104167` in `server/services/feasibilityEngine.js:5` and `client/src/utils/feasibilityCalculations.js:6`
- **Observed Discrepancy:** Every ft² output differed from Excel (e.g. `270 * 10.7639104167 = 2906.2558` vs Excel `2906.280`).
- **Root Cause:** Standard physical constant used instead of Excel workbook's `10.764`.
- **Corrected Implementation:** Set `SQM_TO_SQFT = 10.764` in `server/services/feasibilityEngine.js` and `client/src/utils/feasibilityCalculations.js`.
- **Regression Test:** `server/tests/excelGoldenMaster.test.js` (`Area Statement (SQ ft) conversion uses exact Excel 10.764 factor`).

### Discrepancy 2: Financial Viability Proposed P-Line Area Basis (`J6` vs Floor Sum)
- **Excel Formula:** `FINANCIAL VIABILITY!E8, E9, E13, E17, E18, E20, G37 = J6` (FSI-table Proposed P-Line = `926.64 m²`)
- **Existing DS16 Formula:** `effectivePlineSqm = areaMetrics.totalProposedPlineSqm > 0 ? areaMetrics.totalProposedPlineSqm : ...` (`feasibilityEngine.js:1541`)
- **Observed Discrepancy:** When floor rows existed and differed from `J6` (e.g. `Area (SQ M)!F32 = 970.683`), all Financial Viability charges and Cost A/B/D used the floor sum instead of `J6`.
- **Root Cause:** Incorrect area basis selection in `calculateFinancialMetrics()`.
- **Corrected Implementation:** Default `effectivePlineSqm` to `areaMetrics.table1ProposedPlineTotalExactSqm` (`J6`), unless `financial.area_basis_source === 'floor_wise'`.
- **Regression Test:** `server/tests/excelGoldenMaster.test.js` (`GM-01`, `GM-02`, `GM-03`).

### Discrepancy 3: Amalgamation Charges Default Rate (`FINANCIAL VIABILITY!Row 24`)
- **Excel Formula:** `G24 = 200`, `J24 = G24 * E24` (`200 * Plot Area`)
- **Existing DS16 Formula:** `rate_multiplier` defaulted to `0` in `feasibilityEngine.js:1620, 1647` and `server/routes/feasibility.js:68`.
- **Observed Discrepancy:** Expected `54,000.00` (for `270 m²`); DS16 returned `0.00`.
- **Root Cause:** Default multiplier was hardcoded to `0` instead of `200`.
- **Corrected Implementation:** Default `rate_multiplier` to `200` when omitted/null, while preserving explicit `0` when user sets `0`.
- **Regression Test:** `server/tests/excelGoldenMaster.test.js` (`GM-01`: `54000`, `GM-02`: `300000`, `GM-03`: `20000`).

### Discrepancy 4: Labour Welfare on Parking Area (`FINANCIAL VIABILITY!Row 25`)
- **Excel Formula:** `F25 = E25 * D9` (`parking_area_sqm * cost_b_rate`), `H25 = F25 * 0.01` (`225 * 26620 * 0.01 = 59,895.00`)
- **Existing DS16 Formula:** `LABOUR_WELFARE_PARKING` was forced `is_manual: true` in `feasibilityEngine.js:1623, 1693`, returning `0`.
- **Observed Discrepancy:** Expected `59,895.00`; DS16 returned `0.00`.
- **Root Cause:** Formula disconnected from `parking_area_sqm` and `estimatedCostBRate`.
- **Corrected Implementation:** Calculate `parkingAreaSqm * estimatedCostBRate * 0.01` when `financial.parking_area_sqm` is provided; fall back to manual `item.amount` only when `parking_area_sqm` is absent.
- **Regression Test:** `server/tests/excelGoldenMaster.test.js` (`GM-01`, `GM-02`, `GM-03`).

### Discrepancy 5: Category C Additional Expenses & Consultants Fee (`FINANCIAL VIABILITY!Rows 29-35`)
- **Excel Formula:** `J30=100000` (BPMS), `J31=25000` (Airport NOC), `J32=500000` (Fire NOC), `J33=300000` (Entertainment), `J34=0` (Extra Stamp Duty); `J35 = SUM(J30:J34) = 925000`. No Consultants Fee.
- **Existing DS16 Formula:** `DEFAULT_ADDITIONAL_EXPENSES = { bpms: 10000, airport: 15000, fire: 300000, ent: 350000 }` + `DEFAULT_CONSULTANTS_FEE_PCT = 0.025` (2.5% of Construction Cost D).
- **Observed Discrepancy:** Category C differed by `₹250,000` on defaults plus an unrequested `2.5%` consultants fee.
- **Root Cause:** Non-Excel default values and an invented 2.5% consultants fee.
- **Corrected Implementation:** Set `DEFAULT_ADDITIONAL_EXPENSES` to Excel values (`100000`, `25000`, `500000`, `300000`) and `DEFAULT_CONSULTANTS_FEE_PCT = 0`.
- **Regression Test:** `server/tests/excelGoldenMaster.test.js` (`GM-01`: `925000`).

### Discrepancy 6: Premature Rounding in Salable Unit Pricing (`FINANCIAL VIABILITY!H50:I52`)
- **Excel Formula:** `D50 = ('Area (SQ M)'!F68+'Area (SQ M)'!F69)*10.764` (`3083.96673`), `E50 = D50+300` (`3383.96673`), `H50 = E50*G50` (`20303800.38`), `I50 = H50*F50` (`60911401.14`)
- **Existing DS16 Formula:** `const effectiveAreaForPricing = hasFloorLink ? superSqft : roundTo(superSqft, 2);` (`feasibilityEngine.js:2082`)
- **Observed Discrepancy:** For manual/unlinked rows, `superSqft` was rounded to `3383.97` before multiplying by `6000 * 3`, yielding `60,911,460.00` instead of `60,911,401.14` (`+₹58.86` error).
- **Root Cause:** Premature 2-decimal rounding of intermediate area before price multiplication.
- **Corrected Implementation:** `const effectiveAreaForPricing = superSqft;` (full precision for all rows).
- **Regression Test:** `server/tests/excelGoldenMaster.test.js` (`Receipts, Loading (fixed & inherited), Super Built-up, Unit Price & Profit match Excel 10.764`).

### Discrepancy 7: Missing Dividing Factor Reconciliation (`Area (SQ M)!F33:F39`)
- **Excel Formula:** `F34=F32-F33`, `F35=F34/1.6`, `F36=F32-F35`, `F37=F10*1.1`, `F38=F10*0.3`, `F39=F35-F37-F38`
- **Existing DS16 Formula:** Not returned by `calculateAreaMetrics()` in `feasibilityEngine.js`.
- **Corrected Implementation:** Added `reconciliations` object to `calculateAreaMetrics()` return payload.
- **Regression Test:** `server/tests/excelGoldenMaster.test.js` (`Hidden-row Dividing Factor (1.6) & Paid FSI Required Reconciliation`).

---

## 3. Unresolved / Broken Excel Formulas (Documented, Not Invented)

- `PLOT NO. 01 Area (SQ ft)!A2`: `=#REF!`
- `PLOT NO. 01 Area (SQ ft)!F23:I23, F26:I26, F30:I31, F33:I34, F36:I36, K36, F38:F40, F43`: 33 cells referencing `Area (SQ M)!#REF!`
- `Area (SQ M)!K28:K30`: `=H28+#REF!+G28` (3 cells)
- `FINANCIAL VIABILITY!G40`: `=#REF!*5500` (1 cell)
- **Total Unresolved:** 38 cells across the 3 sheets.
