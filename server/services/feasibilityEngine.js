// server/services/feasibilityEngine.js
// Authoritative calculation engine for Project Area Statement & Financial Viability
// Implements all Scope-Corrected DS16 rules cleanly from one backend source of truth.

const SQM_TO_SQFT = 10.764;
const AREA_BALANCE_ROUNDING_TOLERANCE_SQM = 0.05;
const ENGINE_VERSION = 'ds16-engine-4.0.0';
const BUSINESS_RULE_VERSION = 'ds16-rules-2026.5';

const DEFAULT_LOBBY_AREA_PCT = 15.0;
const DEFAULT_ESTIMATED_COST_A_RATE = 15000.00;
const DEFAULT_ESTIMATED_COST_B_RATE = 26620.00;
const DEFAULT_CONSULTANTS_FEE_PCT = 0;
const DEFAULT_ADDITIONAL_EXPENSES = {
  minor_expenses: null,
  bpms_staff_charges: 100000.00,
  airport_noc: 25000.00,
  fire_noc: 500000.00,
  entertainment_charges: 300000.00,
  advocate_fees: null,
  extra_stamp_duty: null
};
const PLOT_CLASSIFICATION_MASTER = require('../../shared/plotClassificationMaster.json');

const CLASSIFICATION_CODES = Object.keys(PLOT_CLASSIFICATION_MASTER.classifications);
const ROAD_WIDTH_CATEGORIES = PLOT_CLASSIFICATION_MASTER.roadWidthCategories;
const DEFAULT_CLASSIFICATION = 'nmc';
const DEFAULT_ROAD_WIDTH_CATEGORY = 'below_9';

function normalizePlotClassification(statement = {}) {
  const current = statement.plot_classification;
  if (CLASSIFICATION_CODES.includes(current)) return current;
  return statement.is_gunthewari === true ? 'gunthewari' : DEFAULT_CLASSIFICATION;
}

function normalizeRoadWidthCategory(statement = {}) {
  if (ROAD_WIDTH_CATEGORIES.some((band) => band.value === statement.road_width_category)) {
    return statement.road_width_category;
  }
  const width = parseOptNum(statement.road_width_m);
  if (width === null || width < 9) return DEFAULT_ROAD_WIDTH_CATEGORY;
  if (width < 12) return '9_12';
  if (width < 15) return '12_15';
  if (width < 24) return '15_24';
  if (width < 30) return '24_30';
  return '30_plus';
}

function getPlotClassificationFactors(classification, roadWidthCategory) {
  const selectedClassification = CLASSIFICATION_CODES.includes(classification)
    ? classification
    : DEFAULT_CLASSIFICATION;
  const selectedBand = ROAD_WIDTH_CATEGORIES.some((band) => band.value === roadWidthCategory)
    ? roadWidthCategory
    : DEFAULT_ROAD_WIDTH_CATEGORY;
  return {
    classification: selectedClassification,
    classificationLabel: PLOT_CLASSIFICATION_MASTER.classifications[selectedClassification].label,
    roadWidthCategory: selectedBand,
    roadWidthCategoryLabel: ROAD_WIDTH_CATEGORIES.find((band) => band.value === selectedBand).label,
    ...PLOT_CLASSIFICATION_MASTER.table[selectedClassification][selectedBand]
  };
}

function getConfigVersion(profileName = 'UDCPR_2020_NMC_STANDARD') {
  const key = REGULATORY_PROFILES[profileName] ? profileName : 'UDCPR_2020_NMC_STANDARD';
  return `${key}@${REGULATORY_PROFILES[key].version}`;
}

/**
 * Versioned Regulatory Profiles for Maharashtra State (UDCPR 2020)
 */
const REGULATORY_PROFILES = {
  'UDCPR_2020_NMC_STANDARD': {
    version: '2020.1',
    authority: 'NMC',
    jurisdiction: 'Nagpur',
    ancillaryPct: {
      residential: 0.60,
      commercial: 0.80
    }
  },
  'DS16_LEGACY_CONFIG': {
    version: '2025.1',
    authority: 'NMC',
    jurisdiction: 'Nagpur',
    ancillaryPct: {
      residential: 0.60,
      commercial: 0.80
    }
  }
};

/**
 * Legacy compatibility maps projected from the shared classification master.
 * New calculations resolve directly from that master for every classification.
 */
// Compatibility projections only; calculation and validation read the shared master table.
const ROAD_WIDTH_TOTAL_TDR_MAP = Object.fromEntries(ROAD_WIDTH_CATEGORIES.map((band) => [
  band.value,
  PLOT_CLASSIFICATION_MASTER.table.nmc[band.value].totalTdr
]));
const ROAD_WIDTH_TDR_MAP = Object.fromEntries(ROAD_WIDTH_CATEGORIES.map((band) => [
  band.value,
  PLOT_CLASSIFICATION_MASTER.table.nmc[band.value]
]));

/**
 * Safely parses numeric inputs while preserving explicit 0 and 0.0 values.
 */
function parseNum(val, defaultVal = 0) {
  if (val === undefined || val === null || val === '') return defaultVal;
  const parsed = parseFloat(val);
  return isNaN(parsed) ? defaultVal : parsed;
}

/**
 * Parses optional numeric field, returning null if omitted/empty/NaN and preserving explicit 0.
 */
function parseOptNum(val) {
  if (val === undefined || val === null || val === '') return null;
  const parsed = parseFloat(val);
  return isNaN(parsed) ? null : parsed;
}

function roundTo(val, decimals = 2) {
  const factor = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

/**
 * Derives Regular/Slum 50/50 TDR split from Total TDR Factor, rejecting invalid bounds.
 * Enforces: Regular TDR + Slum TDR = Total TDR Factor.
 */
function deriveTdrSplit(totalTdrFactor, requestedRegularTdr = null) {
  const total = Math.max(0, roundTo(parseFloat(totalTdrFactor) || 0, 4));
  const defaultRegular = roundTo(total / 2, 4);
  const defaultSlum = roundTo(total - defaultRegular, 4);

  if (requestedRegularTdr !== null && requestedRegularTdr !== undefined && requestedRegularTdr !== '') {
    const rawReq = parseFloat(requestedRegularTdr);
    if (isNaN(rawReq)) {
      return {
        totalTdrFactor: total,
        regularTdrFactor: defaultRegular,
        slumTdrFactor: defaultSlum,
        defaultRegularTdrFactor: defaultRegular,
        defaultSlumTdrFactor: defaultSlum,
        isRegularTdrOverridden: false,
        isSplitValid: false,
        validationError: 'Regular TDR factor must be a valid number'
      };
    }
    const roundedReq = roundTo(rawReq, 4);
    if (roundedReq < 0) {
      return {
        totalTdrFactor: total,
        regularTdrFactor: defaultRegular,
        slumTdrFactor: defaultSlum,
        defaultRegularTdrFactor: defaultRegular,
        defaultSlumTdrFactor: defaultSlum,
        isRegularTdrOverridden: false,
        isSplitValid: false,
        validationError: `Regular TDR factor (${roundedReq}) cannot be negative`
      };
    }
    if (roundedReq > total) {
      return {
        totalTdrFactor: total,
        regularTdrFactor: defaultRegular,
        slumTdrFactor: defaultSlum,
        defaultRegularTdrFactor: defaultRegular,
        defaultSlumTdrFactor: defaultSlum,
        isRegularTdrOverridden: false,
        isSplitValid: false,
        validationError: `Regular TDR factor (${roundedReq}) cannot exceed Total TDR factor (${total})`
      };
    }
    const derivedSlum = roundTo(total - roundedReq, 4);
    const isOverridden = Math.abs(roundedReq - defaultRegular) > 0.0001;
    return {
      totalTdrFactor: total,
      regularTdrFactor: roundedReq,
      slumTdrFactor: derivedSlum,
      defaultRegularTdrFactor: defaultRegular,
      defaultSlumTdrFactor: defaultSlum,
      isRegularTdrOverridden: isOverridden,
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
    isRegularTdrOverridden: false,
    isSplitValid: true,
    validationError: null
  };
}

/** Resolve all classification/road-width factors from the shared approved master table. */
function resolvePermissibleTdr(statement = {}) {
  const classification = normalizePlotClassification(statement);
  const roadWidthCategory = normalizeRoadWidthCategory(statement);
  const factors = getPlotClassificationFactors(classification, roadWidthCategory);
  const isGunthewari = classification === 'gunthewari';
  return {
    ...factors,
    isGunthewari,
    roadWidth: parseOptNum(statement.road_width_m),
    isRegularTdrOverridden: false,
    defaultRegularTdrFactor: factors.regularTdr,
    defaultSlumTdrFactor: factors.slumTdr,
    eligibleRegularTdrFactor: factors.regularTdr,
    eligibleSlumTdrFactor: factors.slumTdr,
    eligibleTdrFactor: factors.totalTdr,
    totalTdrFactor: factors.totalTdr,
    regularTdrFactor: factors.regularTdr,
    slumTdrFactor: factors.slumTdr,
    suggestedRoadTdrFactor: factors.totalTdr
  };
}

function isGroundParkingFloor(floor = {}) {
  const fkey = String(floor.floor_key || '').toLowerCase().trim();
  const fname = String(floor.floor_name || '').toLowerCase().trim();
  if (fkey.startsWith('basement') || fname.includes('basement') || fkey.startsWith('upper_parking')) {
    return false;
  }
  const isGround = fkey === 'ground' || fkey.startsWith('ground_') || fname.startsWith('ground') || fname.includes('stilt');
  if (!isGround) return false;
  return isParkingOnlyFloor(floor);
}

/**
 * Check whether a floor contributes vertical height above ground datum toward building height H (Margin H/5).
 * Subterranean Basements, roof Terrace / tank slabs, and Ground Parking / Stilt Parking floors contribute 0m;
 * habitable Ground floors, Upper Parking, and upper habitable floors contribute.
 */
function isHeightContributingFloor(floor = {}) {
  const fkey = String(floor.floor_key || '').toLowerCase();
  const fname = String(floor.floor_name || '').toLowerCase();
  const ftype = String(floor.floor_type || '').toLowerCase();
  if (fkey.startsWith('basement') || fname.includes('basement')) return false;
  if (ftype === 'terrace' || fkey === 'terrace' || fname.includes('terrace')) return false;
  if (isGroundParkingFloor(floor)) return false;
  return true;
}

/**
 * Determine whether a floor is configured exclusively for parking.
 * Applies to:
 * - Basement floors used exclusively for parking.
 * - Ground floors used exclusively for parking (e.g. Stilt parking).
 * - Upper parking floors used exclusively for parking (e.g. podium/upper parking).
 *
 * Rules:
 * 1. A floor is considered parking-only only when its configured use explicitly identifies it as exclusively parking.
 * 2. Ground floors with residential, commercial, or mixed use are NOT parking-only.
 * 3. Non-habitable terrace or service levels are NOT parking-only (they are terrace/services).
 */
function isParkingOnlyFloor(floor = {}) {
  const ftype = String(floor.floor_type || '').toLowerCase().trim();
  const utype = String(floor.usage_type || '').toLowerCase().trim();
  const fname = String(floor.floor_name || '').toLowerCase().trim();
  const fkey = String(floor.floor_key || '').toLowerCase().trim();

  // 1. Explicit parking in floor_type or usage_type
  if (ftype === 'parking' || utype === 'parking') {
    return true;
  }

  // 2. Explicit habitable or commercial/residential/mixed override
  if (ftype === 'habitable' || utype === 'commercial' || utype === 'residential' || utype === 'mixed') {
    return false;
  }

  // 3. Terrace or service floor types are separate non-habitable categories
  if (ftype === 'terrace' || ftype === 'service' || utype === 'services' || utype === 'terrace' || fkey === 'terrace') {
    return false;
  }

  // 4. Stilt / Upper parking / Basement designations where not explicitly configured as habitable
  if (fname.includes('parking') && !fname.includes('room') && !fname.includes('flat') && !fname.includes('comm') && !fname.includes('shop')) {
    return true;
  }

  if (fkey.startsWith('upper_parking') || fkey.startsWith('basement') || fname.includes('basement')) {
    // If not flagged as habitable, basements default to parking
    return true;
  }

  return false;
}

/**
 * Authoritative validation of Area Statement and optional Floor inputs (never silently clamps invalid values).
 */
function validateAreaStatementInputs(statement = {}, floors = [], options = {}) {
  const { skipMixedAllocValidation = false } = options;
  const numericFields = [
    ['plot_area_sqm', 'Area Of Plot'],
    ['dp_deductions_sqm', 'Deductions For Proposed D.P.'],
    ['basic_fsi_factor', 'Basic FSI factor'],
    ['paid_fsi_factor', 'Premium FSI factor'],
    ['proposed_paid_fsi_factor', 'Proposed Premium FSI factor'],
    ['proposed_regular_tdr_factor', 'Proposed Regular TDR factor'],
    ['proposed_slum_tdr_factor', 'Proposed Slum TDR factor'],
    ['primary_fsi_residential_pct', 'Residential Primary FSI allocation (%)'],
    ['primary_fsi_commercial_pct', 'Commercial Primary FSI allocation (%)'],
    ['road_width_m', 'Road width'],
    ['proposed_residential_ancillary_sqm', 'Proposed Residential Ancillary Area'],
    ['proposed_commercial_ancillary_sqm', 'Proposed Commercial Ancillary Area'],
    ['lobby_area_pct', 'Lobby Area Percentage']
  ];
  for (const [key, label] of numericFields) {
    const raw = statement[key];
    if (raw !== undefined && raw !== null && raw !== '') {
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) {
        return { valid: false, error: `${label} must be a valid finite number.` };
      }
    }
  }
  const plotArea = parseOptNum(statement.plot_area_sqm);
  const dpDed = parseOptNum(statement.dp_deductions_sqm);
  const basicFsi = parseOptNum(statement.basic_fsi_factor);
  const paidFsi = parseOptNum(statement.paid_fsi_factor);
  const propPaidFsi = parseOptNum(statement.proposed_paid_fsi_factor);
  const propRegTdr = parseOptNum(statement.proposed_regular_tdr_factor);
  const propSlumTdr = parseOptNum(statement.proposed_slum_tdr_factor);
  const primaryResPct = parseOptNum(statement.primary_fsi_residential_pct);
  const primaryCommPct = parseOptNum(statement.primary_fsi_commercial_pct);
  const roadWidth = parseOptNum(statement.road_width_m);
  const classificationInput = statement.plot_classification;
  if (classificationInput !== undefined && !CLASSIFICATION_CODES.includes(classificationInput)) {
    return { valid: false, error: 'Invalid plot classification. Choose NMC, NMRDA, or Gunthewari Plot Development.' };
  }
  const roadCategoryInput = statement.road_width_category;
  if (roadCategoryInput !== undefined && !ROAD_WIDTH_CATEGORIES.some((band) => band.value === roadCategoryInput)) {
    return { valid: false, error: 'Invalid road-width category.' };
  }

  if (plotArea !== null && plotArea < 0) {
    return { valid: false, error: 'Area Of Plot cannot be negative.' };
  }
  if (dpDed !== null && dpDed < 0) {
    return { valid: false, error: 'Deductions For Proposed D.P. cannot be negative.' };
  }
  const effectivePlot = plotArea ?? 0;
  const effectiveDp = dpDed ?? 0;
  if (effectiveDp > effectivePlot + 0.0001) {
    return {
      valid: false,
      error: `Deductions For Proposed D.P. (${effectiveDp}) cannot exceed Area Of Plot (${effectivePlot}). Net Plotable Area cannot be negative.`
    };
  }

  if (statement.road_width_category !== undefined && !ROAD_WIDTH_CATEGORIES.some((band) => band.value === statement.road_width_category)) {
    return { valid: false, error: 'Invalid road-width category.' };
  }
  if (roadWidth !== null && roadWidth < 0) {
    return { valid: false, error: 'Road width cannot be negative.' };
  }

  if (basicFsi !== null && basicFsi < 0) {
    return { valid: false, error: 'Basic FSI factor cannot be negative.' };
  }
  if (paidFsi !== null && paidFsi < 0) {
    return { valid: false, error: 'Premium FSI factor cannot be negative.' };
  }
  if (primaryResPct !== null && (primaryResPct < 0 || primaryResPct > 100)) {
    return { valid: false, error: 'Residential Primary FSI allocation (%) must be between 0 and 100.' };
  }
  if (primaryCommPct !== null && (primaryCommPct < 0 || primaryCommPct > 100)) {
    return { valid: false, error: 'Commercial Primary FSI allocation (%) must be between 0 and 100.' };
  }

  const rawUse = String(statement.building_use || 'Residential').trim().toLowerCase();
  if (!skipMixedAllocValidation && rawUse.includes('mixed')) {
    if (primaryResPct !== null && primaryCommPct !== null) {
      if (Math.abs((primaryResPct + primaryCommPct) - 100) > 0.01) {
        return {
          valid: false,
          error: `Mixed-Use Primary FSI allocations must total 100% (Residential ${primaryResPct}% + Commercial ${primaryCommPct}% = ${roundTo(primaryResPct + primaryCommPct, 2)}%).`
        };
      }
      if (primaryResPct <= 0 || primaryCommPct <= 0) {
        return {
          valid: false,
          error: 'Mixed Use requires both Residential and Commercial allocations to be greater than 0%. Select Residential or Commercial instead.'
        };
      }
    } else if (primaryResPct !== null && (primaryResPct <= 0 || primaryResPct >= 100)) {
      return {
        valid: false,
        error: 'Mixed Use requires both Residential and Commercial allocations to be greater than 0%. Select Residential or Commercial instead.'
      };
    } else if (primaryCommPct !== null && (primaryCommPct <= 0 || primaryCommPct >= 100)) {
      return {
        valid: false,
        error: 'Mixed Use requires both Residential and Commercial allocations to be greater than 0%. Select Residential or Commercial instead.'
      };
    }
  }

  const masterFactors = resolvePermissibleTdr(statement);
  const paidLimit = masterFactors.premiumFsi ?? 0;
  if (propPaidFsi !== null) {
    if (propPaidFsi < 0) {
      return { valid: false, error: 'Proposed Premium FSI factor cannot be negative.' };
    }
    if (propPaidFsi > paidLimit + 0.0001) {
      return { valid: false, error: `Proposed Premium FSI factor (${propPaidFsi}) cannot exceed the ${masterFactors.premiumFsi === null ? 'not-applicable' : 'eligible'} factor (${paidLimit}) for ${masterFactors.classificationLabel}, ${masterFactors.roadWidthCategoryLabel}.` };
    }
  }

  const matrix = resolvePermissibleTdr(statement);
  const proposedPremium = propPaidFsi ?? 0;
  const proposedRegular = propRegTdr ?? 0;
  const proposedSlum = propSlumTdr ?? 0;
  const premiumLimit = matrix.premiumFsi ?? 0;
  if (proposedPremium > premiumLimit + 0.0000001) {
    return { valid: false, error: `Proposed Premium FSI (${proposedPremium}) cannot exceed the ${matrix.premiumFsi === null ? 'not-applicable' : 'eligible'} factor (${premiumLimit}) for ${matrix.classificationLabel}, ${matrix.roadWidthCategoryLabel}.` };
  }
  if (proposedRegular < 0 || proposedRegular > matrix.regularTdr + 0.0000001) {
    return { valid: false, error: `Proposed Regular TDR (${proposedRegular}) must be between 0 and ${matrix.regularTdr} for ${matrix.classificationLabel}, ${matrix.roadWidthCategoryLabel}.` };
  }
  if (proposedSlum < 0 || proposedSlum > matrix.slumTdr + 0.0000001) {
    return { valid: false, error: `Proposed Slum TDR (${proposedSlum}) must be between 0 and ${matrix.slumTdr} for ${matrix.classificationLabel}, ${matrix.roadWidthCategoryLabel}.` };
  }
  if (proposedRegular + proposedSlum > matrix.totalTdr + 0.0000001) {
    return { valid: false, error: `Combined proposed TDR (${roundTo(proposedRegular + proposedSlum, 4)}) cannot exceed ${matrix.totalTdr} for ${matrix.classificationLabel}, ${matrix.roadWidthCategoryLabel}.` };
  }

  // Validate independent Proposed Residential & Commercial Ancillary Areas (against permissible potential)
  const propResAnc = parseOptNum(statement.proposed_residential_ancillary_sqm);
  const propCommAnc = parseOptNum(statement.proposed_commercial_ancillary_sqm);
  if (propResAnc !== null && propResAnc < 0) {
    return { valid: false, error: 'Proposed Residential Ancillary Area cannot be negative.' };
  }
  if (propCommAnc !== null && propCommAnc < 0) {
    return { valid: false, error: 'Proposed Commercial Ancillary Area cannot be negative.' };
  }
  if (propResAnc !== null || propCommAnc !== null) {
    const plotable = roundTo(effectivePlot - effectiveDp, 4);
    const tdrPerm = resolvePermissibleTdr(statement);
    const permTotalBuiltup = plotable * (tdrPerm.basicFsi + (tdrPerm.premiumFsi ?? 0) + tdrPerm.totalTdr);
    const resAncPct = parseNum(statement.ancillary_residential_pct, 0.60);
    const commAncPct = parseNum(statement.ancillary_commercial_pct, 0.80);

    let allocResPct = 100;
    let allocCommPct = 0;
    if (rawUse.includes('mixed')) {
      allocResPct = primaryResPct ?? (primaryCommPct !== null ? (100 - primaryCommPct) : 50);
      allocCommPct = primaryCommPct ?? (100 - allocResPct);
    } else if (rawUse.includes('comm')) {
      allocResPct = 0;
      allocCommPct = 100;
    }
    const maxPermResAnc = roundTo(permTotalBuiltup * (allocResPct / 100) * resAncPct, 2);
    const maxPermCommAnc = roundTo(permTotalBuiltup * (allocCommPct / 100) * commAncPct, 2);

    if (propResAnc !== null && propResAnc > maxPermResAnc + 0.01) {
      return {
        valid: false,
        error: `Proposed Residential Ancillary (${propResAnc} sq m) cannot exceed Permissible Residential Ancillary (${maxPermResAnc} sq m) (exceeded by ${roundTo(propResAnc - maxPermResAnc, 2)} sq m).`
      };
    }
    if (propCommAnc !== null && propCommAnc > maxPermCommAnc + 0.01) {
      return {
        valid: false,
        error: `Proposed Commercial Ancillary (${propCommAnc} sq m) cannot exceed Permissible Commercial Ancillary (${maxPermCommAnc} sq m) (exceeded by ${roundTo(propCommAnc - maxPermCommAnc, 2)} sq m).`
      };
    }
  }

  const lobbyAreaPct = parseOptNum(statement.lobby_area_pct);
  if (lobbyAreaPct !== null && (lobbyAreaPct < 0 || lobbyAreaPct > 100)) {
    return { valid: false, error: 'Lobby Area Percentage must be between 0 and 100.' };
  }

  // Validate floor inputs if supplied (Lobby <= P-Line, non-negative height/pline, non-negative integer units)
  if (Array.isArray(floors)) {
    for (const fl of floors) {
      if (!fl || fl.is_active === false) continue;
      const fname = fl.floor_name || 'Floor';
      const h = parseOptNum(fl.height_meters);
      if (h !== null && h < 0) {
        return { valid: false, error: `${fname}: Height cannot be negative.` };
      }
      const pline = parseOptNum(fl.pline_area_sqm);
      if (pline !== null && pline < 0) {
        return { valid: false, error: `${fname}: P-Line Area cannot be negative.` };
      }
      const isLobbyOv = Boolean(fl.is_lobby_overridden);
      const lobby = parseOptNum(fl.lobby_area_sqm);
      if (lobby !== null && lobby < 0) {
        return { valid: false, error: `${fname}: Lobby Area cannot be negative.` };
      }
      if (isLobbyOv && pline !== null && lobby !== null && lobby > pline + 0.0001) {
        return { valid: false, error: `${fname}: Lobby Area (${lobby} sq m) cannot exceed P-Line Area (${pline} sq m).` };
      }
      if (fl.no_of_units !== undefined && fl.no_of_units !== null && fl.no_of_units !== '') {
        const uNum = Number(fl.no_of_units);
        if (!Number.isFinite(uNum) || !Number.isInteger(uNum) || uNum < 0) {
          return { valid: false, error: `${fname}: No. of Units must be a non-negative integer.` };
        }
      }
    }
  }

  return { valid: true, error: null };
}

/**
 * Legacy helper retained only as deprecated no-crash export for external callers if any.
 */
function calculateParkingRequirements() {
  return { excludedFromScope: true };
}

/**
 * Distribute target proposed P-Line directly and equally across applicable floors
 */
function distributePlineEqually(targetTotalPline, floors = []) {
  const targetPline = Math.max(0, parseFloat(targetTotalPline) || 0);
  const assignedMap = new Map();

  const eligibleFloors = (floors || []).filter(f => !isParkingOnlyFloor(f) && f.floor_type !== 'terrace' && f.floor_type !== 'service');

  if (!eligibleFloors || eligibleFloors.length === 0) {
    return { assignedMap, isPlineInconsistent: false, plineInconsistencyMessage: null };
  }

  const isFloorOverridden = (f) => {
    if (f.is_pline_overridden === true) return true;
    if (f.is_pline_overridden === false) return false;
    return !f.floor_key && parseFloat(f.pline_area_sqm) > 0;
  };

  const overriddenFloors = eligibleFloors.filter(isFloorOverridden);
  const unoverriddenFloors = eligibleFloors.filter(f => !isFloorOverridden(f));

  let sumOverriddenPline = 0;
  for (const f of overriddenFloors) {
    const plineVal = parseFloat(f.pline_area_sqm) || 0;
    sumOverriddenPline += plineVal;
    assignedMap.set(f.id || f.floor_key || f.floor_name, {
      pline: plineVal,
      is_overridden: true
    });
  }

  sumOverriddenPline = roundTo(sumOverriddenPline, 2);
  const isPlineInconsistent = (sumOverriddenPline > targetPline) && (targetPline > 0);
  const plineInconsistencyMessage = isPlineInconsistent
    ? `Total overridden floor P-Line (${sumOverriddenPline.toFixed(2)} sq m) exceeds project proposed P-Line (${targetPline.toFixed(2)} sq m)`
    : null;

  const remainingPline = Math.max(0, targetPline - sumOverriddenPline);
  const N = unoverriddenFloors.length;

  if (N > 0) {
    const remainingCents = Math.round(remainingPline * 100);
    const baseCents = Math.floor(remainingCents / N);
    let remainderCents = remainingCents - (baseCents * N);

    for (let i = 0; i < N; i++) {
      const floor = unoverriddenFloors[i];
      let cents = baseCents;
      if (remainderCents > 0) {
        cents += 1;
        remainderCents -= 1;
      } else if (remainderCents < 0) {
        cents -= 1;
        remainderCents += 1;
      }

      const floorPline = cents / 100;
      assignedMap.set(floor.id || floor.floor_key || floor.floor_name || i, {
        pline: floorPline,
        is_overridden: false
      });
    }
  }

  return { assignedMap, isPlineInconsistent, plineInconsistencyMessage };
}

/**
 * Distribute target proposed Primary FSI across applicable floors with cent-level reconciliation
 * and compute floor-specific ancillary areas (60% Residential, 80% Commercial).
 */
function distributeFsiAndAncillary(targetTotalFsi, applicableFloors = [], options = {}) {
  const targetFsi = Math.max(0, parseFloat(targetTotalFsi) || 0);
  const assignedMap = new Map();

  const resAncillaryPct = options.resAncillaryPct !== undefined ? options.resAncillaryPct : 0.60;
  const commAncillaryPct = options.commAncillaryPct !== undefined ? options.commAncillaryPct : 0.80;

  const eligibleFloors = (applicableFloors || []).filter(f => !isParkingOnlyFloor(f) && f.floor_type !== 'terrace' && f.floor_type !== 'service');

  if (!eligibleFloors || eligibleFloors.length === 0) {
    return { assignedMap, isPlineInconsistent: false, plineInconsistencyMessage: null };
  }

  const isFloorOverridden = (f) => {
    if (f.is_pline_overridden === true) return true;
    if (f.is_pline_overridden === false) return false;
    return !f.floor_key && parseFloat(f.pline_area_sqm) > 0;
  };

  const getMultiplier = (f) => {
    const u = (f.usage_type || options.defaultUsage || 'Residential').toLowerCase();
    return u.includes('comm') ? (1 + commAncillaryPct) : (1 + resAncillaryPct);
  };

  const getAncillaryPct = (f) => {
    const u = (f.usage_type || options.defaultUsage || 'Residential').toLowerCase();
    return u.includes('comm') ? commAncillaryPct : resAncillaryPct;
  };

  const overriddenFloors = eligibleFloors.filter(isFloorOverridden);
  const unoverriddenFloors = eligibleFloors.filter(f => !isFloorOverridden(f));

  let sumOverriddenFsi = 0;

  for (const f of overriddenFloors) {
    const plineVal = parseFloat(f.pline_area_sqm) || 0;
    const mult = getMultiplier(f);
    const pct = getAncillaryPct(f);

    const floorFsi = mult > 0 ? (plineVal / mult) : 0;
    const floorAncillary = plineVal - floorFsi;

    sumOverriddenFsi += floorFsi;

    assignedMap.set(f.id || f.floor_key || f.floor_name, {
      fsi: roundTo(floorFsi, 4),
      ancillary: roundTo(floorAncillary, 2),
      pline: plineVal,
      is_overridden: true,
      ancillary_pct: pct
    });
  }

  const isPlineInconsistent = (sumOverriddenFsi > targetFsi + 0.01) && (targetFsi > 0);
  const plineInconsistencyMessage = isPlineInconsistent
    ? `Total overridden floor FSI (${sumOverriddenFsi.toFixed(2)} sq m) exceeds project proposed FSI (${targetFsi.toFixed(2)} sq m)`
    : null;

  const remainingFsi = Math.max(0, targetFsi - sumOverriddenFsi);
  const N = unoverriddenFloors.length;

  if (N === 1) {
    const floor = unoverriddenFloors[0];
    const floorFsi = remainingFsi;
    const pct = getAncillaryPct(floor);
    const floorAncillary = floorFsi * pct;
    const floorPline = floorFsi + floorAncillary;

    assignedMap.set(floor.id || floor.floor_key || floor.floor_name || 0, {
      fsi: floorFsi,
      ancillary: floorAncillary,
      pline: floorPline,
      is_overridden: false,
      ancillary_pct: pct
    });
  } else if (N > 1) {
    const remainingBasisPts = Math.round(remainingFsi * 10000);
    const basePts = Math.floor(remainingBasisPts / N);
    let remainderPts = remainingBasisPts - (basePts * N);

    for (let i = 0; i < N; i++) {
      const floor = unoverriddenFloors[i];
      let pts = basePts;
      if (remainderPts > 0) {
        pts += 1;
        remainderPts -= 1;
      } else if (remainderPts < 0) {
        pts -= 1;
        remainderPts += 1;
      }

      const floorFsi = pts / 10000;
      const pct = getAncillaryPct(floor);
      const floorAncillary = floorFsi * pct;
      const floorPline = floorFsi + floorAncillary;

      assignedMap.set(floor.id || floor.floor_key || floor.floor_name || i, {
        fsi: floorFsi,
        ancillary: floorAncillary,
        pline: floorPline,
        is_overridden: false,
        ancillary_pct: pct
      });
    }
  }

  return { assignedMap, isPlineInconsistent, plineInconsistencyMessage };
}

/**
 * Authoritative Area Statement & Floor-wise P-Line Calculation Engine
 */
function calculateAreaMetrics(statement = {}, floors = []) {
  // 1. Independent Plot & Survey Baseline (FR-02)
  const plotAreaSqm = parseNum(statement.plot_area_sqm, 0);
  const citySurveyAreaSqm = parseNum(statement.city_survey_area_sqm, 0);
  const siteAreaSqm = parseNum(statement.site_area_sqm, 0);
  const dpDeductionsSqm = parseNum(statement.dp_deductions_sqm, 0);
  const existingBuiltup = parseNum(statement.existing_builtup_area_sqm, 0);

  // Approved Formula (Section 4): Net Plotable Area = Plot Area − Proposed DP Deductions (never silently clamped)
  const plotableAreaSqm = roundTo(plotAreaSqm - dpDeductionsSqm, 4);

  // 2. Permissible FSI & TDR Factors (FR-03, FR-04, FR-06, FR-07, FR-08)
  const tdrPermissible = resolvePermissibleTdr(statement);
  const basicFsiFactor = tdrPermissible.basicFsi;
  const premiumFsiFactor = tdrPermissible.premiumFsi;
  const paidFsiFactor = premiumFsiFactor ?? 0;
  const {
    classification,
    classificationLabel,
    roadWidthCategory,
    roadWidthCategoryLabel,
    basicFsi,
    premiumFsi,
    isGunthewari,
    roadWidth,
    totalTdrFactor,
    regularTdrFactor,
    slumTdrFactor,
    defaultRegularTdrFactor,
    defaultSlumTdrFactor,
    isRegularTdrOverridden,
    eligibleRegularTdrFactor,
    eligibleSlumTdrFactor,
    eligibleTdrFactor,
    suggestedRoadTdrFactor
  } = tdrPermissible;
  const permissibleTdrFactor = eligibleTdrFactor;

  // 3. Building Use & Ancillary Configuration (FR-11)
  const rawBuildingUse = (statement.building_use || 'Residential').trim();
  const lowerUse = rawBuildingUse.toLowerCase();
  const isMixedUse = lowerUse.includes('mixed');
  const isCommercial = !isMixedUse && lowerUse.includes('comm');
  const isResidential = !isMixedUse && !isCommercial;
  const buildingUse = isMixedUse ? 'Mixed Use' : (isCommercial ? 'Commercial' : 'Residential');

  const resAncillaryPct = parseNum(statement.ancillary_residential_pct, 0.60);
  const commAncillaryPct = parseNum(statement.ancillary_commercial_pct, 0.80);

  const rawDividingFactor = parseNum(statement.dividing_factor, 1.6);
  const dividingFactor = rawDividingFactor > 0 ? rawDividingFactor : 1.6;

  // 4. Floor Classification (strictly sourced from active floors)
  const activeFloors = (floors || []).filter(f => f.is_active !== false);

  const getFloorUsage = (f) => {
    if (isParkingOnlyFloor(f)) return 'Parking';

    const ft = (f.floor_type || '').toLowerCase();
    if (ft === 'terrace') return 'Terrace';
    if (ft === 'service') return 'Services';

    const fname = (f.floor_name || '').toLowerCase();
    if (fname.includes('terrace')) return 'Terrace';
    if (fname.includes('service')) return 'Services';

    const u = (f.usage_type || '').toLowerCase();
    if (u.includes('comm') || fname.includes('shop') || fname.includes('office') || fname.includes('commercial')) {
      return 'Commercial';
    }
    if (u.includes('res') || fname.includes('residential') || fname.includes('flat')) {
      return 'Residential';
    }

    if (isCommercial) return 'Commercial';
    if (isResidential) return 'Residential';

    return 'Residential';
  };

  const applicableHabitableFloors = activeFloors.filter(f => {
    if (isParkingOnlyFloor(f)) return false;
    const u = getFloorUsage(f);
    return u === 'Commercial' || u === 'Residential';
  });

  const N_habitable = applicableHabitableFloors.length;
  const commFloors = [];
  const resFloors = [];
  applicableHabitableFloors.forEach(f => {
    if (getFloorUsage(f) === 'Commercial') commFloors.push(f);
    else resFloors.push(f);
  });
  const N_comm = commFloors.length;
  const N_res = resFloors.length;

  // Explicit Mixed-Use Primary FSI Allocation totaling 100% (FR-11)
  const explicitResPct = parseOptNum(statement.primary_fsi_residential_pct);
  const explicitCommPct = parseOptNum(statement.primary_fsi_commercial_pct);
  let primaryFsiResidentialPct = 100;
  let primaryFsiCommercialPct = 0;
  let isPrimaryFsiSplitExplicit = false;

  if (isResidential) {
    primaryFsiResidentialPct = 100;
    primaryFsiCommercialPct = 0;
  } else if (isCommercial) {
    primaryFsiResidentialPct = 0;
    primaryFsiCommercialPct = 100;
  } else {
    if (explicitResPct !== null) {
      primaryFsiResidentialPct = Math.max(0, Math.min(100, roundTo(explicitResPct, 2)));
      primaryFsiCommercialPct = roundTo(100 - primaryFsiResidentialPct, 2);
      isPrimaryFsiSplitExplicit = true;
    } else if (explicitCommPct !== null) {
      primaryFsiCommercialPct = Math.max(0, Math.min(100, roundTo(explicitCommPct, 2)));
      primaryFsiResidentialPct = roundTo(100 - primaryFsiCommercialPct, 2);
      isPrimaryFsiSplitExplicit = true;
    } else if (N_habitable > 0) {
      primaryFsiResidentialPct = roundTo((N_res / N_habitable) * 100, 4);
      primaryFsiCommercialPct = roundTo(100 - primaryFsiResidentialPct, 4);
    } else {
      primaryFsiResidentialPct = 50;
      primaryFsiCommercialPct = 50;
    }
  }

  // Also normalize explicit Res + Comm Mixed Use fallback if primary_fsi_commercial_pct set alongside residential
  if (isMixedUse && explicitResPct !== null && explicitCommPct !== null) {
    primaryFsiResidentialPct = Math.max(0, Math.min(100, roundTo(explicitResPct, 2)));
    primaryFsiCommercialPct = Math.max(0, Math.min(100, roundTo(explicitCommPct, 2)));
  }

  // 5. Permissible Areas & Ancillary (FR-03, FR-04, FR-11, Section 4.3 Eligibility)
  const permissibleFsiSqm = plotableAreaSqm * basicFsiFactor;
  const permissiblePaidFsiSqm = plotableAreaSqm * paidFsiFactor;
  const underlyingRegularTdrSqm = plotableAreaSqm * regularTdrFactor;
  const underlyingSlumTdrSqm = plotableAreaSqm * slumTdrFactor;
  const underlyingTotalTdrSqm = plotableAreaSqm * totalTdrFactor;
  const permissibleRegularTdrSqm = plotableAreaSqm * eligibleRegularTdrFactor;
  const permissibleSlumTdrSqm = plotableAreaSqm * eligibleSlumTdrFactor;
  const permissibleTdrSqm = permissibleRegularTdrSqm + permissibleSlumTdrSqm;
  const permissibleTotalBuiltupSqm = permissibleFsiSqm + permissiblePaidFsiSqm + permissibleTdrSqm;
  const permissibleTotalFsi = plotableAreaSqm > 0 ? permissibleTotalBuiltupSqm / plotableAreaSqm : 0;

  const commRatio = primaryFsiCommercialPct / 100;
  const resRatio = primaryFsiResidentialPct / 100;

  const permissibleCommercialFsiSqm = permissibleTotalBuiltupSqm * commRatio;
  const permissibleResidentialFsiSqm = permissibleTotalBuiltupSqm * resRatio;
  const permissibleCommercialAncillarySqm = permissibleCommercialFsiSqm * commAncillaryPct;
  const permissibleResidentialAncillarySqm = permissibleResidentialFsiSqm * resAncillaryPct;
  const permissibleTotalAncillarySqm = permissibleCommercialAncillarySqm + permissibleResidentialAncillarySqm;
  const permissiblePlineTotalSqm = permissibleTotalBuiltupSqm + permissibleTotalAncillarySqm;

  // 6. Auto-Suggested vs Architect-Edited Proposed Premium FSI & TDR Consumption (FR-05, FR-09)
  // Never automatically consume 100% of permissible Premium FSI or TDR: default suggestion = 0 unless P-Line demand exceeds Basic FSI.
  const isProposedPlineOverridden = Boolean(statement.is_proposed_pline_overridden);
  const totalProposedPlineOverrideSqm = parseOptNum(statement.total_proposed_pline_override_sqm);

  const isFloorOverridden = (f) => {
    if (f.is_pline_overridden === true) return true;
    if (f.is_pline_overridden === false) return false;
    return !f.floor_key && parseFloat(f.pline_area_sqm) > 0;
  };
  const allHabitableOverridden = N_habitable > 0 && applicableHabitableFloors.every(isFloorOverridden);

  let designPrimaryFsiNeededSqm = null;
  if (isProposedPlineOverridden && totalProposedPlineOverrideSqm !== null) {
    const weightedMultiplier = (commRatio * (1 + commAncillaryPct)) + (resRatio * (1 + resAncillaryPct));
    designPrimaryFsiNeededSqm = weightedMultiplier > 0 ? (totalProposedPlineOverrideSqm / weightedMultiplier) : 0;
  } else if (allHabitableOverridden) {
    designPrimaryFsiNeededSqm = applicableHabitableFloors.reduce((acc, f) => {
      const u = getFloorUsage(f);
      const mult = u === 'Commercial' ? (1 + commAncillaryPct) : (1 + resAncillaryPct);
      return acc + (parseNum(f.pline_area_sqm, 0) / mult);
    }, 0);
  }

  let suggestedPaidFsiFactor = 0;
  let suggestedRegularTdrFactor = 0;
  let suggestedSlumTdrFactor = 0;

  if (designPrimaryFsiNeededSqm !== null && plotableAreaSqm > 0) {
    const additionalFsiNeeded = Math.max(0, designPrimaryFsiNeededSqm - permissibleFsiSqm);
    const additionalFactorNeeded = additionalFsiNeeded / plotableAreaSqm;

    suggestedPaidFsiFactor = Math.min(paidFsiFactor, roundTo(additionalFactorNeeded, 4));
    const remainingAfterPaid = Math.max(0, additionalFactorNeeded - suggestedPaidFsiFactor);
    const neededTdrTotal = Math.min(eligibleTdrFactor, roundTo(remainingAfterPaid, 4));

    if (eligibleTdrFactor > 0) {
      suggestedRegularTdrFactor = Math.min(
        eligibleRegularTdrFactor,
        roundTo(neededTdrTotal * (eligibleRegularTdrFactor / eligibleTdrFactor), 4)
      );
      let rawSlum = roundTo(neededTdrTotal - suggestedRegularTdrFactor, 4);
      if (rawSlum > eligibleSlumTdrFactor) {
        const excess = roundTo(rawSlum - eligibleSlumTdrFactor, 4);
        suggestedRegularTdrFactor = Math.min(eligibleRegularTdrFactor, roundTo(suggestedRegularTdrFactor + excess, 4));
        rawSlum = eligibleSlumTdrFactor;
      }
      suggestedSlumTdrFactor = Math.max(0, rawSlum);
    }
  }
  const suggestedTdrFactor = roundTo(suggestedRegularTdrFactor + suggestedSlumTdrFactor, 4);

  // Apply explicit architect edits to Proposed Premium FSI & TDR consumption (no silent clamping)
  const rawProposedPaidFactor = parseOptNum(statement.proposed_paid_fsi_factor);
  const effectiveProposedPaidFsiFactor = rawProposedPaidFactor !== null
    ? roundTo(rawProposedPaidFactor, 4)
    : suggestedPaidFsiFactor;
  const isProposedPaidFsiEdited = rawProposedPaidFactor !== null && Math.abs(effectiveProposedPaidFsiFactor - suggestedPaidFsiFactor) > 0.0001;

  const rawProposedRegTdr = parseOptNum(statement.proposed_regular_tdr_factor);
  const rawProposedSlumTdr = parseOptNum(statement.proposed_slum_tdr_factor);
  const legacyProposedTdr = parseOptNum(statement.proposed_tdr_factor);

  let effectiveProposedRegularTdrFactor = suggestedRegularTdrFactor;
  let effectiveProposedSlumTdrFactor = suggestedSlumTdrFactor;
  let isProposedTdrEdited = false;

  if (rawProposedRegTdr !== null || rawProposedSlumTdr !== null) {
    effectiveProposedRegularTdrFactor = rawProposedRegTdr !== null
      ? roundTo(rawProposedRegTdr, 4)
      : suggestedRegularTdrFactor;
    effectiveProposedSlumTdrFactor = rawProposedSlumTdr !== null
      ? roundTo(rawProposedSlumTdr, 4)
      : suggestedSlumTdrFactor;
    isProposedTdrEdited =
      Math.abs(effectiveProposedRegularTdrFactor - suggestedRegularTdrFactor) > 0.0001 ||
      Math.abs(effectiveProposedSlumTdrFactor - suggestedSlumTdrFactor) > 0.0001;
  } else if (
    legacyProposedTdr !== null &&
    legacyProposedTdr > 0 &&
    statement.total_tdr_factor === undefined &&
    Math.abs(legacyProposedTdr - suggestedTdrFactor) > 0.0001
  ) {
    // Legacy compatibility (e.g. sample proposed_tdr_factor = 0.545 vs 0.65)
    const legacyFactor = roundTo(legacyProposedTdr, 4);
    if (eligibleTdrFactor > 0) {
      effectiveProposedRegularTdrFactor = roundTo(legacyFactor * (eligibleRegularTdrFactor / eligibleTdrFactor), 4);
      effectiveProposedSlumTdrFactor = roundTo(legacyFactor - effectiveProposedRegularTdrFactor, 4);
    }
    isProposedTdrEdited = true;
  }

  const totalProposedTdrFactor = roundTo(effectiveProposedRegularTdrFactor + effectiveProposedSlumTdrFactor, 4);

  // Calculated (Auto-Suggested) vs Effective (Consumed/Chargeable) vs Remaining Eligible Areas
  const proposedBasicFsiSqm = permissibleFsiSqm;
  const calculatedProposedPaidFsiSqm = plotableAreaSqm * suggestedPaidFsiFactor;
  const proposedPaidFsiSqm = plotableAreaSqm * effectiveProposedPaidFsiFactor;
  const remainingPaidFsiFactor = roundTo(Math.max(0, paidFsiFactor - effectiveProposedPaidFsiFactor), 4);
  const remainingPaidFsiSqm = roundTo(Math.max(0, permissiblePaidFsiSqm - proposedPaidFsiSqm), 4);

  const calculatedProposedRegularTdrSqm = plotableAreaSqm * suggestedRegularTdrFactor;
  const calculatedProposedSlumTdrSqm = plotableAreaSqm * suggestedSlumTdrFactor;
  const calculatedProposedTdrSqm = calculatedProposedRegularTdrSqm + calculatedProposedSlumTdrSqm;

  const regularTdrSqm = plotableAreaSqm * effectiveProposedRegularTdrFactor;
  const slumTdrSqm = plotableAreaSqm * effectiveProposedSlumTdrFactor;
  const proposedTdrSqm = regularTdrSqm + slumTdrSqm;

  const remainingRegularTdrFactor = roundTo(Math.max(0, eligibleRegularTdrFactor - effectiveProposedRegularTdrFactor), 4);
  const remainingSlumTdrFactor = roundTo(Math.max(0, eligibleSlumTdrFactor - effectiveProposedSlumTdrFactor), 4);
  const remainingTdrFactor = roundTo(remainingRegularTdrFactor + remainingSlumTdrFactor, 4);
  const remainingRegularTdrSqm = roundTo(Math.max(0, permissibleRegularTdrSqm - regularTdrSqm), 4);
  const remainingSlumTdrSqm = roundTo(Math.max(0, permissibleSlumTdrSqm - slumTdrSqm), 4);
  const remainingTdrSqm = roundTo(Math.max(0, permissibleTdrSqm - proposedTdrSqm), 4);

  const proposedTotalBuiltupSqm = proposedBasicFsiSqm + proposedPaidFsiSqm + proposedTdrSqm;
  const proposedTotalFsi = plotableAreaSqm > 0 ? proposedTotalBuiltupSqm / plotableAreaSqm : 0;

  // 6b. Suggested vs Independently Editable Effective Proposed Ancillary Areas (Section 4.4 / Item 1)
  let canonicalProposedResFsiSqm = 0;
  let canonicalProposedCommFsiSqm = 0;
  if (isMixedUse) {
    canonicalProposedResFsiSqm = proposedTotalBuiltupSqm * resRatio;
    canonicalProposedCommFsiSqm = proposedTotalBuiltupSqm * commRatio;
  } else if (isCommercial) {
    canonicalProposedCommFsiSqm = proposedTotalBuiltupSqm;
  } else {
    canonicalProposedResFsiSqm = proposedTotalBuiltupSqm;
  }

  const suggestedResidentialAncillarySqm = roundTo(canonicalProposedResFsiSqm * resAncillaryPct, 10);
  const suggestedCommercialAncillarySqm = roundTo(canonicalProposedCommFsiSqm * commAncillaryPct, 10);

  const rawPropResAnc = parseOptNum(statement.proposed_residential_ancillary_sqm);
  const rawPropCommAnc = parseOptNum(statement.proposed_commercial_ancillary_sqm);

  // Explicit null check only (0 is a valid manual override; null = use calculated suggestion)
  const hasResAncillaryOverride = rawPropResAnc !== null;
  const hasCommAncillaryOverride = rawPropCommAnc !== null;

  const effectiveProposedResAncSqm = hasResAncillaryOverride
    ? rawPropResAnc
    : suggestedResidentialAncillarySqm;
  const effectiveProposedCommAncSqm = hasCommAncillaryOverride
    ? rawPropCommAnc
    : suggestedCommercialAncillarySqm;

  const resAncillaryBasisSqm = parseOptNum(statement.proposed_res_ancillary_basis_sqm);
  const commAncillaryBasisSqm = parseOptNum(statement.proposed_comm_ancillary_basis_sqm);
  const hasResAncillaryBasisDrift = hasResAncillaryOverride && resAncillaryBasisSqm !== null && Math.abs(suggestedResidentialAncillarySqm - resAncillaryBasisSqm) > 0.05;
  const hasCommAncillaryBasisDrift = hasCommAncillaryOverride && commAncillaryBasisSqm !== null && Math.abs(suggestedCommercialAncillarySqm - commAncillaryBasisSqm) > 0.05;

  const isProposedResAncillaryEdited = hasResAncillaryOverride;
  const isProposedCommAncillaryEdited = hasCommAncillaryOverride;
  const isAnyProposedAncillaryEdited = isProposedResAncillaryEdited || isProposedCommAncillaryEdited;

  // 7. Floor-wise Distribution of Proposed FSI Area
  const targetWeightedMultiplier = (commRatio * (1 + commAncillaryPct)) + (resRatio * (1 + resAncillaryPct));
  const targetProposedFsi = (isProposedPlineOverridden && totalProposedPlineOverrideSqm !== null && targetWeightedMultiplier > 0)
    ? (totalProposedPlineOverrideSqm / targetWeightedMultiplier)
    : proposedTotalBuiltupSqm;

  let assignedMap = new Map();
  let isPlineInconsistent = false;
  let plineInconsistencyMessage = null;

  if (!isProposedPlineOverridden && isAnyProposedAncillaryEdited && N_habitable > 0) {
    // Distribute effective Primary FSI + effective Ancillary across habitable floors
    const assignWithEffectiveAnc = (targetFsiVal, targetAncVal, flList) => {
      const targetPlineVal = roundTo(targetFsiVal + targetAncVal, 2);
      const plineDist = distributePlineEqually(targetPlineVal, flList);
      for (const fl of flList) {
        const key = fl.id || fl.floor_key || fl.floor_name;
        const entry = plineDist.assignedMap.get(key) || plineDist.assignedMap.get(flList.indexOf(fl));
        if (entry) {
          const shareRatio = targetPlineVal > 0 ? (entry.pline / targetPlineVal) : (1 / flList.length);
          const flFsi = roundTo(targetFsiVal * shareRatio, 4);
          const flAnc = roundTo(entry.pline - flFsi, 2);
          assignedMap.set(key, {
            fsi: flFsi,
            ancillary: flAnc,
            pline: entry.pline,
            is_overridden: entry.is_overridden,
            ancillary_pct: targetFsiVal > 0 ? (targetAncVal / targetFsiVal) : 0
          });
        }
      }
      return plineDist;
    };

    if (isMixedUse && isPrimaryFsiSplitExplicit && N_comm > 0 && N_res > 0) {
      const cDist = assignWithEffectiveAnc(canonicalProposedCommFsiSqm, effectiveProposedCommAncSqm, commFloors);
      const rDist = assignWithEffectiveAnc(canonicalProposedResFsiSqm, effectiveProposedResAncSqm, resFloors);
      isPlineInconsistent = cDist.isPlineInconsistent || rDist.isPlineInconsistent;
      plineInconsistencyMessage = [cDist.plineInconsistencyMessage, rDist.plineInconsistencyMessage].filter(Boolean).join(' | ') || null;
    } else {
      const totalEffAnc = roundTo(effectiveProposedResAncSqm + effectiveProposedCommAncSqm, 2);
      const aDist = assignWithEffectiveAnc(proposedTotalBuiltupSqm, totalEffAnc, applicableHabitableFloors);
      isPlineInconsistent = aDist.isPlineInconsistent;
      plineInconsistencyMessage = aDist.plineInconsistencyMessage;
    }
  } else if (isMixedUse && isPrimaryFsiSplitExplicit) {
    if (N_comm > 0 && N_res > 0) {
      const commTargetFsi = targetProposedFsi * commRatio;
      const resTargetFsi = targetProposedFsi * resRatio;
      const commDist = distributeFsiAndAncillary(commTargetFsi, commFloors, {
        resAncillaryPct,
        commAncillaryPct,
        defaultUsage: 'Commercial'
      });
      const resDist = distributeFsiAndAncillary(resTargetFsi, resFloors, {
        resAncillaryPct,
        commAncillaryPct,
        defaultUsage: 'Residential'
      });
      commDist.assignedMap.forEach((v, k) => assignedMap.set(k, v));
      resDist.assignedMap.forEach((v, k) => assignedMap.set(k, v));
      isPlineInconsistent = commDist.isPlineInconsistent || resDist.isPlineInconsistent;
      plineInconsistencyMessage = [commDist.plineInconsistencyMessage, resDist.plineInconsistencyMessage].filter(Boolean).join(' | ') || null;
    } else if (N_habitable > 0) {
      // Floors lack per-floor Commercial vs Residential tags; distribute exact Weighted P-Line proportionally across floors
      const weightedAncillaryTotal = (targetProposedFsi * commRatio * commAncillaryPct) + (targetProposedFsi * resRatio * resAncillaryPct);
      const weightedPlineTarget = targetProposedFsi + weightedAncillaryTotal;
      const plineDist = distributePlineEqually(weightedPlineTarget, applicableHabitableFloors);
      isPlineInconsistent = plineDist.isPlineInconsistent;
      plineInconsistencyMessage = plineDist.plineInconsistencyMessage;
      for (const fl of applicableHabitableFloors) {
        const key = fl.id || fl.floor_key || fl.floor_name;
        const entry = plineDist.assignedMap.get(key) || plineDist.assignedMap.get(applicableHabitableFloors.indexOf(fl));
        if (entry) {
          const shareRatio = weightedPlineTarget > 0 ? (entry.pline / weightedPlineTarget) : (1 / N_habitable);
          const flFsi = roundTo(targetProposedFsi * shareRatio, 4);
          const flAnc = roundTo(entry.pline - flFsi, 2);
          assignedMap.set(key, {
            fsi: flFsi,
            ancillary: flAnc,
            pline: entry.pline,
            is_overridden: entry.is_overridden,
            ancillary_pct: targetWeightedMultiplier - 1
          });
        }
      }
    }
  } else {
    const dist = distributeFsiAndAncillary(targetProposedFsi, applicableHabitableFloors, {
      resAncillaryPct,
      commAncillaryPct,
      defaultUsage: isCommercial ? 'Commercial' : 'Residential'
    });
    assignedMap = dist.assignedMap;
    isPlineInconsistent = dist.isPlineInconsistent;
    plineInconsistencyMessage = dist.plineInconsistencyMessage;
  }

  // 8. Floor Rows Aggregation (Approved 6-Column Unit Structure + Building Height H)
  const rawLobbyAreaPct = parseOptNum(statement.lobby_area_pct);
  const lobbyAreaPct = rawLobbyAreaPct !== null
    ? Math.max(0, Math.min(100, roundTo(rawLobbyAreaPct, 2)))
    : DEFAULT_LOBBY_AREA_PCT;
  const lobbyRatio = lobbyAreaPct / 100;

  let proposedResidentialFsiSqm = 0;
  let proposedCommercialFsiSqm = 0;
  let proposedResidentialAncillarySqm = 0;
  let proposedCommercialAncillarySqm = 0;
  let totalProposedPlineSqm = 0;
  let floorPlineSumRawSqm = 0;
  let totalLobbyAreaSqm = 0;
  let totalSaleableRaw = 0;
  let totalHeightMeters = 0;
  let excludedHeightFloorsCount = 0;
  let totalUnitsCount = 0;

  const evaluatedFloors = activeFloors.map((floor) => {
    const isParking = isParkingOnlyFloor(floor);
    const isGroundParking = isGroundParkingFloor(floor);
    const usage = isParking ? 'Parking' : getFloorUsage(floor);
    const isTerrace = usage === 'Terrace' || usage === 'Services' || floor.floor_type === 'terrace' || floor.floor_type === 'service';
    const isHabitable = !isParking && !isTerrace;
    const contributesToHeight = isHeightContributingFloor(floor);

    const key = floor.id || floor.floor_key || floor.floor_name;
    const distributionInfo = isHabitable ? assignedMap.get(key) : null;

    let fsi = 0;
    let ancillary = 0;
    let pline = 0;
    let isPlineOverridden = false;
    let ancPct = usage === 'Commercial' ? commAncillaryPct : resAncillaryPct;

    const rawPline = parseFloat(floor.pline_area_sqm);
    const hadPlineOverride = Boolean(floor.is_pline_overridden);
    const historicalPlineOverride = hadPlineOverride ? (Number.isFinite(rawPline) ? rawPline : null) : null;

    if (isHabitable) {
      if (distributionInfo) {
        fsi = distributionInfo.fsi;
        ancillary = distributionInfo.ancillary;
        pline = distributionInfo.pline;
        isPlineOverridden = distributionInfo.is_overridden;
        ancPct = distributionInfo.ancillary_pct;
      } else {
        pline = parseFloat(floor.pline_area_sqm) || 0;
        fsi = 0;
        ancillary = 0;
        isPlineOverridden = hadPlineOverride;
      }

      if (usage === 'Commercial') {
        proposedCommercialFsiSqm += fsi;
        proposedCommercialAncillarySqm += ancillary;
      } else {
        proposedResidentialFsiSqm += fsi;
        proposedResidentialAncillarySqm += ancillary;
      }
    } else {
      // Parking-only and non-habitable floors strictly have 0.00 P-Line, FSI, and Ancillary
      pline = 0;
      fsi = 0;
      ancillary = 0;
      isPlineOverridden = false;
    }

    const defaultZeroHeight = !contributesToHeight ? 0 : 3.00;
    const height = isGroundParking ? 0 : parseNum(floor.height_meters, defaultZeroHeight);
    if (contributesToHeight) {
      totalHeightMeters += height;
    } else {
      excludedHeightFloorsCount += 1;
    }

    // Lobby Area = strictly 0 for non-habitable / parking floors.
    // For habitable floors: P-Line * lobbyRatio (default 15%) unless manually overridden; never re-applied iteratively
    const isLobbyOverridden = isHabitable ? Boolean(floor.is_lobby_overridden) : false;
    let lobby = 0;
    const calculatedLobby = isHabitable ? (pline * lobbyRatio) : 0;
    const lobbyBasisRaw = parseOptNum(floor.lobby_basis_sqm);
    const isLobbyBasisDrift = isLobbyOverridden && lobbyBasisRaw !== null && Math.abs(calculatedLobby - lobbyBasisRaw) > 0.05;
    if (isHabitable) {
      const rawLobby = parseFloat(floor.lobby_area_sqm);
      if (!isLobbyOverridden || isNaN(rawLobby)) {
        lobby = calculatedLobby;
      } else {
        lobby = rawLobby;
      }
    }

    // Section 8.3: Total Saleable Area = P-Line Area - Lobby Area (strictly 0 for non-habitable)
    let saleRaw = 0;
    if (isHabitable) {
      if (floor.pline_area_sqm === undefined && floor.builtup_for_sale_sqm !== undefined && floor.builtup_for_sale_sqm !== null) {
        saleRaw = parseFloat(floor.builtup_for_sale_sqm) || 0;
      } else {
        saleRaw = pline - lobby;
      }
    }
    const saleDisplay = roundTo(saleRaw, 4);

    let noOfUnits = parseInt(floor.no_of_units, 10);
    if (floor.no_of_units === undefined || floor.no_of_units === null || floor.no_of_units === '' || isNaN(noOfUnits)) {
      noOfUnits = isHabitable ? 1 : 0;
    }
    if (!isHabitable || noOfUnits < 0) noOfUnits = 0;

    // Section 8.4: Built-up for Sale (1 Unit) = (P-Line - Lobby) / No. of Units in full precision
    // For parking-only / non-habitable: strictly null (rendered as '—')
    const areaFor1UnitRaw = (isHabitable && noOfUnits > 0) ? (saleRaw / noOfUnits) : null;
    const areaFor1Unit = areaFor1UnitRaw !== null ? roundTo(areaFor1UnitRaw, 4) : 0;
    const areaFor1UnitSqft = areaFor1UnitRaw !== null ? areaFor1UnitRaw * SQM_TO_SQFT : null;

    if (isHabitable) {
      totalProposedPlineSqm += pline;
      floorPlineSumRawSqm += pline;
      totalLobbyAreaSqm += lobby;
      totalSaleableRaw += saleRaw;
      totalUnitsCount += noOfUnits;
    }

    return {
      ...floor,
      usage_type: usage,
      is_parking: isParking,
      is_ground_parking: isGroundParking,
      is_habitable: isHabitable,
      historical_pline_override_sqm: historicalPlineOverride,
      is_historical_override_deactivated: isParking && hadPlineOverride,
      height_meters: height,
      contributes_to_height: contributesToHeight,
      fsi_area_sqm: roundTo(fsi, 2),
      ancillary_area_sqm: roundTo(ancillary, 2),
      ancillary_pct: ancPct,
      pline_area_sqm: roundTo(pline, 2),
      calculated_pline_sqm: roundTo(pline, 2),
      is_pline_overridden: isPlineOverridden,
      lobby_area_raw: lobby,
      lobby_area_sqm: roundTo(lobby, 2),
      calculated_lobby_sqm: roundTo(calculatedLobby, 2),
      is_lobby_overridden: isLobbyOverridden,
      lobby_basis_sqm: lobbyBasisRaw,
      is_lobby_basis_drift: isLobbyBasisDrift,
      builtup_for_owners_sqm: 0,
      builtup_for_sale_sqm: roundTo(saleRaw, 2),
      total_saleable_area_sqm: saleDisplay,
      no_of_units: noOfUnits,
      area_for_1_unit_raw: areaFor1UnitRaw,
      area_for_1_unit: areaFor1Unit,
      area_for_1_unit_sqft: areaFor1UnitSqft,
      total_floor_area_sqm: roundTo(pline, 2),
      pline_area_sqft: pline * SQM_TO_SQFT,
      lobby_area_sqft: lobby * SQM_TO_SQFT,
      builtup_for_sale_sqft: saleRaw * SQM_TO_SQFT
    };
  });

  // Floor-level sums retained for diagnostic tracking
  const floorSumResidentialFsiSqm = roundTo(proposedResidentialFsiSqm, 2);
  const floorSumCommercialFsiSqm = roundTo(proposedCommercialFsiSqm, 2);
  const floorSumResidentialAncillarySqm = roundTo(proposedResidentialAncillarySqm, 2);
  const floorSumCommercialAncillarySqm = roundTo(proposedCommercialAncillarySqm, 2);

  // Canonical Table 1 Primary FSI & Ancillary distribution (preserving independent Res & Comm effective ancillary)
  proposedResidentialFsiSqm = canonicalProposedResFsiSqm;
  proposedCommercialFsiSqm = canonicalProposedCommFsiSqm;
  proposedResidentialAncillarySqm = effectiveProposedResAncSqm;
  proposedCommercialAncillarySqm = effectiveProposedCommAncSqm;

  const proposedTotalFsiSqm = roundTo(proposedResidentialFsiSqm + proposedCommercialFsiSqm, 4);
  const totalFloorAncillary = roundTo(floorSumResidentialAncillarySqm + floorSumCommercialAncillarySqm, 4);
  const table1ProposedCommAncSqm = effectiveProposedCommAncSqm;
  const table1ProposedResAncSqm = effectiveProposedResAncSqm;
  const table1ProposedTotalAncExactSqm = roundTo(table1ProposedCommAncSqm + table1ProposedResAncSqm, 10);
  const table1ProposedTotalAncSqm = table1ProposedTotalAncExactSqm;
  const totalProposedAncillarySqm = table1ProposedTotalAncSqm;

  totalProposedPlineSqm = roundTo(totalProposedPlineSqm, 2);
  totalLobbyAreaSqm = roundTo(totalLobbyAreaSqm, 2);
  const totalBuiltupForSaleSqm = roundTo(totalSaleableRaw, 2);
  const weightedAverageAreaPerUnitRaw = totalUnitsCount > 0 ? (totalSaleableRaw / totalUnitsCount) : null;
  const weightedAverageAreaPerUnitSqm = weightedAverageAreaPerUnitRaw !== null ? roundTo(weightedAverageAreaPerUnitRaw, 4) : null;
  const weightedAverageAreaPerUnitSqft = weightedAverageAreaPerUnitRaw !== null ? roundTo(weightedAverageAreaPerUnitRaw * SQM_TO_SQFT, 4) : null;
  totalHeightMeters = roundTo(totalHeightMeters, 2);

  const marginHBy5Meters = roundTo(totalHeightMeters / 5, 2);

  const calculatedProposedPlineSqm = N_habitable > 0
    ? totalProposedPlineSqm
    : roundTo(proposedTotalBuiltupSqm + totalProposedAncillarySqm, 2);
  const effectiveProposedPlineSqm = (isProposedPlineOverridden && totalProposedPlineOverrideSqm !== null)
    ? totalProposedPlineOverrideSqm
    : calculatedProposedPlineSqm;

  // Area Balance strictly = Permissible P-Line - Total Proposed Floor P-Line Sum (with documented tolerance)
  const areaBalanceExactSqm = roundTo(permissiblePlineTotalSqm - totalProposedPlineSqm, 4);
  const areaBalanceSqm = roundTo(areaBalanceExactSqm, 2);

  // Hidden-row Dividing Factor & Paid FSI Reconciliation (Area (SQ M)!F33:F39)
  const proposedAfterExistingSqm = roundTo(floorPlineSumRawSqm - existingBuiltup, 6);
  const dividingResultSqm = roundTo(proposedAfterExistingSqm / dividingFactor, 6);
  const ancillaryReconciliationSqm = roundTo(floorPlineSumRawSqm - dividingResultSqm, 6);
  const basicFsiReconSqm = roundTo(plotableAreaSqm * basicFsiFactor, 6);
  const reconTdrFactor = parseNum(statement.recon_tdr_factor, 0.3);
  const tdrReconSqm = roundTo(plotableAreaSqm * reconTdrFactor, 6);
  const paidFsiRequiredSqm = roundTo(dividingResultSqm - basicFsiReconSqm - tdrReconSqm, 6);

  const calcTimestamp = new Date().toISOString();
  const calculationTrace = {
    plotable_area_sqm: {
      formulaId: 'AS-02',
      excelCell: 'Area (SQ M)!E10',
      inputs: { plot_area_sqm: plotAreaSqm, dp_deductions_sqm: dpDeductionsSqm },
      inputSources: { plot_area_sqm: 'manual', dp_deductions_sqm: 'manual' },
      appliedFactors: {},
      intermediate: { raw: plotAreaSqm - dpDeductionsSqm },
      result: plotableAreaSqm,
      timestamp: calcTimestamp,
      manualOverrideStatus: false
    },
    permissible_pline_sqm: {
      formulaId: 'AS-09',
      excelCell: 'Area (SQ M)!E18',
      inputs: { builtup: permissibleTotalBuiltupSqm, comm_anc: permissibleCommercialAncillarySqm, res_anc: permissibleResidentialAncillarySqm },
      inputSources: { builtup: 'calculated', comm_anc: 'calculated', res_anc: 'calculated' },
      appliedFactors: { basic: basicFsiFactor, paid: paidFsiFactor, tdr: permissibleTdrFactor, comm_anc_pct: commAncillaryPct, res_anc_pct: resAncillaryPct },
      intermediate: { total_fsi: permissibleTotalFsi },
      result: permissiblePlineTotalSqm,
      timestamp: calcTimestamp,
      manualOverrideStatus: false
    },
    proposed_pline_sqm: {
      formulaId: 'AS-09',
      excelCell: 'Area (SQ M)!F18',
      inputs: { builtup: proposedTotalBuiltupSqm, comm_anc: effectiveProposedCommAncSqm, res_anc: effectiveProposedResAncSqm },
      inputSources: { builtup: 'calculated', comm_anc: isProposedCommAncillaryEdited ? 'manual' : 'calculated', res_anc: isProposedResAncillaryEdited ? 'manual' : 'calculated' },
      appliedFactors: { basic: basicFsiFactor, paid: effectiveProposedPaidFsiFactor, tdr: totalProposedTdrFactor },
      intermediate: { total_fsi: proposedTotalFsi },
      result: roundTo(proposedTotalBuiltupSqm + effectiveProposedCommAncSqm + effectiveProposedResAncSqm, 6),
      timestamp: calcTimestamp,
      manualOverrideStatus: isProposedPaidFsiEdited || isProposedTdrEdited || isAnyProposedAncillaryEdited
    },
    reconciliations: {
      formulaId: 'AS-16',
      excelCell: 'Area (SQ M)!F33:F39',
      inputs: { floor_pline_sum: floorPlineSumRawSqm, existing_builtup_sqm: existingBuiltup, plotable_area_sqm: plotableAreaSqm },
      inputSources: { floor_pline_sum: 'calculated', existing_builtup_sqm: 'manual', plotable_area_sqm: 'calculated' },
      appliedFactors: { dividing_factor: dividingFactor, basic_fsi: basicFsiFactor, recon_tdr_factor: reconTdrFactor },
      intermediate: { proposed_after_existing: proposedAfterExistingSqm, dividing_result: dividingResultSqm, ancillary_recon: ancillaryReconciliationSqm },
      result: paidFsiRequiredSqm,
      timestamp: calcTimestamp,
      manualOverrideStatus: false
    }
  };
  const singleAncillaryPct = isCommercial ? commAncillaryPct : resAncillaryPct;
  const table1ProposedPlineTotalExactSqm = proposedTotalBuiltupSqm + table1ProposedTotalAncExactSqm;
  const table1ProposedPlineTotalSqm = roundTo(table1ProposedPlineTotalExactSqm, 2);
  const projectProposedPlineExactSqm = isProposedPlineOverridden && totalProposedPlineOverrideSqm !== null
    ? totalProposedPlineOverrideSqm
    : table1ProposedPlineTotalExactSqm;
  const targetVsFloorSumDiffExactSqm = projectProposedPlineExactSqm - floorPlineSumRawSqm;
  const targetVsFloorSumDiffSqm = roundTo(targetVsFloorSumDiffExactSqm, 4);
  const isAreaBalanceWithinTolerance = Math.abs(areaBalanceExactSqm) <= AREA_BALANCE_ROUNDING_TOLERANCE_SQM;
  const isFloorSumWithinRoundingTolerance = Math.abs(targetVsFloorSumDiffExactSqm) <= AREA_BALANCE_ROUNDING_TOLERANCE_SQM;

  const isConfigured = (plotAreaSqm > 0) || (activeFloors.length > 0);
  const requiredTdrSqm = Math.max(0, proposedTotalBuiltupSqm - proposedBasicFsiSqm - proposedPaidFsiSqm);

  // Reference comparison values (legacy compatibility)
  const sourceUnallocatedResidentialAncillarySqm = roundTo(permissibleTotalBuiltupSqm * resAncillaryPct, 3);
  const sourceUnallocatedCommercialAncillarySqm = roundTo(permissibleTotalBuiltupSqm * commAncillaryPct, 3);
  const sourceUnallocatedPermissiblePlineSqm = roundTo(permissibleTotalBuiltupSqm + sourceUnallocatedResidentialAncillarySqm + sourceUnallocatedCommercialAncillarySqm, 3);
  const floorSumPlineSqm = roundTo(totalProposedPlineSqm, 3);
  const sourceProposedPlineDifferenceSqm = roundTo(effectiveProposedPlineSqm - totalProposedPlineSqm, 3);

  const engineVersion = ENGINE_VERSION;
  const businessRuleVersion = BUSINESS_RULE_VERSION;
  const configVersion = getConfigVersion(statement.regulatory_profile);

  return {
    engineVersion,
    businessRuleVersion,
    configVersion,
    isConfigured,
    buildingUse,
    isResidential,
    isCommercial,
    isMixedUse,
    resAncillaryPct,
    commAncillaryPct,
    ancillaryPct: singleAncillaryPct,
    primaryFsiResidentialPct,
    primaryFsiCommercialPct,
    isPrimaryFsiSplitExplicit,

    classification,
    classificationLabel,
    roadWidthCategory,
    roadWidthCategoryLabel,
    isGunthewari,
    roadWidth,
    suggestedRoadTdrFactor,
    totalTdrFactor,
    regularTdrFactor,
    slumTdrFactor,
    defaultRegularTdrFactor,
    defaultSlumTdrFactor,
    isRegularTdrOverridden,
    eligibleRegularTdrFactor,
    eligibleSlumTdrFactor,
    eligibleTdrFactor,
    totalProposedTdrFactor,

    // Baseline Measurements (FR-02)
    plotAreaSqm,
    plotAreaSqft: plotAreaSqm * SQM_TO_SQFT,
    citySurveyAreaSqm,
    citySurveyAreaSqft: citySurveyAreaSqm * SQM_TO_SQFT,
    siteAreaSqm,
    siteAreaSqft: siteAreaSqm * SQM_TO_SQFT,
    dpDeductionsSqm,
    dpDeductionsSqft: dpDeductionsSqm * SQM_TO_SQFT,
    plotableAreaSqm,
    plotableAreaSqft: plotableAreaSqm * SQM_TO_SQFT,

    // Permissible Column (FR-03, FR-04, FR-08, FR-11, Section 4.3 Eligibility)
    basicFsiFactor,
    premiumFsiFactor: premiumFsi,
    paidFsiFactor,
    permissiblePaidFsiFactor: paidFsiFactor,
    permissibleFsiSqm,
    permissiblePaidFsiSqm,
    underlyingTotalTdrSqm,
    underlyingRegularTdrSqm,
    underlyingSlumTdrSqm,
    permissibleRegularTdrSqm,
    permissibleSlumTdrSqm,
    permissibleTdrSqm,
    permissibleTotalBuiltupSqm,
    permissibleTotalFsi,
    permissibleCommercialFsiSqm,
    permissibleResidentialFsiSqm,
    permissibleCommercialAncillarySqm,
    permissibleResidentialAncillarySqm,
    permissibleTotalAncillarySqm,
    permissiblePlineTotalSqm,

    // Backward-compatible Table 1 aliases
    permissibleAncillaryResSqm: permissibleTotalAncillarySqm,
    proposedAncillaryResSqm: table1ProposedTotalAncSqm,
    proposedPlineTotalSqm: table1ProposedPlineTotalSqm,
    table1ProposedCommAncSqm,
    table1ProposedResAncSqm,

    // Auto-Suggested vs Effective Proposed vs Remaining Eligible (FR-05, FR-09)
    suggestedPaidFsiFactor,
    effectiveProposedPaidFsiFactor,
    isProposedPaidFsiEdited,
    calculatedProposedPaidFsiSqm,
    remainingPaidFsiFactor,
    remainingPaidFsiSqm,

    suggestedRegularTdrFactor,
    suggestedSlumTdrFactor,
    suggestedTdrFactor,
    effectiveProposedRegularTdrFactor,
    effectiveProposedSlumTdrFactor,
    isProposedTdrEdited,
    calculatedProposedRegularTdrSqm,
    calculatedProposedSlumTdrSqm,
    calculatedProposedTdrSqm,
    remainingRegularTdrFactor,
    remainingSlumTdrFactor,
    remainingTdrFactor,
    remainingRegularTdrSqm,
    remainingSlumTdrSqm,
    remainingTdrSqm,

    // Proposed Column (FR-10, FR-11)
    proposedBasicFsiSqm,
    proposedPaidFsiSqm,
    regularTdrSqm,
    slumTdrSqm,
    proposedRegularTdrSqm: regularTdrSqm,
    proposedSlumTdrSqm: slumTdrSqm,
    proposedTdrSqm,
    requiredTdrSqm,
    proposedTotalBuiltupSqm,
    proposedPrimaryFsiSqm: proposedTotalBuiltupSqm,
    proposedTotalFsi,
    proposedResidentialFsiSqm,
    proposedCommercialFsiSqm,
    proposedTotalFsiSqm,
    suggestedResidentialAncillarySqm,
    suggestedCommercialAncillarySqm,
    hasResAncillaryOverride,
    hasCommAncillaryOverride,
    isProposedResAncillaryEdited,
    isProposedCommAncillaryEdited,
    proposedResAncillaryBasisSqm: resAncillaryBasisSqm,
    proposedCommAncillaryBasisSqm: commAncillaryBasisSqm,
    hasResAncillaryBasisDrift,
    hasCommAncillaryBasisDrift,
    proposedResidentialAncillarySqm,
    proposedCommercialAncillarySqm,
    totalProposedAncillarySqm,
    table1ProposedTotalAncSqm,
    table1ProposedPlineTotalSqm,
    floorSumResidentialFsiSqm,
    floorSumCommercialFsiSqm,
    floorSumResidentialAncillarySqm,
    floorSumCommercialAncillarySqm,

    sourceUnallocatedResidentialAncillarySqm,
    sourceUnallocatedCommercialAncillarySqm,
    sourceUnallocatedPermissiblePlineSqm,
    floorSumPlineSqm,
    floorSumPlineExactSqm: floorPlineSumRawSqm,
    table1ProposedPlineTotalExactSqm,
    projectProposedPlineExactSqm,
    sourceProposedPlineDifferenceSqm,

    // Floor Totals, P-Line, Height & Margin H/5
    lobbyAreaPct,
    singleSlabPlineSqm: applicableHabitableFloors.length > 0 ? roundTo(floorPlineSumRawSqm / applicableHabitableFloors.length, 4) : 0,
    calculatedProposedPlineSqm,
    totalProposedPlineOverrideSqm,
    isProposedPlineOverridden,
    effectiveProposedPlineSqm,
    applicableHabitableFloorsCount: applicableHabitableFloors.length,
    isPlineInconsistent,
    plineInconsistencyMessage,

    totalProposedPlineSqm,
    totalProposedPlineSqft: totalProposedPlineSqm * SQM_TO_SQFT,
    totalLobbyAreaSqm,
    totalLobbyAreaSqft: totalLobbyAreaSqm * SQM_TO_SQFT,
    totalBuiltupForOwnersSqm: 0,
    totalBuiltupForOwnersSqft: 0,
    totalBuiltupForSaleSqm,
    totalBuiltupForSaleSqft: totalSaleableRaw * SQM_TO_SQFT,
    totalSaleableAreaSqm: totalBuiltupForSaleSqm,
    totalSaleableAreaSqft: totalSaleableRaw * SQM_TO_SQFT,
    weightedAverageAreaPerUnitRaw,
    weightedAverageAreaPerUnitSqm,
    weightedAverageAreaPerUnitSqft,
    totalOwnersAndSaleSqm: totalBuiltupForSaleSqm,
    totalOwnersAndSaleSqft: totalSaleableRaw * SQM_TO_SQFT,
    totalHeightMeters,
    excludedHeightFloorsCount,
    marginHBy5Meters,
    totalUnitsCount,

    areaBalanceExactSqm,
    areaBalanceSqm,
    targetVsFloorSumDiffSqm,
    targetVsFloorSumDiffExactSqm,
    roundingToleranceSqm: AREA_BALANCE_ROUNDING_TOLERANCE_SQM,
    isAreaBalanceWithinTolerance,
    isFloorSumWithinRoundingTolerance,

    reconciliations: {
      proposed_after_existing_sqm: proposedAfterExistingSqm,
      dividing_result_sqm: dividingResultSqm,
      ancillary_reconciliation_sqm: ancillaryReconciliationSqm,
      basic_fsi_recon_sqm: basicFsiReconSqm,
      tdr_recon_sqm: tdrReconSqm,
      paid_fsi_required_sqm: paidFsiRequiredSqm,
      margin_m: marginHBy5Meters
    },
    calculationTrace,

    evaluatedFloors
  };
}

/**
 * Authoritative Financial Viability Calculation Engine
 */
function calculateFinancialMetrics(financial = {}, statutoryItems = [], salableUnits = [], areaMetrics = {}) {
  const rrRate = parseNum(financial.rr_rate_per_sqm, 0);
  const estimatedCostARate = parseNum(financial.estimated_cost_a_rate, DEFAULT_ESTIMATED_COST_A_RATE);
  const estimatedCostBRate = parseNum(financial.estimated_cost_b_rate, DEFAULT_ESTIMATED_COST_B_RATE);

  // Authoritative Proposed areas synced directly from Area Statement
  // Excel FINANCIAL VIABILITY!E8, E9, E13, E17, E18, E20, G37 all reference J6 (FSI-table Proposed P-Line),
  // unless financial.area_basis_source === 'floor_wise'.
  const useFloorBasis = financial.area_basis_source === 'floor_wise';
  const effectivePlineSqm = useFloorBasis
    ? (areaMetrics.totalProposedPlineSqm || 0)
    : (areaMetrics.table1ProposedPlineTotalExactSqm ?? areaMetrics.effectiveProposedPlineSqm ?? areaMetrics.totalProposedPlineSqm ?? 0);
  const effectiveAncillarySqm = areaMetrics.totalProposedAncillarySqm !== undefined
    ? areaMetrics.totalProposedAncillarySqm
    : (areaMetrics.proposedAncillaryResSqm || 0);
  const effectivePaidFsiSqm = parseNum(areaMetrics.proposedPaidFsiSqm, 0);
  const effectiveTdrSqm = parseNum(areaMetrics.proposedTdrSqm ?? areaMetrics.totalProposedTdrSqm, 0);

  // Benchmark norms (never added directly to Total Project Cost)
  const plotAreaSqm = Math.max(0, parseNum(areaMetrics.plotAreaSqm, 0));
  const estimatedCostA = effectivePlineSqm * estimatedCostARate;
  const estimatedCostB = effectivePlineSqm * estimatedCostBRate;

  let overrides = financial.overrides || {};
  if (typeof overrides === 'string') {
    try { overrides = JSON.parse(overrides); } catch (e) { overrides = {}; }
  }

  // 1. STATUTORY CHARGES (SECTION A — NMC/DEMAND)
  const defaultRrPercentages = {
    ANCILLARY_CHARGES: 10.0,
    DEVELOPMENT_CHARGES: 2.0,
    PREMIUM_FSI: 40.0,
    TDR_LOADING_CHARGES: 3.0
  };

  const getStatutoryAmount = (chargeCode, item) => {
    if (item.is_custom && item.amount !== null && !isNaN(parseFloat(item.amount))) {
      return parseFloat(item.amount);
    }

    const configuredRrPct = (item.rr_percentage !== null && item.rr_percentage !== undefined && !isNaN(parseFloat(item.rr_percentage)))
      ? parseFloat(item.rr_percentage)
      : (defaultRrPercentages[chargeCode] ?? null);

    switch (chargeCode) {
      case 'PLAN_REGISTRATION':
        return effectivePlineSqm * 5.90;
      case 'SECURITY_DEPOSIT':
        return estimatedCostA > 0 ? Math.min(0.01 * estimatedCostA, 75000.00) : 0;
      case 'STACKING_CHARGES':
        return estimatedCostA > 0 ? Math.min(0.005 * estimatedCostA, 50000.00) : 0;
      case 'ANCILLARY_CHARGES':
        return (rrRate > 0 && configuredRrPct !== null) ? effectiveAncillarySqm * ((configuredRrPct / 100) * rrRate) : 0;
      case 'SEWER_CONNECTION':
        return effectivePlineSqm * 2.50;
      case 'DEVELOPMENT_CHARGES':
        return (rrRate > 0 && configuredRrPct !== null) ? effectivePlineSqm * ((configuredRrPct / 100) * rrRate) : 0;
      case 'PREMIUM_FSI':
        return (rrRate > 0 && configuredRrPct !== null) ? effectivePaidFsiSqm * ((configuredRrPct / 100) * rrRate) : 0;
      case 'TREE_PLANTATION':
        return effectivePlineSqm > 0 ? Math.min((effectivePlineSqm / 74.32) * 500.00, 25000.00) : 0;
      case 'HERITAGE_FUND': {
        const devChargeItem = Array.isArray(statutoryItems) ? statutoryItems.find(it => it.charge_code === 'DEVELOPMENT_CHARGES') : null;
        if (devChargeItem && devChargeItem.is_enabled === false) {
          return 0;
        }
        const devOverride = overrides && overrides['statutory_DEVELOPMENT_CHARGES'];
        let devChargeAmount = 0;
        if (devOverride && devOverride.override_val !== undefined && devOverride.override_val !== null) {
          devChargeAmount = parseNum(devOverride.override_val, 0);
        } else if (devChargeItem) {
          const devRrPct = parseNum(devChargeItem.rr_percentage, 2.0);
          devChargeAmount = (rrRate > 0) ? (effectivePlineSqm * ((devRrPct / 100) * rrRate)) : 0;
        } else {
          devChargeAmount = (rrRate > 0) ? (effectivePlineSqm * 0.02 * rrRate) : 0;
        }
        return roundTo(0.02 * devChargeAmount, 2);
      }
      case 'LABOUR_WELFARE_CESS':
        return estimatedCostB > 0 ? 0.01 * estimatedCostB : 0;
      case 'TDR_LOADING_CHARGES':
        return (rrRate > 0 && configuredRrPct !== null) ? effectiveTdrSqm * ((configuredRrPct / 100) * rrRate) : 0;
      case 'RAIN_WATER_HARVESTING':
        return Math.max(0, parseNum(item?.amount, 0));
      case 'AMALGAMATION': {
        const amalgRate = (item.rate_multiplier !== null && item.rate_multiplier !== undefined && !isNaN(parseFloat(item.rate_multiplier)))
          ? Math.max(0, parseFloat(item.rate_multiplier))
          : 200;
        return roundTo(plotAreaSqm * amalgRate, 2);
      }
      case 'LABOUR_WELFARE_PARKING': {
        const parkingAreaSqm = parseOptNum(financial.parking_area_sqm);
        if (parkingAreaSqm !== null) {
          return roundTo(Math.max(0, parkingAreaSqm) * estimatedCostBRate * 0.01, 2);
        }
        return Math.max(0, parseNum(item?.amount, 0));
      }
      default:
        return parseNum(item.amount, 0);
    }
  };

  let totalStatutoryDemandA = 0;
  const sourceStatutory = (statutoryItems && statutoryItems.length > 0)
    ? statutoryItems.filter(item => !item.is_deleted)
    : [
        { charge_code: 'PLAN_REGISTRATION', charge_name: 'PLAN REGISTRATION FEES', is_enabled: true },
        { charge_code: 'SECURITY_DEPOSIT', charge_name: 'SECURITY DEPOSIT (MAX RS 75,000.00)', is_enabled: true },
        { charge_code: 'STACKING_CHARGES', charge_name: 'STACKING CHARGES (MAX RS 50,000.00)', is_enabled: true },
        { charge_code: 'ANCILLARY_CHARGES', charge_name: 'ANCILLARY AREA CHARGES', rr_percentage: 10.0, is_enabled: true },
        { charge_code: 'SEWER_CONNECTION', charge_name: 'SEWER CONNECTION CHARGES', is_enabled: true },
        { charge_code: 'DEVELOPMENT_CHARGES', charge_name: 'DEVELOPMENT CHARGES', rr_percentage: 2.0, is_enabled: true },
        { charge_code: 'PREMIUM_FSI', charge_name: 'PREMIUM FSI CHARGES', rr_percentage: 40.0, is_enabled: true },
        { charge_code: 'TREE_PLANTATION', charge_name: 'TREE PLANTATION (RS 500 / 74.32 SQM)', is_enabled: true },
        { charge_code: 'HERITAGE_FUND', charge_name: 'HERITAGE FUND (2% OF DEV CHARGES)', is_enabled: true },
        { charge_code: 'LABOUR_WELFARE_CESS', charge_name: 'LABOUR WELFARE CESS (1% OF RR CONST)', is_enabled: true },
        { charge_code: 'TDR_LOADING_CHARGES', charge_name: 'TDR LOADING CHARGES', rr_percentage: 3.0, is_enabled: true },
        { charge_code: 'LABOUR_WELFARE_PARKING', charge_name: 'LABOUR WELFARE ON PARKING AREA', is_enabled: true },
        { charge_code: 'RAIN_WATER_HARVESTING', charge_name: 'RAIN WATER HARVESTING CHARGES', is_manual: true, amount: null, is_enabled: true },
        { charge_code: 'AMALGAMATION', charge_name: 'AMALGAMATION CHARGES', calculation_basis: 'plot_area_rate_per_sqm', rate_multiplier: 200, is_enabled: true }
      ].map((it, idx) => ({ id: `default-${idx}`, ...it }));

  const getStatutoryBasisLabel = (chargeCode, item, effRrPct) => {
    switch (chargeCode) {
      case 'PLAN_REGISTRATION':
        return '₹5.90/m² × P-Line';
      case 'SECURITY_DEPOSIT':
        return '1% of Cost A (cap ₹75,000)';
      case 'STACKING_CHARGES':
        return '0.5% of Cost A (cap ₹50,000)';
      case 'ANCILLARY_CHARGES':
        return `${effRrPct ?? 10}% RR × Ancillary`;
      case 'SEWER_CONNECTION':
        return '₹2.50/m² × P-Line';
      case 'DEVELOPMENT_CHARGES':
        return `${effRrPct ?? 2}% RR × P-Line`;
      case 'PREMIUM_FSI':
        return `${effRrPct ?? 40}% RR × Paid FSI`;
      case 'TREE_PLANTATION':
        return '₹500 / 74.32 m² (cap ₹25,000)';
      case 'HERITAGE_FUND':
        return '2% of Dev. Charges';
      case 'LABOUR_WELFARE_CESS':
        return '1% of Cost B';
      case 'TDR_LOADING_CHARGES':
        return `${effRrPct ?? 3}% RR × TDR`;
      case 'RAIN_WATER_HARVESTING':
        return 'Manual Input (₹)';
      case 'LABOUR_WELFARE_PARKING':
        return 'Manual Admin Input (₹)';
      case 'AMALGAMATION':
        return 'Plot Area × Rate/m²';
      default:
        return item.is_manual ? 'Manual Input (₹)' : 'Configured Rate';
    }
  };

  const evaluatedStatutoryCharges = sourceStatutory.map((item) => {
    const isEnabled = item.is_enabled !== false;
    const effRrPct = (item.rr_percentage !== null && item.rr_percentage !== undefined && !isNaN(parseFloat(item.rr_percentage)))
      ? parseFloat(item.rr_percentage)
      : (defaultRrPercentages[item.charge_code] ?? null);
    const calculationBasisLabel = getStatutoryBasisLabel(item.charge_code, item, effRrPct);

    // RAIN_WATER_HARVESTING is direct manual admin input; LABOUR_WELFARE_PARKING is manual only if parking_area_sqm is not provided
    const hasParkingAreaInput = item.charge_code === 'LABOUR_WELFARE_PARKING' && parseOptNum(financial.parking_area_sqm) !== null;
    if ((item.charge_code === 'LABOUR_WELFARE_PARKING' && !hasParkingAreaInput) || item.charge_code === 'RAIN_WATER_HARVESTING' || item.is_manual === true) {
      const hasAmount = item.amount !== null && item.amount !== undefined && item.amount !== '';
      const manualAmt = hasAmount ? Math.max(0, roundTo(parseNum(item.amount, 0), 2)) : null;
      const effectiveAmount = isEnabled ? (manualAmt ?? 0) : 0;
      if (isEnabled) totalStatutoryDemandA += effectiveAmount;

      return {
        ...item,
        is_enabled: isEnabled,
        is_manual: true,
        calculation_basis_label: calculationBasisLabel,
        calculated_amount: null,
        effective_amount: effectiveAmount,
        amount: item.charge_code === 'RAIN_WATER_HARVESTING' ? manualAmt : (manualAmt ?? 0),
        has_override: false,
        override_val: null,
        has_basis_drift: false,
        calculated_basis_val: null
      };
    }

    const calculatedAmount = getStatutoryAmount(item.charge_code, item);
    const roundedCalc = roundTo(calculatedAmount, 2);

    const overrideKey = `statutory_${item.charge_code}`;
    const itemOverride = overrides[overrideKey];
    const hasOverride = Boolean(itemOverride && itemOverride.override_val !== undefined && itemOverride.override_val !== null);
    const overrideVal = hasOverride ? parseFloat(itemOverride.override_val) : null;
    const rawBasis = itemOverride ? (itemOverride.calculated_basis_val ?? itemOverride.basis_val) : null;
    const basisVal = hasOverride && rawBasis !== null && rawBasis !== undefined && !isNaN(parseFloat(rawBasis))
      ? parseFloat(rawBasis)
      : null;
    const hasBasisDrift = hasOverride && basisVal !== null && Math.abs(roundedCalc - basisVal) > 1.0;

    const effectiveAmount = isEnabled
      ? (hasOverride ? overrideVal : roundedCalc)
      : 0;

    if (isEnabled) {
      totalStatutoryDemandA += effectiveAmount;
    }

    return {
      ...item,
      is_enabled: isEnabled,
      is_manual: false,
      calculation_basis_label: calculationBasisLabel,
      calculated_amount: roundedCalc,
      effective_amount: effectiveAmount,
      has_override: hasOverride,
      override_val: overrideVal,
      has_basis_drift: hasBasisDrift,
      calculated_basis_val: basisVal
    };
  });

  const resolveCostItem = (key, calculatedVal) => {
    const roundedCalc = roundTo(calculatedVal, 2);
    const itemOverride = overrides[key];
    const hasOverride = itemOverride && itemOverride.override_val !== undefined && itemOverride.override_val !== null;
    const overrideVal = hasOverride ? parseFloat(itemOverride.override_val) : null;
    const basisVal = hasOverride && itemOverride.calculated_basis_val !== undefined && itemOverride.calculated_basis_val !== null
      ? parseFloat(itemOverride.calculated_basis_val)
      : null;
    const hasBasisDrift = hasOverride && basisVal !== null && !isNaN(basisVal) && Math.abs(roundedCalc - basisVal) > 1.0;

    return {
      calculated: roundedCalc,
      effective: hasOverride ? overrideVal : roundedCalc,
      has_override: hasOverride,
      override_val: overrideVal,
      has_basis_drift: hasBasisDrift,
      calculated_basis_val: basisVal
    };
  };

  // 2. COST OF TDR (SECTION B — FR-31: uses configurable tdr_purchase_factor & effective consumed TDR)
  const tdrPurchaseFactor = Math.max(0, parseNum(financial.tdr_purchase_factor, 0.55));
  const calcTdrCost = rrRate > 0 ? effectiveTdrSqm * (tdrPurchaseFactor * rrRate) : 0;
  const costOfTdrB = resolveCostItem('cost_of_tdr', calcTdrCost);

  // 3. D. Actual Civil Construction Cost (FR-15: decoupled strictly from Cost B; preserves 0)
  const constRate = Math.max(0, parseNum(financial.cost_of_construction_rate, 0));
  const calcConstCost = effectivePlineSqm * constRate;
  const costOfConstructionD = resolveCostItem('cost_of_construction', calcConstCost);

  // 3B. ADDITIONAL / NOC EXPENSES (SECTION C — Excel reference defaults, Consultants Fees = 2.5% of Cost of Construction)
  const rawMinorExpenses = parseOptNum(financial.minor_expenses);
  const minorExpenses = rawMinorExpenses !== null ? Math.max(0, rawMinorExpenses) : null;
  const bpmsCharges = Math.max(0, parseNum(financial.bpms_staff_charges, DEFAULT_ADDITIONAL_EXPENSES.bpms_staff_charges));
  const airportNoc = Math.max(0, parseNum(financial.airport_noc, DEFAULT_ADDITIONAL_EXPENSES.airport_noc));
  const fireNoc = Math.max(0, parseNum(financial.fire_noc, DEFAULT_ADDITIONAL_EXPENSES.fire_noc));
  const entertainment = Math.max(0, parseNum(financial.entertainment_charges, DEFAULT_ADDITIONAL_EXPENSES.entertainment_charges));
  const rawExtraStampDuty = parseOptNum(financial.extra_stamp_duty);
  const extraStampDuty = rawExtraStampDuty !== null ? Math.max(0, rawExtraStampDuty) : null;
  const rawAdvocateFees = parseOptNum(financial.advocate_fees);
  const advocateFees = rawAdvocateFees !== null ? Math.max(0, rawAdvocateFees) : null;

  const rawConsultantsFeePct = parseOptNum(financial.consultants_fee_pct);
  const effectiveConsultantsFeePct = rawConsultantsFeePct !== null
    ? Math.max(0, rawConsultantsFeePct)
    : DEFAULT_CONSULTANTS_FEE_PCT * 100;
  const calcConsultantsFees = roundTo(costOfConstructionD.effective * (effectiveConsultantsFeePct / 100), 2);
  const consultantsFeesDetails = {
    ...resolveCostItem('consultants_fees', calcConsultantsFees),
    fee_pct: effectiveConsultantsFeePct
  };

  const totalExpensesC =
    (minorExpenses ?? 0) +
    bpmsCharges +
    airportNoc +
    fireNoc +
    entertainment +
    consultantsFeesDetails.effective +
    (extraStampDuty ?? 0) +
    (advocateFees ?? 0);

  // 4. DEVELOPMENT COSTS (D, E, F, G, H, INFRA, INTEREST)
  // H. Cost of Plot: Project Plot Area (Sq. Mtr.) × Cost of Plot per Sq. Mtr., toggleable inclusion (FR-16)
  const isCostOfPlotIncluded = financial.is_cost_of_plot_included !== false;
  const rawPlotRate = parseOptNum(financial.cost_of_plot_rate_per_sqm);
  const legacyPlotLump = parseOptNum(financial.cost_of_plot);
  const effectivePlotRate = rawPlotRate !== null
    ? Math.max(0, rawPlotRate)
    : (plotAreaSqm > 0 && legacyPlotLump !== null ? roundTo(Math.max(0, legacyPlotLump) / plotAreaSqm, 2) : 0);
  const rawCostOfPlot = rawPlotRate !== null
    ? roundTo(plotAreaSqm * effectivePlotRate, 2)
    : (plotAreaSqm > 0 ? roundTo(plotAreaSqm * effectivePlotRate, 2) : Math.max(0, legacyPlotLump ?? 0));
  const calcCostOfPlot = isCostOfPlotIncluded ? rawCostOfPlot : 0;
  const costOfPlotH = resolveCostItem('cost_of_plot', calcCostOfPlot);
  costOfPlotH.is_included = isCostOfPlotIncluded;
  costOfPlotH.rate_per_sqm = effectivePlotRate;
  costOfPlotH.plot_area_sqm = plotAreaSqm;
  costOfPlotH.raw_amount = costOfPlotH.has_override ? costOfPlotH.override_val : rawCostOfPlot;
  if (!isCostOfPlotIncluded) {
    costOfPlotH.effective = 0;
  }

  // E. Basement Construction
  const basementArea = Math.max(0, parseNum(financial.basement_area_sqm, 0));
  const basementRate = Math.max(0, parseNum(financial.basement_rate_per_sqm, 0));
  const calcBasementCost = basementArea * basementRate;
  const costOfBasementE = resolveCostItem('cost_of_basement', calcBasementCost);

  // F. Rent During Construction
  const rentTenements = Math.max(0, parseInt(parseNum(financial.rent_tenements, 0), 10));
  const rentPerMonth = Math.max(0, parseNum(financial.rent_per_tenement_per_month, 0));
  const rawRentMonths = financial.rent_months !== undefined && financial.rent_months !== null && financial.rent_months !== ''
    ? financial.rent_months
    : financial.period_months;
  const rentMonths = Math.max(0, parseInt(parseNum(rawRentMonths, 0), 10));
  const calcRentCost = rentTenements * rentPerMonth * rentMonths;
  const rentCostF = resolveCostItem('rent_amount', calcRentCost);

  // G. Stacked Parking
  const parkingSlots = Math.max(0, parseInt(parseNum(financial.stacked_parking_slots, 0), 10));
  const parkingSlotCost = Math.max(0, parseNum(financial.stacked_parking_cost_per_slot, 0));
  const calcParkingCost = parkingSlots * parkingSlotCost;
  const stackedParkingCostG = resolveCostItem('stacked_parking_cost', calcParkingCost);

  // Infrastructure Construction Cost = 2 × Single-Slab P-Line Area × Infrastructure Cost per Sq. Mtr.
  const singleSlabPlineSqm = Math.max(0, parseNum(areaMetrics.singleSlabPlineSqm, 0));
  const rawInfraRate = parseOptNum(financial.infrastructure_rate_per_sqm);
  const legacyInfraCost = parseOptNum(financial.cost_of_infrastructure);
  const effectiveInfraRate = rawInfraRate !== null
    ? Math.max(0, rawInfraRate)
    : (singleSlabPlineSqm > 0 && legacyInfraCost !== null ? roundTo(Math.max(0, legacyInfraCost) / (2 * singleSlabPlineSqm), 2) : 0);
  const calcInfraCost = roundTo(2 * singleSlabPlineSqm * effectiveInfraRate, 2);
  const costOfInfrastructureDetails = resolveCostItem('cost_of_infrastructure', calcInfraCost);
  costOfInfrastructureDetails.rate_per_sqm = effectiveInfraRate;
  costOfInfrastructureDetails.single_slab_pline_sqm = singleSlabPlineSqm;
  const costOfInfra = costOfInfrastructureDetails.effective;

  const interestCost = Math.max(0, parseNum(financial.interest_amount, 0));

  const developmentCostsSubtotal =
    costOfConstructionD.effective +
    costOfBasementE.effective +
    rentCostF.effective +
    stackedParkingCostG.effective +
    costOfPlotH.effective +
    costOfInfra +
    interestCost;

  const totalProjectCost =
    totalStatutoryDemandA +
    costOfTdrB.effective +
    totalExpensesC +
    developmentCostsSubtotal;

  // Authoritative complete expense aggregate (non-duplicated sum of all approved project expense/cost components)
  const totalExpenses = totalProjectCost;

  // 5. RECEIPTS & SALABLE UNITS (Unified model inside Receipts — FR-32 & Section 8.6 Floor-wise integration)
  let totalReceipts = 0;
  let totalGrossReceipts = 0;
  let totalLandownerReceipts = 0;
  let totalDeveloperUnits = 0;
  let totalLandownerUnits = 0;
  let totalSalableCarpetSqft = 0;
  let totalSalableSuperSqft = 0;

  const evalFloorMap = new Map();
  const floorUnitAreas = [];
  for (const ef of (areaMetrics.evaluatedFloors || [])) {
    if (ef && ef.id !== undefined && ef.id !== null) {
      evalFloorMap.set(Number(ef.id), ef);
    }
    const isHab = ef.floor_type !== 'parking' && ef.floor_type !== 'terrace' && ef.floor_type !== 'service';
    if (isHab && (ef.no_of_units || 0) > 0) {
      const unitSqm = ef.area_for_1_unit_raw ?? ef.area_for_1_unit ?? 0;
      floorUnitAreas.push({
        floor_id: ef.id,
        floor_name: ef.floor_name,
        usage_type: ef.usage_type || 'Residential',
        no_of_units: ef.no_of_units,
        area_per_unit_sqm: roundTo(unitSqm, 4),
        area_per_unit_sqft: roundTo(unitSqm * SQM_TO_SQFT, 4),
        area_for_1_unit_sqm: roundTo(unitSqm, 4),
        area_for_1_unit_sqft: roundTo(unitSqm * SQM_TO_SQFT, 4)
      });
    }
  }

  const projLoadingMode = financial?.default_loading_mode === 'percentage'
    ? 'percentage'
    : (financial?.default_loading_mode === 'fixed_sqft' ? 'fixed_sqft' : null);
  const projLoadingPct = projLoadingMode === 'percentage'
    ? Math.max(0, parseNum(financial?.default_loading_pct, 0))
    : 0;
  const projLoadingSqft = projLoadingMode === 'fixed_sqft'
    ? Math.max(0, parseNum(financial?.default_loading_sqft, 0))
    : 0;

  const evaluatedSalableUnits = (salableUnits || []).map((unit) => {
    const linkedFloor = unit.source_floor_id !== null && unit.source_floor_id !== undefined
      ? evalFloorMap.get(Number(unit.source_floor_id))
      : null;

    const rawCarpetSqft = parseOptNum(unit.carpet_area_sqft);
    const rawCarpetSqm = parseOptNum(unit.carpet_area_sqm);
    let carpetSqft = 0;
    let carpetSqm = 0;
    let hasFloorLink = false;

    if (linkedFloor && (linkedFloor.no_of_units || 0) > 0) {
      hasFloorLink = true;
      carpetSqm = parseNum(linkedFloor.area_for_1_unit_raw ?? linkedFloor.area_for_1_unit, 0);
      carpetSqft = carpetSqm * SQM_TO_SQFT;
    } else if (rawCarpetSqft !== null && rawCarpetSqft >= 0 && (rawCarpetSqft > 0 || rawCarpetSqm === null || rawCarpetSqm === 0)) {
      carpetSqft = rawCarpetSqft;
      carpetSqm = carpetSqft / SQM_TO_SQFT;
    } else if (rawCarpetSqm !== null && rawCarpetSqm > 0) {
      carpetSqm = rawCarpetSqm;
      carpetSqft = carpetSqm * SQM_TO_SQFT;
    }

    const isInheritedLoading = unit.loading_source === 'inherited' || unit.loading_mode === 'inherited';
    let loadingMode;
    let loadingPct;
    let loadingSqft;
    let loadingSource;
    let loadingInheritedFrom = null;

    if (isInheritedLoading) {
      loadingSource = 'inherited';
      if (projLoadingMode === 'percentage') {
        loadingMode = 'percentage';
        loadingPct = projLoadingPct;
        loadingSqft = carpetSqft * (loadingPct / 100);
        loadingInheritedFrom = 'Financial Viability Default';
      } else if (projLoadingMode === 'fixed_sqft') {
        loadingMode = 'fixed_sqft';
        loadingPct = 0;
        loadingSqft = projLoadingSqft;
        loadingInheritedFrom = 'Financial Viability Default';
      } else {
        loadingMode = 'not_configured';
        loadingPct = 0;
        loadingSqft = 0;
      }
    } else {
      loadingSource = 'unit';
      const rawLoadingSqft = unit.super_buildup_loading_sqft !== undefined
        ? unit.super_buildup_loading_sqft
        : unit.loading_sqft;
      const explicitFixedVal = parseOptNum(rawLoadingSqft);
      const explicitPctVal = parseOptNum(unit.loading_pct);

      if (unit.loading_mode === 'not_configured') {
        loadingMode = 'not_configured';
        loadingPct = 0;
        loadingSqft = 0;
      } else if (unit.loading_mode === 'percentage') {
        loadingMode = 'percentage';
        loadingPct = Math.max(0, explicitPctVal ?? 0);
        loadingSqft = carpetSqft * (loadingPct / 100);
      } else if (unit.loading_mode === 'fixed_sqft' || (explicitFixedVal !== null && explicitFixedVal > 0)) {
        loadingMode = 'fixed_sqft';
        loadingPct = 0;
        loadingSqft = Math.max(0, explicitFixedVal ?? 0);
      } else {
        loadingMode = 'not_configured';
        loadingPct = 0;
        loadingSqft = 0;
      }
    }

    const explicitSuperSqft = Math.max(0, parseNum(unit.super_buildup_area_sqft, 0));
    const hasExplicitLoadingInput = unit.super_buildup_loading_sqft !== undefined || unit.loading_sqft !== undefined;
    const useExplicitSuper = !hasFloorLink
      && !isInheritedLoading
      && loadingMode === 'fixed_sqft'
      && loadingSqft === 0
      && explicitSuperSqft > 0
      && (unit.is_super_buildup_area_overridden === true || !hasExplicitLoadingInput);
    const superSqft = useExplicitSuper
      ? explicitSuperSqft
      : (carpetSqft > 0 ? (carpetSqft + loadingSqft) : (loadingMode === 'fixed_sqft' ? loadingSqft : explicitSuperSqft));
    const effectiveLoadingSqft = useExplicitSuper && carpetSqft > 0
      ? Math.max(0, superSqft - carpetSqft)
      : loadingSqft;

    const totalUnitsCount = hasFloorLink
      ? Math.max(0, parseInt(parseNum(linkedFloor.no_of_units, 0), 10))
      : Math.max(0, parseInt(parseNum(unit.unit_count, 0), 10));
    const rawLandowner = unit.landowner_unit_count !== undefined ? unit.landowner_unit_count : unit.landowner_units;
    const landownerUnits = Math.min(totalUnitsCount, Math.max(0, parseInt(parseNum(rawLandowner, 0), 10)));
    const developerUnits = Math.max(0, totalUnitsCount - landownerUnits);

    const rateSqft = Math.max(0, parseNum(unit.rate_per_sqft, 0));
    // Full precision for all salable unit areas (matches Excel E50*G50 without premature 2-dp rounding)
    const effectiveAreaForPricing = superSqft;
    const roundedSuperSqft = roundTo(superSqft, 2);
    const unitPrice = roundTo(effectiveAreaForPricing * rateSqft, 2);
    const developerAmount = roundTo(unitPrice * developerUnits, 2);
    const grossAmount = roundTo(unitPrice * totalUnitsCount, 2);
    const landownerAmount = roundTo(unitPrice * landownerUnits, 2);

    totalDeveloperUnits += developerUnits;
    totalLandownerUnits += landownerUnits;
    totalReceipts += developerAmount;
    totalGrossReceipts += grossAmount;
    totalLandownerReceipts += landownerAmount;
    totalSalableCarpetSqft += (carpetSqft * totalUnitsCount);
    totalSalableSuperSqft += (effectiveAreaForPricing * totalUnitsCount);

    return {
      ...unit,
      source_floor_id: unit.source_floor_id ?? null,
      source_floor_name: linkedFloor ? linkedFloor.floor_name : null,
      is_floor_linked: hasFloorLink,
      is_super_buildup_area_overridden: useExplicitSuper,
      loading_source: loadingSource,
      loading_inherited_from: loadingInheritedFrom,
      is_loading_configured: effectiveLoadingSqft > 0,
      loading_mode: loadingMode,
      loading_pct: roundTo(loadingPct, 2),
      super_buildup_loading_sqft: roundTo(effectiveLoadingSqft, 2),
      carpet_area_sqm: roundTo(carpetSqm, 4),
      area_for_1_unit_sqm: roundTo(carpetSqm, 4),
      carpet_area_sqft: roundTo(carpetSqft, 2),
      super_buildup_area_sqft: roundedSuperSqft,
      super_buildup_area_sqft_exact: superSqft,
      unit_count: totalUnitsCount,
      landowner_unit_count: landownerUnits,
      developer_unit_count: developerUnits,
      rate_per_sqft: roundTo(rateSqft, 2),
      unit_price: unitPrice,
      total_amount: grossAmount,
      developer_amount: developerAmount,
      landowner_amount: landownerAmount
    };
  });

  // 6. PROJECT VIABILITY SUMMARY
  // Section 4.11: ROI must NOT be calculated until its denominator is explicitly approved.
  const netProfit = totalReceipts - totalProjectCost;
  const profitMarginPct = totalReceipts > 0 ? (netProfit / totalReceipts) * 100 : 0;

  const isConfigured = (effectivePlineSqm > 0 && rrRate > 0) || totalProjectCost > 0 || totalReceipts > 0;

  return {
    engineVersion: ENGINE_VERSION,
    businessRuleVersion: BUSINESS_RULE_VERSION,
    isConfigured,
    defaultLoading: {
      mode: projLoadingMode,
      pct: roundTo(projLoadingPct, 2),
      sqft: roundTo(projLoadingSqft, 2)
    },
    rrRate,
    tdrPurchaseFactor,
    estimatedCostARate,
    estimatedCostBRate,
    estimatedCostA,
    estimatedCostB,
    totalStatutoryDemandA: roundTo(totalStatutoryDemandA, 2),
    costOfTdrB: costOfTdrB.effective,
    costOfTdrB_details: costOfTdrB,
    totalExpensesC: roundTo(totalExpensesC, 2),
    additionalExpensesDetails: {
      minor_expenses: minorExpenses,
      bpms_staff_charges: bpmsCharges,
      airport_noc: airportNoc,
      fire_noc: fireNoc,
      entertainment_charges: entertainment,
      consultants_fees: consultantsFeesDetails,
      extra_stamp_duty: extraStampDuty,
      advocate_fees: advocateFees
    },
    consultantsFees: consultantsFeesDetails.effective,
    consultantsFeePct: effectiveConsultantsFeePct,
    consultantsFees_details: consultantsFeesDetails,
    costOfPlotH: costOfPlotH.effective,
    costOfPlotH_details: costOfPlotH,
    isCostOfPlotIncluded: costOfPlotH.is_included !== false,
    costOfConstructionD: costOfConstructionD.effective,
    costOfConstructionD_details: costOfConstructionD,
    costOfBasementE: costOfBasementE.effective,
    costOfBasementE_details: costOfBasementE,
    rentCostF: rentCostF.effective,
    rentF: rentCostF.effective,
    rentCostF_details: rentCostF,
    rentF_details: rentCostF,
    stackedParkingCostG: stackedParkingCostG.effective,
    stackedParkingG: stackedParkingCostG.effective,
    stackedParkingCostG_details: stackedParkingCostG,
    stackedParkingG_details: stackedParkingCostG,
    costOfInfrastructure: roundTo(costOfInfra, 2),
    costOfInfrastructure_details: costOfInfrastructureDetails,
    interestAmount: roundTo(interestCost, 2),
    developmentCostsSubtotal: roundTo(developmentCostsSubtotal, 2),
    totalProjectCost: roundTo(totalProjectCost, 2),
    totalExpenses: roundTo(totalExpenses, 2),
    totalReceipts: roundTo(totalReceipts, 2),
    totalGrossReceipts: roundTo(totalGrossReceipts, 2),
    totalLandownerReceipts: roundTo(totalLandownerReceipts, 2),
    totalDeveloperUnits,
    totalLandownerUnits,
    netProfit: roundTo(netProfit, 2),
    roiPct: null,
    roiApproved: false,
    profitMarginPct: roundTo(profitMarginPct, 2),

    evaluatedStatutoryCharges,
    evaluatedSalableUnits,
    floorUnitAreas,
    weightedAverageAreaPerUnitSqm: areaMetrics.weightedAverageAreaPerUnitSqm ?? null,
    weightedAverageAreaPerUnitSqft: areaMetrics.weightedAverageAreaPerUnitSqft ?? null,
    totalSalableCarpetSqft: roundTo(totalSalableCarpetSqft, 2),
    totalSalableSuperSqft: roundTo(totalSalableSuperSqft, 2),
    calculationTrace: {
      area_basis_used: useFloorBasis ? 'floor_wise' : 'fsi_table',
      effective_pline_sqm: effectivePlineSqm,
      cost_a: { formulaId: 'FV-01', excelCell: 'FINANCIAL VIABILITY!G8', inputs: { pline_sqm: effectivePlineSqm, rate: estimatedCostARate }, result: estimatedCostA },
      cost_b: { formulaId: 'FV-01', excelCell: 'FINANCIAL VIABILITY!G9', inputs: { pline_sqm: effectivePlineSqm, rate: estimatedCostBRate }, result: estimatedCostB },
      category_a_nmc_demand: { formulaId: 'FV-15', excelCell: 'FINANCIAL VIABILITY!J26', result: roundTo(totalStatutoryDemandA, 2) },
      category_b_cost_of_tdr: { formulaId: 'FV-16', excelCell: 'FINANCIAL VIABILITY!J27', inputs: { tdr_sqm: effectiveTdrSqm, rr_rate: rrRate, tdr_purchase_factor: tdrPurchaseFactor }, result: costOfTdrB.effective, manualOverrideStatus: costOfTdrB.has_override },
      category_c_expenses: { formulaId: 'FV-17', excelCell: 'FINANCIAL VIABILITY!J35', result: roundTo(totalExpensesC, 2) },
      category_d_construction: { formulaId: 'FV-19', excelCell: 'FINANCIAL VIABILITY!J37', inputs: { pline_sqm: effectivePlineSqm, rate: constRate }, result: costOfConstructionD.effective, manualOverrideStatus: costOfConstructionD.has_override },
      category_e_basement: { formulaId: 'FV-20', excelCell: 'FINANCIAL VIABILITY!G40', inputs: { area: basementArea, rate: basementRate }, result: costOfBasementE.effective, manualOverrideStatus: costOfBasementE.has_override },
      category_f_rent: { formulaId: 'FV-21', excelCell: 'FINANCIAL VIABILITY!G41', inputs: { tenements: rentTenements, per_month: rentPerMonth, months: rentMonths }, result: rentCostF.effective, manualOverrideStatus: rentCostF.has_override },
      category_g_stacked_parking: { formulaId: 'FV-22', excelCell: 'FINANCIAL VIABILITY!G42', inputs: { slots: parkingSlots, cost_per_slot: parkingSlotCost }, result: stackedParkingCostG.effective, manualOverrideStatus: stackedParkingCostG.has_override },
      category_h_cost_of_plot: { formulaId: 'FV-18', excelCell: 'FINANCIAL VIABILITY!J36', inputs: { plot_area_sqm: plotAreaSqm, rate: effectivePlotRate }, result: costOfPlotH.effective, manualOverrideStatus: costOfPlotH.has_override },
      total_project_cost: { formulaId: 'FV-23', excelCell: 'FINANCIAL VIABILITY!J43', result: roundTo(totalProjectCost, 2) },
      total_receipts: { formulaId: 'FV-25', excelCell: 'FINANCIAL VIABILITY!I53', result: roundTo(totalReceipts, 2) },
      net_profit: { formulaId: 'FV-26', excelCell: 'FINANCIAL VIABILITY!D64', result: roundTo(netProfit, 2) },
      timestamp: new Date().toISOString()
    }
  };
}


module.exports = {
  SQM_TO_SQFT,
  AREA_BALANCE_ROUNDING_TOLERANCE_SQM,
  ENGINE_VERSION,
  BUSINESS_RULE_VERSION,
  PLOT_CLASSIFICATION_MASTER,
  CLASSIFICATION_CODES,
  ROAD_WIDTH_CATEGORIES,
  DEFAULT_CLASSIFICATION,
  DEFAULT_ROAD_WIDTH_CATEGORY,
  normalizePlotClassification,
  normalizeRoadWidthCategory,
  getPlotClassificationFactors,
  getConfigVersion,
  ROAD_WIDTH_TDR_MAP,
  ROAD_WIDTH_TOTAL_TDR_MAP,
  REGULATORY_PROFILES,
  parseNum,
  parseOptNum,
  DEFAULT_LOBBY_AREA_PCT,
  DEFAULT_ESTIMATED_COST_A_RATE,
  DEFAULT_ESTIMATED_COST_B_RATE,
  DEFAULT_CONSULTANTS_FEE_PCT,
  DEFAULT_ADDITIONAL_EXPENSES,
  isHeightContributingFloor,
  isParkingOnlyFloor,
  isGroundParkingFloor,
  validateAreaStatementInputs,
  deriveTdrSplit,
  resolvePermissibleTdr,
  distributePlineEqually,
  distributeFsiAndAncillary,
  calculateParkingRequirements,
  calculateAreaMetrics,
  calculateFinancialMetrics,
};
