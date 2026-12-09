# DS16 — Production Repository Footprint Optimization & Sensitive File Audit

**Repository:** `advaitkhangar01/ds16-v1` (Branch: `main`)  
**Production VPS:** `/var/www/ds16-final-version/`  
**Audit Date:** 2026-12-09  
**Verdict:** **CONDITIONAL PASS** (No live secrets were committed to Git history, `.gitignore` rules are hardened, and local build/tests pass; however, `client/.env.production`, `server/.env.production`, and non-application binary artifacts remain tracked in Git and require a separately approved `git rm --cached` cleanup, and several server upload routes still hardcode `server/uploads` rather than `UPLOADS_DIR`).

---

## 1. Repository Size Analysis

### Local vs. VPS Footprint
- **VPS Audit (reported):** Application directory `539 MB` (`client`: `341 MB`, `server`: `140 MB`, `.git`: `48 MB`).
- **Local Workspace Measurement:**
  - `client/`: `220.85 MB` (primarily `client/node_modules/` and `client/dist/`)
  - `server/`: `178.17 MB` (primarily `server/node_modules/`, `server/uploads/`, `server/logs/`)
  - `.git/`: `12.14 MB` (`git count-objects -vH`: `10.46 MiB` packed across 4,528 objects + `1.38 MiB` loose across 70 objects)
  - `docs/`: `1.15 MB`
  - `scripts/`: `0.29 MB`
  - `scratch/`: `0.21 MB`
  - `deploy/`: `0.02 MB`

### Largest Tracked Files in Git
| Tracked Path | Size (KB) | Category |
| :--- | ---: | :--- |
| `MANEWADA_ Commercial_ADVANCE PROPOSEL_(G+9)..24-11-2026.pdf` | 2,438.05 | Development reference / customer proposal PDF |
| `client/public/products/cardiovax_*.jpg/.webp` (4 files) | 1,800.15 | Unused/obsolete template assets (not referenced in code) |
| `client/public/templates/*.jpg` (5 files) | 1,894.70 | Unused/obsolete template assets (not referenced in code) |
| `WhatsApp Image 2026-11-*.jpeg` (8 files) | 1,376.47 | Development reference / chat screenshots |
| `Screenshot 2026-12-08 *.png` (8 files) | 1,216.34 | Historical audit / UI verification screenshots |
| `server/package-lock.json` & `client/package-lock.json` | 523.69 | Essential lockfiles |
| Root `.docx` & `.xlsx` & `.pdf` (remaining 7 files) | ~230.00 | Customer deliverables & development references |

---

## 2. Tracked Non-Application Files (Classification)

Every root-level file, plus non-application tracked directories, was checked against `client/`, `server/`, `scripts/`, `deploy/`, and `docs/`:

| File / Group | Classification | Code / Runtime Dependency |
| :--- | :--- | :--- |
| `DS16_CRM_Portal_User_Manual.docx`, `DS16_CRM_Portal_Software_License_and_Technical_Documentation.docx` | **2. Customer deliverable** | Not imported by app code; official client documentation. |
| `DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf`, `DS16_Feasibility_Report_PLot_No_146__Dabha.pdf`, `SHAUBHAGYA SARITA KALMESHWER  Quick Report.pdf` | **3. Development reference** | Referenced by `docs/feasibility-rebuild/` reconciliation audits; not used at runtime. |
| `( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`, `DS16_Feasibility_Akshay_Gulhane_Dabha.xlsx`, `Sample Financial Viability Asolkar Sir.xlsx`, `MANEWADA_ Commercial_ADVANCE PROPOSEL_(G+9)..24-11-2026.pdf` | **3. Development reference** | Used as benchmark calculation references in `docs/feasibility-rebuild/` and `docs/financial_viability/`. |
| `BRAND_SPECIFICATION.md`, `README.md` | **1. Essential application / project doc** | Core project & brand documentation. |
| `Screenshot 2026-12-08 *.png` (8 files), `WhatsApp Image 2026-11-*.jpeg` (8 files) | **4. Historical audit artifact** | Referenced in `docs/feasibility-rebuild/54_*`–`56_*` audits; not used by app runtime. |
| `baseline_figures_pre_cleanup.json` | **4. Historical audit artifact** | Output of `server/scripts/export_historical_baseline.js` (contains empty `"months": {}` snapshot). |
| `session_summary.md`, `next_session_prompt.md` | **5. Temporary artifact** | Session handoff notes; not used by app or deployment. |
| `scratch/*.js`, `scratch/*.py`, `scratch/*.md` | **5. Temporary artifact** | Ad-hoc diagnostic/inspection scripts; not imported by `server/` or `client/`. |
| `server/scripts/reports/*.pdf` (3 files) | **4. Historical audit artifact** | Generated reconciliation PDFs from `server/scripts/`. |
| `client/public/products/*` (4 files), `client/public/templates/*` (5 files) | **6. Unused or obsolete file requiring approval** | Zero references in `client/src/` or `server/` (`cardiovax_*`, `pharma_*`, `test_wireframe.jpg` — ~3.57 MB). |
| `DS16_CRM_Portal_*.txt`, `eslint_our_files.txt` | **5. Temporary artifact (already untracked)** | Already untracked and ignored by `.gitignore`. |

---

## 3. Production Environment-File Security Findings

Inspected both files in the working tree and across all 3 commits in Git history (`37bbaac`, `d86fcc7`, `5ecaa6b`) without printing secret values:

| File | Tracked? | Git History Findings | Risk & Recommendation |
| :--- | :---: | :--- | :--- |
| `server/.env.production` | **Yes** | All 3 commits contain 13 lines with placeholder values (`DATABASE_URL=your_vps_db_url`, `JWT_SECRET=strong_random_secret`, `ALLOWED_ORIGINS=https://crm.designstudio16.co.in`). No live DB credentials, JWT secrets, API keys, SMTP credentials, or private tokens were found in Git history. | **High operational risk:** Because it is tracked, editing it on the VPS with real credentials risks accidental commit/push or merge conflicts. Untrack via `git rm --cached` (or rename to `server/.env.production.example`). |
| `client/.env.production` | **Yes** | All 3 commits contain 1 line (`VITE_API_URL=/api`). No secrets present. | **Medium consistency risk:** Untrack via `git rm --cached` (or rename to `client/.env.production.example`). |

### Credential-Rotation Recommendation
- **Git history exposure:** None detected in `client/.env.production` or `server/.env.production` across `37bbaac`, `d86fcc7`, and `5ecaa6b`.
- **VPS defense-in-depth:** Verify on the VPS whether `server/.env.production` was ever edited locally with live credentials. Keep all live `DATABASE_URL` and `JWT_SECRET` values exclusively in untracked `server/.env` (chmod `600`). If any live secret was ever stored in a file committed or copied outside `.env`, rotate `JWT_SECRET` and the PostgreSQL user password immediately.

---

## 4. Recommended Files to Remove from Git Tracking (`git rm --cached`)

> **Important:** Do not execute until explicitly approved. `git rm --cached` removes files from the Git index while preserving them on disk.

1. **Production env files:**
   - `client/.env.production`
   - `server/.env.production`
2. **Root-level ad-hoc screenshots & WhatsApp images (16 files, ~2.59 MB):**
   - `Screenshot 2026-12-08 213227.png` through `Screenshot 2026-12-08 213614.png`
   - `WhatsApp Image 2026-11-26 at 11.48.40 PM.jpeg` through `WhatsApp Image 2026-11-27 at 12.02.20 AM.jpeg`
3. **Temporary / handoff / baseline files:**
   - `baseline_figures_pre_cleanup.json`
   - `session_summary.md`
   - `next_session_prompt.md`
   - `scratch/` (all ad-hoc scripts)
4. **Unused template images in `client/public/` (only after confirming not needed):**
   - `client/public/products/`
   - `client/public/templates/`

---

## 5. Files Requiring Archival

Before untracking from Git, archive the following outside the active repository (e.g., Google Drive / client handover archive or `/var/lib/ds16/archive/`):
- **Customer deliverables:** `DS16_CRM_Portal_User_Manual.docx`, `DS16_CRM_Portal_Software_License_and_Technical_Documentation.docx`
- **Reference feasibility workbooks & PDFs:** `( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`, `DS16_Feasibility_Akshay_Gulhane_Dabha.xlsx`, `Sample Financial Viability Asolkar Sir.xlsx`, `MANEWADA_ Commercial_ADVANCE PROPOSEL_(G+9)..24-11-2026.pdf`, `DS16_Feasibility_Report_Akshay_Gulhane_Dabha.pdf`, `DS16_Feasibility_Report_PLot_No_146__Dabha.pdf`, `SHAUBHAGYA SARITA KALMESHWER  Quick Report.pdf`
- **Audit screenshots & generated reports:** `Screenshot 2026-12-08 *.png`, `WhatsApp Image 2026-11-*.jpeg`, `server/scripts/reports/*.pdf`

---

## 6. Persistent Data Protection Assessment

- **`server/uploads/`:** Currently ignored by `.gitignore` (`server/uploads/*`), backed up before deploy by `deploy.sh` (`tar -czf` to `${HOME}/ds16_backups`), and symlinked in `deploy/build.sh` (`ln -sfn "$UPLOADS_SOURCE" "${RELEASE_DIR}/server/uploads"`).
- **Backups:** `deploy.sh` writes to `${HOME}/ds16_backups`, `scripts/deploy-common.sh` uses `/var/www/ds16-backups`, whereas `scripts/backup_db.sh` writes to `$PROJECT_ROOT/backups` (inside the repo).
- **Suitability of `/var/lib/ds16/` for future persistent uploads & generated reports:**
  - `/var/lib/ds16/` (e.g., `/var/lib/ds16/uploads` and `/var/lib/ds16/reports`) is an **ideal FHS-compliant location** completely decoupled from `/var/www/ds16-final-version/` deployments.
  - **Code prerequisite before migrating:** `server/index.js` and `deploy/ecosystem.blue-green.config.js` already support `process.env.UPLOADS_DIR`, **but** `server/routes/documents.js`, `server/routes/accounting.js`, `server/routes/finances.js`, `server/routes/projects.js`, and `server/routes/timeline.js` still hardcode `path.join(__dirname, '..', 'uploads', ...)`, and `scripts/nginx_ds16.conf` hardcodes `alias /var/www/ds16-final-version/server/uploads/;`. Until those are unified to `UPLOADS_DIR`, moving `server/uploads/` requires a symlink at `server/uploads -> /var/lib/ds16/uploads`.

---

## 7. Untracked VPS File Findings

| VPS Item | Purpose & Origin | Expected Only on VPS? | Recommended Action |
| :--- | :--- | :---: | :--- |
| `backups/` | Created inside repo root by `scripts/backup_db.sh` (`BACKUP_DIR="$PROJECT_ROOT/backups"`). | Yes (runtime DB dumps) | Keep on VPS; added `backups/` to `.gitignore`. Long-term, point `backup_db.sh` to `/var/backups/ds16` or `~/ds16_backups`. |
| `server/swap_fix.js` | Not present in Git (`0` references in codebase). Ad-hoc hotfix/diagnostic script created directly on VPS. | Yes (temporary VPS script) | Inspect contents on VPS; archive or remove manually only after confirming it is no longer needed. |
| `ssh` | Stray untracked file/directory in `/var/www/ds16-final-version/` (likely an SSH key or `.ssh` config artifact). | Yes (should not be in web root) | **Never commit.** Inspect on VPS; if it contains private keys, move to `~/.ssh/` with `chmod 600` outside `/var/www/`. |
| Modified `client/package-lock.json` | Modified on VPS when `npm install` (instead of `npm ci`) or a different npm version ran during deploy. | VPS-local drift | Do not revert blindly on VPS; verify `git diff client/package-lock.json` on VPS and standardize deployments on `npm ci`. |

---

## 8. `.gitignore` Changes Applied & Proposed

In addition to the comprehensive `.gitignore` update in [DS16_GITIGNORE_AUDIT_REPORT.md](file:///d:/Freelance/ds16-v1/docs/DS16_GITIGNORE_AUDIT_REPORT.md), the following rules were added to `.gitignore`:
- `backups/` (prevents `scripts/backup_db.sh` output from appearing as untracked or being committed)
- `id_rsa*`, `id_ed25519*`, `*.ppk` (protects against accidental commit of SSH private keys)
- `.env.*` with explicit template exceptions (`!.env.example`, `!client/.env.example`, `!server/.env.example`, `!server/.env.test.example`)

Validated via `git check-ignore -v`:
- `backups/ds16.sql` → `.gitignore:110:backups/`
- `id_rsa` → `.gitignore:39:id_rsa*`
- `id_ed25519.pub` → `.gitignore:40:id_ed25519*`

---

## 9. Local Build & Test Results

- **Frontend Production Build (`client`):** `npm run build` (`vite build`) — **PASSED** (`2975 modules transformed`, built in `18.21s`).
- **Backend Unit Tests (`server`):** `npm test -- tests/uploadsSecurity.test.js tests/feasibilityCalculationsParity.test.js` — **PASSED** (`2 passed, 2 total` suites; `14 passed, 14 total` tests in `17.093s`).
- **Git Status (`git status --short`):** ` M .gitignore` (plus this new audit report).

---

## 10. Exact Proposed Git Commands for Separately Approved Cleanup

> **DO NOT RUN without explicit approval.** After archiving the files in Section 5, run the following non-destructive index-only commands (local files remain intact on disk; Git history is not rewritten):

```bash
# 1. Stop tracking production environment files
git rm --cached client/.env.production server/.env.production

# 2. Stop tracking root-level screenshots, WhatsApp images, and temporary handoff files
git rm --cached \
  "Screenshot 2026-12-08 213227.png" \
  "Screenshot 2026-12-08 213303.png" \
  "Screenshot 2026-12-08 213315.png" \
  "Screenshot 2026-12-08 213503.png" \
  "Screenshot 2026-12-08 213528.png" \
  "Screenshot 2026-12-08 213547.png" \
  "Screenshot 2026-12-08 213557.png" \
  "Screenshot 2026-12-08 213614.png" \
  "WhatsApp Image 2026-11-26 at 11.48.40 PM.jpeg" \
  "WhatsApp Image 2026-11-26 at 11.50.15 PM.jpeg" \
  "WhatsApp Image 2026-11-26 at 11.51.28 PM.jpeg" \
  "WhatsApp Image 2026-11-26 at 11.57.55 PM.jpeg" \
  "WhatsApp Image 2026-11-27 at 12.01.38 AM (1).jpeg" \
  "WhatsApp Image 2026-11-27 at 12.01.38 AM.jpeg" \
  "WhatsApp Image 2026-11-27 at 12.02.20 AM (1).jpeg" \
  "WhatsApp Image 2026-11-27 at 12.02.20 AM.jpeg" \
  baseline_figures_pre_cleanup.json \
  session_summary.md \
  next_session_prompt.md

# 3. Stop tracking ad-hoc scratch scripts (optional, if approved)
git rm -r --cached scratch/

# 4. Stop tracking unused template assets in client/public (optional, if approved)
git rm -r --cached client/public/products/ client/public/templates/
```
