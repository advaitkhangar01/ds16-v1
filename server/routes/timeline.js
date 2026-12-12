// server/routes/timeline.js
// DS16 Construction Schedule & Timeline Management API

const router = require('express').Router({ mergeParams: true });
const pool = require('../db');
const { authenticate } = require('../middleware/auth');
const { checkProjectAccess } = require('../middleware/accessControl');
const { generateDraftActivities, calculateStructuralSlabs, addCalendarDays, formatDateStr, parseDateStr } = require('../services/timelineGenerator');
const { reconcileBuildingFloors } = require('../services/buildingHierarchyService');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Configure upload storage for timeline evidence
const ALLOWED_EVIDENCE_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.pdf', '.dwg', '.dxf'
]);

const ALLOWED_EVIDENCE_MIMES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'application/pdf',
  'application/octet-stream', 'image/vnd.dwg', 'image/x-dwg'
]);

const evidenceStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const projectId = parseInt(req.params.projectId, 10);
    if (isNaN(projectId) || projectId <= 0) {
      return cb(new Error('Invalid project ID for evidence upload'));
    }
    const dir = path.join(__dirname, '..', 'uploads', 'projects', String(projectId), 'timeline_evidence');
    try {
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    } catch (e) {
      cb(e);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const cleanBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    cb(null, `${Date.now()}_${cleanBase}${ext}`);
  }
});

const uploadEvidence = multer({
  storage: evidenceStorage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EVIDENCE_EXTENSIONS.has(ext)) {
      return cb(new Error(`File type '${ext}' is not permitted for timeline evidence`));
    }
    if (!ALLOWED_EVIDENCE_MIMES.has(file.mimetype)) {
      return cb(new Error(`MIME type '${file.mimetype}' is not permitted for timeline evidence`));
    }
    cb(null, true);
  }
});

const handleEvidenceUpload = (req, res, next) => {
  uploadEvidence.single('file')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'File size exceeds maximum 25 MB limit' });
      }
      return res.status(400).json({ error: err.message });
    }
    next();
  });
};

// Configure upload storage for single activity site execution photo (max 5 MB)
const ALLOWED_PHOTO_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_PHOTO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const photoStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const projectId = parseInt(req.params.projectId, 10);
    if (isNaN(projectId) || projectId <= 0) {
      return cb(new Error('Invalid project ID for photo upload'));
    }
    const dir = path.join(__dirname, '..', 'uploads', 'projects', String(projectId), 'timeline_photos');
    try {
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    } catch (e) {
      cb(e);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const cleanBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    cb(null, `photo_${Date.now()}_${cleanBase}${ext}`);
  }
});

const uploadPhoto = multer({
  storage: photoStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB strictly enforced
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_PHOTO_EXTENSIONS.has(ext)) {
      return cb(new Error(`File type '${ext}' is not permitted. Only JPG, PNG, and WebP images are allowed.`));
    }
    if (!ALLOWED_PHOTO_MIMES.has(file.mimetype)) {
      return cb(new Error(`MIME type '${file.mimetype}' is not permitted. Only image/jpeg, image/png, and image/webp are allowed.`));
    }
    cb(null, true);
  }
});

const handlePhotoUpload = (req, res, next) => {
  uploadPhoto.single('photo')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'File size exceeds maximum 5 MB limit' });
      }
      return res.status(400).json({ error: err.message });
    }
    next();
  });
};

/**
 * Validates file magic bytes to verify genuine image headers (JPEG, PNG, WebP)
 */
const verifyImageSignature = (filePath) => {
  try {
    const buffer = Buffer.alloc(12);
    const fd = fs.openSync(filePath, 'r');
    fs.readSync(fd, buffer, 0, 12, 0);
    fs.closeSync(fd);

    // JPEG: FF D8 FF
    if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
      return true;
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
      return true;
    }
    // WebP: RIFF (bytes 0-3: 52 49 46 46) ... WEBP (bytes 8-11: 57 45 42 50)
    if (
      buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
      buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50
    ) {
      return true;
    }
    return false;
  } catch (err) {
    return false;
  }
};

// Role helpers
const isManagement = (user) => {
  if (!user) return false;
  return ['admin', 'design_head', 'project_head', 'civil_engineer'].includes(user.role);
};

const requireManagement = (req, res, next) => {
  if (!isManagement(req.user)) {
    return res.status(403).json({ error: 'Management authorization required for this timeline operation' });
  }
  next();
};

// 1. GET /api/projects/:projectId/timeline/config
// Retrieve building schedule configuration, status, and versions
router.get('/config', authenticate, checkProjectAccess(), async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  try {
    const { rows: configRows } = await pool.query(
      'SELECT * FROM timeline_configurations WHERE project_id = $1',
      [projectId]
    );

    const { rows: versionRows } = await pool.query(
      'SELECT id, version_number, status, published_at, published_by, notes FROM timeline_versions WHERE project_id = $1 ORDER BY version_number DESC',
      [projectId]
    );

    let config = configRows[0];
    if (!config) {
      // Return default initial setup if not yet saved
      config = {
        project_id: projectId,
        floors_above_ground: 4,
        ground_floor_config: 'parking_and_rooms',
        has_terrace_tank_slab: true,
        parking_rooms_config: 'Standard',
        building_type: 'Residential Apartment',
        stages: ['Site Preparation', 'Substructure', 'Superstructure & Slab', 'Finishing & Services', 'Handover'],
        status: 'draft',
        published_version: 0
      };
    }

    res.json({
      config,
      versions: versionRows,
      slabs: calculateStructuralSlabs(config)
    });
  } catch (err) {
    console.error('Error fetching timeline config:', err);
    res.status(500).json({ error: 'Failed to fetch timeline configuration' });
  }
});

/**
 * Reconcile project timeline tasks against newly generated building activities
 * Non-destructive, diff-based:
 * - Updates unstarted tasks
 * - Preserves completed, in-progress, and tasks with actual progress/dates/evidence
 * - Inserts newly applicable activities
 * - Archives obsolete unstarted activities
 * - Flags obsolete activities with progress without deleting them
 * - Re-wires dependencies accurately
 */
async function reconcileProjectTimeline(client, projectId, userId, config) {
  // Determine if project schedule is currently published
  const { rows: confRows } = await client.query(
    'SELECT published_version, status FROM timeline_configurations WHERE project_id = $1',
    [projectId]
  );
  const confRecord = confRows[0] || {};
  const isPublished = (confRecord.published_version > 0) || (confRecord.status === 'published');
  // If not yet published, newly generated tasks must be draft tasks
  const targetDraftStatus = !isPublished;

  // 1. Fetch current active tasks for project matching the target draft status
  const { rows: existingTasks } = await client.query(
    `SELECT * FROM timeline_tasks 
     WHERE project_id = $1 AND is_archived = FALSE AND is_draft = $2
     ORDER BY order_index ASC`,
    [projectId, targetDraftStatus]
  );

  // 2. Generate expected activities from building configuration
  const expectedActivities = generateDraftActivities(config);

  // 3. Map existing tasks by activity_key and normalized name
  const existingByKey = new Map();
  const existingByNormalizedName = new Map();

  for (const t of existingTasks) {
    if (t.activity_key) {
      existingByKey.set(t.activity_key, t);
    }
    const norm = `${t.task_name}|${t.floor_zone || ''}`.toLowerCase();
    existingByNormalizedName.set(norm, t);
  }

  const expectedKeySet = new Set(expectedActivities.map(a => a.activity_key));
  const tempIdToDbId = {};
  const activeDbTasks = [];

  let createdCount = 0;
  let updatedCount = 0;
  let retainedCount = 0;
  let archivedCount = 0;
  let flaggedCount = 0;

  for (const act of expectedActivities) {
    let existing = existingByKey.get(act.activity_key);
    if (!existing) {
      const norm = `${act.task_name}|${act.floor_zone || ''}`.toLowerCase();
      existing = existingByNormalizedName.get(norm);
    }

    if (existing) {
      const hasProgress = ['In Progress', 'Completed', 'On Hold'].includes(existing.status) || 
                          Boolean(existing.actual_start_date || existing.actual_finish_date);

      if (hasProgress) {
        // PRESERVE progress, actual dates, duration, assignees
        // Just ensure activity_key, floor_order, section_name, category are synchronized
        const { rows: [preserved] } = await client.query(
          `UPDATE timeline_tasks SET
            activity_key = COALESCE(activity_key, $1),
            floor_order = $2,
            section_name = $3,
            category = $4,
            updated_at = NOW()
           WHERE id = $5
           RETURNING *`,
          [act.activity_key, act.floor_order || 0, act.section_name, act.category, existing.id]
        );
        tempIdToDbId[act.temp_id] = existing.id;
        activeDbTasks.push(preserved);
        retainedCount++;
      } else {
        // Unstarted task: update schedule dates, durations, and hierarchy
        const { rows: [updated] } = await client.query(
          `UPDATE timeline_tasks SET
            activity_key = $1,
            task_name = $2,
            category = $3,
            section_name = $4,
            construction_stage = $5,
            floor_zone = $6,
            floor_order = $7,
            planned_start_date = $8,
            planned_finish_date = $9,
            forecast_start_date = $10,
            forecast_finish_date = $11,
            is_milestone = $12,
            duration_days = $13,
            order_index = $14,
            metadata = $15,
            updated_at = NOW()
           WHERE id = $16
           RETURNING *`,
          [
            act.activity_key,
            act.task_name,
            act.category,
            act.section_name,
            act.construction_stage,
            act.floor_zone,
            act.floor_order || 0,
            act.planned_start_date,
            act.planned_finish_date,
            act.forecast_start_date || act.planned_start_date,
            act.forecast_finish_date || act.planned_finish_date,
            Boolean(act.is_milestone),
            act.duration_days,
            act.order_index,
            JSON.stringify(act.metadata || {}),
            existing.id
          ]
        );
        tempIdToDbId[act.temp_id] = existing.id;
        activeDbTasks.push(updated);
        updatedCount++;
      }
    } else {
      // Create newly applicable activity
      const { rows: [inserted] } = await client.query(
        `INSERT INTO timeline_tasks 
          (project_id, activity_key, task_name, category, section_name, construction_stage, floor_zone, floor_order, planned_start_date, planned_finish_date, forecast_start_date, forecast_finish_date, is_milestone, metadata, duration_days, status, order_index, is_draft, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'Not Started', $16, $17, $18)
         RETURNING *`,
        [
          projectId,
          act.activity_key,
          act.task_name,
          act.category,
          act.section_name,
          act.construction_stage,
          act.floor_zone,
          act.floor_order || 0,
          act.planned_start_date,
          act.planned_finish_date,
          act.forecast_start_date || act.planned_start_date,
          act.forecast_finish_date || act.planned_finish_date,
          Boolean(act.is_milestone),
          JSON.stringify(act.metadata || {}),
          act.duration_days,
          act.order_index,
          targetDraftStatus,
          userId
        ]
      );
      tempIdToDbId[act.temp_id] = inserted.id;
      activeDbTasks.push(inserted);
      createdCount++;
    }
  }

  // Handle obsolete tasks
  for (const t of existingTasks) {
    const isExpected = (t.activity_key && expectedKeySet.has(t.activity_key)) ||
      expectedActivities.some(a => a.activity_key === t.activity_key || a.task_name === t.task_name);

    if (!isExpected) {
      const hasProgress = ['In Progress', 'Completed', 'On Hold'].includes(t.status) || 
                          Boolean(t.actual_start_date || t.actual_finish_date);
      if (!hasProgress) {
        // Safe to soft archive unstarted task
        await client.query(
          'UPDATE timeline_tasks SET is_archived = TRUE, updated_at = NOW() WHERE id = $1',
          [t.id]
        );
        archivedCount++;
      } else {
        // Flag for review, DO NOT delete
        const meta = typeof t.metadata === 'string' ? JSON.parse(t.metadata || '{}') : (t.metadata || {});
        meta.obsolete_warning = 'Task retained: no longer in active configuration but contains recorded site progress';
        await client.query(
          'UPDATE timeline_tasks SET metadata = $1, updated_at = NOW() WHERE id = $2',
          [JSON.stringify(meta), t.id]
        );
        flaggedCount++;
      }
    }
  }

  // Reconcile dependencies
  const keyToDbId = {};
  for (const t of activeDbTasks) {
    if (t.activity_key) {
      keyToDbId[t.activity_key] = t.id;
    }
  }

  for (const act of expectedActivities) {
    const taskId = tempIdToDbId[act.temp_id] || keyToDbId[act.activity_key];
    if (taskId && Array.isArray(act.predecessors)) {
      for (const pred of act.predecessors) {
        const predKey = pred.predecessor_key;
        const predTempId = pred.predecessor_id;
        const predDbId = (predKey ? keyToDbId[predKey] : null) || tempIdToDbId[predTempId];
        const depType = pred.type || 'FS';
        const lagDays = pred.lag !== undefined ? pred.lag : 0;

        if (predDbId && predDbId !== taskId) {
          await client.query(
            `INSERT INTO timeline_task_dependencies (task_id, predecessor_task_id, dependency_type, lag_days)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (task_id, predecessor_task_id) DO UPDATE SET dependency_type = EXCLUDED.dependency_type, lag_days = EXCLUDED.lag_days`,
            [taskId, predDbId, depType, lagDays]
          );
        }
      }
    }
  }

  return {
    createdCount,
    updatedCount,
    retainedCount,
    archivedCount,
    flaggedCount,
    created: createdCount,
    updated: updatedCount,
    retained: retainedCount,
    archived: archivedCount,
    flagged: flaggedCount,
    totalActive: activeDbTasks.length
  };
}

// 2. POST /api/projects/:projectId/timeline/config
// Save or update building timeline configuration and automatically reconcile construction activities
router.post('/config', authenticate, checkProjectAccess(), requireManagement, async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  const {
    floors_above_ground,
    ground_floor_config,
    has_terrace_tank_slab,
    parking_rooms_config,
    building_type,
    stages,
    settings,
    parking_floors,
    basement_count,
    upper_parking_count,
    has_stilt_parking,
    has_lift,
    additional_work_config,
    custom_durations,
    masonry_lag_days,
    start_date
  } = req.body;

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Retrieve project baseline start date if not passed
    let baselineStartDate = start_date;
    if (!baselineStartDate) {
      const { rows: pRows } = await client.query('SELECT start_date FROM projects WHERE id = $1', [projectId]);
      baselineStartDate = pRows[0]?.start_date || new Date().toISOString().split('T')[0];
    }

    const { rows } = await client.query(
      `INSERT INTO timeline_configurations 
        (project_id, floors_above_ground, ground_floor_config, has_terrace_tank_slab, parking_rooms_config, building_type, stages, settings, parking_floors, basement_count, upper_parking_count, has_stilt_parking, has_lift, additional_work_config, custom_durations, masonry_lag_days, created_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, NOW())
       ON CONFLICT (project_id) DO UPDATE SET
         floors_above_ground = EXCLUDED.floors_above_ground,
         ground_floor_config = EXCLUDED.ground_floor_config,
         has_terrace_tank_slab = EXCLUDED.has_terrace_tank_slab,
         parking_rooms_config = EXCLUDED.parking_rooms_config,
         building_type = EXCLUDED.building_type,
         stages = COALESCE(EXCLUDED.stages, timeline_configurations.stages),
         settings = COALESCE(EXCLUDED.settings, timeline_configurations.settings),
         parking_floors = COALESCE(EXCLUDED.parking_floors, timeline_configurations.parking_floors),
         basement_count = EXCLUDED.basement_count,
         upper_parking_count = EXCLUDED.upper_parking_count,
         has_stilt_parking = EXCLUDED.has_stilt_parking,
         has_lift = EXCLUDED.has_lift,
         additional_work_config = COALESCE(EXCLUDED.additional_work_config, timeline_configurations.additional_work_config),
         custom_durations = COALESCE(EXCLUDED.custom_durations, timeline_configurations.custom_durations),
         masonry_lag_days = COALESCE(EXCLUDED.masonry_lag_days, timeline_configurations.masonry_lag_days),
         updated_at = NOW()
       RETURNING *`,
      [
        projectId,
        parseInt(floors_above_ground, 10) || 4,
        ground_floor_config || 'parking_and_rooms',
        has_terrace_tank_slab !== false,
        parking_rooms_config || 'Standard',
        building_type || 'Residential Apartment',
        stages ? JSON.stringify(stages) : null,
        settings ? JSON.stringify(settings) : '{}',
        parking_floors ? JSON.stringify(parking_floors) : '[]',
        Math.max(0, parseInt(basement_count, 10) || 0),
        Math.max(0, parseInt(upper_parking_count, 10) || 0),
        has_stilt_parking !== false,
        has_lift !== false,
        additional_work_config ? JSON.stringify(additional_work_config) : JSON.stringify({ elevation: false, lift: true, fire: false, solar: false }),
        custom_durations ? JSON.stringify(custom_durations) : '{}',
        parseInt(masonry_lag_days, 10) || 1,
        req.user.id
      ]
    );

    const savedConfig = {
      ...rows[0],
      start_date: baselineStartDate
    };

    // Reconcile activities automatically on save
    const reconciliation = await reconcileProjectTimeline(client, projectId, req.user.id, savedConfig);

    // Reconcile central building floors across Area Statement and Financial Viability
    await reconcileBuildingFloors(client, projectId, req.user.id, savedConfig);

    // Record audit event
    await client.query(
      `INSERT INTO timeline_audit_history (project_id, user_id, action, new_value)
       VALUES ($1, $2, 'SAVE_CONFIG_AND_RECONCILE', $3)`,
      [projectId, req.user.id, JSON.stringify({ config: savedConfig, reconciliation })]
    );

    await client.query('COMMIT');

    const slabs = calculateStructuralSlabs(savedConfig);

    res.json({
      config: savedConfig,
      reconciliation,
      slabs,
      message: `Configuration saved and schedule reconciled (${reconciliation.totalActive} active activities, ${slabs.totalSlabs} structural slabs)`
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error saving timeline config and reconciling:', err);
    res.status(500).json({ error: 'Failed to save timeline configuration and reconcile activities' });
  } finally {
    client.release();
  }
});

// 3. POST /api/projects/:projectId/timeline/generate-draft
// Generate draft construction tasks according to building setup (does NOT overwrite published schedule)
router.post('/generate-draft', authenticate, checkProjectAccess(), requireManagement, async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Retrieve project start date and configuration
    const { rows: projRows } = await client.query('SELECT start_date FROM projects WHERE id = $1', [projectId]);
    const { rows: confRows } = await client.query('SELECT * FROM timeline_configurations WHERE project_id = $1', [projectId]);

    const config = {
      ...(confRows[0] || {}),
      floors_above_ground: req.body.floors_above_ground || confRows[0]?.floors_above_ground || 4,
      ground_floor_config: req.body.ground_floor_config || confRows[0]?.ground_floor_config || 'parking_and_rooms',
      has_terrace_tank_slab: req.body.has_terrace_tank_slab !== undefined ? req.body.has_terrace_tank_slab : (confRows[0]?.has_terrace_tank_slab !== false),
      basement_count: req.body.basement_count !== undefined ? parseInt(req.body.basement_count, 10) : (confRows[0]?.basement_count || 0),
      upper_parking_count: req.body.upper_parking_count !== undefined ? parseInt(req.body.upper_parking_count, 10) : (confRows[0]?.upper_parking_count || 0),
      has_stilt_parking: req.body.has_stilt_parking !== undefined ? Boolean(req.body.has_stilt_parking) : (confRows[0]?.has_stilt_parking !== false),
      has_lift: req.body.has_lift !== undefined ? Boolean(req.body.has_lift) : (confRows[0]?.has_lift !== false),
      parking_floors: req.body.parking_floors || confRows[0]?.parking_floors || [],
      start_date: req.body.start_date || confRows[0]?.start_date || projRows[0]?.start_date || new Date().toISOString().split('T')[0]
    };

    // Generate activities
    const draftActivities = generateDraftActivities(config);

    // Clear existing uncommitted draft tasks for this project
    await client.query('DELETE FROM timeline_tasks WHERE project_id = $1 AND is_draft = TRUE', [projectId]);

    const createdDraftTasks = [];
    const tempIdToDbId = {};

    for (const act of draftActivities) {
      const { rows: [insertedTask] } = await client.query(
        `INSERT INTO timeline_tasks 
          (project_id, activity_key, task_name, category, section_name, construction_stage, floor_zone, floor_order, planned_start_date, planned_finish_date, forecast_start_date, forecast_finish_date, is_milestone, metadata, duration_days, status, order_index, is_draft, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'Not Started', $16, TRUE, $17)
         RETURNING *`,
        [
          projectId,
          act.activity_key,
          act.task_name,
          act.category,
          act.section_name,
          act.construction_stage,
          act.floor_zone,
          act.floor_order || 0,
          act.planned_start_date,
          act.planned_finish_date,
          act.forecast_start_date || act.planned_start_date,
          act.forecast_finish_date || act.planned_finish_date,
          Boolean(act.is_milestone),
          JSON.stringify(act.metadata || {}),
          act.duration_days,
          act.order_index,
          req.user.id
        ]
      );
      tempIdToDbId[act.temp_id] = insertedTask.id;
      createdDraftTasks.push({ ...insertedTask, predecessors: act.predecessors });
    }

    // Insert draft dependencies with configured dependency_type and lag_days
    for (const act of createdDraftTasks) {
      if (Array.isArray(act.predecessors)) {
        for (const pred of act.predecessors) {
          const predTempId = typeof pred === 'object' ? pred.predecessor_id : pred;
          const depType = typeof pred === 'object' ? (pred.type || 'FS') : 'FS';
          const lagDays = typeof pred === 'object' ? (pred.lag !== undefined ? pred.lag : 0) : 0;
          const predDbId = tempIdToDbId[predTempId];
          if (predDbId) {
            await client.query(
              `INSERT INTO timeline_task_dependencies (task_id, predecessor_task_id, dependency_type, lag_days)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT DO NOTHING`,
              [act.id, predDbId, depType, lagDays]
            );
          }
        }
      }
    }

    await client.query('COMMIT');

    res.json({
      message: `Generated ${createdDraftTasks.length} draft activities`,
      count: createdDraftTasks.length,
      tasks: createdDraftTasks
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error generating draft activities:', err);
    res.status(500).json({ error: 'Failed to generate draft activities' });
  } finally {
    client.release();
  }
});

// 4. POST /api/projects/:projectId/timeline/publish
// Transition draft tasks to published schedule, increment version, and record snapshot in a transaction
router.post('/publish', authenticate, checkProjectAccess(), requireManagement, async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  const { notes } = req.body;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Check draft tasks existence
    const { rows: draftTasks } = await client.query(
      `SELECT t.*, 
        COALESCE((SELECT json_agg(ttd.predecessor_task_id) FROM timeline_task_dependencies ttd WHERE ttd.task_id = t.id), '[]'::json) as predecessors
       FROM timeline_tasks t
       WHERE t.project_id = $1 AND t.is_draft = TRUE AND t.is_archived = FALSE
       ORDER BY t.order_index ASC`,
      [projectId]
    );

    if (draftTasks.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'No draft activities available to publish. Generate or add tasks first.' });
    }

    // Get current version number
    const { rows: verRows } = await client.query(
      'SELECT COALESCE(MAX(version_number), 0) + 1 as next_version FROM timeline_versions WHERE project_id = $1',
      [projectId]
    );
    const nextVersion = parseInt(verRows[0].next_version, 10);

    // Fetch configuration snapshot
    const { rows: confRows } = await client.query(
      'SELECT * FROM timeline_configurations WHERE project_id = $1',
      [projectId]
    );

    // Archive previously published tasks to maintain version provenance
    await client.query(
      'UPDATE timeline_tasks SET is_archived = TRUE WHERE project_id = $1 AND is_draft = FALSE',
      [projectId]
    );

    // Record timeline version
    const { rows: [versionRecord] } = await client.query(
      `INSERT INTO timeline_versions 
        (project_id, version_number, configuration_snapshot, tasks_snapshot, status, published_by, notes)
       VALUES ($1, $2, $3, $4, 'published', $5, $6)
       RETURNING *`,
      [
        projectId,
        nextVersion,
        JSON.stringify(confRows[0] || {}),
        JSON.stringify(draftTasks),
        req.user.id,
        notes || `Published Schedule v${nextVersion}`
      ]
    );

    // Mark current draft tasks as published
    await client.query(
      `UPDATE timeline_tasks 
       SET is_draft = FALSE, version_id = $1, updated_at = NOW()
       WHERE project_id = $2 AND is_draft = TRUE`,
      [versionRecord.id, projectId]
    );

    // Update configuration status
    await client.query(
      `UPDATE timeline_configurations
       SET status = 'published', published_version = $1, updated_at = NOW()
       WHERE project_id = $2`,
      [nextVersion, projectId]
    );

    // Audit log
    await client.query(
      `INSERT INTO timeline_audit_history (project_id, user_id, action, new_value)
       VALUES ($1, $2, 'PUBLISH_SCHEDULE', $3)`,
      [projectId, req.user.id, JSON.stringify({ version: nextVersion, taskCount: draftTasks.length })]
    );

    await client.query('COMMIT');

    res.json({
      message: `Schedule v${nextVersion} published successfully`,
      version: versionRecord,
      published_version: nextVersion
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error publishing schedule:', err);
    res.status(500).json({ error: 'Failed to publish schedule' });
  } finally {
    client.release();
  }
});

// 5. GET /api/projects/:projectId/timeline/tasks
// List timeline tasks (active or draft) with assignees, dependencies, and overdue indicator
router.get('/tasks', authenticate, checkProjectAccess(), async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  const { stage, category, status, show_draft, show_archived, search } = req.query;

  try {
    let query = `
      SELECT t.*,
        COALESCE(
          (SELECT json_agg(json_build_object('id', u.id, 'name', u.name, 'username', u.username, 'role', u.role))
           FROM timeline_task_assignments tta
           JOIN users u ON u.id = tta.user_id
           WHERE tta.task_id = t.id),
          '[]'::json
        ) as assignees,
        COALESCE(
          (SELECT json_agg(json_build_object('predecessor_id', ttd.predecessor_task_id, 'type', ttd.dependency_type, 'lag', ttd.lag_days, 'name', pt.task_name))
           FROM timeline_task_dependencies ttd
           JOIN timeline_tasks pt ON pt.id = ttd.predecessor_task_id
           WHERE ttd.task_id = t.id),
          '[]'::json
        ) as dependencies,
        COALESCE(
          (SELECT count(*)::int FROM timeline_task_evidence tte WHERE tte.task_id = t.id),
          0
        ) as evidence_count
      FROM timeline_tasks t
      WHERE t.project_id = $1
    `;
    const params = [projectId];

    if (show_draft === 'true') {
      query += ` AND t.is_draft = TRUE`;
    } else {
      query += ` AND t.is_draft = FALSE`;
    }

    if (show_archived === 'true') {
      query += ` AND t.is_archived = TRUE`;
    } else {
      query += ` AND t.is_archived = FALSE`;
    }

    if (stage) {
      params.push(stage);
      query += ` AND t.construction_stage = $${params.length}`;
    }

    if (category) {
      params.push(category);
      query += ` AND t.category = $${params.length}`;
    }

    if (status) {
      params.push(status);
      query += ` AND t.status = $${params.length}`;
    }

    if (search && search.trim()) {
      params.push(`%${search.trim().toLowerCase()}%`);
      query += ` AND (LOWER(t.task_name) LIKE $${params.length} OR LOWER(COALESCE(t.floor_zone, '')) LIKE $${params.length} OR LOWER(COALESCE(t.remarks, '')) LIKE $${params.length})`;
    }

    query += ` ORDER BY t.order_index ASC, t.planned_start_date ASC`;

    const { rows } = await pool.query(query, params);

    // Calculate dynamic indicators (Overdue, Upcoming)
    const todayStr = new Date().toISOString().split('T')[0];
    const enrichedTasks = rows.map(t => {
      const plannedFinish = t.planned_finish_date ? formatDateStr(t.planned_finish_date) : null;
      const plannedStart = t.planned_start_date ? formatDateStr(t.planned_start_date) : null;
      const forecastStart = t.forecast_start_date ? formatDateStr(t.forecast_start_date) : plannedStart;
      const forecastFinish = t.forecast_finish_date ? formatDateStr(t.forecast_finish_date) : plannedFinish;

      const isOverdue = t.status !== 'Completed' && (forecastFinish || plannedFinish) && (forecastFinish || plannedFinish) < todayStr;
      const isUpcoming = t.status === 'Not Started' && (forecastStart || plannedStart) && (forecastStart || plannedStart) > todayStr;

      return {
        ...t,
        is_overdue: isOverdue,
        is_upcoming: isUpcoming,
        planned_start_date: plannedStart,
        planned_finish_date: plannedFinish,
        forecast_start_date: forecastStart,
        forecast_finish_date: forecastFinish,
        actual_start_date: t.actual_start_date ? formatDateStr(t.actual_start_date) : null,
        actual_finish_date: t.actual_finish_date ? formatDateStr(t.actual_finish_date) : null,
        is_milestone: Boolean(t.is_milestone),
        metadata: typeof t.metadata === 'string' ? JSON.parse(t.metadata) : (t.metadata || {})
      };
    });

    res.json({ tasks: enrichedTasks, count: enrichedTasks.length });
  } catch (err) {
    console.error('Error fetching timeline tasks:', err);
    res.status(500).json({ error: 'Failed to fetch timeline tasks' });
  }
});

// 6. POST /api/projects/:projectId/timeline/tasks
// Create an individual task
router.post('/tasks', authenticate, checkProjectAccess(), requireManagement, async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  const {
    task_name,
    category,
    construction_stage,
    floor_zone,
    planned_start_date,
    planned_finish_date,
    duration_days,
    status,
    remarks,
    cost_estimate,
    assignees,
    predecessors,
    is_draft
  } = req.body;

  if (!task_name || !planned_start_date || !planned_finish_date) {
    return res.status(400).json({ error: 'task_name, planned_start_date, and planned_finish_date are required' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Get max order index
    const { rows: [maxOrder] } = await client.query(
      'SELECT COALESCE(MAX(order_index), 0) + 1 as next_order FROM timeline_tasks WHERE project_id = $1',
      [projectId]
    );

    const calcDuration = duration_days || Math.max(1, Math.round((new Date(planned_finish_date) - new Date(planned_start_date)) / (1000 * 60 * 60 * 24)) + 1);
    const forecastStart = req.body.forecast_start_date || planned_start_date;
    const forecastFinish = req.body.forecast_finish_date || planned_finish_date;
    const isMilestone = Boolean(req.body.is_milestone);
    const metadata = req.body.metadata ? JSON.stringify(req.body.metadata) : '{}';

    const { rows: [newTask] } = await client.query(
      `INSERT INTO timeline_tasks
        (project_id, task_name, category, construction_stage, floor_zone, planned_start_date, planned_finish_date, forecast_start_date, forecast_finish_date, is_milestone, metadata, duration_days, status, remarks, cost_estimate, order_index, is_draft, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, COALESCE($13, 'Not Started'), $14, $15, $16, COALESCE($17, FALSE), $18)
       RETURNING *`,
      [
        projectId,
        task_name.trim(),
        category || 'General Civil Works',
        construction_stage || 'Superstructure & Slab',
        floor_zone || null,
        planned_start_date,
        planned_finish_date,
        forecastStart,
        forecastFinish,
        isMilestone,
        metadata,
        calcDuration,
        status || 'Not Started',
        remarks || null,
        parseFloat(cost_estimate) || 0,
        maxOrder.next_order,
        is_draft === true,
        req.user.id
      ]
    );

    // Assign users
    if (Array.isArray(assignees)) {
      for (const userId of assignees) {
        await client.query(
          `INSERT INTO timeline_task_assignments (task_id, user_id, assigned_by)
           VALUES ($1, $2, $3)
           ON CONFLICT DO NOTHING`,
          [newTask.id, userId, req.user.id]
        );
      }
    }

    // Dependencies
    if (Array.isArray(predecessors)) {
      for (const pred of predecessors) {
        const predId = typeof pred === 'object' ? pred.predecessor_id : pred;
        const lag = typeof pred === 'object' ? (pred.lag || 0) : 0;
        const depType = typeof pred === 'object' ? (pred.type || 'FS') : 'FS';
        if (predId && predId !== newTask.id) {
          await client.query(
            `INSERT INTO timeline_task_dependencies (task_id, predecessor_task_id, dependency_type, lag_days)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT DO NOTHING`,
            [newTask.id, predId, depType, lag]
          );
        }
      }
    }

    // Audit log
    await client.query(
      `INSERT INTO timeline_audit_history (project_id, task_id, user_id, action, new_value)
       VALUES ($1, $2, $3, 'CREATE_TASK', $4)`,
      [projectId, newTask.id, req.user.id, JSON.stringify(newTask)]
    );

    await client.query('COMMIT');
    res.status(201).json({ task: newTask, message: 'Task created successfully' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error creating task:', err);
    res.status(500).json({ error: 'Failed to create timeline task' });
  } finally {
    client.release();
  }
});

// 7. PATCH /api/projects/:projectId/timeline/tasks/:taskId
// Update task details (planned/actual dates, duration, status, assignees, remarks, etc.)
router.patch('/tasks/:taskId', authenticate, checkProjectAccess(), async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  const taskId = parseInt(req.params.taskId, 10);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: [existingTask] } = await client.query(
      'SELECT * FROM timeline_tasks WHERE id = $1 AND project_id = $2',
      [taskId, projectId]
    );

    if (!existingTask) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Timeline task not found' });
    }

    // Check authorization: Employees can update actual progress / status if assigned; management can update all fields
    const { rows: assignmentRows } = await client.query(
      'SELECT 1 FROM timeline_task_assignments WHERE task_id = $1 AND user_id = $2',
      [taskId, req.user.id]
    );
    const isAssigned = assignmentRows.length > 0;
    const canManage = isManagement(req.user);

    if (!canManage && !isAssigned) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'You are not authorized to update this task' });
    }

    const {
      task_name,
      category,
      construction_stage,
      floor_zone,
      planned_start_date,
      planned_finish_date,
      actual_start_date,
      actual_finish_date,
      duration_days,
      status,
      remarks,
      cost_estimate,
      order_index,
      assignees,
      predecessors
    } = req.body;

    // Strict field-level restrictions for non-management assigned employees
    if (!canManage) {
      const MANAGEMENT_ONLY_FIELDS = [
        'task_name', 'category', 'construction_stage', 'floor_zone',
        'planned_start_date', 'planned_finish_date', 'duration_days',
        'cost_estimate', 'order_index', 'assignees', 'predecessors',
        'is_draft', 'is_archived', 'version_id', 'catalogue_activity_id',
        'forecast_start_date', 'forecast_finish_date', 'is_milestone', 'metadata'
      ];
      const attemptedForbidden = MANAGEMENT_ONLY_FIELDS.filter(k => req.body[k] !== undefined);
      if (attemptedForbidden.length > 0) {
        await client.query('ROLLBACK');
        return res.status(403).json({
          error: `Assigned employees cannot modify planned dates, assignments, dependencies, or administrative fields (${attemptedForbidden.join(', ')}). Only progress updates (status, actual dates, and remarks) are permitted.`
        });
      }
    }

    // Build update fields safely
    const updates = [];
    const params = [taskId, projectId];
    const existingMeta = typeof existingTask.metadata === 'string' ? JSON.parse(existingTask.metadata || '{}') : (existingTask.metadata || {});

    if (canManage) {
      if (task_name !== undefined) { params.push(task_name.trim()); updates.push(`task_name = $${params.length}`); }
      if (category !== undefined) { params.push(category); updates.push(`category = $${params.length}`); }
      if (construction_stage !== undefined) { params.push(construction_stage); updates.push(`construction_stage = $${params.length}`); }
      if (floor_zone !== undefined) { params.push(floor_zone); updates.push(`floor_zone = $${params.length}`); }
      if (planned_start_date !== undefined) { params.push(planned_start_date); updates.push(`planned_start_date = $${params.length}`); }
      if (planned_finish_date !== undefined) { params.push(planned_finish_date); updates.push(`planned_finish_date = $${params.length}`); }
      if (duration_days !== undefined) { params.push(duration_days); updates.push(`duration_days = $${params.length}`); }
      if (cost_estimate !== undefined) { params.push(parseFloat(cost_estimate) || 0); updates.push(`cost_estimate = $${params.length}`); }
      if (order_index !== undefined) { params.push(order_index); updates.push(`order_index = $${params.length}`); }
      if (req.body.forecast_start_date !== undefined) { params.push(req.body.forecast_start_date); updates.push(`forecast_start_date = $${params.length}`); }
      if (req.body.forecast_finish_date !== undefined) { params.push(req.body.forecast_finish_date); updates.push(`forecast_finish_date = $${params.length}`); }
      if (req.body.is_milestone !== undefined) { params.push(Boolean(req.body.is_milestone)); updates.push(`is_milestone = $${params.length}`); }

      let updatedMeta = req.body.metadata !== undefined
        ? (typeof req.body.metadata === 'string' ? JSON.parse(req.body.metadata) : req.body.metadata)
        : { ...existingMeta };

      // If management explicitly modifies planned or forecast dates for ground-floor brickwork, mark manual override
      const isGroundBrick = Boolean(
        existingMeta.is_ground_brickwork === true ||
        existingMeta.is_ground_brickwork === 'true' ||
        existingTask.activity_key === 'MASONRY:FLOOR_0:BRICKWORK' ||
        (existingTask.floor_zone === 'Ground Floor' && (existingTask.category === 'Masonry & Brickwork' || existingTask.section_name === 'Masonry Work'))
      );

      if (isGroundBrick && (planned_start_date !== undefined || planned_finish_date !== undefined || req.body.forecast_start_date !== undefined || req.body.forecast_finish_date !== undefined)) {
        updatedMeta.is_manually_overridden = true;
      }

      if (req.body.metadata !== undefined || updatedMeta.is_manually_overridden !== existingMeta.is_manually_overridden) {
        params.push(JSON.stringify(updatedMeta));
        updates.push(`metadata = $${params.length}`);
      }
    }

    // Status and actual dates can be updated by either management or assigned staff
    if (status !== undefined) {
      if (!['Not Started', 'In Progress', 'Completed', 'On Hold'].includes(status)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Invalid status value' });
      }
      params.push(status);
      updates.push(`status = $${params.length}`);

      // Auto-set actual start date when moved to In Progress if unset
      if (status === 'In Progress' && !existingTask.actual_start_date && !actual_start_date) {
        updates.push(`actual_start_date = CURRENT_DATE`);
      }
      // Note: Actual finish date is strictly manually entered from site execution records and not auto-filled
    }

    // Validate actual execution dates
    const effectiveActualStart = actual_start_date !== undefined ? (actual_start_date || null) : existingTask.actual_start_date;
    const effectiveActualFinish = actual_finish_date !== undefined ? (actual_finish_date || null) : existingTask.actual_finish_date;

    if (effectiveActualStart && effectiveActualFinish) {
      const sTime = new Date(effectiveActualStart).getTime();
      const fTime = new Date(effectiveActualFinish).getTime();
      if (isNaN(sTime) || isNaN(fTime)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Actual execution dates must be valid calendar dates' });
      }
      if (fTime < sTime) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Actual finish date cannot precede actual start date' });
      }
    }

    if (actual_start_date !== undefined) {
      params.push(actual_start_date || null);
      updates.push(`actual_start_date = $${params.length}`);
    }

    if (actual_finish_date !== undefined) {
      params.push(actual_finish_date || null);
      updates.push(`actual_finish_date = $${params.length}`);
    }

    if (remarks !== undefined) {
      params.push(remarks);
      updates.push(`remarks = $${params.length}`);
    }

    updates.push('updated_at = NOW()');

    const updateQuery = `
      UPDATE timeline_tasks
      SET ${updates.join(', ')}
      WHERE id = $1 AND project_id = $2
      RETURNING *
    `;
    const { rows: [updatedTask] } = await client.query(updateQuery, params);

    // Dynamic Construction Trigger: Third-Floor Slab completion event (strict structural slab sequence check)
    const is3rdFloorSlabMilestone = Boolean(
      existingMeta.milestone_code === 'SLAB_3RD_FLOOR' ||
      existingMeta.milestone_code === 'SLAB_3RD_TRIGGER' ||
      existingTask.activity_key === 'RCC:FLOOR_3:SLAB_CONCRETING' ||
      (existingMeta.is_trigger_milestone === true && (existingMeta.slab_floor === 3 || existingMeta.slab_floor_level === 3))
    );

    let forecastAdjustmentResult = null;

    if (is3rdFloorSlabMilestone) {
      // Fetch project building configuration
      const { rows: [conf] } = await client.query(
        'SELECT floors_above_ground FROM timeline_configurations WHERE project_id = $1',
        [projectId]
      );
      const totalFloors = conf ? parseInt(conf.floors_above_ground, 10) : 4;

      // FIXED BRICKWORK COMMENCEMENT RULE:
      // Applies for buildings with 3 or more floors above ground (totalFloors >= 3)
      if (totalFloors >= 3) {
        if (updatedTask.status === 'Completed') {
          const slabActualFinish = updatedTask.actual_finish_date ? formatDateStr(updatedTask.actual_finish_date) : formatDateStr(new Date());

          // Revised expected ground-floor brickwork start = Actual slab completion date + 1 calendar day
          const revisedBrickworkStart = formatDateStr(addCalendarDays(slabActualFinish, 1));

          // Fetch Ground Floor Brickwork task
          const { rows: [groundBrick] } = await client.query(
            `SELECT * FROM timeline_tasks
             WHERE project_id = $1
               AND is_archived = FALSE
               AND is_draft = $2
               AND (
                 activity_key = 'MASONRY:FLOOR_0:BRICKWORK'
                 OR metadata->>'is_ground_brickwork' = 'true'
                 OR (floor_zone = 'Ground Floor' AND (category = 'Masonry & Brickwork' OR section_name = 'Masonry Work'))
               )
             ORDER BY order_index ASC
             LIMIT 1`,
            [projectId, updatedTask.is_draft]
          );

          if (groundBrick) {
            const brickMeta = typeof groundBrick.metadata === 'string' ? JSON.parse(groundBrick.metadata || '{}') : (groundBrick.metadata || {});
            const isPhysicallyStarted = Boolean(groundBrick.actual_start_date || ['In Progress', 'Completed'].includes(groundBrick.status));
            const isManuallyOverridden = Boolean(brickMeta.is_manually_overridden);
            const currentForecastStart = groundBrick.forecast_start_date ? formatDateStr(groundBrick.forecast_start_date) : formatDateStr(groundBrick.planned_start_date);

            if (isPhysicallyStarted) {
              forecastAdjustmentResult = {
                ground_brickwork_task_id: groundBrick.id,
                skipped: true,
                reason: 'Ground Floor Brickwork has already physically commenced on site'
              };
              await client.query(
                `INSERT INTO timeline_audit_history 
                  (project_id, task_id, user_id, action, old_value, new_value)
                 VALUES ($1, $2, $3, 'FORECAST_RECALCULATION_SKIPPED', $4, $5)`,
                [
                  projectId,
                  groundBrick.id,
                  req.user.id,
                  JSON.stringify({ status: groundBrick.status, actual_start_date: groundBrick.actual_start_date }),
                  JSON.stringify({ reason: 'Ground Floor Brickwork has already physically commenced on site', trigger_task_id: taskId })
                ]
              );
            } else if (isManuallyOverridden) {
              forecastAdjustmentResult = {
                ground_brickwork_task_id: groundBrick.id,
                skipped: true,
                reason: 'Ground Floor Brickwork has an explicit management schedule override'
              };
              await client.query(
                `INSERT INTO timeline_audit_history 
                  (project_id, task_id, user_id, action, old_value, new_value)
                 VALUES ($1, $2, $3, 'FORECAST_RECALCULATION_SKIPPED', $4, $5)`,
                [
                  projectId,
                  groundBrick.id,
                  req.user.id,
                  JSON.stringify({ metadata: brickMeta }),
                  JSON.stringify({ reason: 'Ground Floor Brickwork has an explicit management schedule override', trigger_task_id: taskId })
                ]
              );
            } else if (currentForecastStart !== revisedBrickworkStart) {
              const revisedBrickworkFinish = formatDateStr(addCalendarDays(revisedBrickworkStart, groundBrick.duration_days - 1));

              await client.query(
                `UPDATE timeline_tasks
                 SET forecast_start_date = $1, forecast_finish_date = $2, updated_at = NOW()
                 WHERE id = $3`,
                [revisedBrickworkStart, revisedBrickworkFinish, groundBrick.id]
              );

              // Record automated forecast recalculation in audit history
              await client.query(
                `INSERT INTO timeline_audit_history 
                  (project_id, task_id, user_id, action, old_value, new_value)
                 VALUES ($1, $2, $3, 'AUTOMATIC_FORECAST_CALCULATION', $4, $5)`,
                [
                  projectId,
                  groundBrick.id,
                  req.user.id,
                  JSON.stringify({
                    forecast_start_date: currentForecastStart,
                    planned_start_date: formatDateStr(groundBrick.planned_start_date)
                  }),
                  JSON.stringify({
                    forecast_start_date: revisedBrickworkStart,
                    forecast_finish_date: revisedBrickworkFinish,
                    trigger_task_id: taskId,
                    trigger_milestone: 'SLAB_3RD_FLOOR',
                    actual_slab_completion_date: slabActualFinish
                  })
                ]
              );

              forecastAdjustmentResult = {
                ground_brickwork_task_id: groundBrick.id,
                previous_forecast_start: currentForecastStart,
                revised_forecast_start: revisedBrickworkStart,
                revised_forecast_finish: revisedBrickworkFinish
              };
            }
          }
        } else if (existingTask.status === 'Completed' && updatedTask.status !== 'Completed') {
          // Reopening completed 3rd floor slab: revert Ground Floor Brickwork forecast back to planned baseline IF NOT physically started AND NOT manually overridden
          const { rows: [groundBrick] } = await client.query(
            `SELECT * FROM timeline_tasks
             WHERE project_id = $1
               AND is_archived = FALSE
               AND is_draft = $2
               AND (
                 activity_key = 'MASONRY:FLOOR_0:BRICKWORK'
                 OR metadata->>'is_ground_brickwork' = 'true'
                 OR (floor_zone = 'Ground Floor' AND (category = 'Masonry & Brickwork' OR section_name = 'Masonry Work'))
               )
             ORDER BY order_index ASC
             LIMIT 1`,
            [projectId, updatedTask.is_draft]
          );

          if (groundBrick) {
            const brickMeta = typeof groundBrick.metadata === 'string' ? JSON.parse(groundBrick.metadata || '{}') : (groundBrick.metadata || {});
            const isPhysicallyStarted = Boolean(groundBrick.actual_start_date || groundBrick.status !== 'Not Started');
            const isManuallyOverridden = Boolean(brickMeta.is_manually_overridden);

            if (!isPhysicallyStarted && !isManuallyOverridden) {
              const baselineStart = formatDateStr(groundBrick.planned_start_date);
              const baselineFinish = formatDateStr(groundBrick.planned_finish_date);

              await client.query(
                `UPDATE timeline_tasks
                 SET forecast_start_date = planned_start_date, forecast_finish_date = planned_finish_date, updated_at = NOW()
                 WHERE id = $1`,
                [groundBrick.id]
              );

              await client.query(
                `INSERT INTO timeline_audit_history 
                  (project_id, task_id, user_id, action, old_value, new_value)
                 VALUES ($1, $2, $3, 'REVERT_FORECAST_ON_MILESTONE_REOPEN', $4, $5)`,
                [
                  projectId,
                  groundBrick.id,
                  req.user.id,
                  JSON.stringify({ forecast_start_date: formatDateStr(groundBrick.forecast_start_date) }),
                  JSON.stringify({ forecast_start_date: baselineStart, reason: '3rd Floor Slab reopened' })
                ]
              );

              forecastAdjustmentResult = {
                ground_brickwork_task_id: groundBrick.id,
                reverted_to_baseline: baselineStart
              };
            } else if (isManuallyOverridden) {
              await client.query(
                `INSERT INTO timeline_audit_history 
                  (project_id, task_id, user_id, action, old_value, new_value)
                 VALUES ($1, $2, $3, 'REVERT_FORECAST_PRESERVED_OVERRIDE', $4, $5)`,
                [
                  projectId,
                  groundBrick.id,
                  req.user.id,
                  JSON.stringify({ metadata: brickMeta }),
                  JSON.stringify({ reason: 'Manual schedule override preserved on 3rd Floor Slab reopen', trigger_task_id: taskId })
                ]
              );
            }
          }
        }
      }
    }

    // Update assignees if provided and user is management
    if (canManage && Array.isArray(assignees)) {
      await client.query('DELETE FROM timeline_task_assignments WHERE task_id = $1', [taskId]);
      for (const uid of assignees) {
        const { rows: [validUser] } = await client.query('SELECT id FROM users WHERE id = $1', [uid]);
        if (validUser) {
          await client.query(
            `INSERT INTO timeline_task_assignments (task_id, user_id, assigned_by)
             VALUES ($1, $2, $3)
             ON CONFLICT DO NOTHING`,
            [taskId, uid, req.user.id]
          );
        }
      }
    }

    // Update dependencies if provided and user is management (with strict cross-project protection)
    if (canManage && Array.isArray(predecessors)) {
      await client.query('DELETE FROM timeline_task_dependencies WHERE task_id = $1', [taskId]);
      for (const pred of predecessors) {
        const predId = typeof pred === 'object' ? pred.predecessor_id : pred;
        const lag = typeof pred === 'object' ? (pred.lag || 0) : 0;
        const depType = typeof pred === 'object' ? (pred.type || 'FS') : 'FS';
        if (predId && predId !== taskId) {
          // Cross-project protection: verify predecessor belongs to the same project
          const { rows: [validPred] } = await client.query(
            'SELECT id FROM timeline_tasks WHERE id = $1 AND project_id = $2',
            [predId, projectId]
          );
          if (!validPred) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: `Predecessor task ${predId} is invalid or does not belong to this project` });
          }

          await client.query(
            `INSERT INTO timeline_task_dependencies (task_id, predecessor_task_id, dependency_type, lag_days)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT DO NOTHING`,
            [taskId, predId, depType, lag]
          );
        }
      }
    }

    // Audit log
    await client.query(
      `INSERT INTO timeline_audit_history (project_id, task_id, user_id, action, old_value, new_value)
       VALUES ($1, $2, $3, 'UPDATE_TASK', $4, $5)`,
      [projectId, taskId, req.user.id, JSON.stringify(existingTask), JSON.stringify(updatedTask)]
    );

    await client.query('COMMIT');
    res.json({
      task: updatedTask,
      forecast_adjustment: forecastAdjustmentResult,
      message: forecastAdjustmentResult ? 'Task updated and Ground Floor Brickwork forecast recalculated' : 'Task updated successfully'
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error updating task:', err);
    res.status(500).json({ error: 'Failed to update timeline task' });
  } finally {
    client.release();
  }
});

// 8. DELETE /api/projects/:projectId/timeline/tasks/:taskId
// Archive or permanently delete task (Permanent delete restricted to admin)
router.delete('/tasks/:taskId', authenticate, checkProjectAccess(), requireManagement, async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  const taskId = parseInt(req.params.taskId, 10);
  const permanent = req.query.permanent === 'true';

  if (permanent && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Only administrative users can permanently delete timeline tasks' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: [existingTask] } = await client.query(
      'SELECT * FROM timeline_tasks WHERE id = $1 AND project_id = $2',
      [taskId, projectId]
    );

    if (!existingTask) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Task not found' });
    }

    if (permanent) {
      await client.query('DELETE FROM timeline_tasks WHERE id = $1', [taskId]);
      await client.query(
        `INSERT INTO timeline_audit_history (project_id, task_id, user_id, action, old_value)
         VALUES ($1, $2, $3, 'PERMANENT_DELETE_TASK', $4)`,
        [projectId, taskId, req.user.id, JSON.stringify(existingTask)]
      );
    } else {
      await client.query('UPDATE timeline_tasks SET is_archived = TRUE, updated_at = NOW() WHERE id = $1', [taskId]);
      await client.query(
        `INSERT INTO timeline_audit_history (project_id, task_id, user_id, action, old_value)
         VALUES ($1, $2, $3, 'ARCHIVE_TASK', $4)`,
        [projectId, taskId, req.user.id, JSON.stringify(existingTask)]
      );
    }

    await client.query('COMMIT');
    res.json({ message: permanent ? 'Task permanently deleted' : 'Task archived successfully' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error deleting task:', err);
    res.status(500).json({ error: 'Failed to delete task' });
  } finally {
    client.release();
  }
});

// 9. POST /api/projects/:projectId/timeline/tasks/:taskId/restore
// Restore an archived task (requires management)
router.post('/tasks/:taskId/restore', authenticate, checkProjectAccess(), requireManagement, async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  const taskId = parseInt(req.params.taskId, 10);

  try {
    const { rows: [restored] } = await pool.query(
      'UPDATE timeline_tasks SET is_archived = FALSE, updated_at = NOW() WHERE id = $1 AND project_id = $2 RETURNING *',
      [taskId, projectId]
    );

    if (!restored) {
      return res.status(404).json({ error: 'Task not found or does not belong to this project' });
    }

    await pool.query(
      `INSERT INTO timeline_audit_history (project_id, task_id, user_id, action, new_value)
       VALUES ($1, $2, $3, 'RESTORE_TASK', $4)`,
      [projectId, taskId, req.user.id, JSON.stringify(restored)]
    );

    res.json({ message: 'Task restored successfully', task: restored });
  } catch (err) {
    console.error('Error restoring task:', err);
    res.status(500).json({ error: 'Failed to restore task' });
  }
});

// 10. POST /api/projects/:projectId/timeline/tasks/:taskId/dependencies
// Dedicated dependency addition with strict same-project validation
router.post('/tasks/:taskId/dependencies', authenticate, checkProjectAccess(), requireManagement, async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  const taskId = parseInt(req.params.taskId, 10);
  const { predecessor_id, dependency_type = 'FS', lag_days = 0 } = req.body;

  if (!predecessor_id || parseInt(predecessor_id, 10) === taskId) {
    return res.status(400).json({ error: 'Valid predecessor task ID different from current task is required' });
  }

  const predId = parseInt(predecessor_id, 10);

  try {
    // Verify target task belongs to this project
    const { rows: [targetTask] } = await pool.query(
      'SELECT id FROM timeline_tasks WHERE id = $1 AND project_id = $2',
      [taskId, projectId]
    );
    if (!targetTask) return res.status(404).json({ error: 'Target task not found' });

    // Verify predecessor task belongs to the SAME project
    const { rows: [predTask] } = await pool.query(
      'SELECT id FROM timeline_tasks WHERE id = $1 AND project_id = $2',
      [predId, projectId]
    );
    if (!predTask) {
      return res.status(400).json({ error: `Predecessor task ${predId} does not belong to project ${projectId}` });
    }

    // Reject dependency cycles
    const { rows: existingEdges } = await pool.query(
      `SELECT d.task_id, d.predecessor_task_id
       FROM timeline_task_dependencies d
       JOIN timeline_tasks t ON t.id = d.task_id
       WHERE t.project_id = $1`,
      [projectId]
    );
    const { detectDependencyCycle } = require('../services/timelineGenerator');
    if (detectDependencyCycle(existingEdges, taskId, predId)) {
      return res.status(400).json({
        error: 'Dependency cycle detected: adding this predecessor creates a circular dependency.',
        code: 'DEPENDENCY_CYCLE'
      });
    }

    const { rows: [dep] } = await pool.query(
      `INSERT INTO timeline_task_dependencies (task_id, predecessor_task_id, dependency_type, lag_days)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (task_id, predecessor_task_id) DO UPDATE SET dependency_type = EXCLUDED.dependency_type, lag_days = EXCLUDED.lag_days
       RETURNING *`,
      [taskId, predId, dependency_type, parseInt(lag_days, 10) || 0]
    );

    res.status(201).json({ message: 'Dependency added successfully', dependency: dep });
  } catch (err) {
    console.error('Error adding dependency:', err);
    res.status(500).json({ error: 'Failed to add dependency' });
  }
});

// 11. DELETE /api/projects/:projectId/timeline/tasks/:taskId/dependencies/:predecessorId
// Remove a predecessor dependency
router.delete('/tasks/:taskId/dependencies/:predecessorId', authenticate, checkProjectAccess(), requireManagement, async (req, res) => {
  const taskId = parseInt(req.params.taskId, 10);
  const predId = parseInt(req.params.predecessorId, 10);

  try {
    await pool.query(
      'DELETE FROM timeline_task_dependencies WHERE task_id = $1 AND predecessor_task_id = $2',
      [taskId, predId]
    );
    res.json({ message: 'Dependency removed successfully' });
  } catch (err) {
    console.error('Error removing dependency:', err);
    res.status(500).json({ error: 'Failed to remove dependency' });
  }
});

// 12. POST /api/projects/:projectId/timeline/tasks/:taskId/evidence
// Upload site inspection photo or documentation evidence
router.post('/tasks/:taskId/evidence', authenticate, checkProjectAccess(), handleEvidenceUpload, async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  const taskId = parseInt(req.params.taskId, 10);

  if (!req.file) {
    return res.status(400).json({ error: 'No evidence file uploaded' });
  }

  try {
    const { rows: [task] } = await pool.query(
      'SELECT id, task_name FROM timeline_tasks WHERE id = $1 AND project_id = $2',
      [taskId, projectId]
    );
    if (!task) {
      if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      return res.status(404).json({ error: 'Task not found in this project' });
    }

    const relPath = path.relative(path.join(__dirname, '..'), req.file.path).replace(/\\/g, '/');
    const { rows: [evidence] } = await pool.query(
      `INSERT INTO timeline_task_evidence (task_id, file_path, file_name, file_size, mime_type, notes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [taskId, relPath, req.file.originalname, req.file.size, req.file.mimetype, req.body.notes || null, req.user.id]
    );

    await pool.query(
      `INSERT INTO timeline_audit_history (project_id, task_id, user_id, action, new_value)
       VALUES ($1, $2, $3, 'ATTACH_EVIDENCE', $4)`,
      [projectId, taskId, req.user.id, JSON.stringify({ file_name: req.file.originalname, file_id: evidence.id })]
    );

    res.status(201).json({ message: 'Evidence uploaded successfully', evidence });
  } catch (err) {
    if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    console.error('Error uploading evidence:', err);
    res.status(500).json({ error: 'Failed to record evidence' });
  }
});

// 13. GET /api/projects/:projectId/timeline/tasks/:taskId/evidence
// List all evidence for a specific task
router.get('/tasks/:taskId/evidence', authenticate, checkProjectAccess(), async (req, res) => {
  const taskId = parseInt(req.params.taskId, 10);
  try {
    const { rows } = await pool.query(
      `SELECT tte.*, u.name as uploader_name, u.role as uploader_role
       FROM timeline_task_evidence tte
       LEFT JOIN users u ON u.id = tte.uploaded_by
       WHERE tte.task_id = $1
       ORDER BY tte.created_at DESC`,
      [taskId]
    );
    res.json({ evidence: rows });
  } catch (err) {
    console.error('Error fetching evidence:', err);
    res.status(500).json({ error: 'Failed to load task evidence' });
  }
});

// 14. POST /api/projects/:projectId/timeline/tasks/:taskId/photo
// Upload or replace the single site execution photo for an activity (max 5 MB, JPG/PNG/WebP)
router.post('/tasks/:taskId/photo', authenticate, checkProjectAccess({ requireAssignmentOnMutation: true }), handlePhotoUpload, async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  const taskId = parseInt(req.params.taskId, 10);

  if (!req.file) {
    return res.status(400).json({ error: 'No photo file supplied' });
  }

  // Validate real image magic bytes (prevent disguised executables/scripts)
  if (!verifyImageSignature(req.file.path)) {
    if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'Invalid or corrupted image file signature. File is not a valid JPG, PNG, or WebP image.' });
  }

  try {
    const { rows: [task] } = await pool.query(
      'SELECT id, task_name, photo_path, photo_name FROM timeline_tasks WHERE id = $1 AND project_id = $2',
      [taskId, projectId]
    );

    if (!task) {
      if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      return res.status(404).json({ error: 'Task not found in this project' });
    }

    // Activity-level authorization: user must be management or assigned to the task
    const { rows: assignmentRows } = await pool.query(
      'SELECT 1 FROM timeline_task_assignments WHERE task_id = $1 AND user_id = $2',
      [taskId, req.user.id]
    );
    const isAssigned = assignmentRows.length > 0;
    const canManage = isManagement(req.user);

    if (!canManage && !isAssigned) {
      if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      return res.status(403).json({ error: 'You are not authorized to upload photos for this task' });
    }

    const relPath = path.relative(path.join(__dirname, '..'), req.file.path).replace(/\\/g, '/');
    const oldPhotoPath = task.photo_path;

    // Atomically persist new photo reference
    const { rows: [updatedTask] } = await pool.query(
      `UPDATE timeline_tasks
       SET photo_path = $1, photo_name = $2, photo_size = $3, photo_mime = $4, photo_uploaded_at = NOW(), updated_at = NOW()
       WHERE id = $5 AND project_id = $6
       RETURNING id, task_name, photo_path, photo_name, photo_size, photo_mime, photo_uploaded_at`,
      [relPath, req.file.originalname, req.file.size, req.file.mimetype, taskId, projectId]
    );

    // Lifecycle replacement: Only unlink previously stored file once new reference is safely committed
    if (oldPhotoPath && oldPhotoPath !== relPath) {
      const absOldPath = path.resolve(__dirname, '..', oldPhotoPath);
      if (fs.existsSync(absOldPath)) {
        try { fs.unlinkSync(absOldPath); } catch (e) { console.warn('Could not remove replaced photo:', e.message); }
      }
    }

    // Log in timeline audit history
    const auditAction = oldPhotoPath ? 'REPLACE_PHOTO' : 'UPLOAD_PHOTO';
    await pool.query(
      `INSERT INTO timeline_audit_history (project_id, task_id, user_id, action, new_value)
       VALUES ($1, $2, $3, $4, $5)`,
      [projectId, taskId, req.user.id, auditAction, JSON.stringify({ photo_name: req.file.originalname, photo_path: relPath, size: req.file.size })]
    );

    res.status(200).json({
      message: 'Site execution photo uploaded successfully',
      photo: {
        photo_path: updatedTask.photo_path,
        photo_name: updatedTask.photo_name,
        photo_size: updatedTask.photo_size,
        photo_mime: updatedTask.photo_mime,
        photo_uploaded_at: updatedTask.photo_uploaded_at
      }
    });
  } catch (err) {
    if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    console.error('Error uploading activity photo:', err);
    res.status(500).json({ error: 'Failed to record site execution photo' });
  }
});

// 15. DELETE /api/projects/:projectId/timeline/tasks/:taskId/photo
// Safely remove the site execution photo for an activity
router.delete('/tasks/:taskId/photo', authenticate, checkProjectAccess({ requireAssignmentOnMutation: true }), async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  const taskId = parseInt(req.params.taskId, 10);

  try {
    const { rows: [task] } = await pool.query(
      'SELECT id, photo_path, photo_name FROM timeline_tasks WHERE id = $1 AND project_id = $2',
      [taskId, projectId]
    );

    if (!task) {
      return res.status(404).json({ error: 'Task not found in this project' });
    }

    // Activity-level authorization: user must be management or assigned to the task
    const { rows: assignmentRows } = await pool.query(
      'SELECT 1 FROM timeline_task_assignments WHERE task_id = $1 AND user_id = $2',
      [taskId, req.user.id]
    );
    const isAssigned = assignmentRows.length > 0;
    const canManage = isManagement(req.user);

    if (!canManage && !isAssigned) {
      return res.status(403).json({ error: 'You are not authorized to delete photos for this task' });
    }

    if (!task.photo_path) {
      return res.status(200).json({ message: 'No photo to remove' });
    }

    const oldPath = task.photo_path;

    // Atomically clear database reference
    await pool.query(
      `UPDATE timeline_tasks
       SET photo_path = NULL, photo_name = NULL, photo_size = NULL, photo_mime = NULL, photo_uploaded_at = NULL, updated_at = NOW()
       WHERE id = $1 AND project_id = $2`,
      [taskId, projectId]
    );

    // Safely remove physical file
    const absPath = path.resolve(__dirname, '..', oldPath);
    if (fs.existsSync(absPath)) {
      try { fs.unlinkSync(absPath); } catch (e) { console.warn('Could not remove photo file:', e.message); }
    }

    // Log in timeline audit history
    await pool.query(
      `INSERT INTO timeline_audit_history (project_id, task_id, user_id, action, new_value)
       VALUES ($1, $2, $3, 'REMOVE_PHOTO', $4)`,
      [projectId, taskId, req.user.id, JSON.stringify({ removed_photo: task.photo_name })]
    );

    res.status(200).json({ message: 'Site execution photo removed successfully' });
  } catch (err) {
    console.error('Error removing activity photo:', err);
    res.status(500).json({ error: 'Failed to remove site execution photo' });
  }
});

// 14. GET /api/projects/:projectId/timeline/versions
// List all published revisions/versions of the project timeline
router.get('/versions', authenticate, checkProjectAccess(), async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  try {
    const { rows } = await pool.query(
      `SELECT tv.id, tv.version_number, tv.status, tv.published_at, tv.notes, u.name as published_by_name
       FROM timeline_versions tv
       LEFT JOIN users u ON u.id = tv.published_by
       WHERE tv.project_id = $1
       ORDER BY tv.version_number DESC`,
      [projectId]
    );
    res.json({ versions: rows });
  } catch (err) {
    console.error('Error fetching timeline versions:', err);
    res.status(500).json({ error: 'Failed to load timeline versions' });
  }
});

// 15. GET /api/projects/:projectId/timeline/versions/:versionNumber
// Retrieve full snapshot of a specific historical version
router.get('/versions/:versionNumber', authenticate, checkProjectAccess(), async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  const versionNum = parseInt(req.params.versionNumber, 10);

  try {
    const { rows: [version] } = await pool.query(
      `SELECT tv.*, u.name as published_by_name
       FROM timeline_versions tv
       LEFT JOIN users u ON u.id = tv.published_by
       WHERE tv.project_id = $1 AND tv.version_number = $2`,
      [projectId, versionNum]
    );

    if (!version) return res.status(404).json({ error: 'Timeline version not found' });
    res.json({ version });
  } catch (err) {
    console.error('Error retrieving timeline version snapshot:', err);
    res.status(500).json({ error: 'Failed to load timeline version details' });
  }
});

// 16. GET /api/projects/:projectId/timeline/history
// Retrieve audit history of timeline changes (strictly restricted to management-authorised roles)
router.get('/history', authenticate, checkProjectAccess(), requireManagement, async (req, res) => {
  const projectId = parseInt(req.params.projectId, 10);
  const { limit = 50, offset = 0, task_id, action } = req.query;

  try {
    let whereClauses = ['tah.project_id = $1'];
    let params = [projectId];

    if (task_id) {
      params.push(parseInt(task_id, 10));
      whereClauses.push(`tah.task_id = $${params.length}`);
    }
    if (action) {
      params.push(action);
      whereClauses.push(`tah.action = $${params.length}`);
    }

    const countQuery = `SELECT count(*)::int as total FROM timeline_audit_history tah WHERE ${whereClauses.join(' AND ')}`;
    const { rows: [{ total }] } = await pool.query(countQuery, params);

    params.push(parseInt(limit, 10));
    const limitClause = `LIMIT $${params.length}`;
    params.push(parseInt(offset, 10));
    const offsetClause = `OFFSET $${params.length}`;

    const dataQuery = `
      SELECT tah.*, u.name as user_name, u.role as user_role, tt.task_name
      FROM timeline_audit_history tah
      LEFT JOIN users u ON u.id = tah.user_id
      LEFT JOIN timeline_tasks tt ON tt.id = tah.task_id
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY tah.created_at DESC
      ${limitClause} ${offsetClause}
    `;

    const { rows } = await pool.query(dataQuery, params);
    res.json({ history: rows, total, limit: parseInt(limit, 10), offset: parseInt(offset, 10) });
  } catch (err) {
    console.error('Error fetching timeline history:', err);
    res.status(500).json({ error: 'Failed to fetch timeline activity history' });
  }
});

module.exports = router;
