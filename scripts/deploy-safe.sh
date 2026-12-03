#!/usr/bin/env bash
# scripts/deploy-safe.sh
# DS16 Backup-First, Staged, Zero-Downtime Deployment & Automatic Rollback Orchestrator.

set -Eeuo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=deploy-common.sh
source "${SCRIPT_DIR}/deploy-common.sh"

usage() {
  cat <<EOF
Usage: $(basename "$0") <mode>

Modes:
  --dry-run                  Show all planned operations without modifying production
  --backup-only              Create and verify a complete ZIP backup without deploying
  --deploy <commit-sha>      Deploy the exact approved Git commit after backup & validation
  --health-check             Run read-only pre/post-deployment health checks
  --list-backups             List available verified backups in ${DS16_BACKUP_DIR}
  --rollback <backup-name>   Roll back code & frontend build to a verified backup ZIP
EOF
}

MODE=""
ARG_VALUE=""
case "${1:-}" in
  --dry-run)       MODE="dry-run" ;;
  --backup-only)   MODE="backup-only" ;;
  --deploy)        MODE="deploy"; ARG_VALUE="${2:-}" ;;
  --health-check)  MODE="health-check" ;;
  --list-backups)  MODE="list-backups" ;;
  --rollback)      MODE="rollback"; ARG_VALUE="${2:-}" ;;
  -h|--help|"")    usage; exit 0 ;;
  *)               log_error "Unknown option: $1"; usage; exit 1 ;;
esac

if [[ "$MODE" == "list-backups" ]]; then
  exec "${SCRIPT_DIR}/list-backups.sh"
fi

if [[ "$MODE" == "health-check" ]]; then
  exec "${SCRIPT_DIR}/health-check.sh"
fi

if [[ "$MODE" == "rollback" ]]; then
  if [[ -z "$ARG_VALUE" ]]; then
    log_error "--rollback requires <backup-name>"
    exit 1
  fi
  exec "${SCRIPT_DIR}/rollback.sh" "$ARG_VALUE"
fi

init_logging "$MODE"

# Concurrent deployment lock
mkdir -p "$DS16_BACKUP_DIR"
exec 9>"$DS16_LOCK_FILE"
if command -v flock >/dev/null 2>&1; then
  if ! flock -n 9; then
    log_error "Another DS16 deployment is currently in progress (lock: ${DS16_LOCK_FILE})."
    exit 1
  fi
fi

if [[ "$MODE" == "backup-only" ]]; then
  exec "${SCRIPT_DIR}/backup-production.sh"
fi

if [[ "$MODE" == "dry-run" ]]; then
  log_step "DS16 Deployment Dry-Run (Read-Only)"
  log_info "Production dir : ${DS16_APP_DIR}"
  log_info "Backup dir     : ${DS16_BACKUP_DIR}"
  log_info "Staging dir    : ${DS16_STAGING_DIR}"
  log_info "Target branch  : ${DS16_BRANCH}"
  log_info "PM2 process    : ${DS16_PM2_APP} (port ${DS16_PORT})"
  if [[ -d "${DS16_APP_DIR}/.git" ]]; then
    log_info "Current commit : $(git -C "$DS16_APP_DIR" rev-parse HEAD 2>/dev/null || echo 'unknown')"
    dirty="$(git -C "$DS16_APP_DIR" status --porcelain 2>/dev/null || true)"
    if [[ -n "$dirty" ]]; then
      log_warn "Uncommitted local changes detected in ${DS16_APP_DIR}:"
      echo "$dirty"
    else
      log_info "Working tree is clean."
    fi
  fi
  log_info "PM2 cluster    : $(get_pm2_cluster_info)"
  log_info "Dry-run complete. No production files or services were modified."
  exit 0
fi

# MODE == deploy
TARGET_COMMIT="$ARG_VALUE"
if [[ -z "$TARGET_COMMIT" || ! "$TARGET_COMMIT" =~ ^[0-9a-fA-F]{7,40}$ ]]; then
  log_error "--deploy requires a valid Git commit SHA (7-40 hex chars). Got: '${TARGET_COMMIT}'"
  exit 1
fi

ACTIVATED=false
BACKUP_ZIP_PATH=""

on_deploy_error() {
  local exit_code=$?
  log_error "Deployment failed at line $1 with exit code ${exit_code}."
  if [[ "$ACTIVATED" == "true" && -n "$BACKUP_ZIP_PATH" && -f "$BACKUP_ZIP_PATH" ]]; then
    log_warn "Triggering AUTOMATIC ROLLBACK from ${BACKUP_ZIP_PATH}..."
    "${SCRIPT_DIR}/rollback.sh" "$(basename "$BACKUP_ZIP_PATH")" || log_error "Automatic rollback encountered an error; inspect ${DS16_LOG_FILE}!"
  else
    log_info "Failure occurred before activation; live production directory ${DS16_APP_DIR} was NOT modified."
  fi
  exit "$exit_code"
}
trap 'on_deploy_error $LINENO' ERR

# Step 1: Pre-deployment validation
log_step "1. Pre-Deployment Validation"
if [[ ! -d "${DS16_APP_DIR}/.git" ]]; then
  log_error "Production directory is not a git repository: ${DS16_APP_DIR}"
  exit 1
fi
dirty_files="$(git -C "$DS16_APP_DIR" status --porcelain)"
if [[ -n "$dirty_files" ]]; then
  log_error "Uncommitted production changes detected in ${DS16_APP_DIR}. Refusing to overwrite:"
  echo "$dirty_files"
  exit 1
fi
CURRENT_COMMIT="$(git -C "$DS16_APP_DIR" rev-parse HEAD)"
log_info "Current production commit: ${CURRENT_COMMIT}"
log_info "Target deployment commit : ${TARGET_COMMIT}"

"${SCRIPT_DIR}/health-check.sh"

# Step 2 & 3: Backup creation & verification (BEFORE any source/staging changes)
log_step "2. Pre-Deployment ZIP Backup & Integrity Verification"
backup_out="$("${SCRIPT_DIR}/backup-production.sh")"
BACKUP_ZIP_PATH="$(echo "$backup_out" | grep '^BACKUP_PATH=' | cut -d'=' -f2-)"
if [[ -z "$BACKUP_ZIP_PATH" || ! -f "$BACKUP_ZIP_PATH" ]]; then
  log_error "Backup script did not produce a valid BACKUP_PATH."
  exit 1
fi
log_info "Verified pre-deploy backup ready: ${BACKUP_ZIP_PATH}"

# Step 4 & 5: Source update retrieval & staging
log_step "3. Source Retrieval & Isolated Staging (${DS16_STAGING_DIR})"
rm -rf "$DS16_STAGING_DIR"
git -C "$DS16_APP_DIR" fetch --all --prune
if ! git -C "$DS16_APP_DIR" cat-file -e "${TARGET_COMMIT}^{commit}" 2>/dev/null; then
  log_error "Target commit '${TARGET_COMMIT}' does not exist in repository."
  exit 1
fi
RESOLVED_SHA="$(git -C "$DS16_APP_DIR" rev-parse "${TARGET_COMMIT}^{commit}")"
log_info "Resolved target SHA: ${RESOLVED_SHA}"

mkdir -p "$DS16_STAGING_DIR"
git -C "$DS16_APP_DIR" archive "$RESOLVED_SHA" | tar -x -C "$DS16_STAGING_DIR"

# Install dependencies from committed lockfiles in staging
if [[ "${DS16_SKIP_NPM:-false}" != "true" ]]; then
  log_info "Installing server production dependencies (npm ci --omit=dev)..."
  (cd "${DS16_STAGING_DIR}/server" && npm ci --omit=dev --silent)
  log_info "Installing client dependencies and building production bundle..."
  (cd "${DS16_STAGING_DIR}/client" && npm ci --silent && npm run build)
fi

# Static asset & syntax validation in staging
if [[ ! -f "${DS16_STAGING_DIR}/client/dist/index.html" ]]; then
  log_error "Staging build missing client/dist/index.html"
  exit 1
fi
node --check "${DS16_STAGING_DIR}/server/index.js"
node --check "${DS16_STAGING_DIR}/server/services/feasibilityEngine.js"
log_info "Staging build & backend syntax checks passed."

# Step 6: Database migration safety check
log_step "4. Database Migration Safety Check"
if [[ -d "${DS16_STAGING_DIR}/server/db/migrations" ]]; then
  load_pg_env_from_dotenv
  pending_migs="$(python3 - "${DS16_STAGING_DIR}/server/db/migrations" <<'PY'
import os, sys, subprocess, re
mig_dir = sys.argv[1]
files = sorted(f for f in os.listdir(mig_dir) if f.endswith(".sql") and not f.endswith(".down.sql"))
applied = set()
try:
    out = subprocess.check_output(["psql", "-Atc", "SELECT version FROM schema_migrations"], text=True, stderr=subprocess.DEVNULL)
    applied = set(line.strip() for line in out.splitlines() if line.strip())
except Exception:
    pass
destructive_re = re.compile(r"\b(DROP\s+TABLE|TRUNCATE|DROP\s+COLUMN|DELETE\s+FROM)\b", re.IGNORECASE)
for f in files:
    if f in applied:
        continue
    sql = open(os.path.join(mig_dir, f), encoding="utf-8", errors="ignore").read()
    m = destructive_re.search(sql)
    if m:
        print(f"UNSAFE:{f}:{m.group(1)}")
        sys.exit(2)
    print(f"SAFE:{f}")
PY
)" || {
    clear_pg_env
    log_error "Destructive SQL detected in pending migration! Aborting deployment."
    exit 1
  }
  clear_pg_env
  if [[ -n "$pending_migs" ]]; then
    log_info "Pending safe migrations verified:"
    echo "$pending_migs"
    log_info "Executing tracked migrations via server/utils/migrator.js..."
    (cd "${DS16_STAGING_DIR}/server" && cp "${DS16_APP_DIR}/server/.env" .env && node utils/migrator.js && rm -f .env)
  else
    log_info "No pending migrations."
  fi
fi

# Step 7: Deployment activation (atomic frontend switch + preserved .env/uploads)
log_step "5. Activating Deployment in ${DS16_APP_DIR}"
ACTIVATED=true

if [[ -d "${DS16_APP_DIR}/client/dist" ]]; then
  rm -rf "${DS16_APP_DIR}/client/dist.prev"
  cp -a "${DS16_APP_DIR}/client/dist" "${DS16_APP_DIR}/client/dist.prev"
fi

git -C "$DS16_APP_DIR" checkout --detach "$RESOLVED_SHA"
rm -rf "${DS16_APP_DIR}/client/dist.next"
cp -a "${DS16_STAGING_DIR}/client/dist" "${DS16_APP_DIR}/client/dist.next"
rm -rf "${DS16_APP_DIR}/client/dist"
mv "${DS16_APP_DIR}/client/dist.next" "${DS16_APP_DIR}/client/dist"

if [[ "${DS16_SKIP_NPM:-false}" != "true" && -d "${DS16_STAGING_DIR}/server/node_modules" ]]; then
  rm -rf "${DS16_APP_DIR}/server/node_modules"
  mv "${DS16_STAGING_DIR}/server/node_modules" "${DS16_APP_DIR}/server/node_modules"
fi

# Zero-downtime PM2 reload check
if [[ "$DS16_SKIP_PM2" != "true" ]] && command -v pm2 >/dev/null 2>&1; then
  pm2_info="$(get_pm2_cluster_info)"
  IFS='|' read -r exec_mode online_cnt _ <<< "$pm2_info"
  if [[ "$exec_mode" == "cluster_mode" && "$online_cnt" -ge 2 ]]; then
    log_info "Zero-downtime PM2 rolling reload for '${DS16_PM2_APP}'..."
    pm2 reload "$DS16_PM2_APP" --update-env
  else
    log_warn "PM2 '${DS16_PM2_APP}' is NOT in >=2-instance cluster mode (mode=${exec_mode}, online=${online_cnt})."
    log_warn "Cannot guarantee zero-downtime reload in fork/single-instance mode; performing pm2 restart."
    pm2 restart "$DS16_PM2_APP" --update-env
  fi
fi

# Step 8: Post-deployment health verification
log_step "6. Post-Deployment Health Verification"
"${SCRIPT_DIR}/health-check.sh"

# Cleanup staging on success
rm -rf "$DS16_STAGING_DIR"
log_step "Deployment SUCCEEDED (commit ${RESOLVED_SHA})"
log_info "Backup ZIP preserved at: ${BACKUP_ZIP_PATH}"
