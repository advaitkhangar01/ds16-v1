# DS16 — Comprehensive `.gitignore` Audit & Update Report

**Repository:** `D:\Freelance\ds16-v1`  
**Branch:** `main`  
**Audit Date:** 2026-12-09  
**Verdict:** **CONDITIONAL PASS** (`.gitignore` is updated and validated; two already-tracked `.env.production` files remain in Git index and require explicit approval to untrack via `git rm --cached`).

---

## 1. Repository & Technology Stack Inspected

| Area | Directory / Files | Frameworks, Tools & Purpose |
| :--- | :--- | :--- |
| **Frontend** | `client/` | React 19, Vite 5 (`outDir: 'dist'`), Tailwind CSS 3, PostCSS, ESLint 9, npm (`client/package-lock.json`), `client/.gitignore` |
| **Backend** | `server/` | Node.js (CommonJS), Express 5, PostgreSQL (`pg`), `dotenv`, `multer`, `pdfkit`, `exceljs`, `nodemon`, npm (`server/package-lock.json`) |
| **Database & Migrations** | `server/db/`, `server/db/migrations/` (including `down/`), `scripts/*.sql` | Custom migrator (`server/utils/migrator.js`), `schema.sql`, `seed.js`, `seed.sql` |
| **Testing** | `server/tests/` | Jest 30, Supertest 7, Vitest 4 |
| **Shared** | `shared/` | `plotClassificationMaster.json` |
| **Deployment & Ops** | `deploy/`, `scripts/`, `ecosystem.config.cjs`, `deploy.sh` | PM2 cluster config, Nginx configs, blue-green & backup shell scripts |
| **Documentation** | `docs/`, root `*.md` | `docs/feasibility-rebuild/*.md`, `README.md`, `BRAND_SPECIFICATION.md` |
| **Scratch / Runtime** | `scratch/`, `server/logs/`, `server/uploads/`, `server/scripts/reports/` | Ad-hoc scripts, PM2 stdout/stderr logs, Multer uploads, generated PDF/TXT reports |

---

## 2. Previous `.gitignore` Issues

1. **Overly broad `*.txt` and `*.csv` rules:** `*.txt` ignored all `.txt` files repository-wide, including the tracked `server/logs/README.txt` placeholder and documentation files.
2. **Incomplete environment rules:** `.env.*` was only scoped to `server/.env.*` rather than repository-wide, leaving `client/.env.*` unprotected if local overrides were created.
3. **Missing template exceptions:** `server/.env.example` was flagged as tracked-and-ignored because only `!server/.env.test.example` was exempted.
4. **Missing private key & certificate patterns:** No rules existed for `*.pem`, `*.key`, `*.crt`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore`, or `*.secrets`.
5. **Missing build, cache, and test coverage rules:** Missing `dist-ssr/`, `out/`, `.vite/`, `*.tsbuildinfo`, `.eslintcache`, `.parcel-cache/`, `.turbo/`, `.next/`, `.nuxt/`, `.swc/`, `coverage/`, `.nyc_output/`, `*.lcov`, `junit.xml`, `playwright-report/`, `test-results/`, `.playwright/`, `cypress/videos/`, `cypress/screenshots/`.
6. **Missing runtime/PID & OS/IDE rules:** Missing `*.pid`, `*.seed`, `*.pid.lock`, `pnpm-debug.log*`, `lerna-debug.log*`, `Thumbs.db`, `ehthumbs.db`, `Desktop.ini`, `*~`, `*.orig`, `*.rej`.
7. **Overly strict `.vscode/` ignore:** Ignored the entire `.vscode/` directory instead of `.vscode/*` with exceptions for shared `settings.json`, `extensions.json`, `tasks.json`, and `launch.json`.
8. **Parent-directory ignore blocking exception:** `logs/` previously prevented `!server/logs/README.txt` from being un-ignored because Git does not descend into an ignored directory to evaluate negations.

---

## 3. `.gitignore` Changes Summary

### Existing Rules Preserved
- `node_modules/`, `jspm_packages/`
- `dist/`, `build/`, `bin/`, `obj/`
- `.env`, `.env.local`, `.env.development.local`, `.env.test.local`, `.env.production.local`, `!server/.env.test.example`
- `*.log`, `npm-debug.log*`, `yarn-debug.log*`, `yarn-error.log*`
- `.idea/`, `*.suo`, `*.ntvs*`, `*.njsproj`, `*.sln`, `*.sw?`, `.DS_Store`
- `.cache/`, `.temp/`, `.tmp/`
- `server/uploads/` (updated to `server/uploads/*` with `!server/uploads/.gitkeep`)

### New Rules Added
- **Environment & Secrets:** `.env.*` globally with explicit exceptions (`!.env.example`, `!.env.sample`, `!.env.template`, `!.env.*.example`, `!client/.env.example`, `!server/.env.example`, `!server/.env.test.example`), plus `*.pem`, `*.key`, `*.crt`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore`, `*.secrets`.
- **Build Output:** `dist-ssr/`, `out/`, `.vite/`, `*.tsbuildinfo`.
- **Runtime & Logs:** `logs/*`, `server/logs/*`, `!server/logs/README.txt`, `pnpm-debug.log*`, `lerna-debug.log*`, `*.pid`, `*.seed`, `*.pid.lock`.
- **Caches:** `.eslintcache`, `.parcel-cache/`, `.turbo/`, `.next/`, `.nuxt/`, `.swc/`.
- **Testing & Coverage:** `coverage/`, `.nyc_output/`, `*.lcov`, `junit.xml`, `playwright-report/`, `test-results/`, `.playwright/`, `cypress/videos/`, `cypress/screenshots/`.
- **Database & Local Data:** `*.db`, `*.sqlite`, `*.sqlite3`, `*.db-shm`, `*.db-wal`, `*.dump`, `*.sql.gz`, `*.bak`, `*.backup`.
- **IDE & OS:** `.vscode/*` with exceptions for `settings.json`, `extensions.json`, `tasks.json`, `launch.json`; `*~`, `*.orig`, `*.rej`, `Thumbs.db`, `ehthumbs.db`, `Desktop.ini`.
- **Targeted Generated Reports (replacing global `*.txt`):** `eslint_our_files.txt`, `scratch/*.txt`, `scratch/*.log`, `server/scripts/reports/*.txt`, `DS16_CRM_Portal_Software_License_and_Technical_Documentation.txt`, `DS16_CRM_Portal_User_Manual.txt`.

---

## 4. Critical Git Tracking Checks

Running `git ls-files -c -i --exclude-standard` after updating `.gitignore` identified **2 tracked files** that match the new ignore rules:

| Tracked File | Matching Rule | Why Currently Tracked | Safe to Untrack? | Required Git Action (Requires Approval) |
| :--- | :--- | :--- | :--- | :--- |
| `client/.env.production` | `.gitignore:15:.env.*` | Committed to provide `VITE_API_URL=/api` for production builds. | Yes (or rename to `client/.env.production.example`). | `git rm --cached client/.env.production` |
| `server/.env.production` | `.gitignore:15:.env.*` | Committed as a production environment template. | Yes (or rename to `server/.env.production.example`). | `git rm --cached server/.env.production` |

> **Resolved:** `server/.env.example` and `server/logs/README.txt` were previously flagged by `git ls-files -c -i --exclude-standard`, and are now cleanly exempted.

### Potential Secrets Requiring Attention
- **`server/.env.production` (tracked):** Inspected directly; it currently contains placeholder values (`DATABASE_URL=your_vps_db_url`, `JWT_SECRET=strong_random_secret`, `ALLOWED_ORIGINS=https://crm.designstudio16.co.in`), not live credentials. However, keeping `.env.production` tracked creates a high risk of accidentally committing real production secrets during deployment updates. Ignoring it in `.gitignore` does **not** untrack it or remove it from Git history.
- **`client/.env.production` (tracked):** Contains `VITE_API_URL=/api` (no secrets), but should be untracked or renamed to `.env.production.example` for consistency.

---

## 5. Validation Commands & Actual Results

1. **`git status --short`**
   - Result: ` M .gitignore` (no unintended modifications or untracked files surfaced).
2. **`git ls-files -c -i --exclude-standard`**
   - Result:
     - `client/.env.production`
     - `server/.env.production`
3. **`git check-ignore -v` (should be ignored)**
   - `client/node_modules/foo` → `client/.gitignore:10:node_modules`
   - `server/node_modules/foo` → `.gitignore:8:node_modules/`
   - `client/.env` → `.gitignore:14:.env`
   - `server/.env` → `.gitignore:14:.env`
   - `server/.env.test` → `.gitignore:15:.env.*`
   - `client/dist/index.html` → `client/.gitignore:11:dist`
   - `client/.vite/deps` → `.gitignore:49:.vite/`
   - `server/logs/out-0.log` → `.gitignore:58:*.log`
   - `logs/app.log` → `.gitignore:58:*.log`
   - `server/uploads/test.pdf` → `.gitignore:134:server/uploads/*`
   - `coverage/lcov.info` → `.gitignore:84:coverage/`
   - `.eslintcache` → `.gitignore:72:.eslintcache`
   - `server/local.db` → `.gitignore:98:*.db`
   - `server/key.pem` → `.gitignore:31:*.pem`
   - `.vscode/local.json` → `.gitignore:111:.vscode/*`
   - `Thumbs.db` → `.gitignore:126:Thumbs.db`
4. **`git check-ignore -v` (must NOT be ignored)**
   - Checked: `client/package.json`, `client/package-lock.json`, `server/package.json`, `server/package-lock.json`, `client/src/App.jsx`, `server/index.js`, `server/db/migrations/001_initial.sql`, `server/db/schema.sql`, `server/db/seed.js`, `server/.env.example`, `server/.env.test.example`, `client/.env.example`, `server/logs/README.txt`, `ecosystem.config.cjs`, `deploy.sh`, `deploy/nginx`, `scripts/nginx_ds16.conf`, `shared/plotClassificationMaster.json`, `client/vite.config.js`, `server/tests/health.test.js`, `.vscode/settings.json`.
   - Result: Exit code `1` (none of these files are ignored).
5. **`git status --ignored --short`**
   - Verified all local `.env`, `.env.test`, `node_modules/`, `client/dist/`, `server/logs/*.log`, `server/uploads/`, `eslint_our_files.txt`, `scratch/*.log`, `scratch/*.txt`, `server/scripts/reports/*.txt`, and root `.txt` exports remain ignored.

---

## 6. Recommendations Requiring Approval

1. **Untrack `.env.production` files:** Run `git rm --cached client/.env.production server/.env.production` (or rename them to `*.env.production.example` first) so production environment files cannot accidentally leak secrets in future commits.
2. **Optional repository cleanup (separate task):** Root-level ad-hoc screenshots (`Screenshot 2026-12-08 *.png`), WhatsApp images (`WhatsApp Image *.jpeg`), feasibility PDFs/XLSX/DOCX, and `scratch/*.js` scripts are currently committed in Git. Consider reviewing whether these belong in Git or should be archived/untracked in a dedicated cleanup.
