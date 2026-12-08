const {
  PLOT_CLASSIFICATION_MASTER: master,
  calculateAreaMetrics,
  validateAreaStatementInputs,
  normalizeRoadWidthCategory
} = require('../services/feasibilityEngine');

const { buildFeasibilityReportModel } = require('../services/feasibilityReportModel');
const { generateFeasibilityExcelBuffer, generateFeasibilityPdfBuffer } = require('../services/feasibilityExportService');
const ExcelJS = require('exceljs');

const classes = ['nmc', 'nmrda', 'gunthewari'];
const bands = ['below_9', '9_12', '12_15', '15_24', '24_30', '30_plus'];

describe('three plot classifications master table', () => {
  test.each(classes.flatMap((classification) => bands.map((band) => [classification, band])))('%s / %s resolves master factors and areas', (classification, band) => {
    const expected = master.table[classification][band];
    const metrics = calculateAreaMetrics({ plot_area_sqm: 1000, plot_classification: classification, road_width_category: band }, []);
    expect(metrics.classification).toBe(classification);
    expect(metrics.roadWidthCategory).toBe(band);
    expect(metrics.basicFsiFactor).toBe(expected.basicFsi);
    expect(metrics.premiumFsiFactor).toBe(expected.premiumFsi);
    expect(metrics.totalTdrFactor).toBe(expected.totalTdr);
    expect(metrics.eligibleRegularTdrFactor).toBe(expected.regularTdr);
    expect(metrics.eligibleSlumTdrFactor).toBe(expected.slumTdr);
    expect(metrics.permissibleFsiSqm).toBeCloseTo(1100, 8);
    expect(metrics.permissiblePaidFsiSqm).toBeCloseTo(1000 * (expected.premiumFsi ?? 0), 8);
    expect(metrics.permissibleRegularTdrSqm).toBeCloseTo(1000 * expected.regularTdr, 8);
    expect(metrics.permissibleSlumTdrSqm).toBeCloseTo(1000 * expected.slumTdr, 8);
    expect(metrics.permissibleTdrSqm).toBeCloseTo(1000 * expected.totalTdr, 8);
    expect(metrics.permissibleTotalBuiltupSqm).toBeCloseTo(1000 * (expected.basicFsi + (expected.premiumFsi ?? 0) + expected.totalTdr), 8);
  });

  test.each([
    [12, '12_15'], [15, '15_24'], [24, '24_30'], [30, '30_plus']
  ])('road width boundary %s resolves to next band %s', (width, expected) => {
    expect(normalizeRoadWidthCategory({ road_width_m: width })).toBe(expected);
  });

  test('below 9m has no premium or TDR eligibility, including proposed validation', () => {
    const stmt = { plot_area_sqm: 1000, plot_classification: 'gunthewari', road_width_category: 'below_9', proposed_paid_fsi_factor: 0.0001 };
    expect(validateAreaStatementInputs(stmt).valid).toBe(false);
    expect(calculateAreaMetrics({ ...stmt, proposed_paid_fsi_factor: 0 }, []).premiumFsiFactor).toBeNull();
  });

  test('Gunthewari permits regular and slum TDR equally from the master table', () => {
    const stmt = { plot_area_sqm: 1000, plot_classification: 'gunthewari', road_width_category: '12_15', proposed_regular_tdr_factor: 0.1625, proposed_slum_tdr_factor: 0.1625 };
    expect(validateAreaStatementInputs(stmt).valid).toBe(true);
    const metrics = calculateAreaMetrics(stmt, []);
    expect(metrics.regularTdrSqm).toBeCloseTo(162.5, 8);
    expect(metrics.slumTdrSqm).toBeCloseTo(162.5, 8);
  });


  test('report model and generated exports use the same classification output', async () => {
    const data = {
      project: { id: 1, name: 'Master Table Export' },
      statement: { plot_area_sqm: 1000, plot_classification: 'gunthewari', road_width_category: '12_15', proposed_regular_tdr_factor: 0.1625, proposed_slum_tdr_factor: 0.1625 },
      floors: [], financial: {}, statutoryCharges: [], salableUnits: []
    };
    data.areaMetrics = calculateAreaMetrics(data.statement, data.floors);
    const model = buildFeasibilityReportModel(data);
    expect(model.areaSection.projectIdentity.classificationLabel).toBe('Gunthewari Plot Development');
    expect(model.areaSection.projectIdentity.roadWidthCategoryLabel).toBe(master.roadWidthCategories.find((band) => band.value === '12_15').label);
    expect(model.areaSection.projectIdentity.factors).toEqual({ basicFsi: 1.1, premiumFsi: 0.5, totalTdr: 0.325, regularTdr: 0.1625, slumTdr: 0.1625 });

    const xlsxBytes = await generateFeasibilityExcelBuffer(data);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(xlsxBytes);
    const sheet = workbook.getWorksheet('Area (SQ M)');
    expect(sheet.getCell('A2').value).toContain('Gunthewari Plot Development');
    expect(sheet.getCell('D12').value).toBe(0.1625);
    expect(sheet.getCell('D13').value).toBe(0.1625);
    const pdfBytes = await generateFeasibilityPdfBuffer(data);
    expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-');
  });

  test('Excel displays Premium FSI as N/A below 9 m', async () => {
    const data = { project: { name: 'Below Nine' }, statement: { plot_area_sqm: 1000, plot_classification: 'nmc', road_width_category: 'below_9' }, floors: [], financial: {}, statutoryCharges: [], salableUnits: [] };
    data.areaMetrics = calculateAreaMetrics(data.statement, data.floors);
    const bytes = await generateFeasibilityExcelBuffer(data);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes);
    const sheet = workbook.getWorksheet('Area (SQ M)');
    expect(sheet.getCell('D11').value).toBe('N/A');
    expect(sheet.getCell('E11').value).toBe(0);
  });

  test('rejects consumption exceeding per-component and combined eligibility', () => {
    expect(validateAreaStatementInputs({ plot_classification: 'nmrda', road_width_category: '9_12', proposed_regular_tdr_factor: 0.1501 }).valid).toBe(false);
    expect(validateAreaStatementInputs({ plot_classification: 'nmrda', road_width_category: '9_12', proposed_regular_tdr_factor: 0.15, proposed_slum_tdr_factor: 0.15, proposed_paid_fsi_factor: 0.3001 }).valid).toBe(false);
  });
});
