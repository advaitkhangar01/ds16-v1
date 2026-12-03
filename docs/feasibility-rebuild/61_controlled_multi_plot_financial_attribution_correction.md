# DS16 — Controlled Multi-Plot Financial Attribution & Redevelopment Statement Correction

**Document ID:** `docs/feasibility-rebuild/61_controlled_multi_plot_financial_attribution_correction.md`  
**Date:** 2026-12-03  
**Baseline Commit SHA:** `a26f0d22c8d6268c9b94e15027da8a6d268c8b3f`  
**Latest Migration:** `047_redevelopment_plots.sql` (no new migrations executed; production DB untouched)  
**Final Verdict:** **HOLD** (PASS prohibited because no verified existing `Liaisoning Cost` source exists in DS16 and the Source B screenshot remains unavailable)

---

## 1. Section C Liaisoning Cost Source Discovery (Read-Only Investigation)

A complete read-only inspection of Section C across [`FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx#L607-L686), [`028_project_timeline_and_feasibility.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/028_project_timeline_and_feasibility.sql#L196-L229), [`046_area_and_financial_viability_corrections.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/046_area_and_financial_viability_corrections.sql#L17-L24), [`feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js#L1578-L1690), [`feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L1807-L1831), [`feasibilityReportModel.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityReportModel.js#L312-L330), and [`feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L682-L713) examined all 8 existing Section C expense fields:

| Candidate Field | Section C Label | Database Field | Formula | Scope | Already Included Elsewhere? | Evidence |
|---|---|---|---|---|---|---|
| `minor_expenses` | `1. Minor Expenses` | `project_financial_viabilities.minor_expenses` (`DEFAULT NULL`) | Manual input (`>= 0`) | Project-wide (1:1 `project_id`) | Yes — `totalExpensesC` → `totalProjectCost` | General-purpose minor expenses; not labelled or documented as Liaisoning. |
| `bpms_staff_charges` | `2. BPMS — Staff Charges` | `project_financial_viabilities.bpms_staff_charges` (`DEFAULT 10000.00`) | Manual input (default `₹10,000`) | Project-wide (1:1 `project_id`) | Yes — `totalExpensesC` → `totalProjectCost` | Specific BPMS staff charge; Excel `L34` groups `BPMS + Airport NOC + Fire NOC + Entertainment = ₹6,75,000`, whereas Excel `Financial Statement for Society!D10` `Liasoning Cost = ₹9,25,000`. |
| `airport_noc` | `3. Airport NOC` | `project_financial_viabilities.airport_noc` (`DEFAULT 15000.00`) | Manual input (default `₹15,000`) | Project-wide (1:1 `project_id`) | Yes — `totalExpensesC` → `totalProjectCost` | Specific Airport NOC fee, not Liaisoning Cost. |
| `fire_noc` | `4. Fire NOC` | `project_financial_viabilities.fire_noc` (`DEFAULT 300000.00`) | Manual input (default `₹3,00,000`) | Project-wide (1:1 `project_id`) | Yes — `totalExpensesC` → `totalProjectCost` | Specific Fire NOC fee, not Liaisoning Cost. |
| `entertainment_charges` | `5. Entertainment Charges` | `project_financial_viabilities.entertainment_charges` (`DEFAULT 350000.00`) | Manual input (default `₹3,50,000`) | Project-wide (1:1 `project_id`) | Yes — `totalExpensesC` → `totalProjectCost` | Specific entertainment expense, not Liaisoning Cost. |
| `consultants_fees` | `6. Consultants Fees` | `overrides.consultants_fees` (computed in engine; no standalone column) | `2.5% × costOfConstructionD.effective` (overridable) | Project-wide (1:1 `project_id`) | Yes — `totalExpensesC` → `totalProjectCost` | Represents architectural/consultant fees (2.5% of construction), not Liaisoning Cost; Excel `J35` = `₹8,25,033.68` vs `D10` = `₹9,25,000`. |
| `extra_stamp_duty` | `7. Extra Stamp Duty on Potential` | `project_financial_viabilities.extra_stamp_duty` (`DEFAULT NULL`) | Manual input (`>= 0`) | Project-wide (1:1 `project_id`) | Yes — `totalExpensesC` → `totalProjectCost` | Stamp duty on potential (`FROM ADVOCATE` in Excel `G36`), not Liaisoning Cost. |
| `advocate_fees` | *(Not rendered in UI; `C8 Advocate Fees` in exports if > 0)* | `project_financial_viabilities.advocate_fees` (`DEFAULT NULL`) | Manual input (`>= 0`) | Project-wide (1:1 `project_id`) | Yes — `totalExpensesC` → `totalProjectCost` | Legal/advocate fees (not even exposed in `FinancialViabilityForm.jsx`), not Liaisoning Cost. |

### Discovery Conclusion
- **Strongest Candidate:** **None.** No existing DS16 field in Section C (or elsewhere in `project_financial_viabilities`) genuinely represents `Liaisoning Cost`.
- **Plot-Level Attribution:** All Section C fields are project-wide (`1:1` with `project_id`). Under `047_redevelopment_plots.sql`, only one plot can read parent-project costs (`source_mode = 'parent_project'`); additional plots require `linked_project` or remain `unattributed`. There is no fractional allocation of parent Section C expenses across plots.
- **Double-Counting Risk:** All 8 Section C fields are already summed into `totalExpensesC` and `totalProjectCost`. Any future mapping must not add Liaisoning Cost a second time into `totalProjectCost` (just as `Cost of Construction`, `Cost of TDR`, `Sanctioning Cost`, and `Rent` are displayed in the Redevelopment Statement without re-adding to `totalProjectCost`).
- **Can Mapping Be Implemented Without a New Business Rule?** **No.** A dedicated business rule is required to define whether `Liaisoning Cost` is:
  1. A new dedicated manual input (per plot or per project), OR
  2. Derived from a specific approved subset/formula of existing fields.
- **Action Taken:** Retained `Unresolved (Not Mapped)` (`{ amount: null, status: 'unresolved' }`) in [`feasibilityEngine.js:2143-2147`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L2143-L2147). No source files, formulas, or exports were modified.

---

## 2. Source Mapping for All Redevelopment Components

| Component | Source Field / Formula | Plot Attribution | Double-Counting Check | Status |
|---|---|---|---|---|
| **Cost of Construction** | `financialMetrics.costOfConstructionD` (`effectivePlineSqm × cost_of_construction_rate` or override) | `parent_project` → parent; `linked_project` → linked project; `unattributed` → `null` | Excluded from `totalProfitAllPlots`; `uq_redev_plots_single_parent_source` prevents duplicate parent attribution | **Mapped** |
| **Cost of TDR** | `financialMetrics.costOfTdrB` (`effectiveTdrSqm × tdr_purchase_factor × rrRate` or override) | Same independent `source_mode` | Uses TDR Acquisition Cost (Section B), **never** `TDR_LOADING_CHARGES` (Section A) | **Mapped** |
| **Sanctioning Cost** | `financialMetrics.totalStatutoryDemandA` (sum of enabled Section A charges) | Same independent `source_mode` | Includes enabled Section A items only (`PLAN_REGISTRATION` .. `AMALGAMATION`) | **Mapped** |
| **Liaisoning Cost** | None verified | `unresolved` (`amount: null`) | Not equated to `consultantsFees` or `advocate_fees` | **UNRESOLVED** |
| **Rent to be Given** | `financialMetrics.rentCostF` (`rent_tenements × rent_per_tenement_per_month × rent_months` or override) | Same independent `source_mode` | Not duplicated across plots | **Mapped** |
| **Expected Profit from Salable Components** | `project_redevelopment_plots.expected_profit_salable` | Independent manual input per plot (`null` vs `0` preserved) | Never auto-derived from `netProfit` or overwritten on cost changes | **Mapped (Manual)** |
| **Total Profit from All Plots** | `SUM(COALESCE(expected_profit_salable, 0))` across active plots | Combined across active plots | Cost components excluded from sum | **Mapped (Auto)** |

---

## 3. Plot Attribution & Duplicate-Cost Prevention

- Enforced by [`047_redevelopment_plots.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/047_redevelopment_plots.sql) partial unique index `uq_redev_plots_single_parent_source` (`WHERE is_active = TRUE AND source_mode = 'parent_project'`).
- Attempting to create a second `parent_project` plot returns HTTP `409`.
- Additional plots must either link to an independent DS16 project (`source_mode = 'linked_project'`) or remain `unattributed` (`amount: null`).

---

## 4. Excel & Screenshot Reconciliation

- **Workbook [`( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`](file:///d:/Freelance/ds16-v1/(%20AKSHAY%20GULHANE%20)%20Area%20Statement__25%20NOV._2026.xlsx) (`Financial Statement for Society`):**
  - Plot 01 (`D7:D12`): `340,845,618`, `86,833,328`, `64,461,186`, `925,000` (`Liasoning Cost`), `18,216,000`, `124,019,192`.
  - Plot 02 (`D16:D21`): `81,040,944`, `15,654,026`, `19,519,797`, `925,000` (`Liasoning Cost`), `3,024,000`, `27,748,561`.
  - Combined (`D24`): `=D12+D21` = `151,767,753`.
  - All 12 plot-level values in the workbook are hardcoded manual numbers; only `D24` is a formula.
- **Screenshot (Source B):** Not present in the workspace; visual comparison remains **pending** until the client supplies the screenshot file.

---

## 5. Gunthewari Frontend Correction

Fixed stale Slum-only UI strings in [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx):
- Line 236: Updated error message from `'Regular TDR is locked for Gunthewari plots.'` to `'Gunthewari plots use fixed 50% TDR (25% Regular + 25% Slum); manual split override is disabled.'`
- Line 522: Updated label from `Road Split Reg TDR {isGunthewari && '(Elig. 0)'}` to `Road Split Reg TDR {isGunthewari && '(25% Elig.)'}`.

Backend [`resolvePermissibleTdr`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L238-L262) and [`deriveTdrSplit`](file:///d:/Freelance/ds16-v1/client/src/utils/feasibilityCalculations.js#L99-L156) already compute `25% Regular + 25% Slum = 50% Total TDR` and were preserved unchanged.

---

## 6. Database, API & Export Verification

- **Database & API:** No new migrations or schema changes were required beyond `047_redevelopment_plots.sql`. Production database was not modified.
- **Excel Landscape Orientation Fix ([`feasibilityExportService.js:425`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js#L425)):** Switched `FINANCIAL VIABILITY` worksheet `pageSetup.orientation` from `'portrait'` to `'landscape'`, so all Excel worksheets (`Area (SQ M)`, `Area (SQ FT)`, `FINANCIAL VIABILITY`) and all PDF pages share uniform landscape orientation.
- **Refreshed Root Exports Verified ([`DS16_Feasibility_Akshay_Gulhane_Dabha.xlsx`](file:///d:/Freelance/ds16-v1/DS16_Feasibility_Akshay_Gulhane_Dabha.xlsx) & [`DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf`](file:///d:/Freelance/ds16-v1/DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf)):**
  - Regenerated from the current authoritative calculation engine (`ds16-engine-2.2.0`) with zero stale values.
  - All 3 Excel worksheets are `landscape`; all 4 PDF pages are `841.89 × 595.28` pt (Landscape) with `FINANCIAL STATEMENT OF REDEVELOPMENT` as Page 4.
  - Excel and PDF match 100%: `Cost of Construction` (`₹3,29,59,152.72`), `Cost of TDR` (`₹7,18,199.04`), `Sanctioning Cost` (`₹25,57,549.59`), `Liaisoning Cost` (`Unresolved (Not Mapped)`), `Rent to be Given` (`₹0.00`), `Expected Profit from Salable Components` (`Not Entered`), and `TOTAL PROFIT FROM ALL PLOTS` (`₹0.00`).
  - `AMALGAMATION CHARGES` and `RAIN WATER HARVESTING CHARGES` are included; Receipts use updated terminology (no "Dev"/"Developer" labels); unapproved ROI is omitted.

---

## 7. Test & Build Results

- **Client Production Build (`npm run build` in `client/`):** **PASS** (`✓ built in 13.63s`, 2,974 modules transformed).
- **Multi-Plot Test Enhancement ([`multiPlotRedevelopment.test.js`](file:///d:/Freelance/ds16-v1/server/tests/multiPlotRedevelopment.test.js)):** Added Test 13 verifying 9m Gunthewari `25% Reg + 25% Slum = 50%` parity, exact TDR Acquisition vs Loading separation, and `liaisoning_cost` remaining explicitly `unresolved` (not equated to `consultantsFees`).
- **Full Backend Regression Suite (`npx jest --runInBand --no-coverage` in `server/`):** **36 of 38 suites passed, 424 of 426 tests passed** in 32.28s:
  - **All 12 feasibility & timeline suites passed 100%** (including `timelineAndFeasibility.test.js`, `multiPlotRedevelopment.test.js`, `feasibilityPdfExcelReconciliation.test.js`, `ancillarySeparation.test.js`, `scopeCorrectionRebuild.test.js`, `criticalAreaCorrection.test.js`, `businessRuleCorrectionsPhase2.test.js`, `businessRuleCorrections.test.js`, `statutoryOverridesAndPlotRemoval.test.js`, `feasibilityCalculationsParity.test.js`, `tdrSplitAndOverrides.test.js`, `manewadaBenchmark.test.js`).
  - **2 unrelated task-route failures** (also observed in baseline `53_multi_plot_redevelopment_financial_statement.md`):
    - `tests/tasks.test.js` (line 169: expected `'Only task creator or Admin can modify task details'`, received `'Access denied: you are not assigned to this task or its project'`).
    - `tests/phase5ValidationAndAggregates.test.js` (line 62: expected `'project_id and title are required'`, received `'Validation failed'`).

---

## 8. Remaining Unresolved Business Rules

1. **`Liaisoning Cost` Source/Formula (Blocker for PASS):** The user selected `"Map Liaisoning Cost to a specific existing Section C field or formula (specify in Other)"` without specifying the exact field or formula. Per strict audit rules, no mapping was invented; `liaisoning_cost` remains `Unresolved (Not Mapped)`.
2. **Source B Screenshot:** Original `FINANCIAL STATEMENT OF REDEVELOPMENT` screenshot file is still required to resolve the 10x discrepancy between Excel `D10`/`D12`/`D19`/`D24` and the earlier audit brief transcription.

**Final Verdict:** **HOLD** — Do not deploy until the exact `Liaisoning Cost` field/formula is specified and Source B screenshot verification is approved.
