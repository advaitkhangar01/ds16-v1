const { calculateAreaMetrics, calculateFinancialMetrics } = require('../services/feasibilityEngine');
const { buildFeasibilityReportModel } = require('../services/feasibilityReportModel');

describe('Targeted Area and Financial Viability corrections', () => {
  test('reports floor sum from unrounded applicable floor values and excludes parking/terrace rows', () => {
    const area = calculateAreaMetrics(
      {
        plot_area_sqm: 0,
        dp_deductions_sqm: 0,
        building_use: 'Residential',
        is_proposed_pline_overridden: true,
        total_proposed_pline_override_sqm: 20.011
      },
      [
        { id: 1, floor_name: '1st Floor', floor_type: 'habitable', usage_type: 'Residential', pline_area_sqm: 10.005, is_pline_overridden: true, no_of_units: 1, is_active: true },
        { id: 2, floor_name: 'Stilt Parking', floor_type: 'parking', usage_type: 'Parking', pline_area_sqm: 500, is_pline_overridden: true, no_of_units: 0, is_active: true },
        { id: 3, floor_name: 'Terrace', floor_type: 'terrace', usage_type: 'Terrace', pline_area_sqm: 300, is_pline_overridden: true, no_of_units: 0, is_active: true }
      ]
    );

    expect(area.floorSumPlineExactSqm).toBeCloseTo(10.005, 6);
    expect(area.projectProposedPlineExactSqm).toBeCloseTo(20.011, 6);
    expect(area.targetVsFloorSumDiffSqm).toBeCloseTo(10.006, 4);
    expect(area.isFloorSumWithinRoundingTolerance).toBe(false);
    expect(area.evaluatedFloors[1].pline_area_sqm).toBe(0);
    expect(area.evaluatedFloors[2].pline_area_sqm).toBe(0);
  });

  test('accepts floor/project differences within the 0.05 m² tolerance', () => {
    const area = calculateAreaMetrics(
      {
        plot_area_sqm: 0,
        building_use: 'Residential',
        is_proposed_pline_overridden: true,
        total_proposed_pline_override_sqm: 10.04
      },
      [{ id: 1, floor_name: '1st Floor', floor_type: 'habitable', usage_type: 'Residential', pline_area_sqm: 10, is_pline_overridden: true, no_of_units: 1, is_active: true }]
    );
    expect(area.targetVsFloorSumDiffSqm).toBeCloseTo(0.04, 4);
    expect(area.isFloorSumWithinRoundingTolerance).toBe(true);
  });

  test('does not round a difference above 0.05 m² down into the accepted tolerance', () => {
    const area = calculateAreaMetrics(
      {
        plot_area_sqm: 0,
        building_use: 'Residential',
        is_proposed_pline_overridden: true,
        total_proposed_pline_override_sqm: 10.05001
      },
      [{ id: 1, floor_name: '1st Floor', floor_type: 'habitable', usage_type: 'Residential', pline_area_sqm: 10, is_pline_overridden: true, no_of_units: 1, is_active: true }]
    );
    expect(area.targetVsFloorSumDiffExactSqm).toBeCloseTo(0.05001, 8);
    expect(area.isFloorSumWithinRoundingTolerance).toBe(false);
  });

  test('includes saved Advocate Fees exactly once in Section C and Total Project Cost', () => {
    const area = { totalProposedPlineSqm: 0, totalProposedAncillarySqm: 0, proposedTdrSqm: 0, plotAreaSqm: 0, evaluatedFloors: [], singleSlabPlineSqm: 0 };
    const without = calculateFinancialMetrics({}, [], [], area);
    const withAdvocateFees = calculateFinancialMetrics({ advocate_fees: 1234.56 }, [], [], area);
    expect(withAdvocateFees.totalExpensesC - without.totalExpensesC).toBeCloseTo(1234.56, 2);
    expect(withAdvocateFees.totalProjectCost - without.totalProjectCost).toBeCloseTo(1234.56, 2);
    expect(withAdvocateFees.additionalExpensesDetails.advocate_fees).toBe(1234.56);
    const report = buildFeasibilityReportModel({
      project: { name: 'In-memory Advocate Fees Fixture' },
      statement: {},
      financial: { advocate_fees: 1234.56 },
      areaMetrics: area,
      financialMetrics: withAdvocateFees
    });
    const c8 = report.financialSection.developmentCosts.additionalExpenses.find((row) => row.code === 'C8');
    expect(c8.effective).toBe(1234.56);
    expect(report.financialSection.developmentCosts.totalExpensesC).toBe(withAdvocateFees.totalExpensesC);
    expect(report.viabilitySection.totalProjectCost).toBe(withAdvocateFees.totalProjectCost);
  });

  test('retains percentage loading and resolves a linked floor area from the same area metrics', () => {
    const area = calculateAreaMetrics(
      { plot_area_sqm: 500, building_use: 'Residential' },
      [{ id: 31, floor_name: '1st Floor', floor_type: 'habitable', usage_type: 'Residential', no_of_units: 4, is_active: true }]
    );
    const linkedFloor = calculateFinancialMetrics({}, [], [{
      source_floor_id: 31,
      loading_mode: 'percentage',
      loading_pct: 25,
      rate_per_sqft: 4800
    }], area).evaluatedSalableUnits[0];

    expect(linkedFloor.is_floor_linked).toBe(true);
    expect(linkedFloor.carpet_area_sqm).toBeGreaterThan(0);
    expect(linkedFloor.unit_count).toBe(4);
    expect(linkedFloor.super_buildup_area_sqft_exact).toBeCloseTo(linkedFloor.carpet_area_sqm * 10.7639104167 * 1.25, 5);
  });
});
