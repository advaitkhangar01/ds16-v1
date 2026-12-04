# DS16 — Final Feasibility PDF Rebuild, Financial Statement Integration & Excel Reconciliation

**Document ID:** `docs/feasibility-rebuild/78_final_pdf_client_annotations_implementation.md`  
**Date:** 2026-12-04  
**Mode:** Controlled Local Implementation, PDF Rebuild & Reconciliation (no production DB changes, no workbook edits, no git commit/push/deploy)  
**Overall Verdict:** **CONDITIONAL PASS**

---

## 1. Executive Summary

The DS16 Feasibility PDF report pipeline was rebuilt across [`server/services/feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js), [`server/services/feasibilityReportModel.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityReportModel.js), and [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js), and regenerated via [`server/scripts/generate-final-pdf-and-audit.js`](file:///d:/Freelance/ds16-v1/server/scripts/generate-final-pdf-and-audit.js) into [`server/scripts/reports/DS16_Area_Statement_and_Financial_Viability_Final.pdf`](file:///d:/Freelance/ds16-v1/server/scripts/reports/DS16_Area_Statement_and_Financial_Viability_Final.pdf) (**4 pages**, Landscape). All `42` Excel-to-PDF reconciliation checks are present (`Missing in PDF: 0`), repeatability verification passed (`true`), visual inspection of all 4 rendered pages passed with zero clipping/overlap, and `4/4` Jest regression suites (`32/32` tests) passed.

The verdict is **CONDITIONAL PASS** because `( AKSHAY GULHANE ) Area Statement__25 NOV._2026(2).xlsx` does not exist in the workspace; reconciliation was executed against [`( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`](file:///d:/Freelance/ds16-v1/(%20AKSHAY%20GULHANE%20)%20Area%20Statement__25%20NOV._2026.xlsx) (`64,552` bytes) using an isolated in-memory fixture (no local `Akshay Gulhane` DB record). All 4 Page 4 summary boxes — including `TOTAL EXPENSES` (`Rs. 7,08,81,666.71`) — are now dynamically calculated and reconciled.

---

## 2. Files Inspected

- [`( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`](file:///d:/Freelance/ds16-v1/(%20AKSHAY%20GULHANE%20)%20Area%20Statement__25%20NOV._2026.xlsx) (`AREA BASIC (SQ M)`, `P LINE AREA`, `FINANCIAL VIABILITY`, `PARKING`, `Financial Statement for Society`, etc.)
- [`DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf`](file:///d:/Freelance/ds16-v1/DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf)
- [`docs/feasibility-rebuild/75_pdf_generation_and_excel_reconciliation.md`](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/75_pdf_generation_and_excel_reconciliation.md)
- [`docs/feasibility-rebuild/77_pdf_terminology_and_excel_accuracy_correction.md`](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/77_pdf_terminology_and_excel_accuracy_correction.md)
- [`server/services/feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js)
- [`server/services/feasibilityReportModel.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityReportModel.js)
- [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js)

---

## 3. Files Modified & Created

- **Modified:**
  - [`server/services/feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js) — Added configurable `financial.consultants_fee_pct` (defaulting to `DEFAULT_CONSULTANTS_FEE_PCT * 100 = 2.5%`) and exposed `consultantsFeePct`.
  - [`server/services/feasibilityReportModel.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityReportModel.js) — Added `totalProposedTdrFactor` on Row D, `useLabel` (blank for Terrace) on `floorRows`, `marginHBy5Display` on `floorTotals`, dynamic `Consultants Fees (${pct}% of Construction)`, `carpetAreaSqm` on `evaluatedUnits`, and `Saleable Components` spelling on redevelopment rows.
  - [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js) — Removed `'Ratio'` from Sq.ft columns and added dimensionless FSI Ratio bar, rebuilt Table 2 with 7 columns (`Use` + `Margin H/5: 36 m`), split `SECTION C: ADDITIONAL EXPENSES` onto Page 2, consolidated `PROJECT DEVELOPMENT COSTS` onto Page 3, rebuilt `RECEIPTS — SALEABLE UNITS COST` with 9 columns (`Area (Sq. m)` added), added `Concluding Statement`, added 4 equal-width summary boxes on Page 4, and added `compact` table layout mode for clean 4-page pagination.
- **Created:**
  - [`server/scripts/generate-final-pdf-and-audit.js`](file:///d:/Freelance/ds16-v1/server/scripts/generate-final-pdf-and-audit.js)
  - [`server/scripts/reports/DS16_Area_Statement_and_Financial_Viability_Final.pdf`](file:///d:/Freelance/ds16-v1/server/scripts/reports/DS16_Area_Statement_and_Financial_Viability_Final.pdf)
  - [`server/scripts/reports/pdf-final-reconciliation.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/pdf-final-reconciliation.json)
  - [`server/scripts/reports/pdf-final-reconciliation.txt`](file:///d:/Freelance/ds16-v1/server/scripts/reports/pdf-final-reconciliation.txt)
  - [`server/scripts/reports/pdf-terminology-audit.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/pdf-terminology-audit.json)

---

## 4. Final Page Structure (4 Pages, Landscape)

| Page | Banner | Sections |
|---|---|---|
| **Page 1 of 4** | `DESIGN STUDIO 16 — AREA STATEMENT` | Project Information (`Date: 04 Dec 2026`), Table 1 (`PERMISSIBLE VS PROPOSED`), `TOTAL FSI RATIO (Dimensionless)` bar, Table 2 (7-column Floor-wise P-Line including `Ground Floor: Parking`, `1st–6th Floor: Residential`, `Terrace Floor` with blank `Use`, `Margin H/5: 36 m`) |
| **Page 2 of 4** | `DESIGN STUDIO 16 — FINANCIAL VIABILITY` | Cost Norms header (`RR Rate`, `Cost A`, `Cost B`), `SECTION A: STATUTORY CHARGES` (14 items, `Rs. 25,57,940.16`), `SECTION C: ADDITIONAL EXPENSES` (7 items, `Rs. 14,98,977.34`) |
| **Page 3 of 4** | `DESIGN STUDIO 16 — PROJECT DEVELOPMENT COSTS & RECEIPTS` | Unified `PROJECT DEVELOPMENT COSTS` (`Rs. 7,08,81,666.71`), 9-column `RECEIPTS — SALEABLE UNITS COST` (`Period Required: 21-24 Months`, `Rs. 10,39,47,792.00`), `PROJECT VIABILITY SUMMARY` (`Profit: Rs. 3,30,66,125.29`), and dynamic `Concluding Statement` |
| **Page 4 of 4** | `FINANCIAL STATEMENT OF REDEVELOPMENT` | 4 horizontal summary boxes (`TOTAL PROJECT COST`, `TOTAL RECEIPTS`, `TOTAL EXPENSES`, `PROFIT`), `PLOT NO. 01`, `PLOT NO. 02`, and `COMBINED REDEVELOPMENT PROFIT SUMMARY` (`Rs. 15,17,67,753.00`) |

---

## 5. Terminology Changes

Full register saved in [`server/scripts/reports/pdf-terminology-audit.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/pdf-terminology-audit.json). Key changes:
- Removed `Live (ds16-engine-2.2.0)` and internal engine/database identifiers.
- Corrected `Plotable area` → `Plottable Area`, `Total Builtup Area` → `Total Built-up Area`, `Salable` → `Saleable`, `Unresolved`/`Unattributed` → `Not Provided`/`Not Linked`.
- Removed word `Ratio` from Sq.ft columns on `TOTAL FSI Ratio` and added explicit dimensionless FSI ratio callout.

---

## 6. New Table Columns

- **Table 2 (Floor-wise Proposed P-Line):** Added `2. Use` column in exact order: `1. Floor`, `2. Use`, `3. Height (m)`, `4. P-Line Area (m²)`, `5. Lobby Area (m²)`, `6. No. of Units`, `7. Built-up for Sale (1 Unit) (m²)`. `Terrace Floor` is visible with a completely blank `Use` cell.
- **Receipts — Saleable Units Cost:** Added `Area (Sq. m)` immediately before `Area (Sq. ft)` in exact 9-column order: `Sr.`, `Particular`, `Area (Sq. m)`, `Area (Sq. ft)`, `Super Built-up Area`, `Units`, `Rate/Sq. ft`, `Unit Price`, `Amount (Rs.)`. Both area columns are sourced from `carpet_area_sqm` (`1 sq. m = 10.7639104167 sq. ft`).

---

## 7. Cost Table Consolidation

`Cost of Plot (H)` and `Cost of Construction (D)` now appear together in the unified `PROJECT DEVELOPMENT COSTS` table on Page 3 alongside `Statutory Charges (A)`, `Cost of TDR (B)`, `Additional Expenses (C)`, `Cost of Infrastructure Construction`, `Cost of Basement Construction`, `Rent`, `Stacked Parking`, and `Interest`, summing transparently to `TOTAL PROJECT COST = Rs. 7,08,81,666.71` with zero duplication.

---

## 8. Consultants Fees Implementation

`feasibilityEngine.js` now reads optional `financial.consultants_fee_pct` (defaulting to `2.5%` via `DEFAULT_CONSULTANTS_FEE_PCT * 100`) and computes `Consultants Fees = Cost of Construction × (fee_pct / 100)`. `feasibilityReportModel.js` renders the percentage dynamically (`Consultants Fees (2.5% of Construction) = Rs. 8,23,977.34`), rather than hardcoding `2.5%`.

---

## 9. TDR and FSI Verification

- `D1` Regular TDR (`Elig 0.100 / Prop 0.100`): `53.227 m²` (`572.94 sq. ft`)
- `D2` Slum TDR (`Elig 0.100 / Prop 0.100`): `53.227 m²` (`572.94 sq. ft`)
- `D` Total TDR (`Road 0.200 / Elig 0.200 / Prop 0.200`): `106.455 m²` (`1,145.87 sq. ft`) — reconciles `D1 + D2 = D`.
- `TOTAL FSI RATIO (Dimensionless)`: Permissible = `1.800`, Proposed = `1.800` (`Total Built-up Area 958.094 m² / Plottable Area 532.274 m²`).

---

## 10. Page 4 Summary Boxes & Expense Aggregation Mapping

Four equal-width rectangular boxes in one horizontal row:
1. `TOTAL PROJECT COST`: `Rs. 7,08,81,666.71` (matches Page 3)
2. `TOTAL RECEIPTS`: `Rs. 10,39,47,792.00` (matches Page 3)
3. `TOTAL EXPENSES`: `Rs. 7,08,81,666.71` (exposed as `financialMetrics.totalExpenses` / `viabilitySection.totalExpenses`, equal to the non-duplicated complete expense aggregate `totalProjectCost`)
4. `PROFIT`: `Rs. 3,30,66,125.29` (matches Page 3 Project Viability Summary)

### Documented Expense-Component Mapping (`totalExpenses`)

| Component | Source Field (`financialMetrics`) | Calculated Amount (Rs.) | Inclusion Status | Parent Aggregate | Duplicate-Counting Protection |
|---|---|---:|---|---|---|
| Statutory Charges (Section A, 14 items) | `totalStatutoryDemandA` | `25,57,940.16` | Included | `totalProjectCost` / `totalExpenses` | Summed once via `totalStatutoryDemandA` |
| Cost of TDR (Section B) | `costOfTdrB` | `7,26,554.42` | Included | `totalProjectCost` / `totalExpenses` | Summed once via `costOfTdrB.effective` |
| Additional Expenses (Section C: Minor, BPMS, Airport NOC, Fire NOC, Entertainment, Consultants Fees, Extra Stamp Duty, Advocate Fees) | `totalExpensesC` (incl. `consultantsFees`) | `14,98,977.34` | Included | `totalProjectCost` / `totalExpenses` | Consultants Fees (`8,23,977.34`) is inside `totalExpensesC`; not added separately |
| Cost of Construction (Section D) | `costOfConstructionD` | `3,29,59,093.70` | Included | `totalProjectCost` / `totalExpenses` | Summed once via `costOfConstructionD.effective` |
| Cost of Basement Construction (Section E) | `costOfBasementE` | `0.00` | Included (`0`) | `totalProjectCost` / `totalExpenses` | Preserves explicit `0` |
| Rent (Section F) | `rentCostF` | `0.00` | Included (`0`) | `totalProjectCost` / `totalExpenses` | Preserves explicit `0` |
| Stacked Parking (Section G) | `stackedParkingCostG` | `21,00,000.00` | Included | `totalProjectCost` / `totalExpenses` | Summed once via `stackedParkingCostG.effective` |
| Cost of Plot (Section H) | `costOfPlotH` | `2,00,52,735.09` | Included (toggleable) | `totalProjectCost` / `totalExpenses` | `0` when `is_cost_of_plot_included === false` |
| Cost of Infrastructure Construction | `costOfInfrastructure` | `1,09,86,366.00` | Included | `totalProjectCost` / `totalExpenses` | `2 × 255.17 m² × Rs. 21,527.82`, summed once |
| Interest | `interestAmount` | `0.00` | Included (`0`) | `totalProjectCost` / `totalExpenses` | Preserves `0` / `null -> 0` |
| **Total Expenses (`totalExpenses`)** | **`totalExpenses`** | **`7,08,81,666.71`** | **Complete Aggregate** | **Matches `totalProjectCost`** | **Never adds `totalProjectCost` to constituents** |

---

## 11. Multi-Plot Financial Statement

Both `PLOT NO. 01` and `PLOT NO. 02` are rendered from `Financial Statement for Society!C5:D24` with all 6 rows (`Liaisoning Cost: Rs. 9,25,000.00` each; `Expected Profit: Rs. 12,40,19,192.00` and `Rs. 2,77,48,561.00`), and `TOTAL PROFIT FROM ALL PLOTS = Rs. 15,17,67,753.00`, kept independent from project-level Profit (`Rs. 3,30,66,125.29`).

---

## 12. Excel-to-PDF Reconciliation

- **Reports:** [`pdf-final-reconciliation.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/pdf-final-reconciliation.json) and [`pdf-final-reconciliation.txt`](file:///d:/Freelance/ds16-v1/server/scripts/reports/pdf-final-reconciliation.txt)
- **Total Values Reconciled:** `42`
  - **Exact Matches:** `25`
  - **Tolerance Matches:** `8`
  - **Explained Differences (Excel caps/manual overrides/2× Infra rule & cascades, incl. Page 4 `TOTAL EXPENSES`):** `9`
  - **Business Rule Confirmation Required:** `0`
  - **Unexplained Differences:** `0`
  - **Missing in PDF:** `0`

---

## 13. Visual Inspection Results

All 4 pages were rendered to PNG at 150 DPI via PyMuPDF and visually inspected:
- Zero blank pages, zero clipped text, zero overlapping columns, zero horizontal overflow, and zero orphan headings.
- Repeatability check (two identical runs with fixed `generatedAt`) confirmed identical page count (`4`) and identical extracted text (`Repeatability: true`).

---

## 14. Regression Results

Executed Jest suites from `server/`:
- `tests/feasibilityPdfExcelReconciliation.test.js`
- `tests/multiPlotRedevelopment.test.js`
- `tests/businessRuleCorrectionsPhase2.test.js`
- `tests/formulaRobustnessAndInvariants.test.js`

**Result:** **4/4 Test Suites passed, 32/32 Tests passed** (`--runInBand --no-coverage --silent`).

---

## 15. Outstanding Business Decisions

1. **Workbook Suffix `(2).xlsx`:** Confirm if a newer `(2).xlsx` workbook exists outside the repository; current reconciliation used `( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`.

---

## 16. Final Verdict

**CONDITIONAL PASS** — All confirmed client annotations, table restructurings, dynamic formulas/labels (including `totalExpenses` on Page 4), 4-page layout, multi-plot statements, repeatability, visual checks, and regression tests pass; only the `(2).xlsx` filename difference vs the repository workbook remains documented.
