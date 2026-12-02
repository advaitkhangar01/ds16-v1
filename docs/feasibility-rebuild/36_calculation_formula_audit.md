# DS16 — Calculation Formula Audit

**Document ID:** `docs/feasibility-rebuild/36_calculation_formula_audit.md`  
**Audit Date:** 2026-12-01  
**Module:** Project Details → Area & Financial Feasibility (Area Statement & Financial Viability)  
**Mode:** Read-Only Source Code, Data Flow & Independent Mathematical Audit

---

## 1. Calculation Architecture & Dependency Map (Phase 1)

### 1.1 Authoritative Components Located
- **Authoritative Backend Calculation Engine:** [`server/services/feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js) (`calculateAreaMetrics`, `calculateFinancialMetrics`, `validateAreaStatementInputs`, `deriveTdrSplit`, `resolvePermissibleTdr`, `distributeFsiAndAncillary`, `distributePlineEqually`, `isParkingOnlyFloor`, `isHeightContributingFloor`).
- **Frontend Helpers (No Competing Engine):** [`client/src/utils/feasibilityCalculations.js`](file:///d:/Freelance/ds16-v1/client/src/utils/feasibilityCalculations.js) contains only constants (`SQM_TO_SQFT`, `ROAD_WIDTH_TOTAL_TDR_MAP`, `ROAD_WIDTH_TDR_MAP`), formatting/unit conversion helpers, `isParkingOnlyFloor`, and UI hint `deriveTdrSplit`.
- **Frontend UI Components:**
  - [`AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx) (orchestrates debounced `POST /preview` & transactional save)
  - [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx)
  - [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx)
- **Project Plot Area Source:** `projects.area_sq_ft` via [`server/routes/projects.js`](file:///d:/Freelance/ds16-v1/server/routes/projects.js) and synced into `project_area_statements.plot_area_sqm` by [`server/routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js).
- **Database Tables:** `projects`, `project_area_statements`, `project_area_floors`, `project_financial_viabilities`, `project_statutory_charges`, `project_salable_units`, `project_feasibility_snapshots`, `feasibility_audit_logs`.
- **Export Services:** [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js) (`generateFeasibilityExcelBuffer`, `generateFeasibilityPdfBuffer`).

### 1.2 Dependency Flow
`Project Data (projects.area_sq_ft)` → `Area Statement Inputs (project_area_statements + project_area_floors)` → `Backend Calculation Engine (feasibilityEngine.js)` → `Area Statement Outputs (areaMetrics)` → `Financial Viability (calculateFinancialMetrics)` → `Export Snapshot (getRecalculatedFeasibility / resolveExportData)` → `Excel (.xlsx) / PDF`.

**Single Engine Finding:** Confirmed there is **only one authoritative calculation engine** (`server/services/feasibilityEngine.js`). Frontend components delegate live draft math to `POST /api/projects/:projectId/feasibility/preview`.

---

## 2. Area Statement & Floor-Wise P-Line Formula Register (Phases 2 & 3)

| Ref | Requirement | Approved Formula / Rule | Actual Implemented Formula (`feasibilityEngine.js`) | Status |
|---|---|---|---|---|
| **4.1** | Plot Area | Single authoritative source from `projects.area_sq_ft`; City Survey & Site independent | `project.area_sq_ft / 10.7639104167` rounded to 4 decimals; `PUT /area` overwrites submitted `plot_area_sqm` with canonical project value | **PASS** |
| **4.2** | Net Plotable Area (FR-02) | `Plot Area - Proposed DP Deductions`; reject negative (no clamping) | `roundTo(plotAreaSqm - dpDeductionsSqm, 4)`; rejects `dpDeductions > plotArea` with HTTP 400 | **PASS** |
| **4.3** | Basic FSI | `Net Plotable Area × Basic FSI Factor` | `plotableAreaSqm * basicFsiFactor` (default `1.1`) | **PASS** |
| **4.4** | Paid FSI (FR-05) | Separate Max, Suggested, Effective, Remaining; explicit `0` valid; reject `> max` | `suggestedPaidFsiFactor` defaults to `0` unless demand > Basic FSI; `effectiveProposedPaidFsiFactor` preserves `0` via `parseOptNum`; rejects `> paidFsiFactor` | **PASS** *(Note: auto-suggestion vs legacy 1.6 heuristic documented as REQUIRES CLARIFICATION)* |
| **4.5** | TDR Road Matrix (FR-08) | 9m: 0.40, 12m: 0.65, 15m: 0.80, 18m: 0.90, 24m: 1.10; 50/50 default; Slum = Total - Reg | `ROAD_WIDTH_TOTAL_TDR_MAP` & `deriveTdrSplit`; rejects unrestricted Total TDR & independent Slum TDR overrides | **PASS** |
| **4.6** | Gunthewari Eligibility | Regular = Total TDR; Gunthewari = Slum TDR only (`Regular = 0`); preserve underlying split | `resolvePermissibleTdr` sets `eligibleRegularTdrFactor = 0`, `eligibleSlumTdrFactor = 50% Total` without overwriting DB `regular_tdr_factor` | **PASS** |
| **4.7** | Proposed TDR Consumption (FR-09) | Separate Permissible, Eligible, Suggested, Effective, Remaining; unused not charged | `effectiveProposedRegularTdrFactor` / `effectiveProposedSlumTdrFactor`; Sec A & B charge `proposedTdrSqm` only | **PASS** |
| **4.8** | Mixed-Use Primary FSI Allocation (FR-11) | Explicit Res % + Comm % = 100% (both > 0) applied to Total Primary FSI; 60% Res / 80% Comm Ancillary | Applied to `permissibleTotalBuiltupSqm` & `proposedTotalBuiltupSqm` (`* resRatio * 0.60`, `* commRatio * 0.80`) | **PASS** |
| **4.9** | Proposed Ancillary Utilisation | Independently editable Suggested vs Effective Res & Comm Ancillary in green Proposed Utilization box, explicit `0`, max validation, reset, persistence | **NOT IMPLEMENTED:** Green box only edits `proposed_paid_fsi_factor`, `proposed_regular_tdr_factor`, `proposed_slum_tdr_factor`. Proposed Res/Comm Ancillary is strictly derived from Primary FSI × 60%/80% with no independent edit/override | **FAIL** |
| **4.10** | Permissible & Proposed P-Line | `Primary FSI + Ancillary` without double-counting | **Partial Discrepancy:** When `is_proposed_pline_overridden = true`, `effectiveProposedPlineSqm` uses manual override while Table 1 `E + G1 + G2` (`proposedPlineTotalSqm`) uses Primary + Ancillary formula, causing Table 1 vs Floor Sum / Excel `F19` divergence | **FAIL** |
| **5.0** | 6-Column Floor Table | `1. Floor`, `2. Height (m)`, `3. P-Line Area`, `4. Lobby Area`, `5. No. of Units`, `6. Built-up for Sale (1 Unit)` | Exact 6 columns implemented in UI, Excel, and PDF | **PASS** |
| **5.1** | Parking-Only Floors | Explicit parking floors: P-Line=0, Lobby=0, Units=0, Col 6=`—`, excluded from P-Line total | `isParkingOnlyFloor` enforces 0s; `PUT /area/floors/batch` & `:floorId` reject non-zero P-Line or overrides | **PASS** |
| **5.2** | Lobby Area | Default `15% × P-Line`; editable override; `Lobby <= P-Line` | `roundTo(pline * 0.15, 2)`; override validated `0 <= lobby <= pline` | **PASS** |
| **5.3** | Saleable Area / Unit | `(P-Line - Lobby) / Units` full precision; Total row = Weighted Average | `saleRaw / noOfUnits`; `weightedAverageAreaPerUnitRaw = totalSaleableRaw / totalUnitsCount` | **PASS** |
| **5.4** | Area Balance & Height | Tolerance `±0.05 sq m`; Basements/Terrace excluded from height `H`; `Margin = H / 5` | `AREA_BALANCE_ROUNDING_TOLERANCE_SQM = 0.05`; `isHeightContributingFloor` excludes basement & terrace | **PASS** |

---

## 3. Financial Viability Formula Register (Phase 4)

| Ref | Item | Approved Formula | Implemented Formula (`feasibilityEngine.js`) | Status |
|---|---|---|---|---|
| **6.1** | Cost A, Cost B, Construction D | Benchmark A (`15,000`), B (`26,620`); Actual D (`cost_of_construction_rate`) decoupled | `estimatedCostA/B` never added to total; `costOfConstructionD = effectivePlineSqm * constRate` (0 preserved) | **PASS** |
| **6.2** | Cost of Plot (H) | Independent editable lump-sum, toggleable, raw preserved | `is_cost_of_plot_included` toggle sets effective to `0` while preserving `raw_amount` | **PASS** |
| **6.3.1** | Plan Registration Fees | `Effective P-Line × ₹5.90` | `effectivePlineSqm * 5.90` | **PASS** |
| **6.3.2** | Security Deposit | `min(1% of Cost A, ₹75,000)` | `estimatedCostA > 0 ? Math.min(0.01 * estimatedCostA, 75000) : 0` | **PASS** |
| **6.3.3** | Stacking Charges | `min(0.5% of Cost A, ₹50,000)` | `estimatedCostA > 0 ? Math.min(0.005 * estimatedCostA, 50000) : 0` | **PASS** |
| **6.3.4** | Ancillary Area Charges | `Effective Ancillary × (10% × RR Rate)` | `effectiveAncillarySqm * ((10 / 100) * rrRate)` | **PASS** |
| **6.3.5** | Sewer Connection Charges | `Effective P-Line × ₹2.50` | `effectivePlineSqm * 2.50` | **PASS** |
| **6.3.6** | Development Charges | `Effective P-Line × (2% × RR Rate)` | `effectivePlineSqm * ((2 / 100) * rrRate)` | **PASS** |
| **6.3.7** | Premium FSI Charges | `Effective Paid FSI × (40% × RR Rate)` | `effectivePaidFsiSqm * ((40 / 100) * rrRate)` | **PASS** |
| **6.3.8** | Tree Plantation | `min((Effective P-Line / 74.32) × 500, ₹25,000)` | `effectivePlineSqm > 0 ? Math.min((effectivePlineSqm / 74.32) * 500, 25000) : 0` | **PASS** |
| **6.3.9** | Heritage Fund | `2% × Effective Development Charges` | `roundTo(0.02 * devChargeAmount, 2)` (reads override & enabled flag) | **PASS** |
| **6.3.10** | Labour Welfare Cess | `1% × RR Construction Cost (Cost B)` | `estimatedCostB > 0 ? 0.01 * estimatedCostB : 0` | **PASS** |
| **6.3.11** | TDR Loading Charges | `Effective TDR × (3% × RR Rate)` | `effectiveTdrSqm * ((3 / 100) * rrRate)` | **PASS** |
| **6.3.12** | Labour Welfare on Parking | Manual Admin input only | `is_manual: true`; override endpoint rejects `statutory_LABOUR_WELFARE_PARKING` | **PASS** |
| **6.3.13** | Amalgamation Charges | Excluded (`0`) | Returns `0`, filtered from UI/Excel/PDF | **PASS** |
| **6.4** | Financial Overrides | Calc vs Effective, explicit `0`, reset, audit history, basis drift warning | Backend computes `has_basis_drift` (`|calc - basis| > 1.0`), **but UI (`FinancialViabilityForm.jsx`) never displays a basis drift warning** | **FAIL** *(UI gap)* |
| **6.5** | Sec B, C, D–H, Infra, Interest | Summed once without double-counting | `A + B + C + D + E + F + G + H + Infra + Interest` | **PASS** |
| **6.6** | Sales Receipts | `SqFt = SqM × 10.7639104167`; excludes landowner units | Floor-linked `source_floor_id` uses full-precision `area_for_1_unit_raw`; excludes `landowner_unit_count` | **PASS** |
| **6.7** | Project Viability | `Profit = Developer Receipts - Total Project Cost`; `ROI = Profit / Total Cost × 100` | `netProfit = totalReceipts - totalProjectCost`; `roiPct` computed when `totalProjectCost > 0` | **PASS** |

---

## 4. Independent Mathematical Verification Results (Phase 9)

Independent reference calculations were executed in Node.js without invoking `feasibilityEngine.js` formulas:

### Case 1: DB Project 413 — *Shaubhagya Sarita Residency* (Residential, 12m Road, Cost of Plot Excluded, 7 Floors, 1 Salable Unit)
| Calculation | Application | Independent Result | Difference | Status |
|---|---:|---:|---:|---|
| Net Plotable Area (sq m) | 500.0004 | 500.0004 | 0.0000 | **PASS** |
| Basic FSI (sq m) | 550.00044 | 550.00044 | 0.0000 | **PASS** |
| Paid FSI (sq m) | 0.00 | 0.00 | 0.00 | **PASS** |
| Eligible Regular / Slum TDR | 0.50 / 0.15 | 0.50 / 0.15 | 0.00 / 0.00 | **PASS** |
| Proposed Primary FSI (sq m) | 550.00044 | 550.00044 | 0.0000 | **PASS** |
| Residential Ancillary (sq m) | 330.00 | 330.00 | 0.00 | **PASS** |
| Proposed P-Line (sq m) | 880.00 | 880.00 | 0.00 | **PASS** |
| Statutory Demand A (₹) | 28,312.34 | 28,312.34 | 0.00 | **PASS** |
| Total Project Cost (₹) | 28,312.34 | 28,312.34 | 0.00 | **PASS** |
| Developer Receipts (₹) | 14,040,000.00 | 14,040,000.00 | 0.00 | **PASS** |
| Project Profit (₹) | 14,011,687.66 | 14,011,687.66 | 0.00 | **PASS** |

### Case 2: Commercial 18m Road + DP Deduction (150 m²) + Paid FSI Override (0.40) + Regular TDR Override (0.60)
| Calculation | Application | Independent Result | Difference | Status |
|---|---:|---:|---:|---|
| Net Plotable Area (sq m) | 1,050.00 | 1,050.00 | 0.00 | **PASS** |
| Paid FSI (sq m) | 420.00 | 420.00 | 0.00 | **PASS** |
| Regular / Slum TDR (sq m) | 525.00 / 210.00 | 525.00 / 210.00 | 0.00 | **PASS** |
| Proposed Primary FSI (sq m) | 2,310.00 | 2,310.00 | 0.00 | **PASS** |
| Commercial Ancillary (sq m) | 1,848.00 | 1,848.00 | 0.00 | **PASS** |
| Proposed P-Line (sq m) | 4,158.00 | 4,158.00 | 0.00 | **PASS** |

### Case 3: Gunthewari 24m Road (`Total 1.10 -> Elig Slum 0.55, Reg 0`)
| Calculation | Application | Independent Result | Difference | Status |
|---|---:|---:|---:|---|
| Eligible Reg / Slum TDR | 0.00 / 0.55 | 0.00 / 0.55 | 0.00 | **PASS** |
| Proposed Primary FSI (sq m) | 1,480.00 | 1,480.00 | 0.00 | **PASS** |
| Residential Ancillary (sq m) | 888.00 | 888.00 | 0.00 | **PASS** |
| Proposed P-Line (sq m) | 2,368.00 | 2,368.00 | 0.00 | **PASS** |

### Case 4: Mixed Use 70/30 + 18m Road + Parking-Only Floors + Cost of Plot Included (₹2.5 Cr)
| Calculation | Application | Independent Result | Difference | Status |
|---|---:|---:|---:|---|
| Net Plotable Area (sq m) | 900.00 | 900.00 | 0.00 | **PASS** |
| Proposed Primary FSI (sq m) | 1,665.00 | 1,665.00 | 0.00 | **PASS** |
| Res / Comm Ancillary (sq m) | 699.30 / 399.60 | 699.30 / 399.60 | 0.00 | **PASS** |
| Proposed P-Line (sq m) | 2,763.90 | 2,763.90 | 0.00 | **PASS** |
| Statutory Demand A (₹) | 9,495,268.33 | 9,495,268.33 | 0.00 | **PASS** |
| Cost of TDR B (₹) | 6,682,500.00 | 6,682,500.00 | 0.00 | **PASS** |
| Total Project Cost (₹) | 104,170,768.33 | 104,170,768.33 | 0.00 | **PASS** |
