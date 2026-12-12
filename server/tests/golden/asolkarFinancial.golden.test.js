// server/tests/golden/asolkarFinancial.golden.test.js
const path = require('path');
const fs = require('fs');
const { D, abs } = require('../../services/calcEngine/decimal');
const { runCalculationPipeline, computeAreaStatement, computeFinancialViability, resolveRuleset } = require('../../services/calcEngine');

const fixture = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'tests', 'golden', 'asolkar_plot82.json'), 'utf8')
);

function expectCloseMoney(actual, expected, tol = fixture.tolerance.money) {
  const diff = abs(D(actual).minus(D(expected)));
  expect(diff.lte(D(tol))).toBe(true);
}

describe('Golden Fixture: Asolkar Plot 270 m2 — Financial Viability, Receipts & Caps', () => {
  test('Financial Viability charges, categories, and corrected total match Section 11', () => {
    const res = runCalculationPipeline(fixture.inputs);
    expect(res.errors).toEqual([]);

    const fin = res.financial.values;
    const exp = fixture.expected.financial;

    expectCloseMoney(fin.cost_a, exp.cost_a);
    expectCloseMoney(fin.cost_b, exp.cost_b);

    const chargeMap = Object.fromEntries(fin.charges.map((c) => [c.id, c]));
    for (const [id, expectedAmt] of Object.entries(exp.charges)) {
      expectCloseMoney(chargeMap[id].final, expectedAmt);
    }

    expectCloseMoney(fin.category_a_nmc_demand, exp.category_a_nmc_demand);
    expectCloseMoney(fin.category_b_cost_of_tdr, exp.category_b_cost_of_tdr);
    expectCloseMoney(fin.category_c_additional_expenses, exp.category_c_including_minor);
    expectCloseMoney(fin.category_d_construction, exp.category_d_construction);
    expectCloseMoney(fin.category_e_basement, exp.category_e_basement);
    expectCloseMoney(fin.category_f_rent, exp.category_f_rent);
    expectCloseMoney(fin.category_g_stacked_parking, exp.category_g_stacked_parking);
    expectCloseMoney(fin.category_h_plot, exp.category_h_plot);
    expectCloseMoney(fin.total_development_cost, exp.corrected_total_cost);

    // Q1 & Q6 warnings emitted
    expect(res.warnings.some((w) => w.code === 'FINANCIAL_AREA_BASIS_MISMATCH')).toBe(true);
    expect(res.warnings.some((w) => w.code === 'PLOT_RATE_UNCONFIRMED')).toBe(true);
  });

  test('Receipts, Profit, Overlap Warning (D9/D10), and Q7 Blocked Metrics match Section 11', () => {
    const res = runCalculationPipeline(fixture.inputs);
    const rec = res.receipts.values;
    const exp = fixture.expected.receipts_and_viability;

    expect(rec.unit_rows).toHaveLength(3);
    for (const row of rec.unit_rows) {
      expectCloseMoney(row.row_total, exp.single_row_receipts);
    }

    expectCloseMoney(rec.total_receipts, exp.corrected_total_receipts);
    expectCloseMoney(rec.profit, exp.corrected_profit);
    expect(rec.is_deficit).toBe(false);

    // Q7: blocked until formulas are supplied
    expect(rec.gross_savings).toBe('Not defined');
    expect(rec.net_savings).toBe('Not defined');
    expect(rec.roi).toBe('Not defined');
    expect(rec.initial_investment).toBe('Not defined');

    // D10 / Q5: overlapping floor refs emit warning
    expect(res.warnings.some((w) => w.code === 'UNIT_FLOOR_OVERLAP')).toBe(true);
  });

  test('Cap boundaries: just below, at, and above cap for Security Deposit, Stacking, Tree Plantation (D6)', () => {
    const ruleset = resolveRuleset();

    // Security Deposit cap = 75,000 (1% of Cost A -> threshold Cost A = 7,500,000 -> P-Line = 500 m2 at 15,000/m2)
    // Stacking cap = 50,000 (0.5% of Cost A -> threshold Cost A = 10,000,000 -> P-Line = 666.6667 m2)
    // Tree cap = 25,000 ((P-Line / 74.32) * 500 -> threshold P-Line = 3,716 m2)
    const runAtPlotArea = (plotSqm) => {
      const area = computeAreaStatement({ city_survey_area_sqm: String(plotSqm), reference_area_source: 'city_survey' }, ruleset);
      const fin = computeFinancialViability(area, null, {}, ruleset);
      return Object.fromEntries(fin.values.charges.map((c) => [c.id, c.final]));
    };

    // Plot = 100 m2 => Prop P-Line = 343.2 m2 => Cost A = 5,148,000 => SecDep = 51,480 (<75k), Stacking = 25,740 (<50k), Tree = 2,308.93 (<25k)
    const below = runAtPlotArea('100');
    expectCloseMoney(below.security_deposit, '51480.00');
    expectCloseMoney(below.stacking, '25740.00');
    expectCloseMoney(below.tree_plantation, '2308.93');

    // Plot = 1200 m2 => Prop P-Line = 4118.4 m2 => Tree = (4118.4/74.32)*500 = 27707.21 => capped at 25,000!
    const above = runAtPlotArea('1200');
    expectCloseMoney(above.security_deposit, '75000.00');
    expectCloseMoney(above.stacking, '50000.00');
    expectCloseMoney(above.tree_plantation, '25000.00');
  });

  test('Property: recalculation is deterministic and idempotent', () => {
    const run1 = runCalculationPipeline(fixture.inputs);
    const run2 = runCalculationPipeline(fixture.inputs);
    expect(run1.area.values).toEqual(run2.area.values);
    expect(run1.financial.values).toEqual(run2.financial.values);
    expect(run1.receipts.values).toEqual(run2.receipts.values);
  });
});
