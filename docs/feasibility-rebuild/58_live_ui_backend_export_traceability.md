# Live UI → Backend → DB → Export Traceability Matrix

**Document ID:** `docs/feasibility-rebuild/58_live_ui_backend_export_traceability.md`  
**Audit Date:** 2026-12-03  
**Traceability Chain:** UI Component → API Route (`feasibility.js`) → Engine (`feasibilityEngine.js`) → DB Schema → Export (`feasibilityReportModel.js` / `feasibilityExportService.js`)

---

## 1. Feature-by-Feature Compliance Status

| # | Feature / Requirement | Status | Code Evidence (UI → Backend → Export) |
|---|---|---|---|
| 1 | Permissible vs Proposed Area Statement separation | **MATCH** | `AreaStatementForm.jsx` renders separate Permissible and Proposed tables; `feasibilityEngine.js:926-946` vs `1046-1107`; `feasibilityExportService.js` renders side-by-side Permissible vs Proposed columns. |
| 2 | Permissible Res/Comm Ancillary (60% / 80%) | **MATCH** | `feasibilityEngine.js:943-944` (`permissibleCommercialFsiSqm * 0.80`, `permissibleResidentialFsiSqm * 0.60`). |
| 3 | Proposed Res/Comm Ancillary suggestions & independent edits | **MATCH** | `feasibilityEngine.js:1082-1097` (`suggestedResidentialAncillarySqm`, `suggestedCommercialAncillarySqm`, `rawPropResAnc`, `rawPropCommAnc`); `null` vs `0` preserved via `parseOptNum()`. |
| 4 | Mixed-use allocation & floor-wise validation | **MATCH** | `feasibilityEngine.js:831-925`, `1118-1190`; reconciles `primary_fsi_residential_pct` / `primary_fsi_commercial_pct` and floor usage distribution. |
| 5 | Lobby percentage editable (15% default) | **MATCH** | `DEFAULT_LOBBY_AREA_PCT = 15.0` (`feasibilityEngine.js:10`), `lobbyAreaPct` (`1207-1210`), `AreaStatementForm.jsx` input, exported in PDF & Excel. |
| 6 | Parking-only Ground/Stilt floor = 0 P-Line, 0 height, 0 lobby, 0 units | **MATCH** | `isParkingOnlyFloor()` (`feasibilityEngine.js:319`), excluded from habitable distribution (`636, 708, 874`), lobby strictly `0` (`1282-1285`). |
| 7 | Gunthewari TDR = 50% of Total TDR (25% Reg + 25% Slum) | **PARTIAL** | Backend `ROAD_WIDTH_TDR_MAP` (`feasibilityEngine.js:85-89`) and `resolvePermissibleTdr` (`238-262`) correctly compute 25% Reg + 25% Slum = 50% Total. **UI Mismatch:** `AreaStatementForm.jsx:522` still displays `(Elig. 0)` and `AreaStatementForm.jsx:236` says `'Regular TDR is locked for Gunthewari plots.'` |
| 8 | Cost of Plot = Plot Area × editable rate/sqm | **MATCH** | `feasibilityEngine.js:1834-1851` (`plotAreaSqm * effectivePlotRate`), `FinancialViabilityForm.jsx:717-789`. |
| 9 | Infrastructure Cost = 2 × 1-slab P-Line × rate/sqm | **MATCH** | `feasibilityEngine.js:1561, 1876-1886` (`2 * singleSlabPlineSqm * effectiveInfraRate`), `FinancialViabilityForm.jsx:792-825`. |
| 10 | Additional Expenses (Section C) defaults & editable values | **MATCH** | `DEFAULT_ADDITIONAL_EXPENSES` (`feasibilityEngine.js:14-22`), `Consultants Fees` = 2.5% (`1819`), `advocate_fees` included in `totalExpensesC` (`1822-1830`). |
| 11 | Estimated Cost-A (₹15,000/sqm) & Cost-B (₹26,620/sqm) defaults | **MATCH** | `feasibilityEngine.js:11-12` (`DEFAULT_ESTIMATED_COST_A_RATE = 15000`, `DEFAULT_ESTIMATED_COST_B_RATE = 26620`). |
| 12 | Statutory Charges + Amalgamation + Rain Water Harvesting | **MATCH** | `feasibilityEngine.js:1637-1717`, `FinancialViabilityForm.jsx:425-470`, `feasibilityReportModel.js:298`. |
| 13 | Receipts terminology (No "Dev" / "Developer" in user-facing labels) | **MATCH** | `FinancialViabilityForm.jsx:1226-1315` uses `Salable Units Cost`, `Units`, `Total Receipts`, `(X Owner)` — no user-facing "Dev"/"Developer" labels. |
| 14 | Project Viability Summary (ROI hidden/uncalculated) | **MATCH** | `feasibilityEngine.js:2072-2073` (`roiPct: null, roiApproved: false`); `FinancialViabilityForm.jsx:1321-1347` displays only Project Cost, Total Receipts, Profit. |
| 15 | Multi-Plot Financial Statement of Redevelopment | **PARTIAL** | Implemented end-to-end (`047_redevelopment_plots.sql`, `evaluateRedevelopmentPlots`, `RedevelopmentStatementSection.jsx`, `buildRedevelopmentSheet`, PDF Section 4). **Gap:** `Liaisoning Cost` is `Unresolved (Not Mapped)`. |

---

## 2. PDF and Excel Export Reconciliation (`DS16_Feasibility_Akshay_Gulhane_Dabha`)

Inspected existing workspace exports [DS16_Feasibility_Akshay_Gulhane_Dabha.xlsx](file:///d:/Freelance/ds16-v1/DS16_Feasibility_Akshay_Gulhane_Dabha.xlsx) and [DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf](file:///d:/Freelance/ds16-v1/DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf), plus current export code in [feasibilityExportService.js](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js) and [feasibilityReportModel.js](file:///d:/Freelance/ds16-v1/server/services/feasibilityReportModel.js):

| Field | Excel Export Value | PDF Export Value | Status |
|---|---|---|---|
| Plot Area (Sq.m) | `532.2743` | `532.274` | **MATCH** (3-dec display in PDF) |
| Permissible P-Line (Sq.m) | `1,639.41` | `1,639.410` | **MATCH** |
| Proposed P-Line (Sq.m) | `1,530.99` | `1,530.990` | **MATCH** |
| Floor-wise P-Line Total | `1,531.00` | `1,531.00` | **MATCH** |
| Lobby Total | `229.63` | `229.63` | **MATCH** |
| Statutory Demand (Total A) | `₹25,57,554.53` | `₹25,57,554.53` | **MATCH** |
| Cost of TDR (Section B) | `₹7,18,199.04` | `₹7,18,199.04` | **MATCH** |
| Additional Expenses (Section C) | `₹14,98,984.20` | `₹14,98,984.20` | **MATCH** |
| Cost of Plot (Section H) | `₹2,00,52,901.98` | `₹2,00,52,901.98` | **MATCH** |
| Cost of Construction (Section D) | `₹3,29,59,368.00` | `₹3,29,59,368.00` | **MATCH** |
| Cost of Infrastructure | `₹54,93,228.72` | `₹54,93,228.72` | **MATCH** |
| Total Project Cost | `₹6,32,80,236.47` | `₹6,32,80,236.47` | **MATCH** |
| Total Receipts | `₹10,39,47,792.00` | `₹10,39,47,792.00` | **MATCH** |
| Project Viability Profit | `₹4,06,67,555.53` | `₹4,06,67,555.53` | **MATCH** |
| Redevelopment Expected Profit *(root sample)* | `₹4,06,67,555.53` (`calculated`) | `₹4,06,67,555.53` | **STALE SAMPLE** (Pre-migration-047; current code uses manual `expected_profit_salable`) |
| PDF Page Orientation & Section Order | N/A (`FINANCIAL VIABILITY` sheet is `portrait` at line 425) | All 4 pages `841.89 × 595.28` (Landscape); Redevelopment is Page 4 (final) | **MATCH** (PDF); **Minor** (Excel `FINANCIAL VIABILITY` portrait) |
