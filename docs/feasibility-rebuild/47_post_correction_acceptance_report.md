# DS16 — Post-Correction Business Rule Acceptance Report

**Document ID:** `docs/feasibility-rebuild/47_post_correction_acceptance_report.md`  
**Date:** 2026-12-02  
**Phase:** Controlled Business-Rule Correction Phase — Final Verification & Acceptance  
**Scope:** Area Statement & Financial Viability (`server/`, `client/`, DB Migration `044`, Excel & PDF Exports)  

---

## 1. Executive Verdict

**OVERALL STATUS:** **PASS (All Approved Correction Scope Items Verified)**  
**Production Deployment:** **HOLD — Awaiting Separate Explicit Deployment Approval**

All 6 approved correction areas have been implemented, migrated, and independently verified against automated tests, cell-level Excel assertions, page-level PDF assertions, save/reload persistence, and historical snapshot preservation.

---

## 2. Correction-by-Correction Verification (`PASS` / `FAIL` / `REQUIRES CLARIFICATION`)

| # | Scope Item | Status | Evidence & Implementation Summary |
|---|---|---|---|
| **1** | **Independent Residential & Commercial Proposed Ancillary Editing** | **PASS** | Migration `044` added nullable `proposed_residential_ancillary_sqm` & `proposed_commercial_ancillary_sqm` to `project_area_statements`. [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js) preserves `suggestedResidentialAncillarySqm` & `suggestedCommercialAncillarySqm`, validates against permissible ancillary potential, supports explicit `0` and reset (`null`), recalculates floor P-Lines & Financial `ANCILLARY_CHARGES`. [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx#L810-L895) exposes independent inputs + reset buttons. Verified in `businessRuleCorrections.test.js` (§1 & §5). |
| **2** | **Unapproved ROI Calculation Removed** | **PASS** | [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1937-L1942) sets `roiPct: null`, `roiApproved: false` while preserving `totalProjectCost`, `totalReceipts`, and `netProfit`. Removed `ROI (%)` row from [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L1236-L1242), Excel `FINANCIAL VIABILITY`, PDF `PROJECT VIABILITY SUMMARY`, and `/export` JSON. Verified in `businessRuleCorrections.test.js` (§2 & §4). |
| **3** | **Excel Export Corrections** | **PASS** | [`feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js): `'Area (SQ M)'!F19` reflects manual Row H overrides; `F17`/`F18` reflect edited ancillary values; Receipts `H{r}` uses `ROUND(D{r}*G{r},2)`; `'FINANCIAL VIABILITY'!E4` includes cached `result`; `printArea` and `printTitlesRow` configured on all 3 worksheets. Original workbook structure preserved. Verified via ExcelJS inspection in `businessRuleCorrections.test.js` (§4). |
| **4** | **PDF Export Corrections** | **PASS** | [`feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L932-L1245): `drawPdfTable` preserves `doc.page.layout` on overflow pages (Portrait stays Portrait), uses `.fillAndStroke()`, computes dynamic row heights, keeps `PROJECT VIABILITY SUMMARY` together, and footer uses `lineBreak: false` so zero trailing blank pages are spawned. Verified in `businessRuleCorrections.test.js` (§4). |
| **5** | **Calculation & Data Integrity** | **PASS** | Removed dead `dividing_factor`/`0.30` math (`baseDividingFactorSqm`, `tdrOfPlotSqm`, `paidFsiRequiredSqm`) from `feasibilityEngine.js`; removed legacy `cost_of_basement`/`rent_amount`/`stacked_parking_cost` zero-fallbacks; added `has_basis_drift` warning badges in [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L86-L118); updated `statement.version` immediately after `PUT /area` in [`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx#L455-L462). |
| **6** | **Snapshot Versioning (Backward-Compatible)** | **PASS** | Migration `044` added nullable `engine_version`, `business_rule_version`, `config_version` to `project_feasibility_snapshots`. `POST /snapshots` records `ENGINE_VERSION` (`ds16-engine-2.1.0`), `BUSINESS_RULE_VERSION` (`ds16-rules-2026.2`), and `getConfigVersion()` (`UDCPR_2020_NMC_STANDARD@2020.1`). Historical snapshots remain untouched and export their preserved metrics. Verified in `businessRuleCorrections.test.js` (§5). |
| **—** | **ROI Denominator Business Definition** | **REQUIRES CLARIFICATION** | Intentionally left unimplemented per §2/§7 until client/architect formally approves the canonical ROI denominator. |

---

## 3. Regression & Build Verification Results

### 3.1 Backend Jest Suite (`cd server && npx jest --runInBand --silent --forceExit`)
- **Total:** **32 passed, 2 failed, 34 total suites** | **400 passed, 2 failed, 402 total tests**
- **Feasibility & Timeline Suites:** **13 / 13 PASSED (100%)**:
  - `businessRuleCorrections.test.js` (6/6 tests) — **PASS**
  - `criticalAreaCorrection.test.js` — **PASS**
  - `equalPlineDistribution.test.js` — **PASS**
  - `feasibilityCalculationsParity.test.js` — **PASS**
  - `finalCalculationLogicVerification.test.js` — **PASS**
  - `manewadaBenchmark.test.js` — **PASS**
  - `parkingOnlyFloorPlineExclusion.test.js` — **PASS**
  - `projectPlotAreaReconciliation.test.js` — **PASS**
  - `remediationDefects.test.js` — **PASS**
  - `scopeCorrectionRebuild.test.js` — **PASS**
  - `statutoryOverridesAndPlotRemoval.test.js` — **PASS**
  - `tdrSplitAndOverrides.test.js` — **PASS**
  - `timelineAndFeasibility.test.js` — **PASS**
- **Investigation of the 2 Pre-Existing Non-Feasibility Failures (Unrelated `tasks` Module):**
  1. `tests/phase5ValidationAndAggregates.test.js`: `POST /api/tasks` returned `"Validation failed"` instead of `"project_id and title are required"` in log-only Zod test.
  2. `tests/tasks.test.js`: `PATCH /api/tasks/:task_id` returned `403 "Access denied: you are not assigned to this task or its project"` (from `accessControl` middleware) instead of `"Only task creator or Admin can modify task details"`.
  *(Per mandatory execution rules, unrelated DS16 modules were not modified.)*

### 3.2 Frontend Build (`cd client && npm run lint; npm run build`)
- **Vite Production Build:** **PASS** (`✓ built in 17.44s`, 0 errors).
- **ESLint:** 0 errors in any feasibility file (2 pre-existing errors in `NotificationContext.jsx`).

---

## 4. Database Migration Applied (Local / Dev Only)
- [`044_feasibility_snapshot_versioning_and_ancillary.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/044_feasibility_snapshot_versioning_and_ancillary.sql) applied cleanly via `npm run migrate`.
- Down script available at [`044_feasibility_snapshot_versioning_and_ancillary.down.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/down/044_feasibility_snapshot_versioning_and_ancillary.down.sql).
- Zero existing rows truncated, reseeded, or rewritten.
