// server/services/calcEngine/units.js
// Unit conversion and unit-compatibility validation for DS16.
// Compute in m2; ft2 is always derived as m2 * area.m2_to_ft2.
// Dimensionless values are never unit-converted.

const { D, mul, div } = require('./decimal');

const VALID_AREA_UNITS = new Set(['m2', 'ft2']);
const VALID_RATE_UNITS = new Set(['per_m2', 'per_ft2', 'percent_of_rr', 'percent_of_cost', 'flat']);

/**
 * Convert square meters to square feet using ruleset conversion factor.
 */
function sqmToSqft(sqm, m2ToFt2Factor) {
  return mul(sqm, D(m2ToFt2Factor));
}

/**
 * Convert square feet to square meters using ruleset conversion factor.
 */
function sqftToSqm(sqft, m2ToFt2Factor) {
  return div(sqft, D(m2ToFt2Factor));
}

/**
 * Reject a calculation whose area unit does not match its rate unit.
 * @param {'m2'|'ft2'} areaUnit
 * @param {'per_m2'|'per_ft2'|'percent_of_rr'|'percent_of_cost'|'flat'} rateUnit
 * @param {string} context
 */
function assertUnitMatch(areaUnit, rateUnit, context = '') {
  if (!VALID_AREA_UNITS.has(areaUnit)) {
    const err = new Error(`Invalid area unit '${areaUnit}'${context ? ` in ${context}` : ''}`);
    err.code = 'INVALID_AREA_UNIT';
    throw err;
  }
  if (!VALID_RATE_UNITS.has(rateUnit)) {
    const err = new Error(`Invalid rate unit '${rateUnit}'${context ? ` in ${context}` : ''}`);
    err.code = 'INVALID_RATE_UNIT';
    throw err;
  }
  if (rateUnit === 'per_m2' && areaUnit !== 'm2') {
    const err = new Error(`Unit mismatch${context ? ` in ${context}` : ''}: area is '${areaUnit}' but rate is '${rateUnit}'`);
    err.code = 'UNIT_MISMATCH';
    throw err;
  }
  if (rateUnit === 'per_ft2' && areaUnit !== 'ft2') {
    const err = new Error(`Unit mismatch${context ? ` in ${context}` : ''}: area is '${areaUnit}' but rate is '${rateUnit}'`);
    err.code = 'UNIT_MISMATCH';
    throw err;
  }
}

module.exports = {
  VALID_AREA_UNITS,
  VALID_RATE_UNITS,
  sqmToSqft,
  sqftToSqm,
  assertUnitMatch
};
