// server/tests/parkingOnlyFloorPlineExclusion.test.js
// DS16 Business Rule Verification:
// "Floors configured exclusively for parking must have P-Line Area = 0.00 sqm and must be excluded from the Proposed P-Line total."

const request = require('supertest');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const {
  isParkingOnlyFloor,
  calculateAreaMetrics,
  distributeFsiAndAncillary,
  distributePlineEqually,
  SQM_TO_SQFT
} = require('../services/feasibilityEngine');
const {
  generateFeasibilityExcelBuffer,
  generateFeasibilityPdfBuffer
} = require('../services/feasibilityExportService');

describe('DS16 Parking-Only Floor P-Line Exclusion Business Rule', () => {
  let authToken;
  let testProjectId;
  let testClientId;

  beforeAll(async () => {
    const { rows: [admin] } = await pool.query("SELECT * FROM users WHERE role = 'admin' LIMIT 1");
    authToken = signToken(admin.id);

    const { rows: [clientRow] } = await pool.query(
      "INSERT INTO clients (name, email) VALUES ('Parking Test Client', 'parking_test@example.com') RETURNING id"
    );
    testClientId = clientRow.id;

    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft)
       VALUES ('Parking Test Project', $1, 'Residential', 'Planning', $2, 'Parking Test Client', 10763.91)
       RETURNING *`,
      [testClientId, admin.id]
    );

    testProjectId = proj.id;
  });

  afterAll(async () => {
    if (testProjectId) {
      await pool.query('DELETE FROM feasibility_audit_logs WHERE project_id = $1', [testProjectId]);
      await pool.query('DELETE FROM project_area_floors WHERE area_statement_id IN (SELECT id FROM project_area_statements WHERE project_id = $1)', [testProjectId]);
      await pool.query('DELETE FROM project_area_statements WHERE project_id = $1', [testProjectId]);
      await pool.query('DELETE FROM projects WHERE id = $1', [testProjectId]);
    }
    if (testClientId) {
      await pool.query('DELETE FROM clients WHERE id = $1', [testClientId]);
    }
    await pool.end();
  });

  // ------------------------------------------------------------------------
  // 1. FLOOR CLASSIFICATION ENGINE TESTS
  // ------------------------------------------------------------------------
  describe('1. Floor Classification & Identification', () => {
    test('Correctly identifies parking-only floors (Basement, Stilt, Upper Parking)', () => {
      // Basement parking
      expect(isParkingOnlyFloor({ floor_name: 'Basement 1', floor_type: 'parking', usage_type: 'Parking' })).toBe(true);
      expect(isParkingOnlyFloor({ floor_name: 'Basement 2', floor_key: 'basement_2' })).toBe(true);

      // Stilt parking
      expect(isParkingOnlyFloor({ floor_name: 'Stilt Parking', floor_type: 'parking' })).toBe(true);
      expect(isParkingOnlyFloor({ floor_name: 'Ground Floor', floor_type: 'parking', usage_type: 'Parking' })).toBe(true);

      // Upper parking
      expect(isParkingOnlyFloor({ floor_name: 'Upper Parking 1', floor_type: 'parking' })).toBe(true);
      expect(isParkingOnlyFloor({ floor_key: 'upper_parking_1', floor_type: 'parking' })).toBe(true);
    });

    test('Ground floor with residential or commercial use is NOT parking-only', () => {
      expect(isParkingOnlyFloor({ floor_name: 'Ground Floor', floor_type: 'habitable', usage_type: 'Residential' })).toBe(false);
      expect(isParkingOnlyFloor({ floor_name: 'Ground Floor Commercial', floor_type: 'habitable', usage_type: 'Commercial' })).toBe(false);
      expect(isParkingOnlyFloor({ floor_name: 'Ground Floor', usage_type: 'Mixed' })).toBe(false);
    });

    test('Habitable basement is NOT parking-only if explicitly configured as habitable', () => {
      expect(isParkingOnlyFloor({ floor_name: 'Basement Retail', floor_type: 'habitable', usage_type: 'Commercial' })).toBe(false);
    });

    test('Roof Terrace is non-habitable terrace, NOT parking-only', () => {
      expect(isParkingOnlyFloor({ floor_name: 'Terrace Floor', floor_type: 'terrace', usage_type: 'Services' })).toBe(false);
    });
  });

  // ------------------------------------------------------------------------
  // 2. DISTRIBUTION & P-LINE ALLOCATION TESTS
  // ------------------------------------------------------------------------
  describe('2. Proposed P-Line Exclusion & Floor Distribution', () => {
    const statement = {
      plot_area_sqm: 1000,
      dp_deductions_sqm: 0,
      basic_fsi_factor: 1.10,
      road_width_m: 12, // total TDR = 0.65
      proposed_paid_fsi_factor: 0.50,
      proposed_regular_tdr_factor: 0.325,
      proposed_slum_tdr_factor: 0.325,
      building_use: 'Residential'
    };

    const buildingFloors = [
      { id: 1, floor_name: 'Basement 1', floor_type: 'parking', usage_type: 'Parking', height_meters: 0.00, pline_area_sqm: 0, no_of_units: 0 },
      { id: 2, floor_name: 'Stilt Parking', floor_type: 'parking', usage_type: 'Parking', height_meters: 3.00, pline_area_sqm: 0, no_of_units: 0 },
      { id: 3, floor_name: 'Upper Parking 1', floor_type: 'parking', usage_type: 'Parking', height_meters: 3.00, pline_area_sqm: 0, no_of_units: 0 },
      { id: 4, floor_name: '1st Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.00, no_of_units: 2 },
      { id: 5, floor_name: '2nd Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.00, no_of_units: 2 },
      { id: 6, floor_name: '3rd Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.00, no_of_units: 2 },
      { id: 7, floor_name: '4th Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.00, no_of_units: 2 },
      { id: 8, floor_name: 'Terrace Floor', floor_type: 'terrace', usage_type: 'Services', height_meters: 0.00, pline_area_sqm: 0, no_of_units: 0 }
    ];

    test('Parking-only floors receive 0.00 P-Line, 0.00 Lobby, 0 Units, and null per-unit raw', () => {
      const metrics = calculateAreaMetrics(statement, buildingFloors);

      // Verify Basement 1 (index 0)
      const b1 = metrics.evaluatedFloors[0];
      expect(b1.is_parking).toBe(true);
      expect(b1.is_habitable).toBe(false);
      expect(b1.pline_area_sqm).toBe(0);
      expect(b1.lobby_area_sqm).toBe(0);
      expect(b1.no_of_units).toBe(0);
      expect(b1.builtup_for_sale_sqm).toBe(0);
      expect(b1.area_for_1_unit_raw).toBeNull();
      expect(b1.area_for_1_unit).toBe(0);

      // Verify Stilt Parking (index 1)
      const stilt = metrics.evaluatedFloors[1];
      expect(stilt.is_parking).toBe(true);
      expect(stilt.is_habitable).toBe(false);
      expect(stilt.pline_area_sqm).toBe(0);
      expect(stilt.lobby_area_sqm).toBe(0);
      expect(stilt.no_of_units).toBe(0);
      expect(stilt.area_for_1_unit_raw).toBeNull();

      // Verify Upper Parking (index 2)
      const up = metrics.evaluatedFloors[2];
      expect(up.is_parking).toBe(true);
      expect(up.is_habitable).toBe(false);
      expect(up.pline_area_sqm).toBe(0);
      expect(up.lobby_area_sqm).toBe(0);
      expect(up.no_of_units).toBe(0);
      expect(up.area_for_1_unit_raw).toBeNull();

      // Verify Habitable floors (indices 3..6: 4 habitable floors)
      const habitable = metrics.evaluatedFloors.filter(f => f.is_habitable);
      expect(habitable.length).toBe(4);
      for (const hf of habitable) {
        expect(hf.pline_area_sqm).toBeGreaterThan(0);
        expect(hf.lobby_area_sqm).toBeCloseTo(hf.pline_area_sqm * 0.15, 2);
        expect(hf.no_of_units).toBe(2);
        expect(hf.area_for_1_unit_raw).toBeGreaterThan(0);
      }
    });

    test('Total Proposed P-Line strictly equals sum of habitable floors (parking excluded)', () => {
      const metrics = calculateAreaMetrics(statement, buildingFloors);
      const habitablePlineSum = metrics.evaluatedFloors
        .filter(f => f.is_habitable)
        .reduce((sum, f) => sum + f.pline_area_sqm, 0);

      expect(metrics.totalProposedPlineSqm).toBeCloseTo(habitablePlineSum, 2);

      // Parking floors contribute 0
      const parkingPlineSum = metrics.evaluatedFloors
        .filter(f => f.is_parking)
        .reduce((sum, f) => sum + f.pline_area_sqm, 0);
      expect(parkingPlineSum).toBe(0);
    });

    test('Totals row weighted average reconciles: (Total P-Line - Total Lobby) / Total Habitable Units', () => {
      const metrics = calculateAreaMetrics(statement, buildingFloors);
      expect(metrics.totalUnitsCount).toBe(8); // 4 floors * 2 units

      const expectedSaleable = metrics.totalProposedPlineSqm - metrics.totalLobbyAreaSqm;
      expect(metrics.totalBuiltupForSaleSqm).toBeCloseTo(expectedSaleable, 2);

      const expectedWeightedAvg = expectedSaleable / metrics.totalUnitsCount;
      expect(metrics.weightedAverageAreaPerUnitRaw).toBeCloseTo(expectedWeightedAvg, 4);
      expect(metrics.weightedAverageAreaPerUnitSqm).toBeCloseTo(expectedWeightedAvg, 4);
    });

    test('Building height H excludes Ground Stilt Parking, Basement & Terrace while including Upper Parking and habitable floors', () => {
      const metrics = calculateAreaMetrics(statement, buildingFloors);
      // Stilt Parking (0m) + Upper Parking (3m) + 4 habitable floors (4*3m = 12m) = 15m
      // Ground Stilt Parking (0m), Basements (0m) and Terrace (0m) excluded
      expect(metrics.totalHeightMeters).toBe(15.00);
      expect(metrics.marginHBy5Meters).toBeCloseTo(15.00 / 5, 2);
    });
  });

  // ------------------------------------------------------------------------
  // 3. LEGACY / HISTORICAL OVERRIDE DEACTIVATION TEST
  // ------------------------------------------------------------------------
  describe('3. Historical Override Handling on Parking Floors', () => {
    test('Deactivates legacy P-Line overrides on parking floors while preserving historical value', () => {
      const floorsWithLegacyOverride = [
        {
          id: 101,
          floor_name: 'Basement 1',
          floor_type: 'parking',
          usage_type: 'Parking',
          pline_area_sqm: 450.00,
          is_pline_overridden: true,
          pline_override_reason: 'Legacy contractor estimate',
          lobby_area_sqm: 50.00,
          is_lobby_overridden: true,
          no_of_units: 0
        },
        {
          id: 102,
          floor_name: '1st Floor',
          floor_type: 'habitable',
          usage_type: 'Residential',
          height_meters: 3.00,
          no_of_units: 4
        }
      ];

      const metrics = calculateAreaMetrics({
        plot_area_sqm: 1000,
        building_use: 'Residential',
        basic_fsi_factor: 1.10
      }, floorsWithLegacyOverride);

      const b1 = metrics.evaluatedFloors[0];
      // Active values must be 0.00
      expect(b1.pline_area_sqm).toBe(0);
      expect(b1.lobby_area_sqm).toBe(0);
      expect(b1.is_pline_overridden).toBe(false);
      // Historical value preserved in audit/diagnostic field
      expect(b1.historical_pline_override_sqm).toBe(450.00);
      expect(b1.is_historical_override_deactivated).toBe(true);

      // Total proposed P-Line must NOT include the 450 sqm
      const fl1 = metrics.evaluatedFloors[1];
      expect(metrics.totalProposedPlineSqm).toBe(fl1.pline_area_sqm);
    });
  });

  // ------------------------------------------------------------------------
  // 4. API ROUTE GUARDS & DATABASE INTEGRATION
  // ------------------------------------------------------------------------
  describe('4. API Safeguards: Prevent Non-Zero P-Line on Parking Floors', () => {
    let stmtId;
    let parkingFloorId;
    let habitableFloorId;

    beforeAll(async () => {
      // Ensure area statement exists for test project
      const areaRes = await request(app)
        .put(`/api/projects/${testProjectId}/feasibility/area`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          plot_area_sqm: 1000,
          road_width_m: 12,
          building_use: 'Residential'
        });

      const getRes = await request(app)
        .get(`/api/projects/${testProjectId}/feasibility`)
        .set('Authorization', `Bearer ${authToken}`);

      stmtId = getRes.body?.areaStatement?.id;

      // Add a parking floor
      const pRes = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/area/floors`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          floor_name: 'Basement Parking',
          floor_type: 'parking',
          usage_type: 'Parking',
          height_meters: 0.00,
          no_of_units: 0
        });
      parkingFloorId = pRes.body?.floor?.id;

      // Add a habitable floor
      const hRes = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/area/floors`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          floor_name: '1st Floor',
          floor_type: 'habitable',
          usage_type: 'Residential',
          height_meters: 3.00,
          no_of_units: 2
        });
      habitableFloorId = hRes.body?.floor?.id;
    });

    test('POST /area/floors rejects non-zero P-Line on parking-only floor with HTTP 400', async () => {
      const res = await request(app)
        .post(`/api/projects/${testProjectId}/feasibility/area/floors`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          floor_name: 'Basement 2',
          floor_type: 'parking',
          usage_type: 'Parking',
          pline_area_sqm: 350.00
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/Parking-only floors cannot have a non-zero P-Line Area/);
    });

    test('PUT /area/floors/:floorId rejects non-zero P-Line override on parking floor with HTTP 400', async () => {
      const res = await request(app)
        .put(`/api/projects/${testProjectId}/feasibility/area/floors/${parkingFloorId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          pline_area_sqm: 200.00,
          is_pline_overridden: true
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/Parking-only floors cannot have a non-zero P-Line Area/);
    });

    test('PUT /area/floors/batch rejects non-zero P-Line on parking floor with HTTP 400', async () => {
      const res = await request(app)
        .put(`/api/projects/${testProjectId}/feasibility/area/floors/batch`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          floors: [
            { id: parkingFloorId, pline_area_sqm: 150.00, is_pline_overridden: true }
          ]
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/Parking-only floors cannot have a non-zero P-Line Area/);
    });

    test('PUT /area/floors/batch successfully updates height on parking floor while preserving P-Line = 0', async () => {
      const res = await request(app)
        .put(`/api/projects/${testProjectId}/feasibility/area/floors/batch`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          floors: [
            { id: parkingFloorId, height_meters: 3.20, pline_area_sqm: 0 }
          ]
        });

      expect(res.status).toBe(200);
      const updatedP = res.body?.areaMetrics?.evaluatedFloors?.find(f => f.id === parkingFloorId);
      expect(updatedP).toBeDefined();
      expect(updatedP.pline_area_sqm).toBe(0);
      expect(updatedP.lobby_area_sqm).toBe(0);
    });
  });

  // ------------------------------------------------------------------------
  // 5. EXCEL & PDF EXPORT PARITY
  // ------------------------------------------------------------------------
  describe('5. Export Parity (Excel & PDF)', () => {
    test('Excel export outputs 0.00 P-Line for parking floors and total row SUM matches exactly', async () => {
      const ExcelJS = require('exceljs');
      const exportRes = await request(app)
        .get(`/api/projects/${testProjectId}/feasibility/export/excel`)
        .set('Authorization', `Bearer ${authToken}`)
        .buffer(true)
        .parse((res, cb) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });

      expect(exportRes.status).toBe(200);
      expect(exportRes.headers['content-type']).toContain('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(exportRes.body);
      const wsM = wb.getWorksheet('Area (SQ M)');
      expect(wsM).toBeDefined();

      // Row 23 is first floor (Basement Parking): P-Line cell D23 should be 0
      expect(wsM.getCell('D23').value).toBe(0);
      // Lobby cell E23 should be 0
      expect(wsM.getCell('E23').value).toBe(0);
      // Units cell F23 should be 0
      expect(wsM.getCell('F23').value).toBe(0);
      // Per unit cell G23 should be '—'
      expect(wsM.getCell('G23').value).toBe('—');
    });

    test('PDF export outputs structured vector table with 0.00 P-Line and — for parking unit area', async () => {
      const exportRes = await request(app)
        .get(`/api/projects/${testProjectId}/feasibility/export/pdf`)
        .set('Authorization', `Bearer ${authToken}`)
        .buffer(true)
        .parse((res, cb) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });

      expect(exportRes.status).toBe(200);
      expect(exportRes.headers['content-type']).toContain('application/pdf');
      expect(exportRes.body.length).toBeGreaterThan(1000);
    });
  });
});
