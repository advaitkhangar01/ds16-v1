// client/src/utils/feasibilityCalculations.js
// Lightweight presentation, unit-conversion, and UI reference helpers for Feasibility.
// NOTE: Authoritative engineering and financial math executes strictly in server/services/feasibilityEngine.js
// via /api/projects/:projectId/feasibility and POST /preview. No shadow calculation engine is duplicated here.

export const SQM_TO_SQFT = 10.7639104167;
export const AREA_BALANCE_ROUNDING_TOLERANCE_SQM = 0.05;
import PLOT_CLASSIFICATION_MASTER from '../../../shared/plotClassificationMaster.json';

export { PLOT_CLASSIFICATION_MASTER };
export const PLOT_CLASSIFICATIONS = Object.entries(PLOT_CLASSIFICATION_MASTER.classifications)
  .map(([value, item]) => ({ value, label: item.label }));
export const ROAD_WIDTH_CATEGORIES = PLOT_CLASSIFICATION_MASTER.roadWidthCategories;

/**
 * Determine whether a floor is configured exclusively for parking.
 * Sourced directly from centralised building configuration.
 */
export function isParkingOnlyFloor(floor = {}) {
  const ftype = String(floor.floor_type || '').toLowerCase().trim();
  const utype = String(floor.usage_type || '').toLowerCase().trim();
  const fname = String(floor.floor_name || '').toLowerCase().trim();
  const fkey = String(floor.floor_key || '').toLowerCase().trim();

  if (ftype === 'parking' || utype === 'parking') {
    return true;
  }
  if (ftype === 'habitable' || utype === 'commercial' || utype === 'residential' || utype === 'mixed') {
    return false;
  }
  if (ftype === 'terrace' || ftype === 'service' || utype === 'services' || utype === 'terrace' || fkey === 'terrace') {
    return false;
  }
  if (fname.includes('parking') && !fname.includes('room') && !fname.includes('flat') && !fname.includes('comm') && !fname.includes('shop')) {
    return true;
  }
  if (fkey.startsWith('upper_parking') || fkey.startsWith('basement') || fname.includes('basement')) {
    return true;
  }
  return false;
}

export function toDisplayArea(sqmValue, unitDisplay = 'sq_m') {
  const num = Number(sqmValue);
  if (!Number.isFinite(num)) return 0;
  return unitDisplay === 'sq_ft' ? num * SQM_TO_SQFT : num;
}

export function fromDisplayArea(displayValue, unitDisplay = 'sq_m') {
  if (displayValue === '' || displayValue === null || displayValue === undefined) return '';
  const num = Number(displayValue);
  if (!Number.isFinite(num)) return 0;
  return unitDisplay === 'sq_ft' ? num / SQM_TO_SQFT : num;
}

export function formatArea(sqmValue, unitDisplay = 'sq_m', decimals = 3) {
  const num = toDisplayArea(sqmValue, unitDisplay);
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

export function formatNum(val, decimals = 2) {
  const num = Number(val);
  if (!Number.isFinite(num)) return (0).toFixed(decimals);
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

export function formatINR(val, decimals = 2) {
  const num = Number(val);
  if (!Number.isFinite(num)) return '₹0.00';
  return '₹' + num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

/**
 * Convert Square Metres to Square Feet using the single authoritative SQM_TO_SQFT constant.
 */
export function sqmToSqft(sqm) {
  if (sqm === '' || sqm === null || sqm === undefined) return null;
  const num = Number(sqm);
  if (!Number.isFinite(num)) return null;
  return num * SQM_TO_SQFT;
}

/**
 * Convert Square Feet to Square Metres using the single authoritative SQM_TO_SQFT constant.
 */
export function sqftToSqm(sqft) {
  if (sqft === '' || sqft === null || sqft === undefined) return null;
  const num = Number(sqft);
  if (!Number.isFinite(num)) return null;
  return num / SQM_TO_SQFT;
}

/**
 * Format a numeric area value for converter display up to `maxDecimals` without trailing zeros.
 */
export function formatConverterArea(val, maxDecimals = 4) {
  if (val === '' || val === null || val === undefined) return '';
  const num = Number(val);
  if (!Number.isFinite(num)) return '';
  const factor = Math.pow(10, maxDecimals);
  const rounded = Math.round((num + Number.EPSILON) * factor) / factor;
  return String(rounded);
}

/**
 * Strict numeric parser for Plot Area converter inputs.
 * Preserves empty vs explicit zero distinction and rejects malformed/negative strings.
 */
export function parseStrictAreaInput(raw, { allowZero = false, allowEmpty = false } = {}) {
  const str = raw === undefined || raw === null ? '' : String(raw).trim();
  if (str === '') {
    if (allowEmpty) return { valid: true, isEmpty: true, value: null, error: null };
    return { valid: false, isEmpty: true, value: null, error: 'Plot Area is required.' };
  }
  if (!/^-?\d+(\.\d+)?$/.test(str)) {
    return { valid: false, isEmpty: false, value: null, error: 'Enter a valid numeric area value.' };
  }
  const num = Number(str);
  if (!Number.isFinite(num)) {
    return { valid: false, isEmpty: false, value: null, error: 'Enter a valid finite area value.' };
  }
  if (num < 0) {
    return { valid: false, isEmpty: false, value: null, error: 'Plot Area cannot be negative.' };
  }
  if (!allowZero && num === 0) {
    return { valid: false, isEmpty: false, value: null, error: 'Plot Area must be greater than zero.' };
  }
  return { valid: true, isEmpty: false, value: num, error: null };
}
