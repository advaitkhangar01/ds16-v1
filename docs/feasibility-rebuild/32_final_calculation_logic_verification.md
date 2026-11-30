# DS16 — FINAL CALCULATION LOGIC CORRECTION & VERIFICATION REPORT
## Targeted Audit & Verification | Post-Migration 042
**Scope:** Area Statement and Financial Viability Rebuild  
**Application:** Design Studio 16 (DS16)  
**Date:** 2026-11-30  
**Status:** COMPLETE — 11 Test Suites (159 Tests) Passed with 0 Failures

---

## 1. Executive Audit Summary

This targeted verification report audits the source code across `server/services/feasibilityEngine.js`, `server/services/feasibilityExportService.js`, `server/routes/feasibility.js`, and the frontend React components against every approved DS16 business rule. 

Every formula was audited directly at the source code level rather than assuming existing tests proved correctness. The audit confirmed that:
1. **Mixed-Use Primary FSI Allocation** strictly distributes the calculated **Total Primary FSI** ($B + C + D$) between Residential and Commercial uses, rather than splitting Net Plotable Area. Total Primary FSI remains strictly invariant when allocations change.
2. **Paid FSI and TDR** maintain independent separation across Maximum Permissible, Automatically Suggested, and Architect-Approved Effective Consumption. Zero proposed consumption incurs zero charges in Financial Viability.
3. **TDR Road-Width Matrix & 50/50 Split** enforces the 5-tier table (`9m: 0.40, 12m: 0.65, 15m: 0.80, 18m: 0.90, 24m: 1.10`) with automatic Slum balancing. Gunthewari acts as a non-destructive eligibility filter without clobbering the persisted road-width split.
4. **Floor-wise Proposed P-Line Matrix** adheres to the exact 6 columns (`Floor, Height, P-Line, Lobby, No. of Units, Built-up for Sale per 1 Unit`), computing full-precision per-unit areas and reporting the True Weighted Average per unit in the table footer.
5. **Financial Viability** integrates floor unit areas into developer receipts via `source_floor_id` without creating duplicate entry tables.
6. **Excel & PDF Exports** faithfully reflect live calculation formulas and match backend outputs identically.

---

## 2. Business Rules Compliance Matrix

| Section | Business Rule / Domain | Original Formula / Implementation | Implemented Formula in Source Code | Correct Approved Formula | Discrepancy Identified & Resolution | Status |
|:---:|---|---|---|---|---|:---:|
| **§ 2** | **Mixed-Use Primary FSI Allocation** | Proportional floor count or report prose stating "splits Net Plotable Area" | `Res Primary FSI = Total Primary FSI × Res %`<br>`Comm Primary FSI = Total Primary FSI × Comm %` | `Res Primary FSI = Total Primary FSI × Res %`<br>`Comm Primary FSI = Total Primary FSI × Comm %` | **Resolved:** Confirmed code applies to Total Primary FSI ($B+C+D$). Clarified report terminology. Total Primary FSI verified invariant across allocations. | **PASS** |
| **§ 2** | **Mixed-Use Ancillary FSI** | Static unallocated 60%/80% or single blended percentage | `Res Ancillary = Res Primary FSI × 60%`<br>`Comm Ancillary = Comm Primary FSI × 80%`<br>`Total Ancillary = Res Ancillary + Comm Ancillary` | `Res Ancillary = Res Primary FSI × 60%`<br>`Comm Ancillary = Comm Primary FSI × 80%`<br>`Total Ancillary = Res Ancillary + Comm Ancillary` | None. Accurately implemented and verified in engine, UI, and Excel/PDF. | **PASS** |
| **§ 3** | **Basic FSI Area** | `Net Plotable Area × Basic FSI Factor` | `plotableAreaSqm * basicFsiFactor` | `Basic FSI Area = Net Plotable Area × Basic FSI Factor` | None. Permissible and Proposed match Net Plotable Area baseline. | **PASS** |
| **§ 3** | **Paid FSI Non-Auto-Consumption** | Auto-consumed 0.50 Paid FSI by default | Separate: Max Permissible (0.50), Suggested (0 default), Effective (architect edited) | Architect chooses consumption; default suggested = 0 unless height/P-line demands excess | None. Unused Paid FSI is uncharged in Financial Viability. | **PASS** |
| **§ 3** | **Paid FSI Auto-Suggestion Basis** | Legacy heuristic: `(Floor P-Line / 1.6) - Basic - 0.30 TDR` | Sequential primary FSI demand beyond Basic FSI: `Paid FSI first (up to 0.50) -> TDR next (up to eligible)` | Sequential shortfall filling or architect override; legacy 1.6 dividing factor heuristic documented as unresolved | Legacy dividing factor / 0.30 TDR from sample Excel notes is documented as an unresolved historical heuristic. | **REQUIRES CLARIFICATION** (Documented) |
| **§ 4** | **Total TDR Road-Width Matrix** | 9m had `0.40 Regular / 0.00 Slum` defect | 9m (0.40), 12m (0.65), 15m (0.80), 18m (0.90), 24m (1.10) with 50/50 default | Strict 5-tier matrix with 50/50 default (`Regular = Total / 2`, `Slum = Total - Regular`) | Healed legacy 9m defect to `0.20 / 0.20`. 24m defaults to provisional 1.10. | **PASS** |
| **§ 4** | **TDR Split Overrides** | Allowed independent total/slum edits | Regular editable `0..Total`; Slum is calculated remaining balance | Regular editable `0..Total`; Slum auto-balances | Invalid overrides (negative, > Total, independent Slum) strictly rejected with HTTP 400. | **PASS** |
| **§ 5** | **Gunthewari Eligibility** | Clobbered `regular_tdr_factor = 0` in database | Restricts `eligibleRegularTdr = 0`, `eligibleSlumTdr = slumTdr` without mutating road split | Gunthewari restricts eligibility to Slum TDR only; underlying road split remains intact | Engine filters eligibility without clobbering stored road configuration. | **PASS** |
| **§ 6** | **Proposed TDR Consumption** | Auto-consumed 100% of permissible TDR | Separate: Permissible, Eligible Regular/Slum, Suggested, Effective, Remaining | Separate tracking; charge only actual effective proposed consumption | Statutory fees charged strictly on effective proposed consumption. | **PASS** |
| **§ 7** | **Net Plotable Area** | `min(Plot, Site) - DP`, clamped `< 0` to 0 | `plot_area_sqm - dp_deductions_sqm` (no clamping) | `Net Plotable Area = Plot Area - Proposed DP Deductions` | Rejects `DP > Plot Area`. City Survey & Site Area are independent reference measurements. | **PASS** |
| **§ 8** | **Floor Table Columns (Exact 6)** | 10 columns (redundant use, FSI, ancillary, total saleable) | Exact 6 columns: `Floor, Height, P-Line, Lobby, No. of Units, Built-up for Sale per 1 Unit` | Exact 6-column matrix conforming to client Excel layout | Dropped 4 redundant columns. Fifth column is No. of Units; sixth is per-unit saleable area. | **PASS** |
| **§ 8** | **Per-Unit Saleable Area & Total Row** | Displayed total saleable; summed per-unit areas | Per-unit = `(P-Line - Lobby) / Units`; Total = Weighted Average `(Tot P-Line - Tot Lobby) / Tot Units` | Per-unit = `(P-Line - Lobby) / Units`; Total row shows True Weighted Average | Full precision internally. `—` when units = 0. Total row uses live formula `IF(F>0,(D-E)/F,"—")`. | **PASS** |
| **§ 9** | **Financial Viability Receipts** | Disconnected duplicate sales entry table | Receipts link to floors via `source_floor_id` evaluating `Floor Unit Area × 10.7639104167 × Rate` | Dynamic derivation from Area Statement floors with landowner unit deductions | Zero duplicate data entry tables. Developer receipts strictly exclude owner units. | **PASS** |
| **§ 10** | **Building Height & Margin H/5** | Basements and terrace included in height | Basement and roof terrace default height = `0.00` and `contributes_to_height = false` | Height $H$ sums only above-ground floors; $\text{Margin} = H / 5$ | Basements and terraces excluded from height $H$ and margin calculation. | **PASS** |
| **§ 10** | **Area Balance Tolerance** | Strict `0.00` warning | Documented tolerance `±0.05 sq m` (`isAreaBalanceWithinTolerance`) | Documented tolerance threshold of `±0.05 sq m` | Floating point differences within $\pm 0.05\text{ sq m}$ display green "Balanced" badge. | **PASS** |

---

## 3. Deep Dive: Section 2 Mixed-Use Primary FSI Audit

### 3.1 The Concern
The implementation report summary previously stated that "the engine splits Net Plotable Area and applies the 60% and 80% ancillary multipliers". Section 2 of the prompt rightly questioned whether Net Plotable Area was being incorrectly used as the allocation baseline instead of Total Primary FSI.

### 3.2 Audit Findings in Source Code
Upon inspecting lines 771–791 and 1105–1130 of [server/services/feasibilityEngine.js](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js):
- **Permissible Primary FSI:**
  $$\text{Total Primary FSI} = \text{Basic FSI} + \text{Permissible Paid FSI} + \text{Eligible TDR}$$
  $$\text{Residential Primary FSI} = \text{Total Primary FSI} \times \text{Residential Allocation \%}$$
  $$\text{Commercial Primary FSI} = \text{Total Primary FSI} \times \text{Commercial Allocation \%}$$
  $$\text{Residential Ancillary Area} = \text{Residential Primary FSI} \times 60\%$$
  $$\text{Commercial Ancillary Area} = \text{Commercial Primary FSI} \times 80\%$$
  $$\text{Total Ancillary Area} = \text{Residential Ancillary Area} + \text{Commercial Ancillary Area}$$
  $$\text{Total Permissible P-Line} = \text{Total Primary FSI} + \text{Total Ancillary Area}$$

- **Proposed Primary FSI:**
  $$\text{Total Proposed Primary FSI} = \text{Proposed Basic FSI} + \text{Proposed Paid FSI} + \text{Proposed TDR}$$
  $$\text{Proposed Residential Primary FSI} = \text{Total Proposed Primary FSI} \times \text{Residential Allocation \%}$$
  $$\text{Proposed Commercial Primary FSI} = \text{Total Proposed Primary FSI} \times \text{Commercial Allocation \%}$$
  $$\text{Proposed Residential Ancillary Area} = \text{Proposed Residential Primary FSI} \times 60\%$$
  $$\text{Proposed Commercial Ancillary Area} = \text{Proposed Commercial Primary FSI} \times 80\%$$
  $$\text{Total Proposed Ancillary Area (Table 1)} = \text{Proposed Residential Ancillary Area} + \text{Proposed Commercial Ancillary Area}$$

### 3.3 Proof of Invariant Total Primary FSI
In `server/tests/finalCalculationLogicVerification.test.js`, an explicit benchmark test was executed for a 1,000 sq m plot with Total Primary FSI of 2,250 sq m ($1.1 \text{ Basic} + 0.5 \text{ Paid} + 0.65 \text{ TDR} = 2.25 \times 1,000 = 2,250\text{ sq m}$):
- **At 70% Res / 30% Comm:**
  - Res Primary FSI = $1,575.00\text{ sq m}$
  - Comm Primary FSI = $675.00\text{ sq m}$
  - Total Primary FSI = $1,575.00 + 675.00 = \mathbf{2,250.00\text{ sq m}}$ (Invariant)
  - Res Ancillary = $1,575 \times 0.60 = 945.00\text{ sq m}$
  - Comm Ancillary = $675 \times 0.80 = 540.00\text{ sq m}$
  - Total Ancillary = $1,485.00\text{ sq m}$ | Total P-Line = $3,735.00\text{ sq m}$
- **At 50% Res / 50% Comm:**
  - Res Primary FSI = $1,125.00\text{ sq m}$
  - Comm Primary FSI = $1,125.00\text{ sq m}$
  - Total Primary FSI = $1,125.00 + 1,125.00 = \mathbf{2,250.00\text{ sq m}}$ (Invariant)
  - Res Ancillary = $1,125 \times 0.60 = 675.00\text{ sq m}$
  - Comm Ancillary = $1,125 \times 0.80 = 900.00\text{ sq m}$
  - Total Ancillary = $1,575.00\text{ sq m}$ | Total P-Line = $3,825.00\text{ sq m}$
- **At 30% Res / 70% Comm:**
  - Res Primary FSI = $675.00\text{ sq m}$
  - Comm Primary FSI = $1,575.00\text{ sq m}$
  - Total Primary FSI = $675.00 + 1,575.00 = \mathbf{2,250.00\text{ sq m}}$ (Invariant)
  - Res Ancillary = $675 \times 0.60 = 405.00\text{ sq m}$
  - Comm Ancillary = $1,575 \times 0.80 = 1,260.00\text{ sq m}$
  - Total Ancillary = $1,665.00\text{ sq m}$ | Total P-Line = $3,915.00\text{ sq m}$

**Conclusion:** The code operates strictly on Total Primary FSI. The previous report wording was imprecise; the implementation is mathematically correct and verified.

---

## 4. Deep Dive: Section 3 Suggested FSI & TDR Derivation

### 4.1 Client Calculation Workflow Analysis
In the original sample workbook (`Sample Financial Viability Asolkar Sir(2).xlsx`), a historical heuristic formula was noted:
$$\text{Proposed After Existing} = \text{Total Proposed Floor P-Line} - \text{Existing Builtup}$$
$$\text{Base Dividing Factor} = \frac{\text{Proposed After Existing}}{\text{Dividing Factor (1.6)}}$$
$$\text{Paid FSI Required} = \text{Base Dividing Factor} - \text{Basic FSI of Plot} - \text{TDR of Plot (assumed 0.30)}$$

### 4.2 Identified Technical Discrepancies in Legacy Heuristic
1. **Dividing Factor (1.6):** This factor derives from $1 + 0.60\text{ (Residential Ancillary)}$. For Commercial, ancillary is $80\%$ ($1 + 0.80 = 1.8$). For Mixed Use, it is a weighted blend. Using a static 1.6 across non-residential buildings produces distorted demand estimations.
2. **Fixed 0.30 TDR Assumption:** Modern UDCPR regulations derive Total TDR dynamically from the 5-tier road-width matrix (0.40 to 1.10), not a flat 0.30.
3. **Premature Financial Burden:** If an automatic suggestion defaults to consuming maximum Paid FSI before the architect has configured floors, municipal statutory premiums (Cost B) spike erroneously.

### 4.3 Implemented & Recommended Standard
To ensure absolute fidelity without guessing:
- **Baseline Default:** When no floors or override are configured, `suggestedPaidFsiFactor` and `suggestedTdrFactor` default to `0.000`.
- **Sequential Demand Filling:** When floor P-Lines or an override demand FSI beyond Basic FSI:
  1. Primary FSI required beyond Basic FSI is calculated.
  2. Paid FSI is suggested first up to permissible Paid FSI ($0.50$).
  3. Eligible TDR is suggested next up to road-width / Gunthewari eligibility.
- **Architectural Authority:** The architect retains full editing authority over `proposed_paid_fsi_factor`, `proposed_regular_tdr_factor`, and `proposed_slum_tdr_factor`. In Financial Viability, statutory charges apply strictly to effective proposed consumption.
- **Status:** **REQUIRES CLARIFICATION** (Documented as an open architectural choice; system retains full manual override with clean defaults).

---

## 5. Files Modified

| File Path | Description of Changes |
|---|---|
| [server/services/feasibilityEngine.js](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js) | Enforced canonical Mixed-Use Primary FSI allocation applied to Total Primary FSI ($B+C+D$); added rounding to permissible commercial/residential FSI; unified Table 1 proposed ancillary distribution; exported floor-sum ancillary tracking; preserved underlying TDR split across Gunthewari toggles. |
| [server/services/feasibilityExportService.js](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js) | Updated Table 1 Excel formulas for Row 17 (Commercial Ancillary) and Row 18 (Residential Ancillary) to reference `F15 * Allocation % * Ancillary %`; updated live Table 2 Weighted Average formula `IF(F{tot}>0,(D{tot}-E{tot})/F{tot},"—")`; bound Financial Viability Receipts to live floor unit areas. |
| [server/routes/feasibility.js](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js) | Fixed `is_pline_overridden` and `pline_override_reason` persistence in `POST /area/floors` INSERT; ensured `POST /financial/salable-units` and `PUT` properly resolve floor unit counts and developer units without premature clamping. |
| [client/src/components/projects/feasibility/AreaStatementForm.jsx](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx) | Cleaned Table 1 Proposed Ancillary display cells to directly reference `proposedCommercialAncillarySqm` and `proposedResidentialAncillarySqm`; maintained compact Mixed-Use Res % and Comm % controls with real-time sum badge. |
| [server/tests/finalCalculationLogicVerification.test.js](file:///d:/Freelance/ds16-v1/server/tests/finalCalculationLogicVerification.test.js) | Added comprehensive 20-test suite explicitly validating Section 12 test matrix (Mixed-use 70/30, 50/50, 30/70 invariant FSI, 5 road widths, Gunthewari, FSI overrides, 6-column floor arithmetic, receipts sync, and Excel formulas). |

---

## 6. Database Changes

No additional database migrations were required. The schema updates from `Migration 042` ([server/db/migrations/042_critical_area_statement_correction.sql](file:///d:/Freelance/ds16-v1/server/db/migrations/042_critical_area_statement_correction.sql)) provide complete persistence:
- `primary_fsi_commercial_pct` on `project_area_statements`
- `is_regular_tdr_overridden` on `project_area_statements`
- `no_of_units`, `area_for_1_unit`, `is_pline_overridden`, `pline_override_reason`, `contributes_to_height` on `project_area_floors`
- `source_floor_id` on `project_salable_units`

---

## 7. Verification Test Suite Execution

All 11 feasibility test suites were executed sequentially via Jest with `--runInBand --forceExit`:

```powershell
cd server; npx jest tests/finalCalculationLogicVerification.test.js tests/criticalAreaCorrection.test.js tests/scopeCorrectionRebuild.test.js tests/tdrSplitAndOverrides.test.js tests/remediationDefects.test.js tests/statutoryOverridesAndPlotRemoval.test.js tests/feasibilityCalculationsParity.test.js tests/equalPlineDistribution.test.js tests/manewadaBenchmark.test.js tests/timelineAndFeasibility.test.js tests/dynamicBuildingGenerator.test.js --runInBand --forceExit
```

### Complete Test Results:
- **Test Suites:** 11 passed, 11 total (**100% Pass**)
- **Tests:** 159 passed, 159 total (**100% Pass, 0 Failures**)
- **Execution Time:** 13.431 s

```
PASS tests/finalCalculationLogicVerification.test.js (20 tests)
PASS tests/criticalAreaCorrection.test.js (12 tests)
PASS tests/scopeCorrectionRebuild.test.js (11 tests)
PASS tests/timelineAndFeasibility.test.js (27 tests)
PASS tests/dynamicBuildingGenerator.test.js (26 tests)
PASS tests/remediationDefects.test.js (13 tests)
PASS tests/statutoryOverridesAndPlotRemoval.test.js (11 tests)
PASS tests/tdrSplitAndOverrides.test.js (8 tests)
PASS tests/equalPlineDistribution.test.js (7 tests)
PASS tests/manewadaBenchmark.test.js (10 tests)
PASS tests/feasibilityCalculationsParity.test.js (14 tests)
```

---

## 8. Client Linter & Production Build

```powershell
cd client; npx eslint src/components/projects/feasibility/AreaFeasibilityTab.jsx src/components/projects/feasibility/AreaStatementForm.jsx src/components/projects/feasibility/FinancialViabilityForm.jsx src/utils/feasibilityCalculations.js; npm run build
```

- **ESLint:** 0 errors, 0 warnings across all feasibility files.
- **Vite Production Build:** Compiled successfully in `18.09s` with zero errors.

---

## 9. API & Export Verification

1. **API Persistence & Validation:**
   - `PUT /api/projects/:id/feasibility/area`: Accepts and persists `primary_fsi_residential_pct` and `primary_fsi_commercial_pct`. Rejects negative allocations, allocations summing $\ne 100\%$, or 0% components in Mixed Use with HTTP 400.
   - `POST /api/projects/:id/feasibility/area/floors`: Inserts and persists `is_pline_overridden` and `pline_override_reason` without overwriting custom floor P-Lines during equal distribution.
   - `POST /api/projects/:id/feasibility/financial/salable-units`: Correctly links `source_floor_id` to habitable floors, dynamically inheriting `no_of_units` and calculating developer units ($N_{\text{total}} - N_{\text{landowner}}$).
2. **Excel & PDF Parity:**
   - In `Area (SQ M)` worksheet, Table 1 uses live Excel formulas: `E5-E8` for Net Plotable Area, `E10+E11+E14` for Primary FSI, `E15*D17*0.8` for Commercial Ancillary, and `E15*D18*0.6` for Residential Ancillary.
   - Table 2 Proposed P-Line features the exact 6 columns with live formula `IF(F{r}>0,(D{r}-E{r})/F{r},"—")` for per-unit saleable area and `IF(F{tot}>0,(D{tot}-E{tot})/F{tot},"—")` for the Weighted Average footer row.
   - Financial Viability Receipts link to `'Area (SQ M)'!G{row}*10.7639104167`, matching PDF and backend values to within 2 decimal places.

---

## 10. Remaining Unresolved Questions

1. **Auto-Suggestion Formula for Paid FSI vs TDR:**
   - The current engine uses sequential demand filling: `Basic FSI -> Paid FSI up to 0.50 -> Eligible TDR up to eligibility limit`.
   - The legacy sample spreadsheet notes a heuristic formula: `(Floor P-Line / 1.6) - Basic FSI - 0.30 TDR`.
   - *Status:* Documented as an open design decision. The system maintains clean defaults (suggests 0 unless demand exists) and grants the architect full editing control over `proposed_paid_fsi_factor`.
2. **24m Road Width Default TDR Factor:**
   - The system uses the approved DS16 provisional standard of `1.10` (split `0.55 / 0.55`). The historical Manewada project noted `1.15`.
   - *Status:* Confirmed and retained at `1.10` as instructed.
