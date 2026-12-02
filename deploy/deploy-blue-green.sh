#!/usr/bin/env bash
# Full zero-downtime blue-green deployment orchestrator with flock deployment lock.
# Usage: bash deploy/deploy-blue-green.sh [commit_sha] [--run-migrations]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

TARGET_COMMIT="${1:-HEAD}"
RUN_MIGRATIONS="${2:-}"

exec 9>"$DS16_LOCK_FILE"
if ! flock -n 9; then
  log_error "Another DS16 deployment is already in progress (lock: ${DS16_LOCK_FILE}). Aborting."
  exit 1
fi

log_info "=== DS16 Zero-Downtime Blue-Green Deployment Started ==="

# Step 1: Preflight & backup
"${SCRIPT_DIR}/preflight.sh" "$TARGET_COMMIT"

# Step 2: Prepare immutable release
RELEASE_DIR="$("${SCRIPT_DIR}/build.sh" "$TARGET_COMMIT" | tail -n1)"

# Optional expand-phase database migrations (only when explicitly requested)
if [ "$RUN_MIGRATIONS" = "--run-migrations" ]; then
  log_info "Running backward-compatible database migrations..."
  (cd "${RELEASE_DIR}/server" && node utils/migrator.js)
fi

# Step 3: Start standby instance on alternate port
ACTIVE_PORT="$(get_active_port)"
TARGET_PORT="$(get_standby_port)"
TARGET_PM2="$(get_pm2_name_for_port "$TARGET_PORT")"

log_info "Starting ${TARGET_PM2} on port ${TARGET_PORT} (live traffic remains on port ${ACTIVE_PORT})..."
if pm2 describe "$TARGET_PM2" >/dev/null 2>&1; then
  pm2 delete "$TARGET_PM2" >/dev/null 2>&1 || true
fi

RELEASE_DIR="$RELEASE_DIR" pm2 start "${SCRIPT_DIR}/ecosystem.blue-green.config.js" --only "$TARGET_PM2" --env production --update-env

# Step 4: Repeated health checks on standby port
if ! "${SCRIPT_DIR}/health-check.sh" "$TARGET_PORT" 5 20; then
  log_error "New release failed health checks! Stopping ${TARGET_PM2}; live traffic on ${ACTIVE_PORT} untouched."
  pm2 stop "$TARGET_PM2" >/dev/null 2>&1 || true
  exit 1
fi

# Step 5: Controlled traffic switch with automatic rollback on failure
if ! "${SCRIPT_DIR}/switch-traffic.sh" "$TARGET_PORT" "$RELEASE_DIR"; then
  log_error "Traffic switch failed! Invoking automatic rollback to port ${ACTIVE_PORT}..."
  "${SCRIPT_DIR}/rollback.sh" "$ACTIVE_PORT"
  exit 1
fi

log_info "=== Deployment SUCCESSFUL: ${TARGET_PM2} (port ${TARGET_PORT}) is now serving live traffic ==="
log_info "Previous instance on port ${ACTIVE_PORT} remains running for rollback."
log_info "After observation window, run: bash deploy/cleanup-releases.sh"
