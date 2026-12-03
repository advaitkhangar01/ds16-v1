const request = require('supertest');
const ExcelJS = require('exceljs');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');

describe('Multi-Plot Financial Statement of Redevelopment (End-to-End)', () => {
  let adminToken;
  let adminId;
  let clientId;
  let parentProjectId;
  let linkedProjectId;
  let plot1Id;
  let plot2Id;
  let plot3Id;

  beforeAll(async () => {
    const { rows: [admin] } = await pool.query(
      "SELECT id FROM users WHERE role = 'admin' AND is_active = true LIMIT 1"
    );
    adminId = admin.id;
    adminToken = signToken(adminId);

    const { rows: [clientRow] } = await pool.query(
      "INSERT INTO clients (name, email) VALUES ('MultiPlot Test Client', 'multiplot_test@example.com') RETURNING id"
    );
    clientId = clientRow.id;

    const { rows: [p1] } = await pool.query(
      `INSERT INTO projects (name, client_name, client_id, type, location, area_sq_ft, status, created_by)
       VALUES ('MultiPlot Parent Society', 'MultiPlot Test Client', $1, 'Residential', 'Dabha, Nagpur', '5729.41', 'in_progress', $2)
       RETURNING id`,
      [clientId, adminId]
    );
    parentProjectId = p1.id;

    const { rows: [p2] } = await pool.query(
      `INSERT INTO projects (name, client_name, client_id, type, location, area_sq_ft, status, created_by)
       VALUES ('MultiPlot Linked Plot 02', 'MultiPlot Test Client', $1, 'Residential', 'Dabha, Nagpur', '7000.00', 'in_progress', $2)
       RETURNING id`,
      [clientId, adminId]
    );
    linkedProjectId = p2.id;

    // Initialize feasibility for both projects and configure financial inputs
    await request(app).get(`/api/projects/${parentProjectId}/feasibility`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    await request(app).get(`/api/projects/${linkedProjectId}/feasibility`).set('Authorization', `Bearer ${adminToken}`).expect(200);

    await request(app)
      .put(`/api/projects/${parentProjectId}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ road_width_m: 9, is_gunthewari: true, building_use: 'Residential', proposed_paid_fsi_factor: 0.5 })
      .expect(200);

    await request(app)
      .put(`/api/projects/${parentProjectId}/feasibility/financial`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rr_rate_per_sqm: 10500,
        cost_of_construction_rate: 20000,
        tdr_purchase_factor: 0.65,
        rent_tenements: 10,
        rent_per_tenement_per_month: 15000,
        rent_months: 12
      })
      .expect(200);

    await request(app)
      .put(`/api/projects/${linkedProjectId}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ road_width_m: 12, is_gunthewari: false, building_use: 'Residential', proposed_paid_fsi_factor: 0.5 })
      .expect(200);

    await request(app)
      .put(`/api/projects/${linkedProjectId}/feasibility/financial`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rr_rate_per_sqm: 12000,
        cost_of_construction_rate: 22000,
        tdr_purchase_factor: 0.55,
        rent_tenements: 5,
        rent_per_tenement_per_month: 12000,
        rent_months: 10
      })
      .expect(200);
  });

  afterAll(async () => {
    if (parentProjectId) await pool.query('DELETE FROM projects WHERE id = $1', [parentProjectId]);
    if (linkedProjectId) await pool.query('DELETE FROM projects WHERE id = $1', [linkedProjectId]);
    if (clientId) await pool.query('DELETE FROM clients WHERE id = $1', [clientId]);
    await pool.end();
  });

  test('1-6: Add multiple plots, enforce unique identifiers, prevent parent-cost duplication, and map cost sources', async () => {
    // Add Plot No. 01 attributed to parent_project with manual profit
    const res1 = await request(app)
      .post(`/api/projects/${parentProjectId}/feasibility/redevelopment-plots`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        plot_identifier: 'PLOT NO. 01',
        source_mode: 'parent_project',
        expected_profit_salable: 12401919.20
      })
      .expect(201);

    plot1Id = res1.body.plot.id;
    const p1Eval = res1.body.redevelopmentPlots[0];
    expect(p1Eval.plot_identifier).toBe('PLOT NO. 01');
    expect(p1Eval.cost_of_construction.status).toBe('calculated');
    expect(p1Eval.cost_of_construction.amount).toBeGreaterThan(0);
    expect(p1Eval.cost_of_tdr.status).toBe('calculated');
    expect(p1Eval.sanctioning_cost.status).toBe('calculated');
    expect(p1Eval.liaisoning_cost.status).toBe('unconfigured');
    expect(p1Eval.liaisoning_cost.amount).toBeNull();
    expect(p1Eval.rent_to_be_given.amount).toBe(10 * 15000 * 12);
    expect(p1Eval.expected_profit_salable).toBe(12401919.20);

    // Reject duplicate plot identifier (case-insensitive)
    await request(app)
      .post(`/api/projects/${parentProjectId}/feasibility/redevelopment-plots`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ plot_identifier: 'plot no. 01', source_mode: 'unattributed' })
      .expect(409);

    // Reject second parent_project plot to prevent duplicating parent costs
    await request(app)
      .post(`/api/projects/${parentProjectId}/feasibility/redevelopment-plots`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ plot_identifier: 'PLOT NO. 02', source_mode: 'parent_project' })
      .expect(409);

    // Add Plot No. 02 linked to independent linkedProjectId
    const res2 = await request(app)
      .post(`/api/projects/${parentProjectId}/feasibility/redevelopment-plots`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        plot_identifier: 'PLOT NO. 02',
        source_mode: 'linked_project',
        linked_project_id: linkedProjectId,
        expected_profit_salable: 2774856.10
      })
      .expect(201);

    plot2Id = res2.body.plot.id;
    const p2Eval = res2.body.redevelopmentPlots.find((p) => p.id === plot2Id);
    expect(p2Eval.rent_to_be_given.amount).toBe(5 * 12000 * 10);
    expect(p2Eval.cost_of_construction.amount).not.toBe(p1Eval.cost_of_construction.amount);

    // Add Plot No. 03 as unattributed with explicit zero manual profit
    const res3 = await request(app)
      .post(`/api/projects/${parentProjectId}/feasibility/redevelopment-plots`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        plot_identifier: 'PLOT NO. 03',
        source_mode: 'unattributed',
        expected_profit_salable: 0
      })
      .expect(201);

    plot3Id = res3.body.plot.id;
    const p3Eval = res3.body.redevelopmentPlots.find((p) => p.id === plot3Id);
    expect(p3Eval.cost_of_construction.status).toBe('unattributed');
    expect(p3Eval.cost_of_construction.amount).toBeNull();
    expect(p3Eval.expected_profit_salable).toBe(0);
    expect(p3Eval.expected_profit_status).toBe('explicit_zero');

    expect(res3.body.redevelopmentSummary.plotCount).toBe(3);
    expect(res3.body.redevelopmentSummary.totalProfitAllPlots).toBeCloseTo(12401919.20 + 2774856.10 + 0, 2);
  });

  test('7-10: Reject negative manual profit, preserve manual profit across cost edits, and update total on removal', async () => {
    // Reject negative expected profit
    await request(app)
      .patch(`/api/projects/${parentProjectId}/feasibility/redevelopment-plots/${plot1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ expected_profit_salable: -500 })
      .expect(400);

    // Update parent construction rate and verify manual profit on Plot 01 is NOT overwritten
    await request(app)
      .put(`/api/projects/${parentProjectId}/feasibility/financial`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ cost_of_construction_rate: 25000 })
      .expect(200);

    const getRes = await request(app)
      .get(`/api/projects/${parentProjectId}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const p1After = getRes.body.redevelopmentPlots.find((p) => p.id === plot1Id);
    expect(p1After.expected_profit_salable).toBe(12401919.20);

    // Update Plot 03 manual profit to 10,00,000 and verify combined total
    const upd3 = await request(app)
      .patch(`/api/projects/${parentProjectId}/feasibility/redevelopment-plots/${plot3Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ expected_profit_salable: 1000000 })
      .expect(200);

    expect(upd3.body.redevelopmentSummary.totalProfitAllPlots).toBeCloseTo(12401919.20 + 2774856.10 + 1000000, 2);

    // Remove Plot 03 and verify combined total updates
    const del3 = await request(app)
      .delete(`/api/projects/${parentProjectId}/feasibility/redevelopment-plots/${plot3Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(del3.body.redevelopmentSummary.plotCount).toBe(2);
    expect(del3.body.redevelopmentSummary.totalProfitAllPlots).toBeCloseTo(12401919.20 + 2774856.10, 2);
  });

  test('11-12: PDF and Excel exports reflect persistent multi-plot data and historical snapshots remain readable', async () => {
    const snapRes = await request(app)
      .post(`/api/projects/${parentProjectId}/feasibility/snapshots`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ snapshot_name: 'MultiPlot Snapshot v1' })
      .expect(201);

    const excelRes = await request(app)
      .get(`/api/projects/${parentProjectId}/feasibility/export/excel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(excelRes.body);
    const finWs = wb.getWorksheet('FINANCIAL VIABILITY');
    const cells = [];
    finWs.eachRow((r) => r.eachCell((c) => {
      const v = c.value && typeof c.value === 'object' && 'result' in c.value ? c.value.result : c.value;
      if (v !== null && v !== undefined) cells.push(String(v));
    }));
    const joined = cells.join(' | ');
    expect(joined).toContain('FINANCIAL STATEMENT OF REDEVELOPMENT');
    expect(joined).toContain('PLOT NO. 01');
    expect(joined).toContain('PLOT NO. 02');
    expect(joined).toContain('TOTAL PROFIT FROM ALL PLOTS');

    const pdfRes = await request(app)
      .get(`/api/projects/${parentProjectId}/feasibility/export/pdf?snapshotId=${snapRes.body.snapshot.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const pdfText = pdfRes.body.toString('latin1');
    const portraitBoxes = pdfText.match(/\/MediaBox \[0 0 595\.28 841\.89\]/g) || [];
    expect(portraitBoxes.length).toBe(0);
    expect(Buffer.isBuffer(pdfRes.body)).toBe(true);
  });

  test('13: Gunthewari 50% (25%+25%) parity, exact TDR Acquisition vs Loading separation, and dedicated Liaisoning Cost persistence/accounting/export integrity', async () => {
    const beforeRes = await request(app)
      .get(`/api/projects/${parentProjectId}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const { areaMetrics, financialMetrics: fmBefore, redevelopmentSummary: sumBefore } = beforeRes.body;

    // 9m road Total TDR = 0.40 -> Gunthewari 50% = 0.20 (0.10 Reg + 0.10 Slum)
    expect(areaMetrics.isGunthewari).toBe(true);
    expect(areaMetrics.totalTdrFactor).toBeCloseTo(0.40, 4);
    expect(areaMetrics.eligibleRegularTdrFactor).toBeCloseTo(0.10, 4);
    expect(areaMetrics.eligibleSlumTdrFactor).toBeCloseTo(0.10, 4);
    expect(areaMetrics.eligibleTdrFactor).toBeCloseTo(0.20, 4);

    // Reject negative and invalid liaisoning_cost
    await request(app)
      .patch(`/api/projects/${parentProjectId}/feasibility/redevelopment-plots/${plot1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ liaisoning_cost: -100 })
      .expect(400);

    await request(app)
      .patch(`/api/projects/${parentProjectId}/feasibility/redevelopment-plots/${plot1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ liaisoning_cost: 'not-a-number' })
      .expect(400);

    // Cross-project ownership guard: plot1Id belongs to parentProjectId, not linkedProjectId
    await request(app)
      .patch(`/api/projects/${linkedProjectId}/feasibility/redevelopment-plots/${plot1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ liaisoning_cost: 99999 })
      .expect(404);

    // Save independent Liaisoning Cost: Plot 01 = 200000, Plot 02 = 0 (explicit zero), and add Plot 04 = null
    await request(app)
      .patch(`/api/projects/${parentProjectId}/feasibility/redevelopment-plots/${plot1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ liaisoning_cost: 200000, order_index: 5 })
      .expect(200);

    await request(app)
      .patch(`/api/projects/${parentProjectId}/feasibility/redevelopment-plots/${plot2Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ liaisoning_cost: 0, order_index: 1 })
      .expect(200);

    const p4Res = await request(app)
      .post(`/api/projects/${parentProjectId}/feasibility/redevelopment-plots`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ plot_identifier: 'PLOT NO. 04', source_mode: 'unattributed', liaisoning_cost: null })
      .expect(201);
    const plot4Id = p4Res.body.plot.id;

    // Verify independent persistence after reorder and accounting non-interference
    const afterRes = await request(app)
      .get(`/api/projects/${parentProjectId}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const { financialMetrics: fmAfter, redevelopmentPlots, redevelopmentSummary: sumAfter } = afterRes.body;
    expect(fmAfter.totalExpensesC).toBe(fmBefore.totalExpensesC);
    expect(fmAfter.totalProjectCost).toBe(fmBefore.totalProjectCost);
    expect(fmAfter.consultantsFees).toBe(fmBefore.consultantsFees);
    expect(sumAfter.totalProfitAllPlots).toBeCloseTo(sumBefore.totalProfitAllPlots, 2);

    const p1 = redevelopmentPlots.find((p) => p.id === plot1Id);
    const p2 = redevelopmentPlots.find((p) => p.id === plot2Id);
    const p4 = redevelopmentPlots.find((p) => p.id === plot4Id);

    expect(p1.cost_of_construction.amount).toBeCloseTo(fmAfter.costOfConstructionD, 2);
    expect(p1.cost_of_tdr.amount).toBeCloseTo(fmAfter.costOfTdrB, 2);
    expect(p1.sanctioning_cost.amount).toBeCloseTo(fmAfter.totalStatutoryDemandA, 2);
    expect(p1.rent_to_be_given.amount).toBeCloseTo(fmAfter.rentCostF, 2);
    expect(p1.liaisoning_cost.status).toBe('manual');
    expect(p1.liaisoning_cost.amount).toBe(200000);
    expect(p2.liaisoning_cost.status).toBe('explicit_zero');
    expect(p2.liaisoning_cost.amount).toBe(0);
    expect(p4.liaisoning_cost.status).toBe('unconfigured');
    expect(p4.liaisoning_cost.amount).toBeNull();

    // Verify Excel export renders 200000, 0, and Not Entered distinctly
    const excelRes = await request(app)
      .get(`/api/projects/${parentProjectId}/feasibility/export/excel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(excelRes.body);
    const finWs = wb.getWorksheet('FINANCIAL VIABILITY');
    const finVals = [];
    finWs.eachRow((r) => r.eachCell((c) => {
      const v = c.value && typeof c.value === 'object' && 'result' in c.value ? c.value.result : c.value;
      if (v !== null && v !== undefined) finVals.push(String(v));
    }));
    const finJoined = finVals.join(' | ');
    expect(finJoined).toContain('200000');
    expect(finJoined).toContain('explicit_zero');
    expect(finJoined).toContain('Not Entered');

    // Verify PDF export succeeds in landscape with Buffer
    const pdfRes = await request(app)
      .get(`/api/projects/${parentProjectId}/feasibility/export/pdf`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(Buffer.isBuffer(pdfRes.body)).toBe(true);
    const pdfText = pdfRes.body.toString('latin1');
    const portraitBoxes = pdfText.match(/\/MediaBox \[0 0 595\.28 841\.89\]/g) || [];
    expect(portraitBoxes.length).toBe(0);

    await request(app)
      .delete(`/api/projects/${parentProjectId}/feasibility/redevelopment-plots/${plot4Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
  });
});
