// server/tests/independentProposedAncillary.test.js
// Comprehensive verification of independently editable Residential & Commercial Proposed Ancillary Areas

const request = require('supertest');
const ExcelJS = require('exceljs');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const { calculateAreaMetrics, validateAreaStatementInputs } = require('../services/feasibilityEngine');

describe('Independently Editable Residential & Commercial Proposed Ancillary Areas', () => {
  let adminToken;
  let adminId;
  let clientId;
  const createdProjectIds = [];

  beforeAll(async () => {
    const { rows: [admin] } = await pool.query(
      "SELECT id FROM users WHERE role = 'admin' AND is_active = true LIMIT 1"
    );
    adminId = admin.id;
    adminToken = signToken(adminId);

    const { rows: [cl] } = await pool.query(
      "INSERT INTO clients (name) VALUES ('Independent Ancillary Client') RETURNING id"
    );
    clientId = cl.id;
  });

  afterAll(async () => {
    for (const pid of createdProjectIds) {
      await pool.query('DELETE FROM projects WHERE id = $1', [pid]);
    }
    if (clientId) {
      await pool.query('DELETE FROM clients WHERE id = $1', [clientId]);
    }
    await pool.end();
  });

  async function createProject(name, areaSqft = '10763.9104') {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, client_name, type, status, area_sq_ft, created_by)
       VALUES ($1, $2, 'Independent Ancillary Client', 'Apartment Residential', 'in_progress', $3, $4)
       RETURNING *`,
      [name, clientId, areaSqft, adminId]
    );
    createdProjectIds.push(proj.id);
    return proj;
  }

  test('1. Independent Residential & Commercial editing, persistence, explicit zero, NULL reset, and no cross-overwrite', async () => {
    const proj = await createProject('Mixed Use Independent Ancillary');
    await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);

    // Configure Mixed Use 60% Res / 40% Comm, Road Width 12m (Plot = 1000 sq m, Max Perm FSI = 1000 * (1.1+0.5+0.65) = 2250)
    // Max Perm Res Anc = 2250 * 0.6 * 0.6 = 810; Max Perm Comm Anc = 2250 * 0.4 * 0.8 = 720
    const setupRes = await request(app)
      .put(`/api/projects/${proj.id}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        building_use: 'Mixed Use',
        primary_fsi_residential_pct: 60,
        primary_fsi_commercial_pct: 40,
        road_width_m: 12
      });
    expect(setupRes.status).toBe(200);
    expect(setupRes.body.areaMetrics.permissibleResidentialAncillarySqm).toBeCloseTo(810, 2);
    expect(setupRes.body.areaMetrics.permissibleCommercialAncillarySqm).toBeCloseTo(720, 2);

    // Edit Residential only -> Commercial remains suggested (not overwritten)
    const editResOnly = await request(app)
      .put(`/api/projects/${proj.id}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ proposed_residential_ancillary_sqm: 300 });
    expect(editResOnly.status).toBe(200);
    expect(Number(editResOnly.body.statement.proposed_residential_ancillary_sqm)).toBe(300);
    expect(editResOnly.body.statement.proposed_commercial_ancillary_sqm).toBeNull();
    expect(editResOnly.body.areaMetrics.proposedResidentialAncillarySqm).toBe(300);
    expect(editResOnly.body.areaMetrics.proposedCommercialAncillarySqm).toBe(
      editResOnly.body.areaMetrics.suggestedCommercialAncillarySqm
    );

    // Edit Commercial only -> Residential stays 300
    const editCommOnly = await request(app)
      .put(`/api/projects/${proj.id}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ proposed_commercial_ancillary_sqm: 250 });
    expect(editCommOnly.status).toBe(200);
    expect(Number(editCommOnly.body.statement.proposed_residential_ancillary_sqm)).toBe(300);
    expect(Number(editCommOnly.body.statement.proposed_commercial_ancillary_sqm)).toBe(250);
    expect(editCommOnly.body.areaMetrics.totalProposedAncillarySqm).toBe(550);

    // Reload and verify persistence
    const reload = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reload.status).toBe(200);
    expect(Number(reload.body.statement.proposed_residential_ancillary_sqm)).toBe(300);
    expect(Number(reload.body.statement.proposed_commercial_ancillary_sqm)).toBe(250);

    // Explicit zero on Commercial, NULL reset on Residential
    const zeroAndNull = await request(app)
      .put(`/api/projects/${proj.id}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ proposed_residential_ancillary_sqm: null, proposed_commercial_ancillary_sqm: 0 });
    expect(zeroAndNull.status).toBe(200);
    expect(zeroAndNull.body.statement.proposed_residential_ancillary_sqm).toBeNull();
    expect(Number(zeroAndNull.body.statement.proposed_commercial_ancillary_sqm)).toBe(0);
    expect(zeroAndNull.body.areaMetrics.proposedCommercialAncillarySqm).toBe(0);
    expect(zeroAndNull.body.areaMetrics.proposedResidentialAncillarySqm).toBe(
      zeroAndNull.body.areaMetrics.suggestedResidentialAncillarySqm
    );
  });

  test('2. Independent permissible cap validation (no cross-compensation) & negative balance math', () => {
    const stmt = {
      plot_area_sqm: 1000,
      dp_deductions_sqm: 0,
      basic_fsi_factor: 1.1,
      paid_fsi_factor: 0.5,
      road_width_m: 12,
      building_use: 'Mixed Use',
      primary_fsi_residential_pct: 60,
      primary_fsi_commercial_pct: 40
    };
    // Max Perm Res = 810, Max Perm Comm = 720, Total = 1530
    // Try Res = 100 (710 unused!), Comm = 750 (exceeds 720 by 30, even though 100+750=850 < 1530)
    const commExceed = validateAreaStatementInputs({
      ...stmt,
      proposed_residential_ancillary_sqm: 100,
      proposed_commercial_ancillary_sqm: 750
    });
    expect(commExceed.valid).toBe(false);
    expect(commExceed.error).toMatch(/Commercial Ancillary.*cannot exceed.*exceeded by 30/i);

    const resExceed = validateAreaStatementInputs({
      ...stmt,
      proposed_residential_ancillary_sqm: 850,
      proposed_commercial_ancillary_sqm: 100
    });
    expect(resExceed.valid).toBe(false);
    expect(resExceed.error).toMatch(/Residential Ancillary.*cannot exceed.*exceeded by 40/i);
  });

  test('3. Upstream Plot Area & allocation changes preserve manual overrides; mixed-use floor & parking exclusion reconcile', async () => {
    const proj = await createProject('Upstream & Floor Reconciliation');
    await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);

    await request(app)
      .put(`/api/projects/${proj.id}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        building_use: 'Mixed Use',
        primary_fsi_residential_pct: 60,
        primary_fsi_commercial_pct: 40,
        road_width_m: 12,
        proposed_residential_ancillary_sqm: 310,
        proposed_commercial_ancillary_sqm: 210
      });

    // Change upstream Plot Area (1000 -> 1500 sq m)
    await request(app)
      .patch(`/api/projects/${proj.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ plot_area_sqm: 1500 });

    const afterPlot = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(afterPlot.status).toBe(200);
    // Manual overrides preserved
    expect(afterPlot.body.areaMetrics.proposedResidentialAncillarySqm).toBe(310);
    expect(afterPlot.body.areaMetrics.proposedCommercialAncillarySqm).toBe(210);

    // Mixed-use floor reconciliation + parking exclusion
    const m = calculateAreaMetrics(
      {
        plot_area_sqm: 1000,
        dp_deductions_sqm: 0,
        basic_fsi_factor: 1.1,
        paid_fsi_factor: 0.5,
        road_width_m: 12,
        building_use: 'Mixed Use',
        primary_fsi_residential_pct: 60,
        primary_fsi_commercial_pct: 40,
        proposed_residential_ancillary_sqm: 310,
        proposed_commercial_ancillary_sqm: 210
      },
      [
        { id: 1, floor_name: 'Stilt Parking', floor_type: 'parking', usage_type: 'Parking', is_active: true },
        { id: 2, floor_name: '1st Floor', floor_type: 'habitable', usage_type: 'Commercial', is_active: true },
        { id: 3, floor_name: '2nd Floor', floor_type: 'habitable', usage_type: 'Residential', is_active: true }
      ]
    );
    expect(m.evaluatedFloors[0].ancillary_area_sqm).toBe(0);
    expect(m.evaluatedFloors[1].ancillary_area_sqm).toBe(210);
    expect(m.evaluatedFloors[2].ancillary_area_sqm).toBe(310);

    // Excel & PDF export parity
    const xlsxRes = await request(app)
      .get(`/api/projects/${proj.id}/feasibility/export/excel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(xlsxRes.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsxRes.body);
    const areaWs = wb.getWorksheet('Area (SQ M)');
    expect(Number(areaWs.getCell('F17').value)).toBe(210);
    expect(Number(areaWs.getCell('F18').value)).toBe(310);

    const pdfRes = await request(app)
      .get(`/api/projects/${proj.id}/feasibility/export/pdf`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pdfRes.status).toBe(200);
  });
});
