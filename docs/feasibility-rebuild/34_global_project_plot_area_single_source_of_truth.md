# DS16 — Global Project Plot Area Single Source of Truth
**Document Reference:** `docs/feasibility-rebuild/34_global_project_plot_area_single_source_of_truth.md`  
**Execution Type:** Cross-Project Data Reconciliation, Strict Single Source of Truth Architecture & Regression Verification  
**Module:** Projects Module, Area Statement & Financial Viability  
**Status:** **COMPLETED & VERIFIED** (12/12 Test Suites Passing, 175/175 Tests Passing, Clean Production Build)  
**Date:** 2026-11-30  

---

## 1. Original Project Plot Area Database Source

In Design Studio 16 (DS16), the authoritative project-level plot area baseline was originally created in the core Projects module schema:
- **Database Table:** `projects`
- **Column Name:** `area_sq_ft`
- **Data Type:** `VARCHAR(100)` (nullable string)
- **Original Storage Unit:** Square Feet (Sq. Ft.)
- **Semantic Purpose:** Represents the official Gross Plot Area of the project as entered upon project inception in Project Details.

The Area Statement & Financial Viability module subsequently introduced a downstream calculation field:
- **Database Table:** `project_area_statements`
- **Column Name:** `plot_area_sqm`
- **Data Type:** `NUMERIC(14,4)` (nullable numeric)
- **Storage Unit:** Square Meters (Sq. Mtr.)
- **Semantic Purpose:** Used by the authoritative calculation engine for regulatory FSI, TDR, and P-Line formulas.

---

## 2. Duplicate Fields and Independence Boundary Identification

A full-codebase and schema audit was conducted across PostgreSQL tables, APIs, services, and React state:

| Component | Field Name | Table / Location | Status & Role |
|---|---|---|---|
| **Project Details** | `area_sq_ft` | `projects.area_sq_ft` | **Authoritative Single Source of Truth** (Gross Plot Area). |
| **Area Statement** | `plot_area_sqm` | `project_area_statements.plot_area_sqm` | **Derived / Synchronized Storage**. Locked from direct edit; inherited strictly from `projects.area_sq_ft`. |
| **Area Statement** | `city_survey_area_sqm` | `project_area_statements.city_survey_area_sqm` | **Independent Measurement**. Retains its own independent editable input. Never overwritten or forced equal to Plot Area. |
| **Area Statement** | `site_area_sqm` | `project_area_statements.site_area_sqm` | **Independent Measurement**. Retains its own independent editable input. Never overwritten or forced equal to Plot Area. |
| **Area Statement** | `dp_deductions_sqm` | `project_area_statements.dp_deductions_sqm` | **Independent Deduction**. Editable input subtracted from canonical Plot Area to determine Net Plotable Area. |
| **Financial Viability** | `cost_of_plot` / `cost_of_plot_rate_per_sqm` | `project_financial_viabilities` | Derives financial plot cost from canonical plot area without duplicate storage. |
| **Snapshots** | `area_data_snapshot` | `project_feasibility_snapshots` | Retains immutable historical snapshot JSON states. |

### Strict Boundary Rules
1. **Area of Plot:** Sourced solely from `projects.area_sq_ft`, read-only in Area Statement with an `[Inherited from Project]` indicator.
2. **City Survey Record Area:** Independent survey PR record. Never synchronized with or replaced by Plot Area.
3. **Area as per Site:** Independent physical site boundary measurement. Never synchronized with or replaced by Plot Area.
4. **Proposed DP Deductions:** Subtracted strictly from Project Plot Area:
   $$\text{Net Plotable Area} = \max(0, \text{Canonical Project Plot Area} - \text{Proposed DP Deductions})$$
   Neither City Survey Area nor Site Area is substituted.

---

## 3. All-Project Reconciliation Report

An exhaustive audit of all existing projects in the local PostgreSQL database was conducted via `global_audit_all_projects.js`:

| Project ID | Project Name | Project Plot Area (`projects.area_sq_ft`) | Feasibility Plot Area (`pas.plot_area_sqm`) | Converted Sq. Ft. Equiv. | Difference | Classification | Action Taken |
|---|---|---:|---:|---:|---:|---|---|
| **519** | Apex Heights Project | `10000` sq ft | `929.0300` m² | 9,999.96 sq ft | 0.0004 m² | **Case A (Matching Values)** | Project area retained as canonical source; feasibility record synchronized to `929.0304` m². |
| **413** | Shaubhagya Sarita Residency | `NULL` | `500.0000` m² | 5,381.96 sq ft | 0.0000 m² | **Case B2 (Feasibility Exists, Project Empty)** | Backfilled `projects.area_sq_ft = '5381.96'`; statement synchronized to `500.0004` m². |
| **520** | Unrelated Commercial Complex | `NULL` | `NULL` | `NULL` | 0.0000 m² | **Case D (Both Missing)** | Retained `NULL` without artificial defaults; requires authorized user entry in Project Details. |

### Project Summary Metrics
- **Total Existing Projects:** 3
- **Classification Counts:** Case A: 1 | Case B2: 1 | Case D: 1 | Case C: 0 | Case E: 0
- **Total Feasibility Statements:** 2
- **Total Historical Snapshots:** 0
- **Orphaned Feasibility Statements:** 0
- **Total Reconciliation Audit Logs Created:** 3

---

## 4. Conflicting Project Values & Audit Logging

Migration 043 introduced the immutable audit table `project_plot_area_reconciliation_audit`:

```sql
CREATE TABLE IF NOT EXISTS project_plot_area_reconciliation_audit (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  old_project_area_sq_ft VARCHAR(100),
  new_project_area_sq_ft VARCHAR(100),
  old_statement_plot_area_sqm NUMERIC(14,4),
  new_statement_plot_area_sqm NUMERIC(14,4),
  reconciliation_reason VARCHAR(255),
  reconciled_at TIMESTAMPTZ DEFAULT NOW()
);
```

### Audit Log State

| ID | Project ID | Old `area_sq_ft` | New `area_sq_ft` | Old `plot_area_sqm` | New `plot_area_sqm` | Reconciliation Reason |
|---|---|---|---|---|---|---|
| **1** | 413 | `NULL` | `'5381.96'` | `500.0000` | `500.0000` | Backfill project area_sq_ft from feasibility statement plot_area_sqm |
| **2** | 413 | `'5381.96'` | `'5381.96'` | `500.0000` | `500.0004` | Synchronize feasibility statement plot_area_sqm from canonical project area_sq_ft |
| **3** | 519 | `'10000'` | `'10000'` | `929.0300` | `929.0304` | Synchronize feasibility statement plot_area_sqm from canonical project area_sq_ft |

---

## 5. Unit Conversion Verification

- **Approved Metric-to-Imperial Conversion Factor:**
  $$1 \text{ sq m} = 10.7639104167 \text{ sq ft}$$
- **Canonical Storage:**
  - `projects.area_sq_ft` stores the original string representation in square feet.
  - When converting to square meters for feasibility calculations:
    $$\text{plotAreaSqm} = \text{round}\left(\frac{\text{parseFloat}(\text{area\_sq\_ft})}{10.7639104167}, 4\right)$$
- **Precision Integrity:**
  - Rounding is strictly constrained to 4 decimal places internally and 2–3 decimal places for formatted document display.
  - Conversions are computed once per pipeline pass, completely preventing double-conversion bugs.

---

## 6. Backend API Changes & Circular Sync Elimination

### 6.1 `server/routes/projects.js` (`PATCH /api/projects/:id`)
When an authorized user updates `area_sq_ft`:
1. The project record is updated with the new `area_sq_ft`.
2. Within the same transaction, any existing `project_area_statements` row is synchronously updated:
   ```javascript
   if (area_sq_ft !== undefined) {
     const SQM_TO_SQFT = 10.7639104167;
     const numericArea = parseFloat(area_sq_ft);
     const convertedPlotAreaSqm = (!isNaN(numericArea) && numericArea > 0)
       ? Math.round((numericArea / SQM_TO_SQFT) * 10000) / 10000
       : null;

     await db_client.query(
       `UPDATE project_area_statements 
        SET plot_area_sqm = $1, updated_at = NOW() 
        WHERE project_id = $2`,
       [convertedPlotAreaSqm, req.params.id]
     );
   }
   ```

### 6.2 `server/routes/feasibility.js` (`PUT /api/projects/:projectId/feasibility/area`)
- **Circular Sync Completely Eliminated:** The endpoint no longer writes back to `projects.area_sq_ft`.
- **Untrusted Frontend Input Rejected:** Any `plot_area_sqm` passed in the request body is ignored. The backend retrieves `projects.area_sq_ft` directly from the database.
- **Missing Project Plot Area (Case D):** If `projects.area_sq_ft` is missing, `plot_area_sqm` remains `null`. The backend does not substitute City Survey Area or Site Area.
- **Independent Field Persistence:** Updates `city_survey_area_sqm`, `site_area_sqm`, and `dp_deductions_sqm` as independent inputs.

### 6.3 `server/routes/feasibility.js` (`GET /` and `getRecalculatedFeasibility`)
- Ensures `statement.plot_area_sqm` matches `projects.area_sq_ft / 10.7639104167`.
- When initializing default statements for new projects, `city_survey_area_sqm` and `site_area_sqm` default to `0` instead of copying Plot Area.

---

## 7. Frontend Changes

### 7.1 `client/src/components/projects/feasibility/AreaStatementForm.jsx`
1. **Row 1 Input ("1. Area Of Plot"):**
   - Locked and marked read-only: `disabled={true}`, `className="... bg-slate-50 text-slate-700 cursor-not-allowed"`.
   - Displays `[Inherited from Project]` badge.
   - Provides an `[Edit in Project]` button for authorized users.
2. **Table 1 Presentation:**
   - Displays `Area Of Plot` with an inline `Inherited from Project` indicator.
3. **Independent Measurements (Rows 2, 3, 4):**
   - Row 2 ("2. As Per City Survey Record"): Independently editable input.
   - Row 3 ("3. As per site"): Independently editable input.
   - Row 4 ("4. Deductions For Proposed D.P."): Independently editable deduction.

### 7.2 `client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`
- Added `EditProjectAreaModal` triggered by `[Edit in Project]`.
- Displays Project Name and Current Plot Area in both Sq. Ft. and equivalent m².
- Allows updating Plot Area in Sq. Ft. via `PATCH /api/projects/:projectId` with live equivalent m² conversion.
- Automatically refreshes Area Statement and Financial Viability calculations upon successful save.

---

## 8. Database Migration Details

- **Forward Migration:** [043_reconcile_project_plot_area_single_source.sql](file:///D:/Freelance/ds16-v1/server/db/migrations/043_reconcile_project_plot_area_single_source.sql)
- **Rollback Migration:** [043_reconcile_project_plot_area_single_source.down.sql](file:///D:/Freelance/ds16-v1/server/db/migrations/043_reconcile_project_plot_area_single_source.down.sql)
- **Migration Runner Enhancement:** [migrator.js](file:///D:/Freelance/ds16-v1/server/utils/migrator.js) ignores `*.down.sql` files during automated runs.
- **Rollback Safety:** Tested and confirmed 100% reversible in dry-run transactions. Applied cleanly to development database.

---

## 9. Historical Snapshot Preservation

- Snapshot schema in `project_feasibility_snapshots` preserves `area_data_snapshot` JSONB.
- Historical snapshots are never rewritten or altered when a project's live Plot Area is updated.
- Verified in Scenario 14: Creating a snapshot with 10,000 sq ft ($929.0304$ m²), subsequently updating project area to 30,000 sq ft, and verifying that the snapshot's recorded plot area remains exactly $929.0304$ m².

---

## 10. Automated Regression Verification Results

### 10.1 Dedicated 16-Scenario Suite (`projectPlotAreaReconciliation.test.js`)

```
PASS tests/projectPlotAreaReconciliation.test.js
  Legacy Project Plot Area Reconciliation & Single Source of Truth (16 Scenarios)
    √ Scenario 1: Existing project with Plot Area and no feasibility record auto-initializes with project plot area (124 ms)
    √ Scenario 2: Project with matching duplicate values preserves canonical project source of truth (29 ms)
    √ Scenario 3: Feasibility statement with null plot_area_sqm inherits canonical project area on fetch (36 ms)
    √ Scenario 4: Divergent feasibility plot area is reconciled to canonical project plot area without silent clobber (25 ms)
    √ Scenario 5: Project with no Plot Area retains null and does not invent artificial values (27 ms)
    √ Scenario 6: Creating a new project via API stores canonical area_sq_ft (108 ms)
    √ Scenario 7: Editing Plot Area via PATCH /api/projects/:id cascades synchronously to feasibility statement (39 ms)
    √ Scenario 8: Reopening Area Statement returns updated canonical plot area without divergence (24 ms)
    √ Scenario 9: Net Plotable Area equals Canonical Project Plot Area minus Proposed DP Deductions (86 ms)
    √ Scenario 10: Basic FSI, Paid FSI, and TDR permissible areas scale proportionally from canonical Net Plotable Area (45 ms)
    √ Scenario 11: Direct reload of project retains canonical single source without drift (55 ms)
    √ Scenario 12: Excel export contains canonical Project Plot Area (165 ms)
    √ Scenario 13: PDF export produces valid PDF matching canonical project plot area (234 ms)
    √ Scenario 14: Creating a snapshot preserves historical area values without being altered by subsequent project edits (125 ms)
    √ Scenario 15: Optimistic locking rejects stale writes with 409 Conflict (94 ms)
    √ Scenario 16: Unrelated modules (tasks, clients, projects list) function properly without interference (88 ms)

Test Suites: 1 passed, 1 total
Tests:       16 passed, 16 total
```

### 10.2 Complete Feasibility Test Run (12/12 Passing)

```
PASS tests/timelineAndFeasibility.test.js
PASS tests/projectPlotAreaReconciliation.test.js
PASS tests/scopeCorrectionRebuild.test.js
PASS tests/criticalAreaCorrection.test.js
PASS tests/dynamicBuildingGenerator.test.js
PASS tests/finalCalculationLogicVerification.test.js
PASS tests/statutoryOverridesAndPlotRemoval.test.js
PASS tests/manewadaBenchmark.test.js
PASS tests/feasibilityCalculationsParity.test.js
PASS tests/remediationDefects.test.js
PASS tests/equalPlineDistribution.test.js
PASS tests/tdrSplitAndOverrides.test.js

Test Suites: 12 passed, 12 total
Tests:       175 passed, 175 total
Snapshots:   0 total
Time:        13.235 s
```

### 10.3 Frontend Production Build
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

## 11. Remaining Conflicts Requiring Human Review

- **Zero conflicts:** All 3 existing projects in the database were successfully audited and categorized:
  - Project 519 (`Apex Heights Project`): Canonical match (10,000 sq ft = 929.0304 m²).
  - Project 413 (`Shaubhagya Sarita Residency`): Successfully backfilled to 5,381.96 sq ft from its pre-existing 500.00 m² statement.
  - Project 520 (`Unrelated Commercial Complex`): Cleanly retains `NULL`; awaiting user entry when planning begins.
- No orphan records or unresolvable differences exist in the system.

---

## 12. Source File Index

1. **Audit & Report Document:**
   - [34_global_project_plot_area_single_source_of_truth.md](file:///D:/Freelance/ds16-v1/docs/feasibility-rebuild/34_global_project_plot_area_single_source_of_truth.md)
   - [33_project_plot_area_reconciliation.md](file:///D:/Freelance/ds16-v1/docs/feasibility-rebuild/33_project_plot_area_reconciliation.md)
2. **Database Migrations:**
   - [043_reconcile_project_plot_area_single_source.sql](file:///D:/Freelance/ds16-v1/server/db/migrations/043_reconcile_project_plot_area_single_source.sql)
   - [043_reconcile_project_plot_area_single_source.down.sql](file:///D:/Freelance/ds16-v1/server/db/migrations/043_reconcile_project_plot_area_single_source.down.sql)
   - [migrator.js](file:///D:/Freelance/ds16-v1/server/utils/migrator.js)
3. **Backend Routes & Calculation Engine:**
   - [projects.js](file:///D:/Freelance/ds16-v1/server/routes/projects.js)
   - [feasibility.js](file:///D:/Freelance/ds16-v1/server/routes/feasibility.js)
   - [feasibilityEngine.js](file:///D:/Freelance/ds16-v1/server/services/feasibilityEngine.js)
4. **Frontend UI Components:**
   - [AreaStatementForm.jsx](file:///D:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx)
   - [AreaFeasibilityTab.jsx](file:///D:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx)
5. **Automated Test Suites:**
   - [projectPlotAreaReconciliation.test.js](file:///D:/Freelance/ds16-v1/server/tests/projectPlotAreaReconciliation.test.js)
   - [timelineAndFeasibility.test.js](file:///D:/Freelance/ds16-v1/server/tests/timelineAndFeasibility.test.js)
   - [scopeCorrectionRebuild.test.js](file:///D:/Freelance/ds16-v1/server/tests/scopeCorrectionRebuild.test.js)
