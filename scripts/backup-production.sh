#!/usr/bin/env bash
# scripts/backup-production.sh
# Creates a complete, verified, timestamped ZIP backup of DS16 under DS16_BACKUP_DIR.
# Never prints secrets or passes DB passwords on CLI arguments.

set -Eeuo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=deploy-common.sh
source "${SCRIPT_DIR}/deploy-common.sh"

init_logging "backup"

TIMESTAMP="$(date +'%Y-%m-%d_%H-%M-%S')"
BACKUP_FILENAME="ds16_backup_${TIMESTAMP}.zip"
BACKUP_PATH="${DS16_BACKUP_DIR}/${BACKUP_FILENAME}"
WORK_DIR="$(mktemp -d "${DS16_BACKUP_DIR}/.tmp_backup_${TIMESTAMP}_XXXXXX")"

cleanup_work() {
  clear_pg_env
  rm -rf "$WORK_DIR"
}
trap cleanup_work EXIT

mkdir -p "$DS16_BACKUP_DIR"
chmod 700 "$DS16_BACKUP_DIR"

if [[ -e "$BACKUP_PATH" ]]; then
  log_error "Backup path already exists (refusing to overwrite): ${BACKUP_PATH}"
  exit 1
fi

log_step "Creating Complete Production Backup: ${BACKUP_FILENAME}"

# 1. PostgreSQL dump
mkdir -p "${WORK_DIR}/database"
DUMP_FILE="${WORK_DIR}/database/ds16_dump.sql"
if ! command -v pg_dump >/dev/null 2>&1; then
  log_error "pg_dump not found in PATH; cannot create production database backup."
  exit 1
fi

load_pg_env_from_dotenv
log_info "Running pg_dump for database '${PGDATABASE}' on ${PGHOST}:${PGPORT}..."
if ! pg_dump --no-owner --no-privileges -f "$DUMP_FILE"; then
  log_error "pg_dump failed; aborting backup."
  exit 1
fi
clear_pg_env

if [[ ! -s "$DUMP_FILE" ]]; then
  log_error "Database dump is empty: ${DUMP_FILE}"
  exit 1
fi
DUMP_SIZE="$(wc -c < "$DUMP_FILE" | tr -d ' ')"
log_info "Database dump created (${DUMP_SIZE} bytes)."

# 2. Copy backend & frontend code + builds + manifests + uploads (excluding .git, node_modules, caches, logs)
log_info "Collecting backend, frontend, build, migrations, scripts, and persistent uploads..."
python3 - "$DS16_APP_DIR" "$WORK_DIR" <<'PY'
import os, sys, shutil

src_root = os.path.abspath(sys.argv[1])
dst_root = os.path.abspath(sys.argv[2])

EXCLUDE_DIRS = {".git", "node_modules", ".vite", ".cache", "tmp", "temp", "logs"}

def copy_tree_filtered(src, dst):
    if not os.path.exists(src):
        return
    for root, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if d not in EXCLUDE_DIRS]
        rel = os.path.relpath(root, src)
        target_dir = os.path.join(dst, rel) if rel != "." else dst
        os.makedirs(target_dir, exist_ok=True)
        for f in files:
            if f.endswith(".log") or f.endswith(".tmp"):
                continue
            sp = os.path.join(root, f)
            dp = os.path.join(target_dir, f)
            if os.path.islink(sp):
                continue
            shutil.copy2(sp, dp)

for sub in ["server", "client", "scripts"]:
    copy_tree_filtered(os.path.join(src_root, sub), os.path.join(dst_root, sub))

for root_file in ["ecosystem.config.cjs", "ecosystem.config.js", "package.json", "package-lock.json"]:
    rp = os.path.join(src_root, root_file)
    if os.path.isfile(rp):
        shutil.copy2(rp, os.path.join(dst_root, root_file))
PY

# 3. Copy Nginx & PM2 metadata if accessible
mkdir -p "${WORK_DIR}/infra"
if [[ -r "$DS16_NGINX_CONF" ]]; then
  cp "$DS16_NGINX_CONF" "${WORK_DIR}/infra/nginx_ds16.conf"
elif [[ -f "${DS16_APP_DIR}/scripts/nginx_ds16.conf" ]]; then
  cp "${DS16_APP_DIR}/scripts/nginx_ds16.conf" "${WORK_DIR}/infra/nginx_ds16.template.conf"
fi
if command -v pm2 >/dev/null 2>&1; then
  pm2 jlist > "${WORK_DIR}/infra/pm2_jlist.json" 2>/dev/null || true
fi

# 4. Metadata & Manifest
mkdir -p "${WORK_DIR}/metadata"
GIT_SHA="$(git -C "$DS16_APP_DIR" rev-parse HEAD 2>/dev/null || echo 'unknown')"
GIT_BRANCH_ACTUAL="$(git -C "$DS16_APP_DIR" rev-parse --abbrev-ref HEAD 2>/dev/null || echo 'unknown')"
APP_VERSION="$(python3 -c "import json; print(json.load(open('${DS16_APP_DIR}/server/package.json')).get('version','unknown'))" 2>/dev/null || echo 'unknown')"

cat > "${WORK_DIR}/metadata/git_info.txt" <<EOF
commit_sha=${GIT_SHA}
branch=${GIT_BRANCH_ACTUAL}
EOF

python3 - "${WORK_DIR}/metadata/manifest.json" "$TIMESTAMP" "$APP_VERSION" "$GIT_SHA" "$GIT_BRANCH_ACTUAL" "$DUMP_SIZE" <<'PY'
import sys, json, socket, platform
out_path, ts, ver, sha, branch, dump_sz = sys.argv[1:7]
manifest = {
    "backup_timestamp": ts,
    "app_version": ver,
    "git_commit_sha": sha,
    "git_branch": branch,
    "hostname": socket.gethostname(),
    "os": platform.platform(),
    "database_dump_bytes": int(dump_sz),
    "included_components": [
        "server (source, package manifests, migrations, uploads, .env)",
        "client (source, package manifests, dist build)",
        "scripts",
        "database/ds16_dump.sql",
        "infra (nginx/pm2 config)",
        "metadata/manifest.json"
    ]
}
with open(out_path, "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2)
PY

# 5. Create ZIP archive and enforce 600 permissions
log_info "Packaging ZIP archive..."
if command -v zip >/dev/null 2>&1; then
  (cd "$WORK_DIR" && zip -r -q "$BACKUP_PATH" .)
else
  python3 - "$WORK_DIR" "$BACKUP_PATH" <<'PY'
import os, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(dst, "w", compression=zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(src):
        for f in files:
            full = os.path.join(root, f)
            rel = os.path.relpath(full, src)
            zf.write(full, rel)
PY
fi
chmod 600 "$BACKUP_PATH"

# 6. Verify ZIP integrity & generate SHA-256 sidecar
"${SCRIPT_DIR}/verify-backup.sh" "$BACKUP_PATH"

echo "BACKUP_PATH=${BACKUP_PATH}"
