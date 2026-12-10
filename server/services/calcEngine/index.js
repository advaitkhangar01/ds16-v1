// server/services/calcEngine/index.js
// Pure DS16 Calculation Engine entry point (Section 2.1).
// No database or network calls inside this module.

const { resolveRuleset } = require('./ruleset');
const { ENGINE_VERSION, computeAreaStatement } = require('./areaStatement');
const { computeSingleScenario, computeFloorScenarios } = require('./floorScenarios');
const { computeFinancialViability } = require('./financialViability');
const { computeReceiptsAndViability } = require('./receiptsViability');

/**
 * Run all financial/area stages in order:
 * Area -> Floor Scenarios -> Financial Viability -> Receipts & Project Viability.
 */
function runCalculationPipeline(inputs = {}, rulesetOverride = null) {
  const startNs = process.hrtime.bigint();
  const ruleset = resolveRuleset(rulesetOverride);

  const area = computeAreaStatement(inputs.area || {}, ruleset);
  const floors = computeFloorScenarios(area, inputs.scenarios || [], ruleset);
  const financial = computeFinancialViability(area, floors, inputs.financial || {}, ruleset);
  const receipts = computeReceiptsAndViability(financial, floors, inputs.unit_rows || [], ruleset);

  const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;

  return {
    engineVersion: ENGINE_VERSION,
    rulesetVersion: ruleset.version,
    durationMs,
    area,
    floors,
    financial,
    receipts,
    warnings: [
      ...area.warnings,
      ...floors.warnings,
      ...financial.warnings,
      ...receipts.warnings
    ],
    errors: [
      ...area.errors,
      ...floors.errors,
      ...financial.errors,
      ...receipts.errors
    ]
  };
}

module.exports = {
  ENGINE_VERSION,
  resolveRuleset,
  computeAreaStatement,
  computeSingleScenario,
  computeFloorScenarios,
  computeFinancialViability,
  computeReceiptsAndViability,
  runCalculationPipeline
};
