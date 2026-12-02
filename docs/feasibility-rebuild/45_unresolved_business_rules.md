# DS16 — Unresolved Business Rules & Decisions Register

**Document ID:** `docs/feasibility-rebuild/45_unresolved_business_rules.md`  
**Audit Date:** 2026-12-01  
**Scope:** Business rules requiring explicit client/architect approval before implementation  

---

## 1. ROI Denominator Approval (§4.11 — CRITICAL CONFLICT)

- **Rule Reference:** `FV-15` / Section 4.11
- **Approved Mandate:** *"ROI must not be calculated until its denominator is explicitly approved."*
- **Current Implementation Conflict:**
  - `server/services/feasibilityEngine.js:1799` calculates `roiPct = totalProjectCost > 0 ? (netProfit / totalProjectCost) * 100 : 0` (using `totalProjectCost` as denominator).
  - `client/src/components/projects/feasibility/FinancialViabilityForm.jsx:1239-1245` displays Row `4: ROI (%)`.
  - `server/services/feasibilityExportService.js:898-903` (Excel) and `L1206` (PDF) export `ROI (%)`.
  - `server/routes/feasibility.js:2305` returns `roi_pct` in `/export` JSON.
- **Decision Required:**
  1. **Option A (Strict §4.11 Compliance):** Suppress/remove `ROI (%)` calculation, UI row, Excel row, and PDF row until the denominator is formally approved.
  2. **Option B:** Formally approve `Total Project Cost` (or `Developer Investment excluding Landowner/Plot` or `Total Receipts`) as the canonical ROI denominator.

---

## 2. Independent Proposed Ancillary Editing (§4.4 — HIGH GAP)

- **Rule Reference:** `AS-16`, `AS-17` / Section 4.4
- **Approved Mandate:** *"Suggested and effective proposed ancillary values must remain separate and editable."*
- **Current Implementation Gap:**
  - `feasibilityEngine.js:1188-1203` computes Proposed Residential Ancillary (`60%`) and Proposed Commercial Ancillary (`80%`) strictly as derived values; there are no separate editable effective proposed ancillary fields in DB, API, or UI.
- **Decision Required:**
  - Confirm exact validation bounds for edited Proposed Residential / Commercial Ancillary Area:
    - Non-negative (`>= 0`, explicit `0` valid).
    - Upper bound: capped at `Permissible Residential/Commercial Ancillary Area` (or `Proposed Primary FSI × 60% / 80%`)?
    - When overridden, how should floor-wise `distributeFsiAndAncillary` reconcile? (e.g., scale floor ancillary proportionally or keep Table 1 Proposed P-Line = `Primary FSI + Effective Res Anc + Effective Comm Anc`).

---

## 3. Effective P-Line Precedence When Row H Override & Floor P-Lines Coexist

- **Rule Reference:** `AS-18`, `FV-03`, `FV-04`, `FV-05`
- **Observed Discrepancy:**
  - `feasibilityEngine.js:1433-1435` uses `totalProposedPlineSqm` (sum of floor P-Lines) if `> 0`, even when `is_proposed_pline_overridden` is `true` and `total_proposed_pline_override_sqm` differs.
  - `feasibilityExportService.js:464-466` uses `'Area (SQ M)'!F19` when `is_proposed_pline_overridden` is `true`.
- **Decision Required:**
  - Confirm that when `is_proposed_pline_overridden` is `true`, `effectiveProposedPlineSqm` (`total_proposed_pline_override_sqm`) is authoritative for Financial Viability Cost A, Cost B, Construction Cost D, and Statutory Charges unless floors are redistributed to match it.

---

## 4. Legacy / Deprecated Fields & Fallback Removal

- **Observed Legacy Artifacts:**
  - `feasibilityEngine.js:1229-1234`: Legacy `dividing_factor` (`1.6`) and `0.30 TDR` calculations still executed and returned in `calculateAreaMetrics`.
  - `feasibilityEngine.js:1645-1668`: Fallback to legacy `cost_of_basement`, `rent_amount`, `stacked_parking_cost` when rate/area/slots/months are `0`.
  - Unused DB columns: `cost_of_plot_rate_per_sqm`, `parking_config`, `regulatory_profile`, `builtup_for_owners_sqm`, `rate_per_sqm`, `cost_for_1_unit`.
- **Decision Required:**
  - Approve removal of dead `dividing_factor`/`0.30` calculations from `calculateAreaMetrics` and removal of legacy `cost_of_basement`/`rent_amount`/`stacked_parking_cost` fallback so explicit `0` inputs never resurrect stale DB values.

---

## 5. Snapshot Versioning Schema Extension (§10)

- **Observed Gap:** `project_feasibility_snapshots` lacks `engine_version`, `business_rule_version`, and `config_version`.
- **Decision Required:**
  - Approve additive, backward-compatible migration adding `engine_version`, `business_rule_version`, and `config_version` columns (nullable for legacy snapshots) and populating them on `POST /snapshots`.
