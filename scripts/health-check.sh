#!/usr/bin/env bash
# scripts/health-check.sh
# Read-only pre/post-deployment health verification for DS16 Backend, Frontend, Nginx, PM2, and API smoke checks.

set -Eeuo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=deploy-common.sh
source "${SCRIPT_DIR}/deploy-common.sh"

init_logging "health"

RETRIES="${DS16_HEALTH_RETRIES:-5}"
SLEEP_SECS="${DS16_HEALTH_SLEEP:-2}"

log_step "Running Read-Only Health Checks"

# 1. Backend liveness & readiness
backend_ok=false
for i in $(seq 1 "$RETRIES"); do
  live_code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${DS16_PORT}/api/health/live" || echo '000')"
  ready_body="$(curl -s "http://127.0.0.1:${DS16_PORT}/api/health/ready" || echo '{}')"
  ready_code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${DS16_PORT}/api/health/ready" || echo '000')"
  if [[ "$live_code" == "200" && "$ready_code" == "200" && "$ready_body" == *'"database":"ok"'* ]]; then
    log_info "Backend live & ready on 127.0.0.1:${DS16_PORT} (attempt ${i}/${RETRIES}): ${ready_body}"
    backend_ok=true
    break
  fi
  log_warn "Backend health attempt ${i}/${RETRIES} failed (live=${live_code}, ready=${ready_code})"
  sleep "$SLEEP_SECS"
done

if [[ "$backend_ok" != "true" ]]; then
  log_error "Backend health verification failed on port ${DS16_PORT}."
  exit 1
fi

# 2. Safe read-only API smoke check (expects 200 or 401/403, never 5xx or 000)
proj_code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${DS16_PORT}/api/projects" || echo '000')"
if [[ "$proj_code" == "000" || "$proj_code" =~ ^5 ]]; then
  log_error "API smoke check /api/projects failed with HTTP ${proj_code}"
  exit 1
fi
log_info "API smoke check /api/projects responded HTTP ${proj_code} (non-5xx)."

# 3. PM2 status check (unless skipped in non-PM2 test sandbox)
if [[ "$DS16_SKIP_PM2" != "true" ]]; then
  pm2_info="$(get_pm2_cluster_info)"
  IFS='|' read -r exec_mode online_cnt total_cnt <<< "$pm2_info"
  if [[ "$online_cnt" -lt 1 ]]; then
    log_error "PM2 process '${DS16_PM2_APP}' has 0 online workers (mode=${exec_mode}, total=${total_cnt})."
    exit 1
  fi
  log_info "PM2 '${DS16_PM2_APP}': mode=${exec_mode}, online=${online_cnt}/${total_cnt}."
fi

# 4. Frontend & Nginx check (unless skipped in backend-only test sandbox)
if [[ "$DS16_SKIP_NGINX" != "true" ]]; then
  if command -v nginx >/dev/null 2>&1; then
    nginx -t >/dev/null 2>&1 || { log_error "nginx -t configuration check failed."; exit 1; }
  fi
  html_tmp="$(mktemp)"
  fe_code="$(curl -s -o "$html_tmp" -w '%{http_code}' "${DS16_FRONTEND_URL}/" || echo '000')"
  if [[ "$fe_code" != "200" ]]; then
    rm -f "$html_tmp"
    log_error "Frontend check failed: ${DS16_FRONTEND_URL}/ returned HTTP ${fe_code}"
    exit 1
  fi
  # Verify referenced script/css assets return HTTP 200
  assets="$(python3 - "$html_tmp" <<'PY'
import re, sys
html = open(sys.argv[1], encoding="utf-8", errors="ignore").read()
for m in re.findall(r'(?:src|href)="(/assets/[^"]+)"', html):
    print(m)
PY
)"
  rm -f "$html_tmp"
  for asset in $assets; do
    acode="$(curl -s -o /dev/null -w '%{http_code}' "${DS16_FRONTEND_URL}${asset}" || echo '000')"
    if [[ "$acode" != "200" ]]; then
      log_error "Missing or broken frontend asset: ${DS16_FRONTEND_URL}${asset} (HTTP ${acode})"
      exit 1
    fi
  done
  log_info "Frontend HTML (HTTP 200) and referenced /assets/* verified at ${DS16_FRONTEND_URL}."
fi

log_info "All read-only health checks PASSED."
