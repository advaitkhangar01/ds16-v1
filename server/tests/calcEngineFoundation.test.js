// server/tests/calcEngineFoundation.test.js
const {
  D, D0, add, sub, mul, div, min, max, sum, roundMoney, roundArea, toFixedStr
} = require('../services/calcEngine/decimal');
const { sqmToSqft, sqftToSqm, assertUnitMatch } = require('../services/calcEngine/units');
const { loadDefaultRuleset, resolveRuleset, getRuleDecimal, getRuleUnit } = require('../services/calcEngine/ruleset');

describe('Calc Engine Foundation: Decimal, Units, Ruleset', () => {
  test('Exact decimal arithmetic avoids IEEE 754 float drift (0.1 + 0.2 === 0.3)', () => {
    expect(add('0.1', '0.2').toString()).toBe('0.3');
    expect(mul('926.64', '5.9').toFixed(2)).toBe('5467.18');
    expect(roundMoney('5467.176', 2).toFixed(2)).toBe('5467.18');
    // Half-up rounding check
    expect(roundMoney('10.005', 2).toFixed(2)).toBe('10.01');
    expect(roundMoney('10.004', 2).toFixed(2)).toBe('10.00');
  });

  test('m2 -> ft2 -> m2 round-trips within 1e-9', () => {
    const rs = loadDefaultRuleset();
    const factor = getRuleDecimal(rs, 'area.m2_to_ft2');
    const samples = ['270', '926.64', '970.683', '859.5225', '0.001', '12345.678901'];
    for (const s of samples) {
      const ft2 = sqmToSqft(s, factor);
      const back = sqftToSqm(ft2, factor);
      const diff = back.minus(D(s)).abs();
      expect(diff.lte(D('1e-9'))).toBe(true);
    }
  });

  test('assertUnitMatch rejects mismatched area and rate units', () => {
    expect(() => assertUnitMatch('m2', 'per_m2', 'test')).not.toThrow();
    expect(() => assertUnitMatch('ft2', 'per_ft2', 'test')).not.toThrow();
    expect(() => assertUnitMatch('m2', 'percent_of_rr', 'test')).not.toThrow();
    expect(() => assertUnitMatch('m2', 'flat', 'test')).not.toThrow();

    expect(() => assertUnitMatch('ft2', 'per_m2', 'construction')).toThrow(/Unit mismatch/);
    expect(() => assertUnitMatch('m2', 'per_ft2', 'unit_price')).toThrow(/Unit mismatch/);
  });

  test('Default ruleset loads all required Section 2.2 keys with expected values', () => {
    const rs = loadDefaultRuleset();
    expect(rs.version).toBe('ds16-rules-2026.5');
    expect(getRuleDecimal(rs, 'area.m2_to_ft2').toString()).toBe('10.764');
    expect(getRuleDecimal(rs, 'fsi.basic_factor').toString()).toBe('1.1');
    expect(getRuleDecimal(rs, 'fsi.premium_factor').toString()).toBe('0.5');
    expect(getRuleDecimal(rs, 'fsi.tdr_permissible_factor').toString()).toBe('0.65');
    expect(getRuleDecimal(rs, 'fsi.tdr_proposed_factor').toString()).toBe('0.545');
    expect(getRuleDecimal(rs, 'ancillary.residential_factor').toString()).toBe('0.6');
    expect(getRuleDecimal(rs, 'ancillary.commercial_factor').toString()).toBe('0.8');
    expect(getRuleDecimal(rs, 'recon.dividing_factor').toString()).toBe('1.6');
    expect(getRuleDecimal(rs, 'recon.tdr_factor').toString()).toBe('0.3');
    expect(getRuleDecimal(rs, 'margin.divisor').toString()).toBe('5');
    expect(getRuleUnit(rs, 'cost.a_rate')).toBe('per_m2');
    expect(getRuleUnit(rs, 'cost.stack_unit')).toBe('flat');

    const overridden = resolveRuleset({ version: 'custom-1', rules: { 'margin.divisor': { value: '6', unit: 'dimensionless' } } });
    expect(overridden.version).toBe('custom-1');
    expect(getRuleDecimal(overridden, 'margin.divisor').toString()).toBe('6');
  });
});
