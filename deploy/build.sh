#!/usr/bin/env bash
# Step 2: Prepare immutable release directory, install dependencies, build frontend, and run checks.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "${SCRIPT_DIR}/common.sh"

TARGET_COMMIT="${1:-HEAD}"
TIMESTAMP="$(date +'%Y%m%d_%H%M%S')"
SHORT_SHA="$(git -C "$DS16_REPO_DIR" rev-parse --short "$TARGET_COMMIT")"
RELEASE_NAME="release-${TIMESTAMP}-${SHORT_SHA}"
RELEASE_DIR="${DS16_RELEASES_DIR}/${RELEASE_NAME}"

log_info "Preparing immutable release: ${RELEASE_DIR}"

mkdir -p "$DS16_RELEASES_DIR" "$DS16_SHARED_DIR" "$DS16_LOG_DIR"

# Export clean archive of the approved commit without touching live working tree
mkdir -p "$RELEASE_DIR"
git -C "$DS16_REPO_DIR" archive "$TARGET_COMMIT" | tar -x -C "$RELEASE_DIR"

# Link shared server/.env
ENV_SOURCE="${DS16_SHARED_ENV}"
if [ ! -f "$ENV_SOURCE" ]; then
  ENV_SOURCE="${DS16_REPO_DIR}/server/.env"
fi
ln -sfn "$ENV_SOURCE" "${RELEASE_DIR}/server/.env"

# Link shared uploads directory (never delete or copy live uploads)
UPLOADS_SOURCE="${DS16_SHARED_UPLOADS}"
if [ ! -d "$UPLOADS_SOURCE" ]; then
  UPLOADS_SOURCE="${DS16_REPO_DIR}/server/uploads"
fi
rm -rf "${RELEASE_DIR}/server/uploads"
ln -sfn "$UPLOADS_SOURCE" "${RELEASE_DIR}/server/uploads"

# Install backend production dependencies cleanly from lockfile
log_info "Installing backend production dependencies..."
cd "${RELEASE_DIR}/server"
npm ci --omit=dev --silent

# Syntax verification across all server JS files
log_info "Running syntax check on server files..."
find . -maxdepth 3 -name "*.js" -not -path "*/node_modules/*" -not -path "*/tests/*" -exec node --check {} +

# Build frontend
log_info "Installing client dependencies and building Vite bundle..."
cd "${RELEASE_DIR}/client"
npm ci --silent
NODE_OPTIONS="--max-old-space-size=4096" npm run build

# Verify generated frontend assets
if [ ! -f "${RELEASE_DIR}/client/dist/index.html" ]; then
  log_error "Frontend build failed: dist/index.html missing"
  exit 1
fi

ASSET_COUNT="$(find "${RELEASE_DIR}/client/dist/assets" -type f \( -name '*.js' -o -name '*.css' \) | wc -l)"
if [ "${ASSET_COUNT:-0}" -lt 2 ]; then
  log_error "Frontend build verification failed: expected hashed JS/CSS assets in dist/assets"
  exit 1
fi

# Record metadata
cat > "${RELEASE_DIR}/.release-meta" <<EOF
RELEASE_NAME=${RELEASE_NAME}
COMMIT=${SHORT_SHA}
BUILT_AT=$(date -u +'%Y-%m-%dT%H:%M:%SZ')
EOF

# Update release-new pointer
ln -sfn "$RELEASE_DIR" "${DS16_RELEASES_DIR}/release-new"
log_info "Release prepared and verified: ${RELEASE_DIR}"
echo "$RELEASE_DIR"
