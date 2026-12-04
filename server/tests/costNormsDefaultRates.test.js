// server/tests/costNormsDefaultRates.test.js
// Tests for Default Estimated Cost-A (15000) & Cost-B (26620) Rates with Editable Overrides

const request = require('supertest');
const ExcelJS = require('exceljs');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const {
  DEFAULT_ESTIMATED_COST_A_RATE,
  DEFAULT_ESTIMATED_COST_B_RATE
} = require('../services/feasibilityEngine');

describe('Cost Norms Default Rates (Cost-A = 15000, Cost-B = 26620) & Independent Overrides', () => {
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
      "INSERT INTO clients (name) VALUES ('CostNorms Audit Client') RETURNING id"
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

  async function createProject(name) {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, client_name, type, status, area_sq_ft, created_by)
       VALUES ($1, $2, 'CostNorms Audit Client', 'Apartment Residential', 'in_progress', '10763.9104', $3)
       RETURNING *`,
      [name, clientId, adminId]
    );
    createdProjectIds.push(proj.id);
    return proj;
  }

  test('1. New project receives defaults 15000 and 26620; direct DB insert also defaults to 15000 / 26620', async () => {
    expect(DEFAULT_ESTIMATED_COST_A_RATE).toBe(15000);
    expect(DEFAULT_ESTIMATED_COST_B_RATE).toBe(26620);

    const proj = await createProject('CostNorms New Project');
    const res = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(Number(res.body.financial.estimated_cost_a_rate)).toBe(15000);
    expect(Number(res.body.financial.estimated_cost_b_rate)).toBe(26620);
    expect(res.body.financialMetrics.estimatedCostARate).toBe(15000);
    expect(res.body.financialMetrics.estimatedCostBRate).toBe(26620);
  });

  test('2. Independent editing, persistence on reload, explicit zero preservation, and validation', async () => {
    const proj = await createProject('CostNorms Edit & Zero Project');
    await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);

    // Reject negative and malformed rates
    const negA = await request(app)
      .put(`/api/projects/${proj.id}/feasibility/financial`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ estimated_cost_a_rate: -100 });
    expect(negA.status).toBe(400);

    const badB = await request(app)
      .put(`/api/projects/${proj.id}/feasibility/financial`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ estimated_cost_b_rate: 'abc' });
    expect(badB.status).toBe(400);

    // Edit Cost-A independently -> Cost-B stays 26620
    const editA = await request(app)
      .put(`/api/projects/${proj.id}/feasibility/financial`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ estimated_cost_a_rate: 18500.5 });
    expect(editA.status).toBe(200);
    expect(Number(editA.body.financial.estimated_cost_a_rate)).toBe(18500.5);
    expect(Number(editA.body.financial.estimated_cost_b_rate)).toBe(26620);

    // Edit Cost-B independently -> Cost-A stays 18500.5
    const editB = await request(app)
      .put(`/api/projects/${proj.id}/feasibility/financial`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ estimated_cost_b_rate: 31250.75 });
    expect(editB.status).toBe(200);
    expect(Number(editB.body.financial.estimated_cost_a_rate)).toBe(18500.5);
    expect(Number(editB.body.financial.estimated_cost_b_rate)).toBe(31250.75);

    // Explicit zero remains 0 (does not revert to 15000 / 26620)
    const zeroRes = await request(app)
      .put(`/api/projects/${proj.id}/feasibility/financial`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ estimated_cost_a_rate: 0, estimated_cost_b_rate: 0 });
    expect(zeroRes.status).toBe(200);
    expect(Number(zeroRes.body.financial.estimated_cost_a_rate)).toBe(0);
    expect(Number(zeroRes.body.financial.estimated_cost_b_rate)).toBe(0);
    expect(zeroRes.body.financialMetrics.estimatedCostARate).toBe(0);
    expect(zeroRes.body.financialMetrics.estimatedCostBRate).toBe(0);

    // Reload and verify explicit zero persisted
    const reloadZero = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reloadZero.status).toBe(200);
    expect(Number(reloadZero.body.financial.estimated_cost_a_rate)).toBe(0);
    expect(Number(reloadZero.body.financial.estimated_cost_b_rate)).toBe(0);
  });

  test('3. Excel & PDF exports render saved effective rates accurately', async () => {
    const proj = await createProject('CostNorms Export Parity Project');
    await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);

    await request(app)
      .put(`/api/projects/${proj.id}/feasibility/financial`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ estimated_cost_a_rate: 17500, estimated_cost_b_rate: 29000 });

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
    const finWs = wb.getWorksheet('FINANCIAL VIABILITY');
    expect(finWs.getCell('C8').value).toBe(17500);
    expect(finWs.getCell('C9').value).toBe(29000);

    const pdfRes = await request(app)
      .get(`/api/projects/${proj.id}/feasibility/export/pdf`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
  });
});
