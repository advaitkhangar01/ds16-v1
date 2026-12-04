const request = require('supertest');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const { generateStandardFloorHierarchy } = require('../services/buildingHierarchyService');
const { generateDraftActivities } = require('../services/timelineGenerator');

describe('Four Feasibility Defects — Cross-Module End-to-End Verification', () => {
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

    const { rows: [clientRow] } = await pool.query(
      "INSERT INTO clients (name, email) VALUES ('FourDefects Test Client', 'fourdefects@example.com') RETURNING id"
    );
    clientId = clientRow.id;

    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_name, client_id, type, location, area_sq_ft, status, created_by)
       VALUES ('FourDefects Tower', 'FourDefects Test Client', $1, 'Mixed Use', 'Nagpur', '10763.91', 'in_progress', $2)
       RETURNING id`,
      [clientId, adminId]
    );
    projectId = proj.id;
  });

  afterAll(async () => {
    if (projectId) await pool.query('DELETE FROM projects WHERE id = $1', [projectId]);
    if (clientId) await pool.query('DELETE FROM clients WHERE id = $1', [clientId]);
    await pool.end();
  });

  test('1. Ground Floor Stilt Parking + Security/Guard Rooms = Parking-Only (0 P-Line/Height/Lobby/Units) while preserving structural slab & habitable commercial/residential options', async () => {
    const stiltFloors = generateStandardFloorHierarchy({
      floors_above_ground: 4,
      ground_floor_config: 'parking_and_rooms',
      has_stilt_parking: true,
      building_type: 'Residential'
    });
    expect(stiltFloors[0].floor_key).toBe('ground_floor');
    expect(stiltFloors[0].floor_name).toBe('Stilt Parking');
    expect(stiltFloors[0].floor_type).toBe('parking');
    expect(stiltFloors[0].height_meters).toBe(0);
    expect(stiltFloors[0].no_of_units).toBe(0);

    // Structural slab still generated in timeline
    const timeline = generateDraftActivities({
      floors_above_ground: 4,
      ground_floor_config: 'parking_and_rooms',
      has_stilt_parking: true,
      start_date: '2026-01-01'
    });
    const gfTasks = timeline.filter((t) => t.floor_zone === 'Ground Floor (Stilt)' && t.section_name === 'RCC Work');
    expect(gfTasks.length).toBeGreaterThan(0);
    expect(timeline.some((t) => t.activity_key === 'RCC:FLOOR_1:SLAB_SHUTTERING')).toBe(true);

    // Commercial & Residential ground floor configs remain habitable
    const commFloors = generateStandardFloorHierarchy({
      floors_above_ground: 3,
      ground_floor_config: 'commercial_shops',
      has_stilt_parking: false,
      building_type: 'Mixed Use'
    });
    expect(commFloors[0].floor_type).toBe('habitable');
    expect(commFloors[0].usage_type).toBe('Commercial');
    expect(commFloors[0].height_meters).toBe(3.6);
  });

  test('2. Changing Lobby Percentage (15 -> 20 -> 0 -> 10 -> 25) updates lobby without triggering TDR errors', async () => {
    await request(app).get(`/api/projects/${projectId}/feasibility`).set('Authorization', `Bearer ${adminToken}`).expect(200);

    // Configure Gunthewari + 12m road + reconcile stilt floors
    await request(app)
      .post(`/api/projects/${projectId}/timeline/config`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ floors_above_ground: 4, ground_floor_config: 'parking_and_rooms', has_stilt_parking: true })
      .expect(200);

    await request(app)
      .post(`/api/projects/${projectId}/feasibility/area/reconcile-floors`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const setupRes = await request(app)
      .put(`/api/projects/${projectId}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ road_width_m: 12, is_gunthewari: true, building_use: 'Mixed Use', primary_fsi_residential_pct: 70, primary_fsi_commercial_pct: 30 })
      .expect(200);

    const baseTdr = setupRes.body.areaMetrics.eligibleTdrFactor;
    const basePaid = setupRes.body.areaMetrics.effectiveProposedPaidFsiFactor;

    for (const pct of [20, 0, 10, 25]) {
      const prevRes = await request(app)
        .post(`/api/projects/${projectId}/feasibility/preview`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          statement: {
            plot_area_sqm: setupRes.body.statement.plot_area_sqm,
            road_width_m: 12,
            is_gunthewari: true,
            building_use: 'Mixed Use',
            primary_fsi_residential_pct: 70,
            primary_fsi_commercial_pct: 30,
            lobby_area_pct: pct
          }
        })
        .expect(200);

      expect(prevRes.body.areaMetrics.lobbyAreaPct).toBe(pct);
      expect(prevRes.body.areaMetrics.eligibleTdrFactor).toBe(baseTdr);
      expect(prevRes.body.areaMetrics.effectiveProposedPaidFsiFactor).toBe(basePaid);
      const stiltEv = prevRes.body.areaMetrics.evaluatedFloors.find((f) => f.floor_key === 'ground_floor');
      expect(stiltEv.pline_area_sqm).toBe(0);
      expect(stiltEv.lobby_area_sqm).toBe(0);
      expect(stiltEv.height_meters).toBe(0);
    }
  });

  test('3 & 4. Project Plot Area editing updates Area Statement & Financial Viability while preserving Proposed Ancillary overrides', async () => {
    // Reject invalid negative Plot Area
    await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ area_sq_ft: '-500' })
      .expect(400);

    // Save independent Proposed Residential & Commercial Ancillary overrides
    await request(app)
      .put(`/api/projects/${projectId}/feasibility/area`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        road_width_m: 12,
        is_gunthewari: true,
        building_use: 'Mixed Use',
        primary_fsi_residential_pct: 70,
        primary_fsi_commercial_pct: 30,
        proposed_residential_ancillary_sqm: 250,
        proposed_commercial_ancillary_sqm: 120
      })
      .expect(200);

    await request(app)
      .put(`/api/projects/${projectId}/feasibility/financial`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ cost_of_plot_rate_per_sqm: 30000 })
      .expect(200);

    // Update Plot Area in Project Details (double from 10763.91 to 21527.82 sq ft = 2000 sq m)
    await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ area_sq_ft: '21527.82' })
      .expect(200);

    const reloaded = await request(app)
      .get(`/api/projects/${projectId}/feasibility`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(reloaded.body.areaMetrics.plotAreaSqm).toBeCloseTo(2000, 1);
    expect(reloaded.body.financialMetrics.costOfPlotH).toBeCloseTo(2000 * 30000, -1);
    // Manual proposed ancillary overrides preserved!
    expect(reloaded.body.areaMetrics.proposedResidentialAncillarySqm).toBe(250);
    expect(reloaded.body.areaMetrics.proposedCommercialAncillarySqm).toBe(120);
    expect(reloaded.body.areaMetrics.hasResAncillaryOverride).toBe(true);
    expect(reloaded.body.areaMetrics.hasCommAncillaryOverride).toBe(true);
  });
});
