# DS16 — Final Business Rule Acceptance Report

**Document ID:** `docs/feasibility-rebuild/46_final_business_rule_acceptance_report.md`  
**Audit Date:** 2026-12-01  
**Modules:** Project Details → Area & Financial Feasibility (`Area Statement`, `Financial Viability`)  
**Phase:** Phase 1 — Audit & Documentation Only (No code, schema, or project data modified)  

---

## 1. Executive Summary

A comprehensive, read-only business-rule audit was performed across [`server/services/feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js), [`server/routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js), [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js), [`server/services/buildingHierarchyService.js`](file:///d:/Freelance/ds16-v1/server/services/buildingHierarchyService.js), PostgreSQL migrations (`028`–`043`), and frontend components ([`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx), [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx), [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx), [`feasibilityCalculations.js`](file:///d:/Freelance/ds16-v1/client/src/utils/feasibilityCalculations.js)).

**Overall Audit Verdict:** **CONDITIONAL HOLD — Remediation Required After Explicit Approval**  
Core Area Statement and Financial Viability math is sound and protected by 11 passing dedicated Jest suites, **but 2 business-rule non-conformances (ROI calculation active despite §4.11 prohibition; Proposed Ancillary not independently editable per §4.4), Excel/PDF export defects, missing snapshot versioning (§10), and minor UI/save-resilience gaps** must be resolved after approval.

---

## 2. Audit Findings Summary

### 2.1 Rules Verified (`PASS` — 35 of 47 Register Entries)
- **Area Statement (`AS-01`–`AS-15`, `AS-19`–`AS-24`):** Project Plot Area single source of truth (`projects.area_sq_ft`), independent City Survey & Site measurements, `Net Plotable Area = Plot Area - DP Deductions`, Mixed-Use 100% Primary FSI allocation, Paid FSI & TDR non-auto-consumption with explicit `0`, 5-tier Road Width TDR (`24m = 1.10`) with 50/50 split and Gunthewari Slum-only eligibility, 6-column Floor-wise P-Line with parking-only exclusion, 15% lobby default + override, weighted-average per-unit total, `±0.05 m²` Area Balance, and `H/5` Margin.
- **Financial Viability (`FV-01`, `FV-02`, `FV-04`, `FV-06`–`FV-14`):** RR Rate, Cost B, Civil Construction Cost D decoupling, TDR Acquisition Cost (charged only on consumed TDR), Additional Expenses C, Cost of Plot lump-sum & inclusion toggle, Basement E / Rent F / Stacked Parking G / Infra / Interest, Salable Units with floor-linking & landowner exclusion, Developer Receipts, Total Project Cost, and Project Profit.
- **Application Structure (§6):** Strictly 2 tabs (`Area Statement`, `Financial Viability`), spreadsheet-style tables, parking calculations table excluded.

### 2.2 Rules Implemented Incorrectly or Conflicting (`FAIL` / `CONFLICT`)
1. **`FV-15` — Unapproved ROI Calculation Active (`CONFLICT`):** `feasibilityEngine.js:1799` calculates `roiPct` (`netProfit / totalProjectCost * 100`), `FinancialViabilityForm.jsx:1239-1245` displays `ROI (%)`, and both Excel (`L898-903`) and PDF (`L1206`) export `ROI (%)` — violating §4.11 (*"ROI must not be calculated until its denominator is explicitly approved"*).
2. **`AS-16` / `AS-17` — Proposed Ancillary Area Not Editable (`FAIL`):** Suggested and effective proposed Residential (`60%`) and Commercial (`80%`) ancillary values are not stored or editable separately (§4.4).
3. **`ARC-07` — Excel Export Defects (`FAIL`):**
   - `'Area (SQ M)'!F19` uses `=F15+F17+F18` even when `is_proposed_pline_overridden = true` (`feasibilityExportService.js:181`).
   - Receipts `H{r}` (`=D{r}*G{r}`) lacks `ROUND(..., 2)` (`L844`).
   - `'FINANCIAL VIABILITY'!E4` omits cached `result` (`L440`).
   - Missing `printArea` and `printTitlesRow` (`L72-80`).
4. **`ARC-08` — PDF Export Defects (`FAIL`):**
   - Footer drawn at `doc.page.height - 20` inside bottom margin (`28`) spawns extra trailing blank pages (`L1218`).
   - `drawPdfTable` calls `doc.addPage()` without preserving Portrait layout on Financial Viability overflow (`L935, L966, L986`).

### 2.3 Partial Implementations & Missing Features (`PARTIAL` / `MISSING`)
1. **`ARC-06` — Snapshot Versioning (`MISSING`):** `project_feasibility_snapshots` does not record `engine_version`, `business_rule_version`, or `config_version` (§10). `REGULATORY_PROFILES` in `feasibilityEngine.js:11-48` is unused.
2. **`FV-05` / `ARC-04` — `has_basis_drift` UI Warning (`PARTIAL`):** Backend computes `has_basis_drift`, but `FinancialViabilityForm.jsx` does not render a warning indicator on drifted overrides.
3. **`ARC-05` — Save Version Resilience (`PARTIAL`):** `AreaFeasibilityTab.jsx:518` updates `statement.version` only after `PUT /financial` completes, risking stale `409` on retry if `PUT /financial` fails.
4. **`FV-03` — `effectivePlineSqm` Precedence (`PARTIAL`):** Minor divergence between `feasibilityEngine.js:1433` and `feasibilityExportService.js:464` when Row H is overridden alongside non-zero floor P-Lines.

### 2.4 Duplicate / Dead Logic & Historical Data Risks
- **Legacy Formulas in `feasibilityEngine.js:1229-1234`:** `dividing_factor` (`1.6`) and `0.30 TDR` math still runs and returns unused fields.
- **Legacy Cost Fallback in `feasibilityEngine.js:1645-1668`:** Zeroing `basement_area_sqm` & `basement_rate_per_sqm` (or Rent/Stacked Parking multipliers) can resurrect stale `cost_of_basement` / `rent_amount` / `stacked_parking_cost` DB values.
- **Frontend Helper Duplication:** `client/src/utils/feasibilityCalculations.js` duplicates `ROAD_WIDTH_*`, `isParkingOnlyFloor`, and `deriveTdrSplit` for UI hints.
- **Historical Data Risk:** Existing `project_feasibility_snapshots` have no rule/engine version tags; future rule changes must not re-evaluate old snapshots without preserving their stored `areaMetrics`/`financialMetrics`.

---

## 3. Regression Test Results Summary

- **Backend Feasibility Jest Suites:** **11 / 11 dedicated Feasibility suites PASSED** (182/184 total tests passed across the 13-suite run; the 2 failures were in non-feasibility tests: `phase5ValidationAndAggregates.test.js` `TaskCreate` Zod test and `timelineAndFeasibility.test.js` Timeline reactive trigger).
- **Regression Gaps Identified:** Snapshot versioning tests, ROI prohibition tests, PDF page-count/orientation tests, Excel `F19` override & `ROUND` tests, and `cost_of_basement` zero-fallback test.

---

## 4. Recommended Correction Sequence (Pending Explicit Approval)

1. **Resolve Open Business Decisions (`45_unresolved_business_rules.md`):**
   - Confirm §4.11 ROI suppression (or approve denominator).
   - Confirm §4.4 Proposed Ancillary independent editability bounds & floor reconciliation behavior.
2. **Fix Export Integrity (`server/services/feasibilityExportService.js`):**
   - Fix PDF footer margin/pagination and Portrait orientation preservation in `drawPdfTable`.
   - Fix Excel `F19` Row H override formula, `H{r}` `ROUND(..., 2)`, `E4` cached result, and `printArea`/`printTitlesRow`.
   - Remove/suppress `ROI (%)` in Excel, PDF, UI, and engine per §4.11 decision.
3. **Implement Approved Functional & Architectural Corrections:**
   - Implement §4.4 independent suggested vs effective Proposed Ancillary editing (DB + Engine + API + UI) if approved.
   - Add `engine_version`, `business_rule_version`, and `config_version` to `project_feasibility_snapshots` (§10, backward-compatible).
   - Remove legacy `cost_of_basement`/`rent_amount`/`stacked_parking_cost` fallback and dead `dividing_factor`/`0.30` math.
   - Render `has_basis_drift` warning in `FinancialViabilityForm.jsx` and update `statement.version` immediately after `PUT /area` in `AreaFeasibilityTab.jsx`.
4. **Expand Regression Suite (`44_regression_and_formula_verification.md`):**
   - Add automated tests for every item in §2–§3 above and re-run full verification.
