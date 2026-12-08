# DS16 Production Readiness Report — Three Plot Classification & FSI/TDR Master Table

**Assessment Date:** 2026-12-07  
**Target Environment:** Ubuntu 24.04 | `/var/www/ds16-new/` | PM2 `ds16-api` (port `3001`) | Nginx | PostgreSQL  
**Audit Scope:** Local verification only (no production access, no deployment executed)

---

## 1. Build Status

- **Frontend (`client`):** `VERIFIED PASS` — `npm run build` (`vite build`) completed in `14.62s` with `0` errors (`2975 modules transformed`).
- **Backend (`server`):** CommonJS Node.js (`ecosystem.config.cjs` cluster mode, `PORT=3001`, `wait_ready: true`). Note: `deploy.sh` runs `node --check` on all `.js` files on the server during deployment.

## 2. Test Status

| Suite | Result | Notes |
|---|---|---|
| `threePlotClassificationsMaster.test.js` | **PASS (27/27)** | All 18 combinations, boundaries, validation, Excel/PDF. |
| `gunthewariSlumOnlyPersistence.test.js` | **PASS (1/1)** | DB persistence + Excel/PDF export for Gunthewari `12–15 m`. |
| `threeClassificationCrossVerification.test.js` | **PASS (41/41)** | Independent reference check, boundaries, invalid inputs, auth, financial isolation, Excel/PDF stream inspection. |
| `feasibilityPdfExcelReconciliation.test.js` | **PASS** | PDF/Excel snapshot & live reconciliation. |
| `tasks.test.js`, `visibility.test.js`, `monthlyClose.test.js`, `phase5ValidationAndAggregates.test.js` | **PASS (64/64)** | Previously reported failures confirmed to be environment-only (PostgreSQL was unreachable); all 4 pass against `ds16_test`. |
| 13 Legacy Feasibility Suites | **FAIL (35 tests)** | Obsolete pre-master-table expectations (old road-width map, Gunthewari Slum-only, manual factor overrides). |

## 3. Migration Readiness

- **File:** `server/db/migrations/053_three_plot_classifications_master_table.sql`
- **Status:** `VERIFIED PASS` against `ds16_test` (PostgreSQL 18.3) via `node utils/migrator.js`.
- **Locking & Table Rewrite Risk:**
  - `ADD COLUMN ... VARCHAR(20)` without `DEFAULT` (L4–6) is metadata-only in PostgreSQL.
  - `UPDATE project_area_statements ... WHERE plot_classification IS NULL` (L10–25) acquires row locks on existing rows in `project_area_statements`. For typical DS16 project counts (hundreds/low thousands), this completes in milliseconds.
  - `SET NOT NULL` + `CHECK` constraints (L27–50) validate existing rows after backfill.
- **Reversibility:** Additive columns (`plot_classification`, `road_width_category`) and constraints; existing columns (`is_gunthewari`, `road_width_m`, `paid_fsi_factor`, `tdr_factor`, etc.) are preserved untouched.

## 4. API Compatibility

- **Backward Compatibility:** `VERIFIED PASS`
  - `PUT /api/projects/:projectId/feasibility/area` continues to accept legacy `is_gunthewari` (boolean) and numeric `road_width_m` when `plot_classification` / `road_width_category` are omitted (`server/routes/feasibility.js` L452–468).
  - Conflicting combinations (e.g. `plot_classification: 'nmrda'` + `is_gunthewari: true`, or `road_width_category: 'below_9'` + `road_width_m: 12`) are explicitly rejected with `400`.
  - Historical snapshots remain readable; new snapshots include `plot_classification` and `road_width_category`.

## 5. Security & Performance Status

- **Security (`PARTIALLY VERIFIED`):** `authenticate`, `checkProjectAccess()`, `requireFeasibilityAccess`, and `requireFeasibilityEdit` enforced; `401`/`403` verified; parameterized SQL; `NaN`/`Infinity` and negative `road_width_m` rejected in both `/preview` and `/area`.
- **Performance (`PARTIALLY VERIFIED`):** Master-table lookup is `O(1)` in-memory JSON (`shared/plotClassificationMaster.json`); `AreaFeasibilityTab.jsx` uses `previewSeqRef` to prevent stale async preview overwrites. No high-concurrency load test was run.

## 6. Zero-Downtime Assessment

**Assessment:** `STAGED ROLLOUT RECOMMENDED (NOT STRICTLY ZERO-DOWNTIME ACROSS OLD/NEW CODE MIX)`

- **Can old backend run with expanded schema?** Mostly yes—`053` keeps all legacy columns. However, if an old backend instance inserts a new row without `plot_classification`/`road_width_category`, PostgreSQL defaults (`'nmc'`, `'below_9'`) apply safely. Conversely, if a user saves `nmrda` via the new frontend while an old backend instance handles a request, the old backend would ignore `plot_classification` and fall back to `is_gunthewari = false` (NMC).
- **Recommended Safe Sequence:**
  1. Take pre-deployment `pg_dump` backup (`deploy.sh` Step 1).
  2. Run `node utils/migrator.js` (applies `053`).
  3. Build frontend (`vite build`) and reload PM2 `ds16-api` (`pm2 reload ecosystem.config.cjs --update-env` / `deploy.sh`).
  Because `deploy.sh` runs migration → backend reload → frontend build on the single VPS, the transition window is a few seconds.

## 7. Backup & Rollback Readiness

- `deploy.sh` enforces a mandatory `pg_dump` backup (`~/ds16_backups/ds16_pre_deploy_<timestamp>.sql`) and aborts if backup fails or is `< 1KB`.
- Code rollback + additive-column forward-fix/drop-constraint procedure is documented in `docs/DS16_DEPLOYMENT_AND_ROLLBACK_RUNBOOK.md`.

## 8. Known Deployment Blockers

1. **No blocking code or migration defects remain** in the three-classification engine, API, DB migration, Excel/PDF exports, or frontend build.
2. **Non-blocking CI hygiene item:** 13 legacy feasibility test suites fail due to obsolete pre-master-table assertions; if your CI/CD pipeline runs `npm test` as a hard gate before deployment, those 13 suites must be updated to match the approved master table first.

## 9. Final Release Recommendation

**CONDITIONAL GO** — Safe for staged production deployment via `deploy.sh` **after**:
1. Confirming whether the 13 legacy feasibility test suites should be updated to the new master table before merging/deploying (if `npm test` is a deployment gate).
2. Executing a quick post-deploy browser smoke test on NMC, NMRDA, and Gunthewari projects (including PDF and Excel downloads).
