# DS16 — PDF Export Audit

**Document ID:** `docs/feasibility-rebuild/38_pdf_export_audit.md`  
**Audit Date:** 2026-12-01  
**Service Audited:** [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js) (`generateFeasibilityPdfBuffer`, `drawPdfTable`)  
**Modal & Print Audited:** [`GanttExportModal.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/timeline/GanttExportModal.jsx), [`ModalPortal.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/ui/ModalPortal.jsx), [`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx)

---

## 1. Page-by-Page Inspection of Generated PDFs

Actual PDFs (`project_413.pdf` and `mixed_benchmark.pdf`) were generated and inspected using `pypdf`:

### 1.1 `project_413.pdf` & `mixed_benchmark.pdf` Page Breakdown
- **Page 1 (`842 × 595 pt`, A4 Landscape):** `DESIGN STUDIO 16 — AREA STATEMENT` (Table 1 + Table 2 Floor-wise P-Line). All values match backend snapshot.
- **Page 2 (`595 × 842 pt`, A4 Portrait):** `DESIGN STUDIO 16 — FINANCIAL VIABILITY` (Section A, Sections B–H, Receipts, and rows 1–2 of `PROJECT VIABILITY SUMMARY`).
- **Page 3 (`842 × 595 pt`, A4 Landscape — WRONG ORIENTATION!):** Continuation of `PROJECT VIABILITY SUMMARY` (rows 3–4: Profit & ROI).
- **Pages 4, 5, 6 (Extra Blank Pages with Footer Only):** Contain only `Design Studio 16 (DS16) — Feasibility Report | Page 1 of 3` .. `Page 3 of 3`!

---

## 2. Critical & High-Priority PDF Layout Defects Found

| # | Defect | Root Cause (`feasibilityExportService.js`) | Impact | Status |
|---|---|---|---|---|
| **1** | **3 Extra Blank Pages Appended (6 pages instead of 3)** | Lines 1215–1220 draw the page footer at `y = doc.page.height - 20`, which is inside the bottom margin (`bottom: 28`). PDFKit automatically triggers `doc.addPage()` for each page's footer text. | Every exported PDF has double the page count with trailing blank pages containing only footer text. | **FAIL (Critical)** |
| **2** | **Portrait-to-Landscape Orientation Flip on Page Break** | `drawPdfTable` (lines 935, 966, 986) calls `doc.addPage()` with no arguments. Because the document was initialized as `layout: 'landscape'`, overflowing Portrait Financial Viability tables flip Page 3 back to Landscape (`842 × 595 pt`). | Financial Viability continuation pages render in wrong orientation. | **FAIL (High)** |
| **3** | **Small Summary Table Splits Mid-Table** | `PROJECT VIABILITY SUMMARY` (4 rows) starts near the bottom of Page 2 and splits 2 rows on Page 2 and 2 rows on Page 3. | Totals/summary split across pages. | **FAIL (Medium)** |
| **4** | **PDFKit `.fill().stroke()` Path Consumption & Fixed Row Height** | `drawPdfTable` calls `doc.rect(...).fill(bg).stroke('#CBD5E1')` (lines 940, 949, 971) instead of `fillAndStroke`, and uses fixed `rowH = 16` without measuring wrapped text height. | Cell borders may not stroke after `.fill()`; long wrapped labels can clip/overlap. | **FAIL (Medium)** |

---

## 3. PDF / Backend Value Parity

Despite the pagination/layout defects, **all numeric values** extracted from Page 1–3 of both `project_413.pdf` and `mixed_benchmark.pdf` matched the backend `areaMetrics` and `financialMetrics` snapshots identically (Plot Area, Net Plotable, Basic/Paid/TDR, Ancillary, P-Line, Floor-wise values, Statutory A, Costs B–H, Receipts, Profit, ROI %).

---

## 4. Export Modal & Print Functionality Audit (Phase 8)

- **Project Timeline ([`GanttExportModal.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/timeline/GanttExportModal.jsx) + [`ModalPortal.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/ui/ModalPortal.jsx)):**
  - **Code Verified:** `ModalPortal` renders once via `createPortal` into `document.body`, stabilizes `onCloseRef` & `disableCloseRef` so `Escape` listener does not thrash, tracks `mouseDownOnBackdropRef`, and restores `document.body.style.overflow` via `openModalCount`. `GanttExportModal` uses `exportLockRef` & `printLockRef` to prevent duplicate requests, and cleans up `ds16-print-modal-only` on `afterprint` and unmount.
  - **Live Browser Interaction:** **NOT TESTED** in a live browser session during this read-only code/export audit (requires interactive UI verification).
- **Area & Financial Feasibility ([`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx)):**
  - Direct blob download buttons (`Excel (.xlsx)`, `PDF`) guarded by `exportLockRef.current` and `disabled={!!exportingType || saving}` to prevent duplicate requests.
