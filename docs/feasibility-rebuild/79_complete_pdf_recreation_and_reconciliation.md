# DS16 — Complete Feasibility PDF Recreation, Financial Calculation & Excel Reconciliation

**Document ID:** `docs/feasibility-rebuild/79_complete_pdf_recreation_and_reconciliation.md`  
**Date:** 2026-12-04  
**Mode:** Controlled Local Implementation, Report Generation & Isolated Testing (no production DB edits, no workbook edits, no git commit/push/deploy)  
**Final Verdict:** **CONDITIONAL PASS**

---

## 1. Files Inspected

- **Client Excel Workbook:** [`( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`](file:///d:/Freelance/ds16-v1/(%20AKSHAY%20GULHANE%20)%20Area%20Statement__25%20NOV._2026.xlsx) (`64,552` bytes; note `(2).xlsx` suffix does not exist in the workspace)
- **Existing Annotated PDF:** [`DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf`](file:///d:/Freelance/ds16-v1/DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf)
- **Previous Audits:** [`73_excel_to_ds16_complete_calculation_reconciliation.md`](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/73_excel_to_ds16_complete_calculation_reconciliation.md), [`75_pdf_generation_and_excel_reconciliation.md`](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/75_pdf_generation_and_excel_reconciliation.md), [`78_final_pdf_client_annotations_implementation.md`](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/78_final_pdf_client_annotations_implementation.md)
- **DS16 Backend Services:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js), [`feasibilityReportModel.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityReportModel.js), [`feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js)

---

## 2. Files Modified & Created

- **Modified:**
  - [`server/services/feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js) — Added configurable `financial.consultants_fee_pct` (2.5% default) and centralized `totalExpenses` (`= totalProjectCost`, non-duplicated aggregate).
  - [`server/services/feasibilityReportModel.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityReportModel.js) — Added `totalProposedTdrFactor`, `useLabel` (blank for Terrace), `marginHBy5Display`, dynamic Consultants Fees percentage, `carpetAreaSqm`, `viabilitySection.totalExpenses`, and `Saleable Components` spelling.
  - [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js) — Rebuilt 4-page Landscape layout with date+time stamp, dimensionless FSI Ratio callout, 7-column Table 2 (`Margin H/5: 36 m`), separate Section C table, unified `PROJECT DEVELOPMENT COSTS`, 9-column `RECEIPTS — SALEABLE UNITS COST`, `Concluding Statement`, and 4 equal-width Page 4 summary boxes.
  - [`server/scripts/generate-final-pdf-and-audit.js`](file:///d:/Freelance/ds16-v1/server/scripts/generate-final-pdf-and-audit.js) — Automated 3-level Excel-to-DS16-to-PDF reconciler, repeatability checker, and expense register generator.
- **Created Deliverables:**
  - [`server/scripts/reports/DS16_Area_Statement_and_Financial_Viability_Final.pdf`](file:///d:/Freelance/ds16-v1/server/scripts/reports/DS16_Area_Statement_and_Financial_Viability_Final.pdf)
  - [`server/scripts/reports/pdf-final-reconciliation.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/pdf-final-reconciliation.json)
  - [`server/scripts/reports/pdf-final-reconciliation.txt`](file:///d:/Freelance/ds16-v1/server/scripts/reports/pdf-final-reconciliation.txt)
  - [`server/scripts/reports/total-expenses-component-register.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/total-expenses-component-register.json)

---

## 3. Final Page Structure (4 Pages, Landscape)

| Page | Section Banner | Key Contents |
|---|---|---|
| **Page 1 of 4** | `DESIGN STUDIO 16 — AREA STATEMENT` | Project Identification (`Generated: 04 Dec 2026, 04:30 pm`), Table 1 (`PERMISSIBLE VS PROPOSED`), `TOTAL FSI RATIO (Dimensionless)` callout (`1.800` / `1.800`), Table 2 (7 columns: `Floor`, `Use`, `Height (m)`, `P-Line Area (m²)`, `Lobby Area (m²)`, `No. of Units`, `Built-up for Sale (1 Unit) (m²)`; `Terrace Floor` Use blank; `Margin H/5: 36 m`) |
| **Page 2 of 4** | `DESIGN STUDIO 16 — FINANCIAL VIABILITY` | Cost Norms (`RR Rate`, `Cost A`, `Cost B`), `SECTION A: STATUTORY CHARGES` (`Rs. 25,57,940.16`), `SECTION C: ADDITIONAL EXPENSES` (`Consultants Fees (2.5% of Construction) = Rs. 8,23,977.34`, `Total C = Rs. 14,98,977.34`) |
| **Page 3 of 4** | `DESIGN STUDIO 16 — PROJECT DEVELOPMENT COSTS & RECEIPTS` | Unified `PROJECT DEVELOPMENT COSTS` (`Rs. 7,08,81,666.71`), 9-column `RECEIPTS — SALEABLE UNITS COST` (`Period Required: 21-24 Months`, `Area (Sq. m)` + `Area (Sq. ft)`, `Total Receipts = Rs. 10,39,47,792.00`), `PROJECT VIABILITY SUMMARY` (`Profit = Rs. 3,30,66,125.29`), and `Concluding Statement` |
| **Page 4 of 4** | `FINANCIAL STATEMENT OF REDEVELOPMENT` | 4 horizontal summary boxes (`TOTAL PROJECT COST`, `TOTAL RECEIPTS`, `TOTAL EXPENSES`, `PROFIT`), `PLOT NO. 01`, `PLOT NO. 02`, and `COMBINED REDEVELOPMENT PROFIT SUMMARY` (`Rs. 15,17,67,753.00`) |

---

## 4. Expense Aggregation Definition & Total Expenses Calculation

Full register saved in [`server/scripts/reports/total-expenses-component-register.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/total-expenses-component-register.json):
- `totalExpenses = totalStatutoryDemandA (25,57,940.16) + costOfTdrB (7,26,554.42) + totalExpensesC (14,98,977.34) + costOfPlotH (2,00,52,735.09) + costOfConstructionD (3,29,59,093.70) + costOfInfrastructure (1,09,86,366.00) + costOfBasementE (0.00) + rentCostF (0.00) + stackedParkingCostG (21,00,000.00) + interestAmount (0.00) = Rs. 7,08,81,666.71`.
- `Consultants Fees (Rs. 8,23,977.34)` is already inside `totalExpensesC` (`alreadyCountedElsewhere: true`) and is never double-counted.
- `reconcilesExactly: true` (`totalExpenses === totalProjectCost === nonDuplicatedSum === 70881666.71`).

---

## 5. Financial Summary Values (Page 3 & Page 4)

| Metric | Page 3 Value | Page 4 Summary Box |
|---|---:|---:|
| **Total Project Cost** | `Rs. 7,08,81,666.71` | `Rs. 7,08,81,666.71` |
| **Total Receipts** | `Rs. 10,39,47,792.00` | `Rs. 10,39,47,792.00` |
| **Total Expenses** | `Rs. 7,08,81,666.71` (`totalExpenses`) | `Rs. 7,08,81,666.71` |
| **Profit (`Receipts − Cost`)** | `Rs. 3,30,66,125.29` | `Rs. 3,30,66,125.29` |
| **Plot 01 Expected Profit** | — | `Rs. 12,40,19,192.00` |
| **Plot 02 Expected Profit** | — | `Rs. 2,77,48,561.00` |
| **Total Profit from All Plots** | — | `Rs. 15,17,67,753.00` |

---

## 6. Excel-to-DS16-to-PDF Reconciliation & Known Differences

- **Reconciliation Files:** [`pdf-final-reconciliation.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/pdf-final-reconciliation.json) and [`pdf-final-reconciliation.txt`](file:///d:/Freelance/ds16-v1/server/scripts/reports/pdf-final-reconciliation.txt)
- **Total Checks:** `44` (`Missing in PDF: 0`, `Unexplained Differences: 0`, `Repeatability: true`)
  - **Exact Matches:** `25` (including Plot Area, Plottable Area, Basic/Paid/TDR Factors & Areas, FSI Ratio, Margin H/5, Terrace Floor, Labour Welfare Parking `Rs. 59,895.00`, Period `21-24 Months`, Plot 01 & Plot 02 values, Combined Profit)
  - **Within Tolerance:** `8` (`10.764` vs `10.7639104167` conversion factor and `1531.00` vs `1532.95` P-Line rounding)
  - **Manual Excel Override / Excel Formula Defect:** `3` (`Plan Registration` manually `0` in Excel vs `9,032.90` in DS16; `Security Deposit` capped at `75,000`; `Stacking Charges` capped at `50,000`)
  - **Explained Business-Rule Differences:** `8` (`2 × Single Slab` Infrastructure rule `Rs. 1,09,86,366.00` vs Excel `1 ×` `55,00,224.54`, plus cascading Statutory A, Total Project Cost, Total Expenses, Net Profit, and Page 4 Summary Boxes)
- **Missing / Excluded Fields:** `PARKING`, `FEES`, and `AREA SUBMISSION` Excel sheets are outside the Feasibility PDF scope; `Akshay Gulhane` is not in the local PostgreSQL DB, so an isolated fixture built from the Excel workbook was used.

---

## 7. Visual Inspection, Regression Tests & Final Verdict

- **Visual Inspection (150 DPI PNGs):** All 4 pages inspected — zero blank pages, zero clipped text, zero overlapping columns, zero horizontal overflow, clean date+time footer (`04 Dec 2026, 04:30 pm`).
- **Regression Tests:**
  - `tests/feasibilityPdfExcelReconciliation.test.js`, `tests/multiPlotRedevelopment.test.js`, `tests/businessRuleCorrectionsPhase2.test.js`, `tests/formulaRobustnessAndInvariants.test.js`: **4/4 suites passed, 32/32 tests passed**.
  - `totalExpenses` invariant verification across null/zero, overrides, and plot-cost exclusion: **PASS**.
- **Outstanding Client Decisions:** Confirm whether `(2).xlsx` exists outside the workspace.
- **Final Verdict:** **CONDITIONAL PASS** (all PDF recreation, `totalExpenses`, 4-box summary, 3-level reconciliation, visual, and regression checks pass; isolated fixture used in place of a local DB record and `(2).xlsx` filename not present in workspace).
