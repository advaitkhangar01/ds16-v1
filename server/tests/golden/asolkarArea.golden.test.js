// server/tests/golden/asolkarArea.golden.test.js
const path = require('path');
const fs = require('fs');
const { D, abs } = require('../../services/calcEngine/decimal');
const { loadDefaultRuleset } = require('../../services/calcEngine/ruleset');
const { computeAreaStatement } = require('../../services/calcEngine/areaStatement');
const { computeFloorScenarios } = require('../../services/calcEngine/floorScenarios');

const fixture = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'tests', 'golden', 'asolkar_plot82.json'), 'utf8')
);

function expectClose(actual, expected, tol) {
  const diff = abs(D(actual).minus(D(expected)));
  expect(diff.lte(D(tol))).toBe(true);
}

describe('Golden Fixture: Asolkar Plot 270 m2 — Area Statement & Floor Scenarios', () => {
  const ruleset = loadDefaultRuleset();
  const areaTol = fixture.tolerance.area;

  test('Permissible and Proposed Area Statement match Section 11 golden values', () => {
    const res = computeAreaStatement(fixture.inputs.area, ruleset);
    expect(res.errors).toEqual([]);

    const { permissible, proposed } = fixture.expected.area;
    expectClose(res.values.plotable_area_sqm, permissible.plotable_area_sqm, areaTol);
    expectClose(res.values.permissible_basic_sqm, permissible.basic_sqm, areaTol);
    expectClose(res.values.permissible_premium_sqm, permissible.premium_sqm, areaTol);
    expectClose(res.values.permissible_tdr_sqm, permissible.tdr_sqm, areaTol);
    expectClose(res.values.permissible_builtup_sqm, permissible.builtup_sqm, areaTol);
    expectClose(res.values.permissible_total_fsi, permissible.total_fsi, areaTol);
    expectClose(res.values.permissible_residential_ancillary_sqm, permissible.residential_ancillary_sqm, areaTol);
    expectClose(res.values.permissible_pline_sqm, permissible.pline_sqm, areaTol);

    expectClose(res.values.proposed_basic_sqm, proposed.basic_sqm, areaTol);
    expectClose(res.values.proposed_premium_sqm, proposed.premium_sqm, areaTol);
    expectClose(res.values.proposed_tdr_sqm, proposed.tdr_sqm, areaTol);
    expectClose(res.values.proposed_builtup_sqm, proposed.builtup_sqm, areaTol);
    expectClose(res.values.proposed_total_fsi, proposed.total_fsi, areaTol);
    expectClose(res.values.proposed_residential_ancillary_sqm, proposed.residential_ancillary_sqm, areaTol);
    expectClose(res.values.proposed_pline_sqm, proposed.pline_sqm, areaTol);

    // Every calculated output has a trace
    expect(res.trace.permissible_pline_sqm).toBeDefined();
    expect(res.trace.proposed_pline_sqm).toBeDefined();
  });

  test('Commercial ancillary is included in both Permissible and Proposed P-Line (Defect D3)', () => {
    const res = computeAreaStatement({
      ...fixture.inputs.area,
      commercial_builtup_pct: '20',
      residential_builtup_pct: '80'
    }, ruleset);
    // Proposed builtup = 579.15 => 20% comm = 115.83 (*0.8 = 92.664), 80% res = 463.32 (*0.6 = 277.992)
    // Total P-Line = 579.15 + 92.664 + 277.992 = 949.806
    expectClose(res.values.proposed_commercial_ancillary_sqm, '92.664', areaTol);
    expectClose(res.values.proposed_residential_ancillary_sqm, '277.992', areaTol);
    expectClose(res.values.proposed_pline_sqm, '949.806', areaTol);
  });

  test('Floor-wise scenarios, reconciliations, and allocation warnings match Section 11', () => {
    const areaRes = computeAreaStatement(fixture.inputs.area, ruleset);
    const floorRes = computeFloorScenarios(areaRes, fixture.inputs.scenarios, ruleset);

    expect(floorRes.errors).toEqual([]);
    const byId = Object.fromEntries(floorRes.values.scenarios.map((s) => [s.id, s]));

    for (const [id, exp] of Object.entries(fixture.expected.scenarios)) {
      expectClose(byId[id].totals.total_pline_sqm, exp.total_pline_sqm, areaTol);
      expectClose(byId[id].reconciliations.area_balance_sqm, exp.area_balance_sqm, areaTol);
    }

    const r1 = byId.scenario_1_285.reconciliations;
    const expR1 = fixture.expected.scenario_1_reconciliations;
    expectClose(r1.proposed_after_existing_sqm, expR1.proposed_after_existing_sqm, areaTol);
    expectClose(r1.dividing_result_sqm, expR1.dividing_result_sqm, areaTol);
    expectClose(r1.ancillary_reconciliation_sqm, expR1.ancillary_reconciliation_sqm, areaTol);
    expectClose(r1.basic_fsi_recon_sqm, expR1.basic_fsi_recon_sqm, areaTol);
    expectClose(r1.tdr_recon_sqm, expR1.tdr_recon_sqm, areaTol);
    expectClose(r1.paid_fsi_required_sqm, expR1.paid_fsi_required_sqm, areaTol);
    expectClose(r1.margin_m, expR1.margin_m, areaTol);

    // Ground floor is all lobby => owner = 0
    const gf = byId.scenario_1_285.floors[0];
    expectClose(gf.owner_buildup_sqm, '0', areaTol);

    // Floor 1 allocation mismatch warning is emitted (not clamped)
    expect(floorRes.warnings.some((w) => w.code === 'FLOOR_ALLOCATION_MISMATCH' && w.floorId === 'f1')).toBe(true);
  });

  test('Provenance: manual floor override survives a change to an earlier floor', () => {
    const areaRes = computeAreaStatement(fixture.inputs.area, ruleset);
    const modifiedScenario = {
      id: 'prov_test',
      name: 'Provenance Test',
      isActive: true,
      floors: [
        { id: 'f1', floor_name: 'First', height_m: '3.0', pline_area_sqm: '150', pline_source: 'manual' },
        { id: 'f2', floor_name: 'Second', height_m: '3.0', pline_area_sqm: '100', pline_source: 'inherited' },
        { id: 'f3', floor_name: 'Third', height_m: '3.0', pline_area_sqm: '120', pline_source: 'manual' },
        { id: 'f4', floor_name: 'Fourth', height_m: '3.0', pline_area_sqm: '0', pline_source: 'inherited' }
      ]
    };
    const res = computeFloorScenarios(areaRes, [modifiedScenario], ruleset);
    const floors = res.values.scenarios[0].floors;
    expectClose(floors[0].pline_area_sqm, '150', areaTol); // manual
    expectClose(floors[1].pline_area_sqm, '150', areaTol); // inherited from f1
    expectClose(floors[2].pline_area_sqm, '120', areaTol); // manual override preserved!
    expectClose(floors[3].pline_area_sqm, '120', areaTol); // inherited from f3
  });

  test('Negative area balance is allowed and never clamped', () => {
    const areaRes = computeAreaStatement(fixture.inputs.area, ruleset);
    const overScenario = {
      id: 'over',
      name: 'Over Permissible',
      isActive: true,
      floors: [
        { id: 'f1', floor_name: 'Big Floor', height_m: '3.0', pline_area_sqm: '1000', pline_source: 'manual' }
      ]
    };
    const res = computeFloorScenarios(areaRes, [overScenario], ruleset);
    expectClose(res.values.scenarios[0].reconciliations.area_balance_sqm, '-28', areaTol);
    expect(res.warnings.some((w) => w.code === 'AREA_BALANCE_NEGATIVE')).toBe(true);
  });
});
