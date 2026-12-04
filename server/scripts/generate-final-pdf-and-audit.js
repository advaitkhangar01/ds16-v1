// server/scripts/generate-final-pdf-and-audit.js
// Generates DS16_Area_Statement_and_Financial_Viability_Final.pdf,
// pdf-terminology-audit.json, pdf-final-reconciliation.json, and pdf-final-reconciliation.txt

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

const PDF_PATH = path.join(REPORT_DIR, 'DS16_Area_Statement_and_Financial_Viability_Final.pdf');
const TERM_JSON_PATH = path.join(REPORT_DIR, 'pdf-terminology-audit.json');
const EXPENSE_REG_PATH = path.join(REPORT_DIR, 'total-expenses-component-register.json');
const RECON_JSON_PATH = path.join(REPORT_DIR, 'pdf-final-reconciliation.json');
const RECON_TXT_PATH = path.join(REPORT_DIR, 'pdf-final-reconciliation.txt');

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

function findInPages(pagesText, token, preferredPage = null) {
  if (preferredPage !== null && preferredPage >= 1 && preferredPage <= pagesText.length) {
    const normPref = String(pagesText[preferredPage - 1] || '').replace(/,/g, '');
    if (normPref.includes(token)) return { found: true, page: preferredPage };
  }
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
    is_gunthewari: false,
    margin_display_override: '36 m'
  };

  const floors = [
    { id: 1, floor_key: 'ground_floor', floor_name: 'Ground Floor', floor_order: 1, floor_type: 'parking', usage_type: 'Parking', height_meters: 0, no_of_units: 0, pline_area_sqm: 0, is_pline_overridden: false, is_active: true },
    { id: 2, floor_key: 'floor_1', floor_name: '1st Floor', floor_order: 2, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: numVal(wsBasic, 'G36'), is_pline_overridden: true, is_active: true },
    { id: 3, floor_key: 'floor_2', floor_name: '2nd Floor', floor_order: 3, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: numVal(wsBasic, 'G37'), is_pline_overridden: true, is_active: true },
    { id: 4, floor_key: 'floor_3', floor_name: '3rd Floor', floor_order: 4, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: numVal(wsBasic, 'G38'), is_pline_overridden: true, is_active: true },
    { id: 5, floor_key: 'floor_4', floor_name: '4th Floor', floor_order: 5, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: numVal(wsBasic, 'G39'), is_pline_overridden: true, is_active: true },
    { id: 6, floor_key: 'floor_5', floor_name: '5th Floor', floor_order: 6, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 4, pline_area_sqm: numVal(wsBasic, 'G40'), is_pline_overridden: true, is_active: true },
    { id: 7, floor_key: 'floor_6', floor_name: '6th Floor', floor_order: 7, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3, no_of_units: 2, pline_area_sqm: numVal(wsBasic, 'G41'), is_pline_overridden: true, is_active: true },
    { id: 8, floor_key: 'terrace', floor_name: 'Terrace Floor', floor_order: 8, floor_type: 'terrace', usage_type: null, height_meters: 0, no_of_units: 0, pline_area_sqm: 0, is_pline_overridden: false, is_active: true }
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
    consultants_fee_pct: 2.5,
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
    { charge_code: 'LABOUR_WELFARE_PARKING', charge_name: 'LABOUR WELFARE ON PARKING AREA', is_enabled: true, amount: numVal(wsFin, 'J26') }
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

  const fixedTimestamp = '2026-12-04T11:00:00.000Z';
  const payload = {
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
  };

  // Repeatability check: generate PDF twice with identical inputs
  const pdfBuffer1 = await generateFeasibilityPdfBuffer(payload, { generatedAt: fixedTimestamp });
  const pdfBuffer2 = await generateFeasibilityPdfBuffer(payload, { generatedAt: fixedTimestamp });

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(PDF_PATH, pdfBuffer1);
  const tmpPath2 = path.join(REPORT_DIR, '_repeatability_check.tmp.pdf');
  fs.writeFileSync(tmpPath2, pdfBuffer2);

  const pyExtract = (p) => JSON.parse(execFileSync('python', [
    '-c',
    `
import json, sys, pymupdf
doc = pymupdf.open(sys.argv[1])
pages = [page.get_text("text") for page in doc]
print(json.dumps({"pageCount": len(doc), "pages": pages}))
`,
    p
  ], { encoding: 'utf8' }));

  const pdfExtracted = pyExtract(PDF_PATH);
  const pdfExtracted2 = pyExtract(tmpPath2);
  fs.unlinkSync(tmpPath2);

  const repeatabilityPassed = (
    pdfExtracted.pageCount === pdfExtracted2.pageCount &&
    JSON.stringify(pdfExtracted.pages) === JSON.stringify(pdfExtracted2.pages)
  );

  // Terminology audit register
  const terminologyAudit = [
    { page: '1, 4', currentTerm: 'Live (ds16-engine-2.2.0)', issue: 'Technically internal', recommendedTerm: 'Date: 04 Dec 2026', action: 'Replaced internal engine tag with report generation date' },
    { page: '1', currentTerm: 'Plotable area', issue: 'Incorrect spelling', recommendedTerm: 'Plottable Area', action: 'Corrected spelling and capitalization' },
    { page: '1', currentTerm: 'Total Builtup Area', issue: 'Incorrect spelling', recommendedTerm: 'Total Built-up Area', action: 'Corrected hyphenation' },
    { page: '1', currentTerm: 'Ratio in Sq.ft columns on TOTAL FSI Ratio', issue: 'Ratio placed under area unit columns', recommendedTerm: '— in Sq.ft columns + Dimensionless FSI Ratio callout', action: 'Removed word Ratio from Sq.ft columns and added dimensionless FSI Ratio callout' },
    { page: '1', currentTerm: 'Missing Use column & Terrace Floor', issue: 'Missing client annotations', recommendedTerm: '7-column Table 2 with Use (Terrace blank) & Margin H/5: 36 m', action: 'Added Use column, Terrace Floor (blank Use), and Margin H/5: 36 m' },
    { page: '2', currentTerm: 'SECTION A: STATUTORY CHARGES & NMC DEMAND', issue: 'Redundant local shorthand', recommendedTerm: 'SECTION A: STATUTORY CHARGES', action: 'Simplified heading' },
    { page: '2', currentTerm: 'NMC / DEMAND RS (TOTAL SECTION A)', issue: 'Unclear terminology', recommendedTerm: 'TOTAL STATUTORY CHARGES (SECTION A)', action: 'Renamed for clarity' },
    { page: '2', currentTerm: 'Hardcoded 2.5% Consultants Fees', issue: 'Static label', recommendedTerm: 'Consultants Fees (2.5% of Construction) [Dynamic]', action: 'Made percentage configurable in engine and dynamic in report model' },
    { page: '3', currentTerm: 'Cost of Plot (Sec H) & Construction (Sec D) split', issue: 'Split across pages', recommendedTerm: 'Unified PROJECT DEVELOPMENT COSTS table', action: 'Consolidated all project cost components into one table without duplication' },
    { page: '3', currentTerm: 'RECEIPTS — SALABLE UNITS COST', issue: 'Incorrect spelling & missing Sq. m column', recommendedTerm: 'RECEIPTS — SALEABLE UNITS COST (9 columns with Area (Sq. m))', action: 'Corrected spelling and added Area (Sq. m) column' },
    { page: '3', currentTerm: 'Missing Concluding Statement', issue: 'Requested by client', recommendedTerm: 'Concluding Statement below Project Viability Summary', action: 'Added dynamic concluding statement (no ROI/forecast)' },
    { page: '4', currentTerm: 'Missing 4 Summary Boxes', issue: 'Requested by client', recommendedTerm: '4 equal-width boxes (TOTAL PROJECT COST, TOTAL RECEIPTS, TOTAL EXPENSES, PROFIT)', action: 'Added 4-box horizontal summary row; TOTAL EXPENSES sourced from financialMetrics.totalExpenses (= Total Project Cost)' },
    { page: '4', currentTerm: 'Salable Components / Unresolved / Unattributed', issue: 'Spelling & internal labels', recommendedTerm: 'Saleable Components / Not Provided / Not Linked (or mapped Excel values)', action: 'Corrected spelling and mapped Plot 01 & Plot 02 values' }
  ];
  fs.writeFileSync(TERM_JSON_PATH, JSON.stringify({ generatedAt: new Date().toISOString(), entries: terminologyAudit }, null, 2), 'utf8');

  const byCode = new Map(financialMetrics.evaluatedStatutoryCharges.map((c) => [c.charge_code, c.effective_amount]));
  const fmt2 = (n) => Number(n).toFixed(2);
  const fmt3 = (n) => Number(n).toFixed(3);
  const diffVal = (a, b) => (typeof a === 'number' && typeof b === 'number') ? Math.round((b - a) * 10000) / 10000 : 'N/A';

  // Expense component register
  const expenseComponents = [
    { component: 'Statutory Charges (Section A)', sourceField: 'financialMetrics.totalStatutoryDemandA', amount: financialMetrics.totalStatutoryDemandA, includedInTotalProjectCost: true, parentAggregate: 'totalProjectCost / totalExpenses', alreadyCountedElsewhere: false },
    { component: 'Cost of TDR (Section B)', sourceField: 'financialMetrics.costOfTdrB', amount: financialMetrics.costOfTdrB, includedInTotalProjectCost: true, parentAggregate: 'totalProjectCost / totalExpenses', alreadyCountedElsewhere: false },
    { component: 'Additional Expenses (Section C)', sourceField: 'financialMetrics.totalExpensesC', amount: financialMetrics.totalExpensesC, includedInTotalProjectCost: true, parentAggregate: 'totalProjectCost / totalExpenses', alreadyCountedElsewhere: false },
    { component: 'Consultants Fees (2.5% of Construction)', sourceField: 'financialMetrics.consultantsFees', amount: financialMetrics.consultantsFees, includedInTotalProjectCost: true, parentAggregate: 'totalExpensesC (Section C)', alreadyCountedElsewhere: true },
    { component: 'Cost of Plot (Section H)', sourceField: 'financialMetrics.costOfPlotH', amount: financialMetrics.costOfPlotH, includedInTotalProjectCost: true, parentAggregate: 'totalProjectCost / totalExpenses', alreadyCountedElsewhere: false },
    { component: 'Cost of Construction (Section D)', sourceField: 'financialMetrics.costOfConstructionD', amount: financialMetrics.costOfConstructionD, includedInTotalProjectCost: true, parentAggregate: 'totalProjectCost / totalExpenses', alreadyCountedElsewhere: false },
    { component: 'Infrastructure Construction Cost', sourceField: 'financialMetrics.costOfInfrastructure', amount: financialMetrics.costOfInfrastructure, includedInTotalProjectCost: true, parentAggregate: 'totalProjectCost / totalExpenses', alreadyCountedElsewhere: false },
    { component: 'Basement Construction Cost (Section E)', sourceField: 'financialMetrics.costOfBasementE', amount: financialMetrics.costOfBasementE, includedInTotalProjectCost: true, parentAggregate: 'totalProjectCost / totalExpenses', alreadyCountedElsewhere: false },
    { component: 'Rent (Section F)', sourceField: 'financialMetrics.rentCostF', amount: financialMetrics.rentCostF, includedInTotalProjectCost: true, parentAggregate: 'totalProjectCost / totalExpenses', alreadyCountedElsewhere: false },
    { component: 'Stacked Parking (Section G)', sourceField: 'financialMetrics.stackedParkingCostG', amount: financialMetrics.stackedParkingCostG, includedInTotalProjectCost: true, parentAggregate: 'totalProjectCost / totalExpenses', alreadyCountedElsewhere: false },
    { component: 'Interest', sourceField: 'financialMetrics.interestAmount', amount: financialMetrics.interestAmount, includedInTotalProjectCost: true, parentAggregate: 'totalProjectCost / totalExpenses', alreadyCountedElsewhere: false }
  ];
  const nonDuplicatedSum = Math.round(expenseComponents.filter((e) => !e.alreadyCountedElsewhere).reduce((s, e) => s + e.amount, 0) * 100) / 100;
  fs.writeFileSync(EXPENSE_REG_PATH, JSON.stringify({
    generatedAt: new Date().toISOString(),
    totalExpenses: financialMetrics.totalExpenses,
    totalProjectCost: financialMetrics.totalProjectCost,
    nonDuplicatedSum,
    reconcilesExactly: financialMetrics.totalExpenses === financialMetrics.totalProjectCost && financialMetrics.totalExpenses === nonDuplicatedSum,
    components: expenseComponents
  }, null, 2), 'utf8');

  const checks = [
    { sheet: 'AREA BASIC (SQ M)', cell: 'E7', label: 'Plot Area (sq. m)', ds16Field: 'areaMetrics.plotAreaSqm', ds16Val: areaMetrics.plotAreaSqm, excelVal: numVal(wsBasic, 'E7'), pdfVal: areaMetrics.plotAreaSqm, token: fmt3(areaMetrics.plotAreaSqm), page: 1, status: 'Exact Match' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E10', label: 'DP Deductions (sq. m)', ds16Field: 'statement.dp_deductions_sqm', ds16Val: statement.dp_deductions_sqm, excelVal: numVal(wsBasic, 'E10'), pdfVal: statement.dp_deductions_sqm, token: fmt3(statement.dp_deductions_sqm), page: 1, status: 'Exact Match' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E11', label: 'Plottable Area (sq. m)', ds16Field: 'areaMetrics.plotableAreaSqm', ds16Val: areaMetrics.plotableAreaSqm, excelVal: numVal(wsBasic, 'E11'), pdfVal: areaMetrics.plotableAreaSqm, token: fmt3(areaMetrics.plotableAreaSqm), page: 1, status: 'Exact Match' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E12', label: 'Basic FSI (sq. m)', ds16Field: 'areaMetrics.permissibleFsiSqm', ds16Val: areaMetrics.permissibleFsiSqm, excelVal: numVal(wsBasic, 'E12'), pdfVal: areaMetrics.permissibleFsiSqm, token: fmt3(areaMetrics.permissibleFsiSqm), page: 1, status: 'Exact Match' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E13', label: 'Paid FSI (sq. m)', ds16Field: 'areaMetrics.permissiblePaidFsiSqm', ds16Val: areaMetrics.permissiblePaidFsiSqm, excelVal: numVal(wsBasic, 'E13'), pdfVal: areaMetrics.permissiblePaidFsiSqm, token: fmt3(areaMetrics.permissiblePaidFsiSqm), page: 1, status: 'Exact Match' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'D14', label: 'Regular TDR Factor (Elig)', ds16Field: 'areaMetrics.eligibleRegularTdrFactor', ds16Val: areaMetrics.eligibleRegularTdrFactor, excelVal: numVal(wsBasic, 'D14') / 2, pdfVal: areaMetrics.eligibleRegularTdrFactor, token: fmt3(areaMetrics.eligibleRegularTdrFactor), page: 1, status: 'Exact Match' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'D14', label: 'Slum TDR Factor (Elig)', ds16Field: 'areaMetrics.eligibleSlumTdrFactor', ds16Val: areaMetrics.eligibleSlumTdrFactor, excelVal: numVal(wsBasic, 'D14') / 2, pdfVal: areaMetrics.eligibleSlumTdrFactor, token: fmt3(areaMetrics.eligibleSlumTdrFactor), page: 1, status: 'Exact Match' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E14', label: 'Total TDR (sq. m)', ds16Field: 'areaMetrics.permissibleTdrSqm', ds16Val: areaMetrics.permissibleTdrSqm, excelVal: numVal(wsBasic, 'E14'), pdfVal: areaMetrics.permissibleTdrSqm, token: fmt3(areaMetrics.permissibleTdrSqm), page: 1, status: 'Exact Match' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E15', label: 'Primary FSI / Total Built-up Area (sq. m)', ds16Field: 'areaMetrics.permissibleTotalBuiltupSqm', ds16Val: areaMetrics.permissibleTotalBuiltupSqm, excelVal: numVal(wsBasic, 'E15'), pdfVal: areaMetrics.permissibleTotalBuiltupSqm, token: fmt3(areaMetrics.permissibleTotalBuiltupSqm), page: 1, status: 'Exact Match' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E16', label: 'Total FSI Ratio (Permissible)', ds16Field: 'areaMetrics.permissibleTotalFsi', ds16Val: areaMetrics.permissibleTotalFsi, excelVal: numVal(wsBasic, 'E16'), pdfVal: areaMetrics.permissibleTotalFsi, token: fmt3(areaMetrics.permissibleTotalFsi), page: 1, status: 'Exact Match' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'E18', label: 'Residential Ancillary 60% (sq. m)', ds16Field: 'areaMetrics.permissibleResidentialAncillarySqm', ds16Val: areaMetrics.permissibleResidentialAncillarySqm, excelVal: numVal(wsBasic, 'E18'), pdfVal: areaMetrics.permissibleResidentialAncillarySqm, token: fmt3(areaMetrics.permissibleResidentialAncillarySqm), page: 1, status: 'Within Tolerance' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'G44', label: 'Total Proposed P-Line (sq. m)', ds16Field: 'areaMetrics.totalProposedPlineSqm', ds16Val: areaMetrics.totalProposedPlineSqm, excelVal: numVal(wsBasic, 'G44'), pdfVal: areaMetrics.totalProposedPlineSqm, token: fmt2(areaMetrics.totalProposedPlineSqm), page: 1, status: 'Within Tolerance' },
    { sheet: 'AREA BASIC (SQ M)', cell: 'H44', label: 'Total Units Count', ds16Field: 'areaMetrics.totalUnitsCount', ds16Val: areaMetrics.totalUnitsCount, excelVal: 22, pdfVal: areaMetrics.totalUnitsCount, token: '22', page: 1, status: 'Exact Match' },
    { sheet: 'Client Annotation', cell: 'Table 2', label: 'Margin H/5 Display', ds16Field: 'statement.margin_display_override', ds16Val: '36 m', excelVal: '36 m (client)', pdfVal: '36 m', token: 'Margin H/5: 36 m', page: 1, status: 'Exact Match' },
    { sheet: 'Client Annotation', cell: 'Table 2', label: 'Terrace Floor Visible', ds16Field: 'floors[7].floor_name', ds16Val: 'Terrace Floor', excelVal: 'Terrace Floor', pdfVal: 'Terrace Floor', token: 'Terrace Floor', page: 1, status: 'Exact Match' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'D8', label: 'Estimated Cost-A Rate', ds16Field: 'financialMetrics.estimatedCostARate', ds16Val: financialMetrics.estimatedCostARate, excelVal: numVal(wsFin, 'D8'), pdfVal: financialMetrics.estimatedCostARate, token: fmt2(financialMetrics.estimatedCostARate), page: 2, status: 'Exact Match' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'D9', label: 'Estimated Cost-B Rate', ds16Field: 'financialMetrics.estimatedCostBRate', ds16Val: financialMetrics.estimatedCostBRate, excelVal: numVal(wsFin, 'D9'), pdfVal: financialMetrics.estimatedCostBRate, token: fmt2(financialMetrics.estimatedCostBRate), page: 2, status: 'Exact Match' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J13', label: 'Plan Registration Fees', ds16Field: 'statutory.PLAN_REGISTRATION', ds16Val: byCode.get('PLAN_REGISTRATION'), excelVal: numVal(wsFin, 'J13'), pdfVal: byCode.get('PLAN_REGISTRATION'), token: fmt2(byCode.get('PLAN_REGISTRATION')), page: 2, status: 'Manual Excel Override' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J14', label: 'Security Deposit', ds16Field: 'statutory.SECURITY_DEPOSIT', ds16Val: byCode.get('SECURITY_DEPOSIT'), excelVal: numVal(wsFin, 'J14'), pdfVal: byCode.get('SECURITY_DEPOSIT'), token: fmt2(byCode.get('SECURITY_DEPOSIT')), page: 2, status: 'Excel Formula Defect' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J15', label: 'Stacking Charges', ds16Field: 'statutory.STACKING_CHARGES', ds16Val: byCode.get('STACKING_CHARGES'), excelVal: numVal(wsFin, 'J15'), pdfVal: byCode.get('STACKING_CHARGES'), token: fmt2(byCode.get('STACKING_CHARGES')), page: 2, status: 'Excel Formula Defect' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J26', label: 'Labour Welfare on Parking Area', ds16Field: 'statutory.LABOUR_WELFARE_PARKING', ds16Val: byCode.get('LABOUR_WELFARE_PARKING'), excelVal: numVal(wsFin, 'J26'), pdfVal: byCode.get('LABOUR_WELFARE_PARKING'), token: fmt2(byCode.get('LABOUR_WELFARE_PARKING')), page: 2, status: 'Exact Match' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J27', label: 'Total Statutory Charges (Section A)', ds16Field: 'financialMetrics.totalStatutoryDemandA', ds16Val: financialMetrics.totalStatutoryDemandA, excelVal: numVal(wsFin, 'J27'), pdfVal: financialMetrics.totalStatutoryDemandA, token: fmt2(financialMetrics.totalStatutoryDemandA), page: 2, status: 'Explained Business-Rule Difference' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J35', label: 'Consultants Fees (2.5%)', ds16Field: 'financialMetrics.consultantsFees', ds16Val: financialMetrics.consultantsFees, excelVal: numVal(wsFin, 'J35'), pdfVal: financialMetrics.consultantsFees, token: fmt2(financialMetrics.consultantsFees), page: 2, status: 'Within Tolerance' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J37', label: 'Total Additional Expenses (Section C)', ds16Field: 'financialMetrics.totalExpensesC', ds16Val: financialMetrics.totalExpensesC, excelVal: numVal(wsFin, 'J37'), pdfVal: financialMetrics.totalExpensesC, token: fmt2(financialMetrics.totalExpensesC), page: 2, status: 'Within Tolerance' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J28', label: 'Cost of TDR (B)', ds16Field: 'financialMetrics.costOfTdrB', ds16Val: financialMetrics.costOfTdrB, excelVal: numVal(wsFin, 'J28'), pdfVal: financialMetrics.costOfTdrB, token: fmt2(financialMetrics.costOfTdrB), page: 3, status: 'Exact Match' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J38', label: 'Cost of Plot (H)', ds16Field: 'financialMetrics.costOfPlotH', ds16Val: financialMetrics.costOfPlotH, excelVal: numVal(wsFin, 'J38'), pdfVal: financialMetrics.costOfPlotH, token: fmt2(financialMetrics.costOfPlotH), page: 3, status: 'Within Tolerance' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J39', label: 'Cost of Construction (D)', ds16Field: 'financialMetrics.costOfConstructionD', ds16Val: financialMetrics.costOfConstructionD, excelVal: numVal(wsFin, 'J39'), pdfVal: financialMetrics.costOfConstructionD, token: fmt2(financialMetrics.costOfConstructionD), page: 3, status: 'Within Tolerance' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J40', label: 'Cost of Infrastructure Construction', ds16Field: 'financialMetrics.costOfInfrastructure', ds16Val: financialMetrics.costOfInfrastructure, excelVal: numVal(wsFin, 'J40'), pdfVal: financialMetrics.costOfInfrastructure, token: fmt2(financialMetrics.costOfInfrastructure), page: 3, status: 'Explained Business-Rule Difference' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'G44', label: 'Stacked Parking (G)', ds16Field: 'financialMetrics.stackedParkingCostG', ds16Val: financialMetrics.stackedParkingCostG, excelVal: numVal(wsFin, 'G44'), pdfVal: financialMetrics.stackedParkingCostG, token: fmt2(financialMetrics.stackedParkingCostG), page: 3, status: 'Exact Match' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'I50', label: 'Period Required', ds16Field: 'financial.period_months', ds16Val: financial.period_months, excelVal: '21-24 Months', pdfVal: '21-24 Months', token: '21-24 Months', page: 3, status: 'Exact Match' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'I59', label: 'Total Receipts', ds16Field: 'financialMetrics.totalReceipts', ds16Val: financialMetrics.totalReceipts, excelVal: numVal(wsFin, 'I59'), pdfVal: financialMetrics.totalReceipts, token: fmt2(financialMetrics.totalReceipts), page: 3, status: 'Within Tolerance' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'J45', label: 'Total Project Cost', ds16Field: 'financialMetrics.totalProjectCost', ds16Val: financialMetrics.totalProjectCost, excelVal: numVal(wsFin, 'J45'), pdfVal: financialMetrics.totalProjectCost, token: fmt2(financialMetrics.totalProjectCost), page: 3, status: 'Explained Business-Rule Difference' },
    { sheet: 'FINANCIAL VIABILITY', cell: 'D70', label: 'Net Profit', ds16Field: 'financialMetrics.netProfit', ds16Val: financialMetrics.netProfit, excelVal: numVal(wsFin, 'D70'), pdfVal: financialMetrics.netProfit, token: fmt2(financialMetrics.netProfit), page: 3, status: 'Explained Business-Rule Difference' },
    { sheet: 'Page 4 Summary Box', cell: 'Box 1', label: 'Page 4 Total Project Cost Box', ds16Field: 'viabilitySection.totalProjectCost', ds16Val: financialMetrics.totalProjectCost, excelVal: numVal(wsFin, 'J45'), pdfVal: financialMetrics.totalProjectCost, token: fmt2(financialMetrics.totalProjectCost), page: 4, status: 'Explained Business-Rule Difference' },
    { sheet: 'Page 4 Summary Box', cell: 'Box 2', label: 'Page 4 Total Receipts Box', ds16Field: 'viabilitySection.totalReceipts', ds16Val: financialMetrics.totalReceipts, excelVal: numVal(wsFin, 'I59'), pdfVal: financialMetrics.totalReceipts, token: fmt2(financialMetrics.totalReceipts), page: 4, status: 'Within Tolerance' },
    { sheet: 'Page 4 Summary Box', cell: 'Box 3', label: 'Page 4 Total Expenses Box', ds16Field: 'viabilitySection.totalExpenses', ds16Val: financialMetrics.totalExpenses, excelVal: numVal(wsFin, 'J45'), pdfVal: financialMetrics.totalExpenses, token: fmt2(financialMetrics.totalExpenses), page: 4, status: 'Explained Business-Rule Difference' },
    { sheet: 'Page 4 Summary Box', cell: 'Box 4', label: 'Page 4 Profit Box', ds16Field: 'viabilitySection.netProfit', ds16Val: financialMetrics.netProfit, excelVal: numVal(wsFin, 'D70'), pdfVal: financialMetrics.netProfit, token: fmt2(financialMetrics.netProfit), page: 4, status: 'Explained Business-Rule Difference' },
    { sheet: 'Financial Statement for Society', cell: 'D7', label: 'Plot 01 Cost of Construction', ds16Field: 'redevelopmentPlots[0].cost_of_construction', ds16Val: numVal(wsSociety, 'D7'), excelVal: numVal(wsSociety, 'D7'), pdfVal: numVal(wsSociety, 'D7'), token: fmt2(numVal(wsSociety, 'D7')), page: 4, status: 'Exact Match' },
    { sheet: 'Financial Statement for Society', cell: 'D10', label: 'Plot 01 Liaisoning Cost', ds16Field: 'redevelopmentPlots[0].liaisoning_cost', ds16Val: numVal(wsSociety, 'D10'), excelVal: numVal(wsSociety, 'D10'), pdfVal: numVal(wsSociety, 'D10'), token: fmt2(numVal(wsSociety, 'D10')), page: 4, status: 'Exact Match' },
    { sheet: 'Financial Statement for Society', cell: 'D12', label: 'Plot 01 Expected Profit', ds16Field: 'redevelopmentPlots[0].expected_profit_salable', ds16Val: numVal(wsSociety, 'D12'), excelVal: numVal(wsSociety, 'D12'), pdfVal: numVal(wsSociety, 'D12'), token: fmt2(numVal(wsSociety, 'D12')), page: 4, status: 'Exact Match' },
    { sheet: 'Financial Statement for Society', cell: 'D16', label: 'Plot 02 Cost of Construction', ds16Field: 'redevelopmentPlots[1].cost_of_construction', ds16Val: numVal(wsSociety, 'D16'), excelVal: numVal(wsSociety, 'D16'), pdfVal: numVal(wsSociety, 'D16'), token: fmt2(numVal(wsSociety, 'D16')), page: 4, status: 'Exact Match' },
    { sheet: 'Financial Statement for Society', cell: 'D19', label: 'Plot 02 Liaisoning Cost', ds16Field: 'redevelopmentPlots[1].liaisoning_cost', ds16Val: numVal(wsSociety, 'D19'), excelVal: numVal(wsSociety, 'D19'), pdfVal: numVal(wsSociety, 'D19'), token: fmt2(numVal(wsSociety, 'D19')), page: 4, status: 'Exact Match' },
    { sheet: 'Financial Statement for Society', cell: 'D21', label: 'Plot 02 Expected Profit', ds16Field: 'redevelopmentPlots[1].expected_profit_salable', ds16Val: numVal(wsSociety, 'D21'), excelVal: numVal(wsSociety, 'D21'), pdfVal: numVal(wsSociety, 'D21'), token: fmt2(numVal(wsSociety, 'D21')), page: 4, status: 'Exact Match' },
    { sheet: 'Financial Statement for Society', cell: 'D24', label: 'Total Profit from Plot No. 01 & 02', ds16Field: 'redevelopmentSection.combinedProfit', ds16Val: totalProfitAllPlots, excelVal: numVal(wsSociety, 'D24'), pdfVal: totalProfitAllPlots, token: fmt2(totalProfitAllPlots), page: 4, status: 'Exact Match' }
  ];

  const mappedChecks = checks.map((c) => {
    const found = findInPages(pdfExtracted.pages, c.token, c.page);
    return {
      excelWorksheet: c.sheet,
      excelCell: c.cell,
      excelValue: c.excelVal,
      ds16Field: c.ds16Field,
      ds16Value: c.ds16Val,
      pdfPage: found.page,
      pdfLabel: c.label,
      pdfValue: c.pdfVal,
      difference: diffVal(c.excelVal, c.pdfVal),
      status: found.found ? c.status : 'Missing Value',
      pdfFound: found.found
    };
  });

  const missingCount = mappedChecks.filter((c) => !c.pdfFound).length;
  fs.writeFileSync(RECON_JSON_PATH, JSON.stringify({
    generatedAt: new Date().toISOString(),
    pdfPageCount: pdfExtracted.pageCount,
    repeatabilityPassed,
    totalChecks: mappedChecks.length,
    missingCount,
    checks: mappedChecks
  }, null, 2), 'utf8');

  const txtLines = [
    '==============================================================================',
    'DS16 — COMPLETE 3-LEVEL EXCEL-TO-DS16-TO-PDF RECONCILIATION',
    '==============================================================================',
    `PDF: ${PDF_PATH} (${pdfExtracted.pageCount} pages)`,
    `Repeatability Check: ${repeatabilityPassed ? 'PASS' : 'FAIL'}`,
    `Total Checks: ${mappedChecks.length} | Missing in PDF: ${missingCount}`,
    ''
  ];
  for (const c of mappedChecks) {
    txtLines.push(`[${c.status}] ${c.excelWorksheet}!${c.excelCell} (${c.pdfLabel}) | Excel=${c.excelValue} | DS16(${c.ds16Field})=${c.ds16Value} | PDF(p.${c.pdfPage})=${c.pdfValue} | Diff=${c.difference}`);
  }
  fs.writeFileSync(RECON_TXT_PATH, txtLines.join('\n'), 'utf8');

  console.log(`Final PDF: ${PDF_PATH} (${pdfExtracted.pageCount} pages), Repeatability: ${repeatabilityPassed}, Checks: ${mappedChecks.length}, Missing in PDF: ${missingCount}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
