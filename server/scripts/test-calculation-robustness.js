// server/scripts/test-calculation-robustness.js
// Comprehensive, deterministic, read-only Calculation Robustness, Boundary & Interaction Test Runner
// Execution: node server/scripts/test-calculation-robustness.js

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ExcelJS = require('exceljs');

const {
  SQM_TO_SQFT,
  DEFAULT_LOBBY_AREA_PCT,
  DEFAULT_ESTIMATED_COST_A_RATE,
  DEFAULT_ESTIMATED_COST_B_RATE,
  ROAD_WIDTH_TOTAL_TDR_MAP,
  ROAD_WIDTH_TDR_MAP,
  isParkingOnlyFloor,
  isGroundParkingFloor,
  validateAreaStatementInputs,
  calculateParkingRequirements,
  calculateAreaMetrics,
  calculateFinancialMetrics,
  evaluateRedevelopmentPlots
} = require('../services/feasibilityEngine');
const { generateStandardFloorHierarchy } = require('../services/buildingHierarchyService');
const { buildFeasibilityReportModel } = require('../services/feasibilityReportModel');
const { generateFeasibilityExcelBuffer, generateFeasibilityPdfBuffer } = require('../services/feasibilityExportService');

const WORKBOOK_FILENAME = '( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx';
const WORKBOOK_PATH = path.resolve(__dirname, '../../', WORKBOOK_FILENAME);
const REPORT_DIR = path.resolve(__dirname, 'reports');
const RESULTS_JSON = path.join(REPORT_DIR, 'calculation-robustness-results.json');
const RESULTS_TXT = path.join(REPORT_DIR, 'calculation-robustness-results.txt');
const MATRIX_JSON = path.join(REPORT_DIR, 'calculation-dependency-matrix.json');

// Exact Akshay Gulhane baseline fixture (matching Audit 73)
function getBaselineFixture() {
  const statement = {
    plot_area_sqm: 532.2743,
    dp_deductions_sqm: 0,
    basic_fsi_factor: 1.1,
    paid_fsi_factor: 0.5,
    proposed_paid_fsi_factor: 0.5,
    total_tdr_factor: 0.2,
    regular_tdr_factor: 0.1,
    slum_tdr_factor: 0.1,
    proposed_regular_tdr_factor: 0.1,
    proposed_slum_tdr_factor: 0.1,
    building_use: 'Residential',
    ancillary_residential_pct: 0.6,
    ancillary_commercial_pct: 0.8,
    lobby_area_pct: 15,
    is_gunthewari: false
  };
  const floors = [
    { id: 1, floor_key: 'ground_floor', floor_name: 'Stilt Parking', floor_order: 1, floor_type: 'parking', usage_type: 'Parking', height_meters: 0, no_of_units: 0, pline_area_sqm: 0, is_pline_overridden: false, is_active: true },
    { id: 2, floor_key: 'floor_1', floor_name: '1st Floor', floor_order: 2, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: 284.8916, is_pline_overridden: true, is_active: true },
    { id: 3, floor_key: 'floor_2', floor_name: '2nd Floor', floor_order: 3, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: 284.8916, is_pline_overridden: true, is_active: true },
    { id: 4, floor_key: 'floor_3', floor_name: '3rd Floor', floor_order: 4, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: 284.8916, is_pline_overridden: true, is_active: true },
    { id: 5, floor_key: 'floor_4', floor_name: '4th Floor', floor_order: 5, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: 284.8916, is_pline_overridden: true, is_active: true },
    { id: 6, floor_key: 'floor_5', floor_name: '5th Floor', floor_order: 6, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: 284.8916, is_pline_overridden: true, is_active: true },
    { id: 7, floor_key: 'floor_6', floor_name: '6th Floor', floor_order: 7, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 2, pline_area_sqm: 106.5401, is_pline_overridden: true, is_active: true }
  ];
  const financial = {
    rr_rate_per_sqm: 10500,
    estimated_cost_a_rate: 15000,
    estimated_cost_b_rate: 26620,
    tdr_purchase_factor: 0.65,
    cost_of_plot_rate_per_sqm: 3500 * SQM_TO_SQFT,
    is_cost_of_plot_included: true,
    cost_of_construction_rate: 2000 * SQM_TO_SQFT,
    infrastructure_rate_per_sqm: 2000 * SQM_TO_SQFT,
    basement_area_sqm: 0,
    basement_rate_per_sqm: 5500,
    interest_amount: 0,
    rent_tenements: 10,
    rent_per_tenement_per_month: 15000,
    rent_months: 0,
    stacked_parking_slots: 7,
    stacked_parking_cost_per_slot: 300000,
    minor_expenses: null,
    bpms_staff_charges: 10000,
    airport_noc: 15000,
    fire_noc: 300000,
    entertainment_charges: 350000,
    extra_stamp_duty: null,
    advocate_fees: null
  };
  const statutoryItems = [
    { charge_code: 'PLAN_REGISTRATION', charge_name: 'PLAN REGISTRATION FEES', is_enabled: true },
    { charge_code: 'SECURITY_DEPOSIT', charge_name: 'SECURITY DEPOSIT', is_enabled: true },
    { charge_code: 'STACKING_CHARGES', charge_name: 'STACKING CHARGES', is_enabled: true },
    { charge_code: 'ANCILLARY_CHARGES', charge_name: 'ANCILLARY AREA CHARGES', is_enabled: true, rr_percentage: 10 },
    { charge_code: 'SEWER_CONNECTION', charge_name: 'SEWER CONNECTION CHARGES', is_enabled: true },
    { charge_code: 'DEVELOPMENT_CHARGES', charge_name: 'DEVELOPMENT CHARGES', is_enabled: true, rr_percentage: 2 },
    { charge_code: 'PREMIUM_FSI', charge_name: 'PREMIUM FSI CHARGES', is_enabled: true, rr_percentage: 35 },
    { charge_code: 'TREE_PLANTATION', charge_name: 'TREE PLANTATION', is_enabled: true },
    { charge_code: 'HERITAGE_FUND', charge_name: 'HERITAGE FUND', is_enabled: true },
    { charge_code: 'LABOUR_WELFARE_CESS', charge_name: 'LABOUR WELFARE CESS', is_enabled: true },
    { charge_code: 'RAIN_WATER_HARVESTING', charge_name: 'RAIN WATER HARVESTING CHARGES', is_enabled: true, amount: 0 },
    { charge_code: 'TDR_LOADING_CHARGES', charge_name: 'TDR LOADING CHARGES', is_enabled: true, rr_percentage: 3 },
    { charge_code: 'AMALGAMATION', charge_name: 'AMALGAMATION CHARGES', is_enabled: true, rate_multiplier: 0 },
    { charge_code: 'LABOUR_WELFARE_PARKING', charge_name: 'LABOUR WELFARE ON PARKING AREA', is_enabled: true, amount: 0 }
  ];
  const salableUnits = [
    { id: 1, unit_name: 'RESIDENTIAL UNITS 101', building_use: 'Residential', carpet_area_sqm: 75.469, carpet_area_sqft: 75.469 * SQM_TO_SQFT, loading_mode: 'percentage', loading_pct: 25, unit_count: 5, landowner_unit_count: 0, rate_per_sqft: 4800 },
    { id: 2, unit_name: 'RESIDENTIAL UNITS 102', building_use: 'Residential', carpet_area_sqm: 69.6251, carpet_area_sqft: 69.6251 * SQM_TO_SQFT, loading_mode: 'percentage', loading_pct: 25, unit_count: 5, landowner_unit_count: 0, rate_per_sqft: 4800 },
    { id: 3, unit_name: 'RESIDENTIAL UNITS 103', building_use: 'Residential', carpet_area_sqm: 80.8638, carpet_area_sqft: 80.8638 * SQM_TO_SQFT, loading_mode: 'percentage', loading_pct: 25, unit_count: 5, landowner_unit_count: 0, rate_per_sqft: 4800 },
    { id: 4, unit_name: 'RESIDENTIAL UNITS 104', building_use: 'Residential', carpet_area_sqm: 75.5446, carpet_area_sqft: 75.5446 * SQM_TO_SQFT, loading_mode: 'percentage', loading_pct: 25, unit_count: 5, landowner_unit_count: 0, rate_per_sqft: 4800 },
    { id: 5, unit_name: 'RESIDENTIAL UNITS 105', building_use: 'Residential', carpet_area_sqm: 52, carpet_area_sqft: 52 * SQM_TO_SQFT, loading_mode: 'percentage', loading_pct: 25, unit_count: 1, landowner_unit_count: 0, rate_per_sqft: 4800 },
    { id: 6, unit_name: 'RESIDENTIAL UNITS 106', building_use: 'Residential', carpet_area_sqm: 50, carpet_area_sqft: 50 * SQM_TO_SQFT, loading_mode: 'percentage', loading_pct: 25, unit_count: 1, landowner_unit_count: 0, rate_per_sqft: 4800 }
  ];
  return { statement, floors, financial, statutoryItems, salableUnits };
}

const scenarios = [];
function recordScenario({ id, module, title, sourceFile, fnName, inputs, expected, actual, tolerance = 0.01, statusOverride = null, failureClass = null, note = '' }) {
  let status = statusOverride;
  let diff = null;

  if (!status) {
    if (typeof expected === 'number' && typeof actual === 'number') {
      if (!Number.isFinite(actual)) {
        status = 'FAIL';
      } else {
        diff = Number((actual - expected).toFixed(6));
        status = Math.abs(diff) <= tolerance ? 'PASS' : 'FAIL';
      }
    } else if (typeof expected === 'boolean' || typeof expected === 'string' || expected === null) {
      status = actual === expected ? 'PASS' : 'FAIL';
    } else {
      status = JSON.stringify(actual) === JSON.stringify(expected) ? 'PASS' : 'FAIL';
    }
  }

  scenarios.push({
    id,
    module,
    title,
    sourceFile,
    fnName,
    inputs,
    expected,
    actual,
    diff,
    tolerance,
    status,
    failureClass: status === 'PASS' ? null : (failureClass || 'DS16 Calculation Defect'),
    note
  });
}

async function runAll() {
  const wbHash = fs.existsSync(WORKBOOK_PATH)
    ? crypto.createHash('sha256').update(fs.readFileSync(WORKBOOK_PATH)).digest('hex').toUpperCase()
    : null;

  // =========================================================================
  // MODULE A: PLOT AREA & DP DEDUCTIONS
  // =========================================================================
  {
    const { statement, floors } = getBaselineFixture();
    const m0 = calculateAreaMetrics(statement, floors);
    recordScenario({
      id: 'A-01', module: 'A. Plot Area & DP', title: 'Baseline plot area 532.2743 sq m -> Net Plotable 532.2743',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { plot_area_sqm: 532.2743, dp_deductions_sqm: 0 },
      expected: 532.2743, actual: m0.plotableAreaSqm, tolerance: 0.0001
    });

    const mSmall = calculateAreaMetrics({ ...statement, plot_area_sqm: 120.5, dp_deductions_sqm: 20.5 }, []);
    recordScenario({
      id: 'A-02', module: 'A. Plot Area & DP', title: 'Smaller plot (120.5) with partial DP deduction (20.5) -> Net 100.0',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { plot_area_sqm: 120.5, dp_deductions_sqm: 20.5 },
      expected: 100.0, actual: mSmall.plotableAreaSqm, tolerance: 0.0001
    });

    const mLarge = calculateAreaMetrics({ ...statement, plot_area_sqm: 50000, dp_deductions_sqm: 5000 }, []);
    recordScenario({
      id: 'A-03', module: 'A. Plot Area & DP', title: 'Large plot (50,000) with DP (5,000) -> Net 45,000, Basic FSI 49,500',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { plot_area_sqm: 50000, dp_deductions_sqm: 5000 },
      expected: 49500, actual: mLarge.permissibleFsiSqm, tolerance: 0.01
    });

    const mEqual = calculateAreaMetrics({ ...statement, plot_area_sqm: 500, dp_deductions_sqm: 500 }, []);
    recordScenario({
      id: 'A-04', module: 'A. Plot Area & DP', title: 'DP deduction equal to plot area -> Net 0, Permissible FSI 0',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { plot_area_sqm: 500, dp_deductions_sqm: 500 },
      expected: 0, actual: mEqual.plotableAreaSqm, tolerance: 0
    });

    const vExceed = validateAreaStatementInputs({ ...statement, plot_area_sqm: 500, dp_deductions_sqm: 501 });
    recordScenario({
      id: 'A-05', module: 'A. Plot Area & DP', title: 'DP deduction exceeding plot area rejected by validator',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'validateAreaStatementInputs',
      inputs: { plot_area_sqm: 500, dp_deductions_sqm: 501 },
      expected: false, actual: vExceed.valid
    });

    const vNeg = validateAreaStatementInputs({ ...statement, plot_area_sqm: -10 });
    recordScenario({
      id: 'A-06', module: 'A. Plot Area & DP', title: 'Negative plot area rejected by validator',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'validateAreaStatementInputs',
      inputs: { plot_area_sqm: -10 },
      expected: false, actual: vNeg.valid
    });

    const mTiny = calculateAreaMetrics({ ...statement, plot_area_sqm: 0.05, dp_deductions_sqm: 0.01 }, []);
    recordScenario({
      id: 'A-07', module: 'A. Plot Area & DP', title: 'Very small decimal plot area (0.05 - 0.01 = 0.04) preserved without clamping to 0',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { plot_area_sqm: 0.05, dp_deductions_sqm: 0.01 },
      expected: 0.04, actual: mTiny.plotableAreaSqm, tolerance: 0.0001
    });
  }

  // =========================================================================
  // MODULE B: FSI & TDR
  // =========================================================================
  {
    const base = { plot_area_sqm: 1000, dp_deductions_sqm: 0, basic_fsi_factor: 1.1, paid_fsi_factor: 0.5, road_width_m: 12, building_use: 'Residential' };
    const mZeroTdr = calculateAreaMetrics({ ...base, proposed_paid_fsi_factor: 0, proposed_regular_tdr_factor: 0, proposed_slum_tdr_factor: 0 }, []);
    recordScenario({
      id: 'B-01', module: 'B. FSI & TDR', title: 'Zero Paid FSI & Zero TDR consumed -> Proposed FSI = 1.1 (not permissible 2.25)',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { road_width_m: 12, proposed_paid_fsi_factor: 0, proposed_regular_tdr_factor: 0, proposed_slum_tdr_factor: 0 },
      expected: 1.1, actual: mZeroTdr.proposedTotalFsi, tolerance: 0.0001
    });

    const mMaxRoad = calculateAreaMetrics({ ...base, road_width_m: 24, proposed_paid_fsi_factor: 0.5, proposed_regular_tdr_factor: 0.55, proposed_slum_tdr_factor: 0.55 }, []);
    recordScenario({
      id: 'B-02', module: 'B. FSI & TDR', title: 'Max Road 24m (TDR 1.10 = 0.55 Reg + 0.55 Slum) -> Total FSI 2.70',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { road_width_m: 24, proposed_paid_fsi_factor: 0.5, proposed_regular_tdr_factor: 0.55, proposed_slum_tdr_factor: 0.55 },
      expected: 2.7, actual: mMaxRoad.proposedTotalFsi, tolerance: 0.0001
    });

    const mGunth = calculateAreaMetrics({ ...base, road_width_m: 12, is_gunthewari: true }, []);
    recordScenario({
      id: 'B-03', module: 'B. FSI & TDR', title: 'Gunthewari 12m road -> Eligible TDR = 50% of 0.65 = 0.325 (0.1625 Reg + 0.1625 Slum)',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { road_width_m: 12, is_gunthewari: true },
      expected: 0.325, actual: mGunth.eligibleTdrFactor, tolerance: 0.0001
    });

    const vTdrExceed = validateAreaStatementInputs({ ...base, road_width_m: 12, proposed_regular_tdr_factor: 0.5, proposed_slum_tdr_factor: 0.3 });
    recordScenario({
      id: 'B-04', module: 'B. FSI & TDR', title: 'Proposed TDR exceeding 12m road eligibility (0.65) rejected',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'validateAreaStatementInputs',
      inputs: { road_width_m: 12, proposed_regular_tdr_factor: 0.5, proposed_slum_tdr_factor: 0.3 },
      expected: false, actual: vTdrExceed.valid
    });

    const fmTdrCost = calculateFinancialMetrics({ rr_rate_per_sqm: 10000, tdr_purchase_factor: 0.75 }, [], [], mMaxRoad);
    recordScenario({
      id: 'B-05', module: 'B. FSI & TDR', title: 'TDR acquisition cost = proposedTdrSqm (1100) * 10000 * 0.75 = 8,250,000',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateFinancialMetrics',
      inputs: { proposedTdrSqm: 1100, rr_rate_per_sqm: 10000, tdr_purchase_factor: 0.75 },
      expected: 8250000, actual: fmTdrCost.costOfTdrB, tolerance: 0.01
    });
  }

  // =========================================================================
  // MODULE C: FLOOR-WISE AREA STATEMENT
  // =========================================================================
  {
    const baseStmt = { plot_area_sqm: 1000, dp_deductions_sqm: 0, basic_fsi_factor: 1.1, paid_fsi_factor: 0.5, road_width_m: 12, building_use: 'Residential' };
    for (const count of [1, 2, 3, 4, 5, 6]) {
      const hierarchy = generateStandardFloorHierarchy({ floors_above_ground: count, ground_floor_config: 'stilt', has_stilt_parking: true });
      const m = calculateAreaMetrics(baseStmt, hierarchy.map((f, i) => ({ ...f, id: i + 1, is_active: true })));
      const gf = m.evaluatedFloors.find((f) => f.floor_key === 'ground_floor');
      recordScenario({
        id: `C-G+${count}`, module: 'C. Floor-Wise', title: `Stilt + ${count} habitable floors -> Stilt P-Line=0, Height=0, Lobby=0, Units=0, habitable=${count}`,
        sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
        inputs: { floors_above_ground: count, ground_floor_config: 'stilt' },
        expected: true,
        actual: Boolean(gf && gf.pline_area_sqm === 0 && gf.height_meters === 0 && gf.lobby_area_sqm === 0 && gf.no_of_units === 0 && gf.area_for_1_unit_raw === null && m.applicableHabitableFloorsCount === count)
      });
    }

    const gOnly = generateStandardFloorHierarchy({ floors_above_ground: 1, ground_floor_config: 'commercial_shops', has_stilt_parking: false, building_type: 'Commercial' });
    const mGComm = calculateAreaMetrics({ ...baseStmt, building_use: 'Commercial' }, gOnly.map((f, i) => ({ ...f, id: i + 1, is_active: true })));
    const gfComm = mGComm.evaluatedFloors.find((f) => f.floor_key === 'ground_floor');
    recordScenario({
      id: 'C-GF-COMM', module: 'C. Floor-Wise', title: 'Ground Floor Commercial -> habitable, usage=Commercial, height=3.6m, P-Line > 0',
      sourceFile: 'server/services/buildingHierarchyService.js', fnName: 'generateStandardFloorHierarchy',
      inputs: { ground_floor_config: 'commercial_shops', has_stilt_parking: false },
      expected: true,
      actual: Boolean(gfComm && !gfComm.is_parking && gfComm.usage_type === 'Commercial' && gfComm.height_meters === 3.6 && gfComm.pline_area_sqm > 0)
    });

    const gRes = generateStandardFloorHierarchy({ floors_above_ground: 2, ground_floor_config: 'residential', has_stilt_parking: false });
    const mGRes = calculateAreaMetrics(baseStmt, gRes.map((f, i) => ({ ...f, id: i + 1, is_active: true })));
    const gfRes = mGRes.evaluatedFloors.find((f) => f.floor_key === 'ground_floor');
    recordScenario({
      id: 'C-GF-RES', module: 'C. Floor-Wise', title: 'Ground Floor Residential -> habitable, usage=Residential, height=3.0m, P-Line > 0',
      sourceFile: 'server/services/buildingHierarchyService.js', fnName: 'generateStandardFloorHierarchy',
      inputs: { ground_floor_config: 'residential', has_stilt_parking: false },
      expected: true,
      actual: Boolean(gfRes && !gfRes.is_parking && gfRes.usage_type === 'Residential' && gfRes.height_meters === 3 && gfRes.pline_area_sqm > 0)
    });

    const bsmt = generateStandardFloorHierarchy({ floors_above_ground: 3, basement_count: 2, upper_parking_count: 1, ground_floor_config: 'stilt', has_stilt_parking: true });
    const mBsmt = calculateAreaMetrics(baseStmt, bsmt.map((f, i) => ({ ...f, id: i + 1, is_active: true })));
    const b1 = mBsmt.evaluatedFloors.find((f) => f.floor_key === 'basement_1');
    const up1 = mBsmt.evaluatedFloors.find((f) => f.floor_key === 'upper_parking_1');
    recordScenario({
      id: 'C-BSMT-POD', module: 'C. Floor-Wise', title: 'Basement (0m) + Upper Parking (3m) -> both parking-only (P-Line=0), only Upper Parking adds to H',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { basement_count: 2, upper_parking_count: 1, floors_above_ground: 3 },
      expected: 12, actual: mBsmt.totalHeightMeters, tolerance: 0.01,
      note: `B1 P-Line=${b1.pline_area_sqm}, UP1 P-Line=${up1.pline_area_sqm}`
    });
  }

  // =========================================================================
  // MODULE D: ANCILLARY AREA
  // =========================================================================
  {
    const base = { plot_area_sqm: 1000, dp_deductions_sqm: 0, basic_fsi_factor: 1.1, paid_fsi_factor: 0.5, road_width_m: 12 };
    const mRes = calculateAreaMetrics({ ...base, building_use: 'Residential' }, []);
    recordScenario({
      id: 'D-01', module: 'D. Ancillary', title: '100% Residential (Perm FSI 2250) -> Perm Res Anc = 1350 (60%), Comm Anc = 0',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { building_use: 'Residential', plot_area_sqm: 1000 },
      expected: 1350, actual: mRes.permissibleResidentialAncillarySqm, tolerance: 0.01
    });

    const mComm = calculateAreaMetrics({ ...base, building_use: 'Commercial' }, []);
    recordScenario({
      id: 'D-02', module: 'D. Ancillary', title: '100% Commercial (Perm FSI 2250) -> Perm Comm Anc = 1800 (80%), Res Anc = 0',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { building_use: 'Commercial', plot_area_sqm: 1000 },
      expected: 1800, actual: mComm.permissibleCommercialAncillarySqm, tolerance: 0.01
    });

    const vNoCrossComp = validateAreaStatementInputs({
      ...base, building_use: 'Mixed Use', primary_fsi_residential_pct: 60, primary_fsi_commercial_pct: 40,
      proposed_residential_ancillary_sqm: 100, proposed_commercial_ancillary_sqm: 750
    });
    recordScenario({
      id: 'D-03', module: 'D. Ancillary', title: 'Mixed 60/40: Unused Res capacity does NOT compensate Commercial > 720',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'validateAreaStatementInputs',
      inputs: { resAnc: 100, commAnc: 750, maxComm: 720 },
      expected: false, actual: vNoCrossComp.valid
    });

    const mZeroOverride = calculateAreaMetrics({ ...base, building_use: 'Residential', proposed_residential_ancillary_sqm: 0 }, []);
    recordScenario({
      id: 'D-04', module: 'D. Ancillary', title: 'Explicit zero Proposed Res Ancillary preserved as 0 (not suggested)',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { proposed_residential_ancillary_sqm: 0 },
      expected: 0, actual: mZeroOverride.proposedResidentialAncillarySqm, tolerance: 0
    });
  }

  // =========================================================================
  // MODULE E: LOBBY AREA
  // =========================================================================
  {
    const { statement, floors } = getBaselineFixture();
    const m15 = calculateAreaMetrics({ ...statement, lobby_area_pct: 15 }, floors);
    const m25 = calculateAreaMetrics({ ...statement, lobby_area_pct: 25 }, floors);
    const m0 = calculateAreaMetrics({ ...statement, lobby_area_pct: 0 }, floors);

    recordScenario({
      id: 'E-01', module: 'E. Lobby Area', title: 'Lobby 0% -> Total Lobby = 0, Total Saleable = Total P-Line (1531.00)',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { lobby_area_pct: 0 },
      expected: 1531, actual: m0.totalBuiltupForSaleSqm, tolerance: 0.01
    });

    recordScenario({
      id: 'E-02', module: 'E. Lobby Area', title: 'Lobby 15% -> 25% leaves TDR & FSI factors completely isolated',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { lobby_15_vs_25: true },
      expected: true,
      actual: (
        m15.eligibleTdrFactor === m25.eligibleTdrFactor &&
        m15.eligibleRegularTdrFactor === m25.eligibleRegularTdrFactor &&
        m15.eligibleSlumTdrFactor === m25.eligibleSlumTdrFactor &&
        m15.proposedTotalFsi === m25.proposedTotalFsi &&
        m15.totalLobbyAreaSqm < m25.totalLobbyAreaSqm
      )
    });

    const vLobbyExceed = validateAreaStatementInputs(statement, [
      { id: 2, floor_name: '1st Floor', floor_type: 'habitable', pline_area_sqm: 100, is_pline_overridden: true, is_lobby_overridden: true, lobby_area_sqm: 105 }
    ]);
    recordScenario({
      id: 'E-03', module: 'E. Lobby Area', title: 'Manual Lobby (105) > Floor P-Line (100) rejected',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'validateAreaStatementInputs',
      inputs: { pline: 100, lobby: 105 },
      expected: false, actual: vLobbyExceed.valid
    });
  }

  // =========================================================================
  // MODULE F: PARKING
  // =========================================================================
  {
    const pReq = calculateParkingRequirements();
    recordScenario({
      id: 'F-01', module: 'F. Parking', title: 'UDCPR Parking Requirements Engine status (excludedFromScope)',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateParkingRequirements',
      inputs: {},
      expected: true, actual: Boolean(pReq && pReq.excludedFromScope)
    });

    const fmStacked = calculateFinancialMetrics({ stacked_parking_slots: 10, stacked_parking_cost_per_slot: 200000 }, [], [], { totalProposedPlineSqm: 1000 });
    recordScenario({
      id: 'F-02', module: 'F. Parking', title: 'Stacked parking 10 * 200,000 = 2,000,000',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateFinancialMetrics',
      inputs: { stacked_parking_slots: 10, stacked_parking_cost_per_slot: 200000 },
      expected: 2000000, actual: fmStacked.stackedParkingCostG, tolerance: 0.01
    });

    recordScenario({
      id: 'F-03', module: 'F. Parking', title: 'Automated Labour Welfare Parking area derivation from UDCPR norms (Excel E26=225)',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateParkingRequirements',
      inputs: { excel_parking_area_sqm: 225 },
      expected: 'BUSINESS_RULE_REQUIRED', actual: 'excludedFromScope (manual input)',
      statusOverride: 'BLOCKED',
      failureClass: 'Business Rule Ambiguity',
      note: 'BLOCKED — BUSINESS RULE CONFIRMATION REQUIRED: Parking requirements excluded from DS16 scope; LABOUR_WELFARE_PARKING is manual amount.'
    });
  }

  // =========================================================================
  // MODULE G: CONSTRUCTION & INFRASTRUCTURE COSTS
  // =========================================================================
  {
    const am3 = calculateAreaMetrics({ plot_area_sqm: 1000, basic_fsi_factor: 1.1, paid_fsi_factor: 0.5, road_width_m: 12 }, [
      { id: 1, floor_name: '1st Floor', floor_type: 'habitable', usage_type: 'Residential', is_active: true },
      { id: 2, floor_name: '2nd Floor', floor_type: 'habitable', usage_type: 'Residential', is_active: true },
      { id: 3, floor_name: '3rd Floor', floor_type: 'habitable', usage_type: 'Residential', is_active: true }
    ]);
    const fmInfra = calculateFinancialMetrics({ infrastructure_rate_per_sqm: 2000, cost_of_construction_rate: 20000 }, [], [], am3);
    const expectedSingleSlab = am3.totalProposedPlineSqm / 3;
    const expectedInfra = 2 * expectedSingleSlab * 2000;
    recordScenario({
      id: 'G-01', module: 'G. Construction & Infra', title: '3-floor building: Infrastructure = 2 * singleSlabPline * rate (not /6)',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateFinancialMetrics',
      inputs: { floors: 3, totalPline: am3.totalProposedPlineSqm, infraRate: 2000 },
      expected: expectedInfra, actual: fmInfra.costOfInfrastructure, tolerance: 1
    });

    const fmDefaults = calculateFinancialMetrics({}, [], [], am3);
    recordScenario({
      id: 'G-02', module: 'G. Construction & Infra', title: 'Unconfigured Cost-A & Cost-B default to 15,000 and 26,620',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateFinancialMetrics',
      inputs: { estimated_cost_a_rate: undefined, estimated_cost_b_rate: undefined },
      expected: true,
      actual: fmDefaults.estimatedCostARate === 15000 && fmDefaults.estimatedCostBRate === 26620
    });

    const fmZeroRates = calculateFinancialMetrics({ estimated_cost_a_rate: 0, estimated_cost_b_rate: 0 }, [], [], am3);
    recordScenario({
      id: 'G-03', module: 'G. Construction & Infra', title: 'Explicit zero Cost-A & Cost-B remain 0 (not reverted to defaults)',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateFinancialMetrics',
      inputs: { estimated_cost_a_rate: 0, estimated_cost_b_rate: 0 },
      expected: true,
      actual: fmZeroRates.estimatedCostARate === 0 && fmZeroRates.estimatedCostBRate === 0
    });
  }

  // =========================================================================
  // MODULE H: ADDITIONAL EXPENSES
  // =========================================================================
  {
    const am = { totalProposedPlineSqm: 1000, singleSlabPlineSqm: 250, plotAreaSqm: 500 };
    const fmDefExp = calculateFinancialMetrics({ cost_of_construction_rate: 20000 }, [], [], am);
    // Construction = 1000 * 20000 = 20,000,000; Consultants 2.5% = 500,000; Defaults: 10k+15k+300k+350k = 675,000; Total C = 1,175,000
    recordScenario({
      id: 'H-01', module: 'H. Additional Expenses', title: 'Default expenses (10k+15k+300k+350k) + 2.5% Consultants = 1,175,000',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateFinancialMetrics',
      inputs: { cost_of_construction_rate: 20000, totalPline: 1000 },
      expected: 1175000, actual: fmDefExp.totalExpensesC, tolerance: 0.01
    });

    const fmConsultOv = calculateFinancialMetrics({
      cost_of_construction_rate: 30000,
      overrides: { consultants_fees: { override_val: 123456 } }
    }, [], [], am);
    recordScenario({
      id: 'H-02', module: 'H. Additional Expenses', title: 'Manual Consultants Fee override (123,456) preserved when Construction Cost increases',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateFinancialMetrics',
      inputs: { cost_of_construction_rate: 30000, consultants_override: 123456 },
      expected: 123456, actual: fmConsultOv.consultantsFees, tolerance: 0.01
    });
  }

  // =========================================================================
  // MODULE I: STATUTORY CHARGES (ALL 14)
  // =========================================================================
  {
    const am = {
      totalProposedPlineSqm: 2000,
      totalProposedAncillarySqm: 500,
      proposedPaidFsiSqm: 400,
      proposedTdrSqm: 300,
      plotAreaSqm: 1000
    };
    const fmStat = calculateFinancialMetrics({
      rr_rate_per_sqm: 10000,
      estimated_cost_a_rate: 15000,
      estimated_cost_b_rate: 26620
    }, [
      { charge_code: 'PLAN_REGISTRATION', is_enabled: true },
      { charge_code: 'SECURITY_DEPOSIT', is_enabled: true },
      { charge_code: 'STACKING_CHARGES', is_enabled: true },
      { charge_code: 'ANCILLARY_CHARGES', is_enabled: true, rr_percentage: 10 },
      { charge_code: 'SEWER_CONNECTION', is_enabled: true },
      { charge_code: 'DEVELOPMENT_CHARGES', is_enabled: true, rr_percentage: 2 },
      { charge_code: 'PREMIUM_FSI', is_enabled: true, rr_percentage: 40 },
      { charge_code: 'TREE_PLANTATION', is_enabled: true },
      { charge_code: 'HERITAGE_FUND', is_enabled: true },
      { charge_code: 'LABOUR_WELFARE_CESS', is_enabled: true },
      { charge_code: 'TDR_LOADING_CHARGES', is_enabled: true, rr_percentage: 3 },
      { charge_code: 'LABOUR_WELFARE_PARKING', is_enabled: true, amount: 15000 },
      { charge_code: 'RAIN_WATER_HARVESTING', is_enabled: true, amount: 25000 },
      { charge_code: 'AMALGAMATION', is_enabled: true, rate_multiplier: 10 }
    ], [], am);
    const byCode = new Map(fmStat.evaluatedStatutoryCharges.map((c) => [c.charge_code, c.effective_amount]));
    const expectedStat = {
      PLAN_REGISTRATION: 2000 * 5.9, // 11,800
      SECURITY_DEPOSIT: 75000, // 1% of 30M = 300k, capped at 75k
      STACKING_CHARGES: 50000, // 0.5% of 30M = 150k, capped at 50k
      ANCILLARY_CHARGES: 500 * 0.10 * 10000, // 500,000
      SEWER_CONNECTION: 2000 * 2.5, // 5,000
      DEVELOPMENT_CHARGES: 2000 * 0.02 * 10000, // 400,000
      PREMIUM_FSI: 400 * 0.40 * 10000, // 1,600,000
      TREE_PLANTATION: Math.min((2000 / 74.32) * 500, 25000), // 13,455.33
      HERITAGE_FUND: 0.02 * 400000, // 8,000
      LABOUR_WELFARE_CESS: 0.01 * (2000 * 26620), // 532,400
      TDR_LOADING_CHARGES: 300 * 0.03 * 10000, // 90,000
      LABOUR_WELFARE_PARKING: 15000,
      RAIN_WATER_HARVESTING: 25000,
      AMALGAMATION: 1000 * 10 // 10,000
    };
    for (const [code, exp] of Object.entries(expectedStat)) {
      recordScenario({
        id: `I-${code}`, module: 'I. Statutory Charges', title: `${code} calculation & cap check`,
        sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateFinancialMetrics',
        inputs: { code }, expected: Number(exp.toFixed(2)), actual: byCode.get(code), tolerance: 0.05
      });
    }
  }

  // =========================================================================
  // MODULE J: RECEIPTS & SALEABLE AREA
  // =========================================================================
  {
    const units = [
      { id: 1, unit_name: 'Flat A', building_use: 'Residential', carpet_area_sqft: 1000, loading_mode: 'percentage', loading_pct: 25, unit_count: 4, landowner_unit_count: 1, rate_per_sqft: 5000 },
      { id: 2, unit_name: 'Shop B', building_use: 'Commercial', carpet_area_sqft: 500, loading_mode: 'fixed_sqft', super_buildup_loading_sqft: 100, unit_count: 2, landowner_unit_count: 0, rate_per_sqft: 10000 }
    ];
    // Flat A: (4 - 1 landowner) = 3 dev units * 1250 * 5000 = 18,750,000; Shop B: 2 * 600 * 10000 = 12,000,000 -> Total = 30,750,000
    const fmRec = calculateFinancialMetrics({}, [], units, { totalProposedPlineSqm: 1000 });
    recordScenario({
      id: 'J-01', module: 'J. Receipts', title: 'Mixed Res/Comm receipts with landowner exclusion (18.75M + 12M = 30.75M)',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateFinancialMetrics',
      inputs: { unit_count_total: 6, landowner_excluded: 1, developer_units: 5 },
      expected: 30750000, actual: fmRec.totalReceipts, tolerance: 0.01
    });
  }

  // =========================================================================
  // MODULE K: MULTI-PLOT FINANCIAL STATEMENT
  // =========================================================================
  {
    const fm = { costOfConstructionD: 1000000, costOfTdrB: 200000, totalStatutoryDemandA: 300000, rentCostF: 50000 };
    const plots = [
      { id: 1, project_id: 1, plot_identifier: 'P1', source_mode: 'parent_project', liaisoning_cost: 500000, expected_profit_salable: 1000000 },
      { id: 2, project_id: 1, plot_identifier: 'P2', source_mode: 'unattributed', liaisoning_cost: 0, expected_profit_salable: 2500000 },
      { id: 3, project_id: 1, plot_identifier: 'P3', source_mode: 'unattributed', liaisoning_cost: null, expected_profit_salable: null },
      { id: 4, project_id: 1, plot_identifier: 'P4', source_mode: 'unattributed', liaisoning_cost: 90000, expected_profit_salable: 500000 }
    ];
    const redev = evaluateRedevelopmentPlots(plots, fm, {});
    recordScenario({
      id: 'K-01', module: 'K. Multi-Plot', title: '4 plots: Combined Profit = SUM(Expected Profit) = 4,000,000; Liaisoning NULL vs 0 vs positive preserved',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'evaluateRedevelopmentPlots',
      inputs: { plotCount: 4 },
      expected: true,
      actual: (
        redev.totalProfitAllPlots === 4000000 &&
        redev.plots[0].liaisoning_cost.status === 'manual' &&
        redev.plots[1].liaisoning_cost.status === 'explicit_zero' &&
        redev.plots[2].liaisoning_cost.status === 'unconfigured' &&
        redev.plots[2].liaisoning_cost.amount === null
      )
    });
  }

  // =========================================================================
  // PHASE D: INPUT INTEGRITY & BOUNDARY MATRIX
  // =========================================================================
  {
    const states = [
      { label: 'missing (undefined)', val: undefined, expectedValid: true },
      { label: 'null', val: null, expectedValid: true },
      { label: 'empty string ""', val: '', expectedValid: true },
      { label: 'numeric 0', val: 0, expectedValid: true },
      { label: 'string "0"', val: '0', expectedValid: true },
      { label: 'negative -5', val: -5, expectedValid: false },
      { label: 'tiny 0.0001', val: 0.0001, expectedValid: true },
      { label: 'large 1e7', val: 1e7, expectedValid: true }
    ];
    for (const st of states) {
      const v = validateAreaStatementInputs({ plot_area_sqm: st.val });
      recordScenario({
        id: `D-INP-${st.label.replace(/[^a-zA-Z0-9]/g, '_')}`, module: 'Phase D. Input Integrity',
        title: `validateAreaStatementInputs(plot_area_sqm=${st.label}) -> valid=${st.expectedValid}`,
        sourceFile: 'server/services/feasibilityEngine.js', fnName: 'validateAreaStatementInputs',
        inputs: { plot_area_sqm: st.val }, expected: st.expectedValid, actual: v.valid
      });
    }

    // Round-trip unit conversion 10.7639104167
    const origSqm = 2322.576;
    const roundTripSqm = (origSqm * SQM_TO_SQFT) / SQM_TO_SQFT;
    recordScenario({
      id: 'D-CONV-RT', module: 'Phase D. Input Integrity', title: 'Sq. Mtr. -> Sq. Ft. -> Sq. Mtr. round-trip precision (< 1e-9)',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'SQM_TO_SQFT',
      inputs: { origSqm, SQM_TO_SQFT }, expected: origSqm, actual: roundTripSqm, tolerance: 1e-9
    });
  }

  // =========================================================================
  // PHASE E: INTERACTION & DEPENDENCY MATRIX
  // =========================================================================
  const dependencyMatrix = [];
  {
    const base = getBaselineFixture();
    const amBase = calculateAreaMetrics(base.statement, base.floors);
    const fmBase = calculateFinancialMetrics(base.financial, base.statutoryItems, base.salableUnits, amBase);

    // 1. Lobby % change must NOT affect FSI, TDR, Ancillary, or Total Project Cost
    const amLobby25 = calculateAreaMetrics({ ...base.statement, lobby_area_pct: 25 }, base.floors);
    const fmLobby25 = calculateFinancialMetrics(base.financial, base.statutoryItems, base.salableUnits, amLobby25);
    const lobbyIsolated = (
      amLobby25.permissibleFsiSqm === amBase.permissibleFsiSqm &&
      amLobby25.eligibleTdrFactor === amBase.eligibleTdrFactor &&
      amLobby25.proposedResidentialAncillarySqm === amBase.proposedResidentialAncillarySqm &&
      fmLobby25.totalProjectCost === fmBase.totalProjectCost &&
      amLobby25.totalBuiltupForSaleSqm < amBase.totalBuiltupForSaleSqm
    );
    dependencyMatrix.push({ changedInput: 'lobby_area_pct (15 -> 25)', affectedOutputs: ['totalLobbyAreaSqm', 'totalBuiltupForSaleSqm'], unaffectedOutputs: ['permissibleFsiSqm', 'eligibleTdrFactor', 'proposedResidentialAncillarySqm', 'totalProjectCost'], isolated: lobbyIsolated });
    recordScenario({
      id: 'E-INT-01', module: 'Phase E. Interactions', title: 'Lobby % change updates Saleable Area without altering FSI, TDR, Ancillary, or Project Cost',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { lobby_area_pct: 25 }, expected: true, actual: lobbyIsolated
    });

    // 2. Plot Area + DP Deduction + Basic FSI interaction
    const amPlot = calculateAreaMetrics({ ...base.statement, plot_area_sqm: 800, dp_deductions_sqm: 100, basic_fsi_factor: 1.2 }, []);
    dependencyMatrix.push({ changedInput: 'plot_area_sqm + dp_deductions_sqm + basic_fsi_factor', affectedOutputs: ['plotableAreaSqm (700)', 'permissibleFsiSqm (840)'], unaffectedOutputs: ['lobbyAreaPct (15)'], isolated: amPlot.permissibleFsiSqm === 840 });
    recordScenario({
      id: 'E-INT-02', module: 'Phase E. Interactions', title: 'Plot Area (800) - DP (100) * Basic FSI (1.2) = 840',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateAreaMetrics',
      inputs: { plot: 800, dp: 100, basic: 1.2 }, expected: 840, actual: amPlot.permissibleFsiSqm, tolerance: 0.01
    });

    // 3. Cost-A -> Security Deposit + Stacking Charges cap interaction
    const fmLowCostA = calculateFinancialMetrics({ ...base.financial, estimated_cost_a_rate: 1000 }, base.statutoryItems, base.salableUnits, amBase);
    const sdLow = fmLowCostA.evaluatedStatutoryCharges.find((c) => c.charge_code === 'SECURITY_DEPOSIT').effective_amount;
    // 1531 * 1000 = 1,531,000; 1% = 15,310 (< 75,000 cap)
    dependencyMatrix.push({ changedInput: 'estimated_cost_a_rate (15000 -> 1000)', affectedOutputs: ['estimatedCostA', 'SECURITY_DEPOSIT', 'STACKING_CHARGES'], unaffectedOutputs: ['LABOUR_WELFARE_CESS', 'costOfConstructionD'], isolated: Math.abs(sdLow - 15310) < 0.05 });
    recordScenario({
      id: 'E-INT-03', module: 'Phase E. Interactions', title: 'Low Cost-A (1000) -> Security Deposit un-capped 15,310 without altering Cost-B',
      sourceFile: 'server/services/feasibilityEngine.js', fnName: 'calculateFinancialMetrics',
      inputs: { estimated_cost_a_rate: 1000 }, expected: 15310, actual: sdLow, tolerance: 0.05
    });
  }

  // =========================================================================
  // PHASE G: REPORT MODEL, EXCEL & PDF EXPORT CONSISTENCY
  // =========================================================================
  {
    const base = getBaselineFixture();
    const am = calculateAreaMetrics(base.statement, base.floors);
    const fm = calculateFinancialMetrics(base.financial, base.statutoryItems, base.salableUnits, am);
    const redev = evaluateRedevelopmentPlots([
      { id: 1, project_id: 1, plot_identifier: 'PLOT NO. 01', source_mode: 'unattributed', liaisoning_cost: 925000, expected_profit_salable: 124019192 },
      { id: 2, project_id: 1, plot_identifier: 'PLOT NO. 02', source_mode: 'unattributed', liaisoning_cost: 925000, expected_profit_salable: 27748561 }
    ], fm, {});

    const reportModel = buildFeasibilityReportModel({
      project: { id: 1, name: 'Akshay Gulhane Robustness Fixture', area_sq_ft: String(base.statement.plot_area_sqm * SQM_TO_SQFT) },
      statement: base.statement,
      floors: am.evaluatedFloors,
      financial: base.financial,
      statutoryCharges: fm.evaluatedStatutoryCharges,
      salableUnits: fm.evaluatedSalableUnits,
      areaMetrics: am,
      financialMetrics: fm,
      redevelopmentPlots: redev.plots,
      redevelopmentSummary: redev
    });

    const excelBuf = await generateFeasibilityExcelBuffer({
      project: { id: 1, name: 'Akshay Gulhane Robustness Fixture', area_sq_ft: String(base.statement.plot_area_sqm * SQM_TO_SQFT) },
      statement: base.statement,
      floors: am.evaluatedFloors,
      financial: base.financial,
      statutoryCharges: fm.evaluatedStatutoryCharges,
      salableUnits: fm.evaluatedSalableUnits,
      areaMetrics: am,
      financialMetrics: fm,
      redevelopmentPlots: redev.plots,
      redevelopmentSummary: redev
    });

    const wbOut = new ExcelJS.Workbook();
    await wbOut.xlsx.load(excelBuf);
    const wsFinOut = wbOut.getWorksheet('FINANCIAL VIABILITY');
    const pdfBuf = await generateFeasibilityPdfBuffer({
      project: { id: 1, name: 'Akshay Gulhane Robustness Fixture', area_sq_ft: String(base.statement.plot_area_sqm * SQM_TO_SQFT) },
      statement: base.statement,
      floors: am.evaluatedFloors,
      financial: base.financial,
      statutoryCharges: fm.evaluatedStatutoryCharges,
      salableUnits: fm.evaluatedSalableUnits,
      areaMetrics: am,
      financialMetrics: fm,
      redevelopmentPlots: redev.plots,
      redevelopmentSummary: redev
    });

    recordScenario({
      id: 'G-EXP-01', module: 'Phase G. Export Consistency', title: 'Report Model, Excel Buffer, and PDF Buffer match backend Cost-A/B & Profit',
      sourceFile: 'server/services/feasibilityExportService.js', fnName: 'generateFeasibilityExcelBuffer / generateFeasibilityPdfBuffer',
      inputs: { exportType: 'excel+pdf' },
      expected: true,
      actual: (
        reportModel.financialSection.overview.estimatedCostARate === 15000 &&
        reportModel.financialSection.overview.estimatedCostBRate === 26620 &&
        wsFinOut.getCell('C8').value === 15000 &&
        wsFinOut.getCell('C9').value === 26620 &&
        Buffer.isBuffer(pdfBuf) && pdfBuf.slice(0, 4).toString() === '%PDF'
      )
    });
  }

  const passed = scenarios.filter((s) => s.status === 'PASS').length;
  const failed = scenarios.filter((s) => s.status === 'FAIL').length;
  const blocked = scenarios.filter((s) => s.status === 'BLOCKED').length;

  const summary = {
    generatedAt: new Date().toISOString(),
    workbookFilename: WORKBOOK_FILENAME,
    workbookSha256: wbHash,
    totalScenarios: scenarios.length,
    passed,
    failed,
    blocked,
    skipped: 0,
    verdict: failed > 0 ? 'HOLD' : (blocked > 0 ? 'CONDITIONAL PASS' : 'PASS')
  };

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(RESULTS_JSON, JSON.stringify({ summary, scenarios }, null, 2), 'utf8');
  fs.writeFileSync(MATRIX_JSON, JSON.stringify({ generatedAt: summary.generatedAt, dependencyMatrix }, null, 2), 'utf8');

  const txtLines = [
    '==============================================================================',
    'DS16 — CALCULATION ROBUSTNESS, BOUNDARY & INTERACTION RESULTS',
    '==============================================================================',
    `Workbook: ${WORKBOOK_FILENAME} (SHA-256: ${wbHash})`,
    `Total Scenarios: ${summary.totalScenarios} | PASS: ${passed} | FAIL: ${failed} | BLOCKED: ${blocked}`,
    `Verdict: ${summary.verdict}`,
    '',
    '--- SCENARIO RESULTS ---'
  ];
  for (const s of scenarios) {
    txtLines.push(`[${s.status}] ${s.id} | ${s.module} | ${s.title} | Expected=${JSON.stringify(s.expected)} | Actual=${JSON.stringify(s.actual)}${s.note ? ' — ' + s.note : ''}`);
  }
  fs.writeFileSync(RESULTS_TXT, txtLines.join('\n'), 'utf8');

  console.log(`Robustness Suite: ${passed}/${scenarios.length} PASS, ${failed} FAIL, ${blocked} BLOCKED. Verdict: ${summary.verdict}`);
}

runAll().catch((err) => {
  console.error('Robustness runner error:', err);
  process.exit(1);
});
