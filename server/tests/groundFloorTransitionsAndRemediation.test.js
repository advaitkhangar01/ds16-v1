// server/tests/groundFloorTransitionsAndRemediation.test.js
// Verifies all 8 Ground Floor classification transitions, parking-only invariants,
// upper-floor manual property preservation, and RCC structural stage preservation.

const request = require('supertest');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');

describe('Audit 70 Remediation — Ground Floor Classification Transitions & Structural Safety', () => {
  let adminToken;
  let adminId;
  let clientId;
  let projectId;

  beforeAll(async () => {
    const { rows: [admin] } = await pool.query(
      "SELECT id FROM users WHERE role = 'admin' AND is_active = true LIMIT 1"
    );
    adminId = admin.id;
    adminToken = signToken(adminId);

    const { rows: [cl] } = await pool.query(
      "INSERT INTO clients (name) VALUES ('GF Transition Client') RETURNING id"
    );
    clientId = cl.id;

    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, client_name, type, status, area_sq_ft, created_by)
       VALUES ('GF Transition Project', $1, 'GF Transition Client', 'Apartment Residential', 'in_progress', '10763.9104', $2)
       RETURNING id`,
      [clientId, adminId]
    );
    projectId = proj.id;

    // Initialize feasibility statement & baseline floors
    await request(app)
      .get(`/api/projects/${projectId}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
  });

  afterAll(async () => {
    if (projectId) await pool.query('DELETE FROM projects WHERE id = $1', [projectId]);
    if (clientId) await pool.query('DELETE FROM clients WHERE id = $1', [clientId]);
    await pool.end();
  });

  async function applyTimelineAndReconcile(config) {
    const cfgRes = await request(app)
      .post(`/api/projects/${projectId}/timeline/config`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        floors_above_ground: 3,
        has_terrace_tank_slab: true,
        ...config
      });
    expect(cfgRes.status).toBe(200);

    const recRes = await request(app)
      .post(`/api/projects/${projectId}/feasibility/area/reconcile-floors`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(recRes.status).toBe(200);

    const feasRes = await request(app)
      .get(`/api/projects/${projectId}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(feasRes.status).toBe(200);
    return { cfg: cfgRes.body, feas: feasRes.body };
  }

  function expectParkingGroundFloor(gf) {
    expect(gf).toBeDefined();
    expect(gf.floor_type).toBe('parking');
    expect(gf.usage_type).toBe('Parking');
    expect(gf.is_parking).toBe(true);
    expect(gf.pline_area_sqm).toBe(0);
    expect(gf.height_meters).toBe(0);
    expect(gf.lobby_area_sqm).toBe(0);
    expect(gf.no_of_units).toBe(0);
    expect(gf.area_for_1_unit_raw).toBeNull();
  }

  function expectHabitableGroundFloor(gf, expectedUsage, expectedMinHeight) {
    expect(gf).toBeDefined();
    expect(gf.floor_type).toBe('habitable');
    expect(gf.usage_type).toBe(expectedUsage);
    expect(gf.is_parking).toBe(false);
    expect(gf.pline_area_sqm).toBeGreaterThan(0);
    expect(gf.height_meters).toBe(expectedMinHeight);
    expect(gf.no_of_units).toBeGreaterThanOrEqual(1);
    expect(gf.area_for_1_unit_raw).not.toBeNull();
  }

  test('All 8 Ground Floor transitions update classification, preserve upper floors & structural slabs, and avoid duplicates', async () => {
    // Seed Stilt Parking first and set a custom unit count on 1st Floor to verify upper-floor preservation
    let state = await applyTimelineAndReconcile({
      ground_floor_config: 'stilt',
      has_stilt_parking: true,
      building_type: 'Residential'
    });
    const firstFloor = state.feas.floors.find((f) => f.floor_key === 'floor_1');
    expect(firstFloor).toBeDefined();
    await pool.query('UPDATE project_area_floors SET no_of_units = 4 WHERE id = $1', [firstFloor.id]);
    const initialFloorCount = state.feas.floors.length;

    // 1. Stilt Parking -> Residential
    state = await applyTimelineAndReconcile({
      ground_floor_config: 'residential',
      has_stilt_parking: false,
      building_type: 'Residential'
    });
    expectHabitableGroundFloor(state.feas.floors.find((f) => f.floor_key === 'ground_floor'), 'Residential', 3);
    expect(state.feas.floors.length).toBe(initialFloorCount);
    expect(state.feas.floors.find((f) => f.floor_key === 'floor_1').no_of_units).toBe(4);

    // 4. Residential -> Stilt Parking
    state = await applyTimelineAndReconcile({
      ground_floor_config: 'stilt',
      has_stilt_parking: true,
      building_type: 'Residential'
    });
    expectParkingGroundFloor(state.feas.floors.find((f) => f.floor_key === 'ground_floor'));

    // 2. Stilt Parking -> Commercial
    state = await applyTimelineAndReconcile({
      ground_floor_config: 'commercial_shops',
      has_stilt_parking: false,
      building_type: 'Commercial'
    });
    expectHabitableGroundFloor(state.feas.floors.find((f) => f.floor_key === 'ground_floor'), 'Commercial', 3.6);

    // 5. Commercial -> Stilt Parking
    state = await applyTimelineAndReconcile({
      ground_floor_config: 'stilt',
      has_stilt_parking: true,
      building_type: 'Commercial'
    });
    expectParkingGroundFloor(state.feas.floors.find((f) => f.floor_key === 'ground_floor'));

    // 3. Stilt Parking -> Mixed-use
    state = await applyTimelineAndReconcile({
      ground_floor_config: 'mixed',
      has_stilt_parking: false,
      building_type: 'Mixed Use'
    });
    expectHabitableGroundFloor(state.feas.floors.find((f) => f.floor_key === 'ground_floor'), 'Residential', 3);

    // 6. Mixed-use -> Stilt Parking
    state = await applyTimelineAndReconcile({
      ground_floor_config: 'stilt',
      has_stilt_parking: true,
      building_type: 'Mixed Use'
    });
    expectParkingGroundFloor(state.feas.floors.find((f) => f.floor_key === 'ground_floor'));

    // 7. Parking + Security/Guard Rooms (stilt=true) -> Residential
    state = await applyTimelineAndReconcile({
      ground_floor_config: 'parking_and_rooms',
      has_stilt_parking: true,
      building_type: 'Residential'
    });
    expectParkingGroundFloor(state.feas.floors.find((f) => f.floor_key === 'ground_floor'));

    state = await applyTimelineAndReconcile({
      ground_floor_config: 'residential',
      has_stilt_parking: false,
      building_type: 'Residential'
    });
    expectHabitableGroundFloor(state.feas.floors.find((f) => f.floor_key === 'ground_floor'), 'Residential', 3);

    // 8. Residential -> Parking + Security/Guard Rooms (stilt=true)
    state = await applyTimelineAndReconcile({
      ground_floor_config: 'parking_and_rooms',
      has_stilt_parking: true,
      building_type: 'Residential'
    });
    expectParkingGroundFloor(state.feas.floors.find((f) => f.floor_key === 'ground_floor'));
    expect(state.feas.floors.length).toBe(initialFloorCount);
    expect(state.feas.floors.find((f) => f.floor_key === 'floor_1').no_of_units).toBe(4);

    // Verify structural RCC stages & slabs are preserved in timeline_tasks
    const { rows: rccTasks } = await pool.query(
      "SELECT activity_key FROM timeline_tasks WHERE project_id = $1 AND activity_key IN ('RCC:GROUND:COL_CONCRETING', 'RCC:FLOOR_1:SLAB_SHUTTERING', 'RCC:FLOOR_3:SLAB_CONCRETING')",
      [projectId]
    );
    const keys = rccTasks.map((r) => r.activity_key);
    expect(keys).toContain('RCC:GROUND:COL_CONCRETING');
    expect(keys).toContain('RCC:FLOOR_1:SLAB_SHUTTERING');
    expect(keys).toContain('RCC:FLOOR_3:SLAB_CONCRETING');
  });
});
