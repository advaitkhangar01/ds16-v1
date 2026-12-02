# DS16 — Excel Export Audit

**Document ID:** `docs/feasibility-rebuild/37_excel_export_audit.md`  
**Audit Date:** 2026-12-01  
**Service Audited:** [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js) (`generateFeasibilityExcelBuffer`)

---

## 1. Workbook Structure Verification

Actual `.xlsx` files were generated and inspected cell-by-cell using `ExcelJS` for:
1. **DB Project 413** (*Shaubhagya Sarita Residency*)
2. **Mixed Use Benchmark** (70/30 Mixed Use, 18m Road, Parking Floors, Floor-Linked Salable Units with Landowner deductions)

| Check | Result | Status |
|---|---|---|
| Worksheet Names | `Area (SQ M)`, `Area (SQ FT)`, `FINANCIAL VIABILITY` | **PASS** |
| Section Order & Hierarchy | Table 1 (`1..4, A..H`), Table 2 (6-Column Floor P-Line), Financial (`Cost A/B/RR`, `Sec A`, `Sec B`, `Sec C`, `H/D/Infra/Int/E/F/G`, `Receipts`, `Viability`) | **PASS** |
| Formula Errors (`#REF!`, `#VALUE!`, `#DIV/0!`) | 0 error cells across all 3 worksheets in both workbooks (42 + 95 + 85 = 222 formula cells in Project 413; 38 + 87 + 92 = 217 formula cells in Mixed Benchmark) | **PASS** |
| Dimensionless Ratio `TOTAL FSI` in `Area (SQ FT)` | Rows 16 (`E16`, `F16`) copy `'Area (SQ M)'!E16` / `F16` directly without multiplying by `10.7639104167` | **PASS** |
| Floor Table Weighted Avg Formula | Row `totalRowNum` Col 7 uses `IF(F{tot}>0,(D{tot}-E{tot})/F{tot},"—")` | **PASS** |

---

## 2. Cell-Level Formula, Cached Result & Formatting Defects Found

| # | Worksheet & Cell | Defect Description | Severity | Status |
|---|---|---|---|---|
| **1** | `Area (SQ M)`, `Area (SQ FT)`, `FINANCIAL VIABILITY` (`pageSetup`) | **Missing Print Area & Repeated Headers:** None of the 3 worksheets configure `pageSetup.printArea` or `pageSetup.printTitlesRow` (`titleRows`), so multi-page prints do not repeat table headers on subsequent pages. | **High** | **FAIL** |
| **2** | `FINANCIAL VIABILITY` Cell `E4` | **Missing Cached Formula Result:** Line 440 sets `{ formula: 'B4+C4+D4' }` without a `result` property (`result: undefined`), whereas all other formula cells provide cached `result` values. | **Low** | **FAIL** |
| **3** | `Area (SQ M)` Row 19 (`F19`) | **Manual Total P-Line Override Ignored by Formula:** When `is_proposed_pline_overridden = true`, `F19` uses formula `F15+F17+F18` (Table 1 formula) instead of the overridden `total_proposed_pline_override_sqm`, and `FINANCIAL VIABILITY` `H6` links to `'Area (SQ M)'!F19`, propagating the un-overridden value into Cost A, Cost B, and Statutory Charges in Excel. | **High** | **FAIL** |
| **4** | `FINANCIAL VIABILITY` Receipts `H{r}` & `I{r}` | **Missing `ROUND(..., 2)` on Unit Price Formula:** Line 844 uses `D{r}*G{r}` without `ROUND(D{r}*G{r}, 2)`. Because `feasibilityEngine.js` rounds `unitPrice` to 2 decimals before multiplying by `developerUnits`, Excel recalculation can diverge by paise/rupees from backend `developer_amount` when `D{r}` has >2 decimal places. | **Medium** | **FAIL** |

---

## 3. Application / Backend Parity

- **Mixed Use Benchmark Parity:**
  - `Area (SQ M)` Row 19: `2,763.900` vs Backend `2,763.90` (**Exact Match**).
  - `FINANCIAL VIABILITY` `I25` (Total A): `9,495,268.33` vs Backend `9,495,268.33` (**Exact Match**).
  - `FINANCIAL VIABILITY` `I26` (Cost of TDR B): `6,682,500.00` vs Backend `6,682,500.00` (**Exact Match**).
  - `FINANCIAL VIABILITY` `I43` (Total Project Cost): `104,170,768.33` vs Backend `104,170,768.33` (**Exact Match**).
  - `FINANCIAL VIABILITY` `I51` (Developer Receipts): `138,031,455.78` vs Backend `138,031,455.78` (**Exact Match**).
  - `FINANCIAL VIABILITY` `D56` (Profit): `33,860,687.45` vs Backend `33,860,687.45` (**Exact Match**).
- **Overall Excel Export Status:** **FAIL** (due to missing `printArea`/`printTitlesRow`, `F19` override formula mismatch, `E4` missing cached result, and `H{r}` unrounded `unit_price` formula).
