// server/services/calcEngine/floorScenarios.js
// Pure Floor-wise P-Line Scenarios, Reconciliations, and Allocation Checks (Sections 4.6 - 4.8).

const { D0, add, sub, mul, div, sum, toExactStr, toFixedStr } = require('./decimal');
const { getRuleDecimal, getRuleInt } = require('./ruleset');
const { ENGINE_VERSION } = require('./areaStatement');

/**
 * Compute one floor-wise scenario and its reconciliations.
 * @param {Object} areaResult - Output from computeAreaStatement
 * @param {Object} scenarioInput - { id, name, isActive, floors: [...], existing_builtup_sqm }
 * @param {Object} ruleset
 */
function computeSingleScenario(areaResult, scenarioInput = {}, ruleset) {
  const warnings = [];
  const errors = [];
  const trace = {};

  const internalDp = getRuleInt(ruleset, 'rounding.area_internal_dp');
  const displayDp = getRuleInt(ruleset, 'rounding.area_display_dp');
  const reconDivFactor = getRuleDecimal(ruleset, 'recon.dividing_factor');
  const reconTdrFactor = getRuleDecimal(ruleset, 'recon.tdr_factor');
  const basicFactor = getRuleDecimal(ruleset, 'fsi.basic_factor');
  const marginDivisor = getRuleDecimal(ruleset, 'margin.divisor');
  const defaultLobbyPct = getRuleDecimal(ruleset, 'floor.lobby_default_pct');
  const areaTol = getRuleDecimal(ruleset, 'tolerance.area_diff');

  const plotableArea = areaResult.values._exact.plotableArea;
  const permPline = areaResult.values._exact.permPline;

  const rawFloors = Array.isArray(scenarioInput.floors) ? scenarioInput.floors : [];
  let prevPline = D0(0);

  const evaluatedFloors = rawFloors.map((floor, idx) => {
    const floorId = floor.id || `floor_${idx + 1}`;
    const floorName = floor.floor_name || `Floor ${idx + 1}`;
    const heightM = D0(floor.height_m);

    // 4.6 A floor's area may be manual or inherited from previous floor.
    const plineSource = floor.pline_source === 'inherited' ? 'inherited' : 'manual';
    const plineArea = plineSource === 'inherited' && idx > 0
      ? prevPline
      : D0(floor.pline_area_sqm);
    prevPline = plineArea;

    // Lobby: manual override or default percentage of floor P-Line (ground floor may be 100% lobby)
    let lobbyArea;
    let lobbySource;
    if (floor.lobby_source === 'manual' && floor.lobby_area_sqm !== undefined && floor.lobby_area_sqm !== null) {
      lobbyArea = D0(floor.lobby_area_sqm);
      lobbySource = 'manual';
    } else {
      const lobbyPct = floor.lobby_pct !== undefined && floor.lobby_pct !== null
        ? D0(floor.lobby_pct)
        : defaultLobbyPct;
      lobbyArea = mul(plineArea, div(lobbyPct, D0(100)));
      lobbySource = floor.lobby_pct !== undefined && floor.lobby_pct !== null ? 'manual' : 'config';
    }

    // Owner = P-Line - Lobby (ground floor all lobby => owner 0)
    const ownerBuildup = sub(plineArea, lobbyArea);
    const saleableBuildup = D0(floor.saleable_buildup_sqm);

    // 4.8 Reconciliation check per floor: Difference = P-Line - (Lobby + Owner + Saleable)
    const allocatedTotal = add(add(lobbyArea, ownerBuildup), saleableBuildup);
    const allocationDiff = sub(plineArea, allocatedTotal);

    if (allocationDiff.abs().gt(areaTol)) {
      warnings.push({
        code: 'FLOOR_ALLOCATION_MISMATCH',
        floorId,
        floorName,
        difference_sqm: toFixedStr(allocationDiff, displayDp),
        message: `Floor '${floorName}' allocation difference is ${toFixedStr(allocationDiff, displayDp)} m2 (P-Line minus Lobby+Owner+Saleable).`
      });
    }

    trace[`floor.${floorId}.pline_area_sqm`] = {
      formulaId: plineSource === 'inherited' ? 'FLOOR_PLINE_INHERIT' : 'FLOOR_PLINE_MANUAL',
      inputs: { value: toExactStr(plineArea) },
      sourceTags: { value: plineSource }
    };
    trace[`floor.${floorId}.owner_buildup_sqm`] = {
      formulaId: 'FLOOR_OWNER_BUILTUP',
      inputs: { pline: toExactStr(plineArea), lobby: toExactStr(lobbyArea) },
      sourceTags: { pline: plineSource, lobby: lobbySource }
    };

    return {
      id: floorId,
      floor_name: floorName,
      height_m: toFixedStr(heightM, 3),
      pline_area_sqm: toFixedStr(plineArea, internalDp),
      pline_source: plineSource,
      lobby_area_sqm: toFixedStr(lobbyArea, internalDp),
      lobby_source: lobbySource,
      owner_buildup_sqm: toFixedStr(ownerBuildup, internalDp),
      saleable_buildup_sqm: toFixedStr(saleableBuildup, internalDp),
      allocation_difference_sqm: toFixedStr(allocationDiff, internalDp),
      _exact: {
        heightM,
        plineArea,
        lobbyArea,
        ownerBuildup,
        saleableBuildup
      }
    };
  });

  const totalPline = sum(evaluatedFloors.map((f) => f._exact.plineArea));
  const totalLobby = sum(evaluatedFloors.map((f) => f._exact.lobbyArea));
  const totalOwner = sum(evaluatedFloors.map((f) => f._exact.ownerBuildup));
  const totalSaleable = sum(evaluatedFloors.map((f) => f._exact.saleableBuildup));
  const combinedOwnerSaleable = add(totalOwner, totalSaleable);
  const totalHeight = sum(evaluatedFloors.map((f) => f._exact.heightM));

  // 4.7 Reconciliations (separate from statutory ancillary in 4.4)
  const existingBuiltup = D0(scenarioInput.existing_builtup_sqm);
  const proposedAfterExisting = sub(totalPline, existingBuiltup);
  const dividingResult = div(proposedAfterExisting, reconDivFactor);
  const ancillaryReconciliation = sub(totalPline, dividingResult);
  const basicFsiRecon = mul(plotableArea, basicFactor);
  const tdrRecon = mul(plotableArea, reconTdrFactor);
  const paidFsiRequired = sub(sub(dividingResult, basicFsiRecon), tdrRecon);
  const areaBalance = sub(permPline, totalPline); // negative allowed, never clamped
  const margin = div(totalHeight, marginDivisor);

  if (areaBalance.lt(0)) {
    warnings.push({
      code: 'AREA_BALANCE_NEGATIVE',
      scenarioId: scenarioInput.id || 'default',
      message: `Area balance is negative (${toFixedStr(areaBalance, displayDp)} m2): floor-wise P-Line exceeds Permissible P-Line.`
    });
  }

  warnings.push({
    code: 'RECON_TDR_FACTOR_UNCONFIRMED',
    scenarioId: scenarioInput.id || 'default',
    message: `Reconciliation uses recon.tdr_factor=${toExactStr(reconTdrFactor)} (Q3 open question).`
  });

  trace.reconciliation = {
    formulaId: 'AREA_RECONCILIATION',
    inputs: {
      total_floor_pline_sqm: toExactStr(totalPline),
      existing_builtup_sqm: toExactStr(existingBuiltup),
      dividing_factor: toExactStr(reconDivFactor),
      recon_tdr_factor: toExactStr(reconTdrFactor),
      margin_divisor: toExactStr(marginDivisor)
    },
    sourceTags: {
      total_floor_pline_sqm: 'calculated',
      existing_builtup_sqm: 'manual',
      dividing_factor: 'config',
      recon_tdr_factor: 'config',
      margin_divisor: 'config'
    }
  };

  return {
    id: scenarioInput.id || 'default',
    name: scenarioInput.name || 'Default Scenario',
    isActive: Boolean(scenarioInput.isActive),
    floors: evaluatedFloors,
    totals: {
      total_pline_sqm: toFixedStr(totalPline, internalDp),
      total_lobby_sqm: toFixedStr(totalLobby, internalDp),
      total_owner_sqm: toFixedStr(totalOwner, internalDp),
      total_saleable_sqm: toFixedStr(totalSaleable, internalDp),
      combined_owner_saleable_sqm: toFixedStr(combinedOwnerSaleable, internalDp),
      total_height_m: toFixedStr(totalHeight, 3)
    },
    reconciliations: {
      proposed_after_existing_sqm: toFixedStr(proposedAfterExisting, displayDp),
      dividing_result_sqm: toFixedStr(dividingResult, displayDp),
      ancillary_reconciliation_sqm: toFixedStr(ancillaryReconciliation, displayDp),
      basic_fsi_recon_sqm: toFixedStr(basicFsiRecon, displayDp),
      tdr_recon_sqm: toFixedStr(tdrRecon, displayDp),
      paid_fsi_required_sqm: toFixedStr(paidFsiRequired, displayDp),
      area_balance_sqm: toFixedStr(areaBalance, 4),
      margin_m: toFixedStr(margin, 3)
    },
    _exact: {
      totalPline,
      areaBalance
    },
    warnings,
    errors,
    trace
  };
}

/**
 * Compute all named scenarios; exactly one must be marked active (never add scenarios together).
 */
function computeFloorScenarios(areaResult, scenariosInput = [], ruleset) {
  const list = Array.isArray(scenariosInput) ? scenariosInput : [];
  const evaluated = list.map((s) => computeSingleScenario(areaResult, s, ruleset));

  const warnings = evaluated.flatMap((s) => s.warnings);
  const errors = evaluated.flatMap((s) => s.errors);

  const activeScenarios = evaluated.filter((s) => s.isActive);
  if (evaluated.length > 0 && activeScenarios.length !== 1) {
    errors.push({
      code: 'ACTIVE_SCENARIO_COUNT_INVALID',
      message: `Exactly one floor scenario must be active; found ${activeScenarios.length}.`
    });
  }

  const activeScenario = activeScenarios[0] || evaluated[0] || null;

  return {
    engineVersion: ENGINE_VERSION,
    rulesetVersion: ruleset.version,
    values: {
      scenarios: evaluated,
      activeScenarioId: activeScenario ? activeScenario.id : null,
      activeTotalPlineSqm: activeScenario ? activeScenario.totals.total_pline_sqm : '0.000000',
      _exact: {
        activeTotalPline: activeScenario ? activeScenario._exact.totalPline : D0(0)
      }
    },
    warnings,
    errors,
    trace: activeScenario ? activeScenario.trace : {}
  };
}

module.exports = {
  computeSingleScenario,
  computeFloorScenarios
};
