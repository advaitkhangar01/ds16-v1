#!/usr/bin/env bash
# scripts/list-backups.sh
# Lists all DS16 backup ZIPs in DS16_BACKUP_DIR with timestamp, size, SHA-256, and verification status.

set -Eeuo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=deploy-common.sh
source "${SCRIPT_DIR}/deploy-common.sh"

if [[ ! -d "$DS16_BACKUP_DIR" ]]; then
  echo "No backup directory found at: ${DS16_BACKUP_DIR}"
  exit 0
fi

shopt -s nullglob
zips=("${DS16_BACKUP_DIR}"/ds16_backup_*.zip)
shopt -u nullglob

if [[ ${#zips[@]} -eq 0 ]]; then
  echo "No DS16 backup archives found in ${DS16_BACKUP_DIR}."
  exit 0
fi

printf "%-42s %-22s %-12s %-66s %-10s\n" "FILENAME" "CREATED_AT" "SIZE_BYTES" "SHA256" "STATUS"
printf "%-42s %-22s %-12s %-66s %-10s\n" "------------------------------------------" "----------------------" "------------" "------------------------------------------------------------------" "----------"

for z in $(printf '%s\n' "${zips[@]}" | sort -r); do
  fname="$(basename "$z")"
  fsize="$(wc -c < "$z" | tr -d ' ')"
  created="$(echo "$fname" | sed -E 's/^ds16_backup_([0-9]{4}-[0-9]{2}-[0-9]{2})_([0-9]{2})-([0-9]{2})-([0-9]{2})\.zip$/\1 \2:\3:\4/')"
  sha="$(sha256sum "$z" | awk '{print $1}')"
  status="VERIFIED"
  if ! "${SCRIPT_DIR}/verify-backup.sh" "$z" >/dev/null 2>&1; then
    status="CORRUPT"
  fi
  printf "%-42s %-22s %-12s %-66s %-10s\n" "$fname" "$created" "$fsize" "$sha" "$status"
done
