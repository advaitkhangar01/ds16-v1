#!/usr/bin/env bash
# scripts/verify-backup.sh
# Verifies ZIP archive integrity, required contents, non-empty DB dump, manifest, and SHA-256 checksum.

set -Eeuo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=deploy-common.sh
source "${SCRIPT_DIR}/deploy-common.sh"

ZIP_PATH="${1:-}"
if [[ -z "$ZIP_PATH" || ! -f "$ZIP_PATH" ]]; then
  log_error "Backup ZIP not found: '${ZIP_PATH}'"
  exit 1
fi

log_info "Verifying backup archive: ${ZIP_PATH}"

# 1. ZIP integrity check (unzip -t or python3 zipfile.testzip)
if command -v unzip >/dev/null 2>&1; then
  unzip -t -qq "$ZIP_PATH"
else
  python3 - "$ZIP_PATH" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'r') as zf:
    bad = zf.testzip()
    if bad is not None:
        print(f"Corrupt entry: {bad}", file=sys.stderr)
        sys.exit(1)
PY
fi

# 2. Verify required files & non-empty DB dump
python3 - "$ZIP_PATH" <<'PY'
import sys, zipfile, json
zpath = sys.argv[1]
required = [
    "database/ds16_dump.sql",
    "metadata/manifest.json",
    "server/package.json",
    "client/package.json"
]
with zipfile.ZipFile(zpath, 'r') as zf:
    names = {info.filename: info for info in zf.infolist()}
    for req in required:
        if req not in names:
            print(f"MISSING_REQUIRED_ENTRY: {req}", file=sys.stderr)
            sys.exit(1)
    db_info = names["database/ds16_dump.sql"]
    if db_info.file_size <= 0:
        print("EMPTY_DATABASE_DUMP", file=sys.stderr)
        sys.exit(1)
    manifest = json.loads(zf.read("metadata/manifest.json").decode("utf-8"))
    if not manifest.get("backup_timestamp") or not manifest.get("app_version"):
        print("INVALID_MANIFEST", file=sys.stderr)
        sys.exit(1)
print("ARCHIVE_CONTENTS_OK")
PY

# 3. Compute/verify SHA-256 and file size
ACTUAL_SHA="$(sha256sum "$ZIP_PATH" | awk '{print $1}')"
SHA_FILE="${ZIP_PATH}.sha256"
if [[ -f "$SHA_FILE" ]]; then
  EXPECTED_SHA="$(awk '{print $1}' "$SHA_FILE")"
  if [[ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]]; then
    log_error "SHA-256 mismatch for ${ZIP_PATH}: expected ${EXPECTED_SHA}, got ${ACTUAL_SHA}"
    exit 1
  fi
else
  echo "${ACTUAL_SHA}  $(basename "$ZIP_PATH")" > "$SHA_FILE"
  chmod 600 "$SHA_FILE"
fi

FILE_SIZE="$(wc -c < "$ZIP_PATH" | tr -d ' ')"
log_info "Backup verified: $(basename "$ZIP_PATH") | size=${FILE_SIZE} bytes | sha256=${ACTUAL_SHA}"
