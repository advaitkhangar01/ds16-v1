// server/services/buildingHierarchyService.js
// Authoritative single-source floor hierarchy generation and reconciliation
// Governed by timeline_configurations as the sole source of truth across DS16

const { SQM_TO_SQFT } = require('./feasibilityEngine');

/**
 * Derive default floor usage from project building_type metadata.
 * @param {Object} config timeline_configurations record
 * @returns {'Commercial'|'Residential'} Default usage for newly generated habitable floors
 */
function resolveDefaultFloorUsage(config = {}) {
  const btype = String(config.building_type || '').toLowerCase();
  if (btype.includes('comm') && !btype.includes('mixed')) {
    return 'Commercial';
  }
  return 'Residential';
}

/**
 * Generate standard building floor hierarchy from Building Configuration
 * @param {Object} config timeline_configurations record
 * @returns {Array<Object>} Canonical list of floor definitions
 */
function generateStandardFloorHierarchy(config = {}) {
  const floorsAboveGround = Math.max(1, parseInt(config.floors_above_ground, 10) || 4);
  const basementCount = Math.max(0, parseInt(config.basement_count, 10) || 0);
  const upperParkingCount = Math.max(0, parseInt(config.upper_parking_count, 10) || 0);

  const groundConfig = String(config.ground_floor_config || 'parking_and_rooms').toLowerCase();
  const hasExplicitGroundConfig = config.ground_floor_config !== undefined && config.ground_floor_config !== null;
  const isStiltByConfig = groundConfig === 'stilt' || groundConfig === 'full_parking' || (groundConfig === 'parking_and_rooms' && config.has_stilt_parking === true);
  const isStiltByFlag = !hasExplicitGroundConfig && config.has_stilt_parking === true;
  const isGroundHabitable = !isStiltByConfig && !isStiltByFlag && ['parking_and_rooms', 'habitable', 'mixed', 'commercial_shops', 'residential'].includes(groundConfig);
  const defaultUsage = resolveDefaultFloorUsage(config);
  const groundUsage = groundConfig === 'commercial_shops'
    ? 'Commercial'
    : (groundConfig === 'residential' ? 'Residential' : defaultUsage);

  const floors = [];
  let order = 1;

  // 1. Basements (from deepest to highest basement; subterranean height contribution = 0m per UDCPR & client methodology)
  for (let b = basementCount; b >= 1; b--) {
    floors.push({
      floor_key: `basement_${b}`,
      floor_name: `Basement ${b}`,
      floor_order: order++,
      floor_type: 'parking',
      usage_type: 'Parking',
      height_meters: 0.00,
      no_of_units: 0,
      is_habitable: false
    });
  }

  // 2. Ground / Stilt floor (Parking/Stilt Parking has 0.00m height; Habitable Ground Floor retains 3.00m/3.60m)
  floors.push({
    floor_key: 'ground_floor',
    floor_name: isGroundHabitable ? 'Ground Floor' : 'Stilt Parking',
    floor_order: order++,
    floor_type: isGroundHabitable ? 'habitable' : 'parking',
    usage_type: isGroundHabitable ? groundUsage : 'Parking',
    height_meters: isGroundHabitable ? (groundUsage === 'Commercial' ? 3.60 : 3.00) : 0.00,
    no_of_units: isGroundHabitable ? 1 : 0,
    is_habitable: isGroundHabitable
  });

  // 3. Upper Parking / Podiums
  for (let p = 1; p <= upperParkingCount; p++) {
    floors.push({
      floor_key: `upper_parking_${p}`,
      floor_name: `Upper Parking ${p}`,
      floor_order: order++,
      floor_type: 'parking',
      usage_type: 'Parking',
      height_meters: 3.00,
      no_of_units: 0,
      is_habitable: false
    });
  }

  // 4. Habitable Floors Above Ground (Floor 1 to N)
  for (let f = 1; f <= floorsAboveGround; f++) {
    let name = `${f}th Floor`;
    if (f === 1) name = '1st Floor';
    else if (f === 2) name = '2nd Floor';
    else if (f === 3) name = '3rd Floor';

    floors.push({
      floor_key: `floor_${f}`,
      floor_name: name,
      floor_order: order++,
      floor_type: 'habitable',
      usage_type: defaultUsage,
      height_meters: defaultUsage === 'Commercial' ? 3.30 : 3.00,
      no_of_units: 1,
      is_habitable: true
    });
  }

  // 5. Terrace Floor (roof/tank slab level — does not add habitable storey height H by default)
  if (config.has_terrace_tank_slab !== false) {
    floors.push({
      floor_key: 'terrace',
      floor_name: 'Terrace Floor',
      floor_order: order++,
      floor_type: 'terrace',
      usage_type: 'Services',
      height_meters: 0.00,
      no_of_units: 0,
      is_habitable: false
    });
  }

  return floors;
}

/**
 * Reconcile project_area_floors against the central Building Configuration
 * Non-destructive: preserves existing floor measurements, overrides, and unit counts
 * @param {Object} client PostgreSQL client (under active transaction or pool)
 * @param {number} projectId Project ID
 * @param {number} userId Current user ID
 * @param {Object} config Timeline/building configuration
 * @returns {Promise<Array>} List of reconciled active floors
 */
async function reconcileBuildingFloors(client, projectId, userId, config) {
  // 1. Ensure project_area_statements exists
  let { rows: [statement] } = await client.query(
    'SELECT * FROM project_area_statements WHERE project_id = $1',
    [projectId]
  );

  if (!statement) {
    const { rows: [proj] } = await client.query('SELECT area_sq_ft FROM projects WHERE id = $1', [projectId]);
    const defaultPlot = parseFloat(proj?.area_sq_ft) ? (parseFloat(proj.area_sq_ft) / SQM_TO_SQFT) : 0;
    const roundedPlot = Math.round(defaultPlot * 100) / 100;
    const { rows: [newStmt] } = await client.query(
      `INSERT INTO project_area_statements
        (project_id, plot_area_sqm, city_survey_area_sqm, site_area_sqm, dp_deductions_sqm, existing_builtup_area_sqm, dividing_factor, basic_fsi_factor, paid_fsi_factor, tdr_factor, total_tdr_factor, proposed_tdr_factor, building_use, regular_tdr_factor, slum_tdr_factor, is_gunthewari, plot_classification, road_width_category, road_width_m, created_by)
       VALUES ($1, $2, $2, $2, 0, 0, 1.6, 1.1, 0, 0, 0, NULL, 'Residential', 0, 0, false, 'nmc', 'below_9', null, $3)
       RETURNING *`,
      [projectId, roundedPlot, userId]
    );
    statement = newStmt;
  }

  // 2. Fetch existing floors
  const { rows: existingFloors } = await client.query(
    'SELECT * FROM project_area_floors WHERE area_statement_id = $1',
    [statement.id]
  );

  const existingMap = new Map();
  for (const ef of existingFloors) {
    if (ef.floor_key) {
      existingMap.set(ef.floor_key, ef);
    } else {
      const key = ef.floor_order === 1 ? 'ground_floor' : `floor_${ef.floor_order}`;
      existingMap.set(key, ef);
    }
  }

  // 3. Generate canonical hierarchy
  const canonicalFloors = generateStandardFloorHierarchy(config);
  const activeKeys = new Set();

  for (const cf of canonicalFloors) {
    activeKeys.add(cf.floor_key);
    const existing = existingMap.get(cf.floor_key);

    if (existing) {
      const wasParking = existing.floor_type === 'parking' || String(existing.usage_type || '').toLowerCase() === 'parking';
      const isNowParking = cf.floor_type === 'parking';

      let nextUsage = existing.usage_type || cf.usage_type;
      let nextHeight = existing.height_meters;
      let nextUnits = existing.no_of_units;
      let nextPline = existing.pline_area_sqm;
      let nextLobby = existing.lobby_area_sqm;
      let nextPlineOv = existing.is_pline_overridden;
      let nextLobbyOv = existing.is_lobby_overridden;

      if (isNowParking) {
        nextUsage = 'Parking';
        nextUnits = 0;
        nextPline = 0;
        nextLobby = 0;
        nextPlineOv = false;
        nextLobbyOv = false;
        if (cf.floor_key === 'ground_floor' || cf.floor_key.startsWith('basement_')) {
          nextHeight = 0.00;
        }
      } else if (cf.floor_type === 'habitable') {
        if (wasParking || !nextUsage || String(nextUsage).toLowerCase() === 'parking') {
          nextUsage = cf.usage_type;
        } else if (cf.floor_key === 'ground_floor') {
          const gCfg = String(config.ground_floor_config || '').toLowerCase();
          if (gCfg === 'commercial_shops') nextUsage = 'Commercial';
          else if (gCfg === 'residential') nextUsage = 'Residential';
        }
        if (wasParking || nextHeight === null || nextHeight === undefined || Number(nextHeight) <= 0) {
          nextHeight = cf.height_meters;
        }
        if (wasParking || nextUnits === null || nextUnits === undefined || Number(nextUnits) <= 0) {
          nextUnits = cf.no_of_units;
        }
      } else {
        // Terrace / service floor
        nextUsage = cf.usage_type;
        nextHeight = cf.height_meters;
        nextUnits = 0;
      }

      await client.query(
        `UPDATE project_area_floors
         SET floor_name = $1,
             floor_order = $2,
             floor_type = $3,
             usage_type = $4,
             height_meters = $5,
             no_of_units = $6,
             pline_area_sqm = $7,
             lobby_area_sqm = $8,
             is_pline_overridden = $9,
             is_lobby_overridden = $10,
             is_active = TRUE,
             floor_key = $11,
             updated_at = NOW()
         WHERE id = $12`,
        [
          cf.floor_name,
          cf.floor_order,
          cf.floor_type,
          nextUsage,
          nextHeight,
          nextUnits,
          nextPline,
          nextLobby,
          nextPlineOv,
          nextLobbyOv,
          cf.floor_key,
          existing.id
        ]
      );
    } else {
      await client.query(
        `INSERT INTO project_area_floors
          (area_statement_id, floor_key, floor_name, floor_order, height_meters, pline_area_sqm, lobby_area_sqm, builtup_for_owners_sqm, builtup_for_sale_sqm, usage_type, floor_type, is_active, is_lobby_overridden, is_pline_overridden, no_of_units, rate_per_sqm, cost_for_1_unit)
         VALUES ($1, $2, $3, $4, $5, 0, 0, 0, 0, $6, $7, TRUE, FALSE, FALSE, $8, 0.00, 0.00)`,
        [statement.id, cf.floor_key, cf.floor_name, cf.floor_order, cf.height_meters, cf.usage_type, cf.floor_type, cf.no_of_units]
      );
    }
  }

  // 4. Inactivate floors no longer in building configuration
  for (const ef of existingFloors) {
    if (ef.floor_key && !activeKeys.has(ef.floor_key)) {
      await client.query(
        'UPDATE project_area_floors SET is_active = FALSE, updated_at = NOW() WHERE id = $1',
        [ef.id]
      );
    }
  }

  // 5. Fetch updated active floors
  const { rows: activeFloors } = await client.query(
    'SELECT * FROM project_area_floors WHERE area_statement_id = $1 AND is_active = TRUE ORDER BY floor_order ASC, id ASC',
    [statement.id]
  );

  return activeFloors;
}

module.exports = {
  generateStandardFloorHierarchy,
  reconcileBuildingFloors
};
