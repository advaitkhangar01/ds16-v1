# DS16 — Multi-Plot Financial Statement of Redevelopment Acceptance Report

**Document ID:** `docs/feasibility-rebuild/53_multi_plot_redevelopment_financial_statement.md`  
**Date:** 2026-12-03  
**Verdict:** **CONDITIONAL PASS** (Pending client confirmation/schema mapping for `Liaisoning Cost` and any optional plot-level allocation rules for unlinked plots)

---

## 1. Existing Architecture Findings

1. **Project/Plot Model:** Each DS16 project (`projects`) owns one `project_area_statements` and one `project_financial_viabilities` record. There was no child plot table under a parent project for redevelopment statements.
2. **Authoritative Calculation Engine:** [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js) computes `areaMetrics` and `financialMetrics` (`costOfConstructionD`, `costOfTdrB`, `totalStatutoryDemandA`, `rentCostF`, etc.).
3. **Reference Workbook (`Financial Statement for Society`):** Displays independent per-plot 6-row blocks (`Cost of Construction`, `Cost of TDR`, `Sanctioning Cost`, `Liasoning Cost`, `Rent to be Given`, `Expected Profit from Salable Components`) and a combined total at the bottom.

---

## 2. Multi-Plot Data Model & Migration (`047_redevelopment_plots.sql`)

Created [`047_redevelopment_plots.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/047_redevelopment_plots.sql) (and rollback [`047_redevelopment_plots.down.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/down/047_redevelopment_plots.down.sql)):
- Table `project_redevelopment_plots` linked to `projects(id)` with `ON DELETE CASCADE`.
- **Stable unique identity:** Surrogate `id` + partial unique index `uq_redev_plots_active_identifier` on `(project_id, LOWER(TRIM(plot_identifier))) WHERE is_active = TRUE`.
- **Anti-duplication guard:** `source_mode IN ('parent_project', 'linked_project', 'unattributed')` + partial unique index `uq_redev_plots_single_parent_source` ensuring at most ONE active plot can attribute parent-project costs.
- **Manual Expected Profit:** `expected_profit_salable NUMERIC(16, 2) DEFAULT NULL CHECK (expected_profit_salable IS NULL OR expected_profit_salable >= 0)` — distinguishes `null` (unconfigured), `0` (explicit zero), and positive manual amounts.
- **Versioning & Audit Metadata:** `engine_version`, `business_rule_version`, `created_by`, `updated_by`, `created_at`, `updated_at`.

---

## 3. Cost Component Source Mapping & Attribution Rules

Evaluated by [`evaluateRedevelopmentPlots`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L2096) using existing authoritative `financialMetrics`:

| Component | Source Field | Formula / Basis | Plot Attribution | Included Elsewhere in Total Project Cost? | Status |
|---|---|---|---|---|---|
| **Cost of Construction** | `financialMetrics.costOfConstructionD` | `effectivePlineSqm × cost_of_construction_rate` (or override) | `parent_project` -> parent `financialMetrics`; `linked_project` -> linked project's independent `financialMetrics`; `unattributed` -> `Unattributed` | Yes (Section D) | **Mapped** |
| **Cost of TDR** | `financialMetrics.costOfTdrB` | `effectiveTdrSqm × tdr_purchase_factor × rrRate` (Acquisition cost, NOT TDR Loading Charges) | Same independent source-mode attribution | Yes (Section B) | **Mapped** |
| **Sanctioning Cost** | `financialMetrics.totalStatutoryDemandA` | Sum of enabled Section A Statutory Charges (`PLAN_REGISTRATION` .. `AMALGAMATION`) | Same independent source-mode attribution | Yes (Section A) | **Mapped** |
| **Liaisoning Cost** | Not mapped | No dedicated liaisoning field in DS16 schema; Consultants Fees (2.5% of Construction) is NOT auto-equated | Marked `Unresolved (Not Mapped)` | N/A | **UNRESOLVED** |
| **Rent to be Given** | `financialMetrics.rentCostF` | `rent_tenements × rent_per_tenement_per_month × rent_months` (or override) | Same independent source-mode attribution | Yes (Section F) | **Mapped** |
| **Expected Profit from Salable Components** | `project_redevelopment_plots.expected_profit_salable` | Independent manual currency input (`>= 0`, `null` allowed, `0` preserved) | Persisted per plot; never auto-overwritten | Separate redevelopment input | **Mapped (Manual)** |
| **Total Profit from All Plots** | `redevelopmentSummary.totalProfitAllPlots` | `SUM(COALESCE(expected_profit_salable, 0))` across active plots | Combined across all active plots | N/A | **Mapped (Auto)** |

---

## 4. API, UI & Export Integration

- **Backend API ([`feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js)):**
  - `GET /redevelopment-plots`, `POST /redevelopment-plots`, `PATCH /redevelopment-plots/:plotId`, `DELETE /redevelopment-plots/:plotId`.
  - Integrated into `GET /feasibility`, `POST /preview`, `POST /snapshots`, and read-only `REPEATABLE READ` exports (`resolveExportData`).
- **Frontend UI:**
  - Created [`RedevelopmentStatementSection.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/RedevelopmentStatementSection.jsx) and wired it into [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx) and [`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx) right after `Project Viability`.
  - Supports dynamic Add Plot, Edit Plot Identifier, Remove Plot with confirmation, read-only calculated cells with source tooltips, explicit `Unattributed` / `Unresolved (Not Mapped)` badges, editable manual `EXPECTED PROFIT FROM SALABLE COMPONENTS`, and live `TOTAL PROFIT FROM ALL PLOTS`.
- **PDF & Excel Exports ([`feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js) & [`feasibilityReportModel.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityReportModel.js)):**
  - Both PDF (all-Landscape final section) and Excel (`FINANCIAL VIABILITY` sheet with `SUM(...)` formula) consume the same Common Report Data Model.

---

## 5. Verification & Test Results

- **Client Build:** `vite build` in `client/` succeeded cleanly (`✓ built in 15.65s`).
- **New End-to-End Suite ([`multiPlotRedevelopment.test.js`](file:///d:/Freelance/ds16-v1/server/tests/multiPlotRedevelopment.test.js)):** All tests passed (dynamic 3-plot CRUD, duplicate identifier `409`, parent-cost anti-duplication `409`, independent `linked_project` attribution, `unattributed` handling, negative profit `400`, explicit zero preservation, manual profit preservation across cost edits, `TOTAL PROFIT FROM ALL PLOTS` recalculation, Excel & PDF snapshot export parity).
- **Feasibility Regression Suites:** 11 of 12 suites passed completely (149/150 tests; the 1 failure in `timelineAndFeasibility.test.js` is an unrelated timeline date-rollover assertion at midnight).
- **Full Backend Suite (`npm test`):** 35 of 38 suites passed (422/425 tests before the `multiPlotRedevelopment.test.js` buffer-parser fix; `tasks.test.js` and `phase5ValidationAndAggregates.test.js` are pre-existing unrelated task-route failures).

---

## 6. Remaining Risks & Unresolved Items

1. **`Liaisoning Cost` Schema Mapping:** Currently explicitly reported as `Unresolved (Not Mapped)` until a dedicated liaisoning input/formula is approved by the client.
2. **Plot-Level Allocation Rule for Single-Project Multi-Plot:** Without linking additional plots to independent DS16 projects, unlinked plots show `Unattributed` for project-wide costs rather than duplicating or arbitrarily splitting parent costs.

**Final Verdict:** **CONDITIONAL PASS** — Ready for review and client confirmation on `Liaisoning Cost` mapping before deployment.
