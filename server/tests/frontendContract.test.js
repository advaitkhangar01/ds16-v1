// server/tests/frontendContract.test.js
// Section 12: Contract test — the frontend source & bundle contain no financial formulas or hardcoded config keys/rates.
const fs = require('fs');
const path = require('path');

const CLIENT_FEASIBILITY_DIR = path.resolve(__dirname, '..', '..', 'client', 'src', 'components', 'projects', 'feasibility');
const CLIENT_DIST_ASSETS_DIR = path.resolve(__dirname, '..', '..', 'client', 'dist', 'assets');

const FORBIDDEN_CONFIG_KEYS = [
  'charge.security_deposit_cap',
  'charge.stacking_cap',
  'charge.tree_per_sqm',
  'charge.plan_registration_rate',
  'recon.dividing_factor',
  'tdr.purchase_pct_of_rr'
];

const FORBIDDEN_RATE_CONSTANTS = [
  '26620',
  '24340',
  '74.32',
  '0.545'
];

describe('Frontend Contract: No Financial Formulas or Config Constants in Frontend', () => {
  test('Frontend feasibility components contain no forbidden config keys or hardcoded statutory rates', () => {
    const files = fs.readdirSync(CLIENT_FEASIBILITY_DIR).filter((f) => f.endsWith('.jsx') || f.endsWith('.js'));
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const content = fs.readFileSync(path.join(CLIENT_FEASIBILITY_DIR, file), 'utf8');
      for (const key of FORBIDDEN_CONFIG_KEYS) {
        expect(content).not.toContain(key);
      }
      for (const constant of FORBIDDEN_RATE_CONSTANTS) {
        expect(content).not.toContain(constant);
      }
    }
  });

  test('Built client bundle (if present) contains no forbidden config keys', () => {
    if (!fs.existsSync(CLIENT_DIST_ASSETS_DIR)) {
      return;
    }
    const jsFiles = fs.readdirSync(CLIENT_DIST_ASSETS_DIR).filter((f) => f.endsWith('.js'));
    for (const file of jsFiles) {
      const content = fs.readFileSync(path.join(CLIENT_DIST_ASSETS_DIR, file), 'utf8');
      for (const key of FORBIDDEN_CONFIG_KEYS) {
        expect(content).not.toContain(key);
      }
    }
  });
});
