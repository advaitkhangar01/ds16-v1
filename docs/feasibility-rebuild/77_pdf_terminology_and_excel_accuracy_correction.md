# DS16 — PDF Terminology Cleanup, Excel Data Accuracy & Financial Reconciliation

**Document ID:** `docs/feasibility-rebuild/77_pdf_terminology_and_excel_accuracy_correction.md`  
**Date:** 2026-12-04  
**Mode:** Controlled PDF Terminology, Mapping & Export Correction (no calculation formulas, business rules, workbook, or production DB modified)  
**Production Deployment:** Not Authorized  
**Final Verdict:** **CONDITIONAL PASS**  

---

## 1. Source Files Inspected

- **Current PDF Inspected:** [`DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf`](file:///d:/Freelance/ds16-v1/DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf) (`11,607` bytes, 4 pages)
- **Excel Reference Inspected:** [`( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`](file:///d:/Freelance/ds16-v1/(%20AKSHAY%20GULHANE%20)%20Area%20Statement__25%20NOV._2026.xlsx) (`64,552` bytes; note `(2).xlsx` suffix does not exist in repo, this is the exact workbook present)
- **Export Code Updated:**
  - [`server/services/feasibilityReportModel.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityReportModel.js)
  - [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js)

---

## 2. Terminology Register (Removed, Renamed, Corrected, Retained)

| Page | Current Term | Issue | Recommended Term | Action |
|---|---|---|---|---|
| 1, 4 | `Live (ds16-engine-2.2.0)` | Technically internal | `Date: 04 Dec 2026` | **Replaced** internal engine identifier with report generation date |
| 1 | `Plotable area` | Incorrect spelling | `Plottable Area` | **Corrected** |
| 1 | `Total Builtup Area (B+C+D)` | Incorrect spelling | `Total Built-up Area (B+C+D)` | **Corrected** |
| 1 | `TOTAL FSI Ratio` | Correct and necessary | `TOTAL FSI Ratio` | **Retained** |
| 2 | `SECTION A: STATUTORY CHARGES & NMC DEMAND` | Redundant local shorthand | `SECTION A: STATUTORY CHARGES` | **Simplified** |
| 2 | `NMC / DEMAND RS (TOTAL SECTION A)` | Unclear terminology | `TOTAL STATUTORY CHARGES (SECTION A)` | **Renamed** |
| 3 | `RECEIPTS — SALABLE UNITS COST` | Incorrect spelling | `RECEIPTS — SALEABLE UNITS COST` | **Corrected** |
| 3 | `Period Required: —` | Missing data mapping | `Period Required: 21-24 Months` | **Mapped** from `FINANCIAL VIABILITY!I50` |
| 3 | `Area (Sq fts)`, `Super B/Up Area`, `Rate/ Sq ft` | Inconsistent units | `Area (sq. ft)`, `Super Built-up Area`, `Rate / sq. ft` | **Standardized** |
| 3 | `RESIDENTIAL UNITS 101 (Residential)` | Redundant | `RESIDENTIAL UNITS 101` | **Removed** duplicate `(Residential)` suffix |
| 3 | `Sr. = 3` on `Total Receipts` | Misleading Excel row artifact | Blank `Sr.` | **Removed** |
| 4 | `Unresolved (Not Mapped)` / `Unattributed (No Plot Source)` | Technically internal | `Not Provided` / `Not Linked` (or mapped Excel values) | **Replaced** |
| 1–4 | Footer missing generation date | Missing | Include generation date in footer | **Added** (`04 Dec 2026`) |

---

## 3. Project Identity, Building Use & Data Accuracy Fixes

- **Building Use Investigation (`Use: Residential`):** Verified in `( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`: `AREA BASIC (SQ M)` specifies `Commercial = 0%`, `Residential = 60%` Ancillary, and `FINANCIAL VIABILITY` prices `22` Residential Units (`101–106`). The `AREA DISTRIBUTION` worksheet contains an older unlinked Commercial/Mixed layout with `#REF!` errors. Therefore `Use: Residential` is accurate for Option 01.
- **Period Required (`FINANCIAL VIABILITY!I50`):** Corrected from `—` to `21-24 Months`.
- **Infrastructure Cost (`FINANCIAL VIABILITY!I40`):** The previous `DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf` used `Rs. 10,764.00 / sq m` (`₹1,000 / sq ft`, half of `I40 = ₹2,000 / sq ft`). With the verified `I40` rate (`₹2,000 / sq ft = Rs. 21,527.82 / sq m`) and the approved `2 × Single Slab P-Line` rule, the authoritative DS16 PDF outputs `2 × 255.17 m² × Rs. 21,527.82 = Rs. 1,09,86,366.00`.
- **Labour Welfare on Parking Area (`FINANCIAL VIABILITY!J26`):** Preserved at `Rs. 59,895.00` (matching Excel's manual `225 m²` parking basis).
- **Financial Statement of Redevelopment (Page 4):** Corrected from 1 empty plot (`Rs. 0.00`) to **2 plots** (`PLOT NO. 01` and `PLOT NO. 02`) with all 6 rows populated from `Financial Statement for Society!C5:D24`:
  - `PLOT NO. 01`: Construction `Rs. 34,08,45,618.00`, TDR `Rs. 8,68,33,328.00`, Sanctioning `Rs. 6,44,61,186.00`, Liaisoning `Rs. 9,25,000.00`, Rent `Rs. 1,82,16,000.00`, Expected Profit `Rs. 12,40,19,192.00`.
  - `PLOT NO. 02`: Construction `Rs. 8,10,40,944.00`, TDR `Rs. 1,56,54,026.00`, Sanctioning `Rs. 1,95,19,797.00`, Liaisoning `Rs. 9,25,000.00`, Rent `Rs. 30,24,000.00`, Expected Profit `Rs. 2,77,48,561.00`.
  - `TOTAL PROFIT FROM ALL PLOTS`: `Rs. 15,17,67,753.00`.
  - *Schema Gap Note:* `project_redevelopment_plots` in PostgreSQL currently persists `liaisoning_cost` and `expected_profit_salable` per plot, while `cost_of_construction`, `cost_of_tdr`, `sanctioning_cost`, and `rent_to_be_given` are derived from `parent_project` or `linked_project` (not stored as manual overrides on unattributed DB rows).

---

## 4. Verification & Deliverables

- **Corrected PDF:** [`server/scripts/reports/DS16_Area_Statement_and_Financial_Viability_Corrected.pdf`](file:///d:/Freelance/ds16-v1/server/scripts/reports/DS16_Area_Statement_and_Financial_Viability_Corrected.pdf) (`4` pages, visually inspected at 150 DPI — zero clipping, zero overlap, zero missing sections).
- **Terminology Register:** [`server/scripts/reports/pdf-terminology-audit.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/pdf-terminology-audit.json)
- **Reconciliation Reports:** [`server/scripts/reports/excel-to-pdf-correction-reconciliation.json`](file:///d:/Freelance/ds16-v1/server/scripts/reports/excel-to-pdf-correction-reconciliation.json) and [`server/scripts/reports/excel-to-pdf-correction-reconciliation.txt`](file:///d:/Freelance/ds16-v1/server/scripts/reports/excel-to-pdf-correction-reconciliation.txt) (`27/27` mapped checks present in PDF, `0` missing).
- **Jest Regression (`feasibilityPdfExcelReconciliation.test.js`, `multiPlotRedevelopment.test.js`):** **PASS (2/2 suites, 7/7 tests)**.
- **Final Verdict:** **CONDITIONAL PASS** (PDF terminology and Excel mapping corrected; `project_redevelopment_plots` schema support for manual per-plot Construction/TDR/Sanctioning/Rent overrides remains an optional future enhancement if needed for unlinked plots).
