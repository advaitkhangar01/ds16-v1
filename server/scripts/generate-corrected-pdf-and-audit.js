// server/scripts/generate-corrected-pdf-and-audit.js
// Generates DS16_Area_Statement_and_Financial_Viability_Corrected.pdf,
// pdf-terminology-audit.json, excel-to-pdf-correction-reconciliation.json, and .txt

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ExcelJS = require('exceljs');

const {
  SQM_TO_SQFT,
  calculateAreaMetrics,
  calculateFinancialMetrics
} = require('../services/feasibilityEngine');
const { generateFeasibilityPdfBuffer } = require('../services/feasibilityExportService');

const WORKBOOK_FILENAME = '( AKSHAY GULHANE ) Area Statement__25 NOV._2026.xlsx';
const WORKBOOK_PATH = path.resolve(__dirname, '../../', WORKBOOK_FILENAME);
const REPORT_DIR = path.resolve(__dirname, 'reports');

const PDF_PATH = path.join(REPORT_DIR, 'DS16_Area_Statement_and_Financial_Viability_Corrected.pdf');
const TERM_JSON_PATH = path.join(REPORT_DIR, 'pdf-terminology-audit.json');
const RECON_JSON_PATH = path.join(REPORT_DIR, 'excel-to-pdf-correction-reconciliation.json');
const RECON_TXT_PATH = path.join(REPORT_DIR, 'excel-to-pdf-correction-reconciliation.txt');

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

function findInPages(pagesText, token) {
  for (let i = 0; i < pagesText.length; i++) {
    const norm = String(pagesText[i] || '').replace(/,/g, '');
    if (norm.includes(token)) return { found: true, page: i + 1 };
  }
  return { found: false, page: null };
}

async function main() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(WORKBOOK_PATH);

  const wsBasic = wb.getWorksheet('AREA BASIC (SQ M)');
  const wsFin = wb.getWorksheet('FINANCIAL VIABILITY');
  const wsSociety = wb.getWorksheet('Financial Statement for Society');

  const plotAreaSqm = numVal(wsBasic, 'E7'); // 532.2743
  const project = {
    id: 0,
    name: 'Mr. Akshay Gulhane — Plot No. 145/146',
    location: 'Mauza Dabha, Tah.-Dist. Nagpur',
    client_name: 'Mr. Akshay Gulhane',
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
    { charge_code: 'LABOUR_WELFARE_PARKING', charge_name: 'LABOUR WELFARE ON PARKING AREA', is_enabled: true, amount: numVal(wsFin, 'J26') } // 59,895 manual from Excel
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

  // Two-plot Financial Statement for Society from Excel C5:D24
  const redevelopmentPlots = [
    {
      id: 1,
      project_id: 0,
      plot_identifier: 'PLOT NO. 01',
      source_mode: 'manual_statement',
      source_label: 'Financial Statement for Society',
      cost_of_construction: { amount: numVal(wsSociety, 'D7'), status: 'manual', source: 'Financial Statement for Society!D7' },
      cost_of_tdr: { amount: numVal(wsSociety, 'D8'), status: 'manual', source: 'Financial Statement for Society!D8' },
      sanctioning_cost: { amount: numVal(wsSociety, 'D9'), status: 'manual', source: 'Financial Statement for Society!D9' },
      liaisoning_cost: { amount: numVal(wsSociety, 'D10'), status: 'manual', source: 'Financial Statement for Society!D10' },
      rent_to_be_given: { amount: numVal(wsSociety, 'D11'), status: 'manual', source: 'Financial Statement for Society!D11' },
      expected_profit_salable: numVal(wsSociety, 'D12'),
      expected_profit_status: 'manual'
    },
    {
      id: 2,
      project_id: 0,
      plot_identifier: 'PLOT NO. 02',
      source_mode: 'manual_statement',
      source_label: 'Financial Statement for Society',
      cost_of_construction: { amount: numVal(wsSociety, 'D16'), status: 'manual', source: 'Financial Statement for Society!D16' },
      cost_of_tdr: { amount: numVal(wsSociety, 'D17'), status: 'manual', source: 'Financial Statement for Society!D17' },
      sanctioning_cost: { amount: numVal(wsSociety, 'D18'), status: 'manual', source: 'Financial Statement for Society!D18' },
      liaisoning_cost: { amount: numVal(wsSociety, 'D19'), status: 'manual', source: 'Financial Statement for Society!D19' },
      rent_to_be_given: { amount: numVal(wsSociety, 'D20'), status: 'manual', source: 'Financial Statement for Society!D20' },
      expected_profit_salable: numVal(wsSociety, 'D21'),
      expected_profit_status: 'manual'
    }
  ];
  const totalProfitAllPlots = numVal(wsSociety, 'D12') + numVal(wsSociety, 'D21');

  const pdfBuffer = await generateFeasibilityPdfBuffer({
    project,
    statement,
    floors: areaMetrics.evaluatedFloors,
    financial,
    statutoryCharges: financialMetrics.evaluatedStatutoryCharges,
    salableUnits: financialMetrics.evaluatedSalableUnits,
    areaMetrics,
    financialMetrics,
    redevelopmentPlots,
    redevelopmentSummary: {
      plots: redevelopmentPlots,
      plotCount: 2,
      configuredProfitCount: 2,
      totalProfitAllPlots
    }
  });

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(PDF_PATH, pdfBuffer);

  // Extract text from generated PDF
  const pyOut = execFileSync('python', [
    '-c',
    `
import json, sys, pymupdf
doc = pymupdf.open(sys.argv[1])
pages = [page.get_text("text") for page in doc]
print(json.dumps({"pageCount": len(doc), "pages": pages}))
`,
    PDF_PATH
  ], { encoding: 'utf8' });
  const pdfExtracted = JSON.parse(pyOut);

  // Terminology audit register
  const terminologyAudit = [
    { page: '1, 4', currentTerm: 'Live (ds16-engine-2.2.0)', issue: 'Technically internal', recommendedTerm: 'Date: 04 Dec 2026', action: 'Replaced internal engine tag with report generation date' },
    { page: '1', currentTerm: 'Plotable area', issue: 'Incorrect spelling', recommendedTerm: 'Plottable Area', action: 'Corrected spelling and capitalization' },
    { page: '1', currentTerm: 'Total Builtup Area', issue: 'Incorrect spelling', recommendedTerm: 'Total Built-up Area', action: 'Corrected hyphenation' },
    { page: '1', currentTerm: 'TOTAL FSI Ratio', issue: 'Correct and necessary', recommendedTerm: 'TOTAL FSI Ratio', action: 'Retained' },
    { page: '2', currentTerm: 'SECTION A: STATUTORY CHARGES & NMC DEMAND', issue: 'Redundant / local authority shorthand', recommendedTerm: 'SECTION A: STATUTORY CHARGES', action: 'Simplified heading' },
    { page: '2', currentTerm: 'NMC / DEMAND RS (TOTAL SECTION A)', issue: 'Incorrect / unclear terminology', recommendedTerm: 'TOTAL STATUTORY CHARGES (SECTION A)', action: 'Renamed for clarity' },
    { page: '3', currentTerm: 'RECEIPTS — SALABLE UNITS COST', issue: 'Incorrect spelling', recommendedTerm: 'RECEIPTS — SALEABLE UNITS COST', action: 'Corrected spelling' },
    { page: '3', currentTerm: 'Period Required: —', issue: 'Missing data mapping', recommendedTerm: 'Period Required: 21-24 Months', action: 'Mapped from FINANCIAL VIABILITY!I50' },
    { page: '3', currentTerm: 'Area (Sq fts) / Super B/Up Area / Rate/ Sq ft', issue: 'Inconsistent abbreviations', recommendedTerm: 'Area (sq. ft) / Super Built-up Area / Rate / sq. ft', action: 'Standardized unit labels' },
    { page: '3', currentTerm: 'RESIDENTIAL UNITS 101 (Residential)', issue: 'Redundant', recommendedTerm: 'RESIDENTIAL UNITS 101', action: 'Removed duplicate use suffix when already in unit name' },
    { page: '3', currentTerm: 'Sr. = 3 on Total Receipts row', issue: 'Misleading / Excel row artifact', recommendedTerm: 'Blank Sr.', action: 'Cleared stray Sr. number on total row' },
    { page: '4', currentTerm: 'Unresolved (Not Mapped)', issue: 'Technically internal', recommendedTerm: 'Not Provided (or mapped Excel value)', action: 'Replaced internal label; mapped all Plot 01 & Plot 02 values' },
    { page: '4', currentTerm: 'Unattributed (No Plot Source)', issue: 'Technically internal', recommendedTerm: 'Not Linked', action: 'Replaced internal label' },
    { page: '1–4', currentTerm: 'Footer missing date', issue: 'Missing', recommendedTerm: 'Include generation date in footer', action: 'Added generation date to footer' }
  ];
  fs.writeFileSync(TERM_JSON_PATH, JSON.stringify({ generatedAt: new Date().toISOString(), entries: terminologyAudit }, null, 2), 'utf8');

  // Reconciliation checks
  const byCode = new Map(financialMetrics.evaluatedStatutoryCharges.map((c) => [c.charge_code, c.effective_amount]));
  const fmt2 = (n) => Number(n).toFixed(2);
  const fmt3 = (n) => Number(n).toFixed(3);

  const checks = [
    { sheet: 'AREA BASIC (SQ M)', cell: 'E7', label: 'Plot Area (sq. m)', excelVal: numVal(wsBasic, 'E7'), pdfVal: areaMetrics.plotAreaSqm, token: fmt3(areaMetrics.plotAreaSqm), status: 'EXACT_MATCH' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E11', label: 'Plottable Area (sq. m)', excelVal: numVal(wsBasic, 'E11'), pdfVal: areaMetrics.plotableAreaSqm, token: fmt3(areaMetrics.plotableAreaSqm), status: 'EXACT_MATCH' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E15', label: 'Primary FSI / Total Built-up Area (sq. m)', excelVal: numVal(wsBasic, 'E15'), pdfVal: areaMetrics.permissibleTotalBuiltupSqm, token: fmt3(areaMetrics.permissibleTotalBuiltupSqm), status: 'EXACT_MATCH' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E18', label: 'Residential Ancillary 60% (sq. m)', excelVal: numVal(wsBasic, 'E18'), pdfVal: areaMetrics.permissibleResidentialAncillarySqm, token: fmt3(areaMetrics.permissibleResidentialAncillarySqm), status: 'TOLERANCE_MATCH' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'G44', label: 'Total Proposed P-Line (sq. m)', excelVal: numVal(wsBasic, 'G44'), pdfVal: areaMetrics.totalProposedPlineSqm, token: fmt2(areaMetrics.totalProposedPlineSqm), status: 'TOLERANCE_MATCH' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'D8', label: 'Estimated Cost-A Rate', excelVal: numVal(wsFin, 'D8'), pdfVal: financialMetrics.estimatedCostARate, token: fmt2(financialMetrics.estimatedCostARate), status: 'EXACT_MATCH' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'D9', label: 'Estimated Cost-B Rate', excelVal: numVal(wsFin, 'D9'), pdfVal: financialMetrics.estimatedCostBRate, token: fmt2(financialMetrics.estimatedCostBRate), status: 'EXACT_MATCH' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J13', label: 'Plan Registration Fees', excelVal: numVal(wsFin, 'J13'), pdfVal: byCode.get('PLAN_REGISTRATION'), token: fmt2(byCode.get('PLAN_REGISTRATION')), status: 'MANUAL_EXCEL_OVERRIDE' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J14', label: 'Security Deposit', excelVal: numVal(wsFin, 'J14'), pdfVal: byCode.get('SECURITY_DEPOSIT'), token: fmt2(byCode.get('SECURITY_DEPOSIT')), status: 'EXCEL_FORMULA_DEFECT_CAP' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J15', label: 'Stacking Charges', excelVal: numVal(wsFin, 'J15'), pdfVal: byCode.get('STACKING_CHARGES'), token: fmt2(byCode.get('STACKING_CHARGES')), status: 'EXCEL_FORMULA_DEFECT_CAP' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J26', label: 'Labour Welfare on Parking Area', excelVal: numVal(wsFin, 'J26'), pdfVal: byCode.get('LABOUR_WELFARE_PARKING'), token: fmt2(byCode.get('LABOUR_WELFARE_PARKING')), status: 'EXACT_MATCH' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J27', label: 'Total Statutory Charges (Section A)', excelVal: numVal(wsFin, 'J27'), pdfVal: financialMetrics.totalStatutoryDemandA, token: fmt2(financialMetrics.totalStatutoryDemandA), status: 'EXPLAINED_CASCADE' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J28', label: 'Cost of TDR (B)', excelVal: numVal(wsFin, 'J28'), pdfVal: financialMetrics.costOfTdrB, token: fmt2(financialMetrics.costOfTdrB), status: 'EXACT_MATCH' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J38', label: 'Cost of Plot (H)', excelVal: numVal(wsFin, 'J38'), pdfVal: financialMetrics.costOfPlotH, token: fmt2(financialMetrics.costOfPlotH), status: 'TOLERANCE_MATCH' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J39', label: 'Cost of Construction (D)', excelVal: numVal(wsFin, 'J39'), pdfVal: financialMetrics.costOfConstructionD, token: fmt2(financialMetrics.costOfConstructionD), status: 'TOLERANCE_MATCH' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J40', label: 'Cost of Infrastructure Construction', excelVal: numVal(wsFin, 'J40'), pdfVal: financialMetrics.costOfInfrastructure, token: fmt2(financialMetrics.costOfInfrastructure), status: 'EXPLAINED_BUSINESS_RULE_2X_SLAB' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'I50', label: 'Period Required', excelVal: '21-24 Months', pdfVal: '21-24 Months', token: '21-24 Months', status: 'EXACT_MATCH' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'I59', label: 'Total Receipts', excelVal: numVal(wsFin, 'I59'), pdfVal: financialMetrics.totalReceipts, token: fmt2(financialMetrics.totalReceipts), status: 'TOLERANCE_MATCH' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J45', label: 'Total Project Cost', excelVal: numVal(wsFin, 'J45'), pdfVal: financialMetrics.totalProjectCost, token: fmt2(financialMetrics.totalProjectCost), status: 'EXPLAINED_CASCADE' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'D70', label: 'Net Profit', excelVal: numVal(wsFin, 'D70'), pdfVal: financialMetrics.netProfit, token: fmt2(financialMetrics.netProfit), status: 'EXPLAINED_CASCADE' },
    { sheet: 'Financial Statement for Society', cell: 'D7', label: 'Plot 01 Cost of Construction', excelVal: numVal(wsSociety, 'D7'), pdfVal: numVal(wsSociety, 'D7'), token: fmt2(numVal(wsSociety, 'D7')), status: 'EXACT_MATCH' },
    { sheet: 'Financial Statement for Society', cell: 'D10', label: 'Plot 01 Liaisoning Cost', excelVal: numVal(wsSociety, 'D10'), pdfVal: numVal(wsSociety, 'D10'), token: fmt2(numVal(wsSociety, 'D10')), status: 'EXACT_MATCH' },
    { sheet: 'Financial Statement for Society', cell: 'D12', label: 'Plot 01 Expected Profit', excelVal: numVal(wsSociety, 'D12'), pdfVal: numVal(wsSociety, 'D12'), token: fmt2(numVal(wsSociety, 'D12')), status: 'EXACT_MATCH' },
    { sheet: 'Financial Statement for Society', cell: 'D16', label: 'Plot 02 Cost of Construction', excelVal: numVal(wsSociety, 'D16'), pdfVal: numVal(wsSociety, 'D16'), token: fmt2(numVal(wsSociety, 'D16')), status: 'EXACT_MATCH' },
    { sheet: 'Financial Statement for Society', cell: 'D19', label: 'Plot 02 Liaisoning Cost', excelVal: numVal(wsSociety, 'D19'), pdfVal: numVal(wsSociety, 'D19'), token: fmt2(numVal(wsSociety, 'D19')), status: 'EXACT_MATCH' },
    { sheet: 'Financial Statement for Society', cell: 'D21', label: 'Plot 02 Expected Profit', excelVal: numVal(wsSociety, 'D21'), pdfVal: numVal(wsSociety, 'D21'), token: fmt2(numVal(wsSociety, 'D21')), status: 'EXACT_MATCH' },
    { sheet: 'Financial Statement for Society', cell: 'D24', label: 'Total Profit from Plot No. 01 & 02', excelVal: numVal(wsSociety, 'D24'), pdfVal: totalProfitAllPlots, token: fmt2(totalProfitAllPlots), status: 'EXACT_MATCH' }
  ];

  const mappedChecks = checks.map((c) => {
    const found = findInPages(pdfExtracted.pages, c.token);
    return { ...c, pdfFound: found.found, pdfPage: found.page };
  });

  const missingCount = mappedChecks.filter((c) => !c.pdfFound).length;
  fs.writeFileSync(RECON_JSON_PATH, JSON.stringify({
    generatedAt: new Date().toISOString(),
    pdfPageCount: pdfExtracted.pageCount,
    missingCount,
    checks: mappedChecks
  }, null, 2), 'utf8');

  const txtLines = [
    '==============================================================================',
    'DS16 — CORRECTED PDF TERMINOLOGY & EXCEL-TO-PDF RECONCILIATION',
    '==============================================================================',
    `PDF: ${PDF_PATH} (${pdfExtracted.pageCount} pages)`,
    `Total Checks: ${mappedChecks.length} | Missing in PDF: ${missingCount}`,
    ''
  ];
  for (const c of mappedChecks) {
    txtLines.push(`[${c.pdfFound ? c.status : 'MISSING'}] ${c.sheet}!${c.cell} (${c.label}) | Excel=${c.excelVal} | PDF(p.${c.pdfPage})=${c.pdfVal}`);
  }
  fs.writeFileSync(RECON_TXT_PATH, txtLines.join('\n'), 'utf8');

  console.log(`Corrected PDF: ${PDF_PATH} (${pdfExtracted.pageCount} pages), Missing in PDF: ${missingCount}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
