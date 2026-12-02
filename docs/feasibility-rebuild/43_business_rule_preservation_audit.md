# DS16 — Business Rule Preservation & Drift Audit

**Document ID:** `docs/feasibility-rebuild/43_business_rule_preservation_audit.md`  
**Audit Date:** 2026-12-01  
**Scope:** Preservation of Approved DS16 Rules (§4), Rule Drift Detection (§5), Application Structure (§6), Change Control (§9), and Versioning/Snapshots (§10)  

---

## 1. Approved Business Rule Preservation Matrix (§4.1 – §4.11)

| § | Approved DS16 Rule | Backend | Frontend | Database | Excel | PDF | Status |
|---|---|---|---|---|---|---|---|
| **4.1** | Project Plot Area inherited from `projects.area_sq_ft`; City Survey & Site Area separate; snapshots preserved | PASS | PASS | PASS | PASS | PASS | **PASS** |
| **4.2** | `Net Plotable Area = Project Plot Area - Proposed DP Deductions` (`FR-02`) | PASS | PASS | PASS | PASS | PASS | **PASS** |
| **4.3** | Primary FSI Allocation (`Res + Comm = 100%`, both `> 0` for Mixed Use) (`FR-11`) | PASS | PASS | PASS | PASS | PASS | **PASS** |
| **4.4** | Ancillary Area (`Res × 60%`, `Comm × 80%` independent; **suggested & effective proposed ancillary separate and editable**) | **FAIL** | **FAIL** | **FAIL** | **FAIL** | **FAIL** | **FAIL** |
| **4.5** | Paid FSI & TDR: suggested auto-calc, editable, calculated vs effective separate, explicit `0` valid, no auto-100% consumption (`FR-05`/`FR-09`) | PASS | PASS | PASS | PASS | PASS | **PASS** |
| **4.6** | TDR: Road-width derived (`24m = 1.10`), 50/50 split, Regular editable, Slum remainder, invalid rejected, Gunthewari Slum-only, unused uncharged | PASS | PASS | PASS | PASS | PASS | **PASS** |
| **4.7** | Parking-only floors: `P-Line=0`, `Lobby=0`, `Units=0`, excluded from total, height preserved, Ground Floor not auto-parking | PASS | PASS | PASS | PASS | PASS | **PASS** |
| **4.8** | Floor-wise Saleable (`P-Line - Lobby`), `1 Unit = Saleable / Units`, Lobby default `15%`, weighted avg total row | PASS | PASS | PASS | PASS | PASS | **PASS** |
| **4.9** | Cost of Plot: independent lump-sum, no compulsory rate, no RR/Area derivation, include/exclude toggle, included once | PASS | PASS | PASS | PASS | PASS | **PASS** |
| **4.10** | Statutory Charges: ₹75k/₹50k/₹25k caps, 10%/2%/40%/2% Heritage/1% Cess/3% TDR Loading, manual Parking Welfare, no Amalgamation | PASS | PARTIAL *(no `has_basis_drift` UI)* | PASS | PASS | PASS | **PARTIAL** |
| **4.11** | `Project Profit = Developer Receipts - Total Project Cost` (excl. owner inventory); **ROI must NOT be calculated until denominator approved** | **CONFLICT** *(calculates `roiPct`)* | **CONFLICT** *(displays `ROI (%)`)* | N/A | **CONFLICT** *(exports `ROI (%)`)* | **CONFLICT** *(exports `ROI (%)`)* | **CONFLICT** |

---

## 2. Rule Drift & Duplicate/Dead Logic Findings (§5)

### 2.1 Critical & High Rule Drift
1. **Unapproved ROI Calculation Active Across Stack (§4.11 — CONFLICT):**
   - `server/services/feasibilityEngine.js:1799` computes `roiPct = totalProjectCost > 0 ? (netProfit / totalProjectCost) * 100 : 0`.
   - `client/src/components/projects/feasibility/FinancialViabilityForm.jsx:1239-1245` renders Row `4: ROI (%)`.
   - `server/services/feasibilityExportService.js:898-903` (Excel) and `L1206` (PDF) export `ROI (%)`.
   - `server/routes/feasibility.js:2305` returns `roi_pct` in `/export` JSON.
   - **Action Required (pending approval):** Remove/suppress ROI calculation and display until denominator is explicitly approved.

2. **Proposed Ancillary Area Not Independently Editable (§4.4 — FAIL):**
   - `feasibilityEngine.js:1188-1203` strictly derives `proposedResidentialAncillarySqm` and `proposedCommercialAncillarySqm` from `proposedTotalBuiltupSqm × ratio × pct`.
   - There are no DB columns, API parameters, or UI controls to store or edit effective proposed residential/commercial ancillary values separately from suggested values.

3. **Excel `Area (SQ M)!F19` Ignores Manual Row H Override (§4.10 / Export Parity — FAIL):**
   - `feasibilityExportService.js:181` sets `F19` formula to `'F15+F17+F18'` even when `areaMetrics.isProposedPlineOverridden` is `true`.
   - Meanwhile `FINANCIAL VIABILITY!H6` (`L464-466`) references `'Area (SQ M)'!F19` when overridden, causing Excel to compute the un-overridden sum instead of the manual Row H override.

4. **Effective P-Line Divergence Between Backend Financial Engine & Excel (`effectivePlineSqm` — PARTIAL):**
   - `feasibilityEngine.js:1433-1435` selects `totalProposedPlineSqm` if `> 0`, falling back to `effectiveProposedPlineSqm`.
   - `feasibilityExportService.js:464-466` selects `'Area (SQ M)'!F19` if `isProposedPlineOverridden` is `true`, even if floor P-Lines are `> 0`.

5. **PDF Export Pagination & Orientation Defects (`feasibilityExportService.js` — FAIL):**
   - Footer at `doc.page.height - 20` (`L1218`) is below `margins.bottom: 28`, causing PDFKit to auto-add trailing blank pages.
   - `drawPdfTable` (`L935, L966, L986`) calls `doc.addPage()` without preserving `layout: 'portrait'`, flipping Portrait Financial Viability overflow pages to Landscape.

### 2.2 Legacy / Dead Formulas & Duplicate Helpers
1. **Legacy `dividing_factor` & `0.30 TDR` Math Still Executed (`feasibilityEngine.js:1229-1234`):**
   - Computes `proposedAfterExistingSqm`, `baseDividingFactorSqm` (`dividing_factor = 1.6`), `derivedAncillaryAreaSqm`, `tdrOfPlotSqm = plotableAreaSqm * 0.30`, `paidFsiRequiredSqm`.
   - Not used by UI or exports, but still returned by `calculateAreaMetrics`. Should be deprecated/removed after verification.
2. **Legacy `cost_of_basement` / `rent_amount` / `stacked_parking_cost` Fallback (`feasibilityEngine.js:1645-1668`):**
   - When both multiplier inputs are `0` (e.g. `basement_area_sqm = 0 && basement_rate_per_sqm = 0`), the engine falls back to `financial.cost_of_basement`. Since `AreaFeasibilityTab.jsx` does not send `cost_of_basement`, `rent_amount`, or `stacked_parking_cost` in `PUT /financial`, a legacy DB row with non-zero values in those columns would silently resurrect old costs when a user zeroes out the rate/area.
3. **Frontend Duplicate Helpers (`client/src/utils/feasibilityCalculations.js` & `AreaFeasibilityTab.jsx`):**
   - `ROAD_WIDTH_TOTAL_TDR_MAP`, `ROAD_WIDTH_TDR_MAP`, `isParkingOnlyFloor`, `deriveTdrSplit` are duplicated between backend and frontend, and `validateAreaDraftClient` duplicates backend validation.
   - While frontend `AreaStatementForm` and `FinancialViabilityForm` render strictly from backend `areaMetrics`/`financialMetrics` (no shadow math), these shared constants/helpers should be kept strictly synchronized or served from backend config.
4. **Unused/Legacy Database Columns:**
   - `project_area_statements.parking_config`, `regulatory_profile`, `dividing_factor`, `existing_builtup_area_sqm`, `margin_meters`, `tdr_factor`, `proposed_tdr_factor`.
   - `project_area_floors.builtup_for_owners_sqm`, `rate_per_sqm`, `cost_for_1_unit`.
   - `project_financial_viabilities.cost_of_plot_rate_per_sqm`, `cost_of_basement`, `rent_amount`, `stacked_parking_cost`.
   - *(Per Section 12, do NOT delete these columns without explicit approval & migration.)*
5. **Retired Component File:**
   - `client/src/components/projects/feasibility/FeasibilityDocumentPreview.jsx` returns `null` and is not imported anywhere.

---

## 3. Application Structure Preservation (§6)

| Requirement | Observed State | Status |
|---|---|---|
| Strictly 2 tabs (`Area Statement`, `Financial Viability`) | Verified in `AreaFeasibilityTab.jsx:216-226, 797-822` (stale URL subtabs redirect to `area-statement`) | **PASS** |
| Original spreadsheet-style table structures | Verified in `AreaStatementForm.jsx` (Table 1 `1..4, A..H`; Table 2 6-col Floor P-Line) & `FinancialViabilityForm.jsx` | **PASS** |
| Minimal-input form structure | Verified; no extra unapproved user-facing data sections added | **PASS** |
| Parking calculations table excluded | Verified: `calculateParkingRequirements()` returns `{ excludedFromScope: true }`; no parking table in UI or exports | **PASS** |

---

## 4. Snapshot & Versioning Audit (§10)

Inspecting `project_feasibility_snapshots` (`028_project_timeline_and_feasibility.sql:264-273`) and `POST /snapshots` (`routes/feasibility.js:2094-2132`):

| Required Snapshot Metadata (§10) | Current State | Status |
|---|---|---|
| Calculation engine version | **Missing** (no `engine_version` in table or JSON payload) | **MISSING** |
| Business-rule version | **Missing** (no `rule_version` in table or JSON payload) | **MISSING** |
| Applicable configuration version | **Missing** (`REGULATORY_PROFILES` exists in `feasibilityEngine.js:11-48` with `version: '2020.1'`, but is never invoked or stored in snapshots) | **MISSING** |
| Source project values | Present (`statement`, `financial`, `floors`) | **PASS** |
| Effective input values | Present (`statement`, `financial`, `statutoryCharges`, `salableUnits`) | **PASS** |
| Calculated outputs | Present (`areaMetrics`, `financialMetrics`) | **PASS** |
| Overrides | Present (`financial.overrides`, `is_pline_overridden`, `is_lobby_overridden`, `is_regular_tdr_overridden`, `is_proposed_pline_overridden`) | **PASS** |
| Timestamp | Present (`created_at TIMESTAMPTZ DEFAULT NOW()`) | **PASS** |
| Project association | Present (`project_id REFERENCES projects(id) ON DELETE CASCADE`) | **PASS** |

### Backward-Compatible Versioning Proposal (For Future Approval)
1. Export `ENGINE_VERSION = 'ds16-engine-2.0.0'`, `BUSINESS_RULE_VERSION = 'ds16-rules-2026.1'`, and active `config_version` from `REGULATORY_PROFILES` in `feasibilityEngine.js`.
2. Add additive, nullable columns (or JSONB `metadata` key inside `area_data_snapshot` / `financial_data_snapshot`) on `project_feasibility_snapshots`: `engine_version VARCHAR(50)`, `business_rule_version VARCHAR(50)`, `config_version VARCHAR(50)`.
3. Legacy snapshots with `NULL` version metadata remain untouched and readable via `resolveExportData` (`snap.area_data_snapshot.areaMetrics` / `financialMetrics` are already used directly without re-running newer engine formulas when present!).

---

## 5. Controlled Business-Rule Change Process (§9)

Every future modification to an approved DS16 calculation must follow this 10-point change gate before any code or schema edit:
1. **Rule ID** (from `41_master_business_rule_register.md`).
2. **Existing Approved Behaviour** (exact formula, bounds, and rounding).
3. **Proposed New Behaviour** (exact formula, bounds, and rounding).
4. **Reason for Change** (regulatory update, client sign-off, or defect fix).
5. **Affected Calculations** (downstream dependency chain from `42_business_rule_traceability_matrix.md`).
6. **Affected Database Fields** (columns, constraints, and backward compatibility).
7. **Affected Exports** (Excel formulas/cells and PDF tables).
8. **Migration Impact** (existing projects and historical snapshots).
9. **Regression Tests** (new/updated automated tests proving both old snapshot preservation and new rule correctness).
10. **Explicit Approval** recorded before implementation.
