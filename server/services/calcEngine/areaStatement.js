// server/services/calcEngine/areaStatement.js
// Pure Area Statement calculation stage (Section 4).
// Computes in exact Decimal in m2; ft2 is derived as a view via m2 * area.m2_to_ft2.

const { D0, add, sub, mul, div, abs, roundArea, toExactStr, toFixedStr } = require('./decimal');
const { sqmToSqft } = require('./units');
const { getRuleDecimal, getRuleInt } = require('./ruleset');

const ENGINE_VERSION = 'ds16-calc-4.0.0';

function addTrace(trace, key, formulaId, inputs, sourceTags) {
  trace[key] = { formulaId, inputs, sourceTags };
}

/**
 * Pure Area Statement calculation.
 * @param {Object} inputs
 * @param {Object} ruleset
 */
function computeAreaStatement(inputs = {}, ruleset) {
  const warnings = [];
  const errors = [];
  const trace = {};

  const m2ToFt2 = getRuleDecimal(ruleset, 'area.m2_to_ft2');
  const internalDp = getRuleInt(ruleset, 'rounding.area_internal_dp');
  const displayDp = getRuleInt(ruleset, 'rounding.area_display_dp');
  const fsiTol = getRuleDecimal(ruleset, 'tolerance.fsi_diff');

  // 4.1 Plot area: keep 4 separate inputs, selectable reference (default city_survey)
  const plotRecordArea = D0(inputs.plot_record_area_sqm);
  const citySurveyArea = D0(inputs.city_survey_area_sqm ?? inputs.plot_area_sqm);
  const siteArea = D0(inputs.site_area_sqm);
  const dpDeductions = D0(inputs.dp_deductions_sqm);

  const referenceChoice = ['plot_record', 'city_survey', 'site'].includes(inputs.reference_area_source)
    ? inputs.reference_area_source
    : 'city_survey';

  const referenceMap = {
    plot_record: plotRecordArea,
    city_survey: citySurveyArea,
    site: siteArea
  };
  const referenceArea = referenceMap[referenceChoice];
  const plotableArea = sub(referenceArea, dpDeductions);

  if (plotableArea.gt(referenceArea) || plotableArea.lt(0)) {
    errors.push({
      code: 'PLOTABLE_EXCEEDS_REFERENCE',
      message: `Plotable area (${toFixedStr(plotableArea, displayDp)} m2) must be between 0 and Reference area (${toFixedStr(referenceArea, displayDp)} m2).`,
      field: 'plotable_area_sqm'
    });
  }

  addTrace(trace, 'reference_area_sqm', 'AREA_REFERENCE_SELECT', {
    reference_area_source: referenceChoice,
    value: toExactStr(referenceArea)
  }, { reference_area_source: 'manual', value: 'manual' });

  addTrace(trace, 'plotable_area_sqm', 'AREA_PLOTABLE', {
    reference_area_sqm: toExactStr(referenceArea),
    dp_deductions_sqm: toExactStr(dpDeductions)
  }, { reference_area_sqm: 'manual', dp_deductions_sqm: 'manual' });

  // 4.2 FSI components (Permissible and Proposed are independent)
  const basicFactor = inputs.basic_fsi_factor !== undefined && inputs.basic_fsi_factor !== null
    ? D0(inputs.basic_fsi_factor)
    : getRuleDecimal(ruleset, 'fsi.basic_factor');
  const basicSource = inputs.basic_fsi_factor !== undefined && inputs.basic_fsi_factor !== null ? 'manual' : 'config';

  const premiumFactor = inputs.premium_fsi_factor !== undefined && inputs.premium_fsi_factor !== null
    ? D0(inputs.premium_fsi_factor)
    : getRuleDecimal(ruleset, 'fsi.premium_factor');
  const premiumSource = inputs.premium_fsi_factor !== undefined && inputs.premium_fsi_factor !== null ? 'manual' : 'config';

  const permTdrFactor = inputs.permissible_tdr_factor !== undefined && inputs.permissible_tdr_factor !== null
    ? D0(inputs.permissible_tdr_factor)
    : getRuleDecimal(ruleset, 'fsi.tdr_permissible_factor');
  const permTdrSource = inputs.permissible_tdr_factor !== undefined && inputs.permissible_tdr_factor !== null ? 'manual' : 'config';

  const propBasicFactor = inputs.proposed_basic_fsi_factor !== undefined && inputs.proposed_basic_fsi_factor !== null
    ? D0(inputs.proposed_basic_fsi_factor)
    : basicFactor;
  const propPremiumFactor = inputs.proposed_premium_fsi_factor !== undefined && inputs.proposed_premium_fsi_factor !== null
    ? D0(inputs.proposed_premium_fsi_factor)
    : premiumFactor;
  const propTdrFactor = inputs.proposed_tdr_factor !== undefined && inputs.proposed_tdr_factor !== null
    ? D0(inputs.proposed_tdr_factor)
    : getRuleDecimal(ruleset, 'fsi.tdr_proposed_factor');
  const propTdrSource = inputs.proposed_tdr_factor !== undefined && inputs.proposed_tdr_factor !== null ? 'manual' : 'config';

  // Permissible FSI
  const permBasic = mul(plotableArea, basicFactor);
  const permPremium = mul(plotableArea, premiumFactor);
  const permTdrRegular = inputs.permissible_regular_tdr_sqm !== undefined && inputs.permissible_regular_tdr_sqm !== null
    ? D0(inputs.permissible_regular_tdr_sqm)
    : mul(plotableArea, permTdrFactor);
  const permTdrSlum = D0(inputs.permissible_slum_tdr_sqm);
  const permTdr = add(permTdrRegular, permTdrSlum);
  const permBuiltup = add(add(permBasic, permPremium), permTdr);

  // Proposed FSI
  const propBasic = mul(plotableArea, propBasicFactor);
  const propPremium = mul(plotableArea, propPremiumFactor);
  const propTdrRegular = inputs.proposed_regular_tdr_sqm !== undefined && inputs.proposed_regular_tdr_sqm !== null
    ? D0(inputs.proposed_regular_tdr_sqm)
    : mul(plotableArea, propTdrFactor);
  const propTdrSlum = D0(inputs.proposed_slum_tdr_sqm);
  const propTdr = add(propTdrRegular, propTdrSlum);
  const propBuiltup = add(add(propBasic, propPremium), propTdr);

  // Warn if proposed FSI component > permissible FSI component
  if (propBasic.gt(permBasic)) {
    warnings.push({ code: 'PROPOSED_BASIC_EXCEEDS_PERMISSIBLE', field: 'proposed_basic_sqm', message: 'Proposed Basic FSI exceeds Permissible Basic FSI.' });
  }
  if (propPremium.gt(permPremium)) {
    warnings.push({ code: 'PROPOSED_PREMIUM_EXCEEDS_PERMISSIBLE', field: 'proposed_premium_sqm', message: 'Proposed Premium FSI exceeds Permissible Premium FSI.' });
  }
  if (propTdr.gt(permTdr)) {
    warnings.push({ code: 'PROPOSED_TDR_EXCEEDS_PERMISSIBLE', field: 'proposed_tdr_sqm', message: 'Proposed TDR exceeds Permissible TDR.' });
  }

  addTrace(trace, 'permissible_basic_sqm', 'FSI_BASIC', { plotable: toExactStr(plotableArea), factor: toExactStr(basicFactor) }, { plotable: 'calculated', factor: basicSource });
  addTrace(trace, 'permissible_premium_sqm', 'FSI_PREMIUM', { plotable: toExactStr(plotableArea), factor: toExactStr(premiumFactor) }, { plotable: 'calculated', factor: premiumSource });
  addTrace(trace, 'permissible_tdr_sqm', 'FSI_TDR_PERMISSIBLE', { regular: toExactStr(permTdrRegular), slum: toExactStr(permTdrSlum), factor: toExactStr(permTdrFactor) }, { regular: 'calculated', slum: 'manual', factor: permTdrSource });
  addTrace(trace, 'permissible_builtup_sqm', 'FSI_BUILTUP_SUM', { basic: toExactStr(permBasic), premium: toExactStr(permPremium), tdr: toExactStr(permTdr) }, { basic: 'calculated', premium: 'calculated', tdr: 'calculated' });

  addTrace(trace, 'proposed_basic_sqm', 'FSI_BASIC', { plotable: toExactStr(plotableArea), factor: toExactStr(propBasicFactor) }, { plotable: 'calculated', factor: basicSource });
  addTrace(trace, 'proposed_premium_sqm', 'FSI_PREMIUM', { plotable: toExactStr(plotableArea), factor: toExactStr(propPremiumFactor) }, { plotable: 'calculated', factor: premiumSource });
  addTrace(trace, 'proposed_tdr_sqm', 'FSI_TDR_PROPOSED', { regular: toExactStr(propTdrRegular), slum: toExactStr(propTdrSlum), factor: toExactStr(propTdrFactor) }, { regular: 'calculated', slum: 'manual', factor: propTdrSource });
  addTrace(trace, 'proposed_builtup_sqm', 'FSI_BUILTUP_SUM', { basic: toExactStr(propBasic), premium: toExactStr(propPremium), tdr: toExactStr(propTdr) }, { basic: 'calculated', premium: 'calculated', tdr: 'calculated' });

  // 4.3 Total FSI (ratio = Built-up / Plotable, and sum of component factors for permissible)
  const permTotalFsi = plotableArea.gt(0) ? div(permBuiltup, plotableArea) : D0(0);
  const permFactorSum = add(add(basicFactor, premiumFactor), permTdrFactor);
  if (abs(sub(permTotalFsi, permFactorSum)).gt(fsiTol)) {
    warnings.push({
      code: 'FSI_FACTOR_SUM_MISMATCH',
      field: 'permissible_total_fsi',
      message: `Permissible Total FSI (${toFixedStr(permTotalFsi, 3)}) differs from sum of factors (${toFixedStr(permFactorSum, 3)}).`
    });
  }
  const propTotalFsi = plotableArea.gt(0) ? div(propBuiltup, plotableArea) : D0(0);

  addTrace(trace, 'permissible_total_fsi', 'FSI_TOTAL_RATIO', { builtup: toExactStr(permBuiltup), plotable: toExactStr(plotableArea), factor_sum: toExactStr(permFactorSum) }, { builtup: 'calculated', plotable: 'calculated', factor_sum: 'config' });
  addTrace(trace, 'proposed_total_fsi', 'FSI_TOTAL_RATIO', { builtup: toExactStr(propBuiltup), plotable: toExactStr(plotableArea) }, { builtup: 'calculated', plotable: 'calculated' });

  // 4.4 Ancillary (separate commercial and residential; Q2 default 100% residential)
  const commFactor = getRuleDecimal(ruleset, 'ancillary.commercial_factor');
  const resFactor = getRuleDecimal(ruleset, 'ancillary.residential_factor');

  let commSplitPct = inputs.commercial_builtup_pct !== undefined && inputs.commercial_builtup_pct !== null
    ? D0(inputs.commercial_builtup_pct)
    : getRuleDecimal(ruleset, 'ancillary.default_commercial_pct');
  let resSplitPct = inputs.residential_builtup_pct !== undefined && inputs.residential_builtup_pct !== null
    ? D0(inputs.residential_builtup_pct)
    : sub(D0(100), commSplitPct);

  if (!add(commSplitPct, resSplitPct).eq(D0(100))) {
    warnings.push({
      code: 'ANCILLARY_SPLIT_NOT_100_PCT',
      field: 'commercial_builtup_pct',
      message: 'Commercial and Residential built-up split percentages do not sum to 100%.'
    });
  }

  const commRatio = div(commSplitPct, D0(100));
  const resRatio = div(resSplitPct, D0(100));

  const permCommBuiltup = mul(permBuiltup, commRatio);
  const permResBuiltup = mul(permBuiltup, resRatio);
  const permCommAnc = mul(permCommBuiltup, commFactor);
  const permResAnc = mul(permResBuiltup, resFactor);

  const propCommBuiltup = mul(propBuiltup, commRatio);
  const propResBuiltup = mul(propBuiltup, resRatio);
  const propCommAnc = mul(propCommBuiltup, commFactor);
  const propResAnc = mul(propResBuiltup, resFactor);

  addTrace(trace, 'permissible_commercial_ancillary_sqm', 'ANCILLARY_COMMERCIAL', { builtup: toExactStr(permCommBuiltup), factor: toExactStr(commFactor) }, { builtup: 'calculated', factor: 'config' });
  addTrace(trace, 'permissible_residential_ancillary_sqm', 'ANCILLARY_RESIDENTIAL', { builtup: toExactStr(permResBuiltup), factor: toExactStr(resFactor) }, { builtup: 'calculated', factor: 'config' });
  addTrace(trace, 'proposed_commercial_ancillary_sqm', 'ANCILLARY_COMMERCIAL', { builtup: toExactStr(propCommBuiltup), factor: toExactStr(commFactor) }, { builtup: 'calculated', factor: 'config' });
  addTrace(trace, 'proposed_residential_ancillary_sqm', 'ANCILLARY_RESIDENTIAL', { builtup: toExactStr(propResBuiltup), factor: toExactStr(resFactor) }, { builtup: 'calculated', factor: 'config' });

  // 4.5 Total P-Line (both include commercial + residential ancillary, fixing D3)
  const permPline = add(add(permBuiltup, permCommAnc), permResAnc);
  const propPline = add(add(propBuiltup, propCommAnc), propResAnc);

  addTrace(trace, 'permissible_pline_sqm', 'PLINE_TOTAL', { builtup: toExactStr(permBuiltup), commercial_ancillary: toExactStr(permCommAnc), residential_ancillary: toExactStr(permResAnc) }, { builtup: 'calculated', commercial_ancillary: 'calculated', residential_ancillary: 'calculated' });
  addTrace(trace, 'proposed_pline_sqm', 'PLINE_TOTAL', { builtup: toExactStr(propBuiltup), commercial_ancillary: toExactStr(propCommAnc), residential_ancillary: 'calculated' });

  // Format m2 values and derived ft2 view (never a second calculation, D5)
  const m2Values = {
    plot_record_area_sqm: toFixedStr(plotRecordArea, internalDp),
    city_survey_area_sqm: toFixedStr(citySurveyArea, internalDp),
    site_area_sqm: toFixedStr(siteArea, internalDp),
    dp_deductions_sqm: toFixedStr(dpDeductions, internalDp),
    reference_area_source: referenceChoice,
    reference_area_sqm: toFixedStr(referenceArea, internalDp),
    plotable_area_sqm: toFixedStr(plotableArea, internalDp),

    permissible_basic_sqm: toFixedStr(permBasic, internalDp),
    permissible_premium_sqm: toFixedStr(permPremium, internalDp),
    permissible_regular_tdr_sqm: toFixedStr(permTdrRegular, internalDp),
    permissible_slum_tdr_sqm: toFixedStr(permTdrSlum, internalDp),
    permissible_tdr_sqm: toFixedStr(permTdr, internalDp),
    permissible_builtup_sqm: toFixedStr(permBuiltup, internalDp),
    permissible_total_fsi: toFixedStr(permTotalFsi, internalDp),
    permissible_commercial_ancillary_sqm: toFixedStr(permCommAnc, internalDp),
    permissible_residential_ancillary_sqm: toFixedStr(permResAnc, internalDp),
    permissible_pline_sqm: toFixedStr(permPline, internalDp),

    proposed_basic_sqm: toFixedStr(propBasic, internalDp),
    proposed_premium_sqm: toFixedStr(propPremium, internalDp),
    proposed_regular_tdr_sqm: toFixedStr(propTdrRegular, internalDp),
    proposed_slum_tdr_sqm: toFixedStr(propTdrSlum, internalDp),
    proposed_tdr_sqm: toFixedStr(propTdr, internalDp),
    proposed_builtup_sqm: toFixedStr(propBuiltup, internalDp),
    proposed_total_fsi: toFixedStr(propTotalFsi, internalDp),
    proposed_commercial_ancillary_sqm: toFixedStr(propCommAnc, internalDp),
    proposed_residential_ancillary_sqm: toFixedStr(propResAnc, internalDp),
    proposed_pline_sqm: toFixedStr(propPline, internalDp),

    commercial_builtup_pct: toFixedStr(commSplitPct, 2),
    residential_builtup_pct: toFixedStr(resSplitPct, 2)
  };

  // ft2 view derived purely from m2 * area.m2_to_ft2 (dimensionless FSI/pct excluded)
  const ft2View = {
    plotable_area_sqft: toFixedStr(sqmToSqft(plotableArea, m2ToFt2), displayDp),
    permissible_basic_sqft: toFixedStr(sqmToSqft(permBasic, m2ToFt2), displayDp),
    permissible_premium_sqft: toFixedStr(sqmToSqft(permPremium, m2ToFt2), displayDp),
    permissible_tdr_sqft: toFixedStr(sqmToSqft(permTdr, m2ToFt2), displayDp),
    permissible_builtup_sqft: toFixedStr(sqmToSqft(permBuiltup, m2ToFt2), displayDp),
    permissible_commercial_ancillary_sqft: toFixedStr(sqmToSqft(permCommAnc, m2ToFt2), displayDp),
    permissible_residential_ancillary_sqft: toFixedStr(sqmToSqft(permResAnc, m2ToFt2), displayDp),
    permissible_pline_sqft: toFixedStr(sqmToSqft(permPline, m2ToFt2), displayDp),

    proposed_basic_sqft: toFixedStr(sqmToSqft(propBasic, m2ToFt2), displayDp),
    proposed_premium_sqft: toFixedStr(sqmToSqft(propPremium, m2ToFt2), displayDp),
    proposed_tdr_sqft: toFixedStr(sqmToSqft(propTdr, m2ToFt2), displayDp),
    proposed_builtup_sqft: toFixedStr(sqmToSqft(propBuiltup, m2ToFt2), displayDp),
    proposed_commercial_ancillary_sqft: toFixedStr(sqmToSqft(propCommAnc, m2ToFt2), displayDp),
    proposed_residential_ancillary_sqft: toFixedStr(sqmToSqft(propResAnc, m2ToFt2), displayDp),
    proposed_pline_sqft: toFixedStr(sqmToSqft(propPline, m2ToFt2), displayDp)
  };

  return {
    engineVersion: ENGINE_VERSION,
    rulesetVersion: ruleset.version,
    values: {
      ...m2Values,
      ft2View,
      // Keep raw exact decimals for downstream stages
      _exact: {
        plotableArea: roundArea(plotableArea, internalDp),
        permPline: roundArea(permPline, internalDp),
        propPline: roundArea(propPline, internalDp),
        propPremium: roundArea(propPremium, internalDp),
        propTdr: roundArea(propTdr, internalDp),
        propResAnc: roundArea(propResAnc, internalDp),
        propCommAnc: roundArea(propCommAnc, internalDp)
      }
    },
    warnings,
    errors,
    trace
  };
}

module.exports = {
  ENGINE_VERSION,
  computeAreaStatement
};
