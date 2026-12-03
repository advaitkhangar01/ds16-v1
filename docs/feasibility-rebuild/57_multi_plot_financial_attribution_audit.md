# Multi-Plot Financial Attribution Audit

**Document ID:** `docs/feasibility-rebuild/57_multi_plot_financial_attribution_audit.md`  
**Audit Date:** 2026-12-03  
**Audit Scope:** `047_redevelopment_plots.sql`, `feasibilityEngine.js` (`evaluateRedevelopmentPlots`), `feasibility.js`, `RedevelopmentStatementSection.jsx`

---

## 1. Current DS16 Data Model Representation

- **Parent Project:** `projects` table owns 1:1 `project_area_statements` and 1:1 `project_financial_viabilities`.
- **Child Redevelopment Plots:** `project_redevelopment_plots` ([047_redevelopment_plots.sql](file:///d:/Freelance/ds16-v1/server/db/migrations/047_redevelopment_plots.sql)) links child plot entries to `projects(id)` with `ON DELETE CASCADE`, `plot_identifier`, `source_mode` (`'parent_project' | 'linked_project' | 'unattributed'`), `linked_project_id`, `expected_profit_salable` (`NUMERIC(16,2) DEFAULT NULL`), `order_index`, `is_active`.
- **Plot-Specific Areas / FSI / TDR / Construction / Salable Receipts:** Not stored inside `project_redevelopment_plots`. Instead, each plot resolves its financial metrics either from the parent project (`source_mode = 'parent_project'`) or from a separate independent DS16 project (`source_mode = 'linked_project'`).
- **Anti-Duplication Guard:** Partial unique index `uq_redev_plots_single_parent_source` on `(project_id) WHERE is_active = TRUE AND source_mode = 'parent_project'` prevents two active plots from duplicating parent-project costs.

---

## 2. Source-Attribution Table

| Redevelopment Field | Expected Source | Current DS16 Source | Plot-Specific? | Double-Counting Risk | Status |
|---|---|---|---|---|---|
| **Cost of Construction** | Authoritative civil construction cost (`Section D`) | `financialMetrics.costOfConstructionD` (`effectivePlineSqm × cost_of_construction_rate` or override) | Yes if `linked_project`; `unattributed` otherwise | Protected by `uq_redev_plots_single_parent_source` | **MATCH** |
| **Cost of TDR** | TDR Acquisition Cost (`Section B`, NOT TDR Loading Charges) | `financialMetrics.costOfTdrB` (`effectiveTdrSqm × tdr_purchase_factor × rrRate` or override) | Yes if `linked_project` | Protected; never substitutes `TDR_LOADING_CHARGES` | **MATCH** |
| **Sanctioning Cost** | Enabled Statutory / NMC Demand charges (`Section A`) | `financialMetrics.totalStatutoryDemandA` (sum of enabled items: `PLAN_REGISTRATION`, `SECURITY_DEPOSIT`, `STACKING_CHARGES`, `ANCILLARY_CHARGES`, `SEWER_CONNECTION`, `DEVELOPMENT_CHARGES`, `PREMIUM_FSI`, `TREE_PLANTATION`, `HERITAGE_FUND`, `LABOUR_WELFARE_CESS`, `TDR_LOADING_CHARGES`, `LABOUR_WELFARE_PARKING`, `RAIN_WATER_HARVESTING`, `AMALGAMATION`) | Yes if `linked_project` | Protected; `TDR_LOADING_CHARGES` is in Section A (Sanctioning), separate from Section B (Cost of TDR) | **MATCH** |
| **Liaisoning Cost** | Dedicated liaisoning cost field or approved formula | **None** (`amount: null, status: 'unresolved'` in `feasibilityEngine.js:2143-2147`) | No | `Consultants Fees` (2.5% of Construction) is intentionally NOT auto-equated | **MISSING / UNRESOLVED** |
| **Rent to be Given** | `rent_tenements × rent_per_tenement_per_month × rent_months` (or override) | `financialMetrics.rentCostF` (`Section F`) | Yes if `linked_project` | Protected | **MATCH** |
| **Expected Profit from Salable Components** | Independent manual currency input per plot | `project_redevelopment_plots.expected_profit_salable` (`null` vs `0` preserved) | Yes (per plot row) | Never auto-derived from `netProfit` | **MATCH** |
| **Total Profit from All Plots** | `SUM(Expected Profit)` across active plots | `redevelopmentSummary.totalProfitAllPlots` (`feasibilityEngine.js:2178-2181`) | Combined across all active plots | Excludes all 5 cost components; never uses `netProfit` | **MATCH** |

---

## 3. Identified Attribution Gaps

1. **Unresolved Liaisoning Cost:** Requires client confirmation on whether `Liaisoning Cost` is a manual per-plot/project input or derived from specific Section C items.
2. **Unlinked Multi-Plot Limitation:** If a user adds Plot No. 02 without creating and linking a separate DS16 project (`linked_project_id`), Plot No. 02 remains `unattributed` and all 5 cost rows display `Unattributed`. There is no plot-level FSI/area split inside a single project without linking a child DS16 project.
