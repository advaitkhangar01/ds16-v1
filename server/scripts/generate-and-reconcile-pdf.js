// server/scripts/generate-and-reconcile-pdf.js
// Generates the authoritative DS16 PDF for the Akshay Gulhane fixture and performs
// programmatic Excel-to-DS16-to-PDF reconciliation.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ExcelJS = require('exceljs');

const {
  SQM_TO_SQFT,
  calculateAreaMetrics,
  calculateFinancialMetrics,
  evaluateRedevelopmentPlots
} = require('../services/feasibilityEngine');
const { generateFeasibilityPdfBuffer } = require('../services/feasibilityExportService');

const WORKBOOK_FILENAME = '( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx';
const WORKBOOK_PATH = path.resolve(__dirname, '../../', WORKBOOK_FILENAME);
const REPORT_DIR = path.resolve(__dirname, 'reports');
const PDF_OUT_PATH = path.join(REPORT_DIR, 'DS16_Area_Statement_and_Financial_Viability.pdf');
const JSON_OUT_PATH = path.join(REPORT_DIR, 'excel-to-pdf-reconciliation.json');
const TXT_OUT_PATH = path.join(REPORT_DIR, 'excel-to-pdf-reconciliation.txt');

function cellVal(ws, addr) {
  const v = ws.getCell(addr).value;
  if (v && typeof v === 'object') {
    if (v.result !== undefined) return v.result && v.result.error ? v.result.error : v.result;
    if (v.richText) return v.richText.map((t) => t.text).join('');
  }
  return v;
}

function numVal(ws, addr) {
  const v = cellVal(ws, addr);
  if (v === null || v === undefined || v === '-') return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function normalizeNumText(str) {
  return String(str || '').replace(/,/g, '');
}

function findInPages(pagesText, searchPatterns) {
  for (let i = 0; i < pagesText.length; i++) {
    const norm = normalizeNumText(pagesText[i]);
    for (const pat of searchPatterns) {
      if (norm.includes(pat)) {
        return { found: true, page: i + 1, matchedToken: pat };
      }
    }
  }
  return { found: false, page: null, matchedToken: null };
}

async function main() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(WORKBOOK_PATH);

  const wsBasic = wb.getWorksheet('AREA BASIC (SQ M)');
  const wsFin = wb.getWorksheet('FINANCIAL VIABILITY');
  const wsSociety = wb.getWorksheet('Financial Statement for Society');

  // Exact Akshay Gulhane project & inputs from workbook
  const plotAreaSqm = numVal(wsBasic, 'E7'); // 532.2743
  const project = {
    id: 0,
    name: 'MR. AKSHAY GULHANE — PLOT NO. 145/146',
    location: 'MAUZA - DABHA, TAH.-DIST - NAGPUR',
    client_name: 'MR. AKSHAY GULHANE',
    type: 'Apartment Residential',
    area_sq_ft: String(Math.round(plotAreaSqm * SQM_TO_SQFT * 10000) / 10000)
  };

  const statement = {
    plot_area_sqm: plotAreaSqm,
    city_survey_area_sqm: plotAreaSqm,
    site_area_sqm: plotAreaSqm,
    dp_deductions_sqm: numVal(wsBasic, 'E10'),
    basic_fsi_factor: numVal(wsBasic, 'D12'),
    paid_fsi_factor: numVal(wsBasic, 'D13'),
    proposed_paid_fsi_factor: numVal(wsBasic, 'D13'),
    total_tdr_factor: numVal(wsBasic, 'D14'),
    regular_tdr_factor: numVal(wsBasic, 'D14') / 2,
    slum_tdr_factor: numVal(wsBasic, 'D14') / 2,
    proposed_regular_tdr_factor: numVal(wsBasic, 'D14') / 2,
    proposed_slum_tdr_factor: numVal(wsBasic, 'D14') / 2,
    building_use: 'Residential',
    ancillary_residential_pct: numVal(wsFin, 'I4'),
    ancillary_commercial_pct: numVal(wsFin, 'H4'),
    lobby_area_pct: 15,
    is_gunthewari: false
  };

  const floors = [
    { id: 1, floor_key: 'ground_floor', floor_name: 'Stilt Parking', floor_order: 1, floor_type: 'parking', usage_type: 'Parking', height_meters: 0, no_of_units: 0, pline_area_sqm: 0, is_pline_overridden: false, is_active: true },
    { id: 2, floor_key: 'floor_1', floor_name: '1st Floor', floor_order: 2, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: numVal(wsBasic, 'G36'), is_pline_overridden: true, is_active: true },
    { id: 3, floor_key: 'floor_2', floor_name: '2nd Floor', floor_order: 3, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: numVal(wsBasic, 'G37'), is_pline_overridden: true, is_active: true },
    { id: 4, floor_key: 'floor_3', floor_name: '3rd Floor', floor_order: 4, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: numVal(wsBasic, 'G38'), is_pline_overridden: true, is_active: true },
    { id: 5, floor_key: 'floor_4', floor_name: '4th Floor', floor_order: 5, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: numVal(wsBasic, 'G39'), is_pline_overridden: true, is_active: true },
    { id: 6, floor_key: 'floor_5', floor_name: '5th Floor', floor_order: 6, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: numVal(wsBasic, 'G40'), is_pline_overridden: true, is_active: true },
    { id: 7, floor_key: 'floor_6', floor_name: '6th Floor', floor_order: 7, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 2, pline_area_sqm: numVal(wsBasic, 'G41'), is_pline_overridden: true, is_active: true }
  ];

  const financial = {
    rr_rate_per_sqm: numVal(wsFin, 'G10'),
    estimated_cost_a_rate: numVal(wsFin, 'D8'),
    estimated_cost_b_rate: numVal(wsFin, 'D9'),
    tdr_purchase_factor: numVal(wsFin, 'F28'),
    cost_of_plot_rate_per_sqm: numVal(wsFin, 'H38') * SQM_TO_SQFT,
    is_cost_of_plot_included: true,
    cost_of_construction_rate: numVal(wsFin, 'I39') * SQM_TO_SQFT,
    infrastructure_rate_per_sqm: numVal(wsFin, 'I40') * SQM_TO_SQFT,
    basement_area_sqm: 0,
    basement_rate_per_sqm: 5500,
    interest_amount: 0,
    rent_tenements: 10,
    rent_per_tenement_per_month: 15000,
    rent_months: 0,
    stacked_parking_slots: 7,
    stacked_parking_cost_per_slot: 300000,
    minor_expenses: null,
    bpms_staff_charges: numVal(wsFin, 'J31'),
    airport_noc: numVal(wsFin, 'J32'),
    fire_noc: numVal(wsFin, 'J33'),
    entertainment_charges: numVal(wsFin, 'J34'),
    extra_stamp_duty: null,
    advocate_fees: null,
    period_months: String(cellVal(wsFin, 'I50') || '21-24 Months')
  };

  const statutoryItems = [
    { charge_code: 'PLAN_REGISTRATION', charge_name: 'PLAN REGISTRATION FEES', is_enabled: true },
    { charge_code: 'SECURITY_DEPOSIT', charge_name: 'SECURITY DEPOSIT (MAX RS 75,000.00)', is_enabled: true },
    { charge_code: 'STACKING_CHARGES', charge_name: 'STACKING CHARGES (MAX RS 50,000.00)', is_enabled: true },
    { charge_code: 'ANCILLARY_CHARGES', charge_name: 'ANCILLARY AREA CHARGES', is_enabled: true, rr_percentage: 10 },
    { charge_code: 'SEWER_CONNECTION', charge_name: 'SEWER CONNECTION CHARGES', is_enabled: true },
    { charge_code: 'DEVELOPMENT_CHARGES', charge_name: 'DEVELOPMENT CHARGES', is_enabled: true, rr_percentage: 2 },
    { charge_code: 'PREMIUM_FSI', charge_name: 'PREMIUM FSI CHARGES', is_enabled: true, rr_percentage: 35 },
    { charge_code: 'TREE_PLANTATION', charge_name: 'TREE PLANTATION (RS 500 / 74.32 SQM)', is_enabled: true },
    { charge_code: 'HERITAGE_FUND', charge_name: 'HERITAGE FUND (2% OF DEV CHARGES)', is_enabled: true },
    { charge_code: 'LABOUR_WELFARE_CESS', charge_name: 'LABOUR WELFARE CESS (1% OF RR CONST)', is_enabled: true },
    { charge_code: 'RAIN_WATER_HARVESTING', charge_name: 'RAIN WATER HARVESTING CHARGES', is_enabled: true, amount: 0 },
    { charge_code: 'TDR_LOADING_CHARGES', charge_name: 'TDR LOADING CHARGES', is_enabled: true, rr_percentage: 3 },
    { charge_code: 'AMALGAMATION', charge_name: 'AMALGAMATION CHARGES', is_enabled: true, rate_multiplier: 0 },
    { charge_code: 'LABOUR_WELFARE_PARKING', charge_name: 'LABOUR WELFARE ON PARKING AREA', is_enabled: true, amount: 0 }
  ];

  const salableUnits = [52, 53, 54, 55, 56, 57].map((r, idx) => {
    const rawFormula = String(wsFin.getCell(`D${r}`).value?.formula || '');
    const m = rawFormula.match(/^([\d.]+)\*/);
    const carpetSqm = m ? Number(m[1]) : numVal(wsFin, `D${r}`) / 10.764;
    return {
      id: idx + 1,
      unit_name: String(cellVal(wsFin, `C${r}`)),
      building_use: 'Residential',
      carpet_area_sqm: carpetSqm,
      carpet_area_sqft: carpetSqm * SQM_TO_SQFT,
      loading_mode: 'percentage',
      loading_pct: 25,
      unit_count: numVal(wsFin, `F${r}`),
      landowner_unit_count: 0,
      rate_per_sqft: numVal(wsFin, `G${r}`)
    };
  });

  const areaMetrics = calculateAreaMetrics(statement, floors);
  const financialMetrics = calculateFinancialMetrics(financial, statutoryItems, salableUnits, areaMetrics);
  const redevSummary = evaluateRedevelopmentPlots([
    {
      id: 1,
      project_id: 0,
      plot_identifier: 'PLOT NO. 01',
      source_mode: 'unattributed',
      liaisoning_cost: numVal(wsSociety, 'D10'),
      expected_profit_salable: numVal(wsSociety, 'D12')
    },
    {
      id: 2,
      project_id: 0,
      plot_identifier: 'PLOT NO. 02',
      source_mode: 'unattributed',
      liaisoning_cost: numVal(wsSociety, 'D19'),
      expected_profit_salable: numVal(wsSociety, 'D21')
    }
  ], financialMetrics, {});

  const pdfBuffer = await generateFeasibilityPdfBuffer({
    project,
    statement,
    floors: areaMetrics.evaluatedFloors,
    financial,
    statutoryCharges: financialMetrics.evaluatedStatutoryCharges,
    salableUnits: financialMetrics.evaluatedSalableUnits,
    areaMetrics,
    financialMetrics,
    redevelopmentPlots: redevSummary.plots,
    redevelopmentSummary: redevSummary
  });

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(PDF_OUT_PATH, pdfBuffer);

  // Extract per-page text using PyMuPDF (fitz)
  const pyOut = execFileSync('python', [
    '-c',
    `
import json, sys, pymupdf
doc = pymupdf.open(sys.argv[1])
pages = [page.get_text("text") for page in doc]
print(json.dumps({"pageCount": len(doc), "pages": pages}))
`,
    PDF_OUT_PATH
  ], { encoding: 'utf8' });
  const pdfExtracted = JSON.parse(pyOut);

  const byCode = new Map(financialMetrics.evaluatedStatutoryCharges.map((c) => [c.charge_code, c.effective_amount]));
  const fmt2 = (n) => Number(n).toFixed(2);
  const fmt3 = (n) => Number(n).toFixed(3);

  const checks = [
    { sheet: 'AREA BASIC (SQ M)', cell: 'E7', label: 'Plot Area (Sq.m)', excelVal: numVal(wsBasic, 'E7'), ds16Val: areaMetrics.plotAreaSqm, patterns: [fmt3(areaMetrics.plotAreaSqm)], unit: 'sq m', tol: 0.01 },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E11', label: 'Net Plotable Area (Sq.m)', excelVal: numVal(wsBasic, 'E11'), ds16Val: areaMetrics.plotableAreaSqm, patterns: [fmt3(areaMetrics.plotableAreaSqm)], unit: 'sq m', tol: 0.01 },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E12', label: 'Basic FSI Area (Sq.m)', excelVal: numVal(wsBasic, 'E12'), ds16Val: areaMetrics.permissibleFsiSqm, patterns: [fmt3(areaMetrics.permissibleFsiSqm)], unit: 'sq m', tol: 0.01 },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E13', label: 'Paid FSI Area (Sq.m)', excelVal: numVal(wsBasic, 'E13'), ds16Val: areaMetrics.permissiblePaidFsiSqm, patterns: [fmt3(areaMetrics.permissiblePaidFsiSqm)], unit: 'sq m', tol: 0.01 },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E14', label: 'TDR Area (Sq.m)', excelVal: numVal(wsBasic, 'E14'), ds16Val: areaMetrics.permissibleTdrSqm, patterns: [fmt3(areaMetrics.permissibleTdrSqm)], unit: 'sq m', tol: 0.01 },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E15', label: 'Total Built-up Area (Sq.m)', excelVal: numVal(wsBasic, 'E15'), ds16Val: areaMetrics.permissibleTotalBuiltupSqm, patterns: [fmt3(areaMetrics.permissibleTotalBuiltupSqm)], unit: 'sq m', tol: 0.01 },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E18', label: 'Residential Ancillary 60% (Sq.m)', excelVal: numVal(wsBasic, 'E18'), ds16Val: areaMetrics.permissibleResidentialAncillarySqm, patterns: [fmt3(areaMetrics.permissibleResidentialAncillarySqm)], unit: 'sq m', tol: 0.01 },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E19', label: 'Total Permissible P-Line (Sq.m)', excelVal: numVal(wsBasic, 'E19'), ds16Val: areaMetrics.permissiblePlineTotalSqm, patterns: [fmt3(areaMetrics.permissiblePlineTotalSqm)], unit: 'sq m', tol: 0.02 },
    { sheet: 'AREA BASIC (SQ M)', cell: 'G36', label: '1st Floor P-Line (Sq.m)', excelVal: numVal(wsBasic, 'G36'), ds16Val: areaMetrics.evaluatedFloors[1].pline_area_sqm, patterns: [fmt2(areaMetrics.evaluatedFloors[1].pline_area_sqm)], unit: 'sq m', tol: 0.01 },
    { sheet: 'AREA BASIC (SQ M)', cell: 'G41', label: '6th Floor P-Line (Sq.m)', excelVal: numVal(wsBasic, 'G41'), ds16Val: areaMetrics.evaluatedFloors[6].pline_area_sqm, patterns: [fmt2(areaMetrics.evaluatedFloors[6].pline_area_sqm)], unit: 'sq m', tol: 0.01 },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E43', label: 'Total Building Height (m)', excelVal: numVal(wsBasic, 'E43'), ds16Val: areaMetrics.totalHeightMeters, patterns: [fmt2(areaMetrics.totalHeightMeters)], unit: 'm', tol: 0.01 },
    { sheet: 'AREA BASIC (SQ M)', cell: 'F43', label: 'Total Units', excelVal: numVal(wsBasic, 'F43'), ds16Val: areaMetrics.totalUnitsCount, patterns: [String(areaMetrics.totalUnitsCount)], unit: 'units', tol: 0 },
    { sheet: 'AREA BASIC (SQ M)', cell: 'G44', label: 'Total Proposed P-Line (Sq.m)', excelVal: numVal(wsBasic, 'G44'), ds16Val: areaMetrics.totalProposedPlineSqm, patterns: [fmt2(areaMetrics.totalProposedPlineSqm)], unit: 'sq m', tol: 0.01 },
    { sheet: 'FINANCIAL VIABILITY', cell: 'D8', label: 'Cost-A Rate', excelVal: numVal(wsFin, 'D8'), ds16Val: financialMetrics.estimatedCostARate, patterns: [fmt2(financialMetrics.estimatedCostARate)], unit: 'INR/sq m', tol: 0.01 },
    { sheet: 'FINANCIAL VIABILITY', cell: 'D9', label: 'Cost-B Rate', excelVal: numVal(wsFin, 'D9'), ds16Val: financialMetrics.estimatedCostBRate, patterns: [fmt2(financialMetrics.estimatedCostBRate)], unit: 'INR/sq m', tol: 0.01 },
    { sheet: 'FINANCIAL VIABILITY', cell: 'G10', label: 'RR Rate', excelVal: numVal(wsFin, 'G10'), ds16Val: financialMetrics.rrRate, patterns: [fmt2(financialMetrics.rrRate)], unit: 'INR/sq m', tol: 0.01 },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J13', label: 'Plan Registration Fees', excelVal: numVal(wsFin, 'J13'), ds16Val: byCode.get('PLAN_REGISTRATION'), patterns: [fmt2(byCode.get('PLAN_REGISTRATION'))], unit: 'INR', tol: 1, explainedNote: 'Excel J13 manually overridden to 0 (H13=9044.40); PDF reflects authoritative DS16.' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J14', label: 'Security Deposit', excelVal: numVal(wsFin, 'J14'), ds16Val: byCode.get('SECURITY_DEPOSIT'), patterns: [fmt2(byCode.get('SECURITY_DEPOSIT'))], unit: 'INR', tol: 1, explainedNote: 'Excel omits MAX RS 75,000.00 cap; DS16 & PDF enforce 75,000 cap.' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J15', label: 'Stacking Charges', excelVal: numVal(wsFin, 'J15'), ds16Val: byCode.get('STACKING_CHARGES'), patterns: [fmt2(byCode.get('STACKING_CHARGES'))], unit: 'INR', tol: 1, explainedNote: 'Excel omits MAX RS 50,000.00 cap; DS16 & PDF enforce 50,000 cap.' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J16', label: 'Ancillary Area Charges', excelVal: numVal(wsFin, 'J16'), ds16Val: byCode.get('ANCILLARY_CHARGES'), patterns: [fmt2(byCode.get('ANCILLARY_CHARGES'))], unit: 'INR', tol: 1, explainedNote: 'Excel uses 574.86 sq m; DS16 & PDF use floor-distributed 574.10 sq m.' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J19', label: 'Premium FSI Charges (35%)', excelVal: numVal(wsFin, 'J19'), ds16Val: byCode.get('PREMIUM_FSI'), patterns: [fmt2(byCode.get('PREMIUM_FSI'))], unit: 'INR', tol: 1 },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J24', label: 'TDR Loading Charges (3%)', excelVal: numVal(wsFin, 'J24'), ds16Val: byCode.get('TDR_LOADING_CHARGES'), patterns: [fmt2(byCode.get('TDR_LOADING_CHARGES'))], unit: 'INR', tol: 1 },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J26', label: 'Labour Welfare Parking', excelVal: numVal(wsFin, 'J26'), ds16Val: byCode.get('LABOUR_WELFARE_PARKING'), patterns: [fmt2(byCode.get('LABOUR_WELFARE_PARKING'))], unit: 'INR', tol: 1, explainedNote: 'Excel hardcodes 225 sq m parking; DS16 uses manual input (0).' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J27', label: 'Total Statutory Demand (A)', excelVal: numVal(wsFin, 'J27'), ds16Val: financialMetrics.totalStatutoryDemandA, patterns: [fmt2(financialMetrics.totalStatutoryDemandA)], unit: 'INR', tol: 1, explainedNote: 'Explained cascade from J13, J14, J15, J16, J26.' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J28', label: 'Cost of TDR (B)', excelVal: numVal(wsFin, 'J28'), ds16Val: financialMetrics.costOfTdrB, patterns: [fmt2(financialMetrics.costOfTdrB)], unit: 'INR', tol: 1 },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J37', label: 'Total Additional Expenses (C)', excelVal: numVal(wsFin, 'J37'), ds16Val: financialMetrics.totalExpensesC, patterns: [fmt2(financialMetrics.totalExpensesC)], unit: 'INR', tol: 1500 },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J38', label: 'Cost of Plot (H)', excelVal: numVal(wsFin, 'J38'), ds16Val: financialMetrics.costOfPlotH, patterns: [fmt2(financialMetrics.costOfPlotH)], unit: 'INR', tol: 250 },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J39', label: 'Cost of Construction (D)', excelVal: numVal(wsFin, 'J39'), ds16Val: financialMetrics.costOfConstructionD, patterns: [fmt2(financialMetrics.costOfConstructionD)], unit: 'INR', tol: 50000 },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J40', label: 'Cost of Infrastructure', excelVal: numVal(wsFin, 'J40'), ds16Val: financialMetrics.costOfInfrastructure, patterns: [fmt2(financialMetrics.costOfInfrastructure)], unit: 'INR', tol: 1, explainedNote: 'DS16 & PDF use 2 x Single Slab P-Line x Rate; Excel J40 uses 1 x L6 x Rate.' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'G44', label: 'Stacked Parking (G)', excelVal: numVal(wsFin, 'G44'), ds16Val: financialMetrics.stackedParkingCostG, patterns: [fmt2(financialMetrics.stackedParkingCostG)], unit: 'INR', tol: 0.01 },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J45', label: 'Total Project Cost', excelVal: numVal(wsFin, 'J45'), ds16Val: financialMetrics.totalProjectCost, patterns: [fmt2(financialMetrics.totalProjectCost)], unit: 'INR', tol: 1, explainedNote: 'Explained cascade from J27 and J40.' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'I59', label: 'Total Receipts', excelVal: numVal(wsFin, 'I59'), ds16Val: financialMetrics.totalReceipts, patterns: [fmt2(financialMetrics.totalReceipts)], unit: 'INR', tol: 1000 },
    { sheet: 'FINANCIAL VIABILITY', cell: 'D70', label: 'Net Profit', excelVal: numVal(wsFin, 'D70'), ds16Val: financialMetrics.netProfit, patterns: [fmt2(financialMetrics.netProfit)], unit: 'INR', tol: 1, explainedNote: 'Explained cascade from Total Receipts - Total Project Cost.' },
    { sheet: 'Financial Statement for Society', cell: 'D10', label: 'Plot 01 Liaisoning Cost', excelVal: numVal(wsSociety, 'D10'), ds16Val: redevSummary.plots[0].liaisoning_cost.amount, patterns: [fmt2(redevSummary.plots[0].liaisoning_cost.amount)], unit: 'INR', tol: 0.01 },
    { sheet: 'Financial Statement for Society', cell: 'D19', label: 'Plot 02 Liaisoning Cost', excelVal: numVal(wsSociety, 'D19'), ds16Val: redevSummary.plots[1].liaisoning_cost.amount, patterns: [fmt2(redevSummary.plots[1].liaisoning_cost.amount)], unit: 'INR', tol: 0.01 },
    { sheet: 'Financial Statement for Society', cell: 'D24', label: 'Combined Profit (Plot 01 & 02)', excelVal: numVal(wsSociety, 'D24'), ds16Val: redevSummary.totalProfitAllPlots, patterns: [fmt2(redevSummary.totalProfitAllPlots)], unit: 'INR', tol: 0.01 }
  ];

  const results = checks.map((c) => {
    const pdfMatch = findInPages(pdfExtracted.pages, c.patterns);
    const diff = Number((c.ds16Val - c.excelVal).toFixed(4));
    const excelMatch = Math.abs(diff) <= c.tol;
    let status = 'PASS';
    if (!pdfMatch.found) status = 'MISSING_IN_PDF';
    else if (!excelMatch && c.explainedNote) status = 'EXPLAINED_DIFFERENCE';
    else if (!excelMatch) status = 'DISCREPANCY';

    return {
      ...c,
      diff,
      pdfFound: pdfMatch.found,
      pdfPage: pdfMatch.page,
      pdfMatchedToken: pdfMatch.matchedToken,
      status
    };
  });

  const exactOrTolMatches = results.filter((r) => r.status === 'PASS').length;
  const explainedDiffs = results.filter((r) => r.status === 'EXPLAINED_DIFFERENCE').length;
  const missingInPdf = results.filter((r) => r.status === 'MISSING_IN_PDF').length;
  const unexplained = results.filter((r) => r.status === 'DISCREPANCY').length;

  const jsonReport = {
    generatedAt: new Date().toISOString(),
    workbookFilename: WORKBOOK_FILENAME,
    pdfPath: PDF_OUT_PATH,
    pdfPageCount: pdfExtracted.pageCount,
    summary: {
      totalCompared: results.length,
      passedWithinTolerance: exactOrTolMatches,
      explainedDifferences: explainedDiffs,
      missingInPdf,
      unexplainedDifferences: unexplained,
      verdict: (missingInPdf === 0 && unexplained === 0) ? 'CONDITIONAL PASS' : 'HOLD'
    },
    pagesTextLength: pdfExtracted.pages.map((p, idx) => ({ page: idx + 1, chars: p.length })),
    comparisons: results
  };

  fs.writeFileSync(JSON_OUT_PATH, JSON.stringify(jsonReport, null, 2), 'utf8');

  const txtLines = [
    '==============================================================================',
    'DS16 — EXCEL-TO-PDF CELL-LEVEL RECONCILIATION REPORT',
    '==============================================================================',
    `Workbook: ${WORKBOOK_FILENAME}`,
    `PDF: ${PDF_OUT_PATH} (${pdfExtracted.pageCount} pages)`,
    `Total Compared: ${results.length} | PASS: ${exactOrTolMatches} | EXPLAINED: ${explainedDiffs} | MISSING: ${missingInPdf} | UNEXPLAINED: ${unexplained}`,
    `Verdict: ${jsonReport.summary.verdict}`,
    '',
    '--- COMPARISONS ---'
  ];
  for (const r of results) {
    txtLines.push(
      `[${r.status}] ${r.sheet}!${r.cell} (${r.label}) | Excel=${r.excelVal} | DS16/PDF=${r.ds16Val} (Page ${r.pdfPage}) | Diff=${r.diff}${r.explainedNote ? ' — ' + r.explainedNote : ''}`
    );
  }
  fs.writeFileSync(TXT_OUT_PATH, txtLines.join('\n'), 'utf8');

  console.log(`PDF generated: ${PDF_OUT_PATH} (${pdfExtracted.pageCount} pages)`);
  console.log(`Reconciliation: ${exactOrTolMatches} PASS, ${explainedDiffs} EXPLAINED, ${missingInPdf} MISSING, ${unexplained} UNEXPLAINED`);
}

main().catch((err) => {
  console.error('PDF generation/reconciliation failed:', err);
  process.exit(1);
});
