const request = require('supertest');
const ExcelJS = require('exceljs');
const zlib = require('zlib');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');

describe('Gunthewari master-table TDR persistence and export', () => {
  let admin;
  let clientId;
  let projectId;

  beforeAll(async () => {
    const { rows: [user] } = await pool.query("SELECT id FROM users WHERE role = 'admin' AND is_active = TRUE LIMIT 1");
    admin = { ...user, token: signToken(user.id) };
    const { rows: [client] } = await pool.query(
      "INSERT INTO clients (name, email) VALUES ('Gunthewari Test Client', 'gunthewari-test@example.invalid') RETURNING id"
    );
    clientId = client.id;
    const { rows: [project] } = await pool.query(
      `INSERT INTO projects (name, client_name, client_id, type, status, created_by, area_sq_ft)
       VALUES ('Gunthewari Master Table Verification', 'Gunthewari Test Client', $1, 'Residential', 'Planning', $2, 10763.9104167)
       RETURNING id`,
      [clientId, admin.id]
    );
    projectId = project.id;
  });

  afterAll(async () => {
    if (projectId) {
      await pool.query('DELETE FROM project_feasibility_snapshots WHERE project_id = $1', [projectId]);
      await pool.query('DELETE FROM feasibility_audit_logs WHERE project_id = $1', [projectId]);
      await pool.query('DELETE FROM project_salable_units WHERE financial_viability_id IN (SELECT id FROM project_financial_viabilities WHERE project_id = $1)', [projectId]);
      await pool.query('DELETE FROM project_statutory_charges WHERE financial_viability_id IN (SELECT id FROM project_financial_viabilities WHERE project_id = $1)', [projectId]);
      await pool.query('DELETE FROM project_financial_viabilities WHERE project_id = $1', [projectId]);
      await pool.query('DELETE FROM project_area_floors WHERE area_statement_id IN (SELECT id FROM project_area_statements WHERE project_id = $1)', [projectId]);
      await pool.query('DELETE FROM project_area_statements WHERE project_id = $1', [projectId]);
      await pool.query('DELETE FROM projects WHERE id = $1', [projectId]);
    }
    if (clientId) await pool.query('DELETE FROM clients WHERE id = $1', [clientId]);
    await pool.end();
  });

  test('persists both Regular and Slum TDR, and exports matching master-table values', async () => {
    const initial = await request(app)
      .get(`/api/projects/${projectId}/feasibility`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(initial.status).toBe(200);
    // Below-9m default on new record must have 0 Premium/TDR factors
    expect(Number(initial.body.statement.paid_fsi_factor)).toBe(0);
    expect(Number(initial.body.statement.tdr_factor)).toBe(0);
    expect(initial.body.areaMetrics.premiumFsiFactor).toBeNull();
    expect(initial.body.areaMetrics.totalTdrFactor).toBe(0);

    // Reject proposed consumption exceeding Gunthewari 12-15m per-component limits (0.1625 each)
    const overReg = await request(app)
      .put(`/api/projects/${projectId}/feasibility/area`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        plot_classification: 'gunthewari',
        road_width_category: '12_15',
        proposed_regular_tdr_factor: 0.17,
        proposed_slum_tdr_factor: 0.10
      });
    expect(overReg.status).toBe(400);

    const overSlum = await request(app)
      .put(`/api/projects/${projectId}/feasibility/area`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        plot_classification: 'gunthewari',
        road_width_category: '12_15',
        proposed_regular_tdr_factor: 0.10,
        proposed_slum_tdr_factor: 0.17
      });
    expect(overSlum.status).toBe(400);

    const saved = await request(app)
      .put(`/api/projects/${projectId}/feasibility/area`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        plot_area_sqm: 1000,
        road_width_m: 12,
        is_gunthewari: true,
        proposed_regular_tdr_factor: 0.1625,
        proposed_slum_tdr_factor: 0.1625
      });
    expect(saved.status).toBe(200);

    const financial = await request(app)
      .put(`/api/projects/${projectId}/feasibility/financial`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ ...initial.body.financial, rr_rate_per_sqm: 10000, tdr_purchase_factor: 0.55 });
    expect(financial.status).toBe(200);

    const reloaded = await request(app)
      .get(`/api/projects/${projectId}/feasibility`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(reloaded.status).toBe(200);
    expect(Number(reloaded.body.statement.proposed_regular_tdr_factor)).toBe(0.1625);
    expect(Number(reloaded.body.statement.proposed_slum_tdr_factor)).toBe(0.1625);
    expect(reloaded.body.statement.plot_classification).toBe('gunthewari');
    expect(reloaded.body.statement.road_width_category).toBe('12_15');
    expect(reloaded.body.areaMetrics.totalTdrFactor).toBe(0.325);
    expect(reloaded.body.areaMetrics.eligibleRegularTdrFactor).toBe(0.1625);
    expect(reloaded.body.areaMetrics.eligibleSlumTdrFactor).toBe(0.1625);
    expect(reloaded.body.areaMetrics.eligibleRegularTdrFactor).toBeCloseTo(reloaded.body.areaMetrics.totalTdrFactor / 2, 6);
    expect(reloaded.body.areaMetrics.eligibleSlumTdrFactor).toBeCloseTo(reloaded.body.areaMetrics.totalTdrFactor / 2, 6);
    expect(reloaded.body.areaMetrics.effectiveProposedRegularTdrFactor).toBe(0.1625);
    expect(reloaded.body.areaMetrics.effectiveProposedSlumTdrFactor).toBe(0.1625);
    expect(reloaded.body.areaMetrics.proposedTdrSqm).toBe(325);
    expect(reloaded.body.areaMetrics.proposedTotalBuiltupSqm).toBe(1425);
    expect(reloaded.body.financialMetrics.costOfTdrB).toBe(1787500);
    expect(reloaded.body.financialMetrics.evaluatedStatutoryCharges.find((c) => c.charge_code === 'TDR_LOADING_CHARGES').effective_amount).toBe(97500);

    const xlsx = await request(app)
      .get(`/api/projects/${projectId}/feasibility/export/excel`)
      .set('Authorization', `Bearer ${admin.token}`)
      .buffer(true)
      .parse((res, cb) => { const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => cb(null, Buffer.concat(chunks))); });
    expect(xlsx.status).toBe(200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(xlsx.body);
    const area = workbook.getWorksheet('Area (SQ M)');
    expect(area.getCell('A2').value).toContain('Gunthewari Plot Development');
    expect(area.getCell('A2').value).toContain('12–15 m');
    expect(area.getCell('D12').value).toBe(0.1625);
    expect(area.getCell('G12').value).toBe(0.1625);
    expect(area.getCell('D13').value).toBe(0.1625);
    expect(area.getCell('G13').value).toBe(0.1625);

    const pdf = await request(app)
      .get(`/api/projects/${projectId}/feasibility/export/pdf`)
      .set('Authorization', `Bearer ${admin.token}`)
      .buffer(true)
      .parse((res, cb) => { const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => cb(null, Buffer.concat(chunks))); });
    expect(pdf.status).toBe(200);
    expect(pdf.body.slice(0, 5).toString()).toBe('%PDF-');
    const rawLatin1 = pdf.body.toString('latin1');
    const chunks = [];
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let m;
    while ((m = streamRegex.exec(rawLatin1)) !== null) {
      try { chunks.push(zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('utf8')); } catch (_) { chunks.push(m[1]); }
    }
    const decodedLines = [];
    const tjRegex = /\[([\s\S]*?)\]\s*TJ/g;
    let tj;
    while ((tj = tjRegex.exec(chunks.join('\n'))) !== null) {
      decodedLines.push([...tj[1].matchAll(/<([0-9a-fA-F]+)>/g)].map((x) => Buffer.from(x[1], 'hex').toString('latin1')).join(''));
    }
    const pdfText = decodedLines.join('\n');
    expect(pdfText).toContain('Gunthewari Plot Development');
    expect(pdfText).toContain('Road Width: 12');
    expect(pdfText).toContain('Regular TDR');
    expect(pdfText).toContain('Slum TDR');
    expect(pdfText).not.toContain('Slum-only');
  });
});
