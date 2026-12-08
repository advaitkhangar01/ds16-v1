# DS16 Single-Plot Feasibility Correction Report

**Date:** 2026-12-06  
**Final verdict:** **CONDITIONAL PASS**

## Impact assessment and classification

| Feature | Classification | Action |
|---|---|---|
| One area statement and one financial viability record per project | Core single-plot model | Retained as the authoritative project calculation context |
| Plot area, deductions, plotable area, FSI, TDR, ancillary, P-Line, floor hierarchy, lobby and owners' area | Core feasibility | Retained |
| Gunthewari Slum-only TDR validation and legacy Regular TDR neutralization | Protected single-plot rule | Retained without changes |
| Statutory charges, TDR and construction costs, additional expenses, plot/infrastructure/basement/rent/parking/interest costs | Core financial viability | Retained |
| Saleable inventory, loading methods, unit prices, receipts and optional landowner unit exclusions | Single-building inventory | Retained; calculations remain in the existing financial engine |
| Project cost, total receipts, project profit (`receipts - cost`) | Core viability | Retained as the only project aggregate |
| Multiple child plots, linked-project cost attribution and parent/child plot aggregation | Redevelopment-only | Removed from active feasibility routes, calculation payloads and UI |
| Manual plot expected profit, total profit across plots, society statement and its report appendix | Redevelopment-only | Removed from active calculations and PDF/Excel report model |
| `plotProjectIds` cross-project export selection | Multi-project report workflow | Removed; exports resolve only the requested project and optional snapshot |

## Redevelopment dependencies identified

The Excel implementation added `project_redevelopment_plots` through migrations 047/048, plot CRUD endpoints, linked-project metric lookups, `evaluateRedevelopmentPlots`, frontend state and `RedevelopmentStatementSection`, snapshot payload fields, `plotProjectIds` export support, and society/redevelopment sections in the shared PDF/Excel model. The December 3 report `docs/feasibility-rebuild/53_multi_plot_redevelopment_financial_statement.md` documents that implementation and its attribution assumptions.

The normal feasibility schema already relates a project to its area statement and financial viability; no child plot hierarchy is required for ordinary building feasibility.

## Changes made

- Removed redevelopment plot CRUD routes, cross-project metric loading, plot evaluator, preview/read/snapshot redevelopment payloads, and multi-project export selection.
- Removed redevelopment controls and frontend API calls from the Area & Financial Feasibility workflow.
- Simplified the common report model and removed multi-plot PDF and Excel sections. Both formats now use the requested project's existing authoritative metrics.
- Reworked multi-plot tests into regressions for the single-project boundary, route absence, and single-project exports; removed the old property test for redevelopment profit aggregation.
- Updated standalone workbook audit scripts to stop depending on the removed evaluator and to compare single-project outputs.

## Database and record impact

No schema, migration, project row, financial row, or snapshot was changed. Migrations 047/048 and `project_redevelopment_plots` remain in place for backward compatibility; no destructive migration was run. Existing child-plot rows remain stored but are no longer read or exposed by the active feasibility workflow. Historical snapshot redevelopment keys are ignored by new report generation, while their stored JSON remains intact. Other project/client/contact records and permissions are unaffected.

The configured isolated test database could not be reached, so its existing child-plot row count was not measured. No production database was contacted. Since the schema and records were not changed, there is no data deletion or rewrite impact.

## Functionality retained

Area and financial engines, floor hierarchy, applicable FSI/TDR rules, Gunthewari Slum-only behavior, statutory calculations, construction and other project costs, saleable unit loading, receipts, and the project-level profit formula remain intact. Existing Area Statement and Financial Viability tabs remain in Project Details.

## Exact files modified

- `client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`
- `client/src/components/projects/feasibility/FinancialViabilityForm.jsx`
- `client/src/components/projects/feasibility/RedevelopmentStatementSection.jsx` (removed)
- `server/routes/feasibility.js`
- `server/services/feasibilityEngine.js`
- `server/services/feasibilityExportService.js`
- `server/services/feasibilityReportModel.js`
- `server/tests/multiPlotRedevelopment.test.js`
- `server/tests/formulaRobustnessAndInvariants.test.js`
- `server/tests/feasibilityPdfExcelReconciliation.test.js`
- `server/scripts/generate-and-reconcile-pdf.js`
- `server/scripts/generate-corrected-pdf-and-audit.js`
- `server/scripts/generate-final-pdf-and-audit.js`
- `server/scripts/reconcile-excel-ds16.js`
- `server/scripts/test-calculation-robustness.js`

No database schema or migration file was modified for this correction.

## Tests and build results

- Backend calculation and boundary checks: **3 suites passed, 25 tests passed** (`multiPlotRedevelopment`, `formulaRobustnessAndInvariants`, `feasibilityCalculationsParity`). This includes engine invariants, report model isolation, route registration, and generated single-project PDF/Excel checks.
- Client lint: **0 errors**, 20 existing warnings elsewhere in the client.
- Client production build: **passed**.
- `node --check` on modified server services, routes, tests, and audit scripts: **passed**.
- Database-backed export/Gunthewari persistence suites were attempted but could not connect to the configured local test database (`AggregateError` during setup, before fixtures ran). They need a reachable isolated test database for save/reload, API, and live export confirmation.

## Remaining issue

Run the database-backed feasibility, save/reload, PDF/Excel API, permissions, and Gunthewari persistence regressions against the isolated local test database once it is available. This verification gap is why the verdict remains **CONDITIONAL PASS**.
