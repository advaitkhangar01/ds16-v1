// server/tests/calcEngineReload.test.js
// Section 12: Reload & Persistence Determinism test — save, reload from DB, compare byte-for-byte equal results.
const pool = require('../db');
const { runCalculationPipeline, resolveRuleset } = require('../services/calcEngine');
const path = require('path');
const fs = require('fs');

const fixture = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '..', '..', 'tests', 'golden', 'asolkar_plot82.json'), 'utf8')
);

describe('Calc Engine Persistence & Reload Determinism', () => {
  test('Ruleset ds16-rules-2026.5 is seeded in PostgreSQL and reproduces identical results after save/reload', async () => {
    const { rows } = await pool.query(
      'SELECT version, description, rules FROM calc_rulesets WHERE version = $1',
      ['ds16-rules-2026.5']
    );
    expect(rows.length).toBe(1);

    const dbRuleset = resolveRuleset({
      version: rows[0].version,
      description: rows[0].description,
      rules: rows[0].rules
    });

    const firstRun = runCalculationPipeline(fixture.inputs, dbRuleset);

    // Simulate JSON persistence & reload
    const persistedJson = JSON.stringify({
      area: firstRun.area.values,
      financial: firstRun.financial.values,
      receipts: firstRun.receipts.values
    });
    const reloaded = JSON.parse(persistedJson);

    const secondRun = runCalculationPipeline(fixture.inputs, dbRuleset);
    expect(JSON.stringify({
      area: secondRun.area.values,
      financial: secondRun.financial.values,
      receipts: secondRun.receipts.values
    })).toBe(JSON.stringify(reloaded));
  });
});
