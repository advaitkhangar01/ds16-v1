# DS16 — Complete PDF Report Generation & Excel-to-PDF Reconciliation

**Document ID:** `docs/feasibility-rebuild/75_pdf_generation_and_excel_reconciliation.md`  
**Date:** 2026-12-04  
**Mode:** Local Report Generation & Read-Only Reconciliation (no production DB, workbook, or DS16 formulas modified)  
**Production Deployment:** Not Authorized  
**Overall Verdict:** **CONDITIONAL PASS**  

---

## 1. Source Workbook & Project Identification

- **Source Workbook:** `( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx` (`64,552` bytes, SHA-256: `3886B938F77A913B4B772395A37C38BA82222DB6706B8B24E9CD4FD6FC0B0D80`).
- **Source Project Identification:** Local PostgreSQL was queried read-only (`projects` table); no `Akshay Gulhane` record existed locally. Therefore, per safety rules, an **isolated in-memory project fixture** was constructed directly from the 25 mapped inputs of `( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx` (`MR. AKSHAY GULHANE — PLOT NO. 145/146`, `MAUZA - DABHA, TAH.-DIST - NAGPUR`, `plot_area_sqm = 532.2743`).
- **PDF Implementation Inspected:**
  - [`server/services/feasibilityReportModel.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityReportModel.js) (`buildFeasibilityReportModel`)
  - [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L1276-L1552) (`generateFeasibilityPdfBuffer`)
- **Automated Generator & Reconciler:** [`server/scripts/generate-and-reconcile-pdf.js`](file:///d:/Freelance/ds16-v1/server/scripts/generate-and-reconcile-pdf.js)

---

## 2. Generated PDF Overview & Page-by-Page Contents

- **Primary PDF:** [`server/scripts/reports/DS16_Area_Statement_and_Financial_Viability.pdf`](file:///d:/Freelance/ds16-v1/server/scripts/reports/DS16_Area_Statement_and_Financial_Viability.pdf)
- **Final Page Count:** **4 pages** (all Landscape, vector searchable text, `Page 1 of 4` .. `Page 4 of 4` footer).

| Page | Section(s) | Key Contents Rendered |
|---|---|---|
| **Page 1** | `DESIGN STUDIO 16 — AREA STATEMENT` | Project identity banner (`MR. AKSHAY GULHANE — PLOT NO. 145/146`, `MAUZA - DABHA, TAH.-DIST - NAGPUR`, `Use: Residential`, `Regular Plot`, `Live (ds16-engine-2.2.0)`); **Table 1** (Area Statement Permissible vs Proposed in Sq.m & Sq.ft, Basic/Paid/TDR, Ancillary 60%/80%, Total P-Line `1,532.940 m²` / `16,500.43 sq ft`); **Table 2** (Floor-wise 6-column P-Line: `Stilt Parking` `0.00 (Excl.)`, `1st`–`5th Floor` `284.89 m²` × `4` units, `6th Floor` `106.54 m²` × `2` units, Total `18.00 m`, `1,531.00 m²`, `229.63 m²` Lobby, `22` units, `Avg: 59.153 m²`). |
| **Page 2** | `DESIGN STUDIO 16 — FINANCIAL VIABILITY` | Cost Norms header (`RR Rate: Rs. 10,500.00 / sq m`, `Cost A Rate: Rs. 15,000.00`, `Cost B Rate: Rs. 26,620.00`); **Section A: Statutory Charges & NMC Demand** (all 14 items, Total A = `Rs. 24,98,045.16`); **Sections B through H** (Cost of TDR `Rs. 7,26,554.42`, Additional Expenses C `Rs. 14,98,977.34`, Cost of Plot H `Rs. 2,00,52,735.09`). |
| **Page 3** | `DESIGN STUDIO 16 — FINANCIAL VIABILITY (CONT.)` & `PROJECT VIABILITY SUMMARY` | Continuation of Sections B–H (`Cost of Construction D` `Rs. 3,29,59,093.70`, `Infrastructure` `Rs. 1,09,86,366.00`, `Stacked Parking G` `Rs. 21,00,000.00`, **Total Project Cost** `Rs. 7,08,21,771.71`); **Receipts — Salable Units Cost** (`21-24 Months`, 6 Residential unit rows, `22` units, **Total Receipts** `Rs. 10,39,47,792.00`); **Project Viability Summary** (Cost, Receipts, **Profit** `Rs. 3,31,26,020.29`, no ROI). |
| **Page 4** | `FINANCIAL STATEMENT OF REDEVELOPMENT` | `PLOT NO. 01` & `PLOT NO. 02` (`Liaisoning Cost: Rs. 9,25,000.00` each; `Expected Profit: Rs. 12,40,19,192.00` & `Rs. 2,77,48,561.00`; `Unattributed` for non-linked cost rows); **Combined Redevelopment Profit Summary** (`TOTAL PROFIT FROM ALL PLOTS: Rs. 15,17,67,753.00`). |

---

## 3. Excel Worksheet-to-PDF Mapping

| Excel Worksheet | PDF Representation | Status |
|---|---|---|
| `AREA BASIC (SQ M)` | Page 1 — Table 1 & Table 2 | **Represented** |
| `PLOT NO. 01 Area (SQ ft)` | Page 1 — Sq.ft columns in Table 1 (`#REF!` cells excluded) | **Represented** |
| `FINANCIAL VIABILITY` | Pages 2–3 — Cost Norms, Sections A–H, Receipts, Viability Summary | **Represented** |
| `Financial Statement for Society` | Page 4 — Financial Statement of Redevelopment (2 plots + Combined Profit) | **Represented** |
| `AREA DISTRIBUTION` | Partial (Unit counts, Lobby, Saleable area in Table 2 & Receipts) | **Partial** |
| `P LINE AREA` | Summarized per-floor in Table 2; CAD sub-deductions excluded | **Partial** |
| `PARKING` | Excluded (`calculateParkingRequirements` is out of DS16 scope) | **Excluded (Documented)** |
| `FEES` | Excluded (Consultant stage payment schedule not in Feasibility PDF model) | **Excluded (Documented)** |
| `AREA SUBMISSION` | Excluded (Authority submission form / signatures not in Feasibility PDF) | **Excluded (Documented)** |
| `INDEX` | Excluded (CAD drawing index) | **Excluded (Documented)** |

---

## 4. Cell-Level Reconciliation Summary

- **Machine-Readable Report:** [`server/scripts/reports/excel-to-pdf-reconciliation.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/excel-to-pdf-reconciliation.json)
- **Human-Readable Report:** [`server/scripts/reports/excel-to-pdf-reconciliation.txt`](file:///d:/Freelance/ds16-v1/server/scripts/reports/excel-to-pdf-reconciliation.txt)
- **Total Values Compared:** `36`
  - **Passed (Exact / Within Tolerance in both DS16 & PDF):** `27`
  - **Explained Differences (Audit 73 Known Rules / Excel Defects):** `9`
  - **Missing in PDF:** `0`
  - **Unexplained Differences:** `0`

### Verification of Known Audit 73 Differences in PDF

| Excel Cell | Metric | Excel Value | DS16 & PDF Value | PDF Page | Treatment Verified |
|---|---|---:|---:|---:|---|
| `J13` | Plan Registration | `₹0.00` | `Rs. 9,032.90` | Page 2 | Excel `J13` manually 0; PDF prints DS16 formula (`1,531 × 5.90`) |
| `J14` | Security Deposit | `₹2,29,942.50` | `Rs. 75,000.00` | Page 2 | Excel omits cap; PDF enforces `MAX RS 75,000.00` |
| `J15` | Stacking Charges | `₹1,14,971.25` | `Rs. 50,000.00` | Page 2 | Excel omits cap; PDF enforces `MAX RS 50,000.00` |
| `J16` | Ancillary Area Charges | `₹6,03,599.06` | `Rs. 6,02,805.00` | Page 2 | Floor-distributed `574.10 m²` vs Excel `574.86 m²` |
| `J26` | Labour Welfare Parking | `₹59,895.00` | `Rs. 0.00` | Page 2 | Excel hardcoded `225 m²`; DS16 manual `0` |
| `J27` | Total Statutory A | `₹27,70,569.83` | `Rs. 24,98,045.16` | Page 2 | Explained cascade of `J13`, `J14`, `J15`, `J16`, `J26` |
| `J40` | Cost of Infrastructure | `₹55,00,224.54` | `Rs. 1,09,86,366.00` | Page 3 | DS16 `2 × 255.17 m² × Rs. 21,527.82` vs Excel `1 × L6` |
| `J45` | Total Project Cost | `₹6,35,51,631.71` | `Rs. 7,08,21,771.71` | Page 3 | Explained cascade of `J27` & `J40` |
| `D70` | Net Profit | `₹4,03,97,123.59` | `Rs. 3,31,26,020.29` | Page 3 | Explained cascade (`10,39,47,792.00 - 7,08,21,771.71`) |

---

## 5. Visual Inspection Results (All 4 Pages Rendered at 150 DPI)

All 4 pages were rendered to PNG via PyMuPDF and visually inspected:
- **Zero** blank pages, clipped text, overlapping columns, split headings, or broken page numbers.
- All tables have repeated headers on continuation pages (Page 3), right-aligned monetary values (`Rs. ...`), consistent units, and clear totals/subtotals.
- **Minor Observation:** The PDF footer/banner displays `Live (ds16-engine-2.2.0)` and `Page X of 4`, but does not include a generation timestamp/date.

---

## 6. Final Verdict & Recommendations

**Verdict: CONDITIONAL PASS**
- The generated 4-page PDF accurately represents all supported DS16 Area Statement, Floor-wise P-Line, Statutory Charges, Development Costs, Receipts, Project Viability, and Multi-Plot Redevelopment sections with `0` missing or unexplained values.
- **Recommended Next Steps (Separate Approval Required):**
  1. Add a generation date/timestamp to the PDF footer in `feasibilityExportService.js`.
  2. Confirm with the client whether `PARKING`, `FEES`, or `AREA SUBMISSION` sections should be added to the Feasibility PDF or remain separate modules.
