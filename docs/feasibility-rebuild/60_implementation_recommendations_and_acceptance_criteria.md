# Implementation Recommendations & Acceptance Criteria

**Document ID:** `docs/feasibility-rebuild/60_implementation_recommendations_and_acceptance_criteria.md`  
**Audit Date:** 2026-12-03  
**Status:** Proposal Only — Awaiting Explicit Approval (No Code/DB Changes Made)

---

## 1. Recommended Correction Sequence

### Phase 1 — Client Sign-Off & Source Verification (Blockers)
1. **Supply Missing Source B Screenshot:** Place the original `FINANCIAL STATEMENT OF REDEVELOPMENT` screenshot in `docs/feasibility-rebuild/reference/` and verify `D10` (`9,25,000` vs `92,50,000`), `D12` (`12,40,19,192` vs `1,24,01,919.20`), `D19`, and `D24`.
2. **Approve `Liaisoning Cost` Rule:** Decide whether `Liaisoning Cost` in the Multi-Plot Redevelopment Statement is:
   - (a) A manual currency input per plot (or per project), OR
   - (b) Derived from specific Section C items (e.g., `BPMS + Airport NOC + Fire NOC + Entertainment` or `Consultants Fees`), OR
   - (c) Calculated via an approved formula.

### Phase 2 — Targeted UI & Export Fixes (Post-Approval)
3. **Fix Gunthewari Label in `AreaStatementForm.jsx`:**
   - Remove `(Elig. 0)` from `AreaStatementForm.jsx:522` and update the guard message at `AreaStatementForm.jsx:236` so it aligns with `25% Regular + 25% Slum = 50% Total TDR`.
4. **Implement Approved `Liaisoning Cost` Mapping:**
   - Add column/field (if schema-backed), wire into `evaluateRedevelopmentPlots()` in `feasibilityEngine.js`, `RedevelopmentStatementSection.jsx`, `feasibilityReportModel.js`, and `feasibilityExportService.js`.
5. **Align Excel `FINANCIAL VIABILITY` Orientation:**
   - Update `feasibilityExportService.js:425` `orientation: 'landscape'` if uniform landscape Excel printing is desired.
6. **Refresh Reference Exports:**
   - Re-generate `DS16_Feasibility_Akshay_Gulhane_Dabha.xlsx` and `.pdf` from the updated engine so root artifacts match post-047 multi-plot behaviour.

---

## 2. Acceptance Criteria

1. **Liaisoning Cost:** Every active plot in `FINANCIAL STATEMENT OF REDEVELOPMENT` displays a non-`Unresolved` value (calculated or explicitly `0`/configured per approved rule) across Web UI, API, Excel, and PDF.
2. **Gunthewari TDR UI Parity:** `AreaStatementForm.jsx` displays `25% Regular + 25% Slum = 50% Total TDR` consistently with `feasibilityEngine.js` with zero `(Elig. 0)` contradictions.
3. **Multi-Plot Anti-Duplication:** `uq_redev_plots_single_parent_source` remains enforced; `Total Profit from All Plots` equals `SUM(Expected Profit from Salable Components)` across active plots.
4. **Export Parity:** Web UI, Excel (`Area (SQ M)`, `Area (SQ FT)`, `FINANCIAL VIABILITY`, `REDEVELOPMENT STATEMENT`), and all-Landscape PDF match to 2 decimal places for all area, cost, receipt, profit, and redevelopment figures.
5. **Regression Suite:** All existing feasibility Jest suites (`multiPlotRedevelopment.test.js`, `feasibilityPdfExcelReconciliation.test.js`, `feasibilityCalculationsParity.test.js`, `ancillarySeparation.test.js`, `tdrSplitAndOverrides.test.js`, `statutoryOverridesAndPlotRemoval.test.js`) pass 100% with zero skipped or relaxed assertions.
