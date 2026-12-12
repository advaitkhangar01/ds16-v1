# DS16 — Phase 10: Loading, Inheritance & Super Built-up Area Remediation Report

**Date:** 2026-12-12  
**Scope:** Financial Viability → Receipts (Salable Units & Project Duration)

---

## 1. Exact Excel Formulas Inspected

- **Reference A (Excel Screenshot):** `=C51*(1+0.25)` → `Loading Area = Base Area × (Loading % / 100)`, `Super Built-up Area = Base Area + Loading Area`.
- **Reference B (`Sample Financial Viability Asolkar Sir.xlsx` → `FINANCIAL VIABILITY`):**
  - `D50 = ('Area (SQ M)'!F68+'Area (SQ M)'!F69)*10.764` (`3083.96673 ft²`)
  - `E50 = D50 + 300` (`3383.96673 ft²`)
  - `E51 = D51 + 300`, `E52 = D52 + 300`
  - `H50 = E50 * G50` (`20,303,800.38`)
  - `I50 = H50 * F50` (`60,911,401.14`)

## 2. Percentage-vs-Fixed-Area Differences

- Reference A uses **Percentage** loading (`25%` of Base Area), whereas Reference B's rows 50–52 use **Fixed Area** loading (`+300 ft²` per unit).
- Neither is hardcoded globally in DS16; all three methods (**Not Configured**, **Percentage**, **Fixed Area**) are supported via explicit configuration and precedence.

## 3. Original Default Configuration & Intended Default

- In `server/db/migrations/054_financial_default_loading_and_inheritance.sql`, `project_financial_viabilities.default_loading_mode` defaults to `NULL` (**Not Configured**), and `project_salable_units.loading_source` defaults to `'unit'` (preserving pre-existing unit-level settings).
- Because the Excel sources show both `25%` (screenshot) and `+300 ft²` (workbook rows 50–52), no arbitrary universal percentage or fixed loading value is hardcoded; the project-level default remains explicitly configurable.

## 4. Root Causes of Incorrect Loading

1. **Zero-Percentage UI Coercion (`FinancialViabilityForm.jsx:1141, 1162`):** Switching `Default Loading` from `Not Configured` to `Percentage` sent `default_loading_pct: financial.default_loading_pct ?? 0`, immediately saving `0` to DB, and clearing the input sent `0` instead of `null`.
2. **Stale `super_buildup_area_sqft` Resurrection (`feasibilityEngine.js:2065`):** When `!hasFloorLink && loadingMode === 'fixed_sqft' && loadingSqft === 0`, `useExplicitSuper` triggered whenever `unit.super_buildup_area_sqft > 0` existed in DB, resurrecting stale loading instead of `0`.
3. **Missing `not_configured` Handling:** `feasibilityEngine.js`, `routes/feasibility.js`, and `FinancialViabilityForm.jsx` coerced `not_configured` / `null` to `'fixed_sqft'`.

## 5. Configuration Precedence

1. **Explicit unit-level loading override** (`loading_source === 'unit'` with `'percentage'`, `'fixed_sqft'`, or `'not_configured'`).
2. **Explicit floor-level / floor-linked configuration** (`source_floor_id` supplies Base Area & Unit Count; loading follows `loading_source`).
3. **Project-level default loading configuration** (`loading_source === 'inherited'` → `default_loading_mode`, `default_loading_pct`, `default_loading_sqft`).
4. **Not Configured** (`Loading Area = 0`, `Super Built-up Area = Base Area`) when no applicable loading configuration exists.

## 6. Files Modified

- `docs/DS16_LOADING_CALCULATION_CROSSCHECK.md` — Phase 2 cross-check & audit.
- `server/services/feasibilityEngine.js` — Support `'not_configured'`, `'percentage'`, `'fixed_sqft'`, and `'inherited'` cleanly; prevent stale `super_buildup_area_sqft` resurrection.
- `server/routes/feasibility.js` — Support `'not_configured'` in `parseSalableUnitInput`, `resolveInheritedLoading`, and `sync-floors` while preserving `'unit'` overrides.
- `client/src/components/projects/feasibility/FinancialViabilityForm.jsx` — Stop coercing `null` to `0` on mode switch/clear, add `'not_configured'` option, display effective default badge, and clearly label `Project Default (Inherited)` vs `Unit-level override`.
- `server/tests/loadingInheritanceAndParity.test.js` — Comprehensive Phase 7 test suite.

## 7. Database Changes

None required (additive schema from migration `054_financial_default_loading_and_inheritance.sql` already supports `NULL` / `'percentage'` / `'fixed_sqft'` and `loading_source`).

## 8. Automated Tests & Build Executed

- `npx jest tests/loadingInheritanceAndParity.test.js tests/loadingAndSuperBuildupReceipts.test.js tests/excelGoldenMaster.test.js --runInBand` (from `server/`): **3/3 suites passed, 21/21 tests passed, 0 failed**.
- `npm run build` (from `client/`): **vite build succeeded (0 errors, 19.37s)**.

## 9. Formula Parity Table (Expected vs Actual)

| Test | Base Area | Method | Loading Value | Expected Loading | Actual Loading | Expected Super Built-up | Actual Super Built-up | Result |
|---|---:|---|---:|---:|---:|---:|---:|---|
| Percentage 0% | 800.00 | `percentage` | 0% | 0.00 | 0.00 | 800.00 | 800.00 | PASS |
| Percentage 25% (Ref A) | 800.00 | `percentage` | 25% | 200.00 | 200.00 | 1,000.00 | 1,000.00 | PASS |
| Percentage 18% | 1,000.00 | `percentage` | 18% | 180.00 | 180.00 | 1,180.00 | 1,180.00 | PASS |
| Inherited 25% | 800.00 | `inherited -> percentage` | 25% | 200.00 | 200.00 | 1,000.00 | 1,000.00 | PASS |
| Fixed Area 0 ft² | 800.00 | `fixed_sqft` | 0 ft² | 0.00 | 0.00 | 800.00 | 800.00 | PASS |
| Fixed Area 300 ft² (Ref B) | 800.00 | `fixed_sqft` | 300 ft² | 300.00 | 300.00 | 1,100.00 | 1,100.00 | PASS |
| Inherited Fixed 300 ft² | 800.00 | `inherited -> fixed_sqft` | 300 ft² | 300.00 | 300.00 | 1,100.00 | 1,100.00 | PASS |
| Not Configured (Inherited) | 800.00 | `inherited -> not_configured` | — | 0.00 | 0.00 | 800.00 | 800.00 | PASS |
| Not Configured (Unit) | 800.00 | `not_configured` | — | 0.00 | 0.00 | 800.00 | 800.00 | PASS |
| Asolkar Row 50 (`E50=D50+300`) | 3,083.97 | `fixed_sqft` | 300 ft² | 300.00 | 300.00 | 3,383.97 | 3,383.97 | PASS |

## 10. Remaining Unresolved Issues

- None in calculation or precedence logic. (`Sample Financial Viability Asolkar Sir(6).xlsx` was not present in the local repository; `Sample Financial Viability Asolkar Sir.xlsx` was used alongside Reference A `=C51*(1+0.25)`.)
- Live browser screenshots of the running UI were not captured in this terminal-only verification; client production build (`vite build`) and backend API round-trip tests passed.

---

**Final Verdict:** **FIXED — EXCEL PARITY VERIFIED.**
