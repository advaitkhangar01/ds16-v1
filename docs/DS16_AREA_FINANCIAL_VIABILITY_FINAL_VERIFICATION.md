# DS16 — Final Area & Financial Viability Remediation and Verification

**Verification Date:** 2026-12-08  
**Repository:** `D:\Freelance\ds16-v1` (`refs/heads/main`)  
**Baseline Reference:** `docs/DS16_AREA_FINANCIAL_VIABILITY_MASTER_RULES_AUDIT.md`  

---

## 1. Defect-by-Defect Resolution Table

| ID | Issue Identified in Audit | Root Cause | Resolution Implemented | Verification Evidence | Status |
|---|---|---|---|---|---|
| **OBS-01** | New Area Statement rows (`below_9`) stored legacy defaults `paid_fsi_factor = 0.5, tdr_factor = 0.65` in DB (`server/routes/feasibility.js` L155, L802; `server/services/buildingHierarchyService.js` L141) | Unupdated SQL `INSERT` statements from pre-master-table schema | Updated all three `INSERT INTO project_area_statements` statements to store `basic_fsi_factor = 1.1`, `paid_fsi_factor = 0`, `tdr_factor = 0`, `total_tdr_factor = 0`, `regular_tdr_factor = 0`, `slum_tdr_factor = 0`, `plot_classification = 'nmc'`, `road_width_category = 'below_9'`, `is_gunthewari = false`, `road_width_m = null`. | `gunthewariSlumOnlyPersistence.test.js` asserts `paid_fsi_factor === 0`, `tdr_factor === 0`, `premiumFsiFactor === null`, `totalTdrFactor === 0` on newly initialized project. | **VERIFIED PASS** |
| **SEC-2** | `gunthewariSlumOnlyPersistence.test.js` needed full master-table Gunthewari coverage | Prior test lacked explicit validation rejection for excess Regular/Slum TDR and PDF stream text assertions | Added assertions for `below_9` defaults, `400` rejection of excess `proposed_regular_tdr_factor` / `proposed_slum_tdr_factor`, `totalTdrFactor = 0.325` (`0.1625 + 0.1625`), `costOfTdrB = 1,787,500`, `TDR_LOADING_CHARGES = 97,500`, Excel `D12/G12/D13/G13`, and decompressed PDF text checks. | `npx jest tests/gunthewariSlumOnlyPersistence.test.js --runInBand` (**1/1 PASS**). | **VERIFIED PASS** |
| **OBS-02** | `FinancialViabilityForm.jsx` Area Overview Strip header did not display selected Plot Classification & Road Width Category | Header at L252–259 omitted `areaMetrics.classificationLabel` and `areaMetrics.roadWidthCategoryLabel` | Added responsive badge in Area Overview Strip header (`client/src/components/projects/feasibility/FinancialViabilityForm.jsx` L252–266) rendering `areaMetrics.classificationLabel` and `areaMetrics.roadWidthCategoryLabel` strictly from backend `areaMetrics`. | `npm run lint` (**0 errors**) & `npm run build` (**PASS, 11.29s**). | **VERIFIED PASS** |
| **DEF-01** | 13 legacy backend feasibility test suites failed (35 tests) | Obsolete pre-master-table expectations (old road-width TDR `0.80`/`0.90`/`1.10`, Gunthewari Slum-only `regularTdr = 0`, manual `paid_fsi_factor`/`tdr_factor` overrides, direct SQL `road_width_m` without `road_width_category`) | Updated obsolete expectations in all 13 suites to match the approved 18-combination master table without deleting tests or weakening assertions. | Full `npm test` in `server`: **48/48 suites, 525/525 tests PASS**. | **VERIFIED PASS** |

---

## 2. Investigation & Resolution of All 13 Legacy Failing Suites

| # | Test File | Failing Tests | Root Cause (Obsolete Expectation vs Code Defect) | Correction Applied |
|---|---|---|---|---|
| 1 | `ancillarySeparation.test.js` | `6, 7 & 8. Editing proposed res ancillary...` | **Obsolete:** Tested changing `paid_fsi_factor: 0.3` manually; master table controls `paid_fsi_factor`. | Switched test to change `plot_classification: 'nmrda', road_width_category: '12_15'` (`2000 * 0.6 * 0.6 = 720`). |
| 2 | `feasibilityCalculationsParity.test.js` | `preserves tdr_factor = 0 without defaulting to 0.65` | **Obsolete:** Omitted `road_width_category` (default `below_9` has `premiumFsi = null -> 0`), expected `900 * 1.1 + 900 * 0.5`. | Set `plot_classification: 'nmc', road_width_category: 'below_9'`, expecting `900 * 1.1`. |
| 3 | `plotAreaConverterAndLobbyIsolation.test.js` | `3. Lobby % edit on Mixed Use (100% / 0%)...` | **Obsolete:** Direct SQL `UPDATE` set `road_width_m = 12` without `road_width_category = '12_15'`, and `PUT /area` spread stale `baseStmt` factors. | Updated SQL to set `road_width_category = '12_15'` and sent clean Mixed-Use/lobby payload to `PUT /area`. |
| 4 | `superBuildupAndProjectProfit.test.js` | `2. API persistence, reload, floor-linked...` | **Obsolete:** Sent Gunthewari `9_12` factors (`0.5 / 0.2 / 0.1 / 0.1`) without `plot_classification: 'gunthewari', road_width_category: '9_12'`. | Added `plot_classification: 'gunthewari', road_width_category: '9_12', tdr_factor: 0.2`. |
| 5 | `formulaRobustnessAndInvariants.test.js` | `B. FSI Invariants`, `C. TDR & Gunthewari Slum-only Invariants` (2 tests) | **Obsolete:** Indexed `ROAD_WIDTH_TOTAL_TDR_MAP` by numeric width (`9..24`) and asserted Gunthewari `eligibleRegularTdrFactor = 0`. | Updated to band keys (`9_12..30_plus`) and Gunthewari 50/50 Regular & Slum TDR (`total * 0.5`). |
| 6 | `tdrSplitAndOverrides.test.js` | `ROAD_WIDTH_TOTAL_TDR_MAP...`, `respects Regular TDR override...` | **Obsolete:** Asserted numeric keys `[15] = 0.80, [24] = 1.10` and manual `regular_tdr_factor: 0.45` override. | Updated to band keys and `proposed_regular_tdr_factor` / `proposed_slum_tdr_factor` edits. |
| 7 | `remediationDefects.test.js` | `Standard matrix...`, `FIND-02: TDR Override Preservation` | **Obsolete:** Same numeric keys and `regular_tdr_factor` override. | Updated to band keys (`9_12..30_plus`) and `proposed_regular_tdr_factor` / `proposed_slum_tdr_factor` preservation. |
| 8 | `manewadaBenchmark.test.js` | `1. Authoritative Primary FSI Potential...`, `2. Dual Ancillary...` | **Obsolete:** `road_width_m: null` with manual `total_tdr_factor: 1.15, regular_tdr_factor: 1.15`. | Set `plot_classification: 'nmc', road_width_category: '24_30'` (`1.15` split 50/50 `0.575 + 0.575`). |
| 9 | `businessRuleCorrectionsPhase2.test.js` | `3. Gunthewari TDR is Slum-only`, `7. End-to-End API...` | **Obsolete:** Asserted `eligibleRegularTdrFactor = 0` and Excel `'Regular TDR prohibited'` / `'Slum-only allocation'`. | Updated to Gunthewari 50/50 (`0.1625 / 0.1625`) and `'Eligible Regular/Slum TDR factor (0.1625)'`. |
| 10 | `timelineAndFeasibility.test.js` | `Feasibility Engine Calculations`, `REQ-B`, `REQ-D`, `REQ-K & FR-08` | **Obsolete:** Omitted `road_width_category`, expected `basic_fsi_factor = 1.0`, old Gunthewari Slum-only, and `10m -> 400`. | Updated to `12_15`/`15_24`, `basicFsi = 1.10`, Gunthewari 50/50, and `invalid_band -> 400`. |
| 11 | `scopeCorrectionRebuild.test.js` | `FR-05 & FR-09`, `FR-08`, `switchNoReset -> 400` | **Obsolete:** Omitted `road_width_category`, expected old `0.80` 15m / Slum-only, and expected `400` on classification switch (now auto-resets proposed overrides). | Updated to `12_15`, Gunthewari `15_24` (`0.45 = 0.225 + 0.225`), and auto-reset `200` behavior. |
| 12 | `finalCalculationLogicVerification.test.js` | `2. TDR Road-Width Matrix...` (8 tests), `3. FSI...` (2 tests) | **Obsolete:** Old 5-width matrix (`15m = 0.80, 24m = 1.10`), Gunthewari Slum-only, manual `paid_fsi_factor` without `road_width_category`. | Updated to approved master-table values and `nmc / 12_15`. |
| 13 | `criticalAreaCorrection.test.js` | `3. TDR Road-Width...` (3 tests), `4. Mixed-Use...`, `6. E2E API...` | **Obsolete:** Old 5-width matrix, `basic_fsi_factor = 1.0`, Gunthewari Slum-only, and `switch -> 400`. | Updated to approved master-table values, `basicFsi = 1.10`, and auto-reset `200` behavior. |

---

## 3. Database-Backed, Export, Lint, and Build Verification

All database tests ran exclusively against isolated local `ds16_test` (`TEST_DATABASE_URL=postgresql://postgres@localhost:5432/ds16_test`, PostgreSQL 18.3, migration `053` applied).

| Check | Command | Result |
|---|---|---|
| Full Backend Suite (Unit + DB Integration + PDF/Excel + Auth + CRM Regression) | `Set-Location server; npm test` (`jest --runInBand --detectOpenHandles`) | **48/48 suites PASS, 525/525 tests PASS** (`74.039s`) |
| Gunthewari Master-Table Persistence & Export | `npx jest tests/gunthewariSlumOnlyPersistence.test.js --runInBand` | **1/1 PASS** (verified `below_9` defaults, `400` validation, `0.1625/0.1625` save/reload, `costOfTdrB`, `TDR_LOADING_CHARGES`, Excel cells, decompressed PDF text) |
| Three-Classification Cross-Verification | `npx jest tests/threeClassificationCrossVerification.test.js --runInBand` | **41/41 PASS** (18 combinations, boundaries, invalid inputs, auth `401`/`403`, all 3 classifications save/reload, financial isolation, Excel/PDF inspection) |
| Client ESLint | `Set-Location client; npm run lint` | **PASS (0 errors)** |
| Client Production Build | `Set-Location client; npm run build` | **PASS (`2975 modules transformed`, `11.29s`)** |
| Interactive Live Browser Click-Through | — | **NOT TESTED** locally (no dev server started; React components verified via ESLint, Vite build, and static inspection; recommended as staging UAT smoke test). |

---

## 4. Final Verdict

**READY FOR STAGING**

All identified calculation, initialization, UI header, export, and test-suite defects have been resolved and verified: `48/48` backend test suites (`525/525` tests) pass against `ds16_test`, `client` lint passes with zero errors, and `client` production build succeeds cleanly. Interactive browser click-through across NMC, NMRDA, Gunthewari, and Below 9 m flows should be executed on staging as the final UAT step prior to production release.
