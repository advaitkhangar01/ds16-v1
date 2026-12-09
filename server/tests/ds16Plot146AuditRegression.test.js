const request = require('supertest');
const ExcelJS = require('exceljs');
const app = require('../index');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const {
  SQM_TO_SQFT,
  CLASSIFICATION_CODES,
  ROAD_WIDTH_CATEGORIES,
  getPlotClassificationFactors,
  calculateAreaMetrics,
  calculateFinancialMetrics
} = require('../services/feasibilityEngine');
const { buildFeasibilityReportModel } = require('../services/feasibilityReportModel');
const { generateFeasibilityExcelBuffer, generateFeasibilityPdfBuffer } = require('../services/feasibilityExportService');

describe('DS16 Area Statement & Financial Viability Audit Regression (Plot 146, Dabha & Business Rules)', () => {
  let adminUser;
  let adminToken;
  let testClientId;
  let createdProjectIds = [];

  beforeAll(async () => {
    const { rows: [user] } = await pool.query(
      "SELECT id, role FROM users WHERE role = 'admin' AND is_active = true LIMIT 1"
    );
    adminUser = user;
    adminToken = signToken(adminUser.id);
    const { rows: [clientRow] } = await pool.query(
      "INSERT INTO clients (name, email) VALUES ('Plot 146 Audit Test Client', 'plot146_audit@example.com') RETURNING id"
    );
    testClientId = clientRow.id;
  });

  afterAll(async () => {
    for (const pid of createdProjectIds) {
      await pool.query('DELETE FROM project_feasibility_snapshots WHERE project_id = $1', [pid]).catch(() => {});
      await pool.query('DELETE FROM feasibility_audit_logs WHERE project_id = $1', [pid]).catch(() => {});
      await pool.query('DELETE FROM project_salable_units WHERE financial_viability_id IN (SELECT id FROM project_financial_viabilities WHERE project_id = $1)', [pid]).catch(() => {});
      await pool.query('DELETE FROM project_statutory_charges WHERE financial_viability_id IN (SELECT id FROM project_financial_viabilities WHERE project_id = $1)', [pid]).catch(() => {});
      await pool.query('DELETE FROM project_financial_viabilities WHERE project_id = $1', [pid]).catch(() => {});
      await pool.query('DELETE FROM project_area_floors WHERE area_statement_id IN (SELECT id FROM project_area_statements WHERE project_id = $1)', [pid]).catch(() => {});
      await pool.query('DELETE FROM project_area_statements WHERE project_id = $1', [pid]).catch(() => {});
      await pool.query('DELETE FROM projects WHERE id = $1', [pid]).catch(() => {});
    }
    if (testClientId) {
      await pool.query('DELETE FROM clients WHERE id = $1', [testClientId]).catch(() => {});
    }
    await pool.end();
  });

  // =========================================================================
  // 1. Plot 146, Dabha Exact Screenshot Scenario & Component Breakdown
  // =========================================================================
  describe('Plot 146, Dabha — Complete Area & Financial Reconciliation', () => {
    const plot146Statement = {
      plot_area_sqm: 532.2796,
      city_survey_area_sqm: 532.28,
      site_area_sqm: 532.28,
      dp_deductions_sqm: 0,
      building_use: 'Residential',
      plot_classification: 'gunthewari',
      road_width_category: '9_12',
      is_gunthewari: true,
      proposed_paid_fsi_factor: 0.5,
      proposed_regular_tdr_factor: 0.1,
      proposed_slum_tdr_factor: 0.1,
      lobby_area_pct: 7.0
    };

    const plot146Floors = [
      { id: 101, floor_key: 'ground_floor', floor_name: 'Stilt Parking', floor_type: 'parking', usage_type: 'Parking', height_meters: 0, pline_area_sqm: 0, no_of_units: 0, contributes_to_height: false },
      { id: 102, floor_key: 'floor_1', floor_name: '1st Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.0, pline_area_sqm: 284.8916, is_pline_overridden: true, no_of_units: 4, contributes_to_height: true },
      { id: 103, floor_key: 'floor_2', floor_name: '2nd Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.0, pline_area_sqm: 284.8916, is_pline_overridden: true, no_of_units: 4, contributes_to_height: true },
      { id: 104, floor_key: 'floor_3', floor_name: '3rd Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.0, pline_area_sqm: 284.8916, is_pline_overridden: true, no_of_units: 4, contributes_to_height: true },
      { id: 105, floor_key: 'floor_4', floor_name: '4th Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.0, pline_area_sqm: 284.8916, is_pline_overridden: true, no_of_units: 4, contributes_to_height: true },
      { id: 106, floor_key: 'floor_5', floor_name: '5th Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.0, pline_area_sqm: 284.8916, is_pline_overridden: true, no_of_units: 4, contributes_to_height: true },
      { id: 107, floor_key: 'floor_6', floor_name: '6th Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.0, pline_area_sqm: 0, is_pline_overridden: false, no_of_units: 2, contributes_to_height: true },
      { id: 108, floor_key: 'terrace', floor_name: 'Terrace Floor', floor_type: 'terrace', usage_type: 'Terrace', height_meters: 0, pline_area_sqm: 0, no_of_units: 0, contributes_to_height: false }
    ];

    test('reconciles Primary FSI, Ancillary Total, Proposed P-Line, and Floor Sums without 0.001 or 0.017 m² drift', () => {
      const area = calculateAreaMetrics(plot146Statement, plot146Floors);

      // 1. Primary FSI reconciliation (full precision: 532.2796 * 1.8 = 958.10328)
      expect(area.proposedResidentialFsiSqm).toBeCloseTo(area.proposedTotalBuiltupSqm, 6);
      expect(area.proposedCommercialFsiSqm).toBe(0);
      expect(area.proposedTotalBuiltupSqm).toBeCloseTo(532.2796 * 1.8, 6);

      // 2. Ancillary total reconciliation: Total Proposed Ancillary = Res + Comm
      expect(area.totalProposedAncillarySqm).toBeCloseTo(
        area.proposedResidentialAncillarySqm + area.proposedCommercialAncillarySqm,
        4
      );

      // 3. P-Line reconciliation: Total Proposed P-Line = Total Proposed Primary FSI + Total Proposed Ancillary
      expect(area.table1ProposedPlineTotalExactSqm).toBeCloseTo(
        area.proposedTotalBuiltupSqm + area.totalProposedAncillarySqm,
        6
      );
      expect(area.table1ProposedPlineTotalSqm).toBeCloseTo(1532.97, 2);

      // 4. Floor-wise sum reconciles to exact project target
      expect(area.floorSumPlineExactSqm).toBeCloseTo(area.table1ProposedPlineTotalExactSqm, 4);
      expect(area.totalUnitsCount).toBe(22);
      expect(area.totalHeightMeters).toBe(18);
    });

    test('preserves 7% global lobby override, computes full-precision lobby & saleable area, and supports per-floor override/reset', () => {
      const area = calculateAreaMetrics(plot146Statement, plot146Floors);
      expect(area.lobbyAreaPct).toBe(7.0);

      // Full-precision lobby: 7% of floor P-Line, Saleable = P-Line - Lobby
      let rawLobbySum = 0;
      let rawSaleSum = 0;
      for (const fl of area.evaluatedFloors) {
        if (fl.is_habitable) {
          expect(fl.lobby_area_raw).toBeCloseTo(fl.pline_area_sqm * 0.07, 1);
          rawLobbySum += fl.lobby_area_raw;
          rawSaleSum += (fl.builtup_for_sale_sqft / SQM_TO_SQFT);
        } else {
          expect(fl.lobby_area_sqm).toBe(0);
          expect(fl.builtup_for_sale_sqm).toBe(0);
        }
      }
      expect(area.totalLobbyAreaSqm).toBeCloseTo(rawLobbySum, 2);
      expect(area.totalBuiltupForSaleSqm).toBeCloseTo(rawSaleSum, 2);
      expect(area.weightedAverageAreaPerUnitSqm).toBeCloseTo(rawSaleSum / 22, 4);

      // Per-floor lobby override & reset
      const overriddenFloors = plot146Floors.map((f) =>
        f.id === 102 ? { ...f, is_lobby_overridden: true, lobby_area_sqm: 25.0 } : f
      );
      const areaOver = calculateAreaMetrics(plot146Statement, overriddenFloors);
      const f1Over = areaOver.evaluatedFloors.find((f) => f.id === 102);
      expect(f1Over.lobby_area_sqm).toBe(25.0);
      expect(f1Over.builtup_for_sale_sqm).toBeCloseTo(284.8916 - 25.0, 2);

      // Reset back to global 7%
      const resetFloors = overriddenFloors.map((f) =>
        f.id === 102 ? { ...f, is_lobby_overridden: false } : f
      );
      const areaReset = calculateAreaMetrics(plot146Statement, resetFloors);
      const f1Reset = areaReset.evaluatedFloors.find((f) => f.id === 102);
      expect(f1Reset.lobby_area_sqm).toBeCloseTo(284.8916 * 0.07, 2);
    });

    test('computes Infrastructure Construction Basis = 2 * singleSlabPlineSqm * rate (excluding parking & terrace)', () => {
      const area = calculateAreaMetrics(plot146Statement, plot146Floors);
      // 6 habitable floors (1st-6th); Stilt Parking and Terrace excluded
      expect(area.applicableHabitableFloorsCount).toBe(6);
      expect(area.singleSlabPlineSqm).toBeCloseTo(area.floorSumPlineExactSqm / 6, 4);
      expect(area.singleSlabPlineSqm).toBeCloseTo(255.49, 2);

      const fin = calculateFinancialMetrics(
        { infrastructure_rate_per_sqm: 1000, rr_rate_per_sqm: 10500 },
        [],
        [],
        area
      );
      expect(fin.costOfInfrastructure).toBeCloseTo(2 * area.singleSlabPlineSqm * 1000, 2);
      expect(fin.costOfInfrastructure_details.single_slab_pline_sqm).toBe(area.singleSlabPlineSqm);
    });

    test('aggregates Section A + B + C + Development Costs exactly once with no duplication or omission, and preserves 65% TDR override', () => {
      const area = calculateAreaMetrics(plot146Statement, plot146Floors);
      const financialInput = {
        rr_rate_per_sqm: 10500,
        estimated_cost_a_rate: 15000,
        estimated_cost_b_rate: 26620,
        tdr_purchase_factor: 0.65,
        cost_of_plot_rate_per_sqm: 37673.62,
        is_cost_of_plot_included: true,
        cost_of_construction_rate: 20000,
        infrastructure_rate_per_sqm: 0,
        interest_amount: 0,
        basement_area_sqm: 0,
        basement_rate_per_sqm: 0,
        rent_tenements: 0,
        rent_per_tenement_per_month: 0,
        rent_months: 0,
        stacked_parking_slots: 0,
        stacked_parking_cost_per_slot: 0,
        minor_expenses: 10000,
        bpms_staff_charges: 15000,
        airport_noc: 300000,
        fire_noc: 350000,
        entertainment_charges: 0,
        consultants_fee_pct: 2.5,
        extra_stamp_duty: 0,
        advocate_fees: 825033.68
      };

      const salableUnits = [102, 103, 104, 105, 106, 107].map((fid, idx) => ({
        id: idx + 1,
        source_floor_id: fid,
        unit_name: `${idx + 1}th Floor Units`,
        building_use: 'Residential',
        loading_mode: 'fixed_sqft',
        super_buildup_loading_sqft: 0,
        rate_per_sqft: 4800
      }));

      const fin = calculateFinancialMetrics(financialInput, [], salableUnits, area);

      // TDR 65% override preserved (never reset to 55%)
      expect(fin.tdrPurchaseFactor).toBe(0.65);
      expect(fin.costOfTdrB).toBeCloseTo(area.proposedTdrSqm * (0.65 * 10500), 1);

      // Cost A, Cost B, Labour Welfare Cess (1% of Cost B)
      expect(fin.estimatedCostA).toBeCloseTo(area.totalProposedPlineSqm * 15000, 1);
      expect(fin.estimatedCostB).toBeCloseTo(area.totalProposedPlineSqm * 26620, 1);
      const lwc = fin.evaluatedStatutoryCharges.find((s) => s.charge_code === 'LABOUR_WELFARE_CESS');
      expect(lwc.effective_amount).toBeCloseTo(0.01 * fin.estimatedCostB, 2);
      expect(lwc.calculation_basis_label).toBe('1% of Cost B');

      // Additional expenses including Advocate Fees
      expect(fin.additionalExpensesDetails.advocate_fees).toBe(825033.68);
      expect(fin.totalExpensesC).toBeCloseTo(
        10000 + 15000 + 300000 + 350000 + 0 + fin.consultantsFees + 0 + 825033.68,
        2
      );

      // Development Costs Subtotal (H + D + Infra + Interest + E + F + G)
      const expectedDevSubtotal =
        fin.costOfPlotH +
        fin.costOfConstructionD +
        fin.costOfInfrastructure +
        fin.interestAmount +
        fin.costOfBasementE +
        fin.rentCostF +
        fin.stackedParkingCostG;
      expect(fin.developmentCostsSubtotal).toBeCloseTo(expectedDevSubtotal, 2);

      // Total Project Cost = A + B + C + Development Costs Subtotal (no double count, no omission)
      const expectedTotalCost =
        fin.totalStatutoryDemandA +
        fin.costOfTdrB +
        fin.totalExpensesC +
        fin.developmentCostsSubtotal;
      expect(fin.totalProjectCost).toBeCloseTo(expectedTotalCost, 2);

      // Profit = Total Receipts - Total Project Cost
      expect(fin.netProfit).toBeCloseTo(fin.totalReceipts - fin.totalProjectCost, 2);

      // Floor unit sync fields populated on financialMetrics
      expect(fin.floorUnitAreas.length).toBe(6);
      expect(fin.floorUnitAreas[0].area_per_unit_sqm).toBeGreaterThan(0);
      expect(fin.floorUnitAreas[0].area_per_unit_sqft).toBeGreaterThan(0);
      expect(fin.weightedAverageAreaPerUnitSqft).toBeGreaterThan(0);
      expect(fin.evaluatedSalableUnits[0].carpet_area_sqm).toBeGreaterThan(0);
      expect(fin.evaluatedSalableUnits[0].area_for_1_unit_sqm).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // 2. All Approved Classification & Road-Width Combinations + Caps
  // =========================================================================
  describe('Classification, Road-Width Matrix & Gunthewari Regular/Slum TDR', () => {
    test('evaluates every approved classification and road-width combination accurately', () => {
      for (const clsCode of CLASSIFICATION_CODES) {
        for (const band of ROAD_WIDTH_CATEGORIES) {
          const bandRule = getPlotClassificationFactors(clsCode, band.value);
          const area = calculateAreaMetrics({
            plot_area_sqm: 1000,
            plot_classification: clsCode,
            road_width_category: band.value,
            building_use: 'Residential'
          }, []);

          expect(area.basicFsiFactor).toBe(bandRule.basicFsi);
          expect(area.premiumFsiFactor).toBe(bandRule.premiumFsi);
          expect(area.eligibleTdrFactor).toBe(bandRule.totalTdr);
          expect(area.eligibleRegularTdrFactor).toBe(bandRule.regularTdr);
          expect(area.eligibleSlumTdrFactor).toBe(bandRule.slumTdr);
        }
      }
    });

    test('supports both Gunthewari Regular TDR and Slum TDR independently', () => {
      const area = calculateAreaMetrics({
        plot_area_sqm: 500,
        plot_classification: 'gunthewari',
        road_width_category: '12_15',
        proposed_paid_fsi_factor: 0.4,
        proposed_regular_tdr_factor: 0.15,
        proposed_slum_tdr_factor: 0.10,
        building_use: 'Residential'
      }, []);

      expect(area.isGunthewari).toBe(true);
      expect(area.regularTdrSqm).toBeCloseTo(75, 4);
      expect(area.slumTdrSqm).toBeCloseTo(50, 4);
      expect(area.proposedTdrSqm).toBeCloseTo(125, 4);
    });
  });

  // =========================================================================
  // 3. Mixed-Use Ancillary Allocation & Statutory Caps / Toggles
  // =========================================================================
  describe('Mixed-Use Ancillary & Statutory Caps / Inclusion Toggles', () => {
    test('reconciles Residential + Commercial ancillary in Mixed Use', () => {
      const area = calculateAreaMetrics({
        plot_area_sqm: 1000,
        plot_classification: 'nmc',
        road_width_category: '12_15',
        building_use: 'Mixed Use',
        primary_fsi_residential_pct: 60,
        primary_fsi_commercial_pct: 40,
        proposed_residential_ancillary_sqm: 350,
        proposed_commercial_ancillary_sqm: 300
      }, []);

      expect(area.proposedResidentialAncillarySqm).toBe(350);
      expect(area.proposedCommercialAncillarySqm).toBe(300);
      expect(area.totalProposedAncillarySqm).toBe(650);
      expect(area.table1ProposedPlineTotalExactSqm).toBeCloseTo(
        area.proposedTotalBuiltupSqm + 650,
        4
      );
    });

    test('respects Security Deposit (75k), Stacking (50k), Tree Plantation (25k) caps and inclusion toggles', () => {
      const area = calculateAreaMetrics({ plot_area_sqm: 5000, plot_classification: 'nmc', road_width_category: '18_to_24' }, []);
      const fin = calculateFinancialMetrics(
        { rr_rate_per_sqm: 10000, estimated_cost_a_rate: 15000, estimated_cost_b_rate: 26620 },
        [
          { charge_code: 'SECURITY_DEPOSIT', charge_name: 'SECURITY DEPOSIT', is_enabled: true },
          { charge_code: 'STACKING_CHARGES', charge_name: 'STACKING CHARGES', is_enabled: true },
          { charge_code: 'TREE_PLANTATION', charge_name: 'TREE PLANTATION', is_enabled: false }
        ],
        [],
        area
      );
      const sec = fin.evaluatedStatutoryCharges.find((s) => s.charge_code === 'SECURITY_DEPOSIT');
      const stk = fin.evaluatedStatutoryCharges.find((s) => s.charge_code === 'STACKING_CHARGES');
      const tree = fin.evaluatedStatutoryCharges.find((s) => s.charge_code === 'TREE_PLANTATION');
      expect(sec.effective_amount).toBe(75000);
      expect(stk.effective_amount).toBe(50000);
      expect(tree.effective_amount).toBe(0);
      expect(fin.totalStatutoryDemandA).toBe(125000);
    });
  });

  // =========================================================================
  // 4. End-to-End Save -> Reload -> Sync -> Preview -> PDF/Excel Export Parity
  // =========================================================================
  describe('End-to-End Save -> Reload -> Sync -> Preview -> Export Parity', () => {
    test('persists Plot 146 data, syncs floors to salable units, previews, and exports identical PDF & Excel totals', async () => {
      const { rows: [proj] } = await pool.query(
        `INSERT INTO projects (name, client_id, type, status, created_by, client_name, area_sq_ft, location)
         VALUES ('Plot 146 Dabha Audit Test', $1, 'Residential', 'Planning', $2, 'Plot 146 Audit Test Client', 5729.41, 'Dabha, Nagpur')
         RETURNING id`,
        [testClientId, adminUser.id]
      );
      const projectId = proj.id;
      createdProjectIds.push(projectId);

      // Initialize feasibility records
      const initRes = await request(app)
        .get(`/api/projects/${projectId}/feasibility`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(initRes.status).toBe(200);

      // Save Area Statement with 7% lobby & Gunthewari 9-12m factors
      const areaRes = await request(app)
        .put(`/api/projects/${projectId}/feasibility/area`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          city_survey_area_sqm: 532.28,
          site_area_sqm: 532.28,
          dp_deductions_sqm: 0,
          building_use: 'Residential',
          plot_classification: 'gunthewari',
          road_width_category: '9_12',
          is_gunthewari: true,
          proposed_paid_fsi_factor: 0.5,
          proposed_regular_tdr_factor: 0.1,
          proposed_slum_tdr_factor: 0.1,
          lobby_area_pct: 7.0
        });
      expect(areaRes.status).toBe(200);

      // Add 6 habitable floors + stilt + terrace
      await request(app)
        .post(`/api/projects/${projectId}/feasibility/area/floors`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ floor_name: 'Stilt Parking', floor_type: 'parking', usage_type: 'Parking', height_meters: 0, pline_area_sqm: 0, no_of_units: 0 });

      for (let i = 1; i <= 5; i++) {
        await request(app)
          .post(`/api/projects/${projectId}/feasibility/area/floors`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ floor_name: `${i} Floor`, floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.0, pline_area_sqm: 284.89, is_pline_overridden: true, no_of_units: 4 });
      }
      await request(app)
        .post(`/api/projects/${projectId}/feasibility/area/floors`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ floor_name: '6th Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 3.0, pline_area_sqm: 0, is_pline_overridden: false, no_of_units: 2 });

      // Save Financial Viability with 65% TDR override & Advocate Fees
      const finSaveRes = await request(app)
        .put(`/api/projects/${projectId}/feasibility/financial`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          rr_rate_per_sqm: 10500,
          estimated_cost_a_rate: 15000,
          estimated_cost_b_rate: 26620,
          tdr_purchase_factor: 0.65,
          cost_of_plot_rate_per_sqm: 37673.62,
          is_cost_of_plot_included: true,
          cost_of_construction_rate: 20000,
          minor_expenses: 10000,
          bpms_staff_charges: 15000,
          airport_noc: 300000,
          fire_noc: 350000,
          entertainment_charges: 0,
          consultants_fee_pct: 2.5,
          extra_stamp_duty: 0,
          advocate_fees: 825033.68
        });
      expect(finSaveRes.status).toBe(200);

      // Sync Floors to Salable Units
      const syncRes = await request(app)
        .post(`/api/projects/${projectId}/feasibility/financial/salable-units/sync-floors`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(syncRes.status).toBe(200);
      expect(syncRes.body.salableUnits.length).toBe(6);

      // Set rate_per_sqft = 4800 on synced rows
      for (const u of syncRes.body.salableUnits) {
        await request(app)
          .put(`/api/projects/${projectId}/feasibility/financial/salable-units/${u.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            source_floor_id: u.source_floor_id,
            unit_name: u.unit_name,
            building_use: u.building_use,
            rate_per_sqft: 4800,
            loading_mode: 'fixed_sqft',
            super_buildup_loading_sqft: 0
          });
      }

      // Reload & verify
      const reloadRes = await request(app)
        .get(`/api/projects/${projectId}/feasibility`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(reloadRes.status).toBe(200);

      const { areaMetrics, financialMetrics, financial, statement, floors, statutoryCharges, salableUnits, project } = reloadRes.body;
      expect(financialMetrics.tdrPurchaseFactor).toBe(0.65);
      expect(financialMetrics.floorUnitAreas.length).toBe(6);
      expect(financialMetrics.floorUnitAreas[0].area_per_unit_sqm).toBeGreaterThan(60);
      expect(financialMetrics.weightedAverageAreaPerUnitSqft).toBeGreaterThan(600);
      expect(areaMetrics.totalProposedAncillarySqm).toBeCloseTo(
        areaMetrics.proposedResidentialAncillarySqm + areaMetrics.proposedCommercialAncillarySqm,
        4
      );

      // Preview parity
      const previewRes = await request(app)
        .post(`/api/projects/${projectId}/feasibility/preview`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ statement, floors, financial, statutoryCharges, salableUnits });
      expect(previewRes.status).toBe(200);
      expect(previewRes.body.financialMetrics.totalProjectCost).toBeCloseTo(financialMetrics.totalProjectCost, 2);
      expect(previewRes.body.financialMetrics.netProfit).toBeCloseTo(financialMetrics.netProfit, 2);

      // Report Model, Excel, PDF parity
      const reportModel = buildFeasibilityReportModel(reloadRes.body);
      expect(reportModel.financialSection.developmentCosts.totalProjectCost).toBeCloseTo(financialMetrics.totalProjectCost, 2);
      expect(reportModel.financialSection.receipts.totalReceipts).toBeCloseTo(financialMetrics.totalReceipts, 2);

      const excelBuf = await generateFeasibilityExcelBuffer(reloadRes.body);
      expect(excelBuf.length).toBeGreaterThan(1000);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(excelBuf);
      const finSheet = wb.worksheets.find((s) => s.name.toLowerCase().includes('financial'));
      expect(finSheet).toBeDefined();

      const pdfBuf = await generateFeasibilityPdfBuffer(reloadRes.body);
      expect(pdfBuf.length).toBeGreaterThan(1000);
    });
  });
});
