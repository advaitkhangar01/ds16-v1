// server/tests/threeClassificationCrossVerification.test.js
// Independent Cross-Verification Suite for DS16 Three Plot Classifications & FSI/TDR Master Table

const request = require('supertest');
const ExcelJS = require('exceljs');
const zlib = require('zlib');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const {
  validateAreaStatementInputs,
  calculateAreaMetrics,
  calculateFinancialMetrics,
  normalizeRoadWidthCategory,
  normalizePlotClassification
} = require('../services/feasibilityEngine');

// Independent hardcoded reference table from approved specification (Section 4)
const APPROVED_MASTER = {
  nmc: {
    below_9: { basicFsi: 1.10, premiumFsi: null, totalTdr: 0, regularTdr: 0, slumTdr: 0 },
    '9_12': { basicFsi: 1.10, premiumFsi: 0.50, totalTdr: 0.40, regularTdr: 0.20, slumTdr: 0.20 },
    '12_15': { basicFsi: 1.10, premiumFsi: 0.50, totalTdr: 0.65, regularTdr: 0.325, slumTdr: 0.325 },
    '15_24': { basicFsi: 1.10, premiumFsi: 0.50, totalTdr: 0.90, regularTdr: 0.45, slumTdr: 0.45 },
    '24_30': { basicFsi: 1.10, premiumFsi: 0.50, totalTdr: 1.15, regularTdr: 0.575, slumTdr: 0.575 },
    '30_plus': { basicFsi: 1.10, premiumFsi: 0.50, totalTdr: 1.40, regularTdr: 0.70, slumTdr: 0.70 }
  },
  nmrda: {
    below_9: { basicFsi: 1.10, premiumFsi: null, totalTdr: 0, regularTdr: 0, slumTdr: 0 },
    '9_12': { basicFsi: 1.10, premiumFsi: 0.30, totalTdr: 0.30, regularTdr: 0.15, slumTdr: 0.15 },
    '12_15': { basicFsi: 1.10, premiumFsi: 0.30, totalTdr: 0.60, regularTdr: 0.30, slumTdr: 0.30 },
    '15_24': { basicFsi: 1.10, premiumFsi: 0.30, totalTdr: 0.70, regularTdr: 0.35, slumTdr: 0.35 },
    '24_30': { basicFsi: 1.10, premiumFsi: 0.30, totalTdr: 0.90, regularTdr: 0.45, slumTdr: 0.45 },
    '30_plus': { basicFsi: 1.10, premiumFsi: 0.30, totalTdr: 1.10, regularTdr: 0.55, slumTdr: 0.55 }
  },
  gunthewari: {
    below_9: { basicFsi: 1.10, premiumFsi: null, totalTdr: 0, regularTdr: 0, slumTdr: 0 },
    '9_12': { basicFsi: 1.10, premiumFsi: 0.50, totalTdr: 0.20, regularTdr: 0.10, slumTdr: 0.10 },
    '12_15': { basicFsi: 1.10, premiumFsi: 0.50, totalTdr: 0.325, regularTdr: 0.1625, slumTdr: 0.1625 },
    '15_24': { basicFsi: 1.10, premiumFsi: 0.50, totalTdr: 0.45, regularTdr: 0.225, slumTdr: 0.225 },
    '24_30': { basicFsi: 1.10, premiumFsi: 0.50, totalTdr: 0.575, regularTdr: 0.2875, slumTdr: 0.2875 },
    '30_plus': { basicFsi: 1.10, premiumFsi: 0.50, totalTdr: 0.70, regularTdr: 0.35, slumTdr: 0.35 }
  }
};

const BANDS = ['below_9', '9_12', '12_15', '15_24', '24_30', '30_plus'];
const CLASSIFICATIONS = ['nmc', 'nmrda', 'gunthewari'];

describe('DS16 Independent Cross-Verification Audit Suite', () => {
  let adminUserId;
  let restrictedUserId;
  let adminToken;
  let restrictedToken;
  let clientId;
  const createdProjectIds = [];

  beforeAll(async () => {
    const dbCheck = await pool.query('SELECT current_database() AS db');
    if (!/(^|[_-])test([_-]|$)/i.test(dbCheck.rows[0].db)) {
      throw new Error(`Unsafe DB: ${dbCheck.rows[0].db}`);
    }

    const { rows: [admin] } = await pool.query("SELECT id FROM users WHERE role = 'admin' AND is_active = true LIMIT 1");
    adminUserId = admin.id;
    adminToken = signToken(admin.id);

    const { rows: [emp] } = await pool.query("SELECT id FROM users WHERE role = 'employee' AND is_active = true LIMIT 1");
    restrictedUserId = emp ? emp.id : null;
    restrictedToken = emp ? signToken(emp.id) : null;

    const { rows: [cl] } = await pool.query("INSERT INTO clients (name) VALUES ('XVerify Audit Client') RETURNING id");
    clientId = cl.id;
  });

  afterAll(async () => {
    if (createdProjectIds.length > 0) {
      await pool.query('DELETE FROM projects WHERE id = ANY($1::int[])', [createdProjectIds]);
    }
    if (clientId) {
      await pool.query('DELETE FROM clients WHERE id = $1', [clientId]);
    }
    await pool.end();
  });

  async function createTestProject(name, areaSqFt = '10763.9104') {
    const { rows: [proj] } = await pool.query(
      `INSERT INTO projects (name, location, client_id, client_name, type, area_sq_ft, status, created_by)
       VALUES ($1, 'Nagpur', $2, 'XVerify Audit Client', 'Apartment Residential', $3, 'in_progress', $4)
       RETURNING id`,
      [name, clientId, areaSqFt, adminUserId]
    );
    createdProjectIds.push(proj.id);
    return proj.id;
  }

  describe('1. All 18 Master Table Combinations & Mathematical Invariants', () => {
    const netPlotable = 1000;

    for (const cls of CLASSIFICATIONS) {
      for (const band of BANDS) {
        test(`${cls} / ${band}: exact factors, permissible areas, and invariants`, () => {
          const ref = APPROVED_MASTER[cls][band];
          const metrics = calculateAreaMetrics({
            plot_area_sqm: 1200,
            dp_deductions_sqm: 200,
            plot_classification: cls,
            road_width_category: band,
            proposed_paid_fsi_factor: ref.premiumFsi ?? 0,
            proposed_regular_tdr_factor: ref.regularTdr,
            proposed_slum_tdr_factor: ref.slumTdr
          }, []);

          // Basic FSI = 1.10 for all 18
          expect(metrics.basicFsiFactor).toBeCloseTo(1.10, 6);
          expect(metrics.permissibleFsiSqm).toBeCloseTo(netPlotable * 1.10, 4);

          // Premium FSI
          if (ref.premiumFsi === null) {
            expect(metrics.premiumFsiFactor).toBeNull();
            expect(metrics.paidFsiFactor).toBe(0);
            expect(metrics.permissiblePaidFsiSqm).toBe(0);
          } else {
            expect(metrics.premiumFsiFactor).toBeCloseTo(ref.premiumFsi, 6);
            expect(metrics.permissiblePaidFsiSqm).toBeCloseTo(netPlotable * ref.premiumFsi, 4);
          }

          // TDR invariants
          expect(metrics.totalTdrFactor).toBeCloseTo(ref.totalTdr, 6);
          expect(metrics.eligibleRegularTdrFactor).toBeCloseTo(ref.regularTdr, 6);
          expect(metrics.eligibleSlumTdrFactor).toBeCloseTo(ref.slumTdr, 6);
          expect(metrics.eligibleRegularTdrFactor + metrics.eligibleSlumTdrFactor).toBeCloseTo(metrics.totalTdrFactor, 6);
          expect(metrics.eligibleRegularTdrFactor).toBeCloseTo(metrics.totalTdrFactor / 2, 6);
          expect(metrics.eligibleSlumTdrFactor).toBeCloseTo(metrics.totalTdrFactor / 2, 6);

          // Gunthewari = 50% of NMC Total TDR
          if (cls === 'gunthewari') {
            expect(metrics.totalTdrFactor).toBeCloseTo(APPROVED_MASTER.nmc[band].totalTdr * 0.5, 6);
          }

          // Permissible areas (no double-counting Total TDR + Regular/Slum)
          const expRegArea = netPlotable * ref.regularTdr;
          const expSlumArea = netPlotable * ref.slumTdr;
          const expTotalTdrArea = expRegArea + expSlumArea;
          const expPotential = (netPlotable * 1.10) + (netPlotable * (ref.premiumFsi ?? 0)) + expTotalTdrArea;

          expect(metrics.permissibleRegularTdrSqm).toBeCloseTo(expRegArea, 4);
          expect(metrics.permissibleSlumTdrSqm).toBeCloseTo(expSlumArea, 4);
          expect(metrics.permissibleTdrSqm).toBeCloseTo(expTotalTdrArea, 4);
          expect(metrics.permissibleTotalBuiltupSqm).toBeCloseTo(expPotential, 4);
          expect(metrics.proposedTotalBuiltupSqm).toBeCloseTo(expPotential, 4);
          expect(metrics.remainingTdrSqm).toBeCloseTo(0, 4);
        });
      }
    }
  });

  describe('2. Road-Width Boundary Conditions', () => {
    const boundaryCases = [
      [0, 'below_9'],
      [8.999, 'below_9'],
      [9, '9_12'],
      [9.001, '9_12'],
      [11.999, '9_12'],
      [12, '12_15'],
      [12.001, '12_15'],
      [14.999, '12_15'],
      [15, '15_24'],
      [15.001, '15_24'],
      [23.999, '15_24'],
      [24, '24_30'],
      [24.001, '24_30'],
      [29.999, '24_30'],
      [30, '30_plus'],
      [30.001, '30_plus'],
      [45, '30_plus']
    ];

    test.each(boundaryCases)('road_width_m = %p maps to %p', (width, expectedBand) => {
      expect(normalizeRoadWidthCategory({ road_width_m: width })).toBe(expectedBand);
    });
  });

  describe('3. Invalid Input Rejection (Engine + API)', () => {
    test('rejects invalid classification types/values without silent fallback', () => {
      for (const bad of ['', null, 123, true, false, 'regular', 'unknown', 'NMC']) {
        const res = validateAreaStatementInputs({ plot_area_sqm: 1000, plot_classification: bad });
        expect(res.valid).toBe(false);
      }
    });

    test('rejects invalid road-width categories and negative road width', () => {
      for (const bad of ['', null, 9, '12-15', 'invalid']) {
        expect(validateAreaStatementInputs({ plot_area_sqm: 1000, road_width_category: bad }).valid).toBe(false);
      }
      expect(validateAreaStatementInputs({ plot_area_sqm: 1000, road_width_m: -1 }).valid).toBe(false);
      expect(validateAreaStatementInputs({ plot_area_sqm: 1000, road_width_category: '9_12', road_width_m: -5 }).valid).toBe(false);
    });

    test('rejects NaN, Infinity, negative plot/dp/proposed, and over-eligibility', () => {
      expect(validateAreaStatementInputs({ plot_area_sqm: NaN }).valid).toBe(false);
      expect(validateAreaStatementInputs({ plot_area_sqm: Infinity }).valid).toBe(false);
      expect(validateAreaStatementInputs({ plot_area_sqm: 'abc' }).valid).toBe(false);
      expect(validateAreaStatementInputs({ plot_area_sqm: -100 }).valid).toBe(false);
      expect(validateAreaStatementInputs({ plot_area_sqm: 100, dp_deductions_sqm: 150 }).valid).toBe(false);
      expect(validateAreaStatementInputs({
        plot_area_sqm: 1000,
        plot_classification: 'nmrda',
        road_width_category: '9_12',
        proposed_paid_fsi_factor: 0.31
      }).valid).toBe(false);
      expect(validateAreaStatementInputs({
        plot_area_sqm: 1000,
        plot_classification: 'nmrda',
        road_width_category: '9_12',
        proposed_regular_tdr_factor: -0.01
      }).valid).toBe(false);
      expect(validateAreaStatementInputs({
        plot_area_sqm: 1000,
        plot_classification: 'nmrda',
        road_width_category: '9_12',
        proposed_regular_tdr_factor: 0.16
      }).valid).toBe(false);
      expect(validateAreaStatementInputs({
        plot_area_sqm: 1000,
        plot_classification: 'nmrda',
        road_width_category: '9_12',
        proposed_slum_tdr_factor: 0.16
      }).valid).toBe(false);
    });

    test('API rejects invalid classification, conflicting is_gunthewari, and unauthorized access', async () => {
      const pid = await createTestProject('Invalid Input API Test');
      await request(app).get(`/api/projects/${pid}/feasibility`).set('Authorization', `Bearer ${adminToken}`);

      const badCls = await request(app)
        .put(`/api/projects/${pid}/feasibility/area`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ plot_classification: 'invalid_cls' });
      expect(badCls.status).toBe(400);

      const conflict = await request(app)
        .put(`/api/projects/${pid}/feasibility/area`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ plot_classification: 'nmrda', is_gunthewari: true });
      expect(conflict.status).toBe(400);

      if (restrictedToken) {
        const unauth = await request(app)
          .put(`/api/projects/${pid}/feasibility/area`)
          .set('Authorization', `Bearer ${restrictedToken}`)
          .send({ plot_classification: 'nmrda' });
        expect(unauth.status).toBe(403);
      }

      const noAuth = await request(app)
        .get(`/api/projects/${pid}/feasibility`);
      expect(noAuth.status).toBe(401);
    });
  });

  describe('4. Database Persistence, Legacy Mapping, Financial Viability & Exports', () => {
    test('Save/reload all 3 classifications, financial viability isolation, and Excel/PDF parity', async () => {
      const pid = await createTestProject('Full E2E Three-Class Audit', '10763.9104'); // 1000 sq.m
      const init = await request(app).get(`/api/projects/${pid}/feasibility`).set('Authorization', `Bearer ${adminToken}`);
      expect(init.status).toBe(200);

      // Set RR rate & salable unit so financial viability has real TDR purchase, premium FSI, and receipts
      const finInit = await request(app)
        .put(`/api/projects/${pid}/feasibility/financial`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          rr_rate_per_sqm: 50000,
          cost_of_construction_rate: 20000,
          tdr_purchase_factor: 0.55,
          salable_units: [{
            unit_name: 'Shop 1',
            carpet_area_sqft: 1000,
            loading_mode: 'fixed_sqft',
            super_buildup_loading_sqft: 200,
            unit_count: 10,
            landowner_unit_count: 0,
            rate_per_sqft: 10000
          }]
        });
      expect(finInit.status).toBe(200);

      const resultsByClass = {};
      for (const cls of CLASSIFICATIONS) {
        const ref = APPROVED_MASTER[cls]['12_15'];
        const saveRes = await request(app)
          .put(`/api/projects/${pid}/feasibility/area`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            plot_classification: cls,
            road_width_category: '12_15',
            proposed_paid_fsi_factor: ref.premiumFsi,
            proposed_regular_tdr_factor: ref.regularTdr,
            proposed_slum_tdr_factor: ref.slumTdr
          });
        expect(saveRes.status).toBe(200);

        const reloadRes = await request(app)
          .get(`/api/projects/${pid}/feasibility`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(reloadRes.status).toBe(200);
        expect(reloadRes.body.statement.plot_classification).toBe(cls);
        expect(reloadRes.body.statement.road_width_category).toBe('12_15');
        expect(reloadRes.body.areaMetrics.classification).toBe(cls);

        const fm = reloadRes.body.financialMetrics;
        expect(fm.netProfit).toBeCloseTo(fm.totalReceipts - fm.totalProjectCost, 2);
        resultsByClass[cls] = reloadRes.body;

        // Excel export check
        const excelRes = await request(app)
          .get(`/api/projects/${pid}/feasibility/export/excel`)
          .set('Authorization', `Bearer ${adminToken}`)
          .buffer(true)
          .parse((res, cb) => {
            const chunks = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => cb(null, Buffer.concat(chunks)));
          });
        expect(excelRes.status).toBe(200);
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(excelRes.body);
        const wsArea = wb.getWorksheet('Area (SQ M)');
        expect(wsArea.getCell('A2').value).toContain(reloadRes.body.areaMetrics.classificationLabel);
        expect(wsArea.getCell('A2').value).toContain('12\u201315 m');
        expect(wsArea.getCell('D11').value).toBe(ref.premiumFsi);
        expect(wsArea.getCell('D12').value).toBe(ref.regularTdr);
        expect(wsArea.getCell('D13').value).toBe(ref.slumTdr);

        // PDF export check
        const pdfRes = await request(app)
          .get(`/api/projects/${pid}/feasibility/export/pdf`)
          .set('Authorization', `Bearer ${adminToken}`)
          .buffer(true)
          .parse((res, cb) => {
            const chunks = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => cb(null, Buffer.concat(chunks)));
          });
        expect(pdfRes.status).toBe(200);
        expect(pdfRes.body.slice(0, 5).toString('utf8')).toBe('%PDF-');
        // Decompress FlateDecode PDF streams to inspect actual rendered text
        const pdfTextChunks = [];
        const rawLatin1 = pdfRes.body.toString('latin1');
        const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
        let match;
        while ((match = streamRegex.exec(rawLatin1)) !== null) {
          try {
            pdfTextChunks.push(zlib.inflateSync(Buffer.from(match[1], 'latin1')).toString('utf8'));
          } catch (_) {
            pdfTextChunks.push(match[1]);
          }
        }
        const rawContent = pdfTextChunks.join('\n');
        // Decode PDFKit hex strings <...> in TJ arrays into readable ASCII/Latin1 text
        const pdfContent = rawContent.replace(/<([0-9a-fA-F]+)>/g, (_, hex) => Buffer.from(hex, 'hex').toString('latin1'))
          .replace(/\]\s*TJ|\)\s*Tj/g, '\n')
          .replace(/<|>|\[\s*|'\s*'|-?\d+\s*/g, (m) => (m.startsWith('-') || /^\d/.test(m) ? '' : m));
        // Simpler: extract all hex-decoded chunks inside [...] TJ
        const decodedLines = [];
        const tjRegex = /\[([\s\S]*?)\]\s*TJ/g;
        let tjMatch;
        while ((tjMatch = tjRegex.exec(rawContent)) !== null) {
          const hexParts = [...tjMatch[1].matchAll(/<([0-9a-fA-F]+)>/g)].map((m) => Buffer.from(m[1], 'hex').toString('latin1'));
          decodedLines.push(hexParts.join(''));
        }
        const pdfText = decodedLines.join('\n');
        expect(pdfText).toContain(reloadRes.body.areaMetrics.classificationLabel);
        expect(pdfText).toContain('Road Width: 12');
        expect(pdfText).toContain('Regular TDR');
        expect(pdfText).toContain('Slum TDR');
        expect(pdfText).not.toContain('Regular Plot Development');
        expect(pdfText).not.toContain('Slum-only');
      }

      // Verify Gunthewari TDR purchase cost is 50% of NMC TDR purchase cost for identical 12_15 fixture
      expect(resultsByClass.gunthewari.financialMetrics.costOfTdrB).toBeCloseTo(
        resultsByClass.nmc.financialMetrics.costOfTdrB * 0.5,
        2
      );
      // Verify NMRDA Premium FSI statutory charge is 0.30/0.50 (60%) of NMC Premium FSI statutory charge
      const nmcPremStat = resultsByClass.nmc.financialMetrics.evaluatedStatutoryCharges.find((s) => s.charge_code === 'PREMIUM_FSI');
      const nmrdaPremStat = resultsByClass.nmrda.financialMetrics.evaluatedStatutoryCharges.find((s) => s.charge_code === 'PREMIUM_FSI');
      expect(nmrdaPremStat.effective_amount).toBeCloseTo(nmcPremStat.effective_amount * 0.6, 2);
    });

    test('Legacy backfill SQL logic maps false -> nmc, true -> gunthewari, never nmrda', () => {
      expect(normalizePlotClassification({ is_gunthewari: false })).toBe('nmc');
      expect(normalizePlotClassification({ is_gunthewari: true })).toBe('gunthewari');
      expect(normalizePlotClassification({})).toBe('nmc');
    });
  });
});
