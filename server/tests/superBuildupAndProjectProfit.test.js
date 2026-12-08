const request = require('supertest');
const ExcelJS = require('exceljs');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const {
  SQM_TO_SQFT,
  calculateAreaMetrics,
  calculateFinancialMetrics
} = require('../services/feasibilityEngine');
const { generateFeasibilityExcelBuffer } = require('../services/feasibilityExportService');
const { buildFeasibilityReportModel } = require('../services/feasibilityReportModel');

function makeToken(user) {
  return signToken(user.id);
}

/**
 * Isolated test fixture derived directly from:
 * `( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx`
 * - Plot Area: 532.2743 sq m (AREA BASIC (SQ M)!E7)
 * - FSI: 1.1 Basic + 0.5 Paid + 0.2 TDR = 1.8 (FINANCIAL VIABILITY!D4:G4)
 * - Ancillary Residential: 60% (FINANCIAL VIABILITY!I4)
 * - RR Rate: 10500, Cost A: 15000, Cost B: 26620
 * - Salable Units (FINANCIAL VIABILITY!C52:G57):
 *   6 rows, each with Super B/Up Area = Area (Sq ft) * 1.25 (=D*0.25+D)
 */
const AKSHAY_SALABLE_UNITS_FIXTURE = [
  { unit_name: 'RESIDENTIAL UNITS 101', carpet_area_sqm: 75.469, unit_count: 5, rate_per_sqft: 4800, loading_mode: 'percentage', loading_pct: 25 },
  { unit_name: 'RESIDENTIAL UNITS 102', carpet_area_sqm: 69.6251, unit_count: 5, rate_per_sqft: 4800, loading_mode: 'percentage', loading_pct: 25 },
  { unit_name: 'RESIDENTIAL UNITS 103', carpet_area_sqm: 80.8638, unit_count: 5, rate_per_sqft: 4800, loading_mode: 'percentage', loading_pct: 25 },
  { unit_name: 'RESIDENTIAL UNITS 104', carpet_area_sqm: 75.5446, unit_count: 5, rate_per_sqft: 4800, loading_mode: 'percentage', loading_pct: 25 },
  { unit_name: 'RESIDENTIAL UNITS 105', carpet_area_sqm: 52, unit_count: 1, rate_per_sqft: 4800, loading_mode: 'percentage', loading_pct: 25 },
  { unit_name: 'RESIDENTIAL UNITS 106', carpet_area_sqm: 50, unit_count: 1, rate_per_sqft: 4800, loading_mode: 'percentage', loading_pct: 25 }
];

describe('DS16 Targeted Correction: Super B/Up Area & Project Profit (Akshay Gulhane)', () => {
  let adminUser;
  let adminToken;
  let testProjectId;

  beforeAll(async () => {
    const { rows: [u] } = await pool.query(
      `SELECT id, name, role, username FROM users WHERE role = 'admin' AND is_active = TRUE LIMIT 1`
    );
    adminUser = u;
    adminToken = makeToken(adminUser);

    const { rows: [c] } = await pool.query(`SELECT id FROM clients LIMIT 1`);
    const plotSqft = (532.2743 * SQM_TO_SQFT).toFixed(2);
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_name, client_id, type, location, area_sq_ft, status, created_by)
       VALUES ('Test Akshay Gulhane Fixture', 'Akshay Gulhane', $2, 'Residential', 'Dabha, Nagpur', $3, 'in_progress', $1)
       RETURNING id`,
      [adminUser.id, c.id, plotSqft]
    );
    testProjectId = proj.id;
  });

  afterAll(async () => {
    if (testProjectId) {
      await pool.query('DELETE FROM projects WHERE id = $1', [testProjectId]);
    }
  });

  test('1. Engine computes exact Area (Sq ft), Super B/Up Area (25% loading), Unit Price, Amount, Total Receipts & Project Profit', () => {
    const statement = {
      plot_area_sqm: 532.2743,
      dp_deductions_sqm: 0,
      basic_fsi_factor: 1.1,
      paid_fsi_factor: 0.5,
      proposed_paid_fsi_factor: 0.5,
      total_tdr_factor: 0.2,
      regular_tdr_factor: 0.1,
      slum_tdr_factor: 0.1,
      proposed_regular_tdr_factor: 0.1,
      proposed_slum_tdr_factor: 0.1,
      building_use: 'Residential',
      ancillary_residential_pct: 60,
      ancillary_commercial_pct: 80
    };
    const floors = [
      { id: 1, floor_key: 'ground_floor', floor_name: 'Ground Floor', floor_type: 'parking', height_meters: 0, pline_area_sqm: 0, no_of_units: 0, usage_type: 'Parking', is_pline_overridden: false, is_active: true },
      { id: 2, floor_key: 'floor_1', floor_name: '1st Floor', floor_type: 'habitable', height_meters: 3, pline_area_sqm: 284.8916, no_of_units: 4, usage_type: 'Residential', is_pline_overridden: true, is_active: true },
      { id: 3, floor_key: 'floor_2', floor_name: '2nd Floor', floor_type: 'habitable', height_meters: 3, pline_area_sqm: 284.8916, no_of_units: 4, usage_type: 'Residential', is_pline_overridden: true, is_active: true },
      { id: 4, floor_key: 'floor_3', floor_name: '3rd Floor', floor_type: 'habitable', height_meters: 3, pline_area_sqm: 284.8916, no_of_units: 4, usage_type: 'Residential', is_pline_overridden: true, is_active: true },
      { id: 5, floor_key: 'floor_4', floor_name: '4th Floor', floor_type: 'habitable', height_meters: 3, pline_area_sqm: 284.8916, no_of_units: 4, usage_type: 'Residential', is_pline_overridden: true, is_active: true },
      { id: 6, floor_key: 'floor_5', floor_name: '5th Floor', floor_type: 'habitable', height_meters: 3, pline_area_sqm: 284.8916, no_of_units: 4, usage_type: 'Residential', is_pline_overridden: true, is_active: true },
      { id: 7, floor_key: 'floor_6', floor_name: '6th Floor', floor_type: 'habitable', height_meters: 3, pline_area_sqm: 106.5401, no_of_units: 2, usage_type: 'Residential', is_pline_overridden: true, is_active: true },
      { id: 8, floor_key: 'terrace', floor_name: 'Terrace Floor', floor_type: 'terrace', height_meters: 0, pline_area_sqm: 0, no_of_units: 0, usage_type: null, is_pline_overridden: false, is_active: true }
    ];
    const areaMetrics = calculateAreaMetrics(statement, floors);

    const financial = {
      rr_rate_per_sqm: 10500,
      estimated_cost_a_rate: 15000,
      estimated_cost_b_rate: 26620,
      tdr_purchase_factor: 0.65,
      is_cost_of_plot_included: true,
      cost_of_plot_rate_per_sqm: 3500 * SQM_TO_SQFT,
      cost_of_construction_rate: 2000 * SQM_TO_SQFT,
      infrastructure_rate_per_sqm: 2000 * SQM_TO_SQFT,
      consultants_fee_pct: 2.5,
      bpms_staff_charges: 10000,
      airport_noc: 15000,
      fire_noc: 300000,
      entertainment_charges: 350000,
      stacked_parking_slots: 7,
      stacked_parking_cost_per_slot: 300000
    };

    const statutoryCharges = [
      { id: 1, charge_code: 'PLAN_REGISTRATION', is_enabled: true },
      { id: 2, charge_code: 'SECURITY_DEPOSIT', is_enabled: true },
      { id: 3, charge_code: 'STACKING_CHARGES', is_enabled: true },
      { id: 4, charge_code: 'ANCILLARY_CHARGES', rr_percentage: 10, is_enabled: true },
      { id: 5, charge_code: 'SEWER_CONNECTION', is_enabled: true },
      { id: 6, charge_code: 'DEVELOPMENT_CHARGES', rr_percentage: 2, is_enabled: true },
      { id: 7, charge_code: 'PREMIUM_FSI', rr_percentage: 35, is_enabled: true },
      { id: 8, charge_code: 'TREE_PLANTATION', is_enabled: true },
      { id: 9, charge_code: 'HERITAGE_FUND', is_enabled: true },
      { id: 10, charge_code: 'LABOUR_WELFARE_CESS', is_enabled: true },
      { id: 11, charge_code: 'TDR_LOADING_CHARGES', rr_percentage: 3, is_enabled: true },
      { id: 12, charge_code: 'LABOUR_WELFARE_PARKING', is_manual: true, amount: 59895, is_enabled: true },
      { id: 13, charge_code: 'RAIN_WATER_HARVESTING', is_manual: true, amount: 0, is_enabled: true },
      { id: 14, charge_code: 'AMALGAMATION', rate_multiplier: 0, is_enabled: true }
    ];

    const salableUnits = AKSHAY_SALABLE_UNITS_FIXTURE.map((u, idx) => ({
      id: idx + 1,
      building_use: 'Residential',
      landowner_unit_count: 0,
      ...u
    }));

    const fm = calculateFinancialMetrics(financial, statutoryCharges, salableUnits, areaMetrics);

    expect(fm.evaluatedSalableUnits).toHaveLength(6);

    const expectedRows = [
      { carpetSqft: 812.34, superSqft: 1015.43, units: 5, rate: 4800, unitPrice: 4874064, amount: 24370320 },
      { carpetSqft: 749.44, superSqft: 936.80, units: 5, rate: 4800, unitPrice: 4496640, amount: 22483200 },
      { carpetSqft: 870.41, superSqft: 1088.01, units: 5, rate: 4800, unitPrice: 5222448, amount: 26112240 },
      { carpetSqft: 813.16, superSqft: 1016.44, units: 5, rate: 4800, unitPrice: 4878912, amount: 24394560 },
      { carpetSqft: 559.72, superSqft: 699.65, units: 1, rate: 4800, unitPrice: 3358320, amount: 3358320 },
      { carpetSqft: 538.20, superSqft: 672.74, units: 1, rate: 4800, unitPrice: 3229152, amount: 3229152 }
    ];

    fm.evaluatedSalableUnits.forEach((row, i) => {
      const exp = expectedRows[i];
      expect(row.carpet_area_sqft).toBeCloseTo(exp.carpetSqft, 2);
      expect(row.super_buildup_area_sqft).toBeCloseTo(exp.superSqft, 2);
      expect(row.super_buildup_area_sqft).toBeGreaterThan(row.carpet_area_sqft);
      expect(row.unit_count).toBe(exp.units);
      expect(row.rate_per_sqft).toBe(exp.rate);
      expect(row.unit_price).toBeCloseTo(exp.unitPrice, 2);
      expect(row.developer_amount).toBeCloseTo(exp.amount, 2);
    });

    expect(fm.totalReceipts).toBeCloseTo(103947792.00, 2);
    expect(fm.totalProjectCost).toBeGreaterThan(0);
    expect(fm.netProfit).toBeCloseTo(fm.totalReceipts - fm.totalProjectCost, 2);
  });

  test('2. API persistence, reload, floor-linked percentage loading, sync-floors, and Excel/PDF export all agree', async () => {
    // Initialize feasibility record via GET
    const initRes = await request(app)
      .get(`/api/projects/${testProjectId}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(initRes.status).toBe(200);

    // Update area statement, add a floor, and update financial inputs
    const areaSave = await request(app)
      .put(`/api/projects/${testProjectId}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        plot_area_sqm: 532.2743,
        plot_classification: 'gunthewari',
        is_gunthewari: true,
        road_width_category: '9_12',
        road_width_m: 9,
        basic_fsi_factor: 1.1,
        paid_fsi_factor: 0.5,
        proposed_paid_fsi_factor: 0.5,
        tdr_factor: 0.2,
        total_tdr_factor: 0.2,
        regular_tdr_factor: 0.1,
        slum_tdr_factor: 0.1,
        proposed_regular_tdr_factor: 0.1,
        proposed_slum_tdr_factor: 0.1,
        ancillary_residential_pct: 60
      });
    expect(areaSave.status).toBe(200);

    const floorSave = await request(app)
      .post(`/api/projects/${testProjectId}/feasibility/area/floors`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        floor_name: '1st Floor',
        floor_type: 'habitable',
        height_meters: 3,
        pline_area_sqm: 284.8916,
        lobby_area_sqm: 19.94,
        no_of_units: 4,
        usage_type: 'Residential'
      });
    expect([200, 201]).toContain(floorSave.status);
    const floorId = floorSave.body.floor?.id
      ?? floorSave.body.areaMetrics?.evaluatedFloors?.find((f) => f.floor_name === '1st Floor')?.id;
    expect(floorId).toBeDefined();

    const finSave = await request(app)
      .put(`/api/projects/${testProjectId}/feasibility/financial`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ...initRes.body.financial,
        rr_rate_per_sqm: 10500,
        estimated_cost_a_rate: 15000,
        estimated_cost_b_rate: 26620,
        is_cost_of_plot_included: true,
        cost_of_plot_rate_per_sqm: 3500 * SQM_TO_SQFT,
        cost_of_construction_rate: 2000 * SQM_TO_SQFT,
        infrastructure_rate_per_sqm: 2000 * SQM_TO_SQFT
      });
    expect(finSave.status).toBe(200);

    // 2a. Add a floor-linked unit WITH 25% loading (must NOT copy Area into Super B/Up Area)
    const addFloorUnitRes = await request(app)
      .post(`/api/projects/${testProjectId}/feasibility/financial/salable-units`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        source_floor_id: floorId,
        unit_name: '1st Floor Units',
        loading_mode: 'percentage',
        loading_pct: 25,
        rate_per_sqft: 4800
      });
    expect(addFloorUnitRes.status).toBe(201);
    const createdFloorUnit = addFloorUnitRes.body.unit;
    expect(Number(createdFloorUnit.super_buildup_area_sqft)).toBeGreaterThan(Number(createdFloorUnit.carpet_area_sqft));
    expect(Number(createdFloorUnit.super_buildup_area_sqft)).toBeCloseTo(Number(createdFloorUnit.carpet_area_sqft) * 1.25, 2);

    // 2b. sync-floors must preserve 25% loading and NOT overwrite Super B/Up Area with Area (Sq ft)
    const syncRes = await request(app)
      .post(`/api/projects/${testProjectId}/feasibility/financial/salable-units/sync-floors`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(syncRes.status).toBe(200);
    const syncedUnit = syncRes.body.salableUnits.find((u) => u.id === createdFloorUnit.id);
    expect(syncedUnit.loading_mode).toBe('percentage');
    expect(syncedUnit.loading_pct).toBe(25);
    expect(syncedUnit.super_buildup_area_sqft).toBeCloseTo(syncedUnit.carpet_area_sqft * 1.25, 1);

    // Delete the floor-linked test unit and insert the 6 authoritative Excel salable units
    await request(app)
      .delete(`/api/projects/${testProjectId}/feasibility/financial/salable-units/${createdFloorUnit.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    for (const u of AKSHAY_SALABLE_UNITS_FIXTURE) {
      const r = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/financial/salable-units`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          unit_name: u.unit_name,
          building_use: 'Residential',
          carpet_area_sqm: u.carpet_area_sqm,
          loading_mode: u.loading_mode,
          loading_pct: u.loading_pct,
          unit_count: u.unit_count,
          landowner_unit_count: 0,
          rate_per_sqft: u.rate_per_sqft
        });
      expect(r.status).toBe(201);
    }

    // Reload project (simulating page refresh / reopening project)
    const reloadRes = await request(app)
      .get(`/api/projects/${testProjectId}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reloadRes.status).toBe(200);

    const { financialMetrics, salableUnits } = reloadRes.body;
    expect(salableUnits).toHaveLength(6);
    salableUnits.forEach((u) => {
      expect(u.super_buildup_area_sqft).toBeCloseTo(u.carpet_area_sqft * 1.25, 1);
      expect(u.super_buildup_area_sqft).toBeGreaterThan(u.carpet_area_sqft);
    });
    expect(financialMetrics.totalReceipts).toBeCloseTo(103947792.00, 2);
    expect(financialMetrics.netProfit).toBeCloseTo(
      financialMetrics.totalReceipts - financialMetrics.totalProjectCost,
      2
    );

    // Verify Excel Export & Report Model agree with backend
    const reportModel = buildFeasibilityReportModel(reloadRes.body);
    expect(reportModel.financialSection.receipts.totalReceipts).toBeCloseTo(103947792.00, 2);
    expect(reportModel.viabilitySection.netProfit).toBeCloseTo(financialMetrics.netProfit, 2);

    const xlBuf = await generateFeasibilityExcelBuffer(reloadRes.body);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlBuf);
    const wsFin = wb.getWorksheet('FINANCIAL VIABILITY');
    let foundTotalReceipts = false;
    wsFin.eachRow((row) => {
      if (row.getCell(2).value === 'Total Receipts' && row.getCell(9).value) {
        expect(row.getCell(9).value.result).toBeCloseTo(103947792.00, 2);
        foundTotalReceipts = true;
      }
    });
    expect(foundTotalReceipts).toBe(true);
  });
});
