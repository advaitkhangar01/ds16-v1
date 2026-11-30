# DS16 — Legacy Project Plot Area Reconciliation & Single Source of Truth
**Document Reference:** `docs/feasibility-rebuild/33_project_plot_area_reconciliation.md`  
**Execution Type:** Data Audit, Backward-Compatible Migration, Single Source of Truth Enforcement & Regression Verification  
**Module:** Projects & Feasibility (Area Statement & Financial Viability)  
**Status:** COMPLETED & VERIFIED (12/12 Test Suites Passing, 175/175 Tests Passing, Clean Vite Build)  
**Date:** 2026-11-30  

---

## 1. Executive Summary & Objective

In Design Studio 16 (DS16), Plot Area historically existed in the core Projects module (`projects.area_sq_ft`, in square feet) prior to the introduction of the Area Statement & Financial Viability module. The feasibility module subsequently introduced `project_area_statements.plot_area_sqm` (in square meters).

Without a unified single source of truth, projects could develop divergent plot area values across the Projects module and Area Statements, risk duplicate manual entries, or trigger calculation drift across dependent metrics (Net Plotable Area, Basic FSI, Paid FSI, TDR, Ancillary FSI, Permissible P-Line, and Financial Viability).

This execution delivers:
1. **Authoritative Canonical Baseline:** `projects.area_sq_ft` is established as the canonical single source of truth for all projects.
2. **Deterministic Data Flow:**
   $$\text{Canonical Project Plot Area (sq ft)} \xrightarrow{\div 10.7639104167} \text{Plot Area (sq m)} \xrightarrow{- \text{DP Deductions}} \text{Net Plotable Area} \xrightarrow{} \text{FSI / TDR / Ancillary / Permissible P-Line}$$
3. **Reversible, Zero-Data-Loss Migration (Migration 043):** Backfills empty project plot areas from existing feasibility records, synchronizes feasibility records to the project canonical value, logs all changes in `project_plot_area_reconciliation_audit`, and provides a verified `.down.sql` rollback script.
4. **Synchronous Two-Way Transactional Consistency:** Updates via `PATCH /api/projects/:id` immediately cascade to `project_area_statements.plot_area_sqm` within the same transaction. Updates or creation via feasibility APIs synchronize back to `projects.area_sq_ft`.
5. **Excel & UI Parity:** Area Statement Row 1 displays an `[Inherited from Project]` badge with direct contextual editing via an authorized project edit modal.
6. **16-Scenario Regression Suite:** Verified across 16 scenarios covering edge cases, concurrency, snapshots, Excel/PDF exports, and unrelated modules.

---

## 2. Phase 1 & 2: Database and Code Audit

### 2.1 Database Schema Audit
- `projects.area_sq_ft` (`VARCHAR(100)`): Nullable string column storing project gross plot area in square feet. Authoritative project-level baseline.
- `project_area_statements.plot_area_sqm` (`NUMERIC(14,4)`): Nullable numeric column storing Area Statement gross plot area in square meters.
- `project_financial_viabilities`: References `cost_of_plot` and `cost_of_plot_rate_per_sqm`, deriving financial viability without duplicating baseline plot area.
- `project_feasibility_snapshots`: Retains `area_data_snapshot` JSONB immutable historical states.

### 2.2 Existing Data Audit & Classification
Audit script `audit_plot_area_data.js` inspected all active project records in the local PostgreSQL database:

| Project ID | Project Name | `projects.area_sq_ft` | `project_area_statements.plot_area_sqm` | Converted Sq Ft Equivalent | Classification | Action Taken |
|---|---|---|---|---|---|---|
| **519** | Apex Heights Project | `10000` sq ft | `929.0300` m² | 9,999.96 sq ft (diff: 0.0004 m²) | **Class A: Exact Match** | Retained project value as canonical source; synchronized statement to `929.0304` m². |
| **413** | Shaubhagya Sarita Residency | `NULL` | `500.0000` m² | 5,381.96 sq ft | **Class B2: Feasibility Only** | Backfilled `projects.area_sq_ft = '5381.96'`; statement synchronized to `500.0004` m². |
| **520** | Unrelated Commercial Complex | `NULL` | `NULL` | `NULL` | **Class D: Both Empty** | Retained `NULL` without artificial default values; requires user input on project form. |

**Classification Counts:** `{ Class A: 1, Class B2: 1, Class D: 1, Class B1: 0, Class C: 0 }`.

---

## 3. Migration 043 Implementation & Verification

### 3.1 Migration Artifacts
- **Forward Migration:** `server/db/migrations/043_reconcile_project_plot_area_single_source.sql`
- **Rollback Migration:** `server/db/migrations/043_reconcile_project_plot_area_single_source.down.sql`
- **Audit Table:** `project_plot_area_reconciliation_audit`
  - Records: `project_id`, `old_project_area_sq_ft`, `new_project_area_sq_ft`, `old_statement_plot_area_sqm`, `new_statement_plot_area_sqm`, `reconciliation_reason`, and `reconciled_at`.

### 3.2 Runner Protection
`server/utils/migrator.js` was enhanced to exclude `.down.sql` files during automated forward runs:
```javascript
const files = fs.readdirSync(migrationsDir)
  .filter(f => f.endsWith('.sql') && !f.endsWith('.down.sql'))
  .sort();
```

### 3.3 Dry-Run & Live Application
- Verified transaction-safe execution and complete rollback via `test_migration_043.js`.
- Applied cleanly to local PostgreSQL database via `node server/utils/migrator.js`:
  ```
  Applying migration: 043_reconcile_project_plot_area_single_source.sql...
  ✅ Applied: 043_reconcile_project_plot_area_single_source.sql
  ```

---

## 4. Backend Route & Calculation Engine Updates

### 4.1 Project API (`server/routes/projects.js`)
In `PATCH /api/projects/:id`:
When `area_sq_ft` is updated, the route converts the value to square meters using `SQM_TO_SQFT = 10.7639104167` (rounded to 4 decimal places) and updates `project_area_statements.plot_area_sqm` within the same database transaction.

### 4.2 Feasibility API (`server/routes/feasibility.js`)
1. **`GET /api/projects/:projectId/feasibility`:**
   If `projects.area_sq_ft` has a numeric value, ensures `statement.plot_area_sqm` matches `ROUND(area_sq_ft / 10.7639104167, 4)`. Auto-creates initial statements using project plot area.
2. **`getRecalculatedFeasibility()`:**
   Enforces canonical plot area from `projects.area_sq_ft`, ensuring zero drift during background recalculation.
3. **`PUT /api/projects/:projectId/feasibility/area`:**
   - If `pPlotArea` is explicitly submitted, updates `projects.area_sq_ft = ROUND(pPlotArea * 10.7639104167, 2)::text` so canonical storage remains synchronized.
   - If `pPlotArea` is omitted, inherits `pPlotArea` from canonical `projects.area_sq_ft`.
   - Validates that Proposed DP Deductions do not exceed the effective plot area limit.
4. **`POST /api/projects/:projectId/feasibility/preview`:**
   Defaults draft plot area to canonical project plot area when omitted, while respecting explicit simulation inputs during interactive calculation previews.

---

## 5. Frontend Area Statement UI Updates

### 5.1 Single Source Badge & Input Locking (`AreaStatementForm.jsx`)
In `AreaStatementForm.jsx`:
- **Row 1 Input ("1. Area Of Plot"):** Marked `disabled={true}` with styling `bg-slate-50 text-slate-700 cursor-not-allowed`.
- **Visual Badge:** Prominently displays `[Inherited from Project]` (`bg-blue-50 text-blue-700 border border-blue-200`).
- **Contextual Action:** Displays an `[Edit in Project]` button for authorized users with edit permissions.
- **Table 1 Presentation:** Row 1 ("Area Of Plot") displays the `Inherited from Project` badge next to the row label.

### 5.2 Canonical Project Edit Modal (`AreaFeasibilityTab.jsx`)
Clicking `[Edit in Project]` opens `Edit Project Plot Area`:
- Displays Project Name and Current Plot Area in both Sq. Ft. and converted Sq. Mtr.
- Allows entering new Plot Area in Sq. Ft. with live equivalent Sq. Mtr. conversion display.
- Calls `PATCH /api/projects/:projectId` to update the canonical project record.
- Triggers instant recalculation across both Area Statement and Financial Viability tabs.

---

## 6. Automated Regression Verification (All 16 Scenarios)

The test suite `server/tests/projectPlotAreaReconciliation.test.js` covers all 16 required verification scenarios:

| # | Scenario | Expected Behavior | Result |
|---|---|---|---|
| **1** | Existing Project without Feasibility | Auto-initializes Area Statement with canonical project plot area | **PASS** |
| **2** | Matching Duplicate Values (Apex Heights 519) | Preserves project plot area and keeps feasibility in exact sync | **PASS** |
| **3** | Empty Feasibility Plot Area | Inherits canonical project area on fetch without data loss | **PASS** |
| **4** | Conflicting / Divergent Values | Reconciles statement to canonical project plot area | **PASS** |
| **5** | Project with No Plot Area | Retains `NULL` and `0` without fabricating artificial values | **PASS** |
| **6** | New Project Creation | API stores canonical `area_sq_ft` and flows into feasibility | **PASS** |
| **7** | Cascading Project Edit | `PATCH /api/projects/:id` synchronously updates Area Statement | **PASS** |
| **8** | Reopening Area Statement | Returns updated canonical plot area without divergence | **PASS** |
| **9** | Net Plotable Area Calculation | `Net Plotable Area = Canonical Plot Area - Proposed DP Deductions` | **PASS** |
| **10** | Dependent FSI & TDR Recalculation | Basic FSI, Paid FSI, TDR scale proportionally from Net Plotable Area | **PASS** |
| **11** | Project Direct Reload | Subsequent reloads retain exact values without drift | **PASS** |
| **12** | Excel Export Parity | Sheet `Area (SQ M)` contains canonical Project Plot Area row | **PASS** |
| **13** | PDF Export Parity | Generates valid PDF header and metrics from canonical plot area | **PASS** |
| **14** | Historical Snapshot Preservation | Existing snapshots retain original plot area across subsequent edits | **PASS** |
| **15** | Concurrency Control | Optimistic lock rejects concurrent writes with `409 Conflict` | **PASS** |
| **16** | Unrelated Module Independence | Tasks, Clients, and Projects listing function without interference | **PASS** |

---

## 7. Full Test Suite & Build Verification Results

### 7.1 Backend Test Suites (12/12 Passing)
Executed command:
```bash
npm --prefix server test -- \
  server/tests/projectPlotAreaReconciliation.test.js \
  server/tests/finalCalculationLogicVerification.test.js \
  server/tests/criticalAreaCorrection.test.js \
  server/tests/equalPlineDistribution.test.js \
  server/tests/feasibilityCalculationsParity.test.js \
  server/tests/manewadaBenchmark.test.js \
  server/tests/remediationDefects.test.js \
  server/tests/scopeCorrectionRebuild.test.js \
  server/tests/statutoryOverridesAndPlotRemoval.test.js \
  server/tests/tdrSplitAndOverrides.test.js \
  server/tests/timelineAndFeasibility.test.js \
  server/tests/dynamicBuildingGenerator.test.js \
  --runInBand --forceExit
```
**Output:**
```
Test Suites: 12 passed, 12 total
Tests:       175 passed, 175 total
Snapshots:   0 total
Time:        14.553 s
```

### 7.2 Frontend Production Build
Executed command:
```bash
npm --prefix client run build
```
**Output:**
```
✓ 2972 modules transformed.
dist/index.html                                     1.07 kB │ gzip:   0.52 kB
dist/assets/index-DxCq36SO.css                    119.18 kB │ gzip:  17.71 kB
dist/assets/index-DtOBnMRW.js                     234.67 kB │ gzip:  76.76 kB
dist/assets/ProjectDetail-DLSZbOcJ.js             323.57 kB │ gzip:  68.26 kB
dist/assets/export_tools-9v5x_Xme.js              878.67 kB │ gzip: 272.43 kB
✓ built in 12.19s
```

---

## 8. Summary of Modified Code and Artifact Links

1. **Database Migration:**
   - [043_reconcile_project_plot_area_single_source.sql](file:///D:/Freelance/ds16-v1/server/db/migrations/043_reconcile_project_plot_area_single_source.sql)
   - [043_reconcile_project_plot_area_single_source.down.sql](file:///D:/Freelance/ds16-v1/server/db/migrations/043_reconcile_project_plot_area_single_source.down.sql)
   - [migrator.js](file:///D:/Freelance/ds16-v1/server/utils/migrator.js)
2. **Backend Services & Routes:**
   - [projects.js](file:///D:/Freelance/ds16-v1/server/routes/projects.js)
   - [feasibility.js](file:///D:/Freelance/ds16-v1/server/routes/feasibility.js)
   - [feasibilityEngine.js](file:///D:/Freelance/ds16-v1/server/services/feasibilityEngine.js)
3. **Frontend UI Components:**
   - [AreaStatementForm.jsx](file:///D:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx)
   - [AreaFeasibilityTab.jsx](file:///D:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx)
4. **Test Suites:**
   - [projectPlotAreaReconciliation.test.js](file:///D:/Freelance/ds16-v1/server/tests/projectPlotAreaReconciliation.test.js)
   - [scopeCorrectionRebuild.test.js](file:///D:/Freelance/ds16-v1/server/tests/scopeCorrectionRebuild.test.js)
5. **Documentation Report:**
   - [33_project_plot_area_reconciliation.md](file:///D:/Freelance/ds16-v1/docs/feasibility-rebuild/33_project_plot_area_reconciliation.md)
