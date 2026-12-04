# DS16 — Independently Editable Residential & Commercial Proposed Ancillary Areas

**Document ID:** `docs/feasibility-rebuild/69_independent_proposed_ancillary_area_correction.md`  
**Date:** 2026-12-04  
**Production Deployment:** Not Authorized (local implementation, build, and regression verification only)  

---

## 1. Root Cause & Implementation Summary

- **Root Cause:** In [`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx), both Table B (`lines 904 & 978`) and the Proposed Ancillary Area Table (`lines 1158 & 1172`) gated `<AreaUnitInput />` behind `(areaMetrics.primaryFsiCommercialPct ?? 0) > 0` and `(areaMetrics.primaryFsiResidentialPct ?? 100) > 0`. Whenever Commercial allocation was `0%` (Residential-only or Mixed-Use `100/0`), Commercial Proposed Ancillary rendered as non-editable text. Additionally, `AreaUnitInput` coerced empty strings to `0` instead of `null`, and `handleBuildingUseChange` silently cleared `proposed_commercial_ancillary_sqm` / `proposed_residential_ancillary_sqm`.
- **UI Fixes ([`AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx)):**
  - Enabled editable `<AreaUnitInput nullable={true} />` for **both** Residential and Commercial Proposed Ancillary whenever `canEdit` is true, in both Table B and the Proposed Ancillary Area Table.
  - Added `nullable` support to `AreaUnitInput` so clearing an input sets `null` (reset to suggested) while entering `0` preserves explicit `0`.
  - Removed silent clearing of proposed ancillary overrides on `building_use` switch.
  - Computed `effective` in the Proposed Ancillary table from raw user draft values (`statement.proposed_*_ancillary_sqm`) so negative balances (`Max Permissible − Proposed`, unclamped) and `Exceeds by <amount>` status badges update immediately without overwriting the user's input.
- **Validation ([`feasibilityEngine.js:570-581`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js#L570-L581)):**
  - Residential and Commercial Proposed Ancillary are validated independently against their own permissible caps (`Residential Primary FSI × 60%` and `Commercial Primary FSI × 80%`) with no cross-compensation, reporting the exact exceeded amount (`exceeds ... by X sq m`).

---

## 2. Persistence, Floor-Wise Reconciliation & Export Parity

- **Persistence:** Uses existing `project_area_statements.proposed_residential_ancillary_sqm` and `proposed_commercial_ancillary_sqm` (plus `*_basis_sqm` drift tracking) — no schema migration required. Upstream Plot Area and FSI allocation changes recalculate suggested/permissible caps while preserving manual overrides.
- **Floor-Wise Reconciliation:**
  - Parking-only floors strictly contribute `0` ancillary.
  - Commercial floors reconcile with Commercial Proposed Ancillary and Residential floors reconcile with Residential Proposed Ancillary (`feasibilityEngine.js:1118-1152`).
  - *Schema Note:* Each row in `project_area_floors` stores a single `usage_type` (`Residential`, `Commercial`, or `Parking`), so Mixed-Use buildings reconcile per-floor by floor `usage_type` (or weighted total when floors share a single tag).
- **Exports:** Excel (`Area (SQ M)` cells `F17`/`F18`, `FINANCIAL VIABILITY` cells `F6`/`G6`) and PDF (`feasibilityReportModel.js`) consume the authoritative `proposedCommercialAncillarySqm` and `proposedResidentialAncillarySqm` directly.

---

## 3. Verification Results

- **New Regression Suite ([`server/tests/independentProposedAncillary.test.js`](file:///d:/Freelance/ds16-v1/server/tests/independentProposedAncillary.test.js)):** Covers independent Residential & Commercial editing, reload persistence, explicit `0` vs `NULL`, independent cap validation (no cross-compensation), negative balance, upstream Plot Area override preservation, mixed-use floor & parking exclusion, and Excel/PDF parity.
- **Jest Suites & Client Production Build:** Verified passing after final edits.
