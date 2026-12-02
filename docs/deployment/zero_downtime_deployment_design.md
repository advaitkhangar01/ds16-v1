# Zero-Downtime Blue-Green Deployment Design — DS16

## 1. Architecture Overview

Traffic enters Nginx (`crm.designstudio16.co.in:443`) and proxies `/api/` and `/uploads/` to `upstream ds16_backend`, which includes `/etc/nginx/conf.d/ds16-upstream.inc`. Static frontend files are served directly by Nginx from `/var/www/ds16-releases/release-current/client/dist`.

```
Client Browser
   │
   ▼
Nginx (:443 TLS)
   ├── /assets/*        ──► /var/www/ds16-releases/release-current/client/dist/assets/* (1y immutable)
   ├── /index.html, /   ──► /var/www/ds16-releases/release-current/client/dist/index.html (no-cache)
   ├── /api/*           ──► upstream ds16_backend (127.0.0.1:3002 OR 127.0.0.1:3004)
   └── /uploads/*       ──► upstream ds16_backend (authenticated Express route)
```

Both Blue (`ds16-blue`, port `3002`) and Green (`ds16-green`, port `3004`) share:
- The same PostgreSQL database (`DATABASE_URL`)
- The same JWT secret (`JWT_SECRET`) and environment (`/var/www/ds16-shared/shared-config/server.env`)
- The same uploads directory (`/var/www/ds16-shared/uploads` symlinked into each release's `server/uploads`)

## 2. Directory Layout on VPS

```
/var/www/ds16-releases/
  ├── release-20261201_223000-970ed73/
  ├── release-current  -> symlink to active release
  ├── release-previous -> symlink to last known-good release
  └── release-new      -> symlink to newly built release

/var/www/ds16-shared/
  ├── uploads/         -> persistent uploaded files
  └── shared-config/
        └── server.env -> production environment variables
```

## 3. Release Lifecycle (`deploy/deploy-blue-green.sh`)

1. **Deployment Lock (`flock`):** Prevents concurrent deployments via `/tmp/ds16-deploy.lock`.
2. **Preflight & Backup (`deploy/preflight.sh`):** Verifies Git branch, commit, required env vars, disk (`>= 2 GB`), RAM (`>= 512 MB`), `nginx -t`, uploads R/W access, PostgreSQL connectivity, and takes a verified `pg_dump` backup (`>= 1 KB`).
3. **Immutable Build (`deploy/build.sh`):** Uses `git archive` to extract the target commit into a new release directory, symlinks shared `.env` and `uploads`, runs `npm ci --omit=dev`, `node --check`, and `npm run build` for the Vite client.
4. **Start Standby Instance:** Starts the standby PM2 app (`ds16-green` on `3004` if Blue is active, or vice versa) via `deploy/ecosystem.blue-green.config.js`.
5. **Health Gate (`deploy/health-check.sh`):** Requires **5 consecutive** HTTP 200 responses from both `/api/health/live` and `/api/health/ready` before traffic is touched.
6. **Atomic Traffic Switch (`deploy/switch-traffic.sh`):** Updates `/etc/nginx/conf.d/ds16-upstream.inc`, updates `release-current` / `release-previous` symlinks, validates with `sudo nginx -t`, and runs `sudo systemctl reload nginx` (graceful reload preserving in-flight connections). Automatic rollback triggers if `nginx -t` or switch fails.
7. **Observation & Retirement (`deploy/cleanup-releases.sh`):** Keeps the previous instance running during the rollback window; once verified stable, gracefully stops the old PM2 process (`SIGTERM` with 15s `kill_timeout`) and prunes releases older than `KEEP_RELEASES=5` while never deleting `release-current` or `release-previous`.
