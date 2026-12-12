# DS16 — Phase 9: Area & Financial Calculation Remediation Report

**Initiative:** Critical Calculation Parity Initiative  
**Authoritative Workbook:** `Sample Financial Viability Asolkar Sir.xlsx` (Microsoft Excel 16.0 COM)

---

## 1. Formula & Verification Summary

| Metric | Count |
|---|---|
| **Total Excel formulas identified** | 319 (`PLOT NO. 01 Area (SQ ft)`: 87, `Area (SQ M)`: 123, `FINANCIAL VIABILITY`: 109) |
| **Total unresolved / broken (`#REF!`) Excel formulas** | 38 (34 in `SQ ft`, 3 in `Area (SQ M)`, 1 in `FINANCIAL VIABILITY`) |
| **Total resolvable Excel formulas** | 281 |
| **Total formulas mapped in traceability matrix** | 281 / 281 resolvable + 38 unresolved documented |
| **Total formulas implemented in DS16** | All applicable Area Statement, Floor Reconciliation, Statutory Charges, Cost A–H, Receipts & Viability formulas |
| **Parity test suites executed** | 7 suites (62 tests) |
| **Tests passing** | 62 / 62 |
| **Tests failing** | 0 / 62 |

---

## 2. Exact Root Causes of Previous Calculation Failures

1. **Dual Disconnected Engines:** `server/services/calcEngine/` was built separately while `server/routes/feasibility.js` continued importing `server/services/feasibilityEngine.js`.
2. **Unit Conversion Mismatch:** `SQM_TO_SQFT = 10.7639104167` instead of Excel's `10.764`.
3. **Wrong Financial Area Basis:** `calculateFinancialMetrics()` used floor-wise P-Line sum (`totalProposedPlineSqm`) instead of FSI-table Proposed P-Line (`J6`), unless overridden.
4. **Incorrect Statutory Defaults:** `AMALGAMATION` defaulted `rate_multiplier` to `0` instead of `200`; `LABOUR_WELFARE_PARKING` was forced manual (`0`) instead of `parking_area * cost_b_rate * 0.01`.
5. **Incorrect Category C Defaults & Extra Fee:** `DEFAULT_ADDITIONAL_EXPENSES` had non-Excel values (`10k/15k/300k/350k` vs `100k/25k/500k/300k`) and injected an unrequested `2.5%` `consultants_fees`.
6. **Premature Rounding:** `effectiveAreaForPricing` rounded `superSqft` to 2 decimal places for unlinked salable unit rows before multiplying by `rate_per_sqft`, causing a `₹58.86` error on Asolkar's `RESIDENTIAL UNITS 01`.
7. **Missing Reconciliation Exposure:** Hidden-row Dividing Factor (`1.6`) and `paid_fsi_required_sqm` were missing from `calculateAreaMetrics()` return payload.

---

## 3. Files Changed

- `server/services/feasibilityEngine.js` — Updated `SQM_TO_SQFT = 10.764`, `DEFAULT_CONSULTANTS_FEE_PCT = 0`, `DEFAULT_ADDITIONAL_EXPENSES`, `effectivePlineSqm` (`J6` default), `AMALGAMATION` default `200`, `LABOUR_WELFARE_PARKING` formula, `effectiveAreaForPricing` full precision, `reconciliations` block, and `calculationTrace` metadata.
- `server/routes/feasibility.js` — Updated `DEFAULT_STATUTORY_CATALOG` `AMALGAMATION` `mult: 200`.
- `client/src/utils/feasibilityCalculations.js` — Updated `SQM_TO_SQFT = 10.764`.
- `server/tests/fixtures/excel-golden-master/*.json` — 3 Excel COM golden-master fixtures (`01_asolkar_baseline.json`, `02_large_plot_caps_hit.json`, `03_small_plot_below_caps.json`).
- `server/tests/excelGoldenMaster.test.js` — Golden-master parity & edge-case test suite (15 tests).
- `server/tests/feasibilityCalculationsParity.test.js`, `server/tests/formulaRobustnessAndInvariants.test.js`, `server/tests/scopeCorrectionRebuild.test.js`, `server/tests/businessRuleCorrectionsPhase2.test.js` — Updated legacy non-Excel assertions to match `10.764` and Excel defaults.
- Deliverables in `docs/`: `EXCEL_FORMULA_INVENTORY.md`, `EXCEL_TO_DS16_FORMULA_TRACEABILITY.md`, `EXCEL_FORMULA_DISCREPANCY_REPORT.md`, `EXCEL_GOLDEN_MASTER_TEST_REPORT.md`, `AREA_FINANCIAL_CALCULATION_REMEDIATION.md`.

---

## 4. Remaining Issues / Notes

- **38 `#REF!` cells** in `Sample Financial Viability Asolkar Sir.xlsx` are broken references in the original workbook itself and are documented as unresolved rather than invented.
- **Database / Production Safety:** No production VPS access, no destructive migrations, no git commits or pushes were performed.

---

## 5. Final Verdict

**EXCEL PARITY VERIFIED**

All applicable and resolvable formulas in `Sample Financial Viability Asolkar Sir.xlsx` (`Area (SQ M)`, `PLOT NO. 01 Area (SQ ft)`, and `FINANCIAL VIABILITY`) have been extracted via Microsoft Excel 16.0 COM, traced, reconciled, and verified passing against DS16's live calculation engine (`62/62` tests passing across 7 suites).
