# DS16 — Feasibility PDF Rebuild & Excel Reconciliation Report

**Document ID:** `docs/feasibility-rebuild/52_pdf_excel_reconciliation_and_redesign.md`  
**Date:** 2026-12-02  
**Verdict:** **CONDITIONAL PASS** (Pending client confirmation/schema mapping for `Liaisoning Cost` in Financial Statement of Redevelopment)

---

## 1. Phase 0 — Read-Only Audit Findings & Root Causes

### 1.1 Reference PDF Inspection (`DS16_Feasibility_Report_PLot_No_146__Dabha.pdf`)
| Page | Dimensions | Orientation | Content Observed | Defect |
|---|---|---|---|---|
| Page 1 | `841.89 × 595.28 pt` | Landscape | Area Statement (Table 1 + Table 2) | None |
| Page 2 | `595.28 × 841.89 pt` | Portrait | Financial Viability (Sec A, B–H, Receipts) | Switched to Portrait; missing `Unit Price` column; used `Dev Units` / `Developer Amount` / `Total Developer Receipts` |
| Page 3 | `595.28 × 841.89 pt` | Portrait | Project Viability Summary | Portrait orientation; used `Receipts (Developer)` |
| Pages 4–6 | Mixed (L/P/P) | Mixed | Footer-only blank pages (`Page 1 of 3` .. `Page 3 of 3`) | Unwanted trailing blank pages |

### 1.2 Root Causes Identified in Code
1. **Mixed Orientation (`server/services/feasibilityExportService.js`):** `generateFeasibilityPdfBuffer` explicitly called `doc.addPage({ size: 'A4', layout: 'portrait', ... })` before Section 2 (Financial Viability).
2. **Trailing Blank / Footer-Only Pages (`server/services/feasibilityExportService.js`):** The footer stamping loop called `doc.text(..., 28, doc.page.height - 20, { lineBreak: false })` while `doc.page.margins.bottom` was `28`. Because `doc.page.height - 20 > doc.page.maxY()`, PDFKit triggered `doc.addPage()` before honoring `lineBreak: false`, appending one blank page per content page.
3. **Missing `Unit Price` Column in PDF Receipts:** PDF Receipts table had 7 columns instead of 8 (omitted `Unit Price`).
4. **Missing `FINANCIAL STATEMENT OF REDEVELOPMENT` Section:** Neither PDF nor Excel rendered Section 4.
5. **Non-Read-Only Export Query (`server/routes/feasibility.js`):** `resolveExportData()` without `snapshotId` called `getRecalculatedFeasibility()`, which could execute `UPDATE project_area_statements SET plot_area_sqm = ...` during export, and lacked `REPEATABLE READ` snapshot isolation against concurrent edits.

---

## 2. Common Report Data Model (`server/services/feasibilityReportModel.js`)

Created `buildFeasibilityReportModel(data, options)` as the single authoritative read-only report model consumed by both `generateFeasibilityExcelBuffer` and `generateFeasibilityPdfBuffer`:
- Consumes `areaMetrics` and `financialMetrics` directly from [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js) without reimplementing formulas.
- Records report metadata: `projectId`, `projectName`, `location`, `snapshotId`, `version`, `engineVersion`, `businessRuleVersion`, `configVersion`, and `generatedAt`.
- Distinguishes `calculated`, `override`, `override_zero`, `explicit_zero`, `configured`, `unconfigured` (`null`), and `unresolved` values without substituting arbitrary defaults.

---

## 3. Page Orientation, Section Order & Pagination Rules

Every PDF page uses **A4 Landscape** (`841.89 × 595.28 pt`, margins `top: 28, bottom: 38, left: 28, right: 28`):
1. **SECTION 1 — AREA STATEMENT:** Project identity & configuration, Table 1 (Permissible vs Proposed Sq.m & Sq.ft), Table 2 (Floor-wise Proposed P-Line).
2. **SECTION 2 — FINANCIAL VIABILITY:** Area/Cost overview, Section A (Statutory Charges including `AMALGAMATION CHARGES` and `RAIN WATER HARVESTING CHARGES`), Sections B–H + Infra + Interest, Receipts — Salable Units Cost (`Particular`, `Area (Sq fts)`, `Super B/Up Area`, `Units`, `Rate/ Sq ft`, `Unit Price`, `Amount (Rs.)`, `Total Receipts`, zero `Dev`/`Developer` labels).
3. **SECTION 3 — PROJECT VIABILITY SUMMARY:** `Project Cost`, `Total Receipts`, `Profit (Receipts - Cost)` — no ROI.
4. **SECTION 4 — FINANCIAL STATEMENT OF REDEVELOPMENT (Final Section):** Independent per-plot 6-row tables (`PLOT NO. 01`, `PLOT NO. 02`, ...) + dynamic combined profit summary (`TOTAL PROFIT FROM PLOT NO. 01 & 02`). Empty plots are omitted.

Pagination rules implemented in `drawPdfTable`:
- Continuation pages always use `PDF_PAGE_OPTIONS` (`layout: 'landscape'`) and draw a continuation section banner.
- Table column headers repeat automatically on continuation pages.
- Section/table titles stay attached to at least the first data row; `keepTogether: true` keeps summary and plot tables intact.
- `totalRow` is kept together with the final data row when near the page bottom.
- Footer stamping temporarily sets `doc.page.margins.bottom = 0` before drawing at `doc.page.height - 22` with `lineBreak: false`, eliminating all blank pages.

---

## 4. Excel & Web Application Reconciliation Register

| Section | Values Reconciled (Web App / Engine / Excel / PDF) | Status |
|---|---|---|
| Area Statement | Plot Area, Plotable, Basic FSI, Paid FSI, Regular/Slum/Total TDR, Primary FSI, Ratio, Comm/Res Ancillary, Total P-Line (Sq.m & Sq.ft) | **Reconciled** |
| Floor-wise P-Line | Height (m), P-Line Area, Lobby Area, No. of Units, Built-up for Sale (1 Unit), Total Saleable, Area Balance, Margin H/5 | **Reconciled** |
| Statutory Charges (Sec A) | All 14 items including `AMALGAMATION CHARGES` & `RAIN WATER HARVESTING CHARGES`, Calculated, Effective, Total Section A | **Reconciled** |
| Additional Expenses (Sec C) | Minor, BPMS, Airport NOC, Fire NOC, Entertainment, Consultants (2.5%), Extra Stamp Duty, Advocate Fees, Total C | **Reconciled** |
| Development Costs (B, D–H, Infra, Int) | TDR Cost B, Plot Cost H, Construction D, Infrastructure (2×Slab), Interest, Basement E, Rent F, Stacked Parking G, Total Project Cost | **Reconciled** |
| Receipts | Particular, Area (Sq fts), Super B/Up Area, Units (Owner excluded), Rate/Sq ft, Unit Price, Amount (Rs.), Total Receipts | **Reconciled** |
| Project Viability | Project Cost, Total Receipts, Profit (Receipts - Cost); ROI suppressed | **Reconciled** |
| Redevelopment Statement | Per-plot 6 components + combined profit sum (`D_plot1 + D_plot2 + ...`) | **Reconciled** (see §5 for `Liaisoning Cost`) |

---

## 5. Redevelopment Statement Field Mapping & Unresolved Fields

| Particular | Source / Mapping | Status |
|---|---|---|
| Cost of Construction | `financialMetrics.costOfConstructionD` | Mapped |
| Cost of TDR | `financialMetrics.costOfTdrB` | Mapped |
| Sanctioning Cost | `financialMetrics.totalStatutoryDemandA` | Mapped |
| Liaisoning Cost | `financial.liaisoning_cost` if present; otherwise `Unresolved (Not Mapped)` | **UNRESOLVED** |
| Rent to be Given | `financialMetrics.rentCostF` | Mapped |
| Expected Profit from Salable Components | `financialMetrics.netProfit` (`Total Receipts - Total Project Cost`) | Mapped (uses existing approved Project Viability Profit; no new formula invented) |

---

## 6. Multi-Plot Handling & Read-Only Snapshot Safety

- **Architecture:** Each plot is stored as an independent project record with its own `project_area_statements` and `project_financial_viabilities`. Multi-plot redevelopment exports accept `?plotProjectIds=id1,id2,...` (or `options.plots`).
- **Isolation:** Each plot's `areaMetrics` and `financialMetrics` are computed independently; plot values are never mixed; empty plots are excluded; combined profit equals the exact sum of included plot profits.
- **Read-Only & Concurrent Edit Safety:** [`resolveExportData`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L2420) executes inside `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`, guaranteeing zero database mutations and consistent point-in-time reads across concurrent edits.

---

## 7. Verification & Rendered PDF Previews

### 7.1 Automated Test Results
Executed `npm test -- --testPathPatterns="feasibility|businessRule|criticalArea|ancillary|finalCalculation|parkingOnly|projectPlotArea|scopeCorrection"`:
- **11 Test Suites Passed, 0 Failed**
- **147 Tests Passed, 0 Failed** (including new [`feasibilityPdfExcelReconciliation.test.js`](file:///d:/Freelance/ds16-v1/server/tests/feasibilityPdfExcelReconciliation.test.js))

### 7.2 Generated Scenario PDFs & Visual Inspection
All 6 scenario PDFs were generated and rendered to PNGs via `pymupdf` and visually inspected:
- `01_one_plot.pdf` — 4 pages (`841.89 × 595.28`), 0 blank pages
- `02_two_plot.pdf` — 4 pages (`841.89 × 595.28`), 0 blank pages
- `03_large_floor_count.pdf` (25 floors) — 6 pages (`841.89 × 595.28`), repeating table headers verified
- `04_long_financial_tables.pdf` — 6 pages (`841.89 × 595.28`), 0 blank pages
- `05_missing_optional_expenses.pdf` — 4 pages (`841.89 × 595.28`), unconfigured fields shown as `—`
- `06_explicit_zero_overrides.pdf` — 4 pages (`841.89 × 595.28`), explicit `0` preserved as `Rs. 0.00`

---

## 8. Production Safety Confirmation & Final Verdict

- **No production data mutated:** All tests ran against isolated test project records cleaned up in `afterAll`.
- **No destructive migrations, resets, or deployments performed.**
- **Final Verdict:** **CONDITIONAL PASS** — Ready for review; awaiting explicit approval before deployment and confirmation on `Liaisoning Cost` schema mapping.
