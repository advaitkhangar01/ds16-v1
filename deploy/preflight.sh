#!/usr/bin/env bash
# Step 1: Pre-deployment checks and mandatory PostgreSQL backup.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

TARGET_COMMIT="${1:-HEAD}"
TIMESTAMP="$(date +'%Y%m%d_%H%M%S')"
BACKUP_FILE="${DS16_BACKUP_DIR}/ds16_pre_deploy_${TIMESTAMP}.sql"

log_info "Starting DS16 pre-deployment checks (target commit: ${TARGET_COMMIT})..."

for cmd in git node npm pm2 pg_dump psql curl nginx flock; do
  require_cmd "$cmd"
done

# 1. Verify repository and branch
if [ ! -d "${DS16_REPO_DIR}/.git" ]; then
  log_error "Git repository not found at ${DS16_REPO_DIR}"
  exit 1
fi

CURRENT_BRANCH="$(git -C "$DS16_REPO_DIR" rev-parse --abbrev-ref HEAD)"
if [ "$CURRENT_BRANCH" != "$EXPECTED_BRANCH" ]; then
  log_error "Expected branch '${EXPECTED_BRANCH}', found '${CURRENT_BRANCH}'"
  exit 1
fi

RESOLVED_COMMIT="$(git -C "$DS16_REPO_DIR" rev-parse --verify "${TARGET_COMMIT}^{commit}" 2>/dev/null || true)"
if [ -z "$RESOLVED_COMMIT" ]; then
  log_error "Unable to resolve target commit: ${TARGET_COMMIT}"
  exit 1
fi
log_info "Verified Git branch '${CURRENT_BRANCH}' at commit ${RESOLVED_COMMIT}"

# 2. Verify environment configuration (never print secret values)
ENV_SOURCE="${DS16_SHARED_ENV}"
if [ ! -f "$ENV_SOURCE" ]; then
  ENV_SOURCE="${DS16_REPO_DIR}/server/.env"
fi
if [ ! -f "$ENV_SOURCE" ]; then
  log_error "Server environment file not found at ${DS16_SHARED_ENV} or ${DS16_REPO_DIR}/server/.env"
  exit 1
fi

for required_var in DATABASE_URL JWT_SECRET; do
  if ! grep -qE "^${required_var}=.+" "$ENV_SOURCE"; then
    log_error "Required environment variable '${required_var}' is missing or empty in ${ENV_SOURCE}"
    exit 1
  fi
done
log_info "Verified required environment variables in ${ENV_SOURCE}"

# 3. Verify disk space (>= 2 GB free on /var/www) and memory (>= 512 MB available)
AVAIL_KB="$(df -Pk /var/www | awk 'NR==2 {print $4}')"
if [ "${AVAIL_KB:-0}" -lt 2097152 ]; then
  log_error "Insufficient disk space on /var/www (${AVAIL_KB} KB available; require >= 2 GB)"
  exit 1
fi

AVAIL_MEM_MB="$(awk '/MemAvailable/ {printf "%d", $2/1024}' /proc/meminfo)"
if [ "${AVAIL_MEM_MB:-0}" -lt 512 ]; then
  log_error "Insufficient available memory (${AVAIL_MEM_MB} MB; require >= 512 MB)"
  exit 1
fi
log_info "System resources OK: ${AVAIL_KB} KB disk free, ${AVAIL_MEM_MB} MB RAM available"

# 4. Verify Nginx config
if ! sudo nginx -t >/dev/null 2>&1; then
  log_error "Existing Nginx configuration failed 'nginx -t'"
  exit 1
fi
log_info "Nginx configuration syntax OK"

# 5. Verify uploads directory
UPLOADS_SOURCE="${DS16_SHARED_UPLOADS}"
if [ ! -d "$UPLOADS_SOURCE" ]; then
  UPLOADS_SOURCE="${DS16_REPO_DIR}/server/uploads"
fi
if [ ! -d "$UPLOADS_SOURCE" ] || [ ! -r "$UPLOADS_SOURCE" ] || [ ! -w "$UPLOADS_SOURCE" ]; then
  log_error "Uploads directory is missing or not readable/writable: ${UPLOADS_SOURCE}"
  exit 1
fi
log_info "Uploads directory accessible: ${UPLOADS_SOURCE}"

# 6. Verify PostgreSQL connectivity & execute mandatory pre-deploy backup
mkdir -p "$DS16_BACKUP_DIR"
DB_URL="$(grep -E '^DATABASE_URL=' "$ENV_SOURCE" | cut -d '=' -f2- | tr -d '\r' | tr -d ' ')"
if ! psql "$DB_URL" -c 'SELECT 1;' >/dev/null 2>&1; then
  log_error "PostgreSQL connectivity check failed"
  exit 1
fi

if ! pg_dump "$DB_URL" > "$BACKUP_FILE" 2>/dev/null; then
  if ! sudo -u postgres pg_dump ds16 > "$BACKUP_FILE" 2>/dev/null; then
    log_error "Pre-deployment database backup failed"
    rm -f "$BACKUP_FILE"
    exit 1
  fi
fi

if [ ! -s "$BACKUP_FILE" ] || [ "$(wc -c < "$BACKUP_FILE")" -lt 1000 ]; then
  log_error "Database backup file is missing or unexpectedly small (<1KB): ${BACKUP_FILE}"
  rm -f "$BACKUP_FILE"
  exit 1
fi

chmod 600 "$BACKUP_FILE"
log_info "Pre-deployment database backup verified: ${BACKUP_FILE} ($(du -h "$BACKUP_FILE" | cut -f1))"

# 7. Report active/standby ports
ACTIVE_PORT="$(get_active_port)"
STANDBY_PORT="$(get_standby_port)"
if ss -lnt | grep -qE ":${STANDBY_PORT}[[:space:]]"; then
  log_warn "Standby port ${STANDBY_PORT} already has a listening socket; verify before starting new release."
fi
log_info "Active port: ${ACTIVE_PORT} | Target standby port: ${STANDBY_PORT}"
log_info "Pre-deployment checks PASSED."
