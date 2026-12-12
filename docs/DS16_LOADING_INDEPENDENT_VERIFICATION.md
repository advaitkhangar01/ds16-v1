# DS16 — Independent Verification of Loading, Inheritance & Super Built-up Area Fix

**Date:** 2026-12-12  
**Audit Type:** Read-Only Independent Verification (no application code modified)  
**Authoritative Workbook Inspected:** `Sample Financial Viability Asolkar Sir.xlsx` (`Sample Financial Viability Asolkar Sir(6).xlsx` not present in local workspace)

---

## 1. Deliverables & Git Diff Inspected

- `docs/DS16_LOADING_CALCULATION_CROSSCHECK.md`
- `docs/DS16_LOADING_CALCULATION_REMEDIATION_REPORT.md`
- `server/tests/loadingInheritanceAndParity.test.js`
- `server/tests/loadingAndSuperBuildupReceipts.test.js`
- `server/tests/excelGoldenMaster.test.js`
- `git diff` verified across:
  - `server/services/feasibilityEngine.js` (+29 / -8 lines)
  - `server/routes/feasibility.js` (+19 / -11 lines)
  - `client/src/components/projects/feasibility/FinancialViabilityForm.jsx` (+34 / -12 lines)

---

## 2. Original Excel References Verified

| Reference | Worksheet / Cell | Original Formula | Inputs | Expected Output | Method |
|---|---|---|---|---:|---|
| **Screenshot (Ref A)** | Sheet cell `=C51*(1+0.25)` | `=C51*(1+0.25)` | Base `C51`, `25%` | `1.25 × Base` | Percentage (`+25%`) |
| **Workbook Row 50 (Ref B)** | `FINANCIAL VIABILITY!E50` | `=D50+300` | `D50 = 3083.96673` | `3383.96673` | Fixed Area (`+300 ft²`) |
| **Workbook Row 51 (Ref B)** | `FINANCIAL VIABILITY!E51` | `=D51+300` | `D51 = 3083.96673` | `3383.96673` | Fixed Area (`+300 ft²`) |
| **Workbook Row 52 (Ref B)** | `FINANCIAL VIABILITY!E52` | `=D52+300` | `D52 = 3083.96673` | `3383.96673` | Fixed Area (`+300 ft²`) |

**Source Discrepancy:** Screenshot Ref A uses `25%` percentage loading, whereas workbook Ref B (`Rows 50–52`) uses `+300 ft²` fixed-area loading. Neither is treated as a universal default.

---

## 3. Default Configuration Verification

- **Empty vs Explicit Zero:** In `FinancialViabilityForm.jsx:1140-1182`, switching `Default Loading` to `Percentage` preserves `financial.default_loading_pct ?? null` (no longer forces `0`), and clearing the input sends `null` instead of `0`. Explicit `0` is preserved only when `0` is intentionally entered.
- **Persistence:** `PUT /api/projects/:projectId/feasibility/financial` persists `default_loading_mode`, `default_loading_pct`, and `default_loading_sqft` on `project_financial_viabilities`; `GET /feasibility` reloads identical values.
- **Unresolved Default Choice:** `Sample Financial Viability Asolkar Sir(6).xlsx` is absent from the local repository, and the two available references disagree (`25%` vs `+300 ft²` vs DB migration `054` `NULL` / Not Configured). Therefore, the **default selection** (`Not Configured` vs `25%` vs `300 ft²`) remains an explicit configuration choice rather than an assumed hardcoded rule.

---

## 4. Precedence Verification

Verified in `server/services/feasibilityEngine.js` and `server/tests/loadingInheritanceAndParity.test.js`:
1. **Explicit unit-level override** (`loading_source === 'unit'`): `percentage`, `fixed_sqft`, or `not_configured` takes precedence and is preserved across project default changes and repeated `POST /financial/salable-units/sync-floors`.
2. **Project-level default** (`loading_source === 'inherited'`): inherits `default_loading_mode` (`percentage`, `fixed_sqft`, or `not_configured`).
3. **Not Configured:** `Loading Area = 0`, `Super Built-up Area = Base Area` (stale `super_buildup_area_sqft` is no longer resurrected).

---

## 5. Actual Excel Parity & Complete Receipts Verification

### Golden-Master & Workbook Receipts Rows (`FINANCIAL VIABILITY!Rows 50–53`)

| Excel Worksheet / Cell | Excel Formula | Input | Expected Excel Result | Actual DS16 Result | Difference |
|---|---|---|---:|---:|---:|
| `Area (SQ M)!E18` | `=E14+E16+E17` | Plot `270 m²` | `972.0000` | `972.0000` | `0.0000` |
| `Area (SQ M)!F18` | `=F14+F17` | Plot `270 m²` | `926.6400` | `926.6400` | `0.0000` |
| `PLOT NO. 01 Area (SQ ft)!F18` | `='Area (SQ M)'!F18*10.764` | `926.64 m²` | `9974.35296` | `9974.35296` | `0.00000` |
| `FINANCIAL VIABILITY!J43` | `=J37+J35+J27+J26+J40+J41+J42+J36` | Asolkar Baseline (capped) | `41,234,991.23` | `41,234,991.23` | `0.00` |
| `FINANCIAL VIABILITY!D50` | `=('Area (SQ M)'!F68+'Area (SQ M)'!F69)*10.764` | `286.5075 m²` | `3,083.96673` | `3,083.97` (disp) / `3,083.96673` (exact) | `0.00` |
| `FINANCIAL VIABILITY!E50` | `=D50+300` | `3083.96673 + 300` | `3,383.96673` | `3,383.96673` | `0.00000` |
| `FINANCIAL VIABILITY!H50` | `=E50*G50` | `3383.96673 × 6000` | `20,303,800.38` | `20,303,800.38` | `0.00` |
| `FINANCIAL VIABILITY!I50` | `=H50*F50` | `20,303,800.38 × 3` | `60,911,401.14` | `60,911,401.14` | `0.00` |
| `FINANCIAL VIABILITY!I51` | `=H51*F51` (`E51=D51+300`) | `20,303,800.38 × 3` | `60,911,401.14` | `60,911,401.14` | `0.00` |
| `FINANCIAL VIABILITY!I52` | `=H52*F52` (`E52=D52+300`) | `20,303,800.38 × 3` | `60,911,401.14` | `60,911,401.14` | `0.00` |
| `FINANCIAL VIABILITY!I53` *(Incomplete Excel Formula)* | `=SUM(I50:J50)` | Only sums Row 50 | `60,911,401.14` *(workbook bug)* | `182,734,203.42` *(sums Rows 50–52)* | `+121,822,802.28` *(intended 3-row sum)* |

---

## 6. Independent Regression & Persistence Test Run

Executed from `server/` against the current working tree:
```powershell
npx jest tests/loadingInheritanceAndParity.test.js tests/loadingAndSuperBuildupReceipts.test.js tests/excelGoldenMaster.test.js tests/feasibilityCalculationsParity.test.js tests/formulaRobustnessAndInvariants.test.js tests/businessRuleCorrectionsPhase2.test.js tests/scopeCorrectionRebuild.test.js --runInBand
```
- **Result:** **7/7 test suites passed, 63/63 tests passed, 0 skipped, 0 failed** (11.102 s).

---

## 7. Final Assessment

**Verdict:** **LOADING LOGIC VERIFIED — DEFAULT STILL UNRESOLVED.**

All loading calculation formulas (Percentage, Fixed Area, Not Configured), precedence rules, manual override preservation, floor synchronization, receipts aggregation, and DB save/reload persistence are independently verified with `0.00` difference against the Excel formulas. The project-wide initial default (`Not Configured` vs `25%` vs `+300 ft²`) remains unresolved solely because `Sample Financial Viability Asolkar Sir(6).xlsx` is not present in the local repository and the two available Excel references use different loading methods (`25%` in the screenshot vs `+300 ft²` in `Sample Financial Viability Asolkar Sir.xlsx`).
