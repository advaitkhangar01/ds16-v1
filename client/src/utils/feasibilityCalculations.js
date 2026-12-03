// client/src/utils/feasibilityCalculations.js
// Lightweight presentation, unit-conversion, and UI reference helpers for Feasibility.
// NOTE: Authoritative engineering and financial math executes strictly in server/services/feasibilityEngine.js
// via /api/projects/:projectId/feasibility and POST /preview. No shadow calculation engine is duplicated here.

export const SQM_TO_SQFT = 10.7639104167;
export const AREA_BALANCE_ROUNDING_TOLERANCE_SQM = 0.05;

export const ROAD_WIDTHS = [9, 12, 15, 18, 24];

export const ROAD_WIDTH_TOTAL_TDR_MAP = {
  9: 0.40,
  12: 0.65,
  15: 0.80,
  18: 0.90,
  24: 1.10
};

export const ROAD_WIDTH_TDR_MAP = {
  9: { regular: 0.20, slum: 0.20, gunthewari: 0.20, gunthewari_regular: 0.10, gunthewari_slum: 0.10 },
  12: { regular: 0.325, slum: 0.325, gunthewari: 0.325, gunthewari_regular: 0.1625, gunthewari_slum: 0.1625 },
  15: { regular: 0.40, slum: 0.40, gunthewari: 0.40, gunthewari_regular: 0.20, gunthewari_slum: 0.20 },
  18: { regular: 0.45, slum: 0.45, gunthewari: 0.45, gunthewari_regular: 0.225, gunthewari_slum: 0.225 },
  24: { regular: 0.55, slum: 0.55, gunthewari: 0.55, gunthewari_regular: 0.275, gunthewari_slum: 0.275 }
};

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
 * UI display helper for TDR split hints before backend /preview resolves.
 * Preserves underlying Road-Width 50/50 split even when Gunthewari eligibility is active
 * (Gunthewari eligibility = 50% of Road Total TDR, split equally into 25% Regular + 25% Slum).
 */
export function deriveTdrSplit(totalTdrFactor, requestedRegularTdr = null, isGunthewari = false) {
  const round4 = (v) => Math.round((v + Number.EPSILON) * 10000) / 10000;
  const total = Math.max(0, round4(parseFloat(totalTdrFactor) || 0));
  const half = round4(total / 2);
  const gunthReg = round4(half * 0.5);
  const gunthSlum = round4(half - gunthReg);

  const defaultRegular = half;
  const defaultSlum = round4(total - defaultRegular);

  if (!isGunthewari && requestedRegularTdr !== null && requestedRegularTdr !== undefined && requestedRegularTdr !== '') {
    const rawReq = parseFloat(requestedRegularTdr);
    if (isNaN(rawReq) || rawReq < 0 || round4(rawReq) > total) {
      return {
        totalTdrFactor: total,
        regularTdrFactor: defaultRegular,
        slumTdrFactor: defaultSlum,
        defaultRegularTdrFactor: defaultRegular,
        defaultSlumTdrFactor: defaultSlum,
        eligibleRegularTdrFactor: defaultRegular,
        eligibleSlumTdrFactor: defaultSlum,
        eligibleTotalTdrFactor: total,
        isRegularTdrOverridden: false,
        isSplitValid: false,
        validationError: `Regular TDR must be between 0 and ${total.toFixed(3)}`
      };
    }
    const roundedReq = round4(rawReq);
    const derivedSlum = round4(total - roundedReq);
    return {
      totalTdrFactor: total,
      regularTdrFactor: roundedReq,
      slumTdrFactor: derivedSlum,
      defaultRegularTdrFactor: defaultRegular,
      defaultSlumTdrFactor: defaultSlum,
      eligibleRegularTdrFactor: roundedReq,
      eligibleSlumTdrFactor: derivedSlum,
      eligibleTotalTdrFactor: total,
      isRegularTdrOverridden: Math.abs(roundedReq - defaultRegular) > 0.0001,
      isSplitValid: true,
      validationError: null
    };
  }

  return {
    totalTdrFactor: total,
    regularTdrFactor: defaultRegular,
    slumTdrFactor: defaultSlum,
    defaultRegularTdrFactor: defaultRegular,
    defaultSlumTdrFactor: defaultSlum,
    eligibleRegularTdrFactor: isGunthewari ? gunthReg : defaultRegular,
    eligibleSlumTdrFactor: isGunthewari ? gunthSlum : defaultSlum,
    eligibleTotalTdrFactor: isGunthewari ? half : total,
    isRegularTdrOverridden: false,
    isSplitValid: true,
    validationError: null
  };
}
