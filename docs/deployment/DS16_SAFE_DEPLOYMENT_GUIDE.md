# DS16 — Zero-Downtime Deployment, Automatic ZIP Backup & Rollback Guide

**Target Production Path:** `/var/www/ds16-new/`  
**Backup Directory:** `/var/www/ds16-backups/` (mode `700`, ZIPs mode `600`)  
**Staging Directory:** `/var/www/ds16-staging/`  
**PM2 Process:** `ds16-api` (port `3001`)  

---

## 1. Deployment Architecture

Every deployment via `scripts/deploy-safe.sh` follows a strict **backup-first, staged, rollback-capable** pipeline:

1. **Concurrent Lock (`flock`):** Prevents overlapping deployments via `/var/www/ds16-backups/.deploy.lock`.
2. **Pre-Deployment Validation:** Verifies clean Git working tree (aborts on uncommitted local changes) and runs read-only baseline health checks (`scripts/health-check.sh`).
3. **Pre-Deployment ZIP Backup:** Runs `scripts/backup-production.sh` and `scripts/verify-backup.sh` **before** any staging or production file modification.
4. **Isolated Staging (`/var/www/ds16-staging/`):** Extracts the exact approved `<commit-sha>` via `git archive`, installs server production dependencies (`npm ci --omit=dev`), builds the React/Vite bundle (`npm ci && npm run build`), and validates `dist/index.html` and `node --check`.
5. **Database Migration Safety Gate:** Inspects pending `.sql` migrations (not yet in `schema_migrations`) and **aborts** if any destructive SQL (`DROP TABLE`, `TRUNCATE`, `DROP COLUMN`, `DELETE FROM`) is detected. Safe additive migrations run via `server/utils/migrator.js`.
6. **Activation & Frontend Switch:** Preserves `client/dist.prev`, switches `client/dist` atomically, updates code to `<commit-sha>` (preserving `server/.env` and `server/uploads/`), and reloads PM2.
7. **Post-Deployment Health Verification:** Verifies `/api/health/live`, `/api/health/ready`, `/api/projects` (non-5xx), PM2 online workers, Nginx `nginx -t`, frontend HTML HTTP 200, and `/assets/*` reachability.
8. **Automatic Rollback:** If activation or post-deployment health verification fails, `scripts/rollback.sh` automatically restores the previous code and `client/dist` from the verified pre-deploy ZIP (never touching PostgreSQL data or `.env`/`uploads`).

---

## 2. Scripts & Configuration Created

| File | Purpose |
|---|---|
| `ecosystem.config.cjs` | PM2 cluster config (`exec_mode: 'cluster'`, `instances: 2`, `wait_ready: true`, `kill_timeout: 16000`) |
| `scripts/deploy-common.sh` | Strict-mode (`set -Eeuo pipefail`) helpers, secret-safe `.env` DB parser, PM2 cluster inspector |
| `scripts/backup-production.sh` | Creates timestamped `ds16_backup_YYYY-MM-DD_HH-MM-SS.zip` (`chmod 600`) with `pg_dump`, code, `dist`, manifests, `.env`, `uploads`, Nginx/PM2 metadata |
| `scripts/verify-backup.sh` | Verifies ZIP integrity, non-empty `database/ds16_dump.sql`, `metadata/manifest.json`, and SHA-256 sidecar |
| `scripts/list-backups.sh` | Lists backups with timestamp, byte size, SHA-256 checksum, and `VERIFIED`/`CORRUPT` status |
| `scripts/health-check.sh` | Read-only backend, PM2, Nginx, frontend HTML/asset, and `/api/projects` smoke checks |
| `scripts/rollback.sh` | Restores code & `client/dist` from a verified backup ZIP; preserves `.env`, `uploads`, and DB |
| `scripts/deploy-safe.sh` | Main orchestrator supporting `--dry-run`, `--backup-only`, `--deploy <sha>`, `--health-check`, `--list-backups`, `--rollback <zip>` |

---

## 3. Backup Contents & Administrator Download

Each `/var/www/ds16-backups/ds16_backup_YYYY-MM-DD_HH-MM-SS.zip` contains:
- `server/` (source, `package.json`, `package-lock.json`, `db/migrations/`, `uploads/`, `.env`)
- `client/` (source, `package.json`, `package-lock.json`, `dist/`)
- `scripts/` and `ecosystem.config.cjs`
- `database/ds16_dump.sql` (full PostgreSQL schema & data via `pg_dump --no-owner --no-privileges`)
- `infra/` (active Nginx config & `pm2 jlist` snapshot)
- `metadata/manifest.json` & `metadata/git_info.txt`

**Security:** `/var/www/ds16-backups/` is mode `700` and backup ZIPs are mode `600`. **Never** expose `/var/www/ds16-backups/` in Nginx.

**Administrator Download (SSH/SFTP only):**
```bash
# List verified backups and SHA-256 checksums on VPS:
/var/www/ds16-new/scripts/deploy-safe.sh --list-backups

# Download securely from administrator workstation:
scp admin@<vps-host>:/var/www/ds16-backups/ds16_backup_YYYY-MM-DD_HH-MM-SS.zip ./
scp admin@<vps-host>:/var/www/ds16-backups/ds16_backup_YYYY-MM-DD_HH-MM-SS.zip.sha256 ./
sha256sum -c ds16_backup_YYYY-MM-DD_HH-MM-SS.zip.sha256
```

---

## 4. Deployment, Health-Check & Rollback Commands

```bash
# 1. Dry-run (read-only inspection)
/var/www/ds16-new/scripts/deploy-safe.sh --dry-run

# 2. Read-only health check
/var/www/ds16-new/scripts/deploy-safe.sh --health-check

# 3. Backup-only
/var/www/ds16-new/scripts/deploy-safe.sh --backup-only

# 4. List available backups
/var/www/ds16-new/scripts/deploy-safe.sh --list-backups

# 5. Deploy an approved Git commit SHA
/var/www/ds16-new/scripts/deploy-safe.sh --deploy <commit-sha>

# 6. Manual rollback to a verified backup ZIP (code + frontend only; DB untouched)
/var/www/ds16-new/scripts/deploy-safe.sh --rollback ds16_backup_YYYY-MM-DD_HH-MM-SS.zip
```

### Database Recovery (Separate Approved Operation Only)
Code rollback **never** overwrites PostgreSQL. If a separate database restore is explicitly approved:
```bash
unzip -p /var/www/ds16-backups/ds16_backup_YYYY-MM-DD_HH-MM-SS.zip database/ds16_dump.sql > /tmp/restore.sql
# Review /tmp/restore.sql before restoring into a target recovery database
```

---

## 5. PM2 Configuration & Zero-Downtime Assessment

- **Application Support (Verified in `server/index.js`):**
  - `server/index.js` implements `/api/health/live`, `/api/health/ready` (checking PostgreSQL `SELECT 1` + `uploads` storage), `process.send('ready')`, advisory-locked schedulers, and `SIGTERM`/`SIGINT` graceful shutdown (`httpServer.close` + `pool.end()`).
  - **Genuine zero-downtime `pm2 reload` IS technically supported by the application**, **provided** PM2 runs `ds16-api` in `cluster` mode with `instances >= 2` and `wait_ready: true` (as configured in `ecosystem.config.cjs`).
- **Production Audit Limitation:**
  - SSH access to the live VPS is not configured on this local Windows workstation. Before the first production deployment, run `/var/www/ds16-new/scripts/deploy-safe.sh --dry-run` on the VPS to verify whether `ds16-api` is currently in `fork_mode` (1 instance) or `cluster_mode` (`>= 2` instances).
  - If `ds16-api` is in `fork_mode`, `deploy-safe.sh` will explicitly warn that zero-downtime rolling reload is not available in fork mode and will perform a safe `pm2 restart`, or you can switch to `pm2 start ecosystem.config.cjs` (with explicit approval).

---

## 6. Sandbox Verification Evidence

Tested end-to-end in an isolated WSL Ubuntu sandbox (`/tmp/ds16-deploy-sandbox`, zero production impact):
- `bash -n scripts/*.sh`: Syntax check passed for all 7 scripts.
- `--dry-run`, `--health-check`, `--backup-only`, `--list-backups`: Passed; verified ZIP (`15,838 bytes`, SHA-256 `4eac5e26125c77fb847b5e70241d5d578b1fa392607f814d9b593002540cb199`).
- `--deploy <v2-sha>`: Passed; pre-deploy backup created & verified before staging, `server/.env` and `server/uploads/drawing.dwg` preserved, post-deploy health check passed.
- `--deploy <v3-unsafe-migration>`: Rejected at Step 4 (`Destructive SQL detected in pending migration! Aborting deployment.`) before touching live code.
- `--rollback <v1-zip>`: Verified archive, restored `v1` code & `client/dist`, preserved `.env` and `uploads/`, passed post-rollback health check.
- Secret scan on all logs in `DS16_LOG_DIR`: Zero secrets leaked.
