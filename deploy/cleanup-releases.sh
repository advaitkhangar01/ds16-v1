#!/usr/bin/env bash
# Step 7: Gracefully retire the old PM2 instance after observation window and prune old releases.
# Never deletes release-current or release-previous.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

ACTIVE_PORT="$(get_active_port)"
OLD_PORT="$(get_standby_port)"
OLD_PM2="$(get_pm2_name_for_port "$OLD_PORT")"

log_info "Active port is ${ACTIVE_PORT}. Retiring standby instance ${OLD_PM2} (port ${OLD_PORT})..."

if pm2 describe "$OLD_PM2" >/dev/null 2>&1; then
  pm2 stop "$OLD_PM2"
  log_info "Gracefully stopped ${OLD_PM2}."
else
  log_info "PM2 process ${OLD_PM2} is not running."
fi

# Prune old release directories while preserving release-current and release-previous
CURRENT_TARGET="$(readlink -f "${DS16_RELEASES_DIR}/release-current" 2>/dev/null || true)"
PREVIOUS_TARGET="$(readlink -f "${DS16_RELEASES_DIR}/release-previous" 2>/dev/null || true)"

if [ -d "$DS16_RELEASES_DIR" ]; then
  mapfile -t RELEASES < <(find "$DS16_RELEASES_DIR" -maxdepth 1 -mindepth 1 -type d -name 'release-*' | sort -r)
  COUNT=0
  for rel in "${RELEASES[@]}"; do
    COUNT=$((COUNT + 1))
    if [ "$rel" = "$CURRENT_TARGET" ] || [ "$rel" = "$PREVIOUS_TARGET" ]; then
      continue
    fi
    if [ "$COUNT" -gt "$KEEP_RELEASES" ]; then
      log_info "Pruning old release: ${rel}"
      rm -rf "$rel"
    fi
  done
fi

log_info "Cleanup complete. Preserved release-current and release-previous."
