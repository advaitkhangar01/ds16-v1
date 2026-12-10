#!/usr/bin/env bash
# scripts/deploy.sh — Pull-based idempotent VPS deployment for DS16
# Usage: bash scripts/deploy.sh
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

BACKUP_DIR="${DS16_BACKUP_DIR:-${HOME}/ds16_backups}"
KEEP_BACKUPS="${DS16_KEEP_BACKUPS:-10}"
PM2_APP="${DS16_PM2_APP:-ds16-api}"
PORT="${PORT:-3001}"
HEALTH_URL="${DS16_HEALTH_URL:-http://127.0.0.1:${PORT}/healthz}"
TIMESTAMP="$(date +'%Y%m%d_%H%M%S')"

echo "==> DS16 deploy starting at ${TIMESTAMP} (${APP_DIR})"

# 1. Refuse to run if working tree is dirty
if [ -n "$(git status --porcelain)" ]; then
  echo "FATAL: Working tree is dirty. Server must never carry local edits." >&2
  git status --short >&2
  exit 1
fi

PREV_COMMIT="$(git rev-parse HEAD)"
PREV_TAG="$(git describe --tags --exact-match HEAD 2>/dev/null || echo "$PREV_COMMIT")"

# 2. Fetch tags and fast-forward pull from origin/main
echo "==> Fetching tags and pulling origin/main (--ff-only)..."
git fetch --tags origin
git pull --ff-only origin main
NEW_COMMIT="$(git rev-parse HEAD)"

# 3. Load server/.env if present
if [ -f "${APP_DIR}/server/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "${APP_DIR}/server/.env"
  set +a
  PORT="${PORT:-3001}"
  HEALTH_URL="${DS16_HEALTH_URL:-http://127.0.0.1:${PORT}/healthz}"
fi

# 4. Install dependencies from lockfiles only
echo "==> Installing server dependencies (npm ci)..."
cd "${APP_DIR}/server"
npm ci --omit=dev --silent

echo "==> Installing client dependencies and building..."
cd "${APP_DIR}/client"
npm ci --silent
NODE_OPTIONS="--max-old-space-size=4096" npm run build

# 5. Backup database before running migrations (keep last N)
echo "==> Backing up database before migrations..."
mkdir -p "$BACKUP_DIR"
BACKUP_FILE="${BACKUP_DIR}/ds16_pre_migrate_${TIMESTAMP}.sql"
if [ -z "${DATABASE_URL:-}" ]; then
  echo "FATAL: DATABASE_URL is not set. Cannot back up database." >&2
  exit 1
fi
pg_dump "$DATABASE_URL" > "$BACKUP_FILE"
chmod 600 "$BACKUP_FILE"
ls -1t "${BACKUP_DIR}"/ds16_pre_migrate_*.sql 2>/dev/null | tail -n +"$((KEEP_BACKUPS + 1))" | xargs -r rm -f
echo "Backup saved: ${BACKUP_FILE}"

# 6. Run forward-only database migrations
echo "==> Running database migrations..."
cd "${APP_DIR}/server"
node utils/migrator.js

# 7. Run golden regression suite against migrated schema before restarting
echo "==> Running golden regression suite..."
if [ -d "${APP_DIR}/server/tests/golden" ] || [ -d "${APP_DIR}/tests/golden" ]; then
  NODE_ENV=test npx jest --runInBand --detectOpenHandles tests/golden || {
    echo "FATAL: Golden regression suite failed! Aborting before service restart." >&2
    exit 1
  }
else
  echo "INFO: No golden tests directory yet; running health test."
  NODE_ENV=test npx jest --runInBand --detectOpenHandles tests/health.test.js
fi

# 8. Restart service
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

# 9. Health check /healthz; auto-rollback on failure
echo "==> Verifying ${HEALTH_URL}..."
HEALTH_OK=0
for i in $(seq 1 15); do
  if HEALTH_RESP="$(curl -sf "$HEALTH_URL" 2>/dev/null)"; then
    HEALTH_OK=1
    break
  fi
  sleep 2
done

if [ "$HEALTH_OK" -ne 1 ]; then
  echo "FATAL: /healthz check failed after deploy! Triggering automatic rollback to ${PREV_TAG}..." >&2
  bash "${APP_DIR}/scripts/rollback.sh" "$PREV_TAG"
  exit 1
fi

ENGINE_VER="$(node -e "console.log(require('./server/services/feasibilityEngine').ENGINE_VERSION || 'unknown')" 2>/dev/null || echo 'unknown')"
echo "==> Deploy succeeded!"
echo "    Commit:         ${NEW_COMMIT}"
echo "    ENGINE_VERSION: ${ENGINE_VER}"
echo "    Health:         ${HEALTH_RESP}"
