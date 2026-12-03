#!/usr/bin/env bash
# scripts/deploy-common.sh
# Shared strict-mode helpers, configuration defaults, and secret-safe utilities for DS16 deployment.

set -Eeuo pipefail

# Default configuration (overridable via environment variables for safe sandbox testing)
DS16_APP_DIR="${DS16_APP_DIR:-/var/www/ds16-new}"
DS16_BACKUP_DIR="${DS16_BACKUP_DIR:-/var/www/ds16-backups}"
DS16_STAGING_DIR="${DS16_STAGING_DIR:-/var/www/ds16-staging}"
DS16_LOG_DIR="${DS16_LOG_DIR:-${DS16_BACKUP_DIR}/logs}"
DS16_LOCK_FILE="${DS16_LOCK_FILE:-${DS16_BACKUP_DIR}/.deploy.lock}"
DS16_PM2_APP="${DS16_PM2_APP:-ds16-api}"
DS16_PORT="${DS16_PORT:-3001}"
DS16_FRONTEND_URL="${DS16_FRONTEND_URL:-http://127.0.0.1}"
DS16_NGINX_CONF="${DS16_NGINX_CONF:-/etc/nginx/sites-available/ds16}"
DS16_BRANCH="${DS16_BRANCH:-main}"
DS16_SKIP_NGINX="${DS16_SKIP_NGINX:-false}"
DS16_SKIP_PM2="${DS16_SKIP_PM2:-false}"

DS16_LOG_FILE="${DS16_LOG_FILE:-}"

init_logging() {
  local prefix="${1:-deploy}"
  mkdir -p "$DS16_LOG_DIR"
  chmod 700 "$DS16_BACKUP_DIR" "$DS16_LOG_DIR" 2>/dev/null || true
  if [[ -z "${DS16_LOG_FILE}" ]]; then
    local ts
    ts="$(date +'%Y-%m-%d_%H-%M-%S')"
    DS16_LOG_FILE="${DS16_LOG_DIR}/${prefix}_${ts}.log"
    export DS16_LOG_FILE
  fi
}

_log() {
  local level="$1"
  shift
  local ts
  ts="$(date +'%Y-%m-%dT%H:%M:%S%z')"
  local msg="[${ts}] [${level}] $*"
  echo "$msg"
  if [[ -n "${DS16_LOG_FILE}" ]]; then
    echo "$msg" >> "$DS16_LOG_FILE"
  fi
}

log_info()  { _log "INFO"  "$@"; }
log_warn()  { _log "WARN"  "$@"; }
log_error() { _log "ERROR" "$@"; }
log_step()  { _log "STEP"  "=== $* ==="; }

# Safely parse DATABASE_URL from server/.env without printing secrets or exposing them on CLI args
load_pg_env_from_dotenv() {
  local env_file="${DS16_APP_DIR}/server/.env"
  if [[ ! -f "$env_file" ]]; then
    log_error "Missing environment file: ${env_file}"
    return 1
  fi

  local db_url
  db_url="$(grep -E '^DATABASE_URL=' "$env_file" | head -n1 | cut -d'=' -f2- | tr -d '\r' | sed -E 's/^["'\'']|["'\'']$//g' || true)"
  if [[ -z "$db_url" ]]; then
    log_error "DATABASE_URL is not set in ${env_file}"
    return 1
  fi

  # Parse postgresql://user:pass@host:port/dbname safely in python3 (never echoes password)
  local parsed
  parsed="$(python3 - "$db_url" <<'PY'
import sys, urllib.parse
u = urllib.parse.urlparse(sys.argv[1])
print(u.hostname or "localhost")
print(u.port or 5432)
print(urllib.parse.unquote(u.username or "postgres"))
print(urllib.parse.unquote(u.password or ""))
print((u.path or "/ds16").lstrip("/").split("?")[0] or "ds16")
PY
)"
  mapfile -t _pg_parts <<< "$parsed"
  export PGHOST="${_pg_parts[0]}"
  export PGPORT="${_pg_parts[1]}"
  export PGUSER="${_pg_parts[2]}"
  export PGPASSWORD="${_pg_parts[3]}"
  export PGDATABASE="${_pg_parts[4]}"
}

clear_pg_env() {
  unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE || true
}

# Validate backup filename (prevents path traversal or arbitrary file rollback)
validate_backup_name() {
  local name="$1"
  if [[ ! "$name" =~ ^ds16_backup_[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{2}-[0-9]{2}-[0-9]{2}\.zip$ ]]; then
    log_error "Invalid backup filename format: '${name}'. Expected ds16_backup_YYYY-MM-DD_HH-MM-SS.zip"
    return 1
  fi
}

# Check PM2 cluster readiness for ds16-api
get_pm2_cluster_info() {
  if ! command -v pm2 >/dev/null 2>&1; then
    echo "missing|0|unknown"
    return 0
  fi
  local jlist
  jlist="$(pm2 jlist 2>/dev/null || echo '[]')"
  python3 - "$DS16_PM2_APP" "$jlist" <<'PY'
import sys, json
target = sys.argv[1]
try:
    procs = json.loads(sys.argv[2])
except Exception:
    procs = []
matched = [p for p in procs if p.get("name") == target]
if not matched:
    print("not_found|0|unknown")
    sys.exit(0)
online = [p for p in matched if p.get("pm2_env", {}).get("status") == "online"]
exec_mode = matched[0].get("pm2_env", {}).get("exec_mode", "fork_mode")
print(f"{exec_mode}|{len(online)}|{len(matched)}")
PY
}
