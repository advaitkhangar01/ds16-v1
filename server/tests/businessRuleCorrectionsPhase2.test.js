// server/tests/businessRuleCorrectionsPhase2.test.js
// Comprehensive verification of the 6 DS16 Area Statement & Financial Viability Business-Rule Corrections

const request = require('supertest');
const ExcelJS = require('exceljs');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const {
  DEFAULT_LOBBY_AREA_PCT,
  DEFAULT_ESTIMATED_COST_A_RATE,
  DEFAULT_ESTIMATED_COST_B_RATE,
  DEFAULT_CONSULTANTS_FEE_PCT,
  DEFAULT_ADDITIONAL_EXPENSES,
  isGroundParkingFloor,
  isHeightContributingFloor,
  validateAreaStatementInputs,
  calculateAreaMetrics,
  calculateFinancialMetrics
} = require('../services/feasibilityEngine');
const {
  generateFeasibilityExcelBuffer,
  generateFeasibilityPdfBuffer
} = require('../services/feasibilityExportService');

describe('DS16 Area Statement & Financial Viability Business-Rule Corrections (Phase 10)', () => {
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
      "INSERT INTO clients (name, email) VALUES ('DS16 Corrections Client', 'ds16_corrections_p2@example.com') RETURNING id"
    );
    testClientId = clientRow.id;

    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, location, client_name, type, area_sq_ft, status, created_by)
       VALUES ('DS16 Corrections P2 Project', $1, 'Nagpur', 'DS16 Corrections Client', 'Residential', 10763.91, 'Planning', $2)
       RETURNING id`,
      [testClientId, adminId]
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

  describe('1. Ground Floor — Parking / Stilt Parking', () => {
    test('Ground Parking & Stilt Parking force P-Line = 0, Height = 0, Lobby = 0, Units = 0, Built-up 1 Unit = null/— and exclude from Building Height H', () => {
      const groundStilt = {
        id: 1,
        floor_key: 'ground',
        floor_name: 'Ground Floor (Stilt Parking)',
        floor_type: 'parking',
        usage_type: 'parking',
        height_meters: 3.6,
        pline_area_sqm: 300,
        lobby_area_sqm: 45,
        no_of_units: 4
      };
      const firstFloor = {
        id: 2,
        floor_key: 'floor_1',
        floor_name: '1st Floor',
        floor_type: 'habitable',
        usage_type: 'Residential',
        height_meters: 3.0,
        no_of_units: 2
      };

      expect(isGroundParkingFloor(groundStilt)).toBe(true);
      expect(isHeightContributingFloor(groundStilt)).toBe(false);
      expect(isGroundParkingFloor(firstFloor)).toBe(false);
      expect(isHeightContributingFloor(firstFloor)).toBe(true);

      const m = calculateAreaMetrics({ plot_area_sqm: 1000, basic_fsi_factor: 1.1 }, [groundStilt, firstFloor]);
      const evGround = m.evaluatedFloors.find((f) => f.id === 1);
      expect(evGround.is_ground_parking).toBe(true);
      expect(evGround.pline_area_sqm).toBe(0);
      expect(evGround.height_meters).toBe(0);
      expect(evGround.lobby_area_sqm).toBe(0);
      expect(evGround.no_of_units).toBe(0);
      expect(evGround.area_for_1_unit_raw).toBeNull();
      expect(evGround.contributes_to_height).toBe(false);

      // Only 1st Floor contributes to Building Height H
      expect(m.totalHeightMeters).toBeCloseTo(3.0, 2);
      expect(m.marginHBy5Meters).toBeCloseTo(0.6, 2);
    });

    test('Mixed-use Ground Floor (parking_and_rooms / habitable) is NOT forced to zero and retains normal behaviour', () => {
      const mixedGround = {
        id: 10,
        floor_key: 'ground',
        floor_name: 'Ground Floor (Parking + Rooms)',
        floor_type: 'habitable',
        usage_type: 'Residential',
        height_meters: 3.3,
        no_of_units: 2
      };
      expect(isGroundParkingFloor(mixedGround)).toBe(false);
      expect(isHeightContributingFloor(mixedGround)).toBe(true);

      const m = calculateAreaMetrics({ plot_area_sqm: 500, basic_fsi_factor: 1.1 }, [mixedGround]);
      const ev = m.evaluatedFloors.find((f) => f.id === 10);
      expect(ev.is_ground_parking).toBe(false);
      expect(ev.height_meters).toBe(3.3);
      expect(ev.pline_area_sqm).toBeGreaterThan(0);
      expect(m.totalHeightMeters).toBeCloseTo(3.3, 2);
    });
  });

  describe('2. Editable Lobby Area Percentage', () => {
    test('Uses 15% default, updates non-overridden floors on percentage change, preserves overrides with basis drift, and enforces Lobby <= P-Line', () => {
      expect(DEFAULT_LOBBY_AREA_PCT).toBe(15);

      const badPct = validateAreaStatementInputs({ plot_area_sqm: 500, lobby_area_pct: 105 }, []);
      expect(badPct.valid).toBe(false);

      const floors = [
        { id: 1, floor_name: '1st Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 2, is_lobby_overridden: false },
        { id: 2, floor_name: '2nd Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 2, is_lobby_overridden: true, lobby_area_sqm: 50, lobby_basis_sqm: 66 }
      ];

      const m20 = calculateAreaMetrics({ plot_area_sqm: 500, basic_fsi_factor: 1.1, lobby_area_pct: 20 }, floors);
      expect(m20.lobbyAreaPct).toBe(20);
      const ev1 = m20.evaluatedFloors.find((f) => f.id === 1);
      const ev2 = m20.evaluatedFloors.find((f) => f.id === 2);

      expect(ev1.lobby_area_sqm).toBeCloseTo(ev1.pline_area_sqm * 0.20, 2);
      expect(ev2.lobby_area_sqm).toBe(50);
      expect(ev2.calculated_lobby_sqm).toBeCloseTo(ev2.pline_area_sqm * 0.20, 2);
      expect(ev2.is_lobby_basis_drift).toBe(true);

      // Explicit 0% Lobby
      const m0 = calculateAreaMetrics({ plot_area_sqm: 500, basic_fsi_factor: 1.1, lobby_area_pct: 0 }, [floors[0]]);
      expect(m0.lobbyAreaPct).toBe(0);
      expect(m0.evaluatedFloors[0].lobby_area_sqm).toBe(0);
    });
  });

  describe('3. Gunthewari TDR uses Master Table 50% Split (Regular & Slum)', () => {
    test('Computes 50/50 Regular & Slum eligibility for Gunthewari 12-15m and rejects excess Proposed Regular TDR', () => {
      const m12 = calculateAreaMetrics({ plot_area_sqm: 1000, road_width_m: 12, is_gunthewari: true }, []);
      expect(m12.totalTdrFactor).toBe(0.325);
      expect(m12.eligibleTdrFactor).toBe(0.325);
      expect(m12.eligibleRegularTdrFactor).toBe(0.1625);
      expect(m12.eligibleSlumTdrFactor).toBe(0.1625);

      const okProp = validateAreaStatementInputs({
        plot_area_sqm: 1000,
        road_width_m: 12,
        is_gunthewari: true,
        proposed_regular_tdr_factor: 0.1625,
        proposed_slum_tdr_factor: 0.1625
      }, []);
      expect(okProp.valid).toBe(true);

      const badReg = validateAreaStatementInputs({
        plot_area_sqm: 1000,
        road_width_m: 12,
        is_gunthewari: true,
        proposed_regular_tdr_factor: 0.20,
        proposed_slum_tdr_factor: 0.10
      }, []);
      expect(badReg.valid).toBe(false);
    });
  });

  describe('4, 5, 6. Financial Viability: Plot Rate, Infra 2×Slab, Additional Expenses Defaults, Consultants 2.5%, Cost A/B Defaults', () => {
    test('Applies Excel defaults, Cost A/B defaults, Cost of Plot = Plot Area × Rate, Infra = 2 × 1-Slab P-Line × Rate, and Consultants Fees = 2.5% of Construction', () => {
      expect(DEFAULT_ESTIMATED_COST_A_RATE).toBe(15000);
      expect(DEFAULT_ESTIMATED_COST_B_RATE).toBe(26620);
      expect(DEFAULT_CONSULTANTS_FEE_PCT).toBe(0.025);
      expect(DEFAULT_ADDITIONAL_EXPENSES).toEqual({
        minor_expenses: null,
        bpms_staff_charges: 10000,
        airport_noc: 15000,
        fire_noc: 300000,
        entertainment_charges: 350000,
        extra_stamp_duty: null,
        advocate_fees: null
      });

      const areaMetrics = calculateAreaMetrics(
        { plot_area_sqm: 1000, dp_deductions_sqm: 0, basic_fsi_factor: 1.1 },
        [
          { id: 1, floor_name: '1st Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 2 },
          { id: 2, floor_name: '2nd Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 2 }
        ]
      );

      // Total P-Line = 1760 (1100 * 1.6), 2 habitable floors => singleSlabPlineSqm = 880
      expect(areaMetrics.singleSlabPlineSqm).toBeCloseTo(880, 2);

      const fm = calculateFinancialMetrics(
        {
          rr_rate_per_sqm: 20000,
          cost_of_plot_rate_per_sqm: 50000,
          is_cost_of_plot_included: true,
          cost_of_construction_rate: 18000,
          infrastructure_rate_per_sqm: 2500
        },
        [],
        [],
        areaMetrics
      );

      expect(fm.estimatedCostARate).toBe(15000);
      expect(fm.estimatedCostBRate).toBe(26620);
      expect(fm.estimatedCostA).toBeCloseTo(areaMetrics.totalProposedPlineSqm * 15000, 2);
      expect(fm.estimatedCostB).toBeCloseTo(areaMetrics.totalProposedPlineSqm * 26620, 2);

      // Cost of Plot = 1000 * 50000 = 50,000,000
      expect(fm.costOfPlotH).toBe(50000000);
      expect(fm.costOfPlotH_details.rate_per_sqm).toBe(50000);

      // Cost of Construction = 1760 * 18000 = 31,680,000
      expect(fm.costOfConstructionD).toBe(31680000);

      // Infrastructure = 2 * 880 * 2500 = 4,400,000
      expect(fm.costOfInfrastructure).toBe(4400000);
      expect(fm.costOfInfrastructure_details.single_slab_pline_sqm).toBeCloseTo(880, 2);

      // Consultants Fees = 2.5% of 31,680,000 = 792,000
      expect(fm.consultantsFees).toBe(792000);

      // Section C = 0 (minor blank) + 10000 + 15000 + 300000 + 350000 + 792000 + 0 (extra stamp blank) = 1,467,000
      expect(fm.additionalExpensesDetails.minor_expenses).toBeNull();
      expect(fm.additionalExpensesDetails.extra_stamp_duty).toBeNull();
      expect(fm.totalExpensesC).toBe(1467000);
    });

    test('Preserves explicit zero in Minor Expenses & Extra Stamp Duty and tracks Consultants Fees override + basis drift', () => {
      const areaMetrics = calculateAreaMetrics(
        { plot_area_sqm: 500, basic_fsi_factor: 1.1 },
        [{ id: 1, floor_name: '1st Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 2 }]
      );

      const fm = calculateFinancialMetrics(
        {
          cost_of_construction_rate: 20000,
          minor_expenses: 0,
          extra_stamp_duty: 0,
          estimated_cost_a_rate: 16000,
          estimated_cost_b_rate: 28000,
          overrides: {
            consultants_fees: { override_val: 500000, calculated_basis_val: 350000 }
          }
        },
        [],
        [],
        areaMetrics
      );

      expect(fm.estimatedCostARate).toBe(16000);
      expect(fm.estimatedCostBRate).toBe(28000);
      expect(fm.additionalExpensesDetails.minor_expenses).toBe(0);
      expect(fm.additionalExpensesDetails.extra_stamp_duty).toBe(0);
      expect(fm.consultantsFees).toBe(500000);
      expect(fm.consultantsFees_details.has_override).toBe(true);
      expect(fm.consultantsFees_details.has_basis_drift).toBe(true);
    });
  });

  describe('7. End-to-End API Persistence, Overrides & Excel/PDF Exports', () => {
    test('Persists lobby_area_pct, Gunthewari Slum-only TDR, Ground Stilt Parking, Plot Rate, Infra Rate, Blank Expenses, and exports cleanly', async () => {
      const initRes = await request(app)
        .get(`/api/projects/${testProjectId}/feasibility`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(initRes.status).toBe(200);
      expect(Number(initRes.body.financial.estimated_cost_a_rate)).toBe(15000);
      expect(Number(initRes.body.financial.estimated_cost_b_rate)).toBe(26620);
      expect(Number(initRes.body.financial.bpms_staff_charges)).toBe(10000);
      expect(Number(initRes.body.financial.airport_noc)).toBe(15000);
      expect(Number(initRes.body.financial.fire_noc)).toBe(300000);
      expect(Number(initRes.body.financial.entertainment_charges)).toBe(350000);
      expect(initRes.body.financial.minor_expenses).toBeNull();
      expect(initRes.body.financial.extra_stamp_duty).toBeNull();

      // Update Area Statement: Gunthewari 12m Slum-only TDR, lobby_area_pct = 18
      const areaRes = await request(app)
        .put(`/api/projects/${testProjectId}/feasibility/area`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          plot_area_sqm: 1000,
          road_width_m: 12,
          is_gunthewari: true,
          proposed_regular_tdr_factor: 0,
          proposed_slum_tdr_factor: 0.15,
          lobby_area_pct: 18
        });
      expect(areaRes.status).toBe(200);
      expect(areaRes.body.areaMetrics.lobbyAreaPct).toBe(18);
      expect(areaRes.body.areaMetrics.eligibleRegularTdrFactor).toBe(0.1625);
      expect(areaRes.body.areaMetrics.eligibleSlumTdrFactor).toBe(0.1625);

      // Add Ground Stilt Parking + 1st Floor Residential
      const fGround = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/area/floors`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ floor_name: 'Ground Floor (Stilt Parking)', floor_type: 'parking', usage_type: 'parking', height_meters: 3.5 });
      expect(fGround.status).toBe(201);

      const f1 = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/area/floors`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ floor_name: '1st Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.0, no_of_units: 2 });
      expect(f1.status).toBe(201);

      // Update Financial Viability: Plot Rate, Infra Rate, Construction Rate
      const finRes = await request(app)
        .put(`/api/projects/${testProjectId}/feasibility/financial`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          rr_rate_per_sqm: 20000,
          cost_of_plot_rate_per_sqm: 40000,
          cost_of_construction_rate: 18000,
          infrastructure_rate_per_sqm: 2000,
          minor_expenses: 0,
          extra_stamp_duty: null
        });
      expect(finRes.status).toBe(200);
      expect(finRes.body.financialMetrics.costOfPlotH).toBe(40000000);
      expect(finRes.body.financialMetrics.costOfInfrastructure).toBeGreaterThan(0);
      expect(finRes.body.financialMetrics.consultantsFees).toBeCloseTo(
        finRes.body.financialMetrics.costOfConstructionD * 0.025,
        2
      );
      expect(finRes.body.financialMetrics.additionalExpensesDetails.minor_expenses).toBe(0);
      expect(finRes.body.financialMetrics.additionalExpensesDetails.extra_stamp_duty).toBeNull();

      // Verify Excel & PDF generation
      const finalGet = await request(app)
        .get(`/api/projects/${testProjectId}/feasibility`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(finalGet.status).toBe(200);

      const excelBuf = await generateFeasibilityExcelBuffer({
        project: { name: 'DS16 Corrections P2 Project' },
        statement: finalGet.body.statement,
        floors: finalGet.body.floors,
        areaMetrics: finalGet.body.areaMetrics,
        financial: finalGet.body.financial,
        financialMetrics: finalGet.body.financialMetrics
      });
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(excelBuf);
      const areaWs = wb.getWorksheet('Area (SQ M)');
      expect(areaWs).toBeTruthy();
      expect(areaWs.getCell('C12').value).toContain('Eligible Regular TDR factor (0.1625)');
      expect(areaWs.getCell('C13').value).toContain('Eligible Slum TDR factor (0.1625)');

      const pdfBuf = await generateFeasibilityPdfBuffer({
        project: { name: 'DS16 Corrections P2 Project' },
        statement: finalGet.body.statement,
        floors: finalGet.body.floors,
        areaMetrics: finalGet.body.areaMetrics,
        financial: finalGet.body.financial,
        financialMetrics: finalGet.body.financialMetrics
      });
      expect(Buffer.isBuffer(pdfBuf)).toBe(true);
      expect(pdfBuf.length).toBeGreaterThan(1000);
    });
  });

  describe('8. Restored Statutory Charges (Rain Water Harvesting & Amalgamation) & Receipts Terminology', () => {
    test('Engine includes RAIN_WATER_HARVESTING (blank/0) & AMALGAMATION (Plot Area × 0 default, never forced to 200) and computes totals accurately', () => {
      const areaMetrics = calculateAreaMetrics({ plot_area_sqm: 1000, basic_fsi_factor: 1.1 }, []);
      const fmDefault = calculateFinancialMetrics({ rr_rate_per_sqm: 10000 }, [], [], areaMetrics);

      const rwhDef = fmDefault.evaluatedStatutoryCharges.find((c) => c.charge_code === 'RAIN_WATER_HARVESTING');
      const amalgDef = fmDefault.evaluatedStatutoryCharges.find((c) => c.charge_code === 'AMALGAMATION');
      expect(rwhDef).toBeTruthy();
      expect(rwhDef.amount).toBeNull();
      expect(rwhDef.effective_amount).toBe(0);
      expect(amalgDef).toBeTruthy();
      expect(amalgDef.rate_multiplier).toBe(0);
      expect(amalgDef.calculated_amount).toBe(0);
      expect(amalgDef.effective_amount).toBe(0);

      // Explicit manual RWH (including explicit 0) and Amalgamation rate_multiplier = 200
      const customCharges = [
        { id: 1, charge_code: 'RAIN_WATER_HARVESTING', charge_name: 'RAIN WATER HARVESTING CHARGES', is_manual: true, amount: 75000, is_enabled: true },
        { id: 2, charge_code: 'AMALGAMATION', charge_name: 'AMALGAMATION CHARGES', calculation_basis: 'plot_area_rate_per_sqm', rate_multiplier: 200, is_enabled: true }
      ];
      const fmConfigured = calculateFinancialMetrics({ rr_rate_per_sqm: 10000 }, customCharges, [], areaMetrics);
      expect(fmConfigured.totalStatutoryDemandA).toBe(75000 + 200000);
      expect(fmConfigured.totalProjectCost).toBeGreaterThanOrEqual(275000);

      // Explicit 0 for RWH is preserved
      const fmZero = calculateFinancialMetrics(
        { rr_rate_per_sqm: 10000 },
        [{ id: 1, charge_code: 'RAIN_WATER_HARVESTING', charge_name: 'RAIN WATER HARVESTING CHARGES', is_manual: true, amount: 0, is_enabled: true }],
        [],
        areaMetrics
      );
      expect(fmZero.evaluatedStatutoryCharges[0].amount).toBe(0);
      expect(fmZero.evaluatedStatutoryCharges[0].effective_amount).toBe(0);
    });

    test('API persists Rain Water Harvesting amount, Amalgamation rate_multiplier, and Excel/PDF exports include both rows & corrected Receipts labels', async () => {
      const getRes = await request(app)
        .get(`/api/projects/${testProjectId}/feasibility`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(getRes.status).toBe(200);

      const rwh = getRes.body.financialMetrics.evaluatedStatutoryCharges.find((c) => c.charge_code === 'RAIN_WATER_HARVESTING');
      const amalg = getRes.body.financialMetrics.evaluatedStatutoryCharges.find((c) => c.charge_code === 'AMALGAMATION');
      expect(rwh).toBeTruthy();
      expect(amalg).toBeTruthy();
      expect(rwh.amount).toBeNull();
      expect(Number(amalg.rate_multiplier)).toBe(0);

      // Update RWH to 45000 and Amalgamation rate to 150
      const patchRwh = await request(app)
        .patch(`/api/projects/${testProjectId}/feasibility/statutory/${rwh.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ amount: 45000 });
      expect(patchRwh.status).toBe(200);

      const patchAmalg = await request(app)
        .patch(`/api/projects/${testProjectId}/feasibility/statutory/${amalg.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ rate_multiplier: 150 });
      expect(patchAmalg.status).toBe(200);

      // Reload & verify persistence
      const reloadRes = await request(app)
        .get(`/api/projects/${testProjectId}/feasibility`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(reloadRes.status).toBe(200);
      const rwhAfter = reloadRes.body.financialMetrics.evaluatedStatutoryCharges.find((c) => c.charge_code === 'RAIN_WATER_HARVESTING');
      const amalgAfter = reloadRes.body.financialMetrics.evaluatedStatutoryCharges.find((c) => c.charge_code === 'AMALGAMATION');
      expect(Number(rwhAfter.effective_amount)).toBe(45000);
      expect(Number(amalgAfter.rate_multiplier)).toBe(150);
      expect(Number(amalgAfter.effective_amount)).toBeCloseTo(reloadRes.body.areaMetrics.plotAreaSqm * 150, 2);

      // Excel & PDF export verification
      const excelBuf = await generateFeasibilityExcelBuffer({
        project: { name: 'DS16 Corrections P2 Project' },
        statement: reloadRes.body.statement,
        floors: reloadRes.body.floors,
        areaMetrics: reloadRes.body.areaMetrics,
        financial: reloadRes.body.financial,
        statutoryCharges: reloadRes.body.financialMetrics.evaluatedStatutoryCharges,
        financialMetrics: reloadRes.body.financialMetrics
      });
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(excelBuf);
      const finWs = wb.getWorksheet('FINANCIAL VIABILITY');
      expect(finWs).toBeTruthy();

      const sheetText = [];
      finWs.eachRow((row) => {
        row.eachCell((cell) => {
          if (cell.value !== null && cell.value !== undefined) {
            sheetText.push(String(cell.value));
          }
        });
      });
      const joined = sheetText.join(' | ');
      expect(joined).toContain('RAIN WATER HARVESTING CHARGES');
      expect(joined).toContain('AMALGAMATION CHARGES');
      expect(joined).toContain('Total Receipts');
      expect(joined).not.toContain('Total Developer Receipts');
      expect(joined).not.toContain('Receipts (Developer)');

      const pdfBuf = await generateFeasibilityPdfBuffer({
        project: { name: 'DS16 Corrections P2 Project' },
        statement: reloadRes.body.statement,
        floors: reloadRes.body.floors,
        areaMetrics: reloadRes.body.areaMetrics,
        financial: reloadRes.body.financial,
        statutoryCharges: reloadRes.body.financialMetrics.evaluatedStatutoryCharges,
        financialMetrics: reloadRes.body.financialMetrics
      });
      expect(Buffer.isBuffer(pdfBuf)).toBe(true);
      expect(pdfBuf.length).toBeGreaterThan(1000);
    });
  });
});
