# DS16 — Master Client Excel, Screenshot & Live Application Audit

**Document ID:** `docs/feasibility-rebuild/54_master_client_excel_screenshot_live_ds16_audit.md`  
**Audit Date:** 2026-12-03  
**Audit Mode:** STRICTLY READ-ONLY (No source code, Excel, database, migration, or deployment modifications performed)  
**Overall Verdict:** **HOLD**

---

## 1. Executive Summary

A comprehensive, read-only audit was conducted across:
- **Source A:** Client Excel workbook [`( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`](file:///d:/Freelance/ds16-v1/(%20AKSHAY%20GULHANE%20)%20Area%20Statement__25%20NOV._2026.xlsx) (all 10 worksheets, cell values, formulas, cached results, number formats, merged cells). Note: the filename in the workspace does not carry the `(1)` suffix.
- **Source B:** Client `FINANCIAL STATEMENT OF REDEVELOPMENT` screenshot — **NOT PRESENT in the workspace** (documented in [56_screenshot_to_excel_crosscheck.md](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/56_screenshot_to_excel_crosscheck.md)); the Section 5 reference transcription from the audit brief was cross-checked directly against the Excel `Financial Statement for Society` worksheet.
- **Source C:** Live DS16 codebase ([feasibilityEngine.js](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js), [feasibilityExportService.js](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js), [feasibilityReportModel.js](file:///d:/Freelance/ds16-v1/server/services/feasibilityReportModel.js), [feasibility.js](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js), [047_redevelopment_plots.sql](file:///d:/Freelance/ds16-v1/server/db/migrations/047_redevelopment_plots.sql), [AreaStatementForm.jsx](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx), [FinancialViabilityForm.jsx](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx), [AreaFeasibilityTab.jsx](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx), [RedevelopmentStatementSection.jsx](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/RedevelopmentStatementSection.jsx), and [ecosystem.config.cjs](file:///d:/Freelance/ds16-v1/ecosystem.config.cjs)).
- **Source D:** Existing DS16 export artifacts in the workspace root ([DS16_Feasibility_Akshay_Gulhane_Dabha.xlsx](file:///d:/Freelance/ds16-v1/DS16_Feasibility_Akshay_Gulhane_Dabha.xlsx) and [DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf](file:///d:/Freelance/ds16-v1/DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf)).

### Why the Verdict is HOLD

1. **Critical — Liaisoning Cost Unresolved (`Unresolved (Not Mapped)`):** Neither the DS16 database schema nor `feasibilityEngine.js` has a dedicated `Liaisoning Cost` field or approved formula. In `evaluateRedevelopmentPlots()` ([feasibilityEngine.js:2143-2147](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L2143-L2147)), `liaisoning_cost` returns `amount: null, status: 'unresolved'`.
2. **Critical — Missing Screenshot & 10x / Digit Discrepancies vs. Excel `Financial Statement for Society`:** The `FINANCIAL STATEMENT OF REDEVELOPMENT` screenshot file is missing from the workspace. Comparing the prompt's Section 5 transcription against the Excel `Financial Statement for Society` worksheet reveals 10x scale discrepancies in `D10` (`925,000` vs `₹92,50,000`), `D19` (`925,000` vs `₹92,50,000`), `D12` (`124,019,192` vs `₹1,24,01,919.20`), and `D24` (`151,767,753` vs `₹1,51,76,753`).
3. **Critical — Stale Root Exports Pre-Date Multi-Plot Manual Profit Rule:** The root export files `DS16_Feasibility_Akshay_Gulhane_Dabha.xlsx` and `.pdf` show `Expected Profit from Salable Components` as `calculated` (`₹4,06,67,555.53` = Project Viability Profit) and lack the `REDEVELOPMENT STATEMENT` Excel tab introduced in the newer `feasibilityExportService.js` (`buildRedevelopmentSheet`).
4. **High — Gunthewari UI Label / Handler Mismatch in `AreaStatementForm.jsx`:** While `feasibilityEngine.js` (`resolvePermissibleTdr`) correctly implements the approved 50% Gunthewari TDR split (`25% Regular + 25% Slum`), `AreaStatementForm.jsx:522` still displays `Road Split Reg TDR (Elig. 0)` and `AreaStatementForm.jsx:236` states `'Regular TDR is locked for Gunthewari plots.'`
5. **High — Unlinked Multi-Plot Attribution Gap:** Under `047_redevelopment_plots.sql`, only one plot can use `source_mode = 'parent_project'`. Additional plots must be linked to separate DS16 projects (`linked_project`) or remain `unattributed` (all 5 calculated costs = `null`).

---

## 2. Source Inventory

| Source | Artifact | Status | Notes |
|---|---|---|---|
| **A** | `( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx` | **PRESENT** | 64,552 bytes; 10 worksheets; inspected via `openpyxl` (`data_only=False` and `data_only=True`). |
| **B** | `FINANCIAL STATEMENT OF REDEVELOPMENT` screenshot | **MISSING** | Not found in workspace root, `docs/feasibility-rebuild/reference/`, or `server/uploads/`. |
| **C** | Live DS16 codebase & `ecosystem.config.cjs` | **PRESENT** | Audited all engine, route, migration, UI, and PM2 deployment files. |
| **D** | `DS16_Feasibility_Akshay_Gulhane_Dabha.xlsx` & `.pdf` | **PRESENT (STALE)** | Pre-multi-plot-rebuild exports; 4-page Landscape PDF, 3-sheet Excel. |

---

## 3. Supporting Audit Deliverables Index

1. **Excel Cell-by-Cell Mapping Register:** [55_excel_cell_mapping_register.md](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/55_excel_cell_mapping_register.md)
2. **Screenshot-to-Excel Cross-Check:** [56_screenshot_to_excel_crosscheck.md](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/56_screenshot_to_excel_crosscheck.md)
3. **Multi-Plot Financial Attribution Audit:** [57_multi_plot_financial_attribution_audit.md](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/57_multi_plot_financial_attribution_audit.md)
4. **Live UI → Backend → DB → Export Traceability:** [58_live_ui_backend_export_traceability.md](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/58_live_ui_backend_export_traceability.md)
5. **Formula Discrepancy & Risk Register:** [59_formula_discrepancy_and_risk_register.md](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/59_formula_discrepancy_and_risk_register.md)
6. **Implementation Recommendations & Acceptance Criteria:** [60_implementation_recommendations_and_acceptance_criteria.md](file:///d:/Freelance/ds16-v1/docs/feasibility-rebuild/60_implementation_recommendations_and_acceptance_criteria.md)

---

## 4. Workbook Sheet-by-Sheet Audit Summary

| # | Worksheet | Rows × Cols | Key Findings |
|---|---|---|---|
| 1 | `PLOT NO. 01 Area (SQ ft)` | 47 × 11 | Broken `#REF!` in `A2`, `F21:I31`, `F33:I34`, `F36:I36`, `K36`, `F38:F40`, `F43`. `E15` multiplies dimensionless Total FSI (`1.8`) by `10.764` (`19.3752`). |
| 2 | `INDEX` | 23 × 4 | Drawing index (Sheets 0–15) referencing Plot No. 01 & Plot No. 02. Presentation only. |
| 3 | `AREA BASIC (SQ M)` | 48 × 21 | `E7 = 532.2743` sq m; `E19` includes `E17` (`=E15+E17+E18`), while `F19` omits `F17` (`=F15+F18`). `G44` sums `G35:G43` (includes `TOTAL` row 43). |
| 4 | `AREA DISTRIBUTION` | 29 × 18 | Broken `#REF!` in `F8`, `D9`, `E9`, `F9`, `F10`, `F15:H22`, `H23`, `H25`, `J28`. |
| 5 | `P LINE AREA` | 97 × 9 | Top block (`F45:F52`) sums to `3329.191` sq m; bottom duplicate block (`F90:F97`) is all `#REF!`. |
| 6 | `FINANCIAL VIABILITY` | 74 × 20 | `H5 = G5*0` (hardcoded 0% Comm. Ancillary). `J13 = 0` (Plan Reg. Fees zeroed out despite `H13 = 9044.40`). `J14`, `J15` uncapped. `F19 = G10*0.35` (35% Premium FSI vs DS16 40% default). Row 23 Rain Water Harvesting blank. Row 39 uses `J5` (Permissible) instead of `J6` (Proposed). Row 44 Stacked Parking text says `2 lac per Stack` while formula uses `7*300000`. Stale header `MADHAV NAGAR, MATE CHOWK` in `D47`. |
| 7 | `PARKING` | 86 × 13 | Multiple option blocks; `F26`, `H26`, `J26`, `H29:J32` have `#REF!`. |
| 8 | `Financial Statement for Society` | 25 × 8 | Plot 01 (`D7:D12`) & Plot 02 (`D16:D21`) are **all manual values**; only `D24 = D12 + D21` (`151,767,753`) is formula-derived. Typo `Liasoning Cost` in `C10`, `C19`. |
| 9 | `AREA SUBMISSION` | 52 × 11 | Stale Wardha project (`ASARA BUILDERS`, `1486.29` sq m). `C44:C46` are `#REF!` due to `'P LINE AREA'!F97`. |
| 10 | `FEES` | 27 × 8 | Architect fee schedule (3% of `H5`, where `H5 = 'FINANCIAL VIABILITY'!J6 * 10.764 * 2000 = 33,001,347.26`). Stages 1–13 sum to 100% (`990,040.42`). |

---

## 5. Production Deployment Configuration (Read-Only Inspection)

- **PM2 Config ([ecosystem.config.cjs](file:///d:/Freelance/ds16-v1/ecosystem.config.cjs)):** Runs `server/index.js` in `cluster` mode (`instances: 2` default via `DS16_PM2_INSTANCES`), `NODE_ENV: 'production'`, `PORT: 3001`, `wait_ready: true`, `listen_timeout: 15000`, `kill_timeout: 16000`. No changes made.

---

## 6. Test & Evidence Summary (Read-Only Execution)

Executed 6 targeted feasibility Jest suites in `server/` (`--no-coverage`):
- `tests/tdrSplitAndOverrides.test.js` — **PASS**
- `tests/feasibilityCalculationsParity.test.js` — **PASS**
- `tests/statutoryOverridesAndPlotRemoval.test.js` — **PASS**
- `tests/ancillarySeparation.test.js` — **PASS**
- `tests/multiPlotRedevelopment.test.js` — **PASS**
- `tests/feasibilityPdfExcelReconciliation.test.js` — **PASS**

**Total:** 6 of 6 suites passed, **47 of 47 tests passed** in 6.86s.

---

## 7. Prioritized Correction Plan (Awaiting Approval)

1. **P0 (Critical):** Obtain client sign-off on `Liaisoning Cost` schema/formula mapping and supply the missing `FINANCIAL STATEMENT OF REDEVELOPMENT` screenshot to resolve the 10x `D10`/`D12`/`D19`/`D24` discrepancy.
2. **P0 (Critical):** Re-export `DS16_Feasibility_Akshay_Gulhane_Dabha.xlsx` / `.pdf` from the post-migration-047 codebase once `Liaisoning Cost` is resolved, so root reference artifacts reflect manual `Expected Profit` and the `REDEVELOPMENT STATEMENT` sheet.
3. **P1 (High):** Fix `AreaStatementForm.jsx:522` (`(Elig. 0)` label) and `AreaStatementForm.jsx:236` message to reflect the approved `25% Regular + 25% Slum` Gunthewari split.
4. **P2 (Medium):** Align Excel `FINANCIAL VIABILITY` worksheet `pageSetup.orientation` (`portrait` at `feasibilityExportService.js:425`) to `landscape` if uniform Excel landscape orientation is desired alongside PDF, and confirm whether `PREMIUM_FSI` default `rr_percentage` should be `35%` (client Excel) or `40%` (current DS16 default).
