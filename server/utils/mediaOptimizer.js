// server/utils/mediaOptimizer.js
// Non-blocking WebP thumbnail and preview derivative generator for uploaded images.
// Preserves all original files; failures are logged and never break uploads.

const path = require('path');
const fs = require('fs');

const RASTER_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

let sharpModule = null;
let sharpChecked = false;

function getSharp() {
  if (!sharpChecked) {
    sharpChecked = true;
    try {
      sharpModule = require('sharp');
    } catch {
      sharpModule = null;
    }
  }
  return sharpModule;
}

/**
 * Returns the derivative file path inside a sibling `.derivatives` directory
 * so original upload directories remain uncluttered and originals are untouched.
 */
function getDerivativePath(originalAbsolutePath, variant) {
  if (variant !== 'thumb' && variant !== 'preview') return null;
  const dir = path.dirname(originalAbsolutePath);
  const base = path.basename(originalAbsolutePath, path.extname(originalAbsolutePath));
  return path.join(dir, '.derivatives', `${base}.${variant}.webp`);
}

/**
 * Generates WebP thumbnail (480px) and preview (1600px) derivatives for raster images.
 * Non-raster files (PDF, DWG, DXF, Office docs) are skipped untouched.
 * Never throws — returns { generated: boolean, reason?: string }.
 */
async function generateImageDerivatives(originalAbsolutePath) {
  try {
    if (!originalAbsolutePath) return { generated: false, reason: 'missing_path' };
    const ext = path.extname(originalAbsolutePath).toLowerCase();
    if (!RASTER_IMAGE_EXTS.has(ext)) {
      return { generated: false, reason: 'non_raster' };
    }
    if (!fs.existsSync(originalAbsolutePath)) {
      return { generated: false, reason: 'file_not_found' };
    }

    const sharp = getSharp();
    if (!sharp) {
      return { generated: false, reason: 'sharp_not_installed' };
    }

    const thumbPath = getDerivativePath(originalAbsolutePath, 'thumb');
    const previewPath = getDerivativePath(originalAbsolutePath, 'preview');
    const derivDir = path.dirname(thumbPath);
    if (!fs.existsSync(derivDir)) {
      fs.mkdirSync(derivDir, { recursive: true });
    }

    await Promise.all([
      sharp(originalAbsolutePath)
        .rotate()
        .resize({ width: 480, withoutEnlargement: true })
        .webp({ quality: 78 })
        .toFile(thumbPath),
      sharp(originalAbsolutePath)
        .rotate()
        .resize({ width: 1600, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(previewPath),
    ]);

    return { generated: true, thumbPath, previewPath };
  } catch (err) {
    console.warn(`[MediaOptimizer] Derivative generation skipped for ${originalAbsolutePath}: ${err.message}`);
    return { generated: false, reason: err.message };
  }
}

/**
 * Resolves a safe derivative path if requested via ?variant=thumb|preview and available.
 * Falls back to null if unavailable or outside uploadsRoot.
 */
function resolveDerivativeIfAvailable(originalAbsolutePath, variant, uploadsRoot) {
  if (!variant || (variant !== 'thumb' && variant !== 'preview')) return null;
  const ext = path.extname(originalAbsolutePath).toLowerCase();
  if (!RASTER_IMAGE_EXTS.has(ext)) return null;

  const candidate = getDerivativePath(originalAbsolutePath, variant);
  if (!candidate) return null;

  const resolvedCandidate = path.resolve(candidate);
  const resolvedRoot = path.resolve(uploadsRoot);
  if (!resolvedCandidate.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolvedCandidate)) {
    return null;
  }
  return resolvedCandidate;
}

module.exports = {
  RASTER_IMAGE_EXTS,
  getDerivativePath,
  generateImageDerivatives,
  resolveDerivativeIfAvailable,
};
