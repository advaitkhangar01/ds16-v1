// server/tests/finalCalculationLogicVerification.test.js
// Section 12 Comprehensive Regression Test Suite — DS16 Final Calculation Logic Verification
// Tests: Mixed-Use (70/30, 50/50, 30/70, invariant Primary FSI), TDR (5 road widths, 50/50, Gunthewari),
// FSI (Basic, Paid, Auto-suggestion, Architect override), P-Line (6 cols, weighted avg), and Exports.

const request = require('supertest');
const ExcelJS = require('exceljs');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const {
  SQM_TO_SQFT,
  ROAD_WIDTH_TOTAL_TDR_MAP,
  ROAD_WIDTH_TDR_MAP,
  validateAreaStatementInputs,
  calculateAreaMetrics,
  calculateFinancialMetrics
} = require('../services/feasibilityEngine');

describe('Final Calculation Logic Correction & Verification Suite (Section 12)', () => {
  let adminUser;
  let testClientId;
  let testProjectId;

  beforeAll(async () => {
    const { rows: [admin] } = await pool.query("SELECT * FROM users WHERE role = 'admin' LIMIT 1");
    adminUser = { ...admin, token: signToken(admin.id) };

    const { rows: [clientRow] } = await pool.query(
      "INSERT INTO clients (name, email) VALUES ('Final Verification Client', 'final_calc_test@example.com') RETURNING id"
    );
    testClientId = clientRow.id;

    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Final Calc Verification Project', $1, 'Mixed Use', 'Planning', $2, 'Final Verification Client', 10763.91)
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    testProjectId = proj.id;
  });

  afterAll(async () => {
    if (testProjectId) {
      await pool.query('DELETE FROM project_feasibility_snapshots WHERE project_id = $1', [testProjectId]);
      await pool.query('DELETE FROM feasibility_audit_logs WHERE project_id = $1', [testProjectId]);
      await pool.query(
        'DELETE FROM project_salable_units WHERE financial_viability_id IN (SELECT id FROM project_financial_viabilities WHERE project_id = $1)',
        [testProjectId]
      );
      await pool.query(
        'DELETE FROM project_statutory_charges WHERE financial_viability_id IN (SELECT id FROM project_financial_viabilities WHERE project_id = $1)',
        [testProjectId]
      );
      await pool.query('DELETE FROM project_financial_viabilities WHERE project_id = $1', [testProjectId]);
      await pool.query(
        'DELETE FROM project_area_floors WHERE area_statement_id IN (SELECT id FROM project_area_statements WHERE project_id = $1)',
        [testProjectId]
      );
      await pool.query('DELETE FROM project_area_statements WHERE project_id = $1', [testProjectId]);
      await pool.query('DELETE FROM timeline_configurations WHERE project_id = $1', [testProjectId]);
      await pool.query('DELETE FROM projects WHERE id = $1', [testProjectId]);
    }
    if (testClientId) {
      await pool.query('DELETE FROM clients WHERE id = $1', [testClientId]);
    }
    await pool.end();
  });

  // -------------------------------------------------------------
  // 1. MIXED-USE PRIMARY FSI ALLOCATION & ANCILLARY VERIFICATION
  // -------------------------------------------------------------
  describe('1. Mixed-Use Primary FSI Allocation & Invariant Primary FSI', () => {
    const baseStatement = {
      plot_area_sqm: 1000,
      dp_deductions_sqm: 0,
      basic_fsi_factor: 1.1,
      paid_fsi_factor: 0.5,
      road_width_m: 12,
      total_tdr_factor: 0.65,
      building_use: 'Mixed Use',
      proposed_paid_fsi_factor: 0.5,
      proposed_regular_tdr_factor: 0.325,
      proposed_slum_tdr_factor: 0.325
    };
    // Net Plotable = 1000, Total Primary FSI = 1000 * (1.1 + 0.5 + 0.65) = 1000 * 2.25 = 2250 sqm

    test('70% Residential / 30% Commercial: distributes Total Primary FSI without modifying Total Primary FSI', () => {
      const m = calculateAreaMetrics({
        ...baseStatement,
        primary_fsi_residential_pct: 70,
        primary_fsi_commercial_pct: 30
      }, []);

      const totalPrimaryFsi = m.permissibleTotalBuiltupSqm;
      expect(totalPrimaryFsi).toBeCloseTo(2250, 2);

      // Res Primary = 2250 * 0.70 = 1575
      expect(m.permissibleResidentialFsiSqm).toBeCloseTo(1575, 2);
      // Comm Primary = 2250 * 0.30 = 675
      expect(m.permissibleCommercialFsiSqm).toBeCloseTo(675, 2);
      expect(m.permissibleResidentialFsiSqm + m.permissibleCommercialFsiSqm).toBeCloseTo(totalPrimaryFsi, 2);

      // Res Ancillary = 1575 * 0.60 = 945
      expect(m.permissibleResidentialAncillarySqm).toBeCloseTo(945, 2);
      // Comm Ancillary = 675 * 0.80 = 540
      expect(m.permissibleCommercialAncillarySqm).toBeCloseTo(540, 2);
      // Total Ancillary = 945 + 540 = 1485
      expect(m.permissibleTotalAncillarySqm).toBeCloseTo(1485, 2);

      // Total P-Line = 2250 + 1485 = 3735
      expect(m.permissiblePlineTotalSqm).toBeCloseTo(3735, 2);
    });

    test('50% Residential / 50% Commercial: Total Primary FSI is identical (2250), ancillary adjusts correctly', () => {
      const m = calculateAreaMetrics({
        ...baseStatement,
        primary_fsi_residential_pct: 50,
        primary_fsi_commercial_pct: 50
      }, []);

      const totalPrimaryFsi = m.permissibleTotalBuiltupSqm;
      expect(totalPrimaryFsi).toBeCloseTo(2250, 2);

      // Res Primary = 2250 * 0.50 = 1125
      expect(m.permissibleResidentialFsiSqm).toBeCloseTo(1125, 2);
      // Comm Primary = 2250 * 0.50 = 1125
      expect(m.permissibleCommercialFsiSqm).toBeCloseTo(1125, 2);
      expect(m.permissibleResidentialFsiSqm + m.permissibleCommercialFsiSqm).toBeCloseTo(totalPrimaryFsi, 2);

      // Res Ancillary = 1125 * 0.60 = 675
      expect(m.permissibleResidentialAncillarySqm).toBeCloseTo(675, 2);
      // Comm Ancillary = 1125 * 0.80 = 900
      expect(m.permissibleCommercialAncillarySqm).toBeCloseTo(900, 2);
      // Total Ancillary = 675 + 900 = 1575
      expect(m.permissibleTotalAncillarySqm).toBeCloseTo(1575, 2);

      // Total P-Line = 2250 + 1575 = 3825
      expect(m.permissiblePlineTotalSqm).toBeCloseTo(3825, 2);
    });

    test('30% Residential / 70% Commercial: Total Primary FSI is identical (2250), ancillary adjusts correctly', () => {
      const m = calculateAreaMetrics({
        ...baseStatement,
        primary_fsi_residential_pct: 30,
        primary_fsi_commercial_pct: 70
      }, []);

      const totalPrimaryFsi = m.permissibleTotalBuiltupSqm;
      expect(totalPrimaryFsi).toBeCloseTo(2250, 2);

      // Res Primary = 2250 * 0.30 = 675
      expect(m.permissibleResidentialFsiSqm).toBeCloseTo(675, 2);
      // Comm Primary = 2250 * 0.70 = 1575
      expect(m.permissibleCommercialFsiSqm).toBeCloseTo(1575, 2);
      expect(m.permissibleResidentialFsiSqm + m.permissibleCommercialFsiSqm).toBeCloseTo(totalPrimaryFsi, 2);

      // Res Ancillary = 675 * 0.60 = 405
      expect(m.permissibleResidentialAncillarySqm).toBeCloseTo(405, 2);
      // Comm Ancillary = 1575 * 0.80 = 1260
      expect(m.permissibleCommercialAncillarySqm).toBeCloseTo(1260, 2);
      // Total Ancillary = 405 + 1260 = 1665
      expect(m.permissibleTotalAncillarySqm).toBeCloseTo(1665, 2);

      // Total P-Line = 2250 + 1665 = 3915
      expect(m.permissiblePlineTotalSqm).toBeCloseTo(3915, 2);
    });

    test('Rejects invalid allocations: sum != 100%, 0% Residential, 0% Commercial, negative', () => {
      // Sum != 100
      const v1 = validateAreaStatementInputs({
        building_use: 'Mixed Use',
        primary_fsi_residential_pct: 60,
        primary_fsi_commercial_pct: 50
      });
      expect(v1.valid).toBe(false);
      expect(v1.error).toMatch(/must total 100%/i);

      // Zero Residential
      const v2 = validateAreaStatementInputs({
        building_use: 'Mixed Use',
        primary_fsi_residential_pct: 0,
        primary_fsi_commercial_pct: 100
      });
      expect(v2.valid).toBe(false);
      expect(v2.error).toMatch(/greater than 0%/i);

      // Zero Commercial
      const v3 = validateAreaStatementInputs({
        building_use: 'Mixed Use',
        primary_fsi_residential_pct: 100,
        primary_fsi_commercial_pct: 0
      });
      expect(v3.valid).toBe(false);
      expect(v3.error).toMatch(/greater than 0%/i);

      // Negative allocation
      const v4 = validateAreaStatementInputs({
        building_use: 'Mixed Use',
        primary_fsi_residential_pct: -10,
        primary_fsi_commercial_pct: 110
      });
      expect(v4.valid).toBe(false);
      expect(v4.error).toMatch(/between 0 and 100/i);
    });

    test('Residential-only uses 100% Res / 60% Ancillary; Commercial-only uses 100% Comm / 80% Ancillary', () => {
      const mRes = calculateAreaMetrics({ ...baseStatement, building_use: 'Residential' }, []);
      expect(mRes.primaryFsiResidentialPct).toBe(100);
      expect(mRes.primaryFsiCommercialPct).toBe(0);
      expect(mRes.permissibleResidentialAncillarySqm).toBeCloseTo(2250 * 0.60, 2);
      expect(mRes.permissibleCommercialAncillarySqm).toBe(0);

      const mComm = calculateAreaMetrics({ ...baseStatement, building_use: 'Commercial' }, []);
      expect(mComm.primaryFsiResidentialPct).toBe(0);
      expect(mComm.primaryFsiCommercialPct).toBe(100);
      expect(mComm.permissibleResidentialAncillarySqm).toBe(0);
      expect(mComm.permissibleCommercialAncillarySqm).toBeCloseTo(2250 * 0.80, 2);
    });
  });

  // -------------------------------------------------------------
  // 2. TDR ROAD-WIDTH MATRIX, 50/50 SPLIT & GUNTHEWARI
  // -------------------------------------------------------------
  describe('2. TDR Road-Width Matrix, 50/50 Split & Gunthewari Eligibility', () => {
    const roadWidthMatrix = [
      { road: 9, total: 0.40, regular: 0.20, slum: 0.20, gunthSlum: 0.20 },
      { road: 12, total: 0.65, regular: 0.325, slum: 0.325, gunthSlum: 0.325 },
      { road: 15, total: 0.80, regular: 0.40, slum: 0.40, gunthSlum: 0.40 },
      { road: 18, total: 0.90, regular: 0.45, slum: 0.45, gunthSlum: 0.45 },
      { road: 24, total: 1.10, regular: 0.55, slum: 0.55, gunthSlum: 0.55 }
    ];

    test.each(roadWidthMatrix)(
      'Road $road m yields Total $total, Regular $regular, Slum $slum (50/50 split)',
      ({ road, total, regular, slum, gunthSlum }) => {
        const m = calculateAreaMetrics({
          plot_area_sqm: 1000,
          road_width_m: road
        }, []);

        expect(m.totalTdrFactor).toBe(total);
        expect(m.regularTdrFactor).toBe(regular);
        expect(m.slumTdrFactor).toBe(slum);
        expect(m.eligibleRegularTdrFactor).toBe(regular);
        expect(m.eligibleSlumTdrFactor).toBe(slum);
        expect(m.eligibleTdrFactor).toBe(total);

        // Gunthewari plot verification
        const mGunth = calculateAreaMetrics({
          plot_area_sqm: 1000,
          road_width_m: road,
          is_gunthewari: true
        }, []);

        // Preserves underlying road split
        expect(mGunth.totalTdrFactor).toBe(total);
        expect(mGunth.regularTdrFactor).toBe(regular);
        expect(mGunth.slumTdrFactor).toBe(slum);
        // Gunthewari eligibility = 50% of Road Total TDR split equally into 25% Regular + 25% Slum
        const halfGunth = Math.round((gunthSlum * 0.5) * 10000) / 10000;
        const remGunth = Math.round((gunthSlum - halfGunth) * 10000) / 10000;
        expect(mGunth.eligibleRegularTdrFactor).toBe(halfGunth);
        expect(mGunth.eligibleSlumTdrFactor).toBe(remGunth);
        expect(mGunth.eligibleTdrFactor).toBe(gunthSlum);
      }
    );

    test('Regular TDR override updates Slum TDR as calculated remaining balance', () => {
      // 12m road total = 0.65. Custom regular = 0.40 -> Slum = 0.25
      const m = calculateAreaMetrics({
        plot_area_sqm: 1000,
        road_width_m: 12,
        regular_tdr_factor: 0.40,
        is_regular_tdr_overridden: true
      }, []);

      expect(m.regularTdrFactor).toBe(0.40);
      expect(m.slumTdrFactor).toBe(0.25);
      expect(m.eligibleRegularTdrFactor).toBe(0.40);
      expect(m.eligibleSlumTdrFactor).toBe(0.25);
    });

    test('Rejects invalid TDR inputs: Regular > Total, negative Regular, unrestricted Slum override', () => {
      // Regular > Total
      const v1 = validateAreaStatementInputs({
        road_width_m: 12,
        regular_tdr_factor: 0.70,
        is_regular_tdr_overridden: true
      });
      expect(v1.valid).toBe(false);
      expect(v1.error).toMatch(/cannot exceed Total TDR/i);

      // Negative Regular
      const v2 = validateAreaStatementInputs({
        road_width_m: 12,
        regular_tdr_factor: -0.10,
        is_regular_tdr_overridden: true
      });
      expect(v2.valid).toBe(false);
      expect(v2.error).toMatch(/cannot be negative/i);

      // Unrestricted Slum override
      const v3 = validateAreaStatementInputs({
        road_width_m: 12,
        regular_tdr_factor: 0.325,
        slum_tdr_factor: 0.50
      });
      expect(v3.valid).toBe(false);
      expect(v3.error).toMatch(/automatically derived as the remaining balance/i);
    });

    test('Classification toggling preserves underlying road split and revalidates proposed consumption', () => {
      // 1. Regular plot with 0.30 regular proposed
      const mReg = calculateAreaMetrics({
        plot_area_sqm: 1000,
        road_width_m: 12,
        is_gunthewari: false,
        proposed_regular_tdr_factor: 0.30,
        proposed_slum_tdr_factor: 0.20
      }, []);
      expect(mReg.effectiveProposedRegularTdrFactor).toBe(0.30);
      expect(mReg.effectiveProposedSlumTdrFactor).toBe(0.20);

      // 2. Switching to Gunthewari invalidates proposed Regular > 0
      const vGunth = validateAreaStatementInputs({
        plot_area_sqm: 1000,
        road_width_m: 12,
        is_gunthewari: true,
        proposed_regular_tdr_factor: 0.30,
        proposed_slum_tdr_factor: 0.20
      });
      expect(vGunth.valid).toBe(false);
      expect(vGunth.error).toMatch(/cannot exceed Gunthewari Regular TDR eligibility/i);

      // 3. Gunthewari with 0.16 regular and 0.16 slum passes cleanly
      const mGunth = calculateAreaMetrics({
        plot_area_sqm: 1000,
        road_width_m: 12,
        is_gunthewari: true,
        proposed_regular_tdr_factor: 0.16,
        proposed_slum_tdr_factor: 0.16
      }, []);
      expect(mGunth.effectiveProposedRegularTdrFactor).toBe(0.16);
      expect(mGunth.effectiveProposedSlumTdrFactor).toBe(0.16);
      expect(mGunth.regularTdrFactor).toBe(0.325); // Underlying road split preserved!
    });
  });

  // -------------------------------------------------------------
  // 3. FSI: BASIC, PAID FSI & NON-AUTO-CONSUMPTION
  // -------------------------------------------------------------
  describe('3. FSI: Basic, Paid FSI & Non-Auto-Consumption', () => {
    test('Basic FSI = Net Plotable Area × Basic FSI Factor', () => {
      const m = calculateAreaMetrics({
        plot_area_sqm: 1200,
        dp_deductions_sqm: 200,
        basic_fsi_factor: 1.1
      }, []);
      expect(m.plotableAreaSqm).toBe(1000);
      expect(m.permissibleFsiSqm).toBe(1100);
      expect(m.proposedBasicFsiSqm).toBe(1100);
    });

    test('Paid FSI keeps Permissible (0.50), Suggested (0), and Effective separate when no over-demand', () => {
      const m = calculateAreaMetrics({
        plot_area_sqm: 1000,
        dp_deductions_sqm: 0,
        basic_fsi_factor: 1.1,
        paid_fsi_factor: 0.5
      }, []);

      expect(m.permissiblePaidFsiSqm).toBe(500);
      expect(m.suggestedPaidFsiFactor).toBe(0);
      expect(m.effectiveProposedPaidFsiFactor).toBe(0);
      expect(m.proposedPaidFsiSqm).toBe(0);
      expect(m.remainingPaidFsiFactor).toBe(0.5);
      expect(m.remainingPaidFsiSqm).toBe(500);
    });

    test('Architect override applies to proposed Paid FSI and validates against maximum permissible', () => {
      // Valid override
      const m = calculateAreaMetrics({
        plot_area_sqm: 1000,
        basic_fsi_factor: 1.1,
        paid_fsi_factor: 0.5,
        proposed_paid_fsi_factor: 0.35
      }, []);
      expect(m.effectiveProposedPaidFsiFactor).toBe(0.35);
      expect(m.proposedPaidFsiSqm).toBe(350);
      expect(m.remainingPaidFsiFactor).toBe(0.15);

      // Rejects proposed > max permissible
      const v = validateAreaStatementInputs({
        plot_area_sqm: 1000,
        paid_fsi_factor: 0.5,
        proposed_paid_fsi_factor: 0.55
      });
      expect(v.valid).toBe(false);
      expect(v.error).toMatch(/cannot exceed maximum eligible Paid FSI/i);

      // Rejects negative proposed
      const vNeg = validateAreaStatementInputs({
        plot_area_sqm: 1000,
        proposed_paid_fsi_factor: -0.1
      });
      expect(vNeg.valid).toBe(false);
      expect(vNeg.error).toMatch(/cannot be negative/i);
    });

    test('Zero proposed Paid FSI is charged zero in Financial Viability', () => {
      const area = calculateAreaMetrics({
        plot_area_sqm: 1000,
        basic_fsi_factor: 1.1,
        paid_fsi_factor: 0.5,
        proposed_paid_fsi_factor: 0
      }, []);

      const fin = calculateFinancialMetrics(
        { rr_rate_residential: 50000 },
        [],
        [],
        area,
        { plot_area_sqm: 1000 }
      );

      // Premium FSI statutory charge must be 0 when proposed Paid FSI = 0
      const premCharge = fin.evaluatedStatutoryCharges.find(it => it.charge_code === 'PREMIUM_FSI');
      expect(premCharge).toBeDefined();
      expect(premCharge.effective_amount).toBe(0);
    });
  });

  // -------------------------------------------------------------
  // 4. SIX-COLUMN FLOOR-WISE P-LINE TABLE & WEIGHTED AVERAGE
  // -------------------------------------------------------------
  describe('4. Six-Column Floor Table, Full Precision Arithmetic & Weighted Average', () => {
    test('Floor arithmetic computes exact (P-Line - Lobby) / Units, 0 units = —, and Weighted Average', () => {
      const floors = [
        { floor_name: 'Ground Commercial', height_meters: 3.5, pline_area_sqm: 219.63, lobby_area_sqm: 32.94, is_lobby_overridden: true, no_of_units: 2, floor_type: 'habitable' },
        { floor_name: '1st Floor', height_meters: 3.0, pline_area_sqm: 300.00, lobby_area_sqm: 45.00, is_lobby_overridden: false, no_of_units: 4, floor_type: 'habitable' },
        { floor_name: 'Basement Parking', height_meters: 3.0, pline_area_sqm: 400.00, lobby_area_sqm: 0, no_of_units: 0, floor_type: 'parking' }
      ];

      const m = calculateAreaMetrics({
        plot_area_sqm: 1000,
        dp_deductions_sqm: 0,
        building_use: 'Mixed Use'
      }, floors);

      // Floor 1: Ground Commercial: (219.63 - 32.94) = 186.69 / 2 = 93.345
      const fl1 = m.evaluatedFloors[0];
      expect(fl1.area_for_1_unit_raw).toBeCloseTo(93.345, 6);
      expect(fl1.area_for_1_unit).toBe(93.345);
      expect(fl1.no_of_units).toBe(2);

      // Floor 2: 1st Floor: (300.00 - 45.00) = 255.00 / 4 = 63.75
      const fl2 = m.evaluatedFloors[1];
      expect(fl2.area_for_1_unit_raw).toBe(63.75);
      expect(fl2.no_of_units).toBe(4);

      // Floor 3: Basement Parking: parking-only -> strictly 0.00 P-Line, 0 units, null per-unit raw
      const fl3 = m.evaluatedFloors[2];
      expect(fl3.pline_area_sqm).toBe(0);
      expect(fl3.lobby_area_sqm).toBe(0);
      expect(fl3.area_for_1_unit_raw).toBeNull();
      expect(fl3.no_of_units).toBe(0);

      // Totals:
      // Total P-Line = 219.63 + 300.00 = 519.63 (Basement Parking strictly excluded)
      expect(m.totalProposedPlineSqm).toBeCloseTo(519.63, 2);
      // Total Lobby = 32.94 + 45.00 + 0 = 77.94
      expect(m.totalLobbyAreaSqm).toBeCloseTo(77.94, 2);
      // Total Habitable Units = 2 + 4 = 6
      expect(m.totalUnitsCount).toBe(6);
      // Total Saleable = 186.69 + 255.00 = 441.69
      // True Weighted Average per Unit = 441.69 / 6 = 73.615
      expect(m.weightedAverageAreaPerUnitRaw).toBeCloseTo(441.69 / 6, 6);
      expect(m.weightedAverageAreaPerUnitSqm).toBe(73.615);

      // Height H: excludes Basement parking (only Ground 3.5 + 1st 3.0 = 6.5m)
      expect(m.totalHeightMeters).toBe(6.5);
      expect(m.marginHBy5Meters).toBeCloseTo(6.5 / 5, 2); // 1.30 m
    });

    test('Rejects invalid floor inputs: Lobby > P-Line, negative units, non-integer units', () => {
      const vLobby = validateAreaStatementInputs({}, [
        { floor_name: 'Ground', pline_area_sqm: 100, lobby_area_sqm: 120, is_lobby_overridden: true }
      ]);
      expect(vLobby.valid).toBe(false);
      expect(vLobby.error).toMatch(/cannot exceed P-Line Area/i);

      const vNegUnits = validateAreaStatementInputs({}, [
        { floor_name: 'Ground', pline_area_sqm: 100, no_of_units: -1 }
      ]);
      expect(vNegUnits.valid).toBe(false);
      expect(vNegUnits.error).toMatch(/non-negative integer/i);

      const vFracUnits = validateAreaStatementInputs({}, [
        { floor_name: 'Ground', pline_area_sqm: 100, no_of_units: 2.5 }
      ]);
      expect(vFracUnits.valid).toBe(false);
      expect(vFracUnits.error).toMatch(/non-negative integer/i);
    });
  });

  // -------------------------------------------------------------
  // 5. END-TO-END API, FINANCIAL INTEGRATION & EXPORT PARITY
  // -------------------------------------------------------------
  describe('5. End-to-End API Integration & Excel/PDF Parity', () => {
    test('Configures Area Statement, syncs floor units into receipts, and verifies Excel formulas', async () => {
      // 1. Initialize Feasibility
      await request(app)
        .get(`/api/projects/${testProjectId}/feasibility`)
        .set('Authorization', `Bearer ${adminUser.token}`);

      // 2. PUT Area Statement (Mixed-Use 60/40, 12m road, 0.50 Paid, 0.65 TDR)
      const putRes = await request(app)
        .put(`/api/projects/${testProjectId}/feasibility/area`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send({
          plot_area_sqm: 1000,
          city_survey_area_sqm: 1050,
          site_area_sqm: 980,
          dp_deductions_sqm: 50,
          basic_fsi_factor: 1.1,
          paid_fsi_factor: 0.5,
          road_width_m: 12,
          is_gunthewari: false,
          building_use: 'Mixed Use',
          primary_fsi_residential_pct: 60,
          primary_fsi_commercial_pct: 40,
          proposed_paid_fsi_factor: 0.5,
          proposed_regular_tdr_factor: 0.325,
          proposed_slum_tdr_factor: 0.325
        });
      expect(putRes.status).toBe(200);

      const aMet = putRes.body.areaMetrics;
      expect(aMet.plotableAreaSqm).toBe(950);
      expect(aMet.primaryFsiResidentialPct).toBe(60);
      expect(aMet.primaryFsiCommercialPct).toBe(40);

      // Clear existing floors
      await pool.query(
        'DELETE FROM project_area_floors WHERE area_statement_id IN (SELECT id FROM project_area_statements WHERE project_id = $1)',
        [testProjectId]
      );

      // Add Habitable Floors
      const fComm = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/area/floors`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send({
          floor_name: 'Ground Commercial',
          height_meters: 3.5,
          pline_area_sqm: 219.63,
          is_pline_overridden: true,
          pline_override_reason: 'Commercial podium footprint',
          lobby_area_sqm: 32.94,
          is_lobby_overridden: true,
          no_of_units: 2,
          usage_type: 'Commercial'
        });
      expect(fComm.status).toBe(201);

      const fRes = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/area/floors`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send({
          floor_name: '1st Floor Flats',
          height_meters: 3.0,
          pline_area_sqm: 300.0,
          is_pline_overridden: true,
          pline_override_reason: 'Residential floor design',
          lobby_area_sqm: 45.0,
          is_lobby_overridden: true,
          no_of_units: 4,
          usage_type: 'Residential'
        });
      expect(fRes.status).toBe(201);

      // Clear existing salable units
      await pool.query(
        'DELETE FROM project_salable_units WHERE financial_viability_id IN (SELECT id FROM project_financial_viabilities WHERE project_id = $1)',
        [testProjectId]
      );

      // Add Floor-linked Salable Units
      const uComm = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/financial/salable-units`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send({
          source_floor_id: fComm.body.floor.id,
          unit_name: 'Ground Commercial Shops',
          rate_per_sqft: 10000,
          landowner_unit_count: 0
        });
      expect(uComm.status).toBe(201);

      const uRes = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/financial/salable-units`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send({
          source_floor_id: fRes.body.floor.id,
          unit_name: '1st Floor Flats',
          rate_per_sqft: 6000,
          landowner_unit_count: 1
        });
      expect(uRes.status).toBe(201);

      const finData = uRes.body.financialMetrics;
      // Comm: 93.345 sqm * SQM_TO_SQFT * 10000 -> 2 units = dev units
      const expectedCommPrice = Math.round(93.345 * SQM_TO_SQFT * 10000 * 100) / 100;
      // Res: 63.75 sqm * SQM_TO_SQFT * 6000 -> 3 dev units
      const expectedResPrice = Math.round(63.75 * SQM_TO_SQFT * 6000 * 100) / 100;
      expect(finData.totalReceipts).toBeCloseTo(expectedCommPrice * 2 + expectedResPrice * 3, 2);

      // Export to Excel and verify live formulas
      const excelRes = await request(app)
        .get(`/api/projects/${testProjectId}/feasibility/export/excel`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .buffer(true)
        .parse((res, cb) => {
          const bufs = [];
          res.on('data', (d) => bufs.push(d));
          res.on('end', () => cb(null, Buffer.concat(bufs)));
        });

      expect(excelRes.status).toBe(200);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(excelRes.body);

      const wsM = wb.getWorksheet('Area (SQ M)');
      expect(wsM).toBeDefined();

      // Net Plotable Area formula = E5-E8
      expect(wsM.getCell('E9').formula).toBe('E5-E8');
      expect(wsM.getCell('E9').result).toBe(950);

      // Verify Table 2 6-column header
      expect(wsM.getCell('A22').value).toBe('1. Floor');
      expect(wsM.getCell('C22').value).toBe('2. Height (m)');
      expect(wsM.getCell('D22').value).toBe('3. P-Line Area (Sq. Mtr.)');
      expect(wsM.getCell('E22').value).toBe('4. Lobby Area (Sq. Mtr.)');
      expect(wsM.getCell('F22').value).toBe('5. No. of Units');
      expect(wsM.getCell('G22').value).toBe('6. Built-up for Sale (1 Unit) (Sq. Mtr.)');

      // Verify Weighted Average Total Formula
      let totalRowNum = null;
      wsM.eachRow((row, rn) => {
        if (rn > 22 && String(row.getCell(1).value || '').toUpperCase().includes('WEIGHTED AVG')) {
          totalRowNum = rn;
        }
      });
      expect(totalRowNum).not.toBeNull();
      expect(wsM.getCell(`G${totalRowNum}`).formula).toBe(`IF(F${totalRowNum}>0,(D${totalRowNum}-E${totalRowNum})/F${totalRowNum},"—")`);

      // Verify PDF generation succeeds
      const pdfRes = await request(app)
        .get(`/api/projects/${testProjectId}/feasibility/export/pdf`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .buffer(true);
      expect(pdfRes.status).toBe(200);
      expect(pdfRes.body.length).toBeGreaterThan(1000);
    });
  });
});
