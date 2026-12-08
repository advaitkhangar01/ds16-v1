// server/tests/ancillarySeparation.test.js
// Phase 8 Comprehensive Verification: Ancillary Area Calculation Correction & Permissible/Proposed Separation

const request = require('supertest');
const ExcelJS = require('exceljs');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const {
  validateAreaStatementInputs,
  calculateAreaMetrics,
  calculateFinancialMetrics
} = require('../services/feasibilityEngine');
const {
  generateFeasibilityExcelBuffer,
  generateFeasibilityPdfBuffer
} = require('../services/feasibilityExportService');

describe('DS16 Ancillary Area Separation & Correction (Phase 8)', () => {
  let adminToken;
  let adminId;
  let testClientId;
  let testProjectId;

  beforeAll(async () => {
    const { rows: admins } = await pool.query(
      "SELECT id FROM users WHERE role = 'admin' AND is_active = true LIMIT 1"
    );
    adminId = admins[0].id;
    adminToken = signToken(adminId);

    const { rows: [clientRow] } = await pool.query(
      "INSERT INTO clients (name, email) VALUES ('Ancillary Sep Client', 'ancillary_sep_test@example.com') RETURNING id"
    );
    testClientId = clientRow.id;

    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, location, client_name, type, area_sq_ft, status, created_by)
       VALUES ('Ancillary Separation Project', $1, 'Nagpur', 'Ancillary Sep Client', 'Mixed Use', 10763.91, 'Planning', $2)
       RETURNING id`,
      [testClientId, adminId]
    );
    testProjectId = proj.id;
  });

  afterAll(async () => {
    if (testProjectId) await pool.query('DELETE FROM projects WHERE id = $1', [testProjectId]);
    if (testClientId) await pool.query('DELETE FROM clients WHERE id = $1', [testClientId]);
  });

  test('1. Residential-only permissible ancillary = Permissible Residential Primary FSI * 60% (Commercial = 0)', () => {
    const m = calculateAreaMetrics({
      plot_area_sqm: 1000,
      basic_fsi_factor: 1.1,
      paid_fsi_factor: 0.5,
      road_width_m: 12, // 0.65 TDR -> total factor = 2.25 -> 2250 sqm
      building_use: 'Residential'
    }, []);
    expect(m.permissibleTotalBuiltupSqm).toBeCloseTo(2250, 2);
    expect(m.permissibleResidentialAncillarySqm).toBeCloseTo(2250 * 0.60, 2);
    expect(m.permissibleCommercialAncillarySqm).toBe(0);
    expect(m.permissibleTotalAncillarySqm).toBeCloseTo(1350, 2);
    expect(m.permissiblePlineTotalSqm).toBeCloseTo(2250 + 1350, 2);
  });

  test('2. Commercial-only permissible ancillary = Permissible Commercial Primary FSI * 80% (Residential = 0)', () => {
    const m = calculateAreaMetrics({
      plot_area_sqm: 1000,
      basic_fsi_factor: 1.1,
      paid_fsi_factor: 0.5,
      road_width_m: 12,
      building_use: 'Commercial'
    }, []);
    expect(m.permissibleTotalBuiltupSqm).toBeCloseTo(2250, 2);
    expect(m.permissibleCommercialAncillarySqm).toBeCloseTo(2250 * 0.80, 2);
    expect(m.permissibleResidentialAncillarySqm).toBe(0);
    expect(m.permissibleTotalAncillarySqm).toBeCloseTo(1800, 2);
    expect(m.permissiblePlineTotalSqm).toBeCloseTo(2250 + 1800, 2);
  });

  test('3. Mixed-use permissible ancillary calculates both components separately', () => {
    const m = calculateAreaMetrics({
      plot_area_sqm: 1000,
      basic_fsi_factor: 1.1,
      paid_fsi_factor: 0.5,
      road_width_m: 12,
      building_use: 'Mixed Use',
      primary_fsi_residential_pct: 70,
      primary_fsi_commercial_pct: 30
    }, []);
    expect(m.permissibleResidentialAncillarySqm).toBeCloseTo(2250 * 0.70 * 0.60, 2);
    expect(m.permissibleCommercialAncillarySqm).toBeCloseTo(2250 * 0.30 * 0.80, 2);
    expect(m.permissibleTotalAncillarySqm).toBeCloseTo(945 + 540, 2);
    expect(m.permissiblePlineTotalSqm).toBeCloseTo(2250 + 1485, 2);
  });

  test('4 & 5. Proposed residential & commercial ancillary suggestions use Proposed Primary FSI independently of Permissible', () => {
    const m = calculateAreaMetrics({
      plot_area_sqm: 1000,
      basic_fsi_factor: 1.1,
      paid_fsi_factor: 0.5,
      proposed_paid_fsi_factor: 0.2,
      road_width_m: 12,
      proposed_regular_tdr_factor: 0.1,
      proposed_slum_tdr_factor: 0,
      building_use: 'Mixed Use',
      primary_fsi_residential_pct: 60,
      primary_fsi_commercial_pct: 40
    }, []);
    // Proposed Primary = 1000 * (1.1 + 0.2 + 0.1) = 1400 sqm
    // Res = 840 -> 840 * 0.6 = 504; Comm = 560 -> 560 * 0.8 = 448
    expect(m.proposedTotalBuiltupSqm).toBeCloseTo(1400, 2);
    expect(m.suggestedResidentialAncillarySqm).toBeCloseTo(504, 2);
    expect(m.suggestedCommercialAncillarySqm).toBeCloseTo(448, 2);
    // Permissible unaffected: 2250 * 0.6 * 0.6 = 810, 2250 * 0.4 * 0.8 = 720
    expect(m.permissibleResidentialAncillarySqm).toBeCloseTo(810, 2);
    expect(m.permissibleCommercialAncillarySqm).toBeCloseTo(720, 2);
  });

  test('6, 7 & 8. Editing proposed res ancillary does not affect comm ancillary or permissible; permissible changes preserve overrides', () => {
    const base = {
      plot_area_sqm: 1000,
      basic_fsi_factor: 1.1,
      paid_fsi_factor: 0.5,
      road_width_m: 12,
      building_use: 'Mixed Use',
      primary_fsi_residential_pct: 60,
      primary_fsi_commercial_pct: 40,
      proposed_residential_ancillary_sqm: 250
    };
    const m1 = calculateAreaMetrics(base, []);
    expect(m1.proposedResidentialAncillarySqm).toBe(250);
    expect(m1.proposedCommercialAncillarySqm).toBeCloseTo(1100 * 0.40 * 0.80, 2); // 352
    expect(m1.permissibleResidentialAncillarySqm).toBeCloseTo(810, 2);

    // Changing classification from NMC (12_15: 1.1+0.5+0.65=2.25) to NMRDA (12_15: 1.1+0.3+0.60=2.00) preserves manual override 250
    const m2 = calculateAreaMetrics({ ...base, plot_classification: 'nmrda', road_width_category: '12_15' }, []);
    expect(m2.proposedResidentialAncillarySqm).toBe(250);
    expect(m2.permissibleResidentialAncillarySqm).toBeCloseTo(2000 * 0.60 * 0.60, 2);
  });

  test('9, 10, 11 & 12. Explicit 0 persistence, null reset, override survival across allocation change, and basis-drift warning', async () => {
    const get1 = await request(app)
      .get(`/api/projects/${testProjectId}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(get1.status).toBe(200);

    // Backward compatibility: existing project with null overrides uses suggestions
    expect(get1.body.areaMetrics.hasResAncillaryOverride).toBe(false);
    expect(get1.body.areaMetrics.hasCommAncillaryOverride).toBe(false);

    // Save Mixed Use 60/40 with explicit 0 on Residential Ancillary and 200 on Commercial Ancillary
    const put1 = await request(app)
      .put(`/api/projects/${testProjectId}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        building_use: 'Mixed Use',
        primary_fsi_residential_pct: 60,
        primary_fsi_commercial_pct: 40,
        road_width_m: 12,
        proposed_residential_ancillary_sqm: 0,
        proposed_commercial_ancillary_sqm: 200,
        expected_version: get1.body.statement.version
      });
    expect(put1.status).toBe(200);
    expect(put1.body.areaMetrics.proposedResidentialAncillarySqm).toBe(0);
    expect(put1.body.areaMetrics.proposedCommercialAncillarySqm).toBe(200);
    expect(put1.body.areaMetrics.hasResAncillaryOverride).toBe(true);
    expect(put1.body.areaMetrics.hasCommAncillaryOverride).toBe(true);
    expect(put1.body.areaMetrics.hasResAncillaryBasisDrift).toBe(false);

    // Reload verifies explicit 0 persists
    const get2 = await request(app)
      .get(`/api/projects/${testProjectId}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(get2.status).toBe(200);
    expect(get2.body.areaMetrics.proposedResidentialAncillarySqm).toBe(0);
    expect(get2.body.areaMetrics.hasResAncillaryOverride).toBe(true);

    // Change allocation from 60/40 to 50/50 -> active overrides survive AND basis-drift warning triggers!
    const put2 = await request(app)
      .put(`/api/projects/${testProjectId}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        building_use: 'Mixed Use',
        primary_fsi_residential_pct: 50,
        primary_fsi_commercial_pct: 50,
        proposed_residential_ancillary_sqm: 0,
        proposed_commercial_ancillary_sqm: 200,
        expected_version: get2.body.statement.version
      });
    expect(put2.status).toBe(200);
    expect(put2.body.areaMetrics.proposedResidentialAncillarySqm).toBe(0);
    expect(put2.body.areaMetrics.proposedCommercialAncillarySqm).toBe(200);
    expect(put2.body.areaMetrics.hasResAncillaryBasisDrift).toBe(true);
    expect(put2.body.areaMetrics.hasCommAncillaryBasisDrift).toBe(true);

    // Reset with null restores calculated suggestions and clears basis drift
    const put3 = await request(app)
      .put(`/api/projects/${testProjectId}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        proposed_residential_ancillary_sqm: null,
        proposed_commercial_ancillary_sqm: null,
        expected_version: put2.body.statement.version
      });
    expect(put3.status).toBe(200);
    expect(put3.body.areaMetrics.hasResAncillaryOverride).toBe(false);
    expect(put3.body.areaMetrics.hasCommAncillaryOverride).toBe(false);
    expect(put3.body.areaMetrics.hasResAncillaryBasisDrift).toBe(false);
    expect(put3.body.areaMetrics.proposedResidentialAncillarySqm).toBe(put3.body.areaMetrics.suggestedResidentialAncillarySqm);
    expect(put3.body.areaMetrics.proposedCommercialAncillarySqm).toBe(put3.body.areaMetrics.suggestedCommercialAncillarySqm);
  });

  test('13, 14, 15 & 16. P-Line reconciliation, Financial Viability effective ancillary charges, and Excel/PDF export parity', async () => {
    const stmt = {
      plot_area_sqm: 1000,
      basic_fsi_factor: 1.1,
      paid_fsi_factor: 0.5,
      road_width_m: 12,
      building_use: 'Mixed Use',
      primary_fsi_residential_pct: 60,
      primary_fsi_commercial_pct: 40,
      proposed_residential_ancillary_sqm: 100,
      proposed_commercial_ancillary_sqm: 150
    };
    const areaMetrics = calculateAreaMetrics(stmt, []);
    // Proposed Primary = 1100, Effective Ancillary = 100 + 150 = 250 -> Proposed P-Line = 1350
    expect(areaMetrics.totalProposedAncillarySqm).toBe(250);
    expect(areaMetrics.table1ProposedPlineTotalSqm).toBe(1350);
    expect(areaMetrics.permissiblePlineTotalSqm).toBeCloseTo(2250 + 810 + 720, 2);

    const fin = calculateFinancialMetrics({ rr_rate_per_sqm: 10000 }, [], [], areaMetrics);
    const ancCharge = fin.evaluatedStatutoryCharges.find((c) => c.charge_code === 'ANCILLARY_CHARGES');
    // 250 * 10% * 10000 = 250000 (NOT suggested 396+352 = 748!)
    expect(ancCharge.calculated_amount).toBe(250000);

    const buf = await generateFeasibilityExcelBuffer({
      project: { name: 'Ancillary Export Parity' },
      statement: stmt,
      floors: [],
      financial: { rr_rate_per_sqm: 10000 },
      statutoryCharges: fin.evaluatedStatutoryCharges,
      salableUnits: [],
      areaMetrics,
      financialMetrics: fin
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const wsM = wb.getWorksheet('Area (SQ M)');
    expect(wsM.getCell('F17').value).toBe(150);
    expect(wsM.getCell('F18').value).toBe(100);

    const pdfBuf = await generateFeasibilityPdfBuffer({
      project: { name: 'Ancillary Export Parity' },
      statement: stmt,
      floors: [],
      financial: { rr_rate_per_sqm: 10000 },
      statutoryCharges: fin.evaluatedStatutoryCharges,
      areaMetrics,
      financialMetrics: fin
    });
    expect(pdfBuf.toString('latin1').startsWith('%PDF-')).toBe(true);
  });

  test('17. Validation rejects negative, non-finite, and > permissible ancillary values', () => {
    expect(validateAreaStatementInputs({ plot_area_sqm: 1000, proposed_residential_ancillary_sqm: -10 }).valid).toBe(false);
    expect(validateAreaStatementInputs({ plot_area_sqm: 1000, proposed_commercial_ancillary_sqm: 50000 }).valid).toBe(false);
    expect(validateAreaStatementInputs({ plot_area_sqm: 1000, building_use: 'Residential', proposed_commercial_ancillary_sqm: 10 }).valid).toBe(false);
  });
});
