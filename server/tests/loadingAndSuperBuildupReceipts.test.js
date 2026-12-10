const request = require('supertest');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const {
  SQM_TO_SQFT,
  calculateAreaMetrics,
  calculateFinancialMetrics
} = require('../services/feasibilityEngine');

describe('Financial Viability Receipts — Base Area, Loading & Super Built-up Area', () => {
  let adminToken;
  let testProjectId;

  beforeAll(async () => {
    const { rows: [u] } = await pool.query(
      `SELECT id, name, role, username FROM users WHERE role = 'admin' AND is_active = TRUE LIMIT 1`
    );
    adminToken = signToken(u.id);

    const { rows: [c] } = await pool.query('SELECT id FROM clients LIMIT 1');
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_name, client_id, type, location, area_sq_ft, status, created_by)
       VALUES ('Test Loading & SuperBup Multi-Floor', 'Test Client', $2, 'Residential', 'Nagpur', 5000, 'in_progress', $1)
       RETURNING id`,
      [u.id, c.id]
    );
    testProjectId = proj.id;
  });

  afterAll(async () => {
    if (testProjectId) {
      await pool.query('DELETE FROM projects WHERE id = $1', [testProjectId]);
    }
    await pool.end();
  });

  test('1. Engine unit tests: percentage, fixed-area, inherited, zero-loading, and multi-floor mixed configs', () => {
    const areaMetrics = calculateAreaMetrics({
      plot_area_sqm: 500,
      basic_fsi_factor: 1.1,
      ancillary_residential_pct: 60
    }, [
      { id: 101, floor_name: '1st Floor', floor_type: 'habitable', pline_area_sqm: 280, lobby_area_sqm: 15, no_of_units: 4, usage_type: 'Residential' },
      { id: 102, floor_name: '2nd Floor', floor_type: 'habitable', pline_area_sqm: 260, lobby_area_sqm: 15, no_of_units: 4, usage_type: 'Residential' },
      { id: 103, floor_name: '3rd Floor', floor_type: 'habitable', pline_area_sqm: 240, lobby_area_sqm: 15, no_of_units: 2, usage_type: 'Commercial' },
      { id: 104, floor_name: '4th Floor', floor_type: 'habitable', pline_area_sqm: 200, lobby_area_sqm: 10, no_of_units: 2, usage_type: 'Residential' }
    ]);

    const financial = {
      rr_rate_per_sqm: 10000,
      default_loading_mode: 'percentage',
      default_loading_pct: 25
    };

    const salableUnits = [
      // Floor 1: Inherited 25%
      { id: 1, source_floor_id: 101, unit_name: '1st Floor Units', loading_source: 'inherited', rate_per_sqft: 4800, landowner_unit_count: 0 },
      // Floor 2: Manual Fixed 150 ft²
      { id: 2, source_floor_id: 102, unit_name: '2nd Floor Units', loading_source: 'unit', loading_mode: 'fixed_sqft', super_buildup_loading_sqft: 150, rate_per_sqft: 5000, landowner_unit_count: 0 },
      // Floor 3: Manual Percentage 30%
      { id: 3, source_floor_id: 103, unit_name: '3rd Floor Units', loading_source: 'unit', loading_mode: 'percentage', loading_pct: 30, rate_per_sqft: 6500, landowner_unit_count: 0 },
      // Floor 4: Explicit Zero Loading
      { id: 4, source_floor_id: 104, unit_name: '4th Floor Units', loading_source: 'unit', loading_mode: 'fixed_sqft', super_buildup_loading_sqft: 0, rate_per_sqft: 4500, landowner_unit_count: 0 }
    ];

    const fm = calculateFinancialMetrics(financial, [], salableUnits, areaMetrics);
    expect(fm.evaluatedSalableUnits).toHaveLength(4);

    const [u1, u2, u3, u4] = fm.evaluatedSalableUnits;

    // Inherited 25%
    expect(u1.loading_source).toBe('inherited');
    expect(u1.loading_inherited_from).toBe('Financial Viability Default');
    expect(u1.loading_mode).toBe('percentage');
    expect(u1.loading_pct).toBe(25);
    expect(u1.super_buildup_loading_sqft).toBeCloseTo(u1.carpet_area_sqft * 0.25, 1);
    expect(u1.super_buildup_area_sqft).toBeCloseTo(u1.carpet_area_sqft * 1.25, 1);
    expect(u1.unit_price).toBeCloseTo(u1.super_buildup_area_sqft_exact * 4800, 1);

    // Fixed 150 ft²
    expect(u2.loading_source).toBe('unit');
    expect(u2.loading_mode).toBe('fixed_sqft');
    expect(u2.super_buildup_loading_sqft).toBe(150);
    expect(u2.super_buildup_area_sqft).toBeCloseTo(u2.carpet_area_sqft + 150, 2);
    expect(u2.unit_price).toBeCloseTo(u2.super_buildup_area_sqft_exact * 5000, 1);

    // Manual 30%
    expect(u3.loading_source).toBe('unit');
    expect(u3.loading_mode).toBe('percentage');
    expect(u3.loading_pct).toBe(30);
    expect(u3.super_buildup_area_sqft).toBeCloseTo(u3.carpet_area_sqft * 1.30, 1);
    expect(u3.unit_price).toBeCloseTo(u3.super_buildup_area_sqft_exact * 6500, 1);

    // Explicit zero loading
    expect(u4.super_buildup_loading_sqft).toBe(0);
    expect(u4.is_loading_configured).toBe(false);
    expect(u4.super_buildup_area_sqft).toBeCloseTo(u4.carpet_area_sqft, 2);

    const expectedTotalReceipts =
      u1.unit_price * 4 + u2.unit_price * 4 + u3.unit_price * 2 + u4.unit_price * 2;
    expect(fm.totalReceipts).toBeCloseTo(expectedTotalReceipts, 2);
  });

  test('2. API multi-floor sync, inheritance, manual override preservation, and reload persistence', async () => {
    const initRes = await request(app)
      .get(`/api/projects/${testProjectId}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(initRes.status).toBe(200);

    await request(app)
      .put(`/api/projects/${testProjectId}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        plot_area_sqm: 532.2743,
        basic_fsi_factor: 1.1,
        ancillary_residential_pct: 60
      });

    // Add 2 habitable floors with different areas and unit counts
    const f1Res = await request(app)
      .post(`/api/projects/${testProjectId}/feasibility/area/floors`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ floor_name: '1st Floor', floor_type: 'habitable', height_meters: 3, pline_area_sqm: 284.8916, lobby_area_sqm: 19.94, no_of_units: 4, usage_type: 'Residential' });
    expect([200, 201]).toContain(f1Res.status);

    const f2Res = await request(app)
      .post(`/api/projects/${testProjectId}/feasibility/area/floors`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ floor_name: '2nd Floor', floor_type: 'habitable', height_meters: 3, pline_area_sqm: 250.0, lobby_area_sqm: 15.0, no_of_units: 3, usage_type: 'Residential' });
    expect([200, 201]).toContain(f2Res.status);

    // 2a. Initially no default loading -> sync-floors creates inherited rows with 0 loading (no fabricated value)
    const syncZeroRes = await request(app)
      .post(`/api/projects/${testProjectId}/feasibility/financial/salable-units/sync-floors`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(syncZeroRes.status).toBe(200);
    expect(syncZeroRes.body.salableUnits).toHaveLength(2);
    syncZeroRes.body.salableUnits.forEach((u) => {
      expect(u.loading_source).toBe('inherited');
      expect(u.super_buildup_loading_sqft).toBe(0);
      expect(u.is_loading_configured).toBe(false);
      expect(u.super_buildup_area_sqft).toBeCloseTo(u.carpet_area_sqft, 2);
    });

    // 2b. Configure project default loading = 25% -> inherited floors automatically pick up 25%
    const setDefaultRes = await request(app)
      .put(`/api/projects/${testProjectId}/feasibility/financial`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        default_loading_mode: 'percentage',
        default_loading_pct: 25
      });
    expect(setDefaultRes.status).toBe(200);
    setDefaultRes.body.financialMetrics.evaluatedSalableUnits.forEach((u) => {
      expect(u.loading_source).toBe('inherited');
      expect(u.loading_mode).toBe('percentage');
      expect(u.loading_pct).toBe(25);
      expect(u.super_buildup_loading_sqft).toBeCloseTo(u.carpet_area_sqft * 0.25, 1);
      expect(u.super_buildup_area_sqft).toBeCloseTo(u.carpet_area_sqft * 1.25, 1);
    });

    // 2c. Manually override Floor 2 to Fixed 200 ft² and set rate on both
    const unitsAfterDefault = setDefaultRes.body.financialMetrics.evaluatedSalableUnits;
    const floor1Unit = unitsAfterDefault.find((u) => u.unit_name.includes('1st Floor'));
    const floor2Unit = unitsAfterDefault.find((u) => u.unit_name.includes('2nd Floor'));

    await request(app)
      .put(`/api/projects/${testProjectId}/feasibility/financial/salable-units/${floor1Unit.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        source_floor_id: floor1Unit.source_floor_id,
        unit_name: floor1Unit.unit_name,
        loading_mode: 'inherited',
        loading_source: 'inherited',
        rate_per_sqft: 4800
      });

    await request(app)
      .put(`/api/projects/${testProjectId}/feasibility/financial/salable-units/${floor2Unit.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        source_floor_id: floor2Unit.source_floor_id,
        unit_name: floor2Unit.unit_name,
        loading_mode: 'fixed_sqft',
        loading_source: 'unit',
        super_buildup_loading_sqft: 200,
        rate_per_sqft: 5200
      });

    // 2d. Repeated sync-floors must NOT duplicate rows and must preserve Floor 2 manual override & Floor 1 inherited 25%
    const resyncRes = await request(app)
      .post(`/api/projects/${testProjectId}/feasibility/financial/salable-units/sync-floors`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(resyncRes.status).toBe(200);
    expect(resyncRes.body.salableUnits).toHaveLength(2);

    // 2e. Reload via GET and verify persistence & calculations
    const reloadRes = await request(app)
      .get(`/api/projects/${testProjectId}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reloadRes.status).toBe(200);
    const reloadedUnits = reloadRes.body.financialMetrics.evaluatedSalableUnits;
    const r1 = reloadedUnits.find((u) => u.id === floor1Unit.id);
    const r2 = reloadedUnits.find((u) => u.id === floor2Unit.id);

    expect(r1.loading_source).toBe('inherited');
    expect(r1.loading_pct).toBe(25);
    expect(r1.super_buildup_area_sqft).toBeCloseTo(r1.carpet_area_sqft * 1.25, 1);
    expect(r1.unit_price).toBeCloseTo(r1.super_buildup_area_sqft_exact * 4800, 1);

    expect(r2.loading_source).toBe('unit');
    expect(r2.loading_mode).toBe('fixed_sqft');
    expect(r2.super_buildup_loading_sqft).toBe(200);
    expect(r2.super_buildup_area_sqft).toBeCloseTo(r2.carpet_area_sqft + 200, 2);
    expect(r2.unit_price).toBeCloseTo(r2.super_buildup_area_sqft_exact * 5200, 1);

    expect(reloadRes.body.financialMetrics.totalReceipts).toBeCloseTo(
      r1.unit_price * 4 + r2.unit_price * 3,
      2
    );
  });
});
