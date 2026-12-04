// server/services/feasibilityExportService.js
// Generates genuine formula-driven Excel (.xlsx) workbooks and clean vector PDF documents
// strictly reflecting the two approved DS16 Feasibility tables:
//   1. Area Statement (Sq M & Sq Ft + Floor-wise P-Line Table)
//   2. Financial Viability (Area Overview, Cost Norms, Section A..H, Receipts, Viability)

const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const { SQM_TO_SQFT, parseNum, isParkingOnlyFloor } = require('./feasibilityEngine');
const { buildFeasibilityReportModel } = require('./feasibilityReportModel');

const BORDER_THIN = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
};

const BORDER_TOTAL = {
  top: { style: 'thin', color: { argb: 'FF334155' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'double', color: { argb: 'FF0F172A' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
};

const FILL_HEADER = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
const FILL_SUBHEADER = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
const FILL_ACCENT = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7ED' } };
const FILL_GREEN = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };

const FONT_TITLE = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
const FONT_SUBTITLE = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
const FONT_TH = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF0F172A' } };
const FONT_TD = { name: 'Calibri', size: 9, color: { argb: 'FF1E293B' } };
const FONT_TD_BOLD = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF0F172A' } };
const FONT_MUTED = { name: 'Calibri', size: 8, italic: true, color: { argb: 'FF64748B' } };

const FMT_AREA3 = '#,##0.000';
const FMT_AREA2 = '#,##0.00';
const FMT_FACTOR = '0.000';
const FMT_INR = '₹#,##0.00';
const FMT_PCT = '0.00%';
const FMT_INT = '#,##0';

function styleRowCells(ws, rowNum, colStart, colEnd, { font = FONT_TD, fill = null, border = BORDER_THIN, align = null } = {}) {
  const row = ws.getRow(rowNum);
  for (let c = colStart; c <= colEnd; c++) {
    const cell = row.getCell(c);
    cell.font = font;
    if (fill) cell.fill = fill;
    if (border) cell.border = border;
    if (align && align[c]) cell.alignment = align[c];
  }
}

function fmtInrPdf(val) {
  const n = Number(val) || 0;
  return 'Rs. ' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtNumPdf(val, dec = 2) {
  const n = Number(val) || 0;
  return n.toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

/**
 * Populate both 'Area (SQ M)' and formula-linked 'Area (SQ FT)' worksheets.
 */
function buildAreaSheets(wb, data) {
  const { project = {}, statement = {}, floors = [], areaMetrics = {} } = data;
  const projectTitle = `${project.name || 'DS16 Project'}${project.location ? ` — ${project.location}` : ''}`;

  const wsM = wb.addWorksheet('Area (SQ M)', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:4' },
    views: [{ state: 'frozen', ySplit: 4 }]
  });

  const wsF = wb.addWorksheet('Area (SQ FT)', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:4' },
    views: [{ state: 'frozen', ySplit: 4 }]
  });

  const colWidths = [9, 36, 18, 16, 18, 18, 16];
  colWidths.forEach((w, i) => {
    wsM.getColumn(i + 1).width = w;
    wsF.getColumn(i + 1).width = w;
  });

  // Helper to configure banner & metadata on each sheet
  const initBanner = (ws, unitHeader) => {
    ws.mergeCells('A1:G1');
    ws.getCell('A1').value = `DESIGN STUDIO 16 — AREA STATEMENT (${unitHeader})`;
    ws.getCell('A1').font = FONT_TITLE;
    ws.getCell('A1').fill = FILL_HEADER;
    ws.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getRow(1).height = 24;

    ws.mergeCells('A2:G2');
    ws.getCell('A2').value = `Project: ${projectTitle}  |  Building Use: ${areaMetrics.buildingUse || 'Residential'}  |  Classification: ${areaMetrics.isGunthewari ? 'Gunthewari (50% TDR: 25% Regular + 25% Slum)' : 'Regular Development'}  |  Road Width: ${areaMetrics.roadWidth ? `${areaMetrics.roadWidth} m` : 'N/A'}`;
    ws.getCell('A2').font = FONT_SUBTITLE;
    ws.getCell('A2').fill = FILL_SUBHEADER;
    ws.getCell('A2').alignment = { vertical: 'middle', horizontal: 'left' };
    ws.getCell('A2').border = BORDER_THIN;
    ws.getRow(2).height = 20;
  };

  initBanner(wsM, 'SQ. M.');
  initBanner(wsF, 'SQ. FT.');

  // Table 1: Area Statement (Rows 4..20 on Area (SQ M))
  // Exact mapping:
  // R4: Column headers
  // R5: 1. Area Of Plot
  // R6: 2. As Per City Survey Record
  // R7: 3. As per site
  // R8: 4. Deductions For Proposed D.P.
  // R9: A. Plotable area (=E5-E8)
  // R10: B. Basic Permissible FSI
  // R11: C. Paid FSI
  // R12: D1. Regular TDR
  // R13: D2. Slum TDR
  // R14: D. Total TDR (=E12+E13)
  // R15: E. Primary FSI / Total Builtup Area (=E10+E11+E14)
  // R16: F. TOTAL FSI Ratio (=E15/E9)
  // R17: G1. Ancillary - Comm. = 80%
  // R18: G2. Ancillary - Residential = 60%
  // R19: H. Total P-Line Area (G+E) (=E15+E17+E18)
  const populateTable1Headers = (ws, unitTxt) => {
    ws.getCell('A4').value = 'Sr. No.';
    ws.getCell('B4').value = 'Particulars';
    ws.getCell('C4').value = 'Allocation / Notes';
    ws.getCell('D4').value = 'Perm. Factor';
    ws.getCell('E4').value = `Permissible (${unitTxt})`;
    ws.getCell('F4').value = `Proposed (${unitTxt})`;
    ws.getCell('G4').value = 'Prop. Factor';
    styleRowCells(ws, 4, 1, 7, {
      font: FONT_TH,
      fill: FILL_SUBHEADER,
      border: BORDER_THIN,
      align: { 1: { horizontal: 'center' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 6: { horizontal: 'right' }, 7: { horizontal: 'right' } }
    });
    ws.getRow(4).height = 20;
  };

  populateTable1Headers(wsM, 'Sq. Mtr.');
  populateTable1Headers(wsF, 'Sq. Ft.');

  const plotArea = parseNum(statement.plot_area_sqm, 0);
  const surveyArea = parseNum(statement.city_survey_area_sqm, 0);
  const siteArea = parseNum(statement.site_area_sqm, 0);
  const dpDed = parseNum(statement.dp_deductions_sqm, 0);
  const basicFactor = parseNum(statement.basic_fsi_factor, 1.1);
  const maxPaidFactor = parseNum(statement.paid_fsi_factor, 0.5);
  const propPaidFactor = parseNum(areaMetrics.effectiveProposedPaidFsiFactor, 0);
  const permRegFactor = parseNum(areaMetrics.eligibleRegularTdrFactor ?? areaMetrics.regularTdrFactor, 0);
  const permSlumFactor = parseNum(areaMetrics.eligibleSlumTdrFactor ?? areaMetrics.slumTdrFactor, 0);
  const underlyingTotalTdr = parseNum(areaMetrics.totalTdrFactor, 0);
  const underlyingRegTdr = parseNum(areaMetrics.regularTdrFactor, 0);
  const underlyingSlumTdr = parseNum(areaMetrics.slumTdrFactor, 0);
  const propRegFactor = parseNum(areaMetrics.effectiveProposedRegularTdrFactor, 0);
  const propSlumFactor = parseNum(areaMetrics.effectiveProposedSlumTdrFactor, 0);
  const commShare = parseNum(areaMetrics.primaryFsiCommercialPct, 0) / 100;
  const resShare = parseNum(areaMetrics.primaryFsiResidentialPct, 100) / 100;
  const commAncPct = parseNum(areaMetrics.commAncillaryPct, 0.8);
  const resAncPct = parseNum(areaMetrics.resAncillaryPct, 0.6);

  const areaRowsSpec = [
    { r: 5, sr: '1', part: 'Area Of Plot', note: 'Gross Plot Area', perm: plotArea, prop: '-' },
    { r: 6, sr: '2', part: 'As Per City Survey Record', note: 'Independent PR record', perm: surveyArea, prop: '-' },
    { r: 7, sr: '3', part: 'As per site', note: 'Actual measured at site', perm: siteArea, prop: '-' },
    { r: 8, sr: '4', part: 'Deductions For Proposed D.P.', note: 'Road / DP deduction', perm: dpDed, prop: '-' },
    { r: 9, sr: 'A', part: 'Plotable area', note: 'Plot Area - D.P. Deductions', permFormula: 'E5-E8', propFormula: 'E9', bold: true, fill: FILL_SUBHEADER, valPerm: areaMetrics.plotableAreaSqm, valProp: areaMetrics.plotableAreaSqm },
    { r: 10, sr: 'B', part: 'Basic Permissible FSI', note: `${basicFactor.toFixed(2)} of Plotable`, permFactor: basicFactor, propFactor: basicFactor, permFormula: 'E9*D10', propFormula: 'F9*G10', valPerm: areaMetrics.permissibleFsiSqm, valProp: areaMetrics.proposedBasicFsiSqm },
    { r: 11, sr: 'C', part: 'Paid FSI', note: `Max ${maxPaidFactor.toFixed(3)} / Auto ${parseNum(areaMetrics.suggestedPaidFsiFactor, 0).toFixed(3)} / Prop ${propPaidFactor.toFixed(3)}`, permFactor: maxPaidFactor, propFactor: propPaidFactor, permFormula: 'E9*D11', propFormula: 'F9*G11', valPerm: areaMetrics.permissiblePaidFsiSqm, valProp: areaMetrics.proposedPaidFsiSqm },
    { r: 12, sr: 'D1', part: 'Regular TDR', note: areaMetrics.isGunthewari ? `Gunthewari Regular TDR (25% of Total = ${permRegFactor.toFixed(3)})` : `Regular TDR share (${underlyingRegTdr.toFixed(3)})`, permFactor: permRegFactor, propFactor: propRegFactor, permFormula: 'E9*D12', propFormula: 'F9*G12', valPerm: areaMetrics.permissibleRegularTdrSqm, valProp: areaMetrics.regularTdrSqm },
    { r: 13, sr: 'D2', part: 'Slum TDR', note: areaMetrics.isGunthewari ? `Gunthewari Slum TDR (25% of Total = ${permSlumFactor.toFixed(3)})` : `Remaining balance (${underlyingSlumTdr.toFixed(3)})`, permFactor: permSlumFactor, propFactor: propSlumFactor, permFormula: 'E9*D13', propFormula: 'F9*G13', valPerm: areaMetrics.permissibleSlumTdrSqm, valProp: areaMetrics.slumTdrSqm },
    { r: 14, sr: 'D', part: 'Total / Eligible TDR (D1 + D2)', note: `Road Total ${underlyingTotalTdr.toFixed(3)} | Rem Eligible ${(parseNum(areaMetrics.remainingTdrFactor, 0)).toFixed(3)}`, permFactorFormula: 'D12+D13', propFactorFormula: 'G12+G13', valFactorPerm: permRegFactor + permSlumFactor, valFactorProp: propRegFactor + propSlumFactor, permFormula: 'E12+E13', propFormula: 'F12+F13', bold: true, valPerm: areaMetrics.permissibleTdrSqm, valProp: areaMetrics.proposedTdrSqm },
    { r: 15, sr: 'E', part: 'Primary FSI / Total Builtup Area (B+C+D)', note: 'Base + Paid + Consumed TDR', permFormula: 'E10+E11+E14', propFormula: 'F10+F11+F14', bold: true, fill: FILL_SUBHEADER, valPerm: areaMetrics.permissibleTotalBuiltupSqm, valProp: areaMetrics.proposedTotalBuiltupSqm },
    { r: 16, sr: 'F', part: 'TOTAL FSI Ratio', note: 'Dimensionless FSI ratio', isRatio: true, permFormula: 'IF(E9>0,E15/E9,0)', propFormula: 'IF(F9>0,F15/F9,0)', valPerm: areaMetrics.permissibleTotalFsi, valProp: areaMetrics.proposedTotalFsi },
    { r: 17, sr: 'G1', part: `ANCILLARY — Comm. (${Math.round(commAncPct * 100)}%)`, note: `Primary Alloc: ${(commShare * 100).toFixed(1)}%${areaMetrics.isProposedCommAncillaryEdited ? ' (Edited)' : ''}`, permFactor: commShare, propFactor: commShare, permFormula: `E15*D17*${commAncPct}`, ...(areaMetrics.isProposedCommAncillaryEdited ? { prop: parseNum(areaMetrics.table1ProposedCommAncSqm ?? areaMetrics.proposedCommercialAncillarySqm, 0), propIsNum: true } : { propFormula: `F15*G17*${commAncPct}` }), valPerm: areaMetrics.permissibleCommercialAncillarySqm, valProp: areaMetrics.table1ProposedCommAncSqm ?? areaMetrics.proposedCommercialAncillarySqm },
    { r: 18, sr: 'G2', part: `ANCILLARY — Residential (${Math.round(resAncPct * 100)}%)`, note: `Primary Alloc: ${(resShare * 100).toFixed(1)}%${areaMetrics.isProposedResAncillaryEdited ? ' (Edited)' : ''}`, permFactor: resShare, propFactor: resShare, permFormula: `E15*D18*${resAncPct}`, ...(areaMetrics.isProposedResAncillaryEdited ? { prop: parseNum(areaMetrics.table1ProposedResAncSqm ?? areaMetrics.proposedResidentialAncillarySqm, 0), propIsNum: true } : { propFormula: `F15*G18*${resAncPct}` }), valPerm: areaMetrics.permissibleResidentialAncillarySqm, valProp: areaMetrics.table1ProposedResAncSqm ?? areaMetrics.proposedResidentialAncillarySqm },
    { r: 19, sr: 'H', part: 'Total P-Line Area (E + G1 + G2)', note: areaMetrics.isProposedPlineOverridden ? 'Manual Total P-Line Override' : 'Permissible vs Proposed Potential', permFormula: 'E15+E17+E18', ...(areaMetrics.isProposedPlineOverridden ? { prop: parseNum(areaMetrics.effectiveProposedPlineSqm, 0), propIsNum: true } : { propFormula: 'F15+F17+F18' }), bold: true, fill: FILL_GREEN, border: BORDER_TOTAL, valPerm: areaMetrics.permissiblePlineTotalSqm, valProp: areaMetrics.isProposedPlineOverridden ? areaMetrics.effectiveProposedPlineSqm : (areaMetrics.table1ProposedPlineTotalSqm ?? areaMetrics.proposedPlineTotalSqm ?? areaMetrics.effectiveProposedPlineSqm ?? 0) }
  ];

  for (const rowSpec of areaRowsSpec) {
    const r = rowSpec.r;
    const mRow = wsM.getRow(r);
    const fRow = wsF.getRow(r);
    mRow.height = 18;
    fRow.height = 18;

    mRow.getCell(1).value = rowSpec.sr;
    mRow.getCell(2).value = rowSpec.part;
    mRow.getCell(3).value = rowSpec.note;
    fRow.getCell(1).value = rowSpec.sr;
    fRow.getCell(2).value = rowSpec.part;
    fRow.getCell(3).value = rowSpec.note;

    if (rowSpec.permFactorFormula) {
      mRow.getCell(4).value = { formula: rowSpec.permFactorFormula, result: roundVal(rowSpec.valFactorPerm) };
      fRow.getCell(4).value = { formula: `'Area (SQ M)'!D${r}`, result: roundVal(rowSpec.valFactorPerm) };
    } else if (rowSpec.permFactor !== undefined) {
      mRow.getCell(4).value = rowSpec.permFactor;
      fRow.getCell(4).value = { formula: `'Area (SQ M)'!D${r}`, result: rowSpec.permFactor };
    }
    mRow.getCell(4).numFmt = FMT_FACTOR;
    fRow.getCell(4).numFmt = FMT_FACTOR;

    if (rowSpec.propFactorFormula) {
      mRow.getCell(7).value = { formula: rowSpec.propFactorFormula, result: roundVal(rowSpec.valFactorProp) };
      fRow.getCell(7).value = { formula: `'Area (SQ M)'!G${r}`, result: roundVal(rowSpec.valFactorProp) };
    } else if (rowSpec.propFactor !== undefined) {
      mRow.getCell(7).value = rowSpec.propFactor;
      fRow.getCell(7).value = { formula: `'Area (SQ M)'!G${r}`, result: rowSpec.propFactor };
    }
    mRow.getCell(7).numFmt = FMT_FACTOR;
    fRow.getCell(7).numFmt = FMT_FACTOR;

    // Permissible Column (E)
    if (rowSpec.permFormula) {
      mRow.getCell(5).value = { formula: rowSpec.permFormula, result: Number(rowSpec.valPerm || 0) };
      if (rowSpec.isRatio) {
        // Dimensionless ratio — copy directly without multiplying by 10.7639104167!
        fRow.getCell(5).value = { formula: `'Area (SQ M)'!E${r}`, result: Number(rowSpec.valPerm || 0) };
      } else {
        fRow.getCell(5).value = { formula: `'Area (SQ M)'!E${r}*${SQM_TO_SQFT}`, result: Number(rowSpec.valPerm || 0) * SQM_TO_SQFT };
      }
    } else {
      mRow.getCell(5).value = rowSpec.perm;
      fRow.getCell(5).value = { formula: `'Area (SQ M)'!E${r}*${SQM_TO_SQFT}`, result: Number(rowSpec.perm || 0) * SQM_TO_SQFT };
    }
    mRow.getCell(5).numFmt = FMT_AREA3;
    fRow.getCell(5).numFmt = FMT_AREA3;

    // Proposed Column (F)
    if (rowSpec.propFormula) {
      mRow.getCell(6).value = { formula: rowSpec.propFormula, result: Number(rowSpec.valProp || 0) };
      if (rowSpec.isRatio) {
        fRow.getCell(6).value = { formula: `'Area (SQ M)'!F${r}`, result: Number(rowSpec.valProp || 0) };
      } else {
        fRow.getCell(6).value = { formula: `'Area (SQ M)'!F${r}*${SQM_TO_SQFT}`, result: Number(rowSpec.valProp || 0) * SQM_TO_SQFT };
      }
    } else if (rowSpec.propIsNum) {
      mRow.getCell(6).value = Number(rowSpec.prop || 0);
      fRow.getCell(6).value = { formula: `'Area (SQ M)'!F${r}*${SQM_TO_SQFT}`, result: Number(rowSpec.prop || 0) * SQM_TO_SQFT };
    } else {
      mRow.getCell(6).value = rowSpec.prop;
      fRow.getCell(6).value = rowSpec.prop;
    }
    if (rowSpec.propFormula || rowSpec.propIsNum) {
      mRow.getCell(6).numFmt = FMT_AREA3;
      fRow.getCell(6).numFmt = FMT_AREA3;
    }

    const rowStyle = {
      font: rowSpec.bold ? FONT_TD_BOLD : FONT_TD,
      fill: rowSpec.fill || null,
      border: rowSpec.border || BORDER_THIN,
      align: { 1: { horizontal: 'center' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 6: { horizontal: 'right' }, 7: { horizontal: 'right' } }
    };
    styleRowCells(wsM, r, 1, 7, rowStyle);
    styleRowCells(wsF, r, 1, 7, rowStyle);
  }

  // Table 2: Floor-wise Proposed P-Line Area Statement (Approved 6-Column Unit Structure starting at Row 21)
  const buildFloorHeader = (ws, unitTxt) => {
    ws.mergeCells('A21:G21');
    ws.getCell('A21').value = `PROPOSED P-LINE AREA STATEMENT (${unitTxt})`;
    ws.getCell('A21').font = FONT_SUBTITLE;
    ws.getCell('A21').fill = FILL_ACCENT;
    ws.getCell('A21').border = BORDER_THIN;
    ws.getRow(21).height = 20;

    const hRow = ws.getRow(22);
    hRow.height = 22;
    ws.mergeCells('A22:B22');
    hRow.getCell(1).value = '1. Floor';
    hRow.getCell(3).value = '2. Height (m)';
    hRow.getCell(4).value = `3. P-Line Area (${unitTxt})`;
    hRow.getCell(5).value = `4. Lobby Area (${unitTxt})`;
    hRow.getCell(6).value = '5. No. of Units';
    hRow.getCell(7).value = `6. Built-up for Sale (1 Unit) (${unitTxt})`;
    styleRowCells(ws, 22, 1, 7, {
      font: FONT_TH,
      fill: FILL_SUBHEADER,
      border: BORDER_THIN,
      align: { 1: { horizontal: 'left' }, 3: { horizontal: 'center' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 6: { horizontal: 'center' }, 7: { horizontal: 'right' } }
    });
  };

  buildFloorHeader(wsM, 'Sq. Mtr.');
  buildFloorHeader(wsF, 'Sq. Ft.');

  const startFloorRow = 23;
  const heightContributingRows = [];
  const floorRowById = {};
  const lobbyRatio = parseNum(areaMetrics.lobbyAreaPct, 15) / 100;

  floors.forEach((fl, idx) => {
    const r = startFloorRow + idx;
    if (fl.id !== undefined && fl.id !== null) floorRowById[Number(fl.id)] = r;
    const isHabitable = !isParkingOnlyFloor(fl) && fl.floor_type !== 'terrace' && fl.floor_type !== 'service';
    const contributesToHeight = fl.contributes_to_height !== false;
    if (contributesToHeight) heightContributingRows.push(r);

    const height = parseNum(fl.height_meters, 0);
    const pline = isHabitable ? parseNum(fl.pline_area_sqm, 0) : 0;
    const lobby = isHabitable ? parseNum(fl.lobby_area_sqm, 0) : 0;
    const units = isHabitable ? parseInt(parseNum(fl.no_of_units, 0), 10) : 0;
    const sale = isHabitable ? (pline - lobby) : 0;
    const areaPerUnitSqm = (isHabitable && units > 0) ? (sale / units) : null;

    const mRow = wsM.getRow(r);
    const fRow = wsF.getRow(r);
    mRow.height = 18;
    fRow.height = 18;

    wsM.mergeCells(`A${r}:B${r}`);
    wsF.mergeCells(`A${r}:B${r}`);

    mRow.getCell(1).value = fl.floor_name;
    mRow.getCell(3).value = contributesToHeight ? height : 0;
    mRow.getCell(4).value = pline;
    mRow.getCell(5).value = isHabitable && !fl.is_lobby_overridden ? { formula: `D${r}*${lobbyRatio}`, result: lobby } : lobby;
    mRow.getCell(6).value = units;
    mRow.getCell(7).value = isHabitable
      ? { formula: `IF(F${r}>0,(D${r}-E${r})/F${r},"—")`, result: areaPerUnitSqm !== null ? areaPerUnitSqm : '—' }
      : '—';

    // Area (SQ FT) links cleanly to Area (SQ M) (Units stay unitless integer, Per-Unit converts via SQM_TO_SQFT)
    fRow.getCell(1).value = { formula: `'Area (SQ M)'!A${r}`, result: fl.floor_name };
    fRow.getCell(3).value = { formula: `'Area (SQ M)'!C${r}`, result: contributesToHeight ? height : 0 };
    fRow.getCell(4).value = { formula: `'Area (SQ M)'!D${r}*${SQM_TO_SQFT}`, result: pline * SQM_TO_SQFT };
    fRow.getCell(5).value = { formula: `'Area (SQ M)'!E${r}*${SQM_TO_SQFT}`, result: lobby * SQM_TO_SQFT };
    fRow.getCell(6).value = { formula: `'Area (SQ M)'!F${r}`, result: units };
    fRow.getCell(7).value = isHabitable
      ? { formula: `IF(F${r}>0,(D${r}-E${r})/F${r},"—")`, result: areaPerUnitSqm !== null ? areaPerUnitSqm * SQM_TO_SQFT : '—' }
      : '—';

    for (const rowObj of [mRow, fRow]) {
      rowObj.getCell(3).numFmt = FMT_AREA2;
      rowObj.getCell(4).numFmt = FMT_AREA2;
      rowObj.getCell(5).numFmt = FMT_AREA2;
      rowObj.getCell(6).numFmt = FMT_INT;
      rowObj.getCell(7).numFmt = FMT_AREA3;
    }

    const flAlign = { 1: { horizontal: 'left' }, 3: { horizontal: 'center' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 6: { horizontal: 'center' }, 7: { horizontal: 'right' } };
    styleRowCells(wsM, r, 1, 7, { font: FONT_TD, border: BORDER_THIN, align: flAlign });
    styleRowCells(wsF, r, 1, 7, { font: FONT_TD, border: BORDER_THIN, align: flAlign });
  });

  const endFloorRow = floors.length > 0 ? startFloorRow + floors.length - 1 : startFloorRow;
  const totalRowNum = endFloorRow + 1;
  const heightFormulaExpr = heightContributingRows.length > 0
    ? heightContributingRows.map((rn) => `C${rn}`).join('+')
    : '0';

  const populateFloorTotal = (ws, isSqftSheet) => {
    const tRow = ws.getRow(totalRowNum);
    tRow.height = 20;
    ws.mergeCells(`A${totalRowNum}:B${totalRowNum}`);
    tRow.getCell(1).value = 'TOTAL / WEIGHTED AVG (COL 6)';
    const sumCols = floors.length > 0 ? (c) => `SUM(${c}${startFloorRow}:${c}${endFloorRow})` : () => '0';
    const mult = isSqftSheet ? SQM_TO_SQFT : 1;
    tRow.getCell(3).value = { formula: heightFormulaExpr, result: areaMetrics.totalHeightMeters || 0 };
    tRow.getCell(4).value = { formula: sumCols('D'), result: (areaMetrics.totalProposedPlineSqm || 0) * mult };
    tRow.getCell(5).value = { formula: sumCols('E'), result: (areaMetrics.totalLobbyAreaSqm || 0) * mult };
    tRow.getCell(6).value = { formula: sumCols('F'), result: areaMetrics.totalUnitsCount || 0 };
    const avgRes = areaMetrics.weightedAverageAreaPerUnitRaw !== null && areaMetrics.weightedAverageAreaPerUnitRaw !== undefined
      ? areaMetrics.weightedAverageAreaPerUnitRaw * mult
      : '—';
    tRow.getCell(7).value = { formula: `IF(F${totalRowNum}>0,(D${totalRowNum}-E${totalRowNum})/F${totalRowNum},"—")`, result: avgRes };

    tRow.getCell(3).numFmt = FMT_AREA2;
    tRow.getCell(4).numFmt = FMT_AREA2;
    tRow.getCell(5).numFmt = FMT_AREA2;
    tRow.getCell(6).numFmt = FMT_INT;
    tRow.getCell(7).numFmt = '"Avg: "#,##0.000';

    styleRowCells(ws, totalRowNum, 1, 7, {
      font: FONT_TD_BOLD,
      fill: FILL_SUBHEADER,
      border: BORDER_TOTAL,
      align: { 1: { horizontal: 'left' }, 3: { horizontal: 'center' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 6: { horizontal: 'center' }, 7: { horizontal: 'right' } }
    });

    const saleRow = ws.getRow(totalRowNum + 1);
    saleRow.getCell(1).value = 'Total Saleable Area (P-Line − Lobby)';
    ws.mergeCells(`A${totalRowNum + 1}:C${totalRowNum + 1}`);
    saleRow.getCell(4).value = { formula: `D${totalRowNum}-E${totalRowNum}`, result: (areaMetrics.totalBuiltupForSaleSqm || 0) * mult };
    saleRow.getCell(4).numFmt = FMT_AREA2;
    styleRowCells(ws, totalRowNum + 1, 1, 4, { font: FONT_TD_BOLD, border: BORDER_THIN, align: { 4: { horizontal: 'right' } } });

    const balRow = ws.getRow(totalRowNum + 2);
    balRow.getCell(1).value = 'Area Balance (Permissible P-Line − Floor Proposed Sum)';
    ws.mergeCells(`A${totalRowNum + 2}:C${totalRowNum + 2}`);
    balRow.getCell(4).value = { formula: `E19-D${totalRowNum}`, result: ((areaMetrics.permissiblePlineTotalSqm || 0) - (areaMetrics.totalProposedPlineSqm || 0)) * mult };
    balRow.getCell(4).numFmt = FMT_AREA2;
    styleRowCells(ws, totalRowNum + 2, 1, 4, { font: FONT_TD_BOLD, border: BORDER_THIN, align: { 4: { horizontal: 'right' } } });

    const marRow = ws.getRow(totalRowNum + 3);
    marRow.getCell(1).value = 'Margin Required (Height H / 5)';
    ws.mergeCells(`A${totalRowNum + 3}:B${totalRowNum + 3}`);
    marRow.getCell(3).value = { formula: `C${totalRowNum}/5`, result: areaMetrics.marginHBy5Meters || 0 };
    marRow.getCell(3).numFmt = FMT_AREA2;
    styleRowCells(ws, totalRowNum + 3, 1, 3, { font: FONT_TD_BOLD, border: BORDER_THIN, align: { 3: { horizontal: 'center' } } });
  };

  populateFloorTotal(wsM, false);
  populateFloorTotal(wsF, true);

  wsM.pageSetup.printArea = `A1:G${totalRowNum + 3}`;
  wsF.pageSetup.printArea = `A1:G${totalRowNum + 3}`;

  return { floorTotalRowNum: totalRowNum, floorRowById };
}

/**
 * Populate 'FINANCIAL VIABILITY' worksheet strictly matching original Excel hierarchy with live formulas.
 */
function buildFinancialSheet(wb, data, areaMeta, reportModel = null) {
  const { project = {}, statement = {}, floors = [], financial = {}, statutoryCharges = [], salableUnits = [], areaMetrics = {}, financialMetrics = {} } = data;
  const ws = wb.addWorksheet('FINANCIAL VIABILITY', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:6' }
  });

  const colWidths = [8, 38, 16, 14, 15, 16, 14, 16, 18];
  colWidths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  ws.mergeCells('A1:I1');
  ws.getCell('A1').value = `FINANCIAL VIABILITY — ${project.name || 'DS16 Project'}`;
  ws.getCell('A1').font = FONT_TITLE;
  ws.getCell('A1').fill = FILL_HEADER;
  ws.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  ws.getRow(1).height = 24;

  // Row 3..6: Top Area Overview Strip linked directly to 'Area (SQ M)'
  const ovHdr = ws.getRow(3);
  ovHdr.values = ['PLOT AREA', 'BASIC FSI', 'PREMIUM FSI', 'TDR', 'TOTAL POTENTIAL', 'Comm. Anc (80%)', 'Res. Anc (60%)', 'P-LINE', 'UNIT'];
  styleRowCells(ws, 3, 1, 9, { font: FONT_TH, fill: FILL_SUBHEADER, border: BORDER_THIN, align: { 1: { horizontal: 'right' }, 2: { horizontal: 'right' }, 3: { horizontal: 'right' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 6: { horizontal: 'right' }, 7: { horizontal: 'right' }, 8: { horizontal: 'right' }, 9: { horizontal: 'center' } } });

  const factorRow = ws.getRow(4);
  const fBasic = parseNum(statement.basic_fsi_factor, 1.1);
  const fPaid = parseNum(statement.paid_fsi_factor, 0.5);
  const fTdr = parseNum(areaMetrics.eligibleTdrFactor ?? areaMetrics.totalTdrFactor, 0);
  factorRow.getCell(1).value = { formula: "'Area (SQ M)'!E9", result: areaMetrics.plotableAreaSqm || 0 };
  factorRow.getCell(2).value = { formula: "'Area (SQ M)'!D10", result: fBasic };
  factorRow.getCell(3).value = { formula: "'Area (SQ M)'!D11", result: fPaid };
  factorRow.getCell(4).value = { formula: "'Area (SQ M)'!D14", result: fTdr };
  factorRow.getCell(5).value = { formula: 'B4+C4+D4', result: roundVal(fBasic + fPaid + fTdr) };
  factorRow.getCell(6).value = parseNum(areaMetrics.commAncillaryPct, 0.8);
  factorRow.getCell(7).value = parseNum(areaMetrics.resAncillaryPct, 0.6);
  factorRow.getCell(8).value = 'Factor/Sqm';
  factorRow.getCell(9).value = 'Factors';
  [1].forEach((c) => { factorRow.getCell(c).numFmt = FMT_AREA2; });
  [2, 3, 4, 5, 6, 7].forEach((c) => { factorRow.getCell(c).numFmt = FMT_FACTOR; });
  styleRowCells(ws, 4, 1, 9, { font: FONT_TD_BOLD, border: BORDER_THIN });

  const permOv = ws.getRow(5);
  permOv.getCell(1).value = 'PERMISSIBLE';
  permOv.getCell(2).value = { formula: "'Area (SQ M)'!E10", result: areaMetrics.permissibleFsiSqm || 0 };
  permOv.getCell(3).value = { formula: "'Area (SQ M)'!E11", result: areaMetrics.permissiblePaidFsiSqm || 0 };
  permOv.getCell(4).value = { formula: "'Area (SQ M)'!E14", result: areaMetrics.permissibleTdrSqm || 0 };
  permOv.getCell(5).value = { formula: "'Area (SQ M)'!E15", result: areaMetrics.permissibleTotalBuiltupSqm || 0 };
  permOv.getCell(6).value = { formula: "'Area (SQ M)'!E17", result: areaMetrics.permissibleCommercialAncillarySqm || 0 };
  permOv.getCell(7).value = { formula: "'Area (SQ M)'!E18", result: areaMetrics.permissibleResidentialAncillarySqm || 0 };
  permOv.getCell(8).value = { formula: "'Area (SQ M)'!E19", result: areaMetrics.permissiblePlineTotalSqm || 0 };
  permOv.getCell(9).value = 'Sq. Mtr.';
  [2, 3, 4, 5, 6, 7, 8].forEach((c) => { permOv.getCell(c).numFmt = FMT_AREA2; });
  styleRowCells(ws, 5, 1, 9, { font: FONT_TD, border: BORDER_THIN });

  const floorTotalRow = areaMeta.floorTotalRowNum;
  const hasHabitableFloors = (areaMetrics.applicableHabitableFloorsCount || 0) > 0 && floors.length > 0;
  const effPlineCellRef = (areaMetrics.isProposedPlineOverridden || !hasHabitableFloors)
    ? "'Area (SQ M)'!F19"
    : `'Area (SQ M)'!D${floorTotalRow}`;
  const effPlineVal = areaMetrics.totalProposedPlineSqm > 0
    ? areaMetrics.totalProposedPlineSqm
    : (areaMetrics.effectiveProposedPlineSqm || areaMetrics.calculatedProposedPlineSqm || 0);

  const propOv = ws.getRow(6);
  propOv.getCell(1).value = 'PROPOSED';
  propOv.getCell(2).value = { formula: "'Area (SQ M)'!F10", result: areaMetrics.proposedBasicFsiSqm || 0 };
  propOv.getCell(3).value = { formula: "'Area (SQ M)'!F11", result: areaMetrics.proposedPaidFsiSqm || 0 };
  propOv.getCell(4).value = { formula: "'Area (SQ M)'!F14", result: areaMetrics.proposedTdrSqm || 0 };
  propOv.getCell(5).value = { formula: "'Area (SQ M)'!F15", result: areaMetrics.proposedTotalBuiltupSqm || 0 };
  propOv.getCell(6).value = { formula: "'Area (SQ M)'!F17", result: areaMetrics.table1ProposedCommAncSqm ?? areaMetrics.proposedCommercialAncillarySqm ?? 0 };
  propOv.getCell(7).value = { formula: "'Area (SQ M)'!F18", result: areaMetrics.table1ProposedResAncSqm ?? areaMetrics.proposedResidentialAncillarySqm ?? 0 };
  propOv.getCell(8).value = { formula: effPlineCellRef, result: effPlineVal };
  propOv.getCell(9).value = 'Sq. Mtr.';
  [2, 3, 4, 5, 6, 7, 8].forEach((c) => { propOv.getCell(c).numFmt = FMT_AREA2; });
  styleRowCells(ws, 6, 1, 9, { font: FONT_TD_BOLD, fill: FILL_ACCENT, border: BORDER_THIN });

  // Row 8..10: Cost Norms & Ready Reckoner Rate
  const costARate = parseNum(financial.estimated_cost_a_rate, financialMetrics.estimatedCostARate ?? 15000);
  const costBRate = parseNum(financial.estimated_cost_b_rate, financialMetrics.estimatedCostBRate ?? 26620);
  const rrRate = parseNum(financial.rr_rate_per_sqm, 0);

  const rCostA = ws.getRow(8);
  rCostA.getCell(2).value = 'ESTIMATED COST-A';
  rCostA.getCell(3).value = costARate;
  rCostA.getCell(4).value = { formula: 'H6', result: effPlineVal };
  rCostA.getCell(5).value = { formula: 'C8*D8', result: financialMetrics.estimatedCostA || 0 };
  rCostA.getCell(3).numFmt = FMT_INR;
  rCostA.getCell(4).numFmt = FMT_AREA2;
  rCostA.getCell(5).numFmt = FMT_INR;
  styleRowCells(ws, 8, 2, 5, { font: FONT_TD, border: BORDER_THIN });

  const rCostB = ws.getRow(9);
  rCostB.getCell(2).value = 'ESTIMATED COST-B';
  rCostB.getCell(3).value = costBRate;
  rCostB.getCell(4).value = { formula: 'H6', result: effPlineVal };
  rCostB.getCell(5).value = { formula: 'C9*D9', result: financialMetrics.estimatedCostB || 0 };
  rCostB.getCell(3).numFmt = FMT_INR;
  rCostB.getCell(4).numFmt = FMT_AREA2;
  rCostB.getCell(5).numFmt = FMT_INR;
  styleRowCells(ws, 9, 2, 5, { font: FONT_TD, border: BORDER_THIN });

  const rRr = ws.getRow(10);
  rRr.getCell(2).value = 'RR RATES RS';
  rRr.getCell(3).value = rrRate;
  rRr.getCell(3).numFmt = FMT_INR;
  styleRowCells(ws, 10, 2, 5, { font: FONT_TD_BOLD, fill: FILL_SUBHEADER, border: BORDER_THIN });

  // Section A: Statutory Charges Table (Row 12 header)
  const statHdr = ws.getRow(12);
  statHdr.values = ['Sr. No.', 'PARTICULARS', 'BASIS / AREA', 'RATE / %', 'CALCULATED (Rs.)', 'STATUS / NOTE', '', '', 'FINAL AMOUNT (Rs.)'];
  ws.mergeCells('F12:H12');
  styleRowCells(ws, 12, 1, 9, { font: FONT_TH, fill: FILL_SUBHEADER, border: BORDER_THIN, align: { 1: { horizontal: 'center' }, 3: { horizontal: 'right' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 9: { horizontal: 'right' } } });

  const visibleStat = (statutoryCharges || []).filter((s) => !s.is_deleted);
  let currRow = 13;
  const statStartRow = currRow;
  const rowIndexByCode = {};
  visibleStat.forEach((sc, idx) => {
    rowIndexByCode[sc.charge_code] = statStartRow + idx;
  });

  visibleStat.forEach((sc, idx) => {
    const row = ws.getRow(currRow);
    const isEnabled = sc.is_enabled !== false;
    const effAmt = parseNum(sc.effective_amount, 0);
    const calcAmt = sc.calculated_amount !== null && sc.calculated_amount !== undefined ? parseNum(sc.calculated_amount, 0) : null;

    row.getCell(1).value = idx + 1;
    row.getCell(2).value = sc.charge_name;
    ws.mergeCells(`F${currRow}:H${currRow}`);
    row.getCell(6).value = !isEnabled
      ? 'Disabled'
      : sc.is_manual
        ? 'Manual Admin Input'
        : sc.has_override
          ? 'Admin Overridden'
          : 'Auto Calculated';

    // Basis & Rate & Formulas
    const rrPctVal = sc.rr_percentage !== null && sc.rr_percentage !== undefined ? Number(sc.rr_percentage) / 100 : null;
    if (sc.charge_code === 'PLAN_REGISTRATION') {
      row.getCell(3).value = { formula: 'H6', result: effPlineVal };
      row.getCell(4).value = 5.90;
      row.getCell(5).value = { formula: `C${currRow}*D${currRow}`, result: calcAmt };
    } else if (sc.charge_code === 'SECURITY_DEPOSIT') {
      row.getCell(3).value = { formula: 'E8', result: financialMetrics.estimatedCostA || 0 };
      row.getCell(4).value = 0.01;
      row.getCell(4).numFmt = FMT_PCT;
      row.getCell(5).value = { formula: `IF(C${currRow}>0,MIN(C${currRow}*D${currRow},75000),0)`, result: calcAmt };
    } else if (sc.charge_code === 'STACKING_CHARGES') {
      row.getCell(3).value = { formula: 'E8', result: financialMetrics.estimatedCostA || 0 };
      row.getCell(4).value = 0.005;
      row.getCell(4).numFmt = FMT_PCT;
      row.getCell(5).value = { formula: `IF(C${currRow}>0,MIN(C${currRow}*D${currRow},50000),0)`, result: calcAmt };
    } else if (sc.charge_code === 'ANCILLARY_CHARGES') {
      const table1AncSum = parseNum(areaMetrics.table1ProposedCommAncSqm, 0) + parseNum(areaMetrics.table1ProposedResAncSqm, 0);
      const ancMatchesTable1 = Math.abs(parseNum(areaMetrics.totalProposedAncillarySqm, 0) - table1AncSum) < 0.05;
      row.getCell(3).value = ancMatchesTable1
        ? { formula: 'F6+G6', result: areaMetrics.totalProposedAncillarySqm || 0 }
        : parseNum(areaMetrics.totalProposedAncillarySqm, 0);
      row.getCell(4).value = { formula: `${rrPctVal ?? 0.10}*C10`, result: (rrPctVal ?? 0.10) * rrRate };
      row.getCell(5).value = { formula: `C${currRow}*D${currRow}`, result: calcAmt };
    } else if (sc.charge_code === 'SEWER_CONNECTION') {
      row.getCell(3).value = { formula: 'H6', result: effPlineVal };
      row.getCell(4).value = 2.50;
      row.getCell(5).value = { formula: `C${currRow}*D${currRow}`, result: calcAmt };
    } else if (sc.charge_code === 'DEVELOPMENT_CHARGES') {
      row.getCell(3).value = { formula: 'H6', result: effPlineVal };
      row.getCell(4).value = { formula: `${rrPctVal ?? 0.02}*C10`, result: (rrPctVal ?? 0.02) * rrRate };
      row.getCell(5).value = { formula: `C${currRow}*D${currRow}`, result: calcAmt };
    } else if (sc.charge_code === 'PREMIUM_FSI') {
      row.getCell(3).value = { formula: 'C6', result: areaMetrics.proposedPaidFsiSqm || 0 };
      row.getCell(4).value = { formula: `${rrPctVal ?? 0.40}*C10`, result: (rrPctVal ?? 0.40) * rrRate };
      row.getCell(5).value = { formula: `C${currRow}*D${currRow}`, result: calcAmt };
    } else if (sc.charge_code === 'TREE_PLANTATION') {
      row.getCell(3).value = { formula: 'H6', result: effPlineVal };
      row.getCell(4).value = 500;
      row.getCell(5).value = { formula: `IF(C${currRow}>0,MIN((C${currRow}/74.32)*D${currRow},25000),0)`, result: calcAmt };
    } else if (sc.charge_code === 'HERITAGE_FUND') {
      const devR = rowIndexByCode['DEVELOPMENT_CHARGES'];
      const devCharge = visibleStat.find((x) => x.charge_code === 'DEVELOPMENT_CHARGES');
      const devEff = devCharge && devCharge.is_enabled !== false ? parseNum(devCharge.effective_amount, 0) : 0;
      row.getCell(3).value = devR ? { formula: `I${devR}`, result: devEff } : 0;
      row.getCell(4).value = 0.02;
      row.getCell(4).numFmt = FMT_PCT;
      row.getCell(5).value = { formula: `C${currRow}*D${currRow}`, result: calcAmt };
    } else if (sc.charge_code === 'LABOUR_WELFARE_CESS') {
      row.getCell(3).value = { formula: 'E9', result: financialMetrics.estimatedCostB || 0 };
      row.getCell(4).value = 0.01;
      row.getCell(4).numFmt = FMT_PCT;
      row.getCell(5).value = { formula: `C${currRow}*D${currRow}`, result: calcAmt };
    } else if (sc.charge_code === 'TDR_LOADING_CHARGES') {
      row.getCell(3).value = { formula: 'D6', result: areaMetrics.proposedTdrSqm || 0 };
      row.getCell(4).value = { formula: `${rrPctVal ?? 0.03}*C10`, result: (rrPctVal ?? 0.03) * rrRate };
      row.getCell(5).value = { formula: `C${currRow}*D${currRow}`, result: calcAmt };
    } else if (sc.charge_code === 'AMALGAMATION') {
      row.getCell(3).value = { formula: "'Area (SQ M)'!E5", result: parseNum(areaMetrics.plotAreaSqm, 0) };
      row.getCell(4).value = parseNum(sc.rate_multiplier, 0);
      row.getCell(5).value = { formula: `C${currRow}*D${currRow}`, result: calcAmt };
    } else if (sc.charge_code === 'RAIN_WATER_HARVESTING') {
      row.getCell(3).value = '-';
      row.getCell(4).value = '-';
      row.getCell(5).value = sc.amount !== null && sc.amount !== undefined ? parseNum(sc.amount, 0) : '-';
    } else {
      row.getCell(3).value = '-';
      row.getCell(4).value = '-';
      row.getCell(5).value = calcAmt !== null ? calcAmt : parseNum(sc.amount, 0);
    }

    if (!isEnabled) {
      row.getCell(9).value = 0;
    } else if (sc.has_override || sc.is_manual || sc.is_custom) {
      row.getCell(9).value = effAmt;
    } else {
      row.getCell(9).value = { formula: `E${currRow}`, result: effAmt };
    }

    row.getCell(3).numFmt = FMT_AREA2;
    if (typeof row.getCell(4).numFmt !== 'string' || !row.getCell(4).numFmt.includes('%')) {
      row.getCell(4).numFmt = FMT_INR;
    }
    row.getCell(5).numFmt = FMT_INR;
    row.getCell(9).numFmt = FMT_INR;

    styleRowCells(ws, currRow, 1, 9, { font: FONT_TD, border: BORDER_THIN, align: { 1: { horizontal: 'center' }, 3: { horizontal: 'right' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 9: { horizontal: 'right' } } });
    currRow++;
  });

  const statEndRow = currRow - 1;
  const totalARowNum = currRow++;
  const rTotA = ws.getRow(totalARowNum);
  rTotA.getCell(2).value = 'NMC / DEMAND RS (TOTAL A)';
  rTotA.getCell(8).value = 'A';
  rTotA.getCell(9).value = visibleStat.length > 0
    ? { formula: `SUM(I${statStartRow}:I${statEndRow})`, result: financialMetrics.totalStatutoryDemandA || 0 }
    : 0;
  rTotA.getCell(9).numFmt = FMT_INR;
  styleRowCells(ws, totalARowNum, 1, 9, { font: FONT_TD_BOLD, fill: FILL_SUBHEADER, border: BORDER_TOTAL, align: { 8: { horizontal: 'center' }, 9: { horizontal: 'right' } } });

  // Section B: Cost of TDR
  const tdrRowNum = currRow++;
  const tdrFactor = parseNum(financial.tdr_purchase_factor, 0.55);
  const tdrDet = financialMetrics.costOfTdrB_details || {};
  const rTdr = ws.getRow(tdrRowNum);
  rTdr.getCell(1).value = visibleStat.length + 1;
  rTdr.getCell(2).value = `COST OF TDR (${(tdrFactor * 100).toFixed(0)}% of RR)`;
  rTdr.getCell(3).value = { formula: 'D6', result: areaMetrics.proposedTdrSqm || 0 };
  rTdr.getCell(4).value = { formula: `${tdrFactor}*C10`, result: tdrFactor * rrRate };
  rTdr.getCell(5).value = { formula: `C${tdrRowNum}*D${tdrRowNum}`, result: tdrDet.calculated || 0 };
  ws.mergeCells(`F${tdrRowNum}:G${tdrRowNum}`);
  rTdr.getCell(6).value = tdrDet.has_override ? 'Admin Overridden' : 'TDR RS';
  rTdr.getCell(8).value = 'B';
  rTdr.getCell(9).value = tdrDet.has_override
    ? parseNum(tdrDet.effective, 0)
    : { formula: `E${tdrRowNum}`, result: parseNum(financialMetrics.costOfTdrB, 0) };
  rTdr.getCell(3).numFmt = FMT_AREA2;
  rTdr.getCell(4).numFmt = FMT_INR;
  rTdr.getCell(5).numFmt = FMT_INR;
  rTdr.getCell(9).numFmt = FMT_INR;
  styleRowCells(ws, tdrRowNum, 1, 9, { font: FONT_TD_BOLD, fill: FILL_SUBHEADER, border: BORDER_THIN, align: { 1: { horizontal: 'center' }, 3: { horizontal: 'right' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 8: { horizontal: 'center' }, 9: { horizontal: 'right' } } });

  currRow++; // spacer

  // Section C: Additional Project Expenses (Rows matched cleanly to DB & Excel)
  const addDet = financialMetrics.additionalExpensesDetails || {};
  const consultantsAmt = addDet.consultants_fees ? parseNum(addDet.consultants_fees.effective, 0) : parseNum(financialMetrics.consultantsFees, 0);
  const secCItems = [
    ['MINOR EXPENSES', parseNum(addDet.minor_expenses ?? financial.minor_expenses, 0)],
    ['BPMS - STAFF CHARGES', parseNum(addDet.bpms_staff_charges ?? financial.bpms_staff_charges, 0)],
    ['AIRPORT NOC', parseNum(addDet.airport_noc ?? financial.airport_noc, 0)],
    ['FIRE NOC', parseNum(addDet.fire_noc ?? financial.fire_noc, 0)],
    ['ENTERTAINMENT CHARGES', parseNum(addDet.entertainment_charges ?? financial.entertainment_charges, 0)],
    ['CONSULTANTS FEES (2.5% OF CONST.)', consultantsAmt],
    ['EXTRA STAMP DUTY ON POTENTIAL', parseNum(addDet.extra_stamp_duty ?? financial.extra_stamp_duty, 0)]
  ];
  if (parseNum(addDet.advocate_fees ?? financial.advocate_fees, 0) > 0) {
    secCItems.push(['ADVOCATE FEES', parseNum(addDet.advocate_fees ?? financial.advocate_fees, 0)]);
  }
  const secCStart = currRow;
  for (const [label, amt] of secCItems) {
    const rObj = ws.getRow(currRow);
    rObj.getCell(2).value = label;
    rObj.getCell(9).value = amt;
    rObj.getCell(9).numFmt = FMT_INR;
    styleRowCells(ws, currRow, 1, 9, { font: FONT_TD, border: BORDER_THIN, align: { 9: { horizontal: 'right' } } });
    currRow++;
  }
  const secCEnd = currRow - 1;
  const totalCRowNum = currRow++;
  const rTotC = ws.getRow(totalCRowNum);
  rTotC.getCell(2).value = 'TOTAL ADDITIONAL EXPENSES (C)';
  rTotC.getCell(8).value = 'C';
  rTotC.getCell(9).value = { formula: `SUM(I${secCStart}:I${secCEnd})`, result: financialMetrics.totalExpensesC || 0 };
  rTotC.getCell(9).numFmt = FMT_INR;
  styleRowCells(ws, totalCRowNum, 1, 9, { font: FONT_TD_BOLD, fill: FILL_SUBHEADER, border: BORDER_TOTAL, align: { 8: { horizontal: 'center' }, 9: { horizontal: 'right' } } });

  // Sections D..H + Infra + Interest
  const plotDet = financialMetrics.costOfPlotH_details || {};
  const isPlotInc = financialMetrics.isCostOfPlotIncluded !== false;
  const plotRaw = parseNum(plotDet.raw_amount ?? financial.cost_of_plot, 0);
  const plotArea = parseNum(plotDet.plot_area_sqm ?? areaMetrics.plotAreaSqm, 0);
  const plotRate = parseNum(plotDet.rate_per_sqm ?? financial.cost_of_plot_rate_per_sqm, 0);
  const plotRowNum = currRow++;
  const rPlot = ws.getRow(plotRowNum);
  rPlot.getCell(2).value = isPlotInc ? 'COST OF PLOT' : `COST OF PLOT (Excluded; Saved: ₹${fmtNumPdf(plotRaw)})`;
  rPlot.getCell(3).value = plotArea;
  rPlot.getCell(4).value = plotRate;
  rPlot.getCell(5).value = { formula: `C${plotRowNum}*D${plotRowNum}`, result: plotRaw };
  rPlot.getCell(6).value = isPlotInc ? 'per sq m' : 'Excluded';
  rPlot.getCell(8).value = 'H';
  rPlot.getCell(9).value = isPlotInc ? parseNum(financialMetrics.costOfPlotH, 0) : 0;
  rPlot.getCell(3).numFmt = FMT_AREA2;
  rPlot.getCell(4).numFmt = FMT_INR;
  rPlot.getCell(5).numFmt = FMT_INR;
  rPlot.getCell(9).numFmt = FMT_INR;
  styleRowCells(ws, plotRowNum, 1, 9, { font: FONT_TD, border: BORDER_THIN, align: { 3: { horizontal: 'right' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 8: { horizontal: 'center' }, 9: { horizontal: 'right' } } });

  const constDet = financialMetrics.costOfConstructionD_details || {};
  const constRate = parseNum(financial.cost_of_construction_rate, 0);
  const constRowNum = currRow++;
  const rConst = ws.getRow(constRowNum);
  rConst.getCell(2).value = 'COST OF CONSTRUCTION';
  rConst.getCell(3).value = { formula: 'H6', result: effPlineVal };
  rConst.getCell(4).value = constRate;
  rConst.getCell(5).value = { formula: `C${constRowNum}*D${constRowNum}`, result: constDet.calculated || 0 };
  rConst.getCell(6).value = constDet.has_override ? 'Overridden' : 'per sq m';
  rConst.getCell(8).value = 'D';
  rConst.getCell(9).value = constDet.has_override ? parseNum(constDet.effective, 0) : { formula: `E${constRowNum}`, result: parseNum(financialMetrics.costOfConstructionD, 0) };
  rConst.getCell(3).numFmt = FMT_AREA2;
  rConst.getCell(4).numFmt = FMT_INR;
  rConst.getCell(5).numFmt = FMT_INR;
  rConst.getCell(9).numFmt = FMT_INR;
  styleRowCells(ws, constRowNum, 1, 9, { font: FONT_TD, border: BORDER_THIN, align: { 3: { horizontal: 'right' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 8: { horizontal: 'center' }, 9: { horizontal: 'right' } } });

  const infraDet = financialMetrics.costOfInfrastructure_details || {};
  const infraTwoSlabArea = parseNum(infraDet.single_slab_pline_sqm ?? areaMetrics.singleSlabPlineSqm, 0) * 2;
  const infraRate = parseNum(infraDet.rate_per_sqm ?? financial.infrastructure_rate_per_sqm, 0);
  const infraRowNum = currRow++;
  const rInfra = ws.getRow(infraRowNum);
  rInfra.getCell(2).value = 'COST OF INFRASTRUCTURE CONSTRUCTION';
  rInfra.getCell(3).value = infraTwoSlabArea;
  rInfra.getCell(4).value = infraRate;
  rInfra.getCell(5).value = { formula: `C${infraRowNum}*D${infraRowNum}`, result: parseNum(infraDet.calculated, 0) };
  rInfra.getCell(6).value = '2 × 1-Slab P-Line';
  rInfra.getCell(9).value = parseNum(financialMetrics.costOfInfrastructure, 0);
  rInfra.getCell(3).numFmt = FMT_AREA2;
  rInfra.getCell(4).numFmt = FMT_INR;
  rInfra.getCell(5).numFmt = FMT_INR;
  rInfra.getCell(9).numFmt = FMT_INR;
  styleRowCells(ws, infraRowNum, 1, 9, { font: FONT_TD, border: BORDER_THIN, align: { 3: { horizontal: 'right' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 9: { horizontal: 'right' } } });

  const intRowNum = currRow++;
  const rInt = ws.getRow(intRowNum);
  rInt.getCell(2).value = 'INTEREST';
  rInt.getCell(9).value = parseNum(financial.interest_amount, 0);
  rInt.getCell(9).numFmt = FMT_INR;
  styleRowCells(ws, intRowNum, 1, 9, { font: FONT_TD, border: BORDER_THIN, align: { 9: { horizontal: 'right' } } });

  const baseDet = financialMetrics.costOfBasementE_details || {};
  const baseRowNum = currRow++;
  const rBase = ws.getRow(baseRowNum);
  rBase.getCell(2).value = 'COST OF BASEMENT CONSTRUCTION';
  rBase.getCell(3).value = parseNum(financial.basement_area_sqm, 0);
  rBase.getCell(4).value = parseNum(financial.basement_rate_per_sqm, 0);
  rBase.getCell(5).value = { formula: `C${baseRowNum}*D${baseRowNum}`, result: baseDet.calculated || 0 };
  rBase.getCell(8).value = 'E';
  rBase.getCell(9).value = baseDet.has_override ? parseNum(baseDet.effective, 0) : { formula: `E${baseRowNum}`, result: parseNum(financialMetrics.costOfBasementE, 0) };
  rBase.getCell(3).numFmt = FMT_AREA2;
  rBase.getCell(4).numFmt = FMT_INR;
  rBase.getCell(5).numFmt = FMT_INR;
  rBase.getCell(9).numFmt = FMT_INR;
  styleRowCells(ws, baseRowNum, 1, 9, { font: FONT_TD, border: BORDER_THIN, align: { 3: { horizontal: 'right' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 8: { horizontal: 'center' }, 9: { horizontal: 'right' } } });

  const rentDet = financialMetrics.rentCostF_details || {};
  const rentRowNum = currRow++;
  const rRent = ws.getRow(rentRowNum);
  rRent.getCell(2).value = 'RENT';
  rRent.getCell(3).value = parseInt(financial.rent_tenements, 10) || 0;
  rRent.getCell(4).value = parseNum(financial.rent_per_tenement_per_month, 0);
  rRent.getCell(5).value = parseInt(financial.rent_months, 10) || 0;
  rRent.getCell(6).value = { formula: `C${rentRowNum}*D${rentRowNum}*E${rentRowNum}`, result: rentDet.calculated || 0 };
  rRent.getCell(8).value = 'F';
  rRent.getCell(9).value = rentDet.has_override ? parseNum(rentDet.effective, 0) : { formula: `F${rentRowNum}`, result: parseNum(financialMetrics.rentCostF, 0) };
  rRent.getCell(3).numFmt = FMT_INT;
  rRent.getCell(4).numFmt = FMT_INR;
  rRent.getCell(5).numFmt = FMT_INT;
  rRent.getCell(6).numFmt = FMT_INR;
  rRent.getCell(9).numFmt = FMT_INR;
  styleRowCells(ws, rentRowNum, 1, 9, { font: FONT_TD, border: BORDER_THIN, align: { 3: { horizontal: 'right' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 6: { horizontal: 'right' }, 8: { horizontal: 'center' }, 9: { horizontal: 'right' } } });

  const stackDet = financialMetrics.stackedParkingCostG_details || {};
  const stackRowNum = currRow++;
  const rStack = ws.getRow(stackRowNum);
  rStack.getCell(2).value = 'STACKED PARKING';
  rStack.getCell(3).value = parseInt(financial.stacked_parking_slots, 10) || 0;
  rStack.getCell(4).value = parseNum(financial.stacked_parking_cost_per_slot, 0);
  rStack.getCell(5).value = { formula: `C${stackRowNum}*D${stackRowNum}`, result: stackDet.calculated || 0 };
  rStack.getCell(8).value = 'G';
  rStack.getCell(9).value = stackDet.has_override ? parseNum(stackDet.effective, 0) : { formula: `E${stackRowNum}`, result: parseNum(financialMetrics.stackedParkingCostG, 0) };
  rStack.getCell(3).numFmt = FMT_INT;
  rStack.getCell(4).numFmt = FMT_INR;
  rStack.getCell(5).numFmt = FMT_INR;
  rStack.getCell(9).numFmt = FMT_INR;
  styleRowCells(ws, stackRowNum, 1, 9, { font: FONT_TD, border: BORDER_THIN, align: { 3: { horizontal: 'right' }, 4: { horizontal: 'right' }, 5: { horizontal: 'right' }, 8: { horizontal: 'center' }, 9: { horizontal: 'right' } } });

  const totalCostRowNum = currRow++;
  const rTotCost = ws.getRow(totalCostRowNum);
  rTotCost.getCell(2).value = 'TOTAL PROJECT COST (A+B+C+D+E+F+G+H+Infra+Interest)';
  rTotCost.getCell(9).value = {
    formula: `I${totalARowNum}+I${tdrRowNum}+I${totalCRowNum}+I${plotRowNum}+I${constRowNum}+I${infraRowNum}+I${intRowNum}+I${baseRowNum}+I${rentRowNum}+I${stackRowNum}`,
    result: financialMetrics.totalProjectCost || 0
  };
  rTotCost.getCell(9).numFmt = FMT_INR;
  styleRowCells(ws, totalCostRowNum, 1, 9, { font: FONT_TD_BOLD, fill: FILL_ACCENT, border: BORDER_TOTAL, align: { 9: { horizontal: 'right' } } });

  currRow++; // spacer

  // Receipts Section
  const recBanner = currRow++;
  ws.mergeCells(`A${recBanner}:I${recBanner}`);
  ws.getCell(`A${recBanner}`).value = 'RECEIPTS (SALABLE UNITS & REALISATION)';
  ws.getCell(`A${recBanner}`).font = FONT_SUBTITLE;
  ws.getCell(`A${recBanner}`).fill = FILL_SUBHEADER;
  ws.getCell(`A${recBanner}`).border = BORDER_THIN;

  const recHdr = currRow++;
  ws.getRow(recHdr).values = ['Sr. No.', 'Particular', 'Area (Sq fts)', 'Super B/Up Area', 'Total Units (Owner)', 'Units', 'Rate/ Sq ft', 'Unit Price', 'Amount (Rs.)'];
  styleRowCells(ws, recHdr, 1, 9, { font: FONT_TH, fill: FILL_SUBHEADER, border: BORDER_THIN, align: { 1: { horizontal: 'center' }, 3: { horizontal: 'right' }, 4: { horizontal: 'right' }, 5: { horizontal: 'center' }, 6: { horizontal: 'center' }, 7: { horizontal: 'right' }, 8: { horizontal: 'right' }, 9: { horizontal: 'right' } } });

  const perRow = currRow++;
  ws.getRow(perRow).getCell(1).value = 1;
  ws.getRow(perRow).getCell(2).value = 'Period Required';
  ws.getRow(perRow).getCell(9).value = financial.period_months || '—';
  styleRowCells(ws, perRow, 1, 9, { font: FONT_TD, border: BORDER_THIN, align: { 1: { horizontal: 'center' }, 9: { horizontal: 'right' } } });

  const unitsHdrRow = currRow++;
  ws.getRow(unitsHdrRow).getCell(1).value = 2;
  ws.getRow(unitsHdrRow).getCell(2).value = 'Salable Units Cost';
  styleRowCells(ws, unitsHdrRow, 1, 9, { font: FONT_TD_BOLD, border: BORDER_THIN, align: { 1: { horizontal: 'center' } } });

  const evaluatedUnits = financialMetrics.evaluatedSalableUnits || salableUnits || [];
  const uStart = currRow;
  evaluatedUnits.forEach((u) => {
    const r = currRow++;
    const uRow = ws.getRow(r);
    const cSqft = parseNum(u.carpet_area_sqft, 0);
    const sSqft = parseNum(u.super_buildup_area_sqft, 0);
    const lPct = parseNum(u.loading_pct, 0);
    const lSqft = parseNum(u.super_buildup_loading_sqft, 0);
    const devU = parseInt(u.developer_unit_count ?? u.unit_count, 10) || 0;
    const ownU = parseInt(u.landowner_unit_count, 10) || 0;
    const rate = parseNum(u.rate_per_sqft, 0);
    const uPrice = parseNum(u.unit_price, 0);
    const devAmt = parseNum(u.developer_amount, 0);

    uRow.getCell(2).value = `${u.unit_name || 'Unit'} (${u.building_use || 'Residential'})`;
    const linkedRow = u.source_floor_id && areaMeta.floorRowById ? areaMeta.floorRowById[Number(u.source_floor_id)] : null;
    uRow.getCell(3).value = linkedRow
      ? { formula: `'Area (SQ M)'!G${linkedRow}*${SQM_TO_SQFT}`, result: cSqft }
      : cSqft;
    const effectiveLSqft = lSqft === 0 && sSqft > cSqft ? roundTo(sSqft - cSqft, 4) : lSqft;
    uRow.getCell(4).value = u.loading_mode === 'percentage'
      ? { formula: `C${r}*(1+${lPct / 100})`, result: sSqft }
      : { formula: `C${r}+${effectiveLSqft}`, result: sSqft };
    uRow.getCell(5).value = ownU > 0 ? `${u.unit_count} (${ownU} Owner)` : `${u.unit_count || 0}`;
    uRow.getCell(6).value = linkedRow
      ? { formula: `'Area (SQ M)'!F${linkedRow}-${ownU}`, result: devU }
      : devU;
    uRow.getCell(7).value = rate;
    uRow.getCell(8).value = { formula: `ROUND(D${r}*G${r},2)`, result: uPrice };
    uRow.getCell(9).value = { formula: `H${r}*F${r}`, result: devAmt };

    uRow.getCell(3).numFmt = FMT_AREA2;
    uRow.getCell(4).numFmt = FMT_AREA2;
    uRow.getCell(6).numFmt = FMT_INT;
    uRow.getCell(7).numFmt = FMT_INR;
    uRow.getCell(8).numFmt = FMT_INR;
    uRow.getCell(9).numFmt = FMT_INR;
    styleRowCells(ws, r, 1, 9, { font: FONT_TD, border: BORDER_THIN, align: { 3: { horizontal: 'right' }, 4: { horizontal: 'right' }, 5: { horizontal: 'center' }, 6: { horizontal: 'center' }, 7: { horizontal: 'right' }, 8: { horizontal: 'right' }, 9: { horizontal: 'right' } } });
  });
  const uEnd = currRow - 1;

  const recTotalRowNum = currRow++;
  const rRecTot = ws.getRow(recTotalRowNum);
  rRecTot.getCell(1).value = 3;
  rRecTot.getCell(2).value = 'Total Receipts';
  rRecTot.getCell(6).value = evaluatedUnits.length > 0 ? { formula: `SUM(F${uStart}:F${uEnd})`, result: financialMetrics.totalDeveloperUnits || 0 } : 0;
  rRecTot.getCell(9).value = evaluatedUnits.length > 0 ? { formula: `SUM(I${uStart}:I${uEnd})`, result: financialMetrics.totalReceipts || 0 } : 0;
  rRecTot.getCell(6).numFmt = FMT_INT;
  rRecTot.getCell(9).numFmt = FMT_INR;
  styleRowCells(ws, recTotalRowNum, 1, 9, { font: FONT_TD_BOLD, fill: FILL_GREEN, border: BORDER_TOTAL, align: { 1: { horizontal: 'center' }, 6: { horizontal: 'center' }, 9: { horizontal: 'right' } } });

  currRow++; // spacer

  // Project Viability Block
  const vTitleRow = currRow++;
  ws.mergeCells(`A${vTitleRow}:D${vTitleRow}`);
  ws.getCell(`A${vTitleRow}`).value = 'Project Viability';
  ws.getCell(`A${vTitleRow}`).font = FONT_SUBTITLE;
  ws.getCell(`A${vTitleRow}`).fill = FILL_SUBHEADER;
  ws.getCell(`A${vTitleRow}`).border = BORDER_THIN;

  const vCostRow = currRow++;
  ws.getRow(vCostRow).getCell(1).value = 1;
  ws.getRow(vCostRow).getCell(2).value = 'Project Cost';
  ws.getRow(vCostRow).getCell(4).value = { formula: `I${totalCostRowNum}`, result: financialMetrics.totalProjectCost || 0 };
  ws.getRow(vCostRow).getCell(4).numFmt = FMT_INR;
  styleRowCells(ws, vCostRow, 1, 4, { font: FONT_TD, border: BORDER_THIN, align: { 1: { horizontal: 'center' }, 4: { horizontal: 'right' } } });

  const vRecRow = currRow++;
  ws.getRow(vRecRow).getCell(1).value = 2;
  ws.getRow(vRecRow).getCell(2).value = 'Total Receipts';
  ws.getRow(vRecRow).getCell(4).value = { formula: `I${recTotalRowNum}`, result: financialMetrics.totalReceipts || 0 };
  ws.getRow(vRecRow).getCell(4).numFmt = FMT_INR;
  styleRowCells(ws, vRecRow, 1, 4, { font: FONT_TD, border: BORDER_THIN, align: { 1: { horizontal: 'center' }, 4: { horizontal: 'right' } } });

  const vProfRow = currRow++;
  ws.getRow(vProfRow).getCell(1).value = 3;
  ws.getRow(vProfRow).getCell(2).value = 'Profit';
  ws.getRow(vProfRow).getCell(4).value = { formula: `D${vRecRow}-D${vCostRow}`, result: financialMetrics.netProfit || 0 };
  ws.getRow(vProfRow).getCell(4).numFmt = FMT_INR;
  styleRowCells(ws, vProfRow, 1, 4, { font: { ...FONT_TD_BOLD, size: 11 }, fill: FILL_ACCENT, border: BORDER_TOTAL, align: { 1: { horizontal: 'center' }, 4: { horizontal: 'right' } } });

  let lastPrintRow = vProfRow;
  const redev = reportModel?.redevelopmentSection;
  if (redev && Array.isArray(redev.plots) && redev.plots.length > 0) {
    currRow++; // spacer
    const redevBanner = currRow++;
    ws.mergeCells(`A${redevBanner}:D${redevBanner}`);
    ws.getCell(`A${redevBanner}`).value = redev.heading || 'FINANCIAL STATEMENT OF REDEVELOPMENT';
    ws.getCell(`A${redevBanner}`).font = FONT_TITLE;
    ws.getCell(`A${redevBanner}`).fill = FILL_HEADER;
    ws.getCell(`A${redevBanner}`).alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getRow(redevBanner).height = 22;

    const profitRefs = [];
    redev.plots.forEach((plot) => {
      const pHdr = currRow++;
      ws.mergeCells(`A${pHdr}:D${pHdr}`);
      ws.getCell(`A${pHdr}`).value = plot.projectName ? `${plot.plotLabel} — ${plot.projectName}` : plot.plotLabel;
      ws.getCell(`A${pHdr}`).font = FONT_SUBTITLE;
      ws.getCell(`A${pHdr}`).fill = FILL_SUBHEADER;
      ws.getCell(`A${pHdr}`).border = BORDER_THIN;

      const cHdr = currRow++;
      ws.getRow(cHdr).getCell(1).value = 'Sr.';
      ws.getRow(cHdr).getCell(2).value = 'Particulars';
      ws.getRow(cHdr).getCell(3).value = 'Status';
      ws.getRow(cHdr).getCell(4).value = 'Amount (Rs.)';
      styleRowCells(ws, cHdr, 1, 4, {
        font: FONT_TH,
        fill: FILL_SUBHEADER,
        border: BORDER_THIN,
        align: { 1: { horizontal: 'center' }, 3: { horizontal: 'center' }, 4: { horizontal: 'right' } }
      });

      plot.rows.forEach((r, idx) => {
        const rn = currRow++;
        const rowObj = ws.getRow(rn);
        rowObj.getCell(1).value = idx + 1;
        rowObj.getCell(2).value = r.label;
        rowObj.getCell(3).value = r.status === 'unresolved'
          ? 'Unresolved'
          : (r.status === 'unattributed' ? 'Unattributed' : (r.status === 'unconfigured' ? 'Not Entered' : r.status));
        if (r.status === 'unresolved' || r.status === 'unattributed' || r.status === 'unconfigured' || r.amount === null || r.amount === undefined) {
          rowObj.getCell(4).value = r.status === 'unattributed'
            ? 'Unattributed'
            : (r.status === 'unconfigured' ? 'Not Entered' : 'Unresolved');
        } else {
          rowObj.getCell(4).value = r.amount;
          rowObj.getCell(4).numFmt = FMT_INR;
        }
        if (r.isProfitRow) profitRefs.push(`D${rn}`);
        styleRowCells(ws, rn, 1, 4, {
          font: r.isProfitRow ? FONT_TD_BOLD : FONT_TD,
          fill: r.isProfitRow ? FILL_GREEN : null,
          border: r.isProfitRow ? BORDER_TOTAL : BORDER_THIN,
          align: { 1: { horizontal: 'center' }, 3: { horizontal: 'center' }, 4: { horizontal: 'right' } }
        });
      });
    });

    const combRow = currRow++;
    ws.mergeCells(`A${combRow}:C${combRow}`);
    ws.getCell(`A${combRow}`).value = redev.combinedTotalLabel;
    ws.getCell(`D${combRow}`).value = profitRefs.length > 0
      ? { formula: `SUM(${profitRefs.join(',')})`, result: redev.combinedProfit || 0 }
      : 0;
    ws.getCell(`D${combRow}`).numFmt = FMT_INR;
    styleRowCells(ws, combRow, 1, 4, {
      font: { ...FONT_TD_BOLD, size: 11 },
      fill: FILL_ACCENT,
      border: BORDER_TOTAL,
      align: { 1: { horizontal: 'left' }, 4: { horizontal: 'right' } }
    });
    lastPrintRow = combRow;
  }

  ws.pageSetup.printArea = `A1:I${lastPrintRow}`;
}

function roundVal(v) {
  return Number.isFinite(v) ? v : 0;
}

/**
 * Populate 'REDEVELOPMENT STATEMENT' worksheet from the common report model.
 */
function buildRedevelopmentSheet(wb, reportModel) {
  const redev = reportModel.redevelopmentSection;
  if (!redev || !Array.isArray(redev.plots) || redev.plots.length === 0) return;

  const ws = wb.addWorksheet('REDEVELOPMENT STATEMENT', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  });

  ws.getColumn(1).width = 10;
  ws.getColumn(2).width = 48;
  ws.getColumn(3).width = 24;
  ws.getColumn(4).width = 22;

  ws.mergeCells('A1:D1');
  ws.getCell('A1').value = redev.heading || 'FINANCIAL STATEMENT OF REDEVELOPMENT';
  ws.getCell('A1').font = FONT_TITLE;
  ws.getCell('A1').fill = FILL_HEADER;
  ws.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  ws.getRow(1).height = 24;

  let currRow = 3;
  const profitCellRefs = [];

  redev.plots.forEach((plot) => {
    ws.mergeCells(`A${currRow}:D${currRow}`);
    ws.getCell(`A${currRow}`).value = plot.projectName ? `${plot.plotLabel} — ${plot.projectName}` : plot.plotLabel;
    ws.getCell(`A${currRow}`).font = FONT_SUBTITLE;
    ws.getCell(`A${currRow}`).fill = FILL_SUBHEADER;
    ws.getCell(`A${currRow}`).border = BORDER_THIN;
    ws.getRow(currRow).height = 20;
    currRow++;

    const hdrRow = ws.getRow(currRow);
    hdrRow.getCell(1).value = 'Sr.';
    hdrRow.getCell(2).value = 'Particulars';
    hdrRow.getCell(3).value = 'Status / Source';
    hdrRow.getCell(4).value = 'Amount (Rs.)';
    styleRowCells(ws, currRow, 1, 4, {
      font: FONT_TH,
      fill: FILL_SUBHEADER,
      border: BORDER_THIN,
      align: { 1: { horizontal: 'center' }, 3: { horizontal: 'center' }, 4: { horizontal: 'right' } }
    });
    currRow++;

    plot.rows.forEach((r, idx) => {
      const row = ws.getRow(currRow);
      row.getCell(1).value = idx + 1;
      row.getCell(2).value = r.label;
      row.getCell(3).value = r.status === 'unresolved'
        ? 'Unresolved'
        : (r.status === 'unattributed' ? 'Unattributed' : (r.status === 'unconfigured' ? 'Not Entered' : r.status));
      if (r.status === 'unresolved' || r.status === 'unattributed' || r.status === 'unconfigured' || r.amount === null || r.amount === undefined) {
        row.getCell(4).value = r.status === 'unattributed'
          ? 'Unattributed'
          : (r.status === 'unconfigured' ? 'Not Entered' : 'Unresolved');
      } else {
        row.getCell(4).value = r.amount;
        row.getCell(4).numFmt = FMT_INR;
      }
      if (r.isProfitRow) {
        profitCellRefs.push(`D${currRow}`);
      }
      styleRowCells(ws, currRow, 1, 4, {
        font: r.isProfitRow ? FONT_TD_BOLD : FONT_TD,
        fill: r.isProfitRow ? FILL_GREEN : null,
        border: r.isProfitRow ? BORDER_TOTAL : BORDER_THIN,
        align: { 1: { horizontal: 'center' }, 3: { horizontal: 'center' }, 4: { horizontal: 'right' } }
      });
      currRow++;
    });

    currRow++; // spacer
  });

  const totRow = ws.getRow(currRow);
  ws.mergeCells(`A${currRow}:C${currRow}`);
  totRow.getCell(1).value = redev.combinedTotalLabel;
  totRow.getCell(4).value = profitCellRefs.length > 0
    ? { formula: profitCellRefs.join('+'), result: redev.combinedProfit || 0 }
    : 0;
  totRow.getCell(4).numFmt = FMT_INR;
  styleRowCells(ws, currRow, 1, 4, {
    font: { ...FONT_TD_BOLD, size: 11 },
    fill: FILL_ACCENT,
    border: BORDER_TOTAL,
    align: { 1: { horizontal: 'left' }, 4: { horizontal: 'right' } }
  });
  ws.pageSetup.printArea = `A1:D${currRow}`;
}

/**
 * Generate full genuine formula-driven XLSX buffer.
 */
async function generateFeasibilityExcelBuffer(data, options = {}) {
  const reportModel = buildFeasibilityReportModel(data, options);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Design Studio 16 (DS16)';
  wb.created = new Date();
  wb.calcProperties = { fullCalcOnLoad: true };

  const areaMeta = buildAreaSheets(wb, data);
  buildFinancialSheet(wb, data, areaMeta, reportModel);

  return wb.xlsx.writeBuffer();
}

const PDF_PAGE_OPTIONS = {
  size: 'A4',
  layout: 'landscape',
  margins: { top: 28, bottom: 38, left: 28, right: 28 }
};

function drawPdfSectionBanner(doc, title, subtitle = '') {
  const leftX = PDF_PAGE_OPTIONS.margins.left;
  const pageW = doc.page.width - leftX - PDF_PAGE_OPTIONS.margins.right;
  doc.rect(leftX, 28, pageW, 24).fill('#1E293B');
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(10.5).text(title, leftX + 8, 35, { width: pageW - 16, lineBreak: false });
  if (subtitle) {
    doc.fillColor('#334155').font('Helvetica').fontSize(8).text(subtitle, leftX, 56, { width: pageW, lineBreak: false });
    doc.y = 70;
  } else {
    doc.y = 58;
  }
  return doc.y;
}

/**
 * Draw crisp tabular rows inside PDFKit with auto landscape page-break & repeating table header.
 */
function drawPdfTable(doc, { title, columns, rows, totalRow = null, startY = null, keepTogether = false, compact = false, continuationBanner = null }) {
  const leftX = PDF_PAGE_OPTIONS.margins.left;
  const maxWidth = doc.page.width - leftX - PDF_PAGE_OPTIONS.margins.right;
  const pageBottom = doc.page.height - PDF_PAGE_OPTIONS.margins.bottom - 6;

  const addLandscapePage = () => {
    doc.addPage(PDF_PAGE_OPTIONS);
    if (continuationBanner) {
      return drawPdfSectionBanner(doc, continuationBanner.title, continuationBanner.subtitle);
    }
    return PDF_PAGE_OPTIONS.margins.top;
  };

  let y = startY !== null ? startY : doc.y;
  const totalColW = columns.reduce((s, c) => s + c.w, 0);
  const scaledCols = columns.map((c) => ({ ...c, width: (c.w / totalColW) * maxWidth }));

  const minRowH = compact ? 13.5 : 16;
  const padV = compact ? 4.5 : 7;
  const textPadY = compact ? 3 : 4;
  const titleH = compact ? 14 : 16;
  const headerH = compact ? 16 : 18;
  const totalH = compact ? 16 : 18;
  const fontSz = compact ? 7.2 : 7.5;

  // Pre-compute dynamic row heights so multi-line cells never clip
  doc.font('Helvetica').fontSize(fontSz);
  const rowHeights = rows.map((r) => {
    if (r._height) return r._height;
    let maxH = minRowH;
    scaledCols.forEach((col, cIdx) => {
      const val = r[cIdx] !== undefined && r[cIdx] !== null ? String(r[cIdx]) : '';
      const h = doc.heightOfString(val, { width: Math.max(10, col.width - 8) }) + padV;
      if (h > maxH) maxH = h;
    });
    return maxH;
  });

  const firstRowH = rowHeights.length > 0 ? rowHeights[0] : minRowH;
  const totalBlockH = (title ? titleH : 0) + headerH + rowHeights.reduce((s, h) => s + h, 0) + (totalRow ? totalH : 0);
  const minBlockH = keepTogether
    ? totalBlockH
    : (title ? titleH : 0) + headerH + firstRowH + (rows.length <= 1 && totalRow ? totalH : 0);

  if (y + minBlockH > pageBottom && y > PDF_PAGE_OPTIONS.margins.top + 45) {
    y = addLandscapePage();
  }

  if (title) {
    doc.rect(leftX, y, maxWidth, titleH).fillAndStroke('#F1F5F9', '#CBD5E1');
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(compact ? 7.8 : 8.2).text(title, leftX + 6, y + (compact ? 3.5 : 4), { width: maxWidth - 12, lineBreak: false });
    y += titleH;
  }

  const drawHeader = () => {
    doc.rect(leftX, y, maxWidth, headerH).fillAndStroke('#E2E8F0', '#94A3B8');
    let cx = leftX;
    scaledCols.forEach((col) => {
      doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(fontSz).text(col.label, cx + 4, y + (compact ? 4 : 5), {
        width: col.width - 8,
        align: col.align || 'left',
        lineBreak: false
      });
      cx += col.width;
    });
    y += headerH;
  };

  drawHeader();

  rows.forEach((r, idx) => {
    const rowH = rowHeights[idx];
    const isLastRow = idx === rows.length - 1;
    const neededH = rowH + (isLastRow && totalRow ? totalH : 0);
    if (y + neededH > pageBottom) {
      y = addLandscapePage();
      drawHeader();
    }
    const bg = r._highlight ? '#ECFDF5' : (r._bold ? '#F8FAFC' : (idx % 2 === 1 ? '#FAFAFA' : '#FFFFFF'));
    doc.rect(leftX, y, maxWidth, rowH).fillAndStroke(bg, '#CBD5E1');
    let cx = leftX;
    scaledCols.forEach((col, cIdx) => {
      const val = r[cIdx] !== undefined && r[cIdx] !== null ? String(r[cIdx]) : '';
      doc.fillColor(r._muted ? '#64748B' : '#1E293B')
        .font(r._bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(fontSz)
        .text(val, cx + 4, y + textPadY, { width: col.width - 8, align: col.align || 'left' });
      cx += col.width;
    });
    y += rowH;
  });

  if (totalRow) {
    if (y + totalH > pageBottom) {
      y = addLandscapePage();
      drawHeader();
    }
    doc.rect(leftX, y, maxWidth, totalH).fillAndStroke('#FFF7ED', '#94A3B8');
    let cx = leftX;
    scaledCols.forEach((col, cIdx) => {
      const val = totalRow[cIdx] !== undefined && totalRow[cIdx] !== null ? String(totalRow[cIdx]) : '';
      doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(compact ? 7.4 : 7.8).text(val, cx + 4, y + (compact ? 4 : 5), {
        width: col.width - 8,
        align: col.align || 'left',
        lineBreak: false
      });
      cx += col.width;
    });
    y += totalH;
  }

  doc.y = y + (compact ? 5 : 8);
  return doc.y;
}

function fmtOptionalInrPdf(fieldObj) {
  if (!fieldObj || fieldObj.status === 'unconfigured') return '—';
  return fmtInrPdf(fieldObj.effective);
}

/**
 * Generate structured all-Landscape vector PDF from the Common Report Data Model.
 * Section order:
 *   1. Area Statement
 *   2. Financial Viability
 *   3. Project Viability Summary
 *   4. Financial Statement of Redevelopment (final section)
 */
async function generateFeasibilityPdfBuffer(data, options = {}) {
  const reportModel = buildFeasibilityReportModel(data, options);
  const { metadata, areaSection, financialSection, viabilitySection, redevelopmentSection } = reportModel;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      ...PDF_PAGE_OPTIONS,
      bufferPages: true
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const rawDateObj = metadata.generatedAt ? new Date(metadata.generatedAt) : new Date();
    const reportDateObj = Number.isNaN(rawDateObj.getTime()) ? new Date() : rawDateObj;
    const reportDatePart = reportDateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const reportTimePart = reportDateObj.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    const reportDateStr = `${reportDatePart}, ${reportTimePart}`;
    const versionTag = metadata.snapshotId
      ? `Snapshot #${metadata.version}  |  Generated: ${reportDateStr}`
      : `Generated: ${reportDateStr}`;

    // =========================================================================
    // SECTION 1: AREA STATEMENT (LANDSCAPE)
    // =========================================================================
    const idInfo = areaSection.projectIdentity;
    const areaSubtitle = `Project: ${idInfo.name}${idInfo.location ? ` (${idInfo.location})` : ''}  |  Use: ${idInfo.buildingUse}  |  ${idInfo.classificationLabel}  |  Road: ${idInfo.roadWidth || '—'} m  |  ${versionTag}`;
    drawPdfSectionBanner(doc, 'DESIGN STUDIO 16 — AREA STATEMENT', areaSubtitle);

    const areaTableRows = areaSection.table1Rows.map((row) => {
      const cells = [
        row.sr,
        row.particulars,
        fmtNumPdf(row.permSqm, 3),
        row.propSqm === null ? '—' : fmtNumPdf(row.propSqm, 3),
        row.isRatio ? '—' : fmtNumPdf(row.permSqft, 2),
        row.isRatio ? '—' : (row.propSqft === null ? '—' : fmtNumPdf(row.propSqft, 2))
      ];
      if (row.isBold) cells._bold = true;
      if (row.isHighlight) cells._highlight = true;
      return cells;
    });

    drawPdfTable(doc, {
      title: 'TABLE 1: AREA STATEMENT (PERMISSIBLE VS PROPOSED)',
      compact: true,
      continuationBanner: { title: 'DESIGN STUDIO 16 — AREA STATEMENT (CONT.)', subtitle: areaSubtitle },
      columns: [
        { label: 'Sr.', w: 32, align: 'center' },
        { label: 'Particulars', w: 260 },
        { label: 'Permissible (Sq.m)', w: 100, align: 'right' },
        { label: 'Proposed (Sq.m)', w: 100, align: 'right' },
        { label: 'Permissible (Sq.ft)', w: 100, align: 'right' },
        { label: 'Proposed (Sq.ft)', w: 100, align: 'right' }
      ],
      rows: areaTableRows
    });

    const fsiRatioRow = areaSection.table1Rows.find((r) => r.isRatio);
    if (fsiRatioRow) {
      const leftX = PDF_PAGE_OPTIONS.margins.left;
      const maxWidth = doc.page.width - leftX - PDF_PAGE_OPTIONS.margins.right;
      const boxY = doc.y - 2;
      doc.rect(leftX, boxY, maxWidth, 16).fillAndStroke('#F8FAFC', '#CBD5E1');
      doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(7.5).text(
        `TOTAL FSI RATIO (Dimensionless — Built-up Area / Plottable Area):   Permissible FSI Ratio: ${fmtNumPdf(fsiRatioRow.permSqm, 3)}   |   Proposed FSI Ratio: ${fsiRatioRow.propSqm !== null ? fmtNumPdf(fsiRatioRow.propSqm, 3) : '—'}`,
        leftX + 6,
        boxY + 4,
        { width: maxWidth - 12, lineBreak: false }
      );
      doc.y = boxY + 22;
    }

    const floorPdfRows = areaSection.floorRows.map((fl) => [
      fl.floorName,
      fl.useLabel !== undefined && fl.useLabel !== null ? fl.useLabel : '',
      fl.contributesToHeight ? fmtNumPdf(fl.heightMeters, 2) : '0.00 (Excl.)',
      fmtNumPdf(fl.plineAreaSqm, 2),
      fmtNumPdf(fl.lobbyAreaSqm, 2),
      String(fl.noOfUnits),
      fl.isHabitable && fl.noOfUnits > 0 && fl.builtupPerUnitSqm !== null ? fmtNumPdf(fl.builtupPerUnitSqm, 3) : '—'
    ]);

    const flTot = areaSection.floorTotals;
    const wtdAvgPdf = flTot.weightedAverageAreaPerUnitRaw !== null && flTot.weightedAverageAreaPerUnitRaw !== undefined
      ? `Avg: ${fmtNumPdf(flTot.weightedAverageAreaPerUnitRaw, 3)}`
      : '—';
    const marginHBy5Display = flTot.marginHBy5Display || `${fmtNumPdf(flTot.marginHBy5Meters, 2)} m`;

    drawPdfTable(doc, {
      title: `TABLE 2: FLOOR-WISE PROPOSED P-LINE AREA STATEMENT  (Saleable: ${fmtNumPdf(flTot.totalBuiltupForSaleSqm, 2)} sq. m | Area Balance: ${fmtNumPdf(flTot.areaBalanceSqm, 2)} sq. m | Margin H/5: ${marginHBy5Display})`,
      compact: true,
      continuationBanner: { title: 'DESIGN STUDIO 16 — AREA STATEMENT (CONT.)', subtitle: areaSubtitle },
      columns: [
        { label: '1. Floor', w: 165 },
        { label: '2. Use', w: 85, align: 'center' },
        { label: '3. Height (m)', w: 75, align: 'center' },
        { label: '4. P-Line Area (m²)', w: 105, align: 'right' },
        { label: '5. Lobby Area (m²)', w: 105, align: 'right' },
        { label: '6. No. of Units', w: 85, align: 'center' },
        { label: '7. Built-up for Sale (1 Unit) (m²)', w: 145, align: 'right' }
      ],
      rows: floorPdfRows,
      totalRow: [
        'TOTAL / WTD. AVG (COL 7)',
        '',
        fmtNumPdf(flTot.totalHeightMeters, 2),
        fmtNumPdf(flTot.totalProposedPlineSqm, 2),
        fmtNumPdf(flTot.totalLobbyAreaSqm, 2),
        String(flTot.totalUnitsCount || 0),
        wtdAvgPdf
      ]
    });

    // =========================================================================
    // SECTION 2: FINANCIAL VIABILITY (LANDSCAPE)
    // =========================================================================
    doc.addPage(PDF_PAGE_OPTIONS);
    const ov = financialSection.overview;
    const finSubtitle = `Project: ${metadata.projectName}  |  RR Rate: ${fmtInrPdf(ov.rrRate)} / sq m  |  Cost A Rate: ${fmtInrPdf(ov.estimatedCostARate)} (Total: ${fmtInrPdf(ov.estimatedCostA)})  |  Cost B Rate: ${fmtInrPdf(ov.estimatedCostBRate)} (Total: ${fmtInrPdf(ov.estimatedCostB)})`;
    drawPdfSectionBanner(doc, 'DESIGN STUDIO 16 — FINANCIAL VIABILITY', finSubtitle);

    const statPdfRows = financialSection.statutoryCharges.rows.map((sc) => [
      String(sc.sr),
      sc.particulars,
      sc.type,
      sc.calculatedAmount !== null ? fmtInrPdf(sc.calculatedAmount) : '—',
      sc.isUnconfigured ? '—' : fmtInrPdf(sc.effectiveAmount)
    ]);

    drawPdfTable(doc, {
      title: 'SECTION A: STATUTORY CHARGES',
      continuationBanner: { title: 'DESIGN STUDIO 16 — FINANCIAL VIABILITY (CONT.)', subtitle: finSubtitle },
      columns: [
        { label: 'Sr.', w: 36, align: 'center' },
        { label: 'Particulars', w: 340 },
        { label: 'Type', w: 100, align: 'center' },
        { label: 'Calculated (Rs.)', w: 145, align: 'right' },
        { label: 'Final Amount (Rs.)', w: 145, align: 'right' }
      ],
      rows: statPdfRows,
      totalRow: ['A', 'TOTAL STATUTORY CHARGES (SECTION A)', '', '', fmtInrPdf(financialSection.statutoryCharges.totalStatutoryDemandA)]
    });

    const dc = financialSection.developmentCosts;
    const addExpRows = dc.additionalExpenses.map((exp) => [exp.code, exp.label, fmtOptionalInrPdf(exp)]);

    drawPdfTable(doc, {
      title: 'SECTION C: ADDITIONAL EXPENSES',
      continuationBanner: { title: 'DESIGN STUDIO 16 — FINANCIAL VIABILITY (CONT.)', subtitle: finSubtitle },
      columns: [
        { label: 'Code', w: 50, align: 'center' },
        { label: 'Expense Component', w: 530 },
        { label: 'Amount (Rs.)', w: 185, align: 'right' }
      ],
      rows: addExpRows,
      totalRow: ['C', 'TOTAL ADDITIONAL EXPENSES (SECTION C)', fmtInrPdf(dc.totalExpensesC)]
    });

    // =========================================================================
    // PAGE 3: UNIFIED PROJECT DEVELOPMENT COSTS, RECEIPTS & PROJECT VIABILITY
    // =========================================================================
    doc.addPage(PDF_PAGE_OPTIONS);
    drawPdfSectionBanner(doc, 'DESIGN STUDIO 16 — PROJECT DEVELOPMENT COSTS & RECEIPTS', finSubtitle);

    const devRows = [
      ['A', 'Statutory Charges (Total Section A)', fmtInrPdf(financialSection.statutoryCharges.totalStatutoryDemandA)],
      ['B', `Cost of TDR (${(dc.costOfTdrB.tdrPurchaseFactor * 100).toFixed(0)}% RR)`, fmtInrPdf(dc.costOfTdrB.effective)],
      ['C', 'Additional Expenses (Total Section C)', fmtInrPdf(dc.totalExpensesC)],
      [
        'H',
        dc.costOfPlotH.isIncluded
          ? `Cost of Plot (${fmtNumPdf(dc.costOfPlotH.plotAreaSqm, 2)} m² × ${fmtInrPdf(dc.costOfPlotH.ratePerSqm)})`
          : `Cost of Plot (Excluded; Saved ${fmtInrPdf(dc.costOfPlotH.rawAmount)})`,
        fmtInrPdf(dc.costOfPlotH.effective)
      ],
      ['D', `Cost of Construction (@ ${fmtInrPdf(dc.costOfConstructionD.ratePerSqm)} / sq m)`, fmtInrPdf(dc.costOfConstructionD.effective)],
      ['—', `Cost of Infrastructure Construction (2 × ${fmtNumPdf(dc.costOfInfrastructure.singleSlabPlineSqm, 2)} m² × ${fmtInrPdf(dc.costOfInfrastructure.ratePerSqm)})`, fmtInrPdf(dc.costOfInfrastructure.effective)],
      ['E', 'Cost of Basement Construction', fmtInrPdf(dc.costOfBasementE.effective)],
      ['F', 'Rent', fmtInrPdf(dc.rentCostF.effective)],
      ['G', 'Stacked Parking', fmtInrPdf(dc.stackedParkingCostG.effective)],
      ['—', 'Interest', fmtOptionalInrPdf(dc.interestAmount)]
    ];

    drawPdfTable(doc, {
      title: 'PROJECT DEVELOPMENT COSTS',
      compact: true,
      continuationBanner: { title: 'DESIGN STUDIO 16 — PROJECT DEVELOPMENT COSTS (CONT.)', subtitle: finSubtitle },
      columns: [
        { label: 'Code', w: 50, align: 'center' },
        { label: 'Cost Component', w: 530 },
        { label: 'Amount (Rs.)', w: 185, align: 'right' }
      ],
      rows: devRows,
      totalRow: ['TOTAL', 'TOTAL PROJECT COST (A+B+C+D+E+F+G+H+Infra+Interest)', fmtInrPdf(dc.totalProjectCost)]
    });

    const rec = financialSection.receipts;
    const unitPdfRows = rec.rows.map((u) => [
      String(u.sr),
      u.particular,
      fmtNumPdf(u.carpetAreaSqm, 2),
      fmtNumPdf(u.carpetAreaSqft, 2),
      fmtNumPdf(u.superBuildupAreaSqft, 2),
      u.unitsDisplay,
      fmtInrPdf(u.ratePerSqft),
      fmtInrPdf(u.unitPrice),
      fmtInrPdf(u.amount)
    ]);

    drawPdfTable(doc, {
      title: `RECEIPTS — SALEABLE UNITS COST  (Period Required: ${rec.periodMonths || '—'})`,
      compact: true,
      continuationBanner: { title: 'DESIGN STUDIO 16 — PROJECT DEVELOPMENT COSTS & RECEIPTS (CONT.)', subtitle: finSubtitle },
      columns: [
        { label: 'Sr.', w: 26, align: 'center' },
        { label: 'Particular', w: 150 },
        { label: 'Area (Sq. m)', w: 66, align: 'right' },
        { label: 'Area (Sq. ft)', w: 68, align: 'right' },
        { label: 'Super Built-up Area', w: 78, align: 'right' },
        { label: 'Units', w: 54, align: 'center' },
        { label: 'Rate/Sq. ft', w: 68, align: 'right' },
        { label: 'Unit Price', w: 98, align: 'right' },
        { label: 'Amount (Rs.)', w: 112, align: 'right' }
      ],
      rows: unitPdfRows,
      totalRow: ['', 'Total Receipts', '', '', '', String(rec.totalUnits), '', '', fmtInrPdf(rec.totalReceipts)]
    });

    // =========================================================================
    // SECTION 3: PROJECT VIABILITY SUMMARY (LANDSCAPE, NO ROI)
    // =========================================================================
    drawPdfTable(doc, {
      title: 'PROJECT VIABILITY SUMMARY',
      keepTogether: true,
      compact: true,
      continuationBanner: { title: 'DESIGN STUDIO 16 — PROJECT VIABILITY SUMMARY', subtitle: `Project: ${metadata.projectName}` },
      columns: [
        { label: 'Sr.', w: 50, align: 'center' },
        { label: 'Particular', w: 530 },
        { label: 'Amount (Rs.)', w: 185, align: 'right' }
      ],
      rows: [
        ['1', 'Project Cost', fmtInrPdf(viabilitySection.totalProjectCost)],
        ['2', 'Total Receipts', fmtInrPdf(viabilitySection.totalReceipts)],
        Object.assign(['3', 'Profit (Receipts - Cost)', fmtInrPdf(viabilitySection.netProfit)], { _bold: true, _highlight: true })
      ]
    });

    // Concluding Statement below Project Viability Summary
    {
      const leftX = PDF_PAGE_OPTIONS.margins.left;
      const maxWidth = doc.page.width - leftX - PDF_PAGE_OPTIONS.margins.right;
      const pageBottom = doc.page.height - PDF_PAGE_OPTIONS.margins.bottom - 6;
      const stmtText = `Concluding Statement: Based on the above feasibility analysis, the Total Project Cost is ${fmtInrPdf(viabilitySection.totalProjectCost)} against Total Receipts of ${fmtInrPdf(viabilitySection.totalReceipts)}, resulting in a Profit of ${fmtInrPdf(viabilitySection.netProfit)}.`;
      doc.font('Helvetica').fontSize(8);
      const textH = doc.heightOfString(stmtText, { width: maxWidth - 16 }) + 12;
      if (doc.y + textH > pageBottom) {
        doc.addPage(PDF_PAGE_OPTIONS);
        drawPdfSectionBanner(doc, 'DESIGN STUDIO 16 — PROJECT VIABILITY SUMMARY', `Project: ${metadata.projectName}`);
      }
      const boxY = doc.y - 2;
      doc.rect(leftX, boxY, maxWidth, textH).fillAndStroke('#F8FAFC', '#CBD5E1');
      doc.fillColor('#0F172A').font('Helvetica').fontSize(8).text(stmtText, leftX + 8, boxY + 6, { width: maxWidth - 16 });
      doc.y = boxY + textH + 8;
    }

    // =========================================================================
    // SECTION 4: FINANCIAL STATEMENT OF REDEVELOPMENT (FINAL SECTION, LANDSCAPE)
    // =========================================================================
    if (redevelopmentSection.plots && redevelopmentSection.plots.length > 0) {
      doc.addPage(PDF_PAGE_OPTIONS);
      const redevSubtitle = `Project: ${metadata.projectName}  |  Plots Included: ${redevelopmentSection.plots.length}  |  ${versionTag}`;
      drawPdfSectionBanner(doc, redevelopmentSection.heading, redevSubtitle);

      // Four Financial Summary Boxes in one horizontal row
      {
        const leftX = PDF_PAGE_OPTIONS.margins.left;
        const maxWidth = doc.page.width - leftX - PDF_PAGE_OPTIONS.margins.right;
        const gap = 10;
        const boxW = (maxWidth - gap * 3) / 4;
        const boxH = 44;
        const boxY = doc.y;
        const summaryBoxes = [
          { label: 'TOTAL PROJECT COST', value: fmtInrPdf(viabilitySection.totalProjectCost), bg: '#F8FAFC', border: '#94A3B8', valColor: '#0F172A' },
          { label: 'TOTAL RECEIPTS', value: fmtInrPdf(viabilitySection.totalReceipts), bg: '#F8FAFC', border: '#94A3B8', valColor: '#0F172A' },
          { label: 'TOTAL EXPENSES', value: fmtInrPdf(viabilitySection.totalExpenses), bg: '#F8FAFC', border: '#94A3B8', valColor: '#0F172A' },
          { label: 'PROFIT', value: fmtInrPdf(viabilitySection.netProfit), bg: '#ECFDF5', border: '#059669', valColor: '#065F46' }
        ];
        summaryBoxes.forEach((b, idx) => {
          const bx = leftX + idx * (boxW + gap);
          doc.rect(bx, boxY, boxW, boxH).fillAndStroke(b.bg, b.border);
          doc.fillColor('#475569').font('Helvetica-Bold').fontSize(7.2).text(b.label, bx + 8, boxY + 7, { width: boxW - 16, align: 'center', lineBreak: false });
          doc.fillColor(b.valColor).font('Helvetica-Bold').fontSize(10.5).text(b.value, bx + 8, boxY + 21, { width: boxW - 16, align: 'center', lineBreak: false });
        });
        doc.y = boxY + boxH + 10;
      }

      redevelopmentSection.plots.forEach((plot) => {
        const plotTitle = plot.projectName ? `${plot.plotLabel}  (${plot.projectName})` : plot.plotLabel;
        const plotRows = plot.rows.map((r) => {
          let valStr;
          const isUnavail = r.status === 'unresolved' || r.status === 'unattributed' || r.status === 'unconfigured' || r.amount === null || r.amount === undefined;
          if (r.status === 'unresolved') {
            valStr = 'Not Provided';
          } else if (r.status === 'unattributed') {
            valStr = 'Not Linked';
          } else if (r.status === 'unconfigured' || r.amount === null || r.amount === undefined) {
            valStr = 'Not Entered';
          } else {
            valStr = fmtInrPdf(r.amount);
          }
          const rowArr = [r.label, valStr];
          if (r.isProfitRow) {
            rowArr._bold = true;
            rowArr._highlight = true;
          }
          if (isUnavail) {
            rowArr._muted = true;
          }
          return rowArr;
        });

        drawPdfTable(doc, {
          title: plotTitle,
          keepTogether: true,
          continuationBanner: { title: redevelopmentSection.heading, subtitle: redevSubtitle },
          columns: [
            { label: 'Particulars', w: 550 },
            { label: 'Amount (Rs.)', w: 215, align: 'right' }
          ],
          rows: plotRows
        });
      });

      drawPdfTable(doc, {
        title: 'COMBINED REDEVELOPMENT PROFIT SUMMARY',
        keepTogether: true,
        continuationBanner: { title: redevelopmentSection.heading, subtitle: redevSubtitle },
        columns: [
          { label: 'Particulars', w: 550 },
          { label: 'Amount (Rs.)', w: 215, align: 'right' }
        ],
        rows: [
          Object.assign([redevelopmentSection.combinedTotalLabel, fmtInrPdf(redevelopmentSection.combinedProfit)], { _bold: true, _highlight: true })
        ]
      });
    }

    // Stamp page numbers on every page (reset bottom margin to 0 so PDFKit NEVER adds trailing blank pages)
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const prevBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const pw = doc.page.width - 56;
      doc.fillColor('#64748B').font('Helvetica').fontSize(7.5).text(
        `Design Studio 16 — Feasibility Report   |   ${metadata.projectName}   |   ${reportDateStr}   |   Page ${i + 1} of ${range.count}`,
        28,
        doc.page.height - 22,
        { width: pw, align: 'center', lineBreak: false }
      );
      doc.page.margins.bottom = prevBottom;
    }

    doc.end();
  });
}

module.exports = {
  generateFeasibilityExcelBuffer,
  generateFeasibilityPdfBuffer
};
