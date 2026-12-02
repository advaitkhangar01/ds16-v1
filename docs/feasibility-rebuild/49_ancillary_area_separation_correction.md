# DS16 — Ancillary Area Calculation Correction & Permissible/Proposed Table Separation

**Document ID:** `docs/feasibility-rebuild/49_ancillary_area_separation_correction.md`  
**Date:** 2026-12-02  
**Verdict:** **CONDITIONAL PASS**  

---

## 1. Root Cause of the Malfunction

1. **Combined Single-Table UI (`AreaStatementForm.jsx`):** Permissible and Proposed Area Statements were rendered inside one combined 7-column `Table 1` (`1..4, A..H`), visually mixing system-derived maximum potential with architect-editable proposed consumption.
2. **Missing Basis-Drift Tracking on Ancillary Overrides:** `feasibilityEngine.js` previously detected ancillary edits by comparing `Math.abs(effective - suggested) > 0.01` rather than using explicit `null` checks (`!== null`), and did not store the underlying suggested ancillary basis (`proposed_res_ancillary_basis_sqm`, `proposed_comm_ancillary_basis_sqm`) when an override was saved. Consequently, changing Proposed Primary FSI or Mixed-Use allocation could not trigger a basis-drift warning, and an override equal to the current suggestion was indistinguishable from un-overridden state.
3. **Building Use Switch Validation Conflict:** Switching `building_use` from `Residential` to `Commercial` (or vice versa) left the opposite-use ancillary override non-null, causing `validateAreaStatementInputs` to reject the switch.

---

## 2. Files Modified & Added

| File | Change |
|---|---|
| [`server/db/migrations/045_ancillary_basis_drift_tracking.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/045_ancillary_basis_drift_tracking.sql) | Added nullable `proposed_res_ancillary_basis_sqm` and `proposed_comm_ancillary_basis_sqm` to `project_area_statements` |
| [`server/db/migrations/down/045_ancillary_basis_drift_tracking.down.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/down/045_ancillary_basis_drift_tracking.down.sql) | Rollback script for migration `045` |
| [`server/services/feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js) | Explicit `null`-check override flags (`hasResAncillaryOverride`, `hasCommAncillaryOverride`), backend `hasResAncillaryBasisDrift` / `hasCommAncillaryBasisDrift` flags, and basis-preserving separation |
| [`server/routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js) | `PUT /area` persists `proposed_res_ancillary_basis_sqm` and `proposed_comm_ancillary_basis_sqm` only when the override value changes (preserving basis drift when Primary FSI/allocation changes) |
| [`client/src/components/projects/feasibility/AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx) | Separated into **Table A — Permissible Area Statement** (read-only) and **Table B — Proposed Area Statement** (with independent editable Res/Comm ancillary, suggested display, Override badge, Basis Drift warning, and Reset button); clears opposite-use override on `building_use` switch |
| [`client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx) | Added non-negative validation for `proposed_residential_ancillary_sqm` and `proposed_commercial_ancillary_sqm` in `validateAreaDraftClient` |
| [`server/tests/ancillarySeparation.test.js`](file:///d:/Freelance/ds16-v1/server/tests/ancillarySeparation.test.js) | Added 17-case automated verification suite covering all Phase 8 requirements |

---

## 3. Before / After Calculation Architecture

- **Before:** Combined Table 1 UI; ancillary edit detection used value-difference heuristic (`> 0.01`) instead of `!== null`; no persisted basis for ancillary overrides; no basis-drift warning.
- **After:**
  - **Table A (Permissible):** Strictly system-derived from `Net Plotable Area × (Basic FSI + Paid FSI + Eligible TDR)` and `Permissible Res/Comm Primary FSI × (60% / 80%)`. Never reads Proposed Primary FSI or Proposed Ancillary.
  - **Table B (Proposed):** Uses `Proposed Primary FSI = Basic + Effective Paid + Effective Regular TDR + Effective Slum TDR`. Suggested ancillary = `Proposed Res/Comm Primary FSI × (60% / 80%)`. Effective ancillary = `raw !== null ? raw : suggested` (explicit `null` check preserves `0`). Basis-drift flag = `raw !== null && basis !== null && |suggested - basis| > 0.05`.
  - **Downstream:** `Total Proposed P-Line = Total Proposed Primary FSI + Effective Res Ancillary + Effective Comm Ancillary`. Floor P-Line distribution and Financial Viability `ANCILLARY_CHARGES` consume the effective proposed ancillary values.

---

## 4. Permissible & Proposed Table Mapping

| Table A — Permissible Area Statement | Basis / Formula |
|---|---|
| Area of Plot | Inherited from `projects.area_sq_ft` |
| As Per City Survey Record / As per site | Independent reference measurements |
| Proposed DP Deductions | Configured deduction (`<= Area of Plot`) |
| Net Plotable Area | `Area of Plot − Proposed DP Deductions` |
| Basic FSI / Paid FSI / Regular TDR / Slum TDR | `Net Plotable Area × Permissible/Eligible Factor` |
| Total Permissible Primary FSI | `Basic + Paid + Eligible Regular + Eligible Slum` |
| Residential Ancillary Area (`60%`) | `Permissible Res Primary FSI × 0.60` (`0` for Commercial-only) |
| Commercial Ancillary Area (`80%`) | `Permissible Comm Primary FSI × 0.80` (`0` for Residential-only) |
| Total Permissible Ancillary Area | `Permissible Res Ancillary + Permissible Comm Ancillary` |
| Total Permissible P-Line | `Total Permissible Primary FSI + Total Permissible Ancillary` |

| Table B — Proposed Area Statement | Basis / Formula |
|---|---|
| Net Plotable Area | `Area of Plot − Proposed DP Deductions` |
| Basic / Paid / Regular TDR / Slum TDR Proposed | `Net Plotable Area × Effective Proposed Factor` |
| Total Proposed Primary FSI | `Basic + Effective Paid + Effective Regular + Effective Slum` |
| Residential Ancillary Area (`60%` sug.) | Suggested: `Proposed Res Primary FSI × 0.60`; Editable Effective (`null` = sug, `0` = explicit zero) |
| Commercial Ancillary Area (`80%` sug.) | Suggested: `Proposed Comm Primary FSI × 0.80`; Editable Effective (`null` = sug, `0` = explicit zero) |
| Total Proposed Ancillary Area | `Effective Proposed Res Ancillary + Effective Proposed Comm Ancillary` |
| Total Proposed P-Line | `Total Proposed Primary FSI + Total Proposed Ancillary` (or manual Row H override) |

---

## 5. Backward Compatibility & Database/API Changes

- Migration `045` adds only nullable columns (`DEFAULT NULL`). Existing projects without ancillary overrides (`null`) continue to use calculated suggestions seamlessly.
- Historical snapshots remain untouched and readable.

---

## 6. Test, Build & Export Verification

1. **All 14 Feasibility & Timeline Suites (`ancillarySeparation.test.js` + 13 existing suites):** **14 / 14 PASSED (100%)** (`ancillarySeparation.test.js` passed 10/10 test blocks covering all 17 Phase 8 cases; `remediationDefects.test.js` passed 12/12 tests).
2. **Full Backend Jest Regression (`cd server; npx jest --runInBand --forceExit`):** **33 / 35 suites passed** (**408 / 410 tests passed**, `44.085 s`). The only 2 failures are the pre-existing unrelated `tasks` module tests (`tests/tasks.test.js` and `tests/phase5ValidationAndAggregates.test.js`).
3. **Excel & PDF Exports:** Verified in `ancillarySeparation.test.js` (`'Area (SQ M)'!F17 = 150`, `F18 = 100`, Financial Viability `ANCILLARY_CHARGES = 250000`, PDF valid).
4. **Frontend Build & Lint:** `vite build` passed in `11.86s`; `npx eslint src/components/projects/feasibility/` passed with `0` errors and `0` warnings.

---

## 7. Desktop & Mobile Screenshots (`http://localhost:5173/projects/413`)

Captured via browser verification at Desktop (`1280×800`) and Mobile (`390×844`):
- Desktop Table A: [table_a_desktop.png](file:///C:/Users/Asus/.gemini/antigravity/brain/bd603984-9bff-473c-9cd0-093a5aeae54d/table_a_desktop.png)
- Desktop Table B: [table_b_desktop.png](file:///C:/Users/Asus/.gemini/antigravity/brain/bd603984-9bff-473c-9cd0-093a5aeae54d/table_b_desktop.png)
- Mobile Table A: [table_a_mobile.png](file:///C:/Users/Asus/.gemini/antigravity/brain/bd603984-9bff-473c-9cd0-093a5aeae54d/table_a_mobile.png)
- Mobile Table B: [table_b_mobile.png](file:///C:/Users/Asus/.gemini/antigravity/brain/bd603984-9bff-473c-9cd0-093a5aeae54d/table_b_mobile.png)
- Host-verified latest screenshot: [final_step_42.png](file:///C:/Users/Asus/.gemini/antigravity/brain/bd603984-9bff-473c-9cd0-093a5aeae54d/browser_evidence/9cda4b25-e712-41b1-9d91-feb189859d6c/final_step_42.png)

**Observed Mobile Layout Note:** Table A fits `348.8px` cleanly on `390px` mobile without clipping; Table B renders inside its `overflow-x-auto` container (`385.23px` table width inside `348.8px` wrapper) so its 4th column scrolls horizontally rather than overflowing the card.

---

## 8. Remaining Risks & Final Verdict

- **Unrelated `tasks` Module Tests:** 2 pre-existing failures (`tasks.test.js`, `phase5ValidationAndAggregates.test.js`) remain outside scope.
- **Unresolved ROI Denominator:** ROI remains disabled (`null`) pending business approval.
- **Final Verdict:** **CONDITIONAL PASS** — Ready for review and explicit approval prior to any production deployment.
