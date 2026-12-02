# DS16 — Post-Correction Regression Investigation & Acceptance Gate

**Document ID:** `docs/feasibility-rebuild/48_post_correction_regression_investigation.md`  
**Date:** 2026-12-02  
**Verdict:** **CONDITIONAL PASS**  

> **Verdict Basis:** All targeted DS16 Area Statement & Financial Viability corrections, all 13 Feasibility & Timeline test suites, isolated migration `044` up/down/up verification, and the frontend Vite production build **PASS**. The full backend Jest command (`34` suites, `402` tests) exited with code `1` due to **2 pre-existing, unrelated `tasks` module test failures** (`tests/phase5ValidationAndAggregates.test.js` and `tests/tasks.test.js`), which were independently reproduced with identical error messages on the pre-correction baseline commit `970ed73`.

---

## 1. Phase 1 — Repository & Working-Tree State

- **Branch:** `main`
- **Latest Commit:** `970ed73 gj` (preceded by `ea33556 earnings`, `529755b update`)
- **Production Deployment:** Not performed.
- **Production Database:** Not accessed or modified.

### Files Changed by the DS16 Correction Phase
| File | Type | Purpose |
|---|---|---|
| [`server/db/migrations/044_feasibility_snapshot_versioning_and_ancillary.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/044_feasibility_snapshot_versioning_and_ancillary.sql) | Added | Nullable `proposed_residential_ancillary_sqm`, `proposed_commercial_ancillary_sqm`, and snapshot version columns (`engine_version`, `business_rule_version`, `config_version`) |
| [`server/db/migrations/down/044_feasibility_snapshot_versioning_and_ancillary.down.sql`](file:///d:/Freelance/ds16-v1/server/db/migrations/down/044_feasibility_snapshot_versioning_and_ancillary.down.sql) | Added | Rollback script for migration `044` |
| [`server/services/feasibilityEngine.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityEngine.js) | Modified | Independent ancillary validation/calculation, ROI removal (`roiPct: null`, `roiApproved: false`), dead `dividing_factor`/`0.30` removal, legacy cost zero-fallback removal, version constants |
| [`server/routes/feasibility.js`](file:///d:/Freelance/ds16-v1/server/routes/feasibility.js) | Modified | Persistence & validation of ancillary fields in `PUT /area`, snapshot version metadata in `POST /snapshots` / `GET /snapshots`, `roi_pct: null` in `GET /export` |
| [`server/services/feasibilityExportService.js`](file:///d:/Freelance/ds16-v1/server/services/feasibilityExportService.js) | Modified | Excel `F19` Row H override, `F17`/`F18` ancillary overrides, `ROUND(D{r}*G{r},2)` in Receipts, `E4` cached result, `printArea`/`printTitlesRow`, ROI removal; PDF layout preservation, `.fillAndStroke()`, dynamic row height, `lineBreak: false` footer |
| [`client/src/components/projects/feasibility/AreaFeasibilityTab.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaFeasibilityTab.jsx) | Modified | Save payload includes ancillary fields; immediate `statement.version` update after `PUT /area` |
| [`client/src/components/projects/feasibility/AreaStatementForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/AreaStatementForm.jsx) | Modified | Independent editable inputs & reset buttons for Proposed Commercial/Residential Ancillary |
| [`client/src/components/projects/feasibility/FinancialViabilityForm.jsx`](file:///d:/Freelance/ds16-v1/client/src/components/projects/feasibility/FinancialViabilityForm.jsx) | Modified | Removed `ROI (%)` row; added `has_basis_drift` warning badges on overridden items |
| [`server/tests/businessRuleCorrections.test.js`](file:///d:/Freelance/ds16-v1/server/tests/businessRuleCorrections.test.js) | Added | 6 regression tests covering all 6 correction areas |
| `docs/feasibility-rebuild/41_*.md` – `47_*.md` | Added | Audit, traceability, preservation, regression, unresolved rules, and acceptance docs |

*(Note: Pre-existing unrelated modified/untracked files in `client/` and `server/` from prior work on branch `main` were preserved untouched.)*

---

## 2. Phases 2 & 3 — Failing Suites Investigation & Baseline Comparison

Both failing suites were run independently on the **current working tree** and on an **isolated temporary git worktree** at pre-correction commit `970ed73` (`git worktree add ../ds16-baseline-tmp 970ed73`, removed cleanly after testing).

### Baseline vs. Current Comparison Table

| Test Suite | Baseline (`970ed73`) | Current Working Tree | Classification | Evidence |
|---|---|---|---|---|
| `tests/phase5ValidationAndAggregates.test.js` | **FAIL** (1 failed, 3 passed; exit 1) | **FAIL** (1 failed, 3 passed; exit 1) | **Pre-Existing Unrelated Defect** | Identical failure: `Expected: "project_id and title are required"`, `Received: "Validation failed"` at `L62`. Root cause: [`server/middleware/validate.js:14`](file:///d:/Freelance/ds16-v1/server/middleware/validate.js#L14) sets `enforce = process.env.ENFORCE_REQUEST_VALIDATION !== 'false'`, so `delete process.env.ENFORCE_REQUEST_VALIDATION` at `L48` still enforces Zod validation on `POST /api/tasks`. Zero dependency on feasibility files. |
| `tests/tasks.test.js` | **FAIL** (1 failed, 9 passed; exit 1) | **FAIL** (1 failed, 9 passed; exit 1) | **Pre-Existing Unrelated Defect** | Identical failure: `Expected substring: "Only task creator or Admin can modify task details"`, `Received string: "Access denied: you are not assigned to this task or its project"` at `L169`. Root cause: `accessControl` middleware rejects `otherEmployee` on `PATCH /api/tasks/:task_id` with `403` before `routes/tasks.js` creator check runs. Zero dependency on feasibility files. |

---

## 3. Phase 4 — Correction-Specific Verification

| Area | Verification Checks | Result |
|---|---|---|
| **A. Ancillary Area** | Independent Res/Comm persistence, suggested recalculation on basis change, active override preservation, explicit `0` preserved, reset (`null`) restores suggestion, `> permissible` rejected (HTTP 400), Financial Viability `ANCILLARY_CHARGES` & Excel/PDF use effective values | **PASS** (`businessRuleCorrections.test.js` §1, §5) |
| **B. ROI** | `roiPct: null`, `roiApproved: false`; absent from `FinancialViabilityForm.jsx`, Excel, PDF, and `/export` JSON; Project Cost, Developer Receipts, Project Profit preserved; repo grep confirms zero hidden ROI calculations | **PASS** (`businessRuleCorrections.test.js` §2, §4; `Select-String` verified) |
| **C. Excel & PDF** | `'Area (SQ M)'!F19` reflects Row H override; Receipts `H{r}` uses `ROUND(D{r}*G{r},2)`; `E4` has formula + cached `result`; `printArea` & `printTitlesRow` configured; PDF preserves Portrait orientation and spawns zero trailing blank pages | **PASS** (`businessRuleCorrections.test.js` §4) |
| **D. Snapshot Versioning** | `POST /snapshots` records `engine_version` (`ds16-engine-2.1.0`), `business_rule_version` (`ds16-rules-2026.2`), `config_version` (`UDCPR_2020_NMC_STANDARD@2020.1`); explicit trigger only; historical snapshots remain readable & unrewritten | **PASS** (`businessRuleCorrections.test.js` §5) |
| **E. Data Integrity & Migration `044`** | Nullable columns preserve existing projects & snapshots; `null` vs `0` distinct; isolated temporary PostgreSQL DB `ds16_migration_044_test` verified `up -> down -> up` cleanly with legacy snapshot preserved (`ISOLATED_MIGRATION_OK`) | **PASS** (Isolated DB verified) |

---

## 4. Phase 5 — Full Regression & Build Results

| Command | Result | Details |
|---|---|---|
| `cd server; npx jest --runInBand --detectOpenHandles --forceExit` | **Exit 1** (**32/34 suites passed**, **400/402 tests passed**, `42.38 s`) | **13/13 Feasibility & Timeline suites PASSED (100%)**. Only the 2 pre-existing `tasks` suites above failed. `--forceExit` was required because `server/db.js` PG `Pool` and `server/utils/scheduler.js` timers remain open when `server/index.js` is imported by Supertest suites. |
| `cd client; npm run build` | **Exit 0 (PASS)** | Vite production build succeeded in `17.44s`. |
| `cd client; npm run lint` | **Exit 0 (22 problems: 2 errors, 20 warnings)** | **0 errors** in feasibility files; 2 pre-existing errors in `client/src/context/NotificationContext.jsx`. |

---

## 5. Remaining Risks & Final Acceptance Verdict

1. **Unrelated `tasks` Module Failures (Non-Blocking for Feasibility):** `tests/phase5ValidationAndAggregates.test.js` and `tests/tasks.test.js` require separate authorization from the Tasks module owner to align `validate.js` / `accessControl.js` vs test expectations.
2. **ROI Denominator (Pending Business Decision):** ROI remains intentionally disabled (`null`) until its denominator is explicitly approved.
3. **Final Verdict:** **CONDITIONAL PASS** — All DS16 Area Statement and Financial Viability corrections are verified and regression-free. Production deployment remains held pending explicit deployment approval.
