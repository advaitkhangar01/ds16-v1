const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const {
  SQM_TO_SQFT,
  calculateAreaMetrics,
  calculateFinancialMetrics
} = require('../services/feasibilityEngine');

const fixture = JSON.parse(
  fs.readFileSync(
    path.resolve(__dirname, 'fixtures', 'excel-formula-parity', 'asolkar_complete_parity.json'),
    'utf8'
  )
);

describe('Phase 17: Complete Excel Formula Parity Suite (Sample Financial Viability Asolkar Sir.xlsx)', () => {
  let adminToken;
  let testProjectId;

  const baseStatement = {
    plot_area_sqm: 270,
    city_survey_area_sqm: 270,
    site_area_sqm: 270,
    dp_deductions_sqm: 0,
    plot_classification: 'nmc',
    road_width_category: '12_15',
    proposed_paid_fsi_factor: 0.5,
    proposed_tdr_factor: 0.545,
    building_use: 'Residential',
    ancillary_residential_pct: 0.60,
    ancillary_commercial_pct: 0.80,
    existing_builtup_area_sqm: 0,
    dividing_factor: 1.6,
    recon_tdr_factor: 0.3
  };

  beforeAll(async () => {
    const { rows: [u] } = await pool.query(
      `SELECT id FROM users WHERE role = 'admin' AND is_active = TRUE LIMIT 1`
    );
    adminToken = signToken(u.id);
    const { rows: [c] } = await pool.query('SELECT id FROM clients LIMIT 1');
    const { rows: [p] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ($3, $1, 'Residential', 'Planning', $2, 'Parity Client', 2906.28)
       RETURNING id`,
      [c.id, u.id, `Excel Formula Parity Project ${Date.now()}`]
    );
    testProjectId = p.id;
  });

  afterAll(async () => {
    if (testProjectId) {
      await pool.query('DELETE FROM projects WHERE id = $1', [testProjectId]);
    }
    await pool.end();
  });

  test('1. Area Statement (SQ M) & Cross-sheet (SQ ft) match Excel 100%', () => {
    const area = calculateAreaMetrics(baseStatement, []);
    const m = fixture.area_sqm;
    const ft = fixture.area_sqft;

    expect(area.plotableAreaSqm).toBeCloseTo(m.E10.excel_value, 4);
    expect(area.permissibleFsiSqm).toBeCloseTo(m.E11.excel_value, 4);
    expect(area.permissiblePaidFsiSqm).toBeCloseTo(m.E12.excel_value, 4);
    expect(area.permissibleTdrSqm).toBeCloseTo(m.E13.excel_value, 4);
    expect(area.permissibleTotalBuiltupSqm).toBeCloseTo(m.E14.excel_value, 4);
    expect(area.permissibleTotalFsi).toBeCloseTo(m.E15.excel_value, 4);
    expect(area.permissibleResidentialAncillarySqm).toBeCloseTo(m.E17.excel_value, 4);
    expect(area.permissiblePlineTotalSqm).toBeCloseTo(m.E18.excel_value, 4);

    expect(area.proposedBasicFsiSqm).toBeCloseTo(m.F11.excel_value, 4);
    expect(area.proposedPaidFsiSqm).toBeCloseTo(m.F12.excel_value, 4);
    expect(area.proposedTdrSqm).toBeCloseTo(m.F13.excel_value, 4);
    expect(area.proposedTotalBuiltupSqm).toBeCloseTo(m.F14.excel_value, 4);
    expect(area.proposedTotalFsi).toBeCloseTo(m.F15.excel_value, 4);
    expect(area.proposedResidentialAncillarySqm).toBeCloseTo(m.F17.excel_value, 4);
    expect(area.table1ProposedPlineTotalSqm).toBeCloseTo(m.F18.excel_value, 2);

    expect(area.plotableAreaSqm * SQM_TO_SQFT).toBeCloseTo(ft.E10.excel_value, 3);
    expect(area.permissibleFsiSqm * SQM_TO_SQFT).toBeCloseTo(ft.E11.excel_value, 3);
    expect(area.permissiblePaidFsiSqm * SQM_TO_SQFT).toBeCloseTo(ft.E12.excel_value, 3);
    expect(area.permissibleTdrSqm * SQM_TO_SQFT).toBeCloseTo(ft.E13.excel_value, 3);
    expect(area.permissibleTotalBuiltupSqm * SQM_TO_SQFT).toBeCloseTo(ft.E14.excel_value, 3);
    expect(area.permissibleResidentialAncillarySqm * SQM_TO_SQFT).toBeCloseTo(ft.E17.excel_value, 3);
    expect(area.permissiblePlineTotalSqm * SQM_TO_SQFT).toBeCloseTo(ft.E18.excel_value, 3);
    expect(area.table1ProposedPlineTotalExactSqm * SQM_TO_SQFT).toBeCloseTo(ft.F18.excel_value, 3);
  });

  test('2. Floor Scenarios 1, 2, 3, Area Balance, Dividing Factor (1.6) & Paid FSI Required match Excel', () => {
    // Scenario 1 (Rows 23-30: GF 19.642, 7 upper floors @ 135.863)
    const sc1Floors = [
      { id: 1, floor_name: 'Ground Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 0, pline_area_sqm: 19.642, is_pline_overridden: true, lobby_area_sqm: 19.642, is_lobby_overridden: true, is_active: true },
      ...Array.from({ length: 7 }, (_, i) => ({
        id: i + 2, floor_name: `Floor ${i + 1}`, floor_type: 'habitable', usage_type: 'Residential', height_meters: 2.85, pline_area_sqm: 135.863, is_pline_overridden: true, lobby_area_sqm: 19.64, is_lobby_overridden: true, is_active: true
      }))
    ];
    const sc1 = calculateAreaMetrics(baseStatement, sc1Floors);
    expect(sc1.totalProposedPlineSqm).toBeCloseTo(fixture.area_sqm.F32.excel_value, 2);
    expect(sc1.reconciliations.proposed_after_existing_sqm).toBeCloseTo(fixture.area_sqm.F34.excel_value, 3);
    expect(sc1.reconciliations.dividing_result_sqm).toBeCloseTo(fixture.area_sqm.F35.excel_value, 3);
    expect(sc1.reconciliations.ancillary_reconciliation_sqm).toBeCloseTo(fixture.area_sqm.F36.excel_value, 3);
    expect(sc1.reconciliations.basic_fsi_recon_sqm).toBeCloseTo(fixture.area_sqm.F37.excel_value, 3);
    expect(sc1.reconciliations.tdr_recon_sqm).toBeCloseTo(fixture.area_sqm.F38.excel_value, 3);
    expect(sc1.reconciliations.paid_fsi_required_sqm).toBeCloseTo(fixture.area_sqm.F39.excel_value, 3);
    expect(sc1.reconciliations.margin_m).toBeCloseTo(fixture.area_sqm.E41.excel_value, 2);

    // Scenario 2 (Rows 49-56: GF 19.642, 6 upper floors @ 148.5)
    const sc2Floors = [
      { id: 1, floor_name: 'Ground Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 0, pline_area_sqm: 19.642, is_pline_overridden: true, lobby_area_sqm: 19.642, is_lobby_overridden: true, is_active: true },
      ...Array.from({ length: 6 }, (_, i) => ({
        id: i + 2, floor_name: `Floor ${i + 1}`, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.3, pline_area_sqm: 148.5, is_pline_overridden: true, lobby_area_sqm: 19.65, is_lobby_overridden: true, is_active: true
      }))
    ];
    const sc2 = calculateAreaMetrics(baseStatement, sc2Floors);
    expect(sc2.totalProposedPlineSqm).toBeCloseTo(fixture.area_sqm.F58.excel_value, 2);
    expect(sc2.areaBalanceSqm).toBeCloseTo(fixture.area_sqm.E60.excel_value, 2);
    expect(sc2.reconciliations.margin_m).toBeCloseTo(fixture.area_sqm.E61.excel_value, 2);

    // Scenario 3 (Rows 67-74: GF 0, 6 alternating floors 151.0175 / 135.49)
    const sc3Floors = [
      { id: 1, floor_name: 'Ground Floor', floor_type: 'parking', height_meters: 0, pline_area_sqm: 0, is_active: true },
      ...[151.0175, 135.49, 151.0175, 135.49, 151.0175, 135.49].map((p, i) => ({
        id: i + 2, floor_name: `Floor ${i + 1}`, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.3, pline_area_sqm: p, is_pline_overridden: true, lobby_area_sqm: 19.65, is_lobby_overridden: true, is_active: true
      }))
    ];
    const sc3 = calculateAreaMetrics(baseStatement, sc3Floors);
    expect(sc3.totalProposedPlineSqm).toBeCloseTo(fixture.area_sqm.F76.excel_value, 2);
    expect(sc3.areaBalanceSqm).toBeCloseTo(fixture.area_sqm.E78.excel_value, 2);
    expect(sc3.reconciliations.margin_m).toBeCloseTo(fixture.area_sqm.E79.excel_value, 2);
  });

  test('3. Financial Viability, Salable Units (Rows 50-52) & Corrected Receipts Aggregation match Excel', () => {
    const area = calculateAreaMetrics(baseStatement, []);
    const fv = fixture.financial;

    const salableUnits = [
      { id: 1, unit_name: 'RESIDENTIAL UNITS 01 (R50)', carpet_area_sqm: 151.0175 + 135.49, loading_mode: 'fixed_sqft', super_buildup_loading_sqft: 300, unit_count: 3, rate_per_sqft: 6000 },
      { id: 2, unit_name: 'RESIDENTIAL UNITS 01 (R51)', carpet_area_sqm: 135.49 + 151.0175, loading_mode: 'fixed_sqft', super_buildup_loading_sqft: 300, unit_count: 3, rate_per_sqft: 6000 },
      { id: 3, unit_name: 'RESIDENTIAL UNITS 01 (R52)', carpet_area_sqm: 151.0175 + 135.49, loading_mode: 'fixed_sqft', super_buildup_loading_sqft: 300, unit_count: 3, rate_per_sqft: 6000 }
    ];

    const fin = calculateFinancialMetrics({
      rr_rate_per_sqm: 24340,
      estimated_cost_a_rate: 15000,
      estimated_cost_b_rate: 26620,
      parking_area_sqm: 225,
      cost_of_construction_rate: 20000,
      cost_of_plot_rate_per_sqm: 50000,
      is_cost_of_plot_included: true,
      rent_tenements: 3,
      rent_per_tenement_per_month: 15000,
      rent_months: 24,
      stacked_parking_slots: 10,
      stacked_parking_cost_per_slot: 200000,
      bpms_staff_charges: 100000,
      airport_noc: 25000,
      fire_noc: 500000,
      entertainment_charges: 300000,
      extra_stamp_duty: 0,
      consultants_fee_pct: 0
    }, [], salableUnits, area);

    expect(fin.estimatedCostA).toBeCloseTo(fv.G8.excel_value, 2);
    expect(fin.estimatedCostB).toBeCloseTo(fv.G9.excel_value, 2);
    expect(fin.costOfTdrB).toBeCloseTo(fv.J27.excel_value, 2);
    expect(fin.totalExpensesC).toBeCloseTo(fv.J35.excel_value, 2);
    expect(fin.costOfPlotH).toBeCloseTo(fv.J36.excel_value, 2);
    expect(fin.costOfConstructionD).toBeCloseTo(fv.J37.excel_value, 2);
    expect(fin.rentCostF).toBeCloseTo(fv.G41.excel_value, 2);
    expect(fin.stackedParkingCostG).toBeCloseTo(fv.G42.excel_value, 2);

    // Each of Rows 50-52 matches Excel I50 (60,911,401.14)
    for (const u of fin.evaluatedSalableUnits) {
      expect(u.unit_price).toBeCloseTo(fv.H50.excel_value, 2);
      expect(u.total_amount).toBeCloseTo(fv.I50.excel_value, 2);
    }

    // DS16 intentionally aggregates all 3 rows (3 * 60,911,401.14 = 182,734,203.42), correcting Excel I53=SUM(I50:J50)
    expect(fin.totalReceipts).toBeCloseTo(fv.I50.excel_value * 3, 2);
    expect(fin.netProfit).toBeCloseTo(fin.totalReceipts - fin.totalProjectCost, 2);
    expect(fin.roiPct).toBeNull();
  });

  test('4. Save and reload persistence via API produces identical calculations', async () => {
    await request(app)
      .get(`/api/projects/${testProjectId}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);

    const putArea = await request(app)
      .put(`/api/projects/${testProjectId}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ...baseStatement,
        proposed_regular_tdr_factor: 0.2725,
        proposed_slum_tdr_factor: 0.2725
      });
    expect(putArea.status).toBe(200);

    const putFin = await request(app)
      .put(`/api/projects/${testProjectId}/feasibility/financial`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rr_rate_per_sqm: 24340,
        cost_of_construction_rate: 20000,
        cost_of_plot_rate_per_sqm: 50000,
        is_cost_of_plot_included: true
      });
    expect(putFin.status).toBe(200);

    const reload = await request(app)
      .get(`/api/projects/${testProjectId}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reload.status).toBe(200);

    expect(reload.body.areaMetrics.permissiblePlineTotalSqm).toBeCloseTo(972, 2);
    expect(reload.body.areaMetrics.proposedPlineTotalSqm).toBeCloseTo(926.64, 2);
    expect(reload.body.financialMetrics.estimatedCostA).toBeCloseTo(fixture.financial.G8.excel_value, 2);
    expect(reload.body.financialMetrics.estimatedCostB).toBeCloseTo(fixture.financial.G9.excel_value, 2);
    expect(reload.body.financialMetrics.costOfTdrB).toBeCloseTo(fixture.financial.J27.excel_value, 2);
    expect(reload.body.financialMetrics.costOfPlotH).toBeCloseTo(fixture.financial.J36.excel_value, 2);
    expect(reload.body.financialMetrics.costOfConstructionD).toBeCloseTo(fixture.financial.J37.excel_value, 2);
  });
});
