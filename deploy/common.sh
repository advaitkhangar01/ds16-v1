#!/usr/bin/env bash
# Shared configuration and helper functions for DS16 zero-downtime deployment scripts.

set -euo pipefail

DS16_REPO_DIR="${DS16_REPO_DIR:-/var/www/ds16-final-version}"
DS16_RELEASES_DIR="${DS16_RELEASES_DIR:-/var/www/ds16-releases}"
DS16_SHARED_DIR="${DS16_SHARED_DIR:-/var/www/ds16-shared}"
DS16_SHARED_UPLOADS="${DS16_SHARED_UPLOADS:-${DS16_SHARED_DIR}/uploads}"
DS16_SHARED_ENV="${DS16_SHARED_ENV:-${DS16_SHARED_DIR}/shared-config/server.env}"
DS16_BACKUP_DIR="${DS16_BACKUP_DIR:-${HOME}/ds16_backups}"
DS16_LOCK_FILE="${DS16_LOCK_FILE:-/tmp/ds16-deploy.lock}"
DS16_LOG_DIR="${DS16_LOG_DIR:-/var/log/ds16}"

BLUE_PORT="${BLUE_PORT:-3002}"
GREEN_PORT="${GREEN_PORT:-3004}"
NGINX_UPSTREAM_FILE="${NGINX_UPSTREAM_FILE:-/etc/nginx/conf.d/ds16-upstream.inc}"
NGINX_SITE_DOMAIN="${NGINX_SITE_DOMAIN:-crm.designstudio16.co.in}"
EXPECTED_BRANCH="${EXPECTED_BRANCH:-main}"
KEEP_RELEASES="${KEEP_RELEASES:-5}"

log_info() {
  printf '[%s] [INFO] %s\n' "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "$*"
}

log_warn() {
  printf '[%s] [WARN] %s\n' "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "$*" >&2
}

log_error() {
  printf '[%s] [ERROR] %s\n' "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "$*" >&2
}

require_cmd() {
  local cmd="$1"
  if ! command -v "$cmd" >/dev/null 2>&1; then
    log_error "Required command not found: ${cmd}"
    return 1
  fi
}

get_active_port() {
  if [ -f "$NGINX_UPSTREAM_FILE" ]; then
    local port
    port=$(grep -Eo '127\.0\.0\.1:[0-9]+' "$NGINX_UPSTREAM_FILE" | head -n1 | cut -d: -f2 || true)
    if [ -n "$port" ]; then
      echo "$port"
      return 0
    fi
  fi
  echo "$BLUE_PORT"
}

get_standby_port() {
  local active_port
  active_port="$(get_active_port)"
  if [ "$active_port" = "$BLUE_PORT" ]; then
    echo "$GREEN_PORT"
  else
    echo "$BLUE_PORT"
  fi
}

get_pm2_name_for_port() {
  local port="$1"
  if [ "$port" = "$BLUE_PORT" ]; then
    echo "ds16-blue"
  else
    echo "ds16-green"
  fi
}
