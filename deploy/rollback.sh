#!/usr/bin/env bash
# Independently executable rollback script.
# Switches Nginx upstream back to the previous healthy port and release-previous symlink.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

CURRENT_PORT="$(get_active_port)"
ROLLBACK_PORT="${1:-$(get_standby_port)}"
ROLLBACK_PM2="$(get_pm2_name_for_port "$ROLLBACK_PORT")"

log_warn "Initiating rollback from port ${CURRENT_PORT} to port ${ROLLBACK_PORT} (${ROLLBACK_PM2})..."

# Ensure rollback target is healthy (or restart it if needed)
if ! "${SCRIPT_DIR}/health-check.sh" "$ROLLBACK_PORT" 2 5; then
  log_warn "Rollback target on port ${ROLLBACK_PORT} is not responding; attempting PM2 start from release-previous..."
  if [ -L "${DS16_RELEASES_DIR}/release-previous" ]; then
    PREV_DIR="$(readlink -f "${DS16_RELEASES_DIR}/release-previous")"
    RELEASE_DIR="$PREV_DIR" pm2 start "${SCRIPT_DIR}/ecosystem.blue-green.config.js" --only "$ROLLBACK_PM2" --env production --update-env
    "${SCRIPT_DIR}/health-check.sh" "$ROLLBACK_PORT" 3 15
  else
    log_error "No release-previous symlink found and port ${ROLLBACK_PORT} is unhealthy!"
    exit 1
  fi
fi

# Restore release-current symlink if release-previous exists
if [ -L "${DS16_RELEASES_DIR}/release-previous" ]; then
  PREV_DIR="$(readlink -f "${DS16_RELEASES_DIR}/release-previous")"
  ln -sfn "$PREV_DIR" "${DS16_RELEASES_DIR}/release-current"
fi

TMP_UPSTREAM="/tmp/ds16-upstream-rollback.inc.$$"
cat > "$TMP_UPSTREAM" <<EOF
# Managed by DS16 rollback — do not edit manually
server 127.0.0.1:${ROLLBACK_PORT} max_fails=3 fail_timeout=10s;
EOF

sudo install -m 0644 "$TMP_UPSTREAM" "$NGINX_UPSTREAM_FILE"
rm -f "$TMP_UPSTREAM"

sudo nginx -t
sudo systemctl reload nginx

log_info "Rollback COMPLETE. Active traffic restored to port ${ROLLBACK_PORT}."
