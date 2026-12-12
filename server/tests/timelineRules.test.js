// server/tests/timelineRules.test.js
const {
  generateDraftActivities,
  calculateStructuralSlabs,
  addCalendarDays,
  formatDateStr,
  detectDependencyCycle,
  validateMasonryPrerequisite
} = require('../services/timelineGenerator');

describe('Timeline Engine Rules (Section 7 & Section 12)', () => {
  test('Slab count follows building: habitable + terrace (+ tank/plinth/basement/podium), terrace/tank is its own stage', () => {
    const slabsNoTank = calculateStructuralSlabs({
      floors_above_ground: 5,
      basement_count: 0,
      upper_parking_count: 0,
      has_terrace_tank_slab: false
    });
    expect(slabsNoTank.habitableSlabs).toBe(5);
    expect(slabsNoTank.terraceSlabs).toBe(1);
    expect(slabsNoTank.tankSlabs).toBe(0);
    // Habitable + Terrace = floors + 1 (plus plinth slab stored separately)
    expect(slabsNoTank.habitableSlabs + slabsNoTank.terraceSlabs).toBe(6);

    const slabsWithTank = calculateStructuralSlabs({
      floors_above_ground: 5,
      basement_count: 0,
      upper_parking_count: 0,
      has_terrace_tank_slab: true
    });
    expect(slabsWithTank.tankSlabs).toBe(1);
    expect(slabsWithTank.totalSlabs).toBe(slabsNoTank.totalSlabs + 1);
  });

  test('For >= 3 floors, Masonry starts at slab 3 completion + 1 day and overlaps remaining RCC', () => {
    const tasks = generateDraftActivities({
      floors_above_ground: 5,
      start_date: '2026-01-01',
      masonry_lag_days: 1,
      additional_work_config: { elevation: false, lift: false, fire: false, solar: false }
    });

    const slab3 = tasks.find((t) => t.activity_key === 'RCC:FLOOR_3:SLAB_CONCRETING');
    const gfBrickwork = tasks.find((t) => t.activity_key === 'MASONRY:FLOOR_0:BRICKWORK');
    const terraceSlab = tasks.find((t) => t.activity_key === 'RCC:TERRACE:SLAB_CONCRETING');

    expect(slab3).toBeDefined();
    expect(gfBrickwork).toBeDefined();
    expect(terraceSlab).toBeDefined();

    // Masonry starts = slab 3 completion + 1 day
    const expectedMasonryStart = formatDateStr(addCalendarDays(slab3.planned_finish_date, 1));
    expect(gfBrickwork.planned_start_date).toBe(expectedMasonryStart);

    // Masonry overlaps remaining RCC (starts before terrace slab finishes)
    expect(gfBrickwork.planned_start_date < terraceSlab.planned_finish_date).toBe(true);

    // Prerequisite check passes
    const validation = validateMasonryPrerequisite(tasks);
    expect(validation.valid).toBe(true);
  });

  test('Optional tasks are absent unless selected', () => {
    const withoutOptional = generateDraftActivities({
      floors_above_ground: 3,
      start_date: '2026-01-01',
      additional_work_config: { elevation: false, lift: false, fire: false, solar: false }
    });
    expect(withoutOptional.some((t) => t.section_name === 'Additional Work')).toBe(false);

    const withSolarOnly = generateDraftActivities({
      floors_above_ground: 3,
      start_date: '2026-01-01',
      additional_work_config: { elevation: false, lift: false, fire: false, solar: true }
    });
    const addTasks = withSolarOnly.filter((t) => t.section_name === 'Additional Work');
    expect(addTasks).toHaveLength(1);
    expect(addTasks[0].activity_key).toBe('ADDITIONAL:SOLAR_INSTALLATION');
  });

  test('Dependency cycle detection rejects self-loops and multi-hop cycles', () => {
    const edges = [
      { task_id: 2, predecessor_task_id: 1 }, // 1 -> 2
      { task_id: 3, predecessor_task_id: 2 }  // 2 -> 3
    ];
    // Self loop: 1 -> 1
    expect(detectDependencyCycle(edges, 1, 1)).toBe(true);
    // Multi-hop cycle: 3 -> 1 (since 1 -> 2 -> 3 already exists)
    expect(detectDependencyCycle(edges, 1, 3)).toBe(true);
    // Valid forward edge: 3 -> 4
    expect(detectDependencyCycle(edges, 4, 3)).toBe(false);
  });

  test('validateMasonryPrerequisite rejects masonry starting before its prerequisite slab finishes', () => {
    const badTasks = [
      {
        temp_id: 'slab3',
        activity_key: 'RCC:FLOOR_3:SLAB_CONCRETING',
        task_name: 'Third Floor Slab Concreting',
        section_name: 'RCC Work',
        planned_start_date: '2026-02-01',
        planned_finish_date: '2026-02-10'
      },
      {
        temp_id: 'brick0',
        activity_key: 'MASONRY:FLOOR_0:BRICKWORK',
        task_name: 'Ground Floor Brickwork',
        section_name: 'Masonry Work',
        planned_start_date: '2026-02-09',
        planned_finish_date: '2026-02-20',
        predecessors: [{ predecessor_id: 'slab3', predecessor_key: 'RCC:FLOOR_3:SLAB_CONCRETING' }]
      }
    ];
    const res = validateMasonryPrerequisite(badTasks);
    expect(res.valid).toBe(false);
    expect(res.errors[0].code).toBe('MASONRY_BEFORE_PREREQUISITE_SLAB');
  });
});
