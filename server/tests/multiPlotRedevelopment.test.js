const ExcelJS = require('exceljs');
const feasibilityEngine = require('../services/feasibilityEngine');
const { calculateAreaMetrics, calculateFinancialMetrics } = feasibilityEngine;
const { buildFeasibilityReportModel } = require('../services/feasibilityReportModel');
const { generateFeasibilityExcelBuffer, generateFeasibilityPdfBuffer } = require('../services/feasibilityExportService');
const feasibilityRouter = require('../routes/feasibility');

function singlePlotData() {
  const project = { id: 1, name: 'Single Plot Building', location: 'Nagpur' };
  const statement = {
    plot_area_sqm: 500,
    city_survey_area_sqm: 500,
    site_area_sqm: 500,
    dp_deductions_sqm: 0,
    road_width_m: 9,
    is_gunthewari: true,
    building_use: 'Residential',
    basic_fsi_factor: 1.1,
    paid_fsi_factor: 0.5,
    proposed_paid_fsi_factor: 0.5,
    lobby_area_pct: 15
  };
  const floors = [
    { id: 1, floor_name: 'Ground Floor', floor_type: 'parking', height_meters: 3, pline_area_sqm: 0, no_of_units: 0 },
    { id: 2, floor_name: 'First Floor', floor_type: 'residential', usage_type: 'Residential', height_meters: 3, pline_area_sqm: 250, no_of_units: 2 }
  ];
  const areaMetrics = calculateAreaMetrics(statement, floors);
  const financial = { rr_rate_per_sqm: 10000, cost_of_construction_rate: 20000, cost_of_plot_rate_per_sqm: 1000, is_cost_of_plot_included: true };
  const statutoryCharges = [];
  const salableUnits = [{ id: 1, source_floor_id: 2, unit_name: 'First Floor Flats', unit_count: 2, landowner_unit_count: 0, carpet_area_sqft: 1000, loading_mode: 'percentage', loading_pct: 20, rate_per_sqft: 5000 }];
  const financialMetrics = calculateFinancialMetrics(financial, statutoryCharges, salableUnits, areaMetrics);
  return { project, statement, floors: areaMetrics.evaluatedFloors, financial, statutoryCharges: financialMetrics.evaluatedStatutoryCharges, salableUnits: financialMetrics.evaluatedSalableUnits, areaMetrics, financialMetrics };
}

describe('Single-plot feasibility boundary and export', () => {
  test('keeps one authoritative project calculation and ignores legacy multi-plot payloads', () => {
    const data = singlePlotData();
    const report = buildFeasibilityReportModel({
      ...data,
      plots: [data, { project: { id: 2, name: 'Should Not Aggregate' }, financialMetrics: { netProfit: 999999 } }],
      redevelopmentPlots: [{ expected_profit_salable: 999999 }],
      redevelopmentSummary: { totalProfitAllPlots: 999999 }
    }, { plots: [data, data] });

    expect(feasibilityEngine.evaluateRedevelopmentPlots).toBeUndefined();
    expect(report).not.toHaveProperty('redevelopmentSection');
    expect(report.viabilitySection.totalReceipts).toBe(data.financialMetrics.totalReceipts);
    expect(report.viabilitySection.totalProjectCost).toBe(data.financialMetrics.totalProjectCost);
    expect(report.viabilitySection.netProfit).toBe(data.financialMetrics.netProfit);
  });

  test('does not register redevelopment routes', () => {
    expect(feasibilityRouter.stack.some((layer) => layer.route?.path?.includes('redevelopment'))).toBe(false);
  });

  test('Excel and PDF include only the single-project feasibility sections', async () => {
    const data = singlePlotData();
    const xlsx = await generateFeasibilityExcelBuffer({ ...data, redevelopmentPlots: [{ expected_profit_salable: 999999 }] });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsx);

    expect(wb.worksheets.map((ws) => ws.name)).toEqual(['Area (SQ M)', 'Area (SQ FT)', 'FINANCIAL VIABILITY']);
    const vals = [];
    wb.getWorksheet('FINANCIAL VIABILITY').eachRow((row) => row.eachCell((cell) => vals.push(String(cell.value ?? ''))));
    expect(vals.join(' ')).not.toMatch(/redevelopment|society|total profit from all plots/i);
    expect(vals.join(' ')).toContain('Total Receipts');

    const pdf = await generateFeasibilityPdfBuffer({ ...data, redevelopmentPlots: [{ expected_profit_salable: 999999 }] });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
