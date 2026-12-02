#!/usr/bin/env bash
# Step 5: Atomic Nginx upstream switch, nginx -t validation, graceful reload, and post-switch check.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

TARGET_PORT="${1:?Usage: switch-traffic.sh <target_port> [release_dir]}"
RELEASE_DIR="${2:-}"

PREVIOUS_PORT="$(get_active_port)"
TMP_UPSTREAM="/tmp/ds16-upstream.inc.$$"
BACKUP_UPSTREAM="/tmp/ds16-upstream.inc.bak.$$"

log_info "Switching Nginx upstream from port ${PREVIOUS_PORT} to port ${TARGET_PORT}..."

# Verify target is actually ready before touching Nginx
"${SCRIPT_DIR}/health-check.sh" "$TARGET_PORT" 3 5

if [ -f "$NGINX_UPSTREAM_FILE" ]; then
  sudo cp "$NGINX_UPSTREAM_FILE" "$BACKUP_UPSTREAM"
fi

cat > "$TMP_UPSTREAM" <<EOF
# Managed by DS16 blue-green deployment — do not edit manually
server 127.0.0.1:${TARGET_PORT} max_fails=3 fail_timeout=10s;
EOF

sudo install -m 0644 "$TMP_UPSTREAM" "$NGINX_UPSTREAM_FILE"
rm -f "$TMP_UPSTREAM"

# Update static root symlink if release_dir provided
if [ -n "$RELEASE_DIR" ] && [ -d "$RELEASE_DIR" ]; then
  if [ -L "${DS16_RELEASES_DIR}/release-current" ]; then
    PREV_TARGET="$(readlink -f "${DS16_RELEASES_DIR}/release-current")"
    ln -sfn "$PREV_TARGET" "${DS16_RELEASES_DIR}/release-previous"
  fi
  ln -sfn "$RELEASE_DIR" "${DS16_RELEASES_DIR}/release-current"
fi

if ! sudo nginx -t; then
  log_error "nginx -t failed after upstream update! Restoring previous upstream..."
  if [ -f "$BACKUP_UPSTREAM" ]; then
    sudo install -m 0644 "$BACKUP_UPSTREAM" "$NGINX_UPSTREAM_FILE"
    rm -f "$BACKUP_UPSTREAM"
  fi
  exit 1
fi

rm -f "$BACKUP_UPSTREAM"
sudo systemctl reload nginx
log_info "Nginx reloaded gracefully."

# Verify live traffic through Nginx (localhost Host header)
PUBLIC_CODE="$(curl -sk -o /dev/null -w '%{http_code}' --max-time 5 -H "Host: ${NGINX_SITE_DOMAIN}" "https://127.0.0.1/api/health/ready" || echo "000")"
if [ "$PUBLIC_CODE" != "200" ]; then
  log_warn "HTTPS health probe via 127.0.0.1 returned HTTP ${PUBLIC_CODE}; check Nginx TLS/SNI or HTTP fallback."
else
  log_info "Verified Nginx HTTPS proxy health: HTTP 200"
fi

log_info "Traffic switch complete. Previous instance on port ${PREVIOUS_PORT} kept running for rollback window."
