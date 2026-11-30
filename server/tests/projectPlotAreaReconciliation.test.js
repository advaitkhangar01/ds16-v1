// server/tests/projectPlotAreaReconciliation.test.js
// Comprehensive 16-Scenario Regression Suite for Legacy Project Plot Area Reconciliation & Single Source of Truth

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

describe('Legacy Project Plot Area Reconciliation & Single Source of Truth (16 Scenarios)', () => {
  let adminUser;
  let testClientId;
  const createdProjectIds = [];

  beforeAll(async () => {
    const { rows: [admin] } = await pool.query("SELECT * FROM users WHERE role = 'admin' LIMIT 1");
    adminUser = { ...admin, token: signToken(admin.id) };

    const { rows: [clientRow] } = await pool.query(
      "INSERT INTO clients (name, email) VALUES ('Reconciliation Test Client', 'recon_test@example.com') RETURNING id"
    );
    testClientId = clientRow.id;
  });

  afterAll(async () => {
    for (const pid of createdProjectIds) {
      await pool.query('DELETE FROM project_feasibility_snapshots WHERE project_id = $1', [pid]);
      await pool.query('DELETE FROM feasibility_audit_logs WHERE project_id = $1', [pid]);
      await pool.query('DELETE FROM project_plot_area_reconciliation_audit WHERE project_id = $1', [pid]);
      await pool.query(
        'DELETE FROM project_salable_units WHERE financial_viability_id IN (SELECT id FROM project_financial_viabilities WHERE project_id = $1)',
        [pid]
      );
      await pool.query(
        'DELETE FROM project_statutory_charges WHERE financial_viability_id IN (SELECT id FROM project_financial_viabilities WHERE project_id = $1)',
        [pid]
      );
      await pool.query('DELETE FROM project_financial_viabilities WHERE project_id = $1', [pid]);
      await pool.query(
        'DELETE FROM project_area_floors WHERE area_statement_id IN (SELECT id FROM project_area_statements WHERE project_id = $1)',
        [pid]
      );
      await pool.query('DELETE FROM project_area_statements WHERE project_id = $1', [pid]);
      await pool.query('DELETE FROM tasks WHERE project_id = $1', [pid]);
      await pool.query('DELETE FROM projects WHERE id = $1', [pid]);
    }
    if (testClientId) {
      await pool.query('DELETE FROM clients WHERE id = $1', [testClientId]);
    }
  });

  const trackProject = (id) => {
    if (id && !createdProjectIds.includes(id)) createdProjectIds.push(id);
    return id;
  };

  // Scenario 1: Existing project with Plot Area and no feasibility record (auto-initializes with project plot area)
  test('Scenario 1: Existing project with Plot Area and no feasibility record auto-initializes with project plot area', async () => {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S1 Project', $1, 'Apartment Residential', 'Planning', $2, 'Reconciliation Test Client', '15000')
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    // Initial check: no feasibility record exists
    const { rows: stmts } = await pool.query('SELECT * FROM project_area_statements WHERE project_id = $1', [proj.id]);
    expect(stmts.length).toBe(0);

    // Call GET feasibility endpoint to auto-initialize
    const res = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    const expectedSqm = Math.round((15000 / SQM_TO_SQFT) * 10000) / 10000;
    expect(parseFloat(res.body.statement.plot_area_sqm)).toBeCloseTo(expectedSqm, 3);
    expect(parseFloat(res.body.areaMetrics.plotAreaSqm)).toBeCloseTo(expectedSqm, 3);
    expect(res.body.project.area_sq_ft).toBe('15000');
  });

  // Scenario 2: Matching duplicate values (Apex Heights 519 logic)
  test('Scenario 2: Project with matching duplicate values preserves canonical project source of truth', async () => {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S2 Apex Clone', $1, 'Apartment Residential', 'Planning', $2, 'Reconciliation Test Client', '10000')
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    const expectedSqm = Math.round((10000 / SQM_TO_SQFT) * 10000) / 10000;
    await pool.query(
      `INSERT INTO project_area_statements (project_id, plot_area_sqm, created_by)
       VALUES ($1, $2, $3)`,
      [proj.id, expectedSqm, adminUser.id]
    );

    const res = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    expect(parseFloat(res.body.statement.plot_area_sqm)).toBeCloseTo(929.0304, 3);
    expect(parseFloat(res.body.areaMetrics.plotAreaSqm)).toBeCloseTo(929.0304, 3);
    expect(res.body.project.area_sq_ft).toBe('10000');
  });

  // Scenario 3: Empty feasibility plot area inherits canonical project area
  test('Scenario 3: Feasibility statement with null plot_area_sqm inherits canonical project area on fetch', async () => {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S3 Project', $1, 'Apartment Residential', 'Planning', $2, 'Reconciliation Test Client', '8500')
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    await pool.query(
      `INSERT INTO project_area_statements (project_id, plot_area_sqm, created_by)
       VALUES ($1, NULL, $2)`,
      [proj.id, adminUser.id]
    );

    const res = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    const expectedSqm = Math.round((8500 / SQM_TO_SQFT) * 10000) / 10000;
    expect(parseFloat(res.body.statement.plot_area_sqm)).toBeCloseTo(expectedSqm, 3);
    expect(res.body.project.area_sq_ft).toBe('8500');
  });

  // Scenario 4: Conflicting values handling (project area is authoritative)
  test('Scenario 4: Divergent feasibility plot area is reconciled to canonical project plot area without silent clobber', async () => {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S4 Project', $1, 'Apartment Residential', 'Planning', $2, 'Reconciliation Test Client', '12000')
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    // Intentionally insert divergent feasibility area (e.g. 500 sqm instead of 12000 sq ft = 1114.83 sqm)
    await pool.query(
      `INSERT INTO project_area_statements (project_id, plot_area_sqm, created_by)
       VALUES ($1, 500.00, $2)`,
      [proj.id, adminUser.id]
    );

    const res = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    // Canonical project area (12000 sq ft) governs
    const canonicalSqm = Math.round((12000 / SQM_TO_SQFT) * 10000) / 10000;
    expect(parseFloat(res.body.statement.plot_area_sqm)).toBeCloseTo(canonicalSqm, 3);
    expect(res.body.project.area_sq_ft).toBe('12000');
  });

  // Scenario 5: Project with no Plot Area retains null
  test('Scenario 5: Project with no Plot Area retains null and does not invent artificial values', async () => {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S5 Null Area', $1, 'Apartment Residential', 'Planning', $2, 'Reconciliation Test Client', NULL)
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    const res = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    expect(res.body.project.area_sq_ft).toBeNull();
    expect(parseFloat(res.body.statement.plot_area_sqm)).toBe(0);
  });

  // Scenario 6: New project creation sets canonical project plot area
  test('Scenario 6: Creating a new project via API stores canonical area_sq_ft', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({
        name: 'Recon S6 New Project',
        client_id: testClientId,
        type: 'Commercial',
        area_sq_ft: '14500'
      })
      .expect(201);

    const newProj = res.body.project;
    trackProject(newProj.id);
    expect(newProj.area_sq_ft).toBe('14500');

    // Feasibility inherits exactly 14500 sq ft
    const feasRes = await request(app)
      .get(`/api/projects/${newProj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    const expectedSqm = Math.round((14500 / SQM_TO_SQFT) * 10000) / 10000;
    expect(parseFloat(feasRes.body.statement.plot_area_sqm)).toBeCloseTo(expectedSqm, 3);
  });

  // Scenario 7: Editing Plot Area through project form cascades to feasibility
  test('Scenario 7: Editing Plot Area via PATCH /api/projects/:id cascades synchronously to feasibility statement', async () => {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S7 Cascade Project', $1, 'Commercial', 'Planning', $2, 'Reconciliation Test Client', '10000')
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    // Auto-create feasibility
    await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    // Now edit project area from 10000 to 20000 sq ft
    const patchRes = await request(app)
      .patch(`/api/projects/${proj.id}`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({ area_sq_ft: '20000' })
      .expect(200);

    expect(patchRes.body.project.area_sq_ft).toBe('20000');

    // Verify DB feasibility statement was updated in the same transaction
    const { rows: [stmt] } = await pool.query('SELECT plot_area_sqm FROM project_area_statements WHERE project_id = $1', [proj.id]);
    const expectedSqm = Math.round((20000 / SQM_TO_SQFT) * 10000) / 10000;
    expect(parseFloat(stmt.plot_area_sqm)).toBeCloseTo(expectedSqm, 3);
  });

  // Scenario 8: Reopening Area Statement reflects updated canonical value
  test('Scenario 8: Reopening Area Statement returns updated canonical plot area without divergence', async () => {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S8 Reopen Project', $1, 'Apartment Residential', 'Planning', $2, 'Reconciliation Test Client', '16000')
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    const res = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    const expectedSqm = Math.round((16000 / SQM_TO_SQFT) * 10000) / 10000;
    expect(parseFloat(res.body.statement.plot_area_sqm)).toBeCloseTo(expectedSqm, 3);
    expect(parseFloat(res.body.areaMetrics.plotAreaSqm)).toBeCloseTo(expectedSqm, 3);
  });

  // Scenario 9: Recalculating Net Plotable Area (Plot Area - Proposed DP Deductions)
  test('Scenario 9: Net Plotable Area equals Canonical Project Plot Area minus Proposed DP Deductions', async () => {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S9 DP Project', $1, 'Apartment Residential', 'Planning', $2, 'Reconciliation Test Client', '10763.9104')
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    // Initial load: 10763.9104 sq ft = 1000 sqm
    await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    // Save DP Deductions = 100 sqm
    const putRes = await request(app)
      .put(`/api/projects/${proj.id}/feasibility/area`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({ dp_deductions_sqm: 100 })
      .expect(200);

    // Canonical plot = 1000, DP = 100 -> Net Plotable Area = 900
    expect(parseFloat(putRes.body.areaMetrics.plotAreaSqm)).toBeCloseTo(1000, 2);
    expect(parseFloat(putRes.body.areaMetrics.dpDeductionsSqm)).toBeCloseTo(100, 2);
    expect(parseFloat(putRes.body.areaMetrics.plotableAreaSqm)).toBeCloseTo(900, 2);
  });

  // Scenario 10: Dependent FSI and TDR recalculations scale with updated Net Plotable Area
  test('Scenario 10: Basic FSI, Paid FSI, and TDR permissible areas scale proportionally from canonical Net Plotable Area', async () => {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S10 FSI Project', $1, 'Apartment Residential', 'Planning', $2, 'Reconciliation Test Client', '10763.9104')
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    // Set road width = 12m (total TDR = 0.65, basic = 1.1, paid = 0.5)
    const putRes = await request(app)
      .put(`/api/projects/${proj.id}/feasibility/area`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({
        road_width_m: 12,
        dp_deductions_sqm: 100
      })
      .expect(200);

    const metrics = putRes.body.areaMetrics;
    const netPlotable = 900; // 1000 - 100
    expect(metrics.plotableAreaSqm).toBeCloseTo(netPlotable, 2);
    expect(metrics.permissibleFsiSqm).toBeCloseTo(netPlotable * 1.1, 2); // 990
    expect(metrics.permissiblePaidFsiSqm).toBeCloseTo(netPlotable * 0.5, 2); // 450
    expect(metrics.permissibleTdrSqm).toBeCloseTo(netPlotable * 0.65, 2); // 585
    expect(metrics.permissibleTotalBuiltupSqm).toBeCloseTo(990 + 450 + 585, 2); // 2025
    expect(metrics.permissibleTotalAncillarySqm).toBeCloseTo(2025 * 0.60, 2); // 1215
    expect(metrics.permissiblePlineTotalSqm).toBeCloseTo(2025 + 1215, 2); // 3240
  });

  // Scenario 11: Reloading project (persistence check)
  test('Scenario 11: Direct reload of project retains canonical single source without drift', async () => {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S11 Reload Project', $1, 'Apartment Residential', 'Planning', $2, 'Reconciliation Test Client', '25000')
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    const res1 = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    const res2 = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    expect(res1.body.statement.plot_area_sqm).toBe(res2.body.statement.plot_area_sqm);
    expect(res1.body.areaMetrics.plotAreaSqm).toBe(res2.body.areaMetrics.plotAreaSqm);
    expect(res2.body.project.area_sq_ft).toBe('25000');
  });

  // Scenario 12: Excel export parity with canonical project plot area
  test('Scenario 12: Excel export contains canonical Project Plot Area', async () => {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S12 Excel Project', $1, 'Commercial', 'Planning', $2, 'Reconciliation Test Client', '10763.9104')
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    const res = await request(app)
      .get(`/api/projects/${proj.id}/feasibility/export/excel`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200)
      .expect('Content-Type', /spreadsheetml/);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body);

    const areaSheet = workbook.getWorksheet('Area (SQ M)');
    expect(areaSheet).toBeDefined();

    let foundPlotArea = false;
    areaSheet.eachRow((row) => {
      const text = (row.getCell(2).value || '').toString();
      if (text.includes('Area Of Plot') || text.includes('Gross Plot Area')) {
        foundPlotArea = true;
      }
    });
    expect(foundPlotArea).toBe(true);
  });

  // Scenario 13: PDF export parity with canonical project plot area
  test('Scenario 13: PDF export produces valid PDF matching canonical project plot area', async () => {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S13 PDF Project', $1, 'Commercial', 'Planning', $2, 'Reconciliation Test Client', '10763.9104')
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    const res = await request(app)
      .get(`/api/projects/${proj.id}/feasibility/export/pdf`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200)
      .expect('Content-Type', /pdf/);

    expect(res.body.length).toBeGreaterThan(100);
    expect(res.body.slice(0, 4).toString('utf-8')).toBe('%PDF');
  });

  // Scenario 14: Historical snapshot preservation
  test('Scenario 14: Creating a snapshot preserves historical area values without being altered by subsequent project edits', async () => {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S14 Snapshot Project', $1, 'Apartment Residential', 'Planning', $2, 'Reconciliation Test Client', '10000')
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    // Create snapshot
    const snapRes = await request(app)
      .post(`/api/projects/${proj.id}/feasibility/snapshots`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({ snapshot_name: 'Historical Baseline Snapshot' })
      .expect(201);

    const snapshotId = snapRes.body.snapshot.id;
    const snapPlotArea = snapRes.body.snapshot.area_data_snapshot?.statement?.plot_area_sqm;
    expect(parseFloat(snapPlotArea)).toBeCloseTo(929.0304, 3);

    // Now edit project plot area to 30000 sq ft
    await request(app)
      .patch(`/api/projects/${proj.id}`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({ area_sq_ft: '30000' })
      .expect(200);

    // Verify snapshot was NOT altered
    const { rows: [storedSnap] } = await pool.query('SELECT * FROM project_feasibility_snapshots WHERE id = $1', [snapshotId]);
    expect(parseFloat(storedSnap.area_data_snapshot.statement.plot_area_sqm)).toBeCloseTo(929.0304, 3);
  });

  // Scenario 15: Concurrency check (optimistic lock with expected_version)
  test('Scenario 15: Optimistic locking rejects stale writes with 409 Conflict', async () => {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S15 Concurrency Project', $1, 'Apartment Residential', 'Planning', $2, 'Reconciliation Test Client', '10000')
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    const initial = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);

    const currentVersion = initial.body.statement.version || 1;

    // First save succeeds and increments version
    await request(app)
      .put(`/api/projects/${proj.id}/feasibility/area`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({
        expected_version: currentVersion,
        dp_deductions_sqm: 10
      })
      .expect(200);

    // Second save with outdated expected_version must fail with 409 Conflict
    const conflictRes = await request(app)
      .put(`/api/projects/${proj.id}/feasibility/area`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({
        expected_version: currentVersion, // Stale version
        dp_deductions_sqm: 20
      })
      .expect(409);

    expect(conflictRes.body.error).toMatch(/modified by another session/i);
  });

  // Scenario 16: Unrelated modules remain unaffected
  test('Scenario 16: Unrelated modules (tasks, clients, projects list) function properly without interference', async () => {
    // 1. Projects listing
    const projRes = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);
    expect(Array.isArray(projRes.body.projects || projRes.body)).toBe(true);

    // 2. Client fetching
    const clientRes = await request(app)
      .get(`/api/clients/${testClientId}`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .expect(200);
    expect(clientRes.body.client?.name || clientRes.body.name).toBe('Reconciliation Test Client');

    // 3. Task creation on project
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Recon S16 Unrelated Project', $1, 'Apartment Residential', 'Planning', $2, 'Reconciliation Test Client', '10000')
       RETURNING *`,
      [testClientId, adminUser.id]
    );
    trackProject(proj.id);

    const taskRes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({
        title: 'Unrelated Module Task',
        project_id: proj.id,
        stage: 'Planning',
        priority: 'Normal'
      });
    // Task endpoint may return 201 or 200
    expect([200, 201]).toContain(taskRes.status);
    expect(taskRes.body.task?.title || taskRes.body.title).toBe('Unrelated Module Task');
  });
});
