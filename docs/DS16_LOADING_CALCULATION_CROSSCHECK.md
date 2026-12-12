# DS16 — Phase 2: Loading, Inheritance & Super Built-up Area Cross-Check

**Date:** 2026-12-12  
**Scope:** Financial Viability → Receipts (Salable Units & Project Duration)

---

## 1. Original Excel Reference Cross-Check

### Reference A — Percentage-Based Loading (Excel Screenshot)
- **Formula:** `=C51*(1+0.25)` (where `C51` = Base Area, `0.25` = 25% loading)
- **Mathematical Relationship:**
  - `Loading Area = Base Area × (Loading Percentage / 100)`
  - `Super Built-up Area = Base Area + Loading Area = Base Area × (1 + Loading Percentage / 100)`
- **Note:** `25%` is a configuration value, not a hardcoded universal constant.

### Reference B — Fixed-Area Loading (`Sample Financial Viability Asolkar Sir.xlsx` → `FINANCIAL VIABILITY`)
- **Formulas:**
  - `D50 = ('Area (SQ M)'!F68+'Area (SQ M)'!F69)*10.764` (`3083.96673 ft²`)
  - `E50 = D50 + 300` (`3383.96673 ft²`) — Fixed `+300 ft²` loading
  - `E51 = D51 + 300`, `E52 = D52 + 300`
  - `H50 = E50 * G50` (Unit Price = Super Built-up Area × Rate/Sq ft)
  - `I50 = H50 * F50` (Total Amount = Unit Price × Number of Units)
- **Source Discrepancy:** Reference A uses `25%` percentage loading, whereas Reference B's rows 50–52 use `+300 ft²` fixed-area loading. Neither is a universal default for every row; DS16 must support **Not Configured**, **Percentage**, and **Fixed Area** via explicit configuration and precedence.

---

## 2. Current DS16 Implementation Audit

| Component | File & Lines | Current Behaviour | Identified Discrepancies |
|---|---|---|---|
| **DB Schema** | `server/db/migrations/054_financial_default_loading_and_inheritance.sql` | `project_financial_viabilities.default_loading_mode` (`NULL`/`'percentage'`/`'fixed_sqft'`), `default_loading_pct`, `default_loading_sqft`; `project_salable_units.loading_source` (`'unit'` default, or `'inherited'`) | Backward-compatible; `NULL` = Not Configured. |
| **Backend Engine** | `server/services/feasibilityEngine.js:1995-2123` | Evaluates `evaluatedSalableUnits`. Resolves `inherited` from `default_loading_*`, otherwise unit-level `percentage` or `fixed_sqft`. | 1. Coerces `not_configured` / `null` to `'fixed_sqft'`.<br>2. `useExplicitSuper` (`line 2065`) triggers whenever `!hasFloorLink && loadingMode === 'fixed_sqft' && loadingSqft === 0 && explicitSuperSqft > 0`, resurrecting stale `super_buildup_area_sqft` even when `0` loading or `Not Configured` is intended. |
| **API Routes** | `server/routes/feasibility.js:1514-1554, 1664-1717, 1851-2085` | `PUT /financial` updates `default_loading_*`; `POST/PUT /salable-units` and `POST /salable-units/sync-floors` persist unit rows. | `parseSalableUnitInput` (`line 1664`) & `sync-floors` (`line 2047`) coerce `'not_configured'` to `'fixed_sqft'`; `resolveInheritedLoading` returns `'fixed_sqft'` when project default is `null`. |
| **Frontend UI** | `client/src/components/projects/feasibility/FinancialViabilityForm.jsx:76-88, 1130-1191, 1264-1455` | Renders `Default Loading (Inherited Floors)` bar, unit drawer, and receipts table. | 1. **Zero-Percentage Issue (`line 1141`)**: Switching dropdown to `Percentage` immediately sends `default_loading_pct: financial.default_loading_pct ?? 0`, saving `0` to DB.<br>2. Clearing `%` input (`line 1162`) sends `0` instead of `null`.<br>3. Missing `'not_configured'` option in unit-level Loading Method dropdown.<br>4. Overridden rows show `"Unit-level setting"` instead of clearly indicating `"Unit-level override"`. |

---

## 3. Root Cause of Observed Screen State

When a user sees:
- **Percentage loading selected** with **Default percentage set to 0**, **nonzero loading areas on individual rows**, and **some rows marked as fixed-area unit-level settings**:
  1. Selecting `Percentage` in the UI (`line 1141`) auto-populated `0` (`financial.default_loading_pct ?? 0`) and saved `default_loading_mode = 'percentage', default_loading_pct = 0`.
  2. Individual rows with nonzero loading areas (e.g. `300 ft²`) have `loading_source = 'unit'` and `loading_mode = 'fixed_sqft'` (either from pre-migration-054 data or manual unit creation), so they retain their unit-level overrides rather than inheriting the `0%` project default.

---

## 4. Target Configuration Precedence

1. **Explicit unit-level loading override** (`loading_source === 'unit'` with `'percentage'`, `'fixed_sqft'`, or `'not_configured'`).
2. **Explicit floor-level loading override** (where floor-linked and floor specifies override; currently floor-linked units use unit row `loading_source` + `source_floor_id`).
3. **Project-level default loading configuration** (`loading_source === 'inherited'` → `default_loading_mode`, `default_loading_pct`, `default_loading_sqft`).
4. **Not Configured** (`loadingSqft = 0`, `superSqft = baseAreaSqft`) when no applicable loading configuration exists.
