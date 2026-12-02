# DS16 — Final Calculation and Export Acceptance Report

**Document ID:** `docs/feasibility-rebuild/40_final_calculation_and_export_acceptance_report.md`  
**Audit Date:** 2026-12-01  
**Project:** Design Studio 16 CRM (`d:\Freelance\ds16-v1`)  
**Scope:** Area Statement, Financial Viability, Excel Export, PDF Export, Save/Reload Integrity

---

## 1. Executive Summary

A read-only source code, mathematical, database, and actual-artifact (`.xlsx` & `.pdf`) audit was conducted across the Area Statement and Financial Viability module.

- **Core Calculation Engine (`server/services/feasibilityEngine.js`):** Single authoritative backend engine confirmed. All core formulas (Plot Area inheritance, Net Plotable Area, Basic/Paid FSI, 5-tier TDR Road Matrix with 24m = 1.10, Gunthewari Slum-only eligibility, Mixed-Use Primary FSI allocation with 60%/80% ancillary, 6-column Floor P-Line with parking-only exclusion and weighted-average per-unit saleable area, Statutory Charges A, Cost of Plot lump-sum toggle, Sales Receipts with landowner exclusion, and Project Profit/ROI) **mathematically match** independent reference calculations across all tested cases.
- **Exports & Secondary Gaps:** Inspecting actual generated `.xlsx` and `.pdf` files exposed **critical PDF pagination/orientation defects** and **Excel formula/print-setup gaps**, plus **two functional/UI gaps** (independent Proposed Ancillary Utilisation editing per §4.9, and UI rendering of `has_basis_drift`).

**Overall Acceptance Recommendation:** **CONDITIONAL HOLD — Remediate Critical/High Defects Before Final Sign-Off.**

---

## 2. Summary of Audit Results by Phase

| Audit Phase | Area | Status | Key Findings |
|---|---|---|---|
| **Phase 1** | Source Code & Data Flow | **PASS** | Single authoritative backend engine (`feasibilityEngine.js`); no competing frontend math |
| **Phase 2** | Area Statement Formulas | **FAIL (Partial)** | §4.1–§4.8 **PASS**; §4.9 (Independent Proposed Ancillary Utilisation edit/override) **FAIL**; §4.10 (Row H override vs Table 1 `E+G1+G2` divergence) **FAIL** |
| **Phase 3** | Floor-Wise P-Line | **PASS** | Exact 6 columns, parking-only exclusion, 15% lobby default + override, weighted avg Col 6, `±0.05 m²` tolerance, `H/5` margin |
| **Phase 4** | Financial Viability | **FAIL (Minor)** | All 12 statutory formulas, Cost A/B/D decoupling, Cost of Plot toggle, Receipts, Profit/ROI **PASS**; UI missing `has_basis_drift` warning (§6.4) |
| **Phase 5** | Save, Reload & Data Integrity | **FAIL (Minor)** | Optimistic locking, explicit `0`, snapshots **PASS**; multi-endpoint `handleSaveAll` can leave `statement.version` stale if `PUT /financial` fails |
| **Phase 6** | Excel Export (`.xlsx`) | **FAIL** | Values match backend; 0 `#REF!`/`#DIV/0!` errors; **FAIL** on missing `printArea`/`printTitlesRow`, `F19` override formula mismatch, `E4` missing cached result, unrounded `unit_price` (`H{r}`) |
| **Phase 7** | PDF Export (`.pdf`) | **FAIL (Critical)** | Numeric values match backend; **CRITICAL FAIL**: footer at `y = height - 20` triggers 3 extra blank pages (6 pages instead of 3); **HIGH FAIL**: `drawPdfTable` `addPage()` flips Portrait overflow to Landscape; Summary table splits across pages |
| **Phase 8** | Export Modal & Print | **NOT TESTED (Live)** | Code-verified `ModalPortal` & `GanttExportModal` locks/cleanup; live browser print interaction not executed |
| **Phase 9** | Independent Math Verification | **PASS** | 4 representative cases (incl. DB Project 413) verified to 0.00 difference |
| **Phase 10** | Test Suites, Build & Lint | **PASS (Feasibility)** | Backend Jest: 29/31 suites (384/386 tests) passed; **all feasibility suites passed** (2 non-feasibility failures: `tasks.test.js`, `phase5ValidationAndAggregates.test.js`). Frontend ESLint: 0 errors. Vite build: passed in 8.51s |

---

## 3. Critical & High-Priority Defects Register

| Priority | Defect | Affected File(s) |
|---|---|---|
| **Critical** | PDF footer drawn inside bottom margin (`doc.page.height - 20 < height - 28`) appends extra blank pages (doubling 3 pages to 6) | [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L1215-L1220) |
| **High** | PDF `drawPdfTable` calls `doc.addPage()` without `{ size: 'A4', layout: currentLayout }`, flipping Portrait Financial Viability overflow pages to Landscape | [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L935) |
| **High** | Excel `Area (SQ M)` `F19` uses `F15+F17+F18` even when manual Total P-Line Override (`is_proposed_pline_overridden`) is active | [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L181) |
| **High** | Excel worksheets lack `pageSetup.printArea` and `printTitlesRow` for repeated headers on multi-page prints | [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L72-L80) |
| **High** | Proposed Ancillary Utilisation (§4.9) is strictly derived and cannot be independently edited/zeroed/overridden in the green Proposed Utilization section | [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1188-L1203), [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L555-L655) |
| **Medium** | Excel Receipts `H{r}` (`D{r}*G{r}`) lacks `ROUND(..., 2)`, risking paise/rupee drift vs backend `unitPrice` | [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L844) |
| **Medium** | PDF `PROJECT VIABILITY SUMMARY` splits mid-table; `drawPdfTable` uses `.fill().stroke()` instead of `.fillAndStroke()` and fixed `rowH = 16` | [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L940-L1000) |
| **Medium** | `FinancialViabilityForm.jsx` does not display `has_basis_drift` warning when underlying calculated basis changes > ₹1 after an override | [`client/src/components/projects/feasibility/FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx) |
| **Medium** | `handleSaveAll` updates `statement.version` only after `PUT /financial`, risking stale version 409 on retry if `PUT /financial` fails | [`client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L454-L520) |
| **Low** | Excel `FINANCIAL VIABILITY` cell `E4` (`=B4+C4+D4`) omits cached `result` value | [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L440) |

---

## 4. Recommended Correction Order (Next Implementation Phase)

1. **Fix PDF Export Pagination & Orientation (`feasibilityExportService.js`):**
   - Pass `{ lineBreak: false }` or position footer within printable area (`doc.page.height - 26` with `margins.bottom: 30`) so PDFKit never spawns blank trailing pages.
   - Preserve current page `layout` (`'portrait'` vs `'landscape'`) in `drawPdfTable` when calling `doc.addPage()`, keep `PROJECT VIABILITY SUMMARY` together on one page, and use `.fillAndStroke()`.
2. **Fix Excel Export Formulas & Print Setup (`feasibilityExportService.js`):**
   - Add `printArea` and `printTitlesRow` on all 3 worksheets; add cached `result` to `E4`; wrap Receipts `H{r}` in `ROUND(D{r}*G{r}, 2)`; handle `is_proposed_pline_overridden` in `F19` / `H6`.
3. **UI & Save Resilience (`AreaFeasibilityTab.jsx`, `FinancialViabilityForm.jsx`):**
   - Render `has_basis_drift` badge/warning on overridden Financial rows.
   - Immediately update `statement.version` (and `draftRef.current.statement.version`) right after `PUT /area` succeeds.
4. **Clarify & Implement §4.9 (if approved by client):**
   - Confirm whether Proposed Residential/Commercial Ancillary Area should remain strictly derived from Primary FSI × 60%/80% or support independent Architect/Admin overrides (with explicit zero, max permissible cap, reset, and audit log).

---

## 5. Remaining Unresolved Business Questions

1. **Proposed Ancillary Utilisation (§4.9):** Should Architect/Admin be able to independently override Proposed Residential Ancillary Area and Proposed Commercial Ancillary Area (including explicit `0`), or should they remain strictly derived from `Proposed Primary FSI × Allocation % × (60% / 80%)`?
2. **Auto-Suggestion Heuristic for Paid FSI vs TDR:** Confirm whether sequential shortfall filling (`Basic -> Paid FSI up to 0.50 -> Eligible TDR`) is final or if the legacy `1.6` dividing factor / `0.30` TDR heuristic from the historical workbook is ever required.
3. **24m Road Width TDR (`1.10` vs `1.15`):** Confirmed `1.10` is current DS16 default; confirm no project-specific exception is needed.
