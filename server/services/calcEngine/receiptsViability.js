// server/services/calcEngine/receiptsViability.js
// Pure Receipts and Project Viability calculation stage (Section 6).
// Gross Savings, Net Savings, ROI, Initial Investment are "Not defined" per Q7.

const { D0, add, sub, mul, div, sum, roundMoney, toExactStr, toFixedStr } = require('./decimal');
const { sqmToSqft, assertUnitMatch } = require('./units');
const { getRuleDecimal, getRuleInt } = require('./ruleset');
const { ENGINE_VERSION } = require('./areaStatement');

function computeReceiptsAndViability(financialResult, floorResult, unitRowsInput = [], ruleset) {
  const warnings = [];
  const errors = [];
  const trace = {};

  const moneyDp = getRuleInt(ruleset, 'rounding.money_dp');
  const displayDp = getRuleInt(ruleset, 'rounding.area_display_dp');
  const m2ToFt2 = getRuleDecimal(ruleset, 'area.m2_to_ft2');

  const rows = Array.isArray(unitRowsInput) ? unitRowsInput : [];
  const rowMap = new Map();
  const seenFloorRefs = new Map();

  // First pass: resolve base areas in ft2 and check floor reference overlaps (D10 / Q5)
  const resolvedBaseRows = rows.map((row, idx) => {
    const rowId = row.id || `unit_row_${idx + 1}`;
    const floorRefs = Array.isArray(row.floor_refs) ? row.floor_refs : [];
    for (const fRef of floorRefs) {
      if (seenFloorRefs.has(fRef)) {
        warnings.push({
          code: 'UNIT_FLOOR_OVERLAP',
          rowId,
          floorRef: fRef,
          previousRowId: seenFloorRefs.get(fRef),
          message: `Floor reference '${fRef}' is used in multiple unit rows (${seenFloorRefs.get(fRef)} and ${rowId}) (Q5).`
        });
      } else {
        seenFloorRefs.set(fRef, rowId);
      }
    }

    // Base area in ft2 (convert from m2 if base_area_sqm provided; never mislabel m2 as ft2, D16)
    let baseAreaFt2;
    let baseSource;
    if (row.base_area_sqm !== undefined && row.base_area_sqm !== null) {
      baseAreaFt2 = sqmToSqft(D0(row.base_area_sqm), m2ToFt2);
      baseSource = 'calculated';
    } else {
      baseAreaFt2 = D0(row.base_area_ft2);
      baseSource = 'manual';
    }

    const entry = { row, rowId, floorRefs, baseAreaFt2, baseSource };
    rowMap.set(rowId, entry);
    return entry;
  });

  // Second pass: resolve loading, super built-up, unit price, row total
  const evaluatedRows = resolvedBaseRows.map(({ row, rowId, floorRefs, baseAreaFt2, baseSource }) => {
    let loadingMethod = row.loading_method || 'fixed';
    let loadingValue = D0(row.loading_value);
    let parentRowId = row.parent_row_id || null;
    let loadingSource = 'manual';

    if (loadingMethod === 'inherited') {
      loadingSource = 'inherited';
      const parent = parentRowId ? rowMap.get(parentRowId) : null;
      if (parent && parent.row) {
        const parentMethod = parent.row.loading_method === 'percentage' ? 'percentage' : 'fixed';
        loadingMethod = parentMethod;
        loadingValue = D0(parent.row.loading_value);
      } else {
        loadingMethod = 'fixed';
        loadingValue = D0(0);
      }
    }

    const loadingAreaFt2 = loadingMethod === 'percentage'
      ? mul(baseAreaFt2, div(loadingValue, D0(100)))
      : loadingValue;

    const superBuiltupFt2 = add(baseAreaFt2, loadingAreaFt2);
    const ratePerFt2 = D0(row.rate_per_ft2);
    assertUnitMatch('ft2', 'per_ft2', `unit_row.${rowId}`);

    const units = D0(row.units || 0);
    const unitPrice = mul(superBuiltupFt2, ratePerFt2);
    const rowTotal = roundMoney(mul(unitPrice, units), moneyDp);

    trace[`unit_row.${rowId}`] = {
      formulaId: 'RECEIPT_UNIT_ROW',
      inputs: {
        base_area_ft2: toExactStr(baseAreaFt2),
        loading_area_ft2: toExactStr(loadingAreaFt2),
        super_builtup_ft2: toExactStr(superBuiltupFt2),
        rate_per_ft2: toExactStr(ratePerFt2),
        units: toExactStr(units)
      },
      sourceTags: {
        base_area_ft2: baseSource,
        loading_area_ft2: loadingSource,
        rate_per_ft2: 'manual',
        units: 'manual'
      }
    };

    return {
      id: rowId,
      description: row.description || '',
      floor_refs: floorRefs,
      unit_type: row.unit_type || 'standard',
      area_source: row.area_source || (floorRefs.length > 0 ? floorRefs.join('+') : 'manual'),
      base_area_ft2: toFixedStr(baseAreaFt2, displayDp),
      loading_method: row.loading_method || 'fixed',
      loading_value: toExactStr(loadingValue),
      parent_row_id: parentRowId,
      loading_area_ft2: toFixedStr(loadingAreaFt2, displayDp),
      super_builtup_ft2: toFixedStr(superBuiltupFt2, displayDp),
      units: toExactStr(units),
      rate_per_ft2: toFixedStr(ratePerFt2, moneyDp),
      unit_price: toFixedStr(roundMoney(unitPrice, moneyDp), moneyDp),
      row_total: toFixedStr(rowTotal, moneyDp),
      _exactRowTotal: rowTotal,
      _exactUnits: units
    };
  });

  const totalReceipts = roundMoney(sum(evaluatedRows.map((r) => r._exactRowTotal)), moneyDp);
  const totalUnits = sum(evaluatedRows.map((r) => r._exactUnits));

  const projectCost = financialResult.values._exact.totalDevelopmentCost;
  const profit = roundMoney(sub(totalReceipts, projectCost), moneyDp);
  const isDeficit = profit.lt(0);

  trace.viability = {
    formulaId: 'VIABILITY_PROFIT',
    inputs: {
      total_receipts: toFixedStr(totalReceipts, moneyDp),
      project_cost: toFixedStr(projectCost, moneyDp)
    },
    sourceTags: {
      total_receipts: 'calculated',
      project_cost: 'calculated'
    }
  };

  return {
    engineVersion: ENGINE_VERSION,
    rulesetVersion: ruleset.version,
    values: {
      unit_rows: evaluatedRows.map(({ _exactRowTotal, _exactUnits, ...rest }) => rest),
      total_receipts: toFixedStr(totalReceipts, moneyDp),
      total_units: toExactStr(totalUnits),
      project_cost: toFixedStr(projectCost, moneyDp),
      profit: toFixedStr(profit, moneyDp),
      is_deficit: isDeficit,
      // Q7: blocked until formulas are supplied — never return 0
      gross_savings: 'Not defined',
      net_savings: 'Not defined',
      roi: 'Not defined',
      initial_investment: 'Not defined'
    },
    warnings,
    errors,
    trace
  };
}

module.exports = {
  computeReceiptsAndViability
};
