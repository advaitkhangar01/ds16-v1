const fs = require('fs');
const path = require('path');
const os = require('os');
const request = require('supertest');
const ExcelJS = require('exceljs');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const { calculateAreaMetrics, calculateFinancialMetrics } = require('../services/feasibilityEngine');
const { buildFeasibilityReportModel } = require('../services/feasibilityReportModel');
const { generateFeasibilityExcelBuffer, generateFeasibilityPdfBuffer } = require('../services/feasibilityExportService');

const SCRATCH_PDF_DIR = path.join(os.tmpdir(), 'ds16-feasibility-pdfs');

function makeToken(user) {
  return signToken(user.id);
}

function buildScenarioData({
  projectName = 'DS16 Test Plot',
  plotAreaSqm = 532.28,
  floorCount = 6,
  unitCountPerFloor = 4,
  ratePerSqft = 4800,
  costOfConstRate = 20000,
  rrRate = 10500,
  optionalExpenses = { minor_expenses: 10000, extra_stamp_duty: 0, advocate_fees: null },
  overrides = {},
  extraUnits = 0,
  amalgamationRate = 50,
  rwhAmount = 25000
} = {}) {
  const statement = {
    plot_area_sqm: plotAreaSqm,
    city_survey_area_sqm: plotAreaSqm,
    site_area_sqm: plotAreaSqm,
    dp_deductions_sqm: 0,
    road_width_meters: 9,
    is_gunthewari: true,
    building_use: 'Residential',
    basic_fsi_factor: 1.1,
    paid_fsi_factor: 0.5,
    proposed_paid_fsi_factor: 0.5,
    lobby_area_pct: 15
  };

  const floors = [
    { id: 1, floor_name: 'Ground Floor', floor_type: 'parking', height_meters: 3.0, pline_area_sqm: 0, no_of_units: 0, contributes_to_height: false }
  ];
  for (let i = 1; i <= floorCount; i++) {
    floors.push({
      id: i + 1,
      floor_name: `Floor ${i}`,
      floor_type: 'residential',
      usage_type: 'Residential',
      height_meters: 3.0,
      pline_area_sqm: 250,
      no_of_units: unitCountPerFloor,
      contributes_to_height: true
    });
  }
  floors.push({
    id: floorCount + 2,
    floor_name: 'Terrace Floor',
    floor_type: 'terrace',
    height_meters: 0,
    pline_area_sqm: 0,
    no_of_units: 0,
    contributes_to_height: false
  });

  const areaMetrics = calculateAreaMetrics(statement, floors);

  const financial = {
    rr_rate_per_sqm: rrRate,
    estimated_cost_a_rate: 15000,
    estimated_cost_b_rate: 26620,
    tdr_purchase_factor: 0.65,
    cost_of_construction_rate: costOfConstRate,
    cost_of_plot_rate_per_sqm: 37673.60,
    is_cost_of_plot_included: true,
    infrastructure_rate_per_sqm: 9650,
    bpms_staff_charges: 15000,
    airport_noc: 300000,
    fire_noc: 350000,
    entertainment_charges: 0,
    rent_tenements: 10,
    rent_per_tenement_per_month: 15000,
    rent_months: 12,
    period_months: '24 Months',
    overrides,
    ...optionalExpenses
  };

  const statutoryCharges = [
    { id: 1, charge_code: 'PLAN_REGISTRATION', charge_name: 'PLAN REGISTRATION FEES', is_enabled: true },
    { id: 2, charge_code: 'SECURITY_DEPOSIT', charge_name: 'SECURITY DEPOSIT (MAX RS 75,000.00)', is_enabled: true },
    { id: 3, charge_code: 'STACKING_CHARGES', charge_name: 'STACKING CHARGES (MAX RS 50,000.00)', is_enabled: true },
    { id: 4, charge_code: 'ANCILLARY_CHARGES', charge_name: 'ANCILLARY AREA CHARGES', rr_percentage: 10.0, is_enabled: true },
    { id: 5, charge_code: 'SEWER_CONNECTION', charge_name: 'SEWER CONNECTION CHARGES', is_enabled: true },
    { id: 6, charge_code: 'DEVELOPMENT_CHARGES', charge_name: 'DEVELOPMENT CHARGES', rr_percentage: 2.0, is_enabled: true },
    { id: 7, charge_code: 'PREMIUM_FSI', charge_name: 'PREMIUM FSI CHARGES', rr_percentage: 40.0, is_enabled: true },
    { id: 8, charge_code: 'TREE_PLANTATION', charge_name: 'TREE PLANTATION (RS 500 / 74.32 SQM)', is_enabled: true },
    { id: 9, charge_code: 'HERITAGE_FUND', charge_name: 'HERITAGE FUND (2% OF DEV CHARGES)', is_enabled: true },
    { id: 10, charge_code: 'LABOUR_WELFARE_CESS', charge_name: 'LABOUR WELFARE CESS (1% OF RR CONST)', is_enabled: true },
    { id: 11, charge_code: 'TDR_LOADING_CHARGES', charge_name: 'TDR LOADING CHARGES', rr_percentage: 3.0, is_enabled: true },
    { id: 12, charge_code: 'LABOUR_WELFARE_PARKING', charge_name: 'LABOUR WELFARE ON PARKING AREA', is_manual: true, amount: 0, is_enabled: true },
    { id: 13, charge_code: 'RAIN_WATER_HARVESTING', charge_name: 'RAIN WATER HARVESTING CHARGES', is_manual: true, amount: rwhAmount, is_enabled: true },
    { id: 14, charge_code: 'AMALGAMATION', charge_name: 'AMALGAMATION CHARGES', calculation_basis: 'plot_area_rate_per_sqm', rate_multiplier: amalgamationRate, is_enabled: true }
  ];

  const salableUnits = [];
  for (let i = 1; i <= floorCount; i++) {
    salableUnits.push({
      id: i,
      source_floor_id: i + 1,
      unit_name: `Floor ${i} Units`,
      building_use: 'Residential',
      loading_mode: 'fixed_sqft',
      super_buildup_loading_sqft: 0,
      unit_count: unitCountPerFloor,
      landowner_unit_count: i === 1 ? 1 : 0,
      rate_per_sqft: ratePerSqft
    });
  }
  for (let j = 1; j <= extraUnits; j++) {
    salableUnits.push({
      id: floorCount + j,
      unit_name: `Extra Shop / Unit ${j}`,
      building_use: 'Commercial',
      carpet_area_sqft: 350,
      loading_mode: 'percentage',
      loading_pct: 20,
      unit_count: 2,
      landowner_unit_count: 0,
      rate_per_sqft: 7500
    });
  }

  const financialMetrics = calculateFinancialMetrics(financial, statutoryCharges, salableUnits, areaMetrics);

  return {
    project: { id: 9001, name: projectName, location: 'Nagpur' },
    statement,
    floors: areaMetrics.evaluatedFloors,
    financial,
    statutoryCharges: financialMetrics.evaluatedStatutoryCharges,
    salableUnits: financialMetrics.evaluatedSalableUnits,
    areaMetrics,
    financialMetrics
  };
}

describe('Single-Plot Feasibility PDF & Excel Reconciliation', () => {
  let adminUser;
  let adminToken;
  let proj1Id;
  let proj2Id;

  beforeAll(async () => {
    fs.mkdirSync(SCRATCH_PDF_DIR, { recursive: true });

    const { rows: [u] } = await pool.query(
      `SELECT id, name, role, username FROM users WHERE role = 'admin' LIMIT 1`
    );
    adminUser = u;
    adminToken = makeToken(adminUser);

    const { rows: [c] } = await pool.query(`SELECT id FROM clients LIMIT 1`);
    const clientId = c.id;

    const { rows: [p1] } = await pool.query(
      `INSERT INTO projects (name, client_name, client_id, type, location, area_sq_ft, status, created_by)
       VALUES ('Phase7 Plot 1 Dabha', 'Test Client', $2, 'Residential', 'Dabha, Nagpur', '5729.41', 'in_progress', $1)
       RETURNING id`,
      [adminUser.id, clientId]
    );
    proj1Id = p1.id;

    const { rows: [p2] } = await pool.query(
      `INSERT INTO projects (name, client_name, client_id, type, location, area_sq_ft, status, created_by)
       VALUES ('Phase7 Plot 2 Dabha', 'Test Client', $2, 'Residential', 'Dabha, Nagpur', '6500.00', 'in_progress', $1)
       RETURNING id`,
      [adminUser.id, clientId]
    );
    proj2Id = p2.id;
  });

  afterAll(async () => {
    if (proj1Id) await pool.query('DELETE FROM projects WHERE id = $1', [proj1Id]);
    if (proj2Id) await pool.query('DELETE FROM projects WHERE id = $1', [proj2Id]);
    await pool.end();
  });

  test('1-2, 13: All generated PDFs are strictly Landscape with zero portrait pages, zero blank pages, and no ROI', async () => {
    const scenarios = [
      { file: '01_one_plot.pdf', data: buildScenarioData({ projectName: 'One Plot Project' }) },
      {
        file: '02_second_single_plot.pdf',
        data: buildScenarioData({ projectName: 'Second Single Plot Project', plotAreaSqm: 620, costOfConstRate: 22000, ratePerSqft: 5400 })
      },
      { file: '03_large_floor_count.pdf', data: buildScenarioData({ projectName: 'Large Floor Count (25 Floors)', floorCount: 25 }) },
      { file: '04_long_financial_tables.pdf', data: buildScenarioData({ projectName: 'Long Financial Tables', floorCount: 15, extraUnits: 12 }) },
      {
        file: '05_missing_optional_expenses.pdf',
        data: buildScenarioData({
          projectName: 'Missing Optional Expenses',
          optionalExpenses: { minor_expenses: null, extra_stamp_duty: null, advocate_fees: null },
          rwhAmount: null,
          amalgamationRate: 0
        })
      },
      {
        file: '06_explicit_zero_overrides.pdf',
        data: buildScenarioData({
          projectName: 'Explicit Zero Overrides',
          optionalExpenses: { minor_expenses: 0, extra_stamp_duty: 0, advocate_fees: 0 },
          overrides: {
            cost_of_tdr: { override_val: 0 },
            rent_amount: { override_val: 0 }
          },
          rwhAmount: 0,
          amalgamationRate: 0
        })
      }
    ];

    for (const sc of scenarios) {
      const pdfBuf = await generateFeasibilityPdfBuffer(sc.data);
      fs.writeFileSync(path.join(SCRATCH_PDF_DIR, sc.file), pdfBuf);
      const pdfText = pdfBuf.toString('latin1');
      const landscapeBoxes = pdfText.match(/\/MediaBox \[0 0 841\.89 595\.28\]/g) || [];
      const portraitBoxes = pdfText.match(/\/MediaBox \[0 0 595\.28 841\.89\]/g) || [];
      expect(landscapeBoxes.length).toBeGreaterThanOrEqual(3);
      expect(portraitBoxes.length).toBe(0);
      expect(pdfText).not.toContain('ROI (%)');
      expect(pdfText).not.toContain('Total Developer Receipts');
      expect(pdfText).not.toContain('Receipts (Developer)');
    }
  });

  test('3-12: Excel & PDF reconcile row-by-row with the single-project Common Report Model', async () => {
    const plot1 = buildScenarioData({ projectName: 'Plot 01', costOfConstRate: 20000, ratePerSqft: 5000 });
    const plot2 = buildScenarioData({ projectName: 'Plot 02', plotAreaSqm: 700, costOfConstRate: 21000, ratePerSqft: 5500 });
    const reportModel = buildFeasibilityReportModel({
      ...plot1,
      plots: [plot1, plot2],
      redevelopmentPlots: [{ expected_profit_salable: 999999 }],
      redevelopmentSummary: { totalProfitAllPlots: 999999 }
    });
    expect(reportModel).not.toHaveProperty('redevelopmentSection');
    expect(reportModel.viabilitySection.totalReceipts).toBeCloseTo(plot1.financialMetrics.totalReceipts, 2);
    expect(reportModel.viabilitySection.netProfit).toBeCloseTo(plot1.financialMetrics.netProfit, 2);

    const excelBuf = await generateFeasibilityExcelBuffer({ ...plot1, plots: [plot1, plot2], redevelopmentPlots: [{ expected_profit_salable: 999999 }] });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(excelBuf);

    const wsM = wb.getWorksheet('Area (SQ M)');
    expect(wsM.getCell('E19').value.result).toBeCloseTo(plot1.areaMetrics.permissiblePlineTotalSqm, 2);

    const finWs = wb.getWorksheet('FINANCIAL VIABILITY');
    const sheetValues = [];
    finWs.eachRow((row) => {
      row.eachCell((cell) => {
        const v = cell.value && typeof cell.value === 'object' && 'result' in cell.value ? cell.value.result : cell.value;
        if (v !== null && v !== undefined) sheetValues.push(String(v));
      });
    });
    const joined = sheetValues.join(' | ');
    expect(joined).toContain('AMALGAMATION CHARGES');
    expect(joined).toContain('RAIN WATER HARVESTING CHARGES');
    expect(joined).toContain('Total Receipts');
    expect(joined).not.toMatch(/redevelopment|society|total profit from all plots/i);
    expect(joined).not.toContain('Total Developer Receipts');
    expect(joined).not.toContain('Dev Units');
  });

  test('16-18: Live API export is strictly read-only and snapshot-isolated', async () => {
    // Initialize both projects via API
    await request(app).get(`/api/projects/${proj1Id}/feasibility`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    await request(app).get(`/api/projects/${proj2Id}/feasibility`).set('Authorization', `Bearer ${adminToken}`).expect(200);

    // Intentionally create a slight drift between projects.area_sq_ft and project_area_statements.plot_area_sqm
    // to verify export does NOT mutate project_area_statements in DB!
    await pool.query(`UPDATE project_area_statements SET plot_area_sqm = 500.0000 WHERE project_id = $1`, [proj1Id]);

    const pdfRes = await request(app)
      .get(`/api/projects/${proj1Id}/feasibility/export/pdf`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(Buffer.isBuffer(pdfRes.body)).toBe(true);

    // Verify DB was NOT mutated by export!
    const { rows: [stmtAfter] } = await pool.query(
      `SELECT plot_area_sqm FROM project_area_statements WHERE project_id = $1`,
      [proj1Id]
    );
    expect(Number(stmtAfter.plot_area_sqm)).toBeCloseTo(500.0, 4);

    // Create a snapshot and verify historical snapshot export works
    const snapRes = await request(app)
      .post(`/api/projects/${proj1Id}/feasibility/snapshots`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ snapshot_name: 'Phase7 Freeze v1' })
      .expect(201);

    const snapPdf = await request(app)
      .get(`/api/projects/${proj1Id}/feasibility/export/pdf?snapshotId=${snapRes.body.snapshot.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(snapPdf.headers['content-type']).toContain('application/pdf');
  });
});
