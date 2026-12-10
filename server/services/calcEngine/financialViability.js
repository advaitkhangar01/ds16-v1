// server/services/calcEngine/financialViability.js
// Pure Financial Viability calculation stage (Section 5).
// Exact Decimal arithmetic; unit-validated; caps enforced via min().

const { D0, add, sub, mul, div, min, sum, abs, roundMoney, toExactStr, toFixedStr } = require('./decimal');
const { assertUnitMatch } = require('./units');
const { getRuleDecimal, getRuleUnit, getRuleInt } = require('./ruleset');
const { ENGINE_VERSION } = require('./areaStatement');

function computeFinancialViability(areaResult, floorResult, financialInputs = {}, ruleset) {
  const warnings = [];
  const errors = [];
  const trace = {};

  const moneyDp = getRuleInt(ruleset, 'rounding.money_dp');
  const areaTol = getRuleDecimal(ruleset, 'tolerance.area_diff');

  // 5.1 Area basis: FSI-table Proposed P-Line by default; warn if differs from active floor-wise total (Q1)
  const fsiPlineSqm = areaResult.values._exact.propPline;
  const floorPlineSqm = floorResult && floorResult.values && floorResult.values._exact
    ? floorResult.values._exact.activeTotalPline
    : fsiPlineSqm;

  const useFloorBasis = financialInputs.area_basis_source === 'floor_wise';
  const plineSqm = useFloorBasis ? floorPlineSqm : fsiPlineSqm;

  if (abs(sub(fsiPlineSqm, floorPlineSqm)).gt(areaTol)) {
    warnings.push({
      code: 'FINANCIAL_AREA_BASIS_MISMATCH',
      fsi_pline_sqm: toFixedStr(fsiPlineSqm, 3),
      floor_pline_sqm: toFixedStr(floorPlineSqm, 3),
      message: `FSI-table Proposed P-Line (${toFixedStr(fsiPlineSqm, 3)} m2) differs from active floor-wise total (${toFixedStr(floorPlineSqm, 3)} m2). Using ${useFloorBasis ? 'floor-wise' : 'FSI-table'} basis (Q1).`
    });
  }

  const plotAreaSqm = areaResult.values._exact.plotableArea;
  const propPremiumSqm = areaResult.values._exact.propPremium;
  const propTdrSqm = areaResult.values._exact.propTdr;
  const propResAncSqm = areaResult.values._exact.propResAnc;

  // Rates (from financialInputs override or ruleset config)
  const rrRate = financialInputs.rr_rate !== undefined && financialInputs.rr_rate !== null
    ? D0(financialInputs.rr_rate)
    : getRuleDecimal(ruleset, 'rr_rate');
  const rrSource = financialInputs.rr_rate !== undefined && financialInputs.rr_rate !== null ? 'manual' : 'config';
  assertUnitMatch('m2', getRuleUnit(ruleset, 'rr_rate'), 'rr_rate');

  const costARate = financialInputs.cost_a_rate !== undefined && financialInputs.cost_a_rate !== null
    ? D0(financialInputs.cost_a_rate)
    : getRuleDecimal(ruleset, 'cost.a_rate');
  assertUnitMatch('m2', getRuleUnit(ruleset, 'cost.a_rate'), 'cost.a_rate');

  const costBRate = financialInputs.cost_b_rate !== undefined && financialInputs.cost_b_rate !== null
    ? D0(financialInputs.cost_b_rate)
    : getRuleDecimal(ruleset, 'cost.b_rate');
  assertUnitMatch('m2', getRuleUnit(ruleset, 'cost.b_rate'), 'cost.b_rate');

  // 5.2 Construction cost bases
  const costA = mul(plineSqm, costARate);
  const costB = mul(plineSqm, costBRate);

  trace.cost_a = { formulaId: 'FIN_COST_A', inputs: { pline_sqm: toExactStr(plineSqm), rate: toExactStr(costARate) }, sourceTags: { pline_sqm: 'calculated', rate: 'config' } };
  trace.cost_b = { formulaId: 'FIN_COST_B', inputs: { pline_sqm: toExactStr(plineSqm), rate: toExactStr(costBRate) }, sourceTags: { pline_sqm: 'calculated', rate: 'config' } };

  // 5.3 Charges (1-13)
  const buildCharge = ({ id, name, basis, areaOrCost, rate, cap = null, calculated, configSource }) => {
    const capped = cap !== null ? min(calculated, cap) : calculated;
    const finalAmt = roundMoney(capped, moneyDp);
    trace[`charge.${id}`] = {
      formulaId: `CHARGE_${id.toUpperCase()}`,
      inputs: { basis, areaOrCost: toExactStr(areaOrCost), rate: toExactStr(rate), cap: cap !== null ? toExactStr(cap) : null },
      sourceTags: { areaOrCost: 'calculated', rate: configSource }
    };
    return {
      id,
      name,
      basis,
      area_or_cost: toFixedStr(areaOrCost, 4),
      rate: toExactStr(rate),
      cap: cap !== null ? toFixedStr(cap, moneyDp) : null,
      calculated: toFixedStr(calculated, 4),
      final: toFixedStr(finalAmt, moneyDp),
      config_source: configSource,
      _exactFinal: finalAmt
    };
  };

  // 1. Plan registration
  const planRegRate = getRuleDecimal(ruleset, 'charge.plan_registration_rate');
  assertUnitMatch('m2', getRuleUnit(ruleset, 'charge.plan_registration_rate'), 'charge.plan_registration_rate');

  // 2. Security deposit
  const secPct = getRuleDecimal(ruleset, 'charge.security_deposit_pct');
  const secCap = getRuleDecimal(ruleset, 'charge.security_deposit_cap');

  // 3. Stacking
  const stackPct = getRuleDecimal(ruleset, 'charge.stacking_pct');
  const stackCap = getRuleDecimal(ruleset, 'charge.stacking_cap');

  // 4. Ancillary
  const ancPctRr = getRuleDecimal(ruleset, 'charge.ancillary_pct_of_rr');

  // 5. Sewer
  const sewerRate = getRuleDecimal(ruleset, 'charge.sewer_rate');
  assertUnitMatch('m2', getRuleUnit(ruleset, 'charge.sewer_rate'), 'charge.sewer_rate');

  // 6. Development
  const devPctRr = getRuleDecimal(ruleset, 'charge.development_pct_of_rr');
  const devCalculated = mul(plineSqm, mul(rrRate, devPctRr));

  // 7. Premium FSI
  const premPctRr = getRuleDecimal(ruleset, 'charge.premium_fsi_pct_of_rr');

  // 8. Tree plantation
  const treeRate = getRuleDecimal(ruleset, 'charge.tree_rate');
  const treePerSqm = getRuleDecimal(ruleset, 'charge.tree_per_sqm');
  const treeCap = getRuleDecimal(ruleset, 'charge.tree_cap');

  // 9. Heritage fund (2% of Development charges)
  const heritagePct = getRuleDecimal(ruleset, 'charge.heritage_pct');

  // 10. Labour welfare cess (1% of Cost B)
  const labourPct = getRuleDecimal(ruleset, 'charge.labour_cess_pct');

  // 11. TDR loading
  const tdrLoadPctRr = getRuleDecimal(ruleset, 'charge.tdr_loading_pct_of_rr');

  // 12. Amalgamation
  const amalgRate = getRuleDecimal(ruleset, 'charge.amalgamation_per_m2');
  assertUnitMatch('m2', getRuleUnit(ruleset, 'charge.amalgamation_per_m2'), 'charge.amalgamation_per_m2');

  // 13. Parking labour welfare
  const parkingAreaSqm = D0(financialInputs.parking_area_sqm);
  const parkLabourPct = getRuleDecimal(ruleset, 'charge.parking_labour_pct');

  const charges = [
    buildCharge({
      id: 'plan_registration',
      name: 'Plan registration',
      basis: 'P-Line (m2)',
      areaOrCost: plineSqm,
      rate: planRegRate,
      calculated: mul(plineSqm, planRegRate),
      configSource: 'charge.plan_registration_rate'
    }),
    buildCharge({
      id: 'security_deposit',
      name: 'Security deposit',
      basis: 'Cost A',
      areaOrCost: costA,
      rate: secPct,
      cap: secCap,
      calculated: mul(costA, secPct),
      configSource: 'charge.security_deposit_pct|cap'
    }),
    buildCharge({
      id: 'stacking',
      name: 'Stacking',
      basis: 'Cost A',
      areaOrCost: costA,
      rate: stackPct,
      cap: stackCap,
      calculated: mul(costA, stackPct),
      configSource: 'charge.stacking_pct|cap'
    }),
    buildCharge({
      id: 'ancillary',
      name: 'Ancillary',
      basis: 'Residential ancillary (m2)',
      areaOrCost: propResAncSqm,
      rate: mul(rrRate, ancPctRr),
      calculated: mul(propResAncSqm, mul(rrRate, ancPctRr)),
      configSource: 'charge.ancillary_pct_of_rr'
    }),
    buildCharge({
      id: 'sewer',
      name: 'Sewer',
      basis: 'P-Line (m2)',
      areaOrCost: plineSqm,
      rate: sewerRate,
      calculated: mul(plineSqm, sewerRate),
      configSource: 'charge.sewer_rate'
    }),
    buildCharge({
      id: 'development',
      name: 'Development',
      basis: 'P-Line (m2)',
      areaOrCost: plineSqm,
      rate: mul(rrRate, devPctRr),
      calculated: devCalculated,
      configSource: 'charge.development_pct_of_rr'
    }),
    buildCharge({
      id: 'premium_fsi',
      name: 'Premium FSI',
      basis: 'Proposed premium (m2)',
      areaOrCost: propPremiumSqm,
      rate: mul(rrRate, premPctRr),
      calculated: mul(propPremiumSqm, mul(rrRate, premPctRr)),
      configSource: 'charge.premium_fsi_pct_of_rr'
    }),
    buildCharge({
      id: 'tree_plantation',
      name: 'Tree plantation',
      basis: 'P-Line / 74.32 (m2)',
      areaOrCost: plineSqm,
      rate: treeRate,
      cap: treeCap,
      calculated: mul(div(plineSqm, treePerSqm), treeRate),
      configSource: 'charge.tree_rate|tree_per_sqm|tree_cap'
    }),
    buildCharge({
      id: 'heritage_fund',
      name: 'Heritage fund',
      basis: 'Development charges',
      areaOrCost: devCalculated,
      rate: heritagePct,
      calculated: mul(devCalculated, heritagePct),
      configSource: 'charge.heritage_pct'
    }),
    buildCharge({
      id: 'labour_welfare_cess',
      name: 'Labour welfare cess',
      basis: 'Cost B',
      areaOrCost: costB,
      rate: labourPct,
      calculated: mul(costB, labourPct),
      configSource: 'charge.labour_cess_pct'
    }),
    buildCharge({
      id: 'tdr_loading',
      name: 'TDR loading',
      basis: 'Proposed TDR (m2)',
      areaOrCost: propTdrSqm,
      rate: mul(rrRate, tdrLoadPctRr),
      calculated: mul(propTdrSqm, mul(rrRate, tdrLoadPctRr)),
      configSource: 'charge.tdr_loading_pct_of_rr'
    }),
    buildCharge({
      id: 'amalgamation',
      name: 'Amalgamation',
      basis: 'Plot area (m2)',
      areaOrCost: plotAreaSqm,
      rate: amalgRate,
      calculated: mul(plotAreaSqm, amalgRate),
      configSource: 'charge.amalgamation_per_m2'
    }),
    buildCharge({
      id: 'parking_labour_welfare',
      name: 'Parking labour welfare',
      basis: 'Parking area * Cost B rate',
      areaOrCost: mul(parkingAreaSqm, costBRate),
      rate: parkLabourPct,
      calculated: mul(mul(parkingAreaSqm, costBRate), parkLabourPct),
      configSource: 'charge.parking_labour_pct'
    })
  ];

  // A: NMC / Demand total = sum of rows 1-13
  const categoryA = roundMoney(sum(charges.map((c) => c._exactFinal)), moneyDp);

  // 5.4 B: Cost of TDR
  const tdrPurchasePct = getRuleDecimal(ruleset, 'tdr.purchase_pct_of_rr');
  const tdrPurchaseRate = mul(rrRate, tdrPurchasePct);
  const categoryB = roundMoney(mul(propTdrSqm, tdrPurchaseRate), moneyDp);

  // 5.5 C: Additional approval expenses (all 6 lines included once, fixing D7)
  const addExp = financialInputs.additional_expenses || {};
  const expenseLines = {
    minor_expenses: roundMoney(D0(addExp.minor_expenses), moneyDp),
    bpms_staff_charges: roundMoney(D0(addExp.bpms_staff_charges), moneyDp),
    airport_noc: roundMoney(D0(addExp.airport_noc), moneyDp),
    fire_noc: roundMoney(D0(addExp.fire_noc), moneyDp),
    entertainment_charges: roundMoney(D0(addExp.entertainment_charges), moneyDp),
    extra_stamp_duty: roundMoney(D0(addExp.extra_stamp_duty), moneyDp)
  };
  const categoryC = roundMoney(sum(Object.values(expenseLines)), moneyDp);

  // D: Construction
  const constructionRate = financialInputs.construction_rate !== undefined && financialInputs.construction_rate !== null
    ? D0(financialInputs.construction_rate)
    : getRuleDecimal(ruleset, 'cost.construction_rate');
  assertUnitMatch('m2', getRuleUnit(ruleset, 'cost.construction_rate'), 'cost.construction_rate');
  const categoryD = roundMoney(mul(plineSqm, constructionRate), moneyDp);

  // E: Basement (only if basement exists, fixing D1)
  const basementAreaSqm = D0(financialInputs.basement_area_sqm);
  const basementRate = getRuleDecimal(ruleset, 'cost.basement_rate');
  assertUnitMatch('m2', getRuleUnit(ruleset, 'cost.basement_rate'), 'cost.basement_rate');
  const categoryE = basementAreaSqm.gt(0)
    ? roundMoney(mul(basementAreaSqm, basementRate), moneyDp)
    : D0(0);

  // F: Rent (optional)
  const rentPerTenement = D0(financialInputs.rent_per_tenement);
  const rentTenements = D0(financialInputs.rent_tenements);
  const rentMonths = D0(financialInputs.rent_months);
  const categoryF = roundMoney(mul(mul(rentPerTenement, rentTenements), rentMonths), moneyDp);

  // G: Stacked parking (optional)
  const parkingStacks = D0(financialInputs.parking_stacks);
  const stackUnitCost = getRuleDecimal(ruleset, 'cost.stack_unit');
  const categoryG = roundMoney(mul(parkingStacks, stackUnitCost), moneyDp);

  // H: Plot (flagged Q6)
  const plotRate = financialInputs.plot_rate !== undefined && financialInputs.plot_rate !== null
    ? D0(financialInputs.plot_rate)
    : getRuleDecimal(ruleset, 'cost.plot_rate');
  assertUnitMatch('m2', getRuleUnit(ruleset, 'cost.plot_rate'), 'cost.plot_rate');
  const categoryH = roundMoney(mul(plotAreaSqm, plotRate), moneyDp);

  if (financialInputs.plot_rate === undefined || financialInputs.plot_rate === null) {
    warnings.push({
      code: 'PLOT_RATE_UNCONFIRMED',
      field: 'category_h_plot',
      message: `Plot cost uses formula rate ${toExactStr(plotRate)}/m2 (Q6 open question; workbook label says 30,000).`
    });
  }

  // Optional interest & infrastructure (zero by default, never invented)
  const interestCost = roundMoney(D0(financialInputs.interest_cost), moneyDp);
  const infrastructureCost = roundMoney(D0(financialInputs.infrastructure_cost), moneyDp);

  const totalDevelopmentCost = roundMoney(
    sum([categoryA, categoryB, categoryC, categoryD, categoryE, categoryF, categoryG, categoryH, interestCost, infrastructureCost]),
    moneyDp
  );

  trace.total_development_cost = {
    formulaId: 'FIN_TOTAL_DEV_COST',
    inputs: {
      A: toFixedStr(categoryA, moneyDp),
      B: toFixedStr(categoryB, moneyDp),
      C: toFixedStr(categoryC, moneyDp),
      D: toFixedStr(categoryD, moneyDp),
      E: toFixedStr(categoryE, moneyDp),
      F: toFixedStr(categoryF, moneyDp),
      G: toFixedStr(categoryG, moneyDp),
      H: toFixedStr(categoryH, moneyDp),
      interest: toFixedStr(interestCost, moneyDp),
      infrastructure: toFixedStr(infrastructureCost, moneyDp)
    },
    sourceTags: {
      A: 'calculated', B: 'calculated', C: 'manual', D: 'calculated',
      E: basementAreaSqm.gt(0) ? 'calculated' : 'config',
      F: 'manual', G: 'manual', H: 'calculated',
      interest: 'manual', infrastructure: 'manual'
    }
  };

  return {
    engineVersion: ENGINE_VERSION,
    rulesetVersion: ruleset.version,
    values: {
      area_basis_used: useFloorBasis ? 'floor_wise' : 'fsi_table',
      pline_sqm: toFixedStr(plineSqm, 4),
      fsi_pline_sqm: toFixedStr(fsiPlineSqm, 4),
      floor_pline_sqm: toFixedStr(floorPlineSqm, 4),
      rr_rate: toFixedStr(rrRate, moneyDp),
      rr_source: rrSource,
      cost_a: toFixedStr(costA, moneyDp),
      cost_b: toFixedStr(costB, moneyDp),
      charges: charges.map(({ _exactFinal, ...rest }) => rest),
      category_a_nmc_demand: toFixedStr(categoryA, moneyDp),
      category_b_cost_of_tdr: toFixedStr(categoryB, moneyDp),
      category_c_additional_expenses: toFixedStr(categoryC, moneyDp),
      additional_expense_lines: Object.fromEntries(
        Object.entries(expenseLines).map(([k, v]) => [k, toFixedStr(v, moneyDp)])
      ),
      category_d_construction: toFixedStr(categoryD, moneyDp),
      category_e_basement: toFixedStr(categoryE, moneyDp),
      category_f_rent: toFixedStr(categoryF, moneyDp),
      category_g_stacked_parking: toFixedStr(categoryG, moneyDp),
      category_h_plot: toFixedStr(categoryH, moneyDp),
      interest_cost: toFixedStr(interestCost, moneyDp),
      infrastructure_cost: toFixedStr(infrastructureCost, moneyDp),
      total_development_cost: toFixedStr(totalDevelopmentCost, moneyDp),
      _exact: {
        totalDevelopmentCost
      }
    },
    warnings,
    errors,
    trace
  };
}

module.exports = {
  computeFinancialViability
};
