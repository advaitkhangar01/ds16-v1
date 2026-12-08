// server/tests/plotAreaConverterAndLobbyIsolation.test.js
// Tests for:
// 1. Bidirectional Sq. Mtr. / Sq. Ft. Plot Area conversion, validation, canonical storage, and downstream recalculation
// 2. Lobby Percentage <-> Mixed-Use FSI Allocation validation isolation

const request = require('supertest');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const { SQM_TO_SQFT, calculateAreaMetrics, validateAreaStatementInputs } = require('../services/feasibilityEngine');

// Mirror centralized client converter functions using identical SQM_TO_SQFT constant
function sqmToSqft(sqm) {
  if (sqm === '' || sqm === null || sqm === undefined) return null;
  const num = Number(sqm);
  if (!Number.isFinite(num)) return null;
  return num * SQM_TO_SQFT;
}
function sqftToSqm(sqft) {
  if (sqft === '' || sqft === null || sqft === undefined) return null;
  const num = Number(sqft);
  if (!Number.isFinite(num)) return null;
  return num / SQM_TO_SQFT;
}
function parseStrictAreaInput(raw, { allowZero = false, allowEmpty = false } = {}) {
  const str = raw === undefined || raw === null ? '' : String(raw).trim();
  if (str === '') {
    return allowEmpty
      ? { valid: true, isEmpty: true, value: null, error: null }
      : { valid: false, isEmpty: true, value: null, error: 'Plot Area is required.' };
  }
  if (!/^-?\d+(\.\d+)?$/.test(str)) {
    return { valid: false, isEmpty: false, value: null, error: 'Enter a valid numeric area value.' };
  }
  const num = Number(str);
  if (!Number.isFinite(num)) return { valid: false, isEmpty: false, value: null, error: 'Enter a valid finite area value.' };
  if (num < 0) return { valid: false, isEmpty: false, value: null, error: 'Plot Area cannot be negative.' };
  if (!allowZero && num === 0) return { valid: false, isEmpty: false, value: null, error: 'Plot Area must be greater than zero.' };
  return { valid: true, isEmpty: false, value: num, error: null };
}

describe('Bidirectional Plot Area Converter & Lobby/Mixed-Use Validation Isolation', () => {
  let adminToken;
  let adminUserId;
  let clientId;
  const createdProjectIds = [];

  beforeAll(async () => {
    const { rows: [user] } = await pool.query("SELECT id FROM users WHERE role = 'admin' AND is_active = true LIMIT 1");
    adminUserId = user.id;
    adminToken = signToken(adminUserId);
    const { rows: [cl] } = await pool.query(
      "INSERT INTO clients (name) VALUES ('Converter Audit Client') RETURNING id"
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

  async function createProject(name, areaSqft = '10000') {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, client_name, type, status, area_sq_ft, created_by)
       VALUES ($1, $2, 'Converter Audit Client', 'Apartment Residential', 'in_progress', $3, $4)
       RETURNING *`,
      [name, clientId, areaSqft, adminUserId]
    );
    createdProjectIds.push(proj.id);
    return proj;
  }

  test('1. Bidirectional converter math, precision preservation, and validation edge cases', () => {
    // 25,000 Sq. Ft. = 2,322.5760 Sq. Mtr.
    const sqmFrom25k = sqftToSqm(25000);
    expect(Math.round(sqmFrom25k * 10000) / 10000).toBe(2322.576);
    expect(Math.round(sqmToSqft(sqmFrom25k) * 100) / 100).toBe(25000);

    // Repeated switching preserves underlying value within precision
    let valSqm = 1234.5678;
    for (let i = 0; i < 5; i++) {
      const sqft = sqmToSqft(valSqm);
      valSqm = sqftToSqm(sqft);
    }
    expect(Math.abs(valSqm - 1234.5678)).toBeLessThan(1e-9);

    // Large and small plots
    expect(Math.round(sqmToSqft(50000) * 100) / 100).toBe(538195.52);
    expect(Math.round(sqftToSqm(150) * 10000) / 10000).toBe(13.9355);

    // Validation: empty, zero, negative, malformed
    expect(parseStrictAreaInput('')).toMatchObject({ valid: false, isEmpty: true });
    expect(parseStrictAreaInput('', { allowEmpty: true })).toMatchObject({ valid: true, isEmpty: true, value: null });
    expect(parseStrictAreaInput('0')).toMatchObject({ valid: false });
    expect(parseStrictAreaInput('0', { allowZero: true })).toMatchObject({ valid: true, value: 0 });
    expect(parseStrictAreaInput('-10')).toMatchObject({ valid: false });
    expect(parseStrictAreaInput('12abc')).toMatchObject({ valid: false });
    expect(parseStrictAreaInput('1.2.3')).toMatchObject({ valid: false });
    expect(parseStrictAreaInput('500.25')).toMatchObject({ valid: true, value: 500.25 });
  });

  test('2. Canonical Sq. Mtr. persistence via PATCH /api/projects/:id, reload, Area Statement sync, and downstream FSI/Ancillary', async () => {
    const proj = await createProject('Bidirectional Plot Area Sync Project', '10000');

    // Initialize feasibility
    const initRes = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(initRes.status).toBe(200);

    // Reject negative and invalid plot_area_sqm
    const negRes = await request(app)
      .patch(`/api/projects/${proj.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ plot_area_sqm: -50 });
    expect(negRes.status).toBe(400);

    const zeroRes = await request(app)
      .patch(`/api/projects/${proj.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ plot_area_sqm: 0 });
    expect(zeroRes.status).toBe(400);

    // Persist canonical Sq. Mtr. = 2322.5760 (25,000 Sq. Ft.)
    const patchRes = await request(app)
      .patch(`/api/projects/${proj.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ plot_area_sqm: 2322.576 });
    expect(patchRes.status).toBe(200);
    expect(Number(patchRes.body.project.area_sq_ft)).toBeCloseTo(25000, 2);

    // Reload feasibility and verify canonical Sq. Mtr. + downstream FSI & Ancillary
    const reloadRes = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reloadRes.status).toBe(200);
    expect(Number(reloadRes.body.statement.plot_area_sqm)).toBe(2322.576);
    expect(reloadRes.body.areaMetrics.plotAreaSqm).toBe(2322.576);
    expect(reloadRes.body.areaMetrics.permissibleFsiSqm).toBeCloseTo(2322.576 * 1.1, 2);
    expect(reloadRes.body.areaMetrics.permissibleResidentialAncillarySqm).toBeGreaterThan(0);
  });

  test('3. Lobby % edit on Mixed Use (100% / 0%) succeeds in preview without Mixed-Use error, while Save still enforces strict Mixed-Use rule', async () => {
    const proj = await createProject('Mixed Use 100-0 Isolation Project', '10763.9104');
    await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);

    // Simulate legacy/invalid Mixed Use (100% Res / 0% Comm) statement in DB
    await pool.query(
      `UPDATE project_area_statements
       SET building_use = 'Mixed Use', primary_fsi_residential_pct = 100, primary_fsi_commercial_pct = 0, road_width_m = 12, road_width_category = '12_15'
       WHERE project_id = $1`,
      [proj.id]
    );

    const beforeRes = await request(app)
      .get(`/api/projects/${proj.id}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(beforeRes.status).toBe(200);
    const baseStmt = beforeRes.body.statement;
    const baseMetrics = beforeRes.body.areaMetrics;

    // Preview with skipMixedAllocValidation: true when changing Lobby % (15 -> 20 -> 0 -> 25)
    for (const pct of [20, 0, 25]) {
      const prevRes = await request(app)
        .post(`/api/projects/${proj.id}/feasibility/preview`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          statement: { ...baseStmt, lobby_area_pct: pct },
          floors: beforeRes.body.floors,
          skipMixedAllocValidation: true
        });
      expect(prevRes.status).toBe(200);
      expect(prevRes.body.areaMetrics.lobbyAreaPct).toBe(pct);
      // Cross-calculation integrity: non-lobby metrics remain unchanged
      expect(prevRes.body.areaMetrics.plotAreaSqm).toBe(baseMetrics.plotAreaSqm);
      expect(prevRes.body.areaMetrics.primaryFsiResidentialPct).toBe(100);
      expect(prevRes.body.areaMetrics.primaryFsiCommercialPct).toBe(0);
      expect(prevRes.body.areaMetrics.basicFsiFactor).toBe(baseMetrics.basicFsiFactor);
      expect(prevRes.body.areaMetrics.paidFsiFactor).toBe(baseMetrics.paidFsiFactor);
      expect(prevRes.body.areaMetrics.eligibleRegularTdrFactor).toBe(baseMetrics.eligibleRegularTdrFactor);
      expect(prevRes.body.areaMetrics.eligibleSlumTdrFactor).toBe(baseMetrics.eligibleSlumTdrFactor);
      expect(prevRes.body.areaMetrics.eligibleTdrFactor).toBe(baseMetrics.eligibleTdrFactor);
      expect(prevRes.body.areaMetrics.totalProposedTdrFactor).toBe(baseMetrics.totalProposedTdrFactor);
      expect(prevRes.body.areaMetrics.proposedTotalFsi).toBe(baseMetrics.proposedTotalFsi);
      expect(prevRes.body.areaMetrics.proposedResidentialAncillarySqm).toBe(baseMetrics.proposedResidentialAncillarySqm);
      expect(prevRes.body.areaMetrics.proposedCommercialAncillarySqm).toBe(baseMetrics.proposedCommercialAncillarySqm);
    }

    // Genuine Mixed-Use validation on PUT /area (Save) is NOT weakened
    const saveInvalidRes = await request(app)
      .put(`/api/projects/${proj.id}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        building_use: baseStmt.building_use,
        primary_fsi_residential_pct: baseStmt.primary_fsi_residential_pct,
        primary_fsi_commercial_pct: baseStmt.primary_fsi_commercial_pct,
        lobby_area_pct: 20
      });
    expect(saveInvalidRes.status).toBe(400);
    expect(saveInvalidRes.body.error).toMatch(/Mixed Use/i);

    // Valid Mixed-Use allocations (60/40 and 80/20) work cleanly
    for (const [resPct, commPct] of [[60, 40], [80, 20]]) {
      const validSave = await request(app)
        .put(`/api/projects/${proj.id}/feasibility/area`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          building_use: 'Mixed Use',
          primary_fsi_residential_pct: resPct,
          primary_fsi_commercial_pct: commPct,
          lobby_area_pct: 18
        });
      expect(validSave.status).toBe(200);
      expect(validSave.body.areaMetrics.primaryFsiResidentialPct).toBe(resPct);
      expect(validSave.body.areaMetrics.primaryFsiCommercialPct).toBe(commPct);
      expect(validSave.body.areaMetrics.lobbyAreaPct).toBe(18);
    }
  });

  test('4. Manual lobby override preservation and reset-to-calculated', () => {
    const stmt = { plot_area_sqm: 1000, dp_deductions_sqm: 0, basic_fsi_factor: 1.1, paid_fsi_factor: 0.5, road_width_m: 12, lobby_area_pct: 20 };
    const floors = [
      { id: 1, floor_name: '1st Floor', floor_type: 'habitable', usage_type: 'Residential', is_active: true, is_lobby_overridden: true, lobby_area_sqm: 50 },
      { id: 2, floor_name: '2nd Floor', floor_type: 'habitable', usage_type: 'Residential', is_active: true, is_lobby_overridden: false, lobby_area_sqm: 0 }
    ];
    const m1 = calculateAreaMetrics(stmt, floors);
    expect(m1.evaluatedFloors[0].lobby_area_sqm).toBe(50);
    expect(m1.evaluatedFloors[1].lobby_area_sqm).toBe(m1.evaluatedFloors[1].calculated_lobby_sqm);

    // Reset floor 1 to calculated
    const m2 = calculateAreaMetrics(stmt, [{ ...floors[0], is_lobby_overridden: false }, floors[1]]);
    expect(m2.evaluatedFloors[0].lobby_area_sqm).toBe(m2.evaluatedFloors[0].calculated_lobby_sqm);

    // Invalid Mixed-Use totals rejected by validateAreaStatementInputs
    expect(validateAreaStatementInputs({ building_use: 'Mixed Use', primary_fsi_residential_pct: 70, primary_fsi_commercial_pct: 20 }).valid).toBe(false);
  });
});
