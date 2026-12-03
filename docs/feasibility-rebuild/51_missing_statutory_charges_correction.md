# DS16 — Restore Missing Statutory Charges Correction

**Date:** 2026-12-02  
**Scope:** Section A — Statutory Charges & NMC Demand (`RAIN WATER HARVESTING CHARGES`, `AMALGAMATION CHARGES`)  
**Status:** Implemented & Verified (Pending Review; Not Deployed)

---

## 1. Objective

Restore the two missing Statutory Charge rows to Section A (`NMC / DEMAND RS`) in the DS16 Feasibility Engine, API routes, Financial Viability UI, and Excel/PDF exports:

1. `RAIN WATER HARVESTING CHARGES` (`RAIN_WATER_HARVESTING`)
2. `AMALGAMATION CHARGES` (`AMALGAMATION`)

## 2. Source Discrepancy & Rate Handling

- Earlier documentation recorded `Amalgamation Charges = Plot Area (sqm) × ₹200/sqm`.
- The latest reference workbook `( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx` specifies `E25 = C4` (Plot Area), `G25 = 0`, `J25 = G25 × E25`.
- Accordingly, `AMALGAMATION CHARGES` is **not** forced to ₹200/sqm by default. Its `rate_multiplier` defaults to `0` (unconfigured) and is editable by authorised users (`PATCH /api/projects/:projectId/feasibility/statutory/:chargeId` with `rate_multiplier`), calculating `Plot Area (sqm) × effective rate_multiplier` and supporting `OverrideControl`.
- `RAIN WATER HARVESTING CHARGES` has no invented formula or rate; it is a direct manual input initialized to `null` (blank), supporting explicit `0`, persisted in `project_statutory_charges.amount`, and included in `totalStatutoryDemandA` and `totalProjectCost`.

## 3. Files Modified

- `server/services/feasibilityEngine.js`: Added `RAIN_WATER_HARVESTING` and `AMALGAMATION` calculation, fallback catalog entries, and blank-vs-zero preservation.
- `server/routes/feasibility.js`: Updated `DEFAULT_STATUTORY_CATALOG`, added lazy backfill on `GET /` for existing projects missing these two codes, and updated `PATCH /statutory/:chargeId` to persist `rate_multiplier` and nullable manual `amount`.
- `server/services/feasibilityExportService.js`: Removed `charge_code !== 'AMALGAMATION'` exclusions in Excel and PDF exports, added Excel formula rows (`'Area (SQ M)'!E5` × `rate_multiplier`) and PDF rate/basis display.
- `client/src/components/projects/feasibility/FinancialViabilityForm.jsx`: Removed `AMALGAMATION` filter and "(Amalgamation Excluded)" header text, added nullable manual input for `RAIN WATER HARVESTING CHARGES` and editable `₹/m²` rate input + `OverrideControl` for `AMALGAMATION CHARGES`.
- `server/tests/businessRuleCorrectionsPhase2.test.js`: Added unit, API persistence, and Excel/PDF export tests covering all 9 verification criteria.

## 4. Verification Results

- `npx jest tests/businessRuleCorrectionsPhase2.test.js --runInBand --forceExit`: **9/9 tests passed**.
- Frontend `npm run build` and `npx eslint`: **passed (exit 0)**.
