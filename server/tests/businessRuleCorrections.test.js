// server/tests/businessRuleCorrections.test.js
// Comprehensive verification for Controlled Business-Rule Correction Phase (Items 1-6)

const request = require('supertest');
const ExcelJS = require('exceljs');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const {
  ENGINE_VERSION,
  BUSINESS_RULE_VERSION,
  getConfigVersion,
  validateAreaStatementInputs,
  calculateAreaMetrics,
  calculateFinancialMetrics
} = require('../services/feasibilityEngine');
const {
  generateFeasibilityExcelBuffer,
  generateFeasibilityPdfBuffer
} = require('../services/feasibilityExportService');

describe('DS16 Controlled Business-Rule Corrections Verification', () => {
  let adminToken;
  let testClientId;
  let testProjectId;

  beforeAll(async () => {
    const { rows: admins } = await pool.query(
      "SELECT id, role FROM users WHERE role = 'admin' AND is_active = true LIMIT 1"
    );
    const admin = admins[0];
    adminToken = signToken(admin.id);

    const { rows: [clientRow] } = await pool.query(
      "INSERT INTO clients (name, email) VALUES ('DS16 Audit Client', 'ds16_audit_corr@example.com') RETURNING id"
    );
    testClientId = clientRow.id;

    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, location, client_name, type, area_sq_ft, status, created_by)
       VALUES ('DS16 Correction Audit Test', $1, 'Nagpur', 'DS16 Audit Client', 'Commercial', '10763.91', 'Planning', $2)
       RETURNING id`,
      [testClientId, admin.id]
    );
    testProjectId = proj.id;
  });

  afterAll(async () => {
    if (testProjectId) {
      await pool.query('DELETE FROM projects WHERE id = $1', [testProjectId]);
    }
    if (testClientId) {
      await pool.query('DELETE FROM clients WHERE id = $1', [testClientId]);
    }
  });

  describe('1. Independent Residential & Commercial Proposed Ancillary Editing', () => {
    test('preserves suggested values, supports independent editing, explicit zero, validation bounds, and dependent P-Line/Statutory', () => {
      const baseStmt = {
        plot_area_sqm: 1000,
        dp_deductions_sqm: 0,
        basic_fsi_factor: 1.1,
        paid_fsi_factor: 0.5,
        road_width_m: 12,
        building_use: 'Mixed Use',
        primary_fsi_residential_pct: 60,
        primary_fsi_commercial_pct: 40
      };

      // Default (un-edited): Primary = 1100 sqm -> Res 660 * 0.60 = 396, Comm 440 * 0.80 = 352
      const calcDefault = calculateAreaMetrics(baseStmt, []);
      expect(calcDefault.suggestedResidentialAncillarySqm).toBe(396);
      expect(calcDefault.suggestedCommercialAncillarySqm).toBe(352);
      expect(calcDefault.proposedResidentialAncillarySqm).toBe(396);
      expect(calcDefault.proposedCommercialAncillarySqm).toBe(352);
      expect(calcDefault.isProposedResAncillaryEdited).toBe(false);
      expect(calcDefault.isProposedCommAncillaryEdited).toBe(false);

      // Independent edit including explicit 0 on Residential and custom 200 on Commercial
      const editedStmt = {
        ...baseStmt,
        proposed_residential_ancillary_sqm: 0,
        proposed_commercial_ancillary_sqm: 200
      };
      const valOk = validateAreaStatementInputs(editedStmt);
      expect(valOk.valid).toBe(true);

      const calcEdited = calculateAreaMetrics(editedStmt, []);
      expect(calcEdited.suggestedResidentialAncillarySqm).toBe(396);
      expect(calcEdited.suggestedCommercialAncillarySqm).toBe(352);
      expect(calcEdited.proposedResidentialAncillarySqm).toBe(0);
      expect(calcEdited.proposedCommercialAncillarySqm).toBe(200);
      expect(calcEdited.isProposedResAncillaryEdited).toBe(true);
      expect(calcEdited.isProposedCommAncillaryEdited).toBe(true);
      expect(calcEdited.totalProposedAncillarySqm).toBe(200);
      expect(calcEdited.table1ProposedPlineTotalSqm).toBe(1300); // 1100 + 0 + 200

      // Financial Viability ANCILLARY_CHARGES uses effective 200 sqm
      const fin = calculateFinancialMetrics({ rr_rate_per_sqm: 10000 }, [], [], calcEdited);
      const ancCharge = fin.evaluatedStatutoryCharges.find((c) => c.charge_code === 'ANCILLARY_CHARGES');
      expect(ancCharge.calculated_amount).toBe(200000); // 200 * 10% * 10000

      // Validation rejects exceeding permissible ancillary potential
      const invalidRes = validateAreaStatementInputs({
        ...baseStmt,
        proposed_residential_ancillary_sqm: 9999
      });
      expect(invalidRes.valid).toBe(false);
      expect(invalidRes.error).toMatch(/exceed Permissible Residential Ancillary/i);
    });
  });

  describe('2. Unapproved ROI Calculation Removed', () => {
    test('calculateFinancialMetrics sets roiPct=null, roiApproved=false while preserving Cost, Receipts, Profit', () => {
      const area = calculateAreaMetrics({ plot_area_sqm: 1000 }, []);
      const fin = calculateFinancialMetrics(
        { rr_rate_per_sqm: 10000, cost_of_construction_rate: 20000 },
        [],
        [{ unit_name: '2BHK', carpet_area_sqft: 1000, unit_count: 5, landowner_unit_count: 0, rate_per_sqft: 8000 }],
        area
      );
      expect(fin.totalProjectCost).toBeGreaterThan(0);
      expect(fin.totalReceipts).toBe(40000000);
      expect(fin.netProfit).toBeCloseTo(fin.totalReceipts - fin.totalProjectCost, 2);
      expect(fin.roiPct).toBeNull();
      expect(fin.roiApproved).toBe(false);
    });
  });

  describe('3. Legacy Fallback & Dead Dividing-Factor Cleanup', () => {
    test('does not return dead dividing-factor fields and does not resurrect stale legacy basement/rent/parking costs when inputs are 0', () => {
      const area = calculateAreaMetrics({ plot_area_sqm: 1000 }, []);
      expect(area.baseDividingFactorSqm).toBeUndefined();
      expect(area.tdrOfPlotSqm).toBeUndefined();
      expect(area.paidFsiRequiredSqm).toBeUndefined();

      const fin = calculateFinancialMetrics(
        {
          basement_area_sqm: 0,
          basement_rate_per_sqm: 0,
          cost_of_basement: 999999,
          rent_tenements: 0,
          rent_per_tenement_per_month: 0,
          rent_months: 0,
          rent_amount: 888888,
          stacked_parking_slots: 0,
          stacked_parking_cost_per_slot: 0,
          stacked_parking_cost: 777777
        },
        [],
        [],
        area
      );
      expect(fin.costOfBasementE).toBe(0);
      expect(fin.rentCostF).toBe(0);
      expect(fin.stackedParkingCostG).toBe(0);
    });
  });

  describe('4. Excel & PDF Export Verification', () => {
    test('Excel reflects Row H override in F19, ROUND(D*G,2) in Receipts, cached result in E4, printSetup, and omits ROI (%)', async () => {
      const stmt = {
        plot_area_sqm: 1000,
        is_proposed_pline_overridden: true,
        total_proposed_pline_override_sqm: 1500
      };
      const areaMetrics = calculateAreaMetrics(stmt, []);
      const salableUnits = [
        { id: 1, unit_name: 'Unit A', carpet_area_sqft: 1000.123, super_buildup_loading_sqft: 200, unit_count: 2, landowner_unit_count: 0, rate_per_sqft: 5555.55 }
      ];
      const financialMetrics = calculateFinancialMetrics({ rr_rate_per_sqm: 10000 }, [], salableUnits, areaMetrics);

      const buf = await generateFeasibilityExcelBuffer({
        project: { name: 'Export Test' },
        statement: stmt,
        floors: [],
        financial: { rr_rate_per_sqm: 10000 },
        statutoryCharges: financialMetrics.evaluatedStatutoryCharges,
        salableUnits: financialMetrics.evaluatedSalableUnits,
        areaMetrics,
        financialMetrics
      });

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf);

      const wsM = wb.getWorksheet('Area (SQ M)');
      const wsF = wb.getWorksheet('Area (SQ FT)');
      const wsFin = wb.getWorksheet('FINANCIAL VIABILITY');

      expect(wsM.pageSetup.printArea).toBeDefined();
      expect(wsM.pageSetup.printTitlesRow).toBe('1:4');
      expect(wsF.pageSetup.printArea).toBeDefined();
      expect(wsFin.pageSetup.printArea).toBeDefined();
      expect(wsFin.pageSetup.printTitlesRow).toBe('1:6');

      // Row H override reflected in F19
      expect(wsM.getCell('F19').value).toBe(1500);

      // E4 has formula AND cached result
      expect(wsFin.getCell('E4').value.formula).toBe('B4+C4+D4');
      expect(wsFin.getCell('E4').value.result).toBeDefined();

      // Verify ROUND(D*G,2) in Receipts & no ROI (%) row anywhere in FINANCIAL VIABILITY
      let foundRoundFormula = false;
      let foundRoi = false;
      wsFin.eachRow((row) => {
        row.eachCell((cell) => {
          const v = cell.value;
          if (v && typeof v === 'object' && typeof v.formula === 'string' && v.formula.startsWith('ROUND(')) {
            foundRoundFormula = true;
          }
          if (typeof v === 'string' && v.includes('ROI (%)')) {
            foundRoi = true;
          }
        });
      });
      expect(foundRoundFormula).toBe(true);
      expect(foundRoi).toBe(false);
    });

    test('PDF generates valid pages without trailing blank pages or ROI (%)', async () => {
      const areaMetrics = calculateAreaMetrics({ plot_area_sqm: 1000 }, []);
      const units = Array.from({ length: 12 }, (_, i) => ({
        id: i + 1,
        unit_name: `Flat Type ${i + 1}`,
        carpet_area_sqft: 900,
        super_buildup_area_sqft: 1100,
        unit_count: 4,
        developer_unit_count: 3,
        landowner_unit_count: 1,
        rate_per_sqft: 6000,
        developer_amount: 19800000
      }));
      const financialMetrics = calculateFinancialMetrics({ rr_rate_per_sqm: 10000 }, [], units, areaMetrics);

      const pdfBuf = await generateFeasibilityPdfBuffer({
        project: { name: 'PDF Audit' },
        statement: { plot_area_sqm: 1000 },
        floors: [],
        financial: { rr_rate_per_sqm: 10000 },
        statutoryCharges: financialMetrics.evaluatedStatutoryCharges,
        areaMetrics,
        financialMetrics
      });

      const pdfText = pdfBuf.toString('latin1');
      expect(pdfText.startsWith('%PDF-')).toBe(true);
      expect(pdfText).not.toContain('ROI (%)');
      // Verify Page 1 is Landscape [0 0 841.89 595.28] and all Financial Viability pages are Portrait [0 0 595.28 841.89]
      const landscapeBoxes = pdfText.match(/\/MediaBox \[0 0 841\.89 595\.28\]/g) || [];
      const portraitBoxes = pdfText.match(/\/MediaBox \[0 0 595\.28 841\.89\]/g) || [];
      expect(landscapeBoxes.length).toBeGreaterThanOrEqual(1);
      expect(portraitBoxes.length).toBeGreaterThanOrEqual(1);
      expect(landscapeBoxes.length + portraitBoxes.length).toBeLessThanOrEqual(6);
    });
  });

  describe('5. End-to-End API Save/Reload & Snapshot Versioning', () => {
    test('persists independent ancillary edits, reset to calculated, and records snapshot version metadata', async () => {
      // Init feasibility
      const get1 = await request(app)
        .get(`/api/projects/${testProjectId}/feasibility`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(get1.status).toBe(200);
      expect(get1.body.financialMetrics.roiPct).toBeNull();

      // Edit Proposed Commercial Ancillary explicitly to 0
      const put1 = await request(app)
        .put(`/api/projects/${testProjectId}/feasibility/area`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          building_use: 'Commercial',
          proposed_commercial_ancillary_sqm: 0,
          expected_version: get1.body.statement.version
        });
      expect(put1.status).toBe(200);
      expect(put1.body.areaMetrics.proposedCommercialAncillarySqm).toBe(0);
      expect(put1.body.areaMetrics.isProposedCommAncillaryEdited).toBe(true);

      // Reload verifies persistence of explicit 0
      const get2 = await request(app)
        .get(`/api/projects/${testProjectId}/feasibility`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(get2.status).toBe(200);
      expect(get2.body.areaMetrics.proposedCommercialAncillarySqm).toBe(0);

      // Create Snapshot & verify version metadata
      const snapRes = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/snapshots`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ snapshot_name: 'Audit Snapshot v1' });
      expect(snapRes.status).toBe(201);
      expect(snapRes.body.snapshot.engine_version).toBe(ENGINE_VERSION);
      expect(snapRes.body.snapshot.business_rule_version).toBe(BUSINESS_RULE_VERSION);
      expect(snapRes.body.snapshot.config_version).toBe(getConfigVersion());

      // Reset Proposed Commercial Ancillary to calculated (null)
      const put2 = await request(app)
        .put(`/api/projects/${testProjectId}/feasibility/area`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          proposed_commercial_ancillary_sqm: null,
          expected_version: get2.body.statement.version
        });
      expect(put2.status).toBe(200);
      expect(put2.body.areaMetrics.isProposedCommAncillaryEdited).toBe(false);
      expect(put2.body.areaMetrics.proposedCommercialAncillarySqm).toBe(
        put2.body.areaMetrics.suggestedCommercialAncillarySqm
      );

      // Historical snapshot remains preserved with 0 Commercial Ancillary when exported
      const snapGet = await request(app)
        .get(`/api/projects/${testProjectId}/feasibility/snapshots/${snapRes.body.snapshot.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(snapGet.status).toBe(200);
      expect(snapGet.body.snapshot.area_data_snapshot.areaMetrics.proposedCommercialAncillarySqm).toBe(0);
    });
  });
});
