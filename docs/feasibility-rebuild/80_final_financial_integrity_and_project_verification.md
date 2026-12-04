# DS16 — Audit 80: Final Financial Integrity and Actual Project Data Verification

**Document ID:** `docs/feasibility-rebuild/80_final_financial_integrity_and_project_verification.md`  
**Date:** 2026-12-04  
**Mode:** Read-Only Verification Audit (no production DB edits, no workbook edits, no formula changes, no git commit/push/deploy)  
**Reference Implementation:** [`docs/feasibility-rebuild/79_complete_pdf_recreation_and_reconciliation.md`](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/79_complete_pdf_recreation_and_reconciliation.md)  
**Final Verdict:** **CONDITIONAL PASS** (Financial integrity and PDF verification **PASS**; Actual saved project data verification in local DB **BLOCKED** — isolated Excel fixture used)

---

## 1. Sources Inspected

- [`server/scripts/reports/total-expenses-component-register.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/total-expenses-component-register.json)
- [`server/scripts/reports/pdf-final-reconciliation.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/pdf-final-reconciliation.json)
- [`server/scripts/reports/pdf-final-reconciliation.txt`](file:///d:/Freelance/ds16-v1/server/scripts/reports/pdf-final-reconciliation.txt)
- [`server/scripts/reports/DS16_Area_Statement_and_Financial_Viability_Final.pdf`](file:///d:/Freelance/ds16-v1/server/scripts/reports/DS16_Area_Statement_and_Financial_Viability_Final.pdf) (4 pages, extracted programmatically via PyMuPDF)
- [`server/services/feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js), [`server/services/feasibilityReportModel.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityReportModel.js), [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js)
- [`( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`](file:///d:/Freelance/ds16-v1/(%20AKSHAY%20GULHANE%20)%20Area%20Statement__25%20NOV._2026.xlsx) (`FINANCIAL VIABILITY!C26:J27`)
- Local PostgreSQL `projects` table (read-only query)

---

## 2. Investigation of ₹59,895.00 Difference (`7,08,21,771.71` vs `7,08,81,666.71`)

**Root Cause:** The `₹59,895.00` difference is **not** a duplicate. Audit 75 excluded `LABOUR_WELFARE_PARKING` (`Rs. 0.00`), whereas Audits 77–79 restored the manual Excel charge from `FINANCIAL VIABILITY!J26` (`Rs. 59,895.00`) and included it **exactly once**.

### End-to-End Trace

| Stage | Source / Formula | Audit 75 (Excluded) | Audit 79/80 (Included Once) | Delta |
|---|---|---:|---:|---:|
| 1. Parking-Area Source | `FINANCIAL VIABILITY!F26` (`225 m² × Cost-B Rs. 26,620/m²`) | `0.00` (manual `0`) | `225 m²` (`59,89,500.00` basis) | `+59,89,500.00` |
| 2. Labour Welfare Parking | `H26 = F26 × 0.01`, `J26 = H26` (`LABOUR_WELFARE_PARKING`) | `Rs. 0.00` | `Rs. 59,895.00` | `+Rs. 59,895.00` |
| 3. Statutory Charges (Sec A) | `totalStatutoryDemandA` (`SUM(Items 1..14)`) | `Rs. 24,98,045.16` | `Rs. 25,57,940.16` | `+Rs. 59,895.00` |
| 4. Total Project Cost | `A + B + C + D + E + F + G + H + Infra + Interest` | `Rs. 7,08,21,771.71` | `Rs. 7,08,81,666.71` | `+Rs. 59,895.00` |
| 5. Total Expenses | `financialMetrics.totalExpenses` (`= totalProjectCost`) | *Not defined* | `Rs. 7,08,81,666.71` | N/A |
| 6. Project Profit | `Total Receipts (10,39,47,792.00) − Total Project Cost` | `Rs. 3,31,26,020.29` | `Rs. 3,30,66,125.29` | `-Rs. 59,895.00` |
| 7. Page 4 Summary Boxes | `TOTAL PROJECT COST` / `TOTAL EXPENSES` / `PROFIT` | *No boxes in Audit 75* | `7,08,81,666.71` / `7,08,81,666.71` / `3,30,66,125.29` | Exact match |

---

## 3. Audit of `totalExpenses` & Non-Duplicated Aggregation Proof

From [`total-expenses-component-register.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/total-expenses-component-register.json):

| Component | Source Field | Amount (Rs.) | Included | Parent Aggregate | Counted Elsewhere? |
|---|---|---:|---|---|---|
| Statutory Charges (Section A) | `totalStatutoryDemandA` | `25,57,940.16` | Yes | `totalProjectCost` | No |
| Cost of TDR (Section B) | `costOfTdrB` | `7,26,554.42` | Yes | `totalProjectCost` | No |
| Additional Expenses (Section C) | `totalExpensesC` | `14,98,977.34` | Yes | `totalProjectCost` | No |
| *Consultants Fees (2.5%)* | `consultantsFees` | *`8,23,977.34`* | *Via Sec C* | *`totalExpensesC`* | ***Yes (protected)*** |
| Cost of Plot (Section H) | `costOfPlotH` | `2,00,52,735.09` | Yes | `totalProjectCost` | No |
| Cost of Construction (Section D) | `costOfConstructionD` | `3,29,59,093.70` | Yes | `totalProjectCost` | No |
| Infrastructure Construction | `costOfInfrastructure` | `1,09,86,366.00` | Yes | `totalProjectCost` | No |
| Basement Construction (Sec E) | `costOfBasementE` | `0.00` | Yes | `totalProjectCost` | No |
| Rent (Section F) | `rentCostF` | `0.00` | Yes | `totalProjectCost` | No |
| Stacked Parking (Section G) | `stackedParkingCostG` | `21,00,000.00` | Yes | `totalProjectCost` | No |
| Interest | `interestAmount` | `0.00` | Yes | `totalProjectCost` | No |
| **Non-Duplicated Sum** | **`totalExpenses`** | **`7,08,81,666.71`** | **Exact** | **`=== totalProjectCost`** | **`reconcilesExactly: true`** |

---

## 4. Actual Project Data Verification (`BLOCKED`)

- **Check Executed:** Read-only query on local PostgreSQL `projects` table (`16` total rows) searching for `%gulhane%`, `%dabha%`, or `%145%`.
- **Result:** `DB_PROJECTS_MATCH: []` (0 matching rows).
- **Status:** **BLOCKED** — No saved `Akshay Gulhane` project exists in the local non-production database, and `( AKSHAY GULHANE ) Area Statement__25 NOV._2026(2).xlsx` does not exist in the workspace. Therefore, all generated PDF figures are verified against the **isolated in-memory fixture** built from [`( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`](file:///d:/Freelance/ds16-v1/(%20AKSHAY%20GULHANE%20)%20Area%20Statement__25%20NOV._2026.xlsx), never misrepresented as live DB records.

---

## 5. Page 4 Summary Boxes & Final PDF Verification

Programmatic text extraction of all **4 pages** of [`DS16_Area_Statement_and_Financial_Viability_Final.pdf`](file:///d:/Freelance/ds16-v1/server/scripts/reports/DS16_Area_Statement_and_Financial_Viability_Final.pdf) confirmed:
- **Page 3 ↔ Page 4 Consistency:**
  - `TOTAL PROJECT COST`: `Rs. 7,08,81,666.71` (Page 3 = Page 4)
  - `TOTAL RECEIPTS`: `Rs. 10,39,47,792.00` (Page 3 = Page 4)
  - `TOTAL EXPENSES`: `Rs. 7,08,81,666.71` (`viabilitySection.totalExpenses === totalProjectCost`)
  - `PROFIT`: `Rs. 3,30,66,125.29` (`10,39,47,792.00 − 7,08,81,666.71`, Page 3 = Page 4)
- **Plot-wise vs Project-level Separation:** `PLOT NO. 01` Expected Profit (`Rs. 12,40,19,192.00`) + `PLOT NO. 02` Expected Profit (`Rs. 2,77,48,561.00`) = `TOTAL PROFIT FROM ALL PLOTS: Rs. 15,17,67,753.00`, kept completely separate from project-level Profit (`Rs. 3,30,66,125.29`).
- **All Required Elements Verified:**
  - 7-column Table 2 (`Floor`, `Use`, `Height (m)`, `P-Line Area (m²)`, `Lobby Area (m²)`, `No. of Units`, `Built-up for Sale (1 Unit) (m²)`), `Ground Floor: Parking`, `1st–6th Floor: Residential`, `Terrace Floor` with blank `Use`, `Margin H/5: 36 m`.
  - Dimensionless `TOTAL FSI RATIO` (`1.800` / `1.800`), `'Ratio'` removed from Sq.ft columns.
  - `Consultants Fees (2.5% of Construction) = Rs. 8,23,977.34`.
  - Consolidated `PROJECT DEVELOPMENT COSTS` (`Cost of Plot` + `Cost of Construction` in same table).
  - 9-column `RECEIPTS — SALEABLE UNITS COST` (`Area (Sq. m)` + `Area (Sq. ft)`, `Period Required: 21-24 Months`, `Total Receipts = Rs. 10,39,47,792.00`).
  - `Concluding Statement` below Project Viability Summary.
  - Reconciliation (`44` checks, `0` missing, `0` unexplained) & Repeatability (`PASS`).

---

## 6. Final Verdict

**CONDITIONAL PASS** — Financial integrity, `₹59,895.00` single-inclusion trace, `totalExpenses` non-duplicated aggregation (`Rs. 7,08,81,666.71`), Page 3 ↔ Page 4 consistency, and all 4 PDF pages **PASS**; actual saved project verification in the database is **BLOCKED** (no `Akshay Gulhane` record in local DB, so isolated Excel fixture was used).
