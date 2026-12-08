# DS16 Deployment and Rollback Runbook — Three Plot Classification Rollout

> **Note:** All procedures below are **proposed production procedures** based on `deploy.sh` and `ecosystem.config.cjs`. None of these steps were executed against production during this audit.

---

## 1. Pre-Deployment Checklist

- [ ] Confirm all local changes (including `shared/plotClassificationMaster.json`, `server/db/migrations/053_three_plot_classifications_master_table.sql`, `server/services/feasibilityEngine.js`, `server/services/feasibilityExportService.js`, `client/src/...`) are committed and pushed to `origin/main`.
- [ ] Confirm `client` builds cleanly (`npm run build`).
- [ ] Confirm `threePlotClassificationsMaster.test.js`, `gunthewariSlumOnlyPersistence.test.js`, `threeClassificationCrossVerification.test.js`, and `feasibilityPdfExcelReconciliation.test.js` pass.
- [ ] Verify SSH access to Ubuntu 24.04 VPS and confirm `/var/www/ds16-new/` has sufficient disk space for `~/ds16_backups/`.

---

## 2. Migration Order & Application Update Sequence

On the production VPS (`/var/www/ds16-new/`):

1. **Pull latest code:**
   ```bash
   cd /var/www/ds16-new
   git pull origin main
   ```
2. **Execute `deploy.sh` (recommended — performs backup, migration, syntax check, frontend build, and PM2 graceful reload):**
   ```bash
   bash deploy.sh
   ```
   `deploy.sh` executes in this exact order:
   1. **Pre-deploy backup:** `pg_dump "$DB_URL" > ~/ds16_backups/ds16_pre_deploy_<timestamp>.sql` (hard abort if `< 1KB`), plus `server/.env` and `server/uploads` archive.
   2. **Backend deps & migration:** `cd server && npm ci --omit=dev && node utils/migrator.js` (applies `053_three_plot_classifications_master_table.sql` inside a transaction with advisory lock `987654321`, backfills `plot_classification` and `road_width_category`, sets `NOT NULL` + `DEFAULT` + `CHECK` constraints).
   3. **Syntax check:** `node --check` on server `.js` files.
   4. **Frontend build:** `cd ../client && npm ci && NODE_OPTIONS="--max-old-space-size=4096" npm run build`.
   5. **PM2 reload:** Graceful reload of `ds16-api` on port `3001` via `ecosystem.config.cjs`.

---

## 3. Health Checks & Smoke Tests

1. **Verify PM2 & port 3001:**
   ```bash
   pm2 status ds16-api
   curl -fsS http://127.0.0.1:3001/api/health
   ```
2. **Verify migration 053 applied:**
   ```bash
   psql "$DATABASE_URL" -c "SELECT version, applied_at FROM schema_migrations WHERE version LIKE '053%';"
   psql "$DATABASE_URL" -c "SELECT plot_classification, road_width_category, COUNT(*) FROM project_area_statements GROUP BY 1, 2 ORDER BY 1, 2;"
   ```
3. **Verify Nginx serving updated frontend & API:**
   - Open an existing NMC project → confirm `NMC Plot Development` is selected and historical numbers load.
   - Open an existing Gunthewari project → confirm `Gunthewari Plot Development` is selected, Regular TDR and Slum TDR are both enabled at 50% of NMC.
   - Switch a test/staging project to `NMRDA Plot Development` (`12–15 m`) → confirm Premium FSI = `0.30`, Total TDR = `0.60`, Regular = `0.30`, Slum = `0.30`, save, reload page, and verify persistence.
   - Download PDF and Excel → confirm classification label and road-width category match in both exports.

---

## 4. Rollback Decision Criteria

Initiate rollback immediately if any of the following occur:
- `ds16-api` fails health checks or enters crash-loop in PM2 after reload.
- `GET /api/projects/:id/feasibility` or `PUT /area` returns `500` errors on existing projects.
- Existing historical projects display corrupted classification (`nmrda` inferred where `nmc` or `gunthewari` was expected).
- PDF or Excel export fails with `500`.

---

## 5. Rollback Steps

### A. Code Rollback (Zero-Data-Loss — Recommended First Step)
Because migration `053` is additive and preserves all legacy columns (`is_gunthewari`, `road_width_m`, `paid_fsi_factor`, `tdr_factor`), the previous application version can run on the `053` schema:
```bash
cd /var/www/ds16-new
git checkout <previous-known-good-commit>
cd server && npm ci --omit=dev
cd ../client && npm ci && NODE_OPTIONS="--max-old-space-size=4096" npm run build
pm2 reload ecosystem.config.cjs --update-env
```

### B. Schema Rollback (Only If Required)
If `053` constraints must be reverted without restoring the full DB dump:
```sql
BEGIN;
ALTER TABLE project_area_statements
  DROP CONSTRAINT IF EXISTS project_area_statements_plot_classification_check,
  DROP CONSTRAINT IF EXISTS project_area_statements_road_width_category_check,
  DROP COLUMN IF EXISTS plot_classification,
  DROP COLUMN IF EXISTS road_width_category;
DELETE FROM schema_migrations WHERE version = '053_three_plot_classifications_master_table.sql';
COMMIT;
```
*(Or, only in a catastrophic data-corruption scenario, restore `~/ds16_backups/ds16_pre_deploy_<timestamp>.sql`.)*

---

## 6. Post-Rollback Verification

- Confirm `pm2 status ds16-api` shows `online` with `0` restarts.
- Confirm `curl -fsS http://127.0.0.1:3001/api/health` returns `200`.
- Open a project feasibility tab in the browser and verify `GET /feasibility` and PDF/Excel exports return `200`.
