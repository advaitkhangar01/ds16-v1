# Production Architecture Audit — DS16 CRM

## 1. Verified Production Environment (from `srv1275700` / `72.62.248.100`)

| Component | Observed Value |
|---|---|
| OS | Ubuntu 24.04.3 LTS (`6.8.0-147-generic x86_64`) |
| CPU | 2 vCPU (`AMD EPYC 9354P`) |
| Memory | 7.8 GiB total, ~7.0 GiB available, 0 B swap |
| Disk (`/`) | 96 GB total, 10 GB used (11%), 86 GB available |
| Node.js | `20.20.2` (`/usr/bin/node`) |
| PM2 | `6.0.14` |
| Active DS16 PM2 Process | `ds16-final` (id `0`), `fork` mode, `script: /var/www/ds16-final-version/server/index.js`, `PORT=3002`, 21 restarts, ~107.1 MB RSS |
| Co-located App | `reachx` (id `1`, Next.js on port `3003`, `reachx.world`) — **must remain untouched** |
| Database | PostgreSQL on `127.0.0.1:5432` (1 active, 1 idle connection at inspection) |
| Nginx | Reverse proxy on `:80` / `:443` (`crm.designstudio16.co.in` → `http://localhost:3002`) |

## 2. Key Architectural Findings & Risks Identified

1. **PM2 / Ecosystem Mismatch:**
   - Live PM2 runs `ds16-final` in `fork` mode on port `3002`.
   - The legacy `server/ecosystem.config.js` defined `ds16-api` on port `3001` with `instances: 'max'` and `exec_mode: 'cluster'`. Running `pm2 reload server/ecosystem.config.js` would have started a mismatched cluster on the wrong port.
   - **Resolution:** Reconciled `server/ecosystem.config.js` to safe `fork` defaults (`ds16-final`, port `3002`, `wait_ready: true`, `kill_timeout: 15000`) and added `deploy/ecosystem.blue-green.config.js` for explicit `ds16-blue` (`3002`) and `ds16-green` (`3004`).

2. **Scheduler Duplication & Cluster Blocker:**
   - `autoCheckoutPendingRecords` was scheduled in both `server/index.js` (startup + hourly) and `server/utils/scheduler.js` (startup + midnight IST).
   - `NODE_APP_INSTANCE === '0'` did not protect against simultaneous Blue + Green execution during deployment cutover.
   - **Resolution:** Centralized scheduling in `server/utils/scheduler.js` and wrapped every job with session-scoped PostgreSQL advisory locks (`pg_try_advisory_lock`).

3. **Express Serving Static Frontend:**
   - Previously, Node/Express served `client/dist` via `express.static` without Nginx-level `immutable` caching or direct static offloading.
   - **Resolution:** Designed `deploy/nginx/crm.designstudio16.co.in.conf` to serve `client/dist` directly from Nginx with 1-year `immutable` caching on `/assets/` and `no-cache` on `index.html`.

4. **Frontend Bundle Monolith (`export_tools`):**
   - `jspdf`, `html2canvas`, and `xlsx` were bundled into a single `878.67 kB` (`272.43 kB` gzip) chunk and statically imported on multiple pages.
   - **Resolution:** Split into separate chunks (`pdf_tools`, `canvas_tools`, `excel_tools`) and converted static imports to dynamic `import()` on export actions.

5. **Production Working Tree Hygiene:**
   - Prod `/var/www/ds16-final-version` had modified `client/package-lock.json` and untracked `backups/`, `server/swap_fix.js`, and `ssh`.
   - **Resolution:** Immutable release directories (`/var/www/ds16-releases/release-*`) isolate builds from the live working tree.
