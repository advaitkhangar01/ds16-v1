#!/usr/bin/env bash
# Step 4: Repeated liveness and readiness health checks against a target port.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

TARGET_PORT="${1:?Usage: health-check.sh <port> [required_successes] [max_attempts]}"
REQUIRED_SUCCESSES="${2:-5}"
MAX_ATTEMPTS="${3:-20}"

BASE_URL="http://127.0.0.1:${TARGET_PORT}"
CONSECUTIVE_OK=0

log_info "Running health checks on ${BASE_URL} (need ${REQUIRED_SUCCESSES} consecutive ready responses)..."

for attempt in $(seq 1 "$MAX_ATTEMPTS"); do
  LIVE_CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "${BASE_URL}/api/health/live" || echo "000")"
  READY_BODY="$(curl -s -w '\n%{http_code}' --max-time 3 "${BASE_URL}/api/health/ready" || printf '\n000')"
  READY_CODE="$(echo "$READY_BODY" | tail -n1)"
  READY_JSON="$(echo "$READY_BODY" | sed '$d')"

  if [ "$LIVE_CODE" = "200" ] && [ "$READY_CODE" = "200" ] && [[ "$READY_JSON" == *'"status":"ready"'* ]]; then
    CONSECUTIVE_OK=$((CONSECUTIVE_OK + 1))
    log_info "Attempt ${attempt}/${MAX_ATTEMPTS}: live=200, ready=200 (${CONSECUTIVE_OK}/${REQUIRED_SUCCESSES})"
    if [ "$CONSECUTIVE_OK" -ge "$REQUIRED_SUCCESSES" ]; then
      log_info "Health verification PASSED on port ${TARGET_PORT}."
      exit 0
    fi
  else
    CONSECUTIVE_OK=0
    log_warn "Attempt ${attempt}/${MAX_ATTEMPTS}: live=${LIVE_CODE}, ready=${READY_CODE} — waiting..."
  fi

  sleep 1
done

log_error "Health verification FAILED on port ${TARGET_PORT} after ${MAX_ATTEMPTS} attempts."
exit 1
