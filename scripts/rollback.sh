#!/usr/bin/env bash
# scripts/rollback.sh — Roll back DS16 to a previous tag or commit
# Usage: bash scripts/rollback.sh <tag-or-commit>
set -euo pipefail

if [ "$#" -lt 1 ] || [ -z "${1:-}" ]; then
  echo "Usage: $0 <tag-or-commit>" >&2
  exit 1
fi

TARGET="$1"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

PM2_APP="${DS16_PM2_APP:-ds16-api}"
PORT="${PORT:-3001}"
HEALTH_URL="${DS16_HEALTH_URL:-http://127.0.0.1:${PORT}/healthz}"

if [ -f "${APP_DIR}/server/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "${APP_DIR}/server/.env"
  set +a
  PORT="${PORT:-3001}"
  HEALTH_URL="${DS16_HEALTH_URL:-http://127.0.0.1:${PORT}/healthz}"
fi

echo "==> Rolling back DS16 to ${TARGET}..."
git fetch --tags origin
git checkout "$TARGET"

echo "==> Reinstalling server dependencies from lockfile..."
cd "${APP_DIR}/server"
npm ci --omit=dev --silent

echo "==> Rebuilding client..."
cd "${APP_DIR}/client"
npm ci --silent
NODE_OPTIONS="--max-old-space-size=4096" npm run build

echo "==> Restarting service..."
cd "$APP_DIR"
if [ "${DS16_SERVICE_MANAGER:-pm2}" = "systemd" ]; then
  sudo systemctl restart "${DS16_SYSTEMD_SERVICE:-ds16-api}"
else
  if pm2 describe "$PM2_APP" >/dev/null 2>&1; then
    pm2 reload "$PM2_APP" --update-env
  else
    pm2 start ecosystem.config.cjs --env production
  fi
  pm2 save
fi

echo "==> Verifying ${HEALTH_URL}..."
for i in $(seq 1 15); do
  if HEALTH_RESP="$(curl -sf "$HEALTH_URL" 2>/dev/null)"; then
    echo "==> Rollback to ${TARGET} succeeded: ${HEALTH_RESP}"
    exit 0
  fi
  sleep 2
done

echo "FATAL: /healthz failed after rollback to ${TARGET}!" >&2
exit 1
