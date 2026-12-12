const request = require('supertest');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const { calculateAreaMetrics, calculateFinancialMetrics } = require('../services/feasibilityEngine');

describe('Phase 7: Excel-Accurate Loading, Inheritance, Precedence & Persistence', () => {
  let adminToken;
  let testProjectId;

  const baseAreaMetrics = calculateAreaMetrics({
    plot_area_sqm: 270,
    dp_deductions_sqm: 0,
    plot_classification: 'nmc',
    road_width_category: '12_15',
    proposed_paid_fsi_factor: 0.5,
    proposed_tdr_factor: 0.545,
    building_use: 'Residential'
  }, []);

  beforeAll(async () => {
    const { rows: [u] } = await pool.query(
      `SELECT id FROM users WHERE role = 'admin' AND is_active = TRUE LIMIT 1`
    );
    adminToken = signToken(u.id);

    const { rows: [c] } = await pool.query('SELECT id FROM clients LIMIT 1');
    const { rows: [p] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ($3, $1, 'Residential', 'Planning', $2, 'Loading Test Client', 2906.28)
       RETURNING id`,
      [c.id, u.id, `Loading Parity Project ${Date.now()}`]
    );
    testProjectId = p.id;
  });

  afterAll(async () => {
    if (testProjectId) {
      await pool.query('DELETE FROM projects WHERE id = $1', [testProjectId]);
    }
    await pool.end();
  });

  describe('1. Percentage Loading (= Base * (1 + pct/100))', () => {
    test('0%, 25% (800 -> 1000), 18%, different percentages & inheritance', () => {
      const units = [
        { id: 1, unit_name: '0% Unit', carpet_area_sqft: 800, loading_source: 'unit', loading_mode: 'percentage', loading_pct: 0, unit_count: 1, rate_per_sqft: 5000 },
        { id: 2, unit_name: '25% Unit', carpet_area_sqft: 800, loading_source: 'unit', loading_mode: 'percentage', loading_pct: 25, unit_count: 2, rate_per_sqft: 5000 },
        { id: 3, unit_name: '18% Unit', carpet_area_sqft: 1000, loading_source: 'unit', loading_mode: 'percentage', loading_pct: 18, unit_count: 1, rate_per_sqft: 6000 },
        { id: 4, unit_name: 'Inherited 25%', carpet_area_sqft: 800, loading_source: 'inherited', loading_mode: 'inherited', unit_count: 1, rate_per_sqft: 5000 }
      ];
      const fin = calculateFinancialMetrics(
        { rr_rate_per_sqm: 24340, default_loading_mode: 'percentage', default_loading_pct: 25 },
        [],
        units,
        baseAreaMetrics
      );

      const byId = Object.fromEntries(fin.evaluatedSalableUnits.map((u) => [u.id, u]));
      expect(byId[1].super_buildup_loading_sqft).toBe(0);
      expect(byId[1].super_buildup_area_sqft).toBe(800);

      expect(byId[2].super_buildup_loading_sqft).toBe(200);
      expect(byId[2].super_buildup_area_sqft).toBe(1000);
      expect(byId[2].unit_price).toBe(5000000);
      expect(byId[2].total_amount).toBe(10000000);

      expect(byId[3].super_buildup_loading_sqft).toBe(180);
      expect(byId[3].super_buildup_area_sqft).toBe(1180);

      expect(byId[4].loading_source).toBe('inherited');
      expect(byId[4].loading_mode).toBe('percentage');
      expect(byId[4].loading_pct).toBe(25);
      expect(byId[4].super_buildup_loading_sqft).toBe(200);
      expect(byId[4].super_buildup_area_sqft).toBe(1000);

      // Total receipts = 4,000,000 + 10,000,000 + 7,080,000 + 5,000,000 = 26,080,000
      expect(fin.totalReceipts).toBe(26080000);
    });
  });

  describe('2. Fixed-Area Loading (= Base + Fixed)', () => {
    test('0 ft², 300 ft² (800 -> 1100), different fixed areas & inheritance', () => {
      const units = [
        { id: 1, unit_name: '0 Fixed', carpet_area_sqft: 800, loading_source: 'unit', loading_mode: 'fixed_sqft', super_buildup_loading_sqft: 0, unit_count: 1, rate_per_sqft: 6000 },
        { id: 2, unit_name: '300 Fixed', carpet_area_sqft: 800, loading_source: 'unit', loading_mode: 'fixed_sqft', super_buildup_loading_sqft: 300, unit_count: 3, rate_per_sqft: 6000 },
        { id: 3, unit_name: 'Inherited 300', carpet_area_sqft: 800, loading_source: 'inherited', loading_mode: 'inherited', unit_count: 1, rate_per_sqft: 6000 }
      ];
      const fin = calculateFinancialMetrics(
        { rr_rate_per_sqm: 24340, default_loading_mode: 'fixed_sqft', default_loading_sqft: 300 },
        [],
        units,
        baseAreaMetrics
      );

      const byId = Object.fromEntries(fin.evaluatedSalableUnits.map((u) => [u.id, u]));
      expect(byId[1].super_buildup_loading_sqft).toBe(0);
      expect(byId[1].super_buildup_area_sqft).toBe(800);

      expect(byId[2].super_buildup_loading_sqft).toBe(300);
      expect(byId[2].super_buildup_area_sqft).toBe(1100);
      expect(byId[2].unit_price).toBe(6600000);
      expect(byId[2].total_amount).toBe(19800000);

      expect(byId[3].loading_source).toBe('inherited');
      expect(byId[3].loading_mode).toBe('fixed_sqft');
      expect(byId[3].super_buildup_loading_sqft).toBe(300);
      expect(byId[3].super_buildup_area_sqft).toBe(1100);
    });
  });

  describe('3. Not Configured Loading (= Base, 0 loading, no stale resurrection)', () => {
    test('Not configured produces 0 loading even if stale super_buildup_area_sqft exists, and preserves unit override', () => {
      const units = [
        { id: 1, unit_name: 'Inherited Not Configured', carpet_area_sqft: 800, super_buildup_area_sqft: 1000, loading_source: 'inherited', unit_count: 1, rate_per_sqft: 5000 },
        { id: 2, unit_name: 'Unit Not Configured', carpet_area_sqft: 800, super_buildup_area_sqft: 1000, super_buildup_loading_sqft: 0, loading_source: 'unit', loading_mode: 'not_configured', unit_count: 1, rate_per_sqft: 5000 },
        { id: 3, unit_name: 'Unit Override 300', carpet_area_sqft: 800, loading_source: 'unit', loading_mode: 'fixed_sqft', super_buildup_loading_sqft: 300, unit_count: 1, rate_per_sqft: 5000 }
      ];
      const fin = calculateFinancialMetrics(
        { rr_rate_per_sqm: 24340, default_loading_mode: null },
        [],
        units,
        baseAreaMetrics
      );

      const byId = Object.fromEntries(fin.evaluatedSalableUnits.map((u) => [u.id, u]));
      expect(byId[1].loading_mode).toBe('not_configured');
      expect(byId[1].super_buildup_loading_sqft).toBe(0);
      expect(byId[1].super_buildup_area_sqft).toBe(800);

      expect(byId[2].loading_mode).toBe('not_configured');
      expect(byId[2].super_buildup_loading_sqft).toBe(0);
      expect(byId[2].super_buildup_area_sqft).toBe(800);

      // Existing unit-level override is NOT erased
      expect(byId[3].loading_mode).toBe('fixed_sqft');
      expect(byId[3].super_buildup_loading_sqft).toBe(300);
      expect(byId[3].super_buildup_area_sqft).toBe(1100);
    });
  });

  describe('4. Precedence, Floor Sync & Persistence Round-Trip (API + DB)', () => {
    test('Saves default percentage (no forced 0), preserves unit overrides across default changes and repeated sync-floors, and reloads identically', async () => {
      // Initialize feasibility
      const initRes = await request(app)
        .get(`/api/projects/${testProjectId}/feasibility`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(initRes.status).toBe(200);

      // Configure 2 floors
      await request(app)
        .put(`/api/projects/${testProjectId}/feasibility/area`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          plot_area_sqm: 270,
          dp_deductions_sqm: 0,
          plot_classification: 'nmc',
          road_width_category: '12_15',
          building_use: 'Residential'
        });

      const fl1 = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/area/floors`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ floor_name: 'First Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, pline_area_sqm: 148.5, is_pline_overridden: true, lobby_area_sqm: 19.65, is_lobby_overridden: true, no_of_units: 2 });
      expect(fl1.status).toBe(201);

      const fl2 = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/area/floors`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ floor_name: 'Second Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, pline_area_sqm: 148.5, is_pline_overridden: true, lobby_area_sqm: 19.65, is_lobby_overridden: true, no_of_units: 2 });
      expect(fl2.status).toBe(201);

      // Sync floors -> both rows start as 'inherited'
      const sync1 = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/financial/salable-units/sync-floors`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(sync1.status).toBe(200);
      expect(sync1.body.salableUnits.length).toBe(2);

      const unit1Id = sync1.body.salableUnits[0].id;
      const unit2Id = sync1.body.salableUnits[1].id;

      // Override Unit 1 to Fixed Area 300 ft² (unit-level override), keep Unit 2 inherited
      const editU1 = await request(app)
        .put(`/api/projects/${testProjectId}/feasibility/financial/salable-units/${unit1Id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ loading_source: 'unit', loading_mode: 'fixed_sqft', super_buildup_loading_sqft: 300, rate_per_sqft: 6000 });
      expect(editU1.status).toBe(200);

      // Set project default to Percentage 25%
      const finUpd = await request(app)
        .put(`/api/projects/${testProjectId}/feasibility/financial`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ default_loading_mode: 'percentage', default_loading_pct: 25, default_loading_sqft: null });
      expect(finUpd.status).toBe(200);

      // Repeated sync-floors must preserve Unit 1's 300 ft² override and apply 25% to Unit 2!
      const sync2 = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/financial/salable-units/sync-floors`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(sync2.status).toBe(200);

      // Reload via GET /feasibility
      const reloadRes = await request(app)
        .get(`/api/projects/${testProjectId}/feasibility`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(reloadRes.status).toBe(200);
      expect(reloadRes.body.financial.default_loading_mode).toBe('percentage');
      expect(Number(reloadRes.body.financial.default_loading_pct)).toBe(25);

      const evalUnits = reloadRes.body.financialMetrics.evaluatedSalableUnits;
      const u1 = evalUnits.find((u) => u.id === unit1Id);
      const u2 = evalUnits.find((u) => u.id === unit2Id);

      // Unit 1 retained Fixed 300 ft² override
      expect(u1.loading_source).toBe('unit');
      expect(u1.loading_mode).toBe('fixed_sqft');
      expect(u1.super_buildup_loading_sqft).toBe(300);

      // Unit 2 inherited 25%
      expect(u2.loading_source).toBe('inherited');
      expect(u2.loading_mode).toBe('percentage');
      expect(u2.loading_pct).toBe(25);
      expect(u2.super_buildup_loading_sqft).toBeCloseTo(u2.carpet_area_sqft * 0.25, 1);
    });
  });
});
