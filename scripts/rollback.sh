#!/usr/bin/env bash
# scripts/rollback.sh
# Restores previous frontend build & application code from a verified backup ZIP.
# Preserves server/.env, server/uploads, and NEVER restores the database automatically.

set -Eeuo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=deploy-common.sh
source "${SCRIPT_DIR}/deploy-common.sh"

init_logging "rollback"

BACKUP_ARG="${1:-}"
if [[ -z "$BACKUP_ARG" ]]; then
  log_error "Usage: rollback.sh <backup-filename.zip>"
  exit 1
fi

BACKUP_NAME="$(basename "$BACKUP_ARG")"
validate_backup_name "$BACKUP_NAME"
BACKUP_PATH="${DS16_BACKUP_DIR}/${BACKUP_NAME}"

if [[ ! -f "$BACKUP_PATH" ]]; then
  log_error "Backup archive does not exist: ${BACKUP_PATH}"
  exit 1
fi

log_step "Starting Safe Code & Frontend Rollback from ${BACKUP_NAME}"
"${SCRIPT_DIR}/verify-backup.sh" "$BACKUP_PATH"

RESTORE_TMP="$(mktemp -d "${DS16_BACKUP_DIR}/.tmp_rollback_XXXXXX")"
trap 'rm -rf "$RESTORE_TMP"' EXIT

python3 - "$BACKUP_PATH" "$RESTORE_TMP" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], "r") as zf:
    zf.extractall(sys.argv[2])
PY

# Restore server & client code (preserving server/.env, server/uploads, node_modules)
log_info "Restoring application code into ${DS16_APP_DIR} (preserving .env, uploads, and PostgreSQL data)..."
python3 - "$RESTORE_TMP" "$DS16_APP_DIR" <<'PY'
import os, sys, shutil

src_root = os.path.abspath(sys.argv[1])
dst_root = os.path.abspath(sys.argv[2])

PRESERVE_SUBPATHS = {
    os.path.normpath("server/.env"),
    os.path.normpath("server/uploads"),
    os.path.normpath("server/node_modules"),
    os.path.normpath("client/node_modules"),
}

def sync_dir(rel_base):
    s_dir = os.path.join(src_root, rel_base)
    d_dir = os.path.join(dst_root, rel_base)
    if not os.path.isdir(s_dir):
        return
    for root, dirs, files in os.walk(s_dir):
        rel = os.path.relpath(root, src_root)
        if os.path.normpath(rel) in PRESERVE_SUBPATHS:
            dirs[:] = []
            continue
        dirs[:] = [d for d in dirs if os.path.normpath(os.path.join(rel, d)) not in PRESERVE_SUBPATHS]
        target = os.path.join(dst_root, rel)
        os.makedirs(target, exist_ok=True)
        for f in files:
            rel_f = os.path.normpath(os.path.join(rel, f))
            if rel_f in PRESERVE_SUBPATHS:
                continue
            shutil.copy2(os.path.join(root, f), os.path.join(target, f))

sync_dir("server")
sync_dir("client")
sync_dir("scripts")
PY

chmod +x "${DS16_APP_DIR}/scripts/"*.sh 2>/dev/null || true

# Atomically restore previous frontend build if client/dist.prev exists or from backup
if [[ -d "${RESTORE_TMP}/client/dist" ]]; then
  rm -rf "${DS16_APP_DIR}/client/dist.rollback_tmp"
  cp -a "${RESTORE_TMP}/client/dist" "${DS16_APP_DIR}/client/dist.rollback_tmp"
  rm -rf "${DS16_APP_DIR}/client/dist"
  mv "${DS16_APP_DIR}/client/dist.rollback_tmp" "${DS16_APP_DIR}/client/dist"
  log_info "Frontend dist restored from verified backup."
fi

# Reload or restart PM2 process
if [[ "$DS16_SKIP_PM2" != "true" ]] && command -v pm2 >/dev/null 2>&1; then
  pm2_info="$(get_pm2_cluster_info)"
  IFS='|' read -r exec_mode online_cnt _ <<< "$pm2_info"
  if [[ "$exec_mode" == "cluster_mode" && "$online_cnt" -ge 2 ]]; then
    log_info "Performing zero-downtime PM2 reload for '${DS16_PM2_APP}'..."
    pm2 reload "$DS16_PM2_APP" --update-env
  else
    log_warn "PM2 '${DS16_PM2_APP}' is in ${exec_mode} (${online_cnt} instances); executing pm2 restart."
    pm2 restart "$DS16_PM2_APP" --update-env
  fi
fi

# Verify restored service health
bash "${SCRIPT_DIR}/health-check.sh"
log_info "Rollback from ${BACKUP_NAME} completed and verified. Database was NOT modified."
