const fs = require('fs');
const path = require('path');
const {
  SQM_TO_SQFT,
  calculateAreaMetrics,
  calculateFinancialMetrics
} = require('../services/feasibilityEngine');

const FIXTURES_DIR = path.resolve(__dirname, 'fixtures', 'excel-golden-master');
const fixtureFiles = fs.readdirSync(FIXTURES_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort();

describe('Excel Golden-Master Parity Harness (Sample Financial Viability Asolkar Sir.xlsx)', () => {
  test('Golden-master fixtures exist', () => {
    expect(fixtureFiles.length).toBeGreaterThanOrEqual(3);
  });

  for (const file of fixtureFiles) {
    const fixture = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, file), 'utf8'));

    describe(`${fixture.id}: ${fixture.description}`, () => {
      const { statement, floors = [], financial, statutoryItems = [], salableUnits = [] } = fixture.ds16_inputs;
      const areaMetrics = calculateAreaMetrics(statement, floors);
      const finMetrics = calculateFinancialMetrics(financial, statutoryItems, salableUnits, areaMetrics);

      const expArea = fixture.excel_outputs.area_sqm;
      const expSqft = fixture.excel_outputs.area_sqft;
      const expFin = fixture.excel_outputs.financial;

      test('Area Statement (SQ M) matches Excel', () => {
        expect(areaMetrics.plotableAreaSqm).toBeCloseTo(expArea.plotable_area_sqm.value, 4);
        expect(areaMetrics.permissibleFsiSqm).toBeCloseTo(expArea.permissible_basic_sqm.value, 4);
        expect(areaMetrics.permissiblePaidFsiSqm).toBeCloseTo(expArea.permissible_paid_sqm.value, 4);
        expect(areaMetrics.permissibleTdrSqm).toBeCloseTo(expArea.permissible_tdr_sqm.value, 4);
        expect(areaMetrics.permissibleTotalBuiltupSqm).toBeCloseTo(expArea.permissible_builtup_sqm.value, 4);
        expect(areaMetrics.permissibleTotalFsi).toBeCloseTo(expArea.permissible_total_fsi.value, 4);
        expect(areaMetrics.permissibleResidentialAncillarySqm).toBeCloseTo(expArea.permissible_res_ancillary_sqm.value, 4);
        expect(areaMetrics.permissiblePlineTotalSqm).toBeCloseTo(expArea.permissible_pline_sqm.value, 4);

        expect(areaMetrics.proposedBasicFsiSqm).toBeCloseTo(expArea.proposed_basic_sqm.value, 4);
        expect(areaMetrics.proposedPaidFsiSqm).toBeCloseTo(expArea.proposed_paid_sqm.value, 4);
        expect(areaMetrics.proposedTdrSqm).toBeCloseTo(expArea.proposed_tdr_sqm.value, 4);
        expect(areaMetrics.proposedTotalBuiltupSqm).toBeCloseTo(expArea.proposed_builtup_sqm.value, 4);
        expect(areaMetrics.proposedTotalFsi).toBeCloseTo(expArea.proposed_total_fsi.value, 4);
        expect(areaMetrics.proposedResidentialAncillarySqm).toBeCloseTo(expArea.proposed_res_ancillary_sqm.value, 4);
        expect(areaMetrics.table1ProposedPlineTotalSqm).toBeCloseTo(expArea.proposed_pline_sqm.value, 2);
      });

      test('Area Statement (SQ ft) conversion uses exact Excel 10.764 factor', () => {
        expect(SQM_TO_SQFT).toBe(10.764);
        expect(areaMetrics.plotableAreaSqm * SQM_TO_SQFT).toBeCloseTo(expSqft.plotable_area_sqft.value, 3);
        expect(areaMetrics.permissiblePlineTotalSqm * SQM_TO_SQFT).toBeCloseTo(expSqft.permissible_pline_sqft.value, 3);
        expect(areaMetrics.table1ProposedPlineTotalExactSqm * SQM_TO_SQFT).toBeCloseTo(expSqft.proposed_pline_sqft.value, 3);
      });

      test('Financial Viability Cost A, Cost B, Statutory Charges, Categories A-H, and Total Cost match Excel', () => {
        expect(finMetrics.estimatedCostA).toBeCloseTo(expFin.cost_a.value, 2);
        expect(finMetrics.estimatedCostB).toBeCloseTo(expFin.cost_b.value, 2);

        const chargeByCode = Object.fromEntries(
          finMetrics.evaluatedStatutoryCharges.map((c) => [c.charge_code, c.effective_amount])
        );

        for (const [code, expectedObj] of Object.entries(expFin.charges)) {
          expect(chargeByCode[code]).toBeCloseTo(expectedObj.value, 2);
        }

        expect(finMetrics.totalStatutoryDemandA).toBeCloseTo(expFin.category_a_nmc_demand.value, 2);
        expect(finMetrics.costOfTdrB).toBeCloseTo(expFin.category_b_cost_of_tdr.value, 2);
        expect(finMetrics.totalExpensesC).toBeCloseTo(expFin.category_c_expenses.value, 2);
        expect(finMetrics.costOfConstructionD).toBeCloseTo(expFin.category_d_construction.value, 2);
        expect(finMetrics.rentCostF).toBeCloseTo(expFin.category_f_rent.value, 2);
        expect(finMetrics.stackedParkingCostG).toBeCloseTo(expFin.category_g_stacked_parking.value, 2);
        expect(finMetrics.costOfPlotH).toBeCloseTo(expFin.category_h_cost_of_plot.value, 2);
        expect(finMetrics.totalProjectCost).toBeCloseTo(expFin.total_project_cost.value, 2);
      });
    });
  }

  describe('Phase 3 & 6 Mandatory Scenarios: Edge Cases, Reconciliations, Receipts & Traceability', () => {
    test('Zero values & empty optional fields produce 0 without NaN or fallback constants', () => {
      const area = calculateAreaMetrics({
        plot_area_sqm: 300,
        dp_deductions_sqm: 0,
        plot_classification: 'nmc',
        road_width_category: 'below_9',
        building_use: 'Residential'
      }, []);
      expect(area.plotableAreaSqm).toBe(300);
      expect(area.permissiblePaidFsiSqm).toBe(0);
      expect(area.permissibleTdrSqm).toBe(0);
      expect(area.proposedPaidFsiSqm).toBe(0);
      expect(area.proposedTdrSqm).toBe(0);

      const fin = calculateFinancialMetrics({
        rr_rate_per_sqm: 24340,
        parking_area_sqm: 0,
        cost_of_construction_rate: 0,
        cost_of_plot_rate_per_sqm: 0,
        basement_area_sqm: 0,
        rent_tenements: 0,
        rent_per_tenement_per_month: 0,
        rent_months: 0,
        stacked_parking_slots: 0,
        stacked_parking_cost_per_slot: 0,
        bpms_staff_charges: 0,
        airport_noc: 0,
        fire_noc: 0,
        entertainment_charges: 0,
        extra_stamp_duty: 0
      }, [], [], area);

      expect(Number.isFinite(fin.totalProjectCost)).toBe(true);
      expect(fin.costOfTdrB).toBe(0);
      expect(fin.totalExpensesC).toBe(0);
      expect(fin.costOfConstructionD).toBe(0);
      expect(fin.costOfBasementE).toBe(0);
      expect(fin.rentCostF).toBe(0);
      expect(fin.stackedParkingCostG).toBe(0);
      expect(fin.costOfPlotH).toBe(0);
    });

    test('Commercial (80%) and Mixed Use Ancillary Separation', () => {
      const commArea = calculateAreaMetrics({
        plot_area_sqm: 500,
        dp_deductions_sqm: 0,
        plot_classification: 'nmc',
        road_width_category: '12_15',
        building_use: 'Commercial'
      }, []);
      // Permissible builtup = 500 * (1.1 + 0.5 + 0.65) = 1125; Commercial ancillary 80% = 900; P-Line = 2025
      expect(commArea.permissibleCommercialAncillarySqm).toBeCloseTo(900, 4);
      expect(commArea.permissibleResidentialAncillarySqm).toBe(0);
      expect(commArea.permissiblePlineTotalSqm).toBeCloseTo(2025, 4);
    });

    test('Hidden-row Dividing Factor (1.6) & Paid FSI Required Reconciliation (Area (SQ M)!F33:F39)', () => {
      const floors = [
        { id: 1, floor_name: 'Ground Floor', floor_type: 'parking', height_meters: 0, pline_area_sqm: 0, is_active: true },
        { id: 2, floor_name: 'First Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 2.85, pline_area_sqm: 135.863, is_pline_overridden: true, lobby_area_sqm: 19.64, is_lobby_overridden: true, is_active: true },
        { id: 3, floor_name: 'Second Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 2.85, pline_area_sqm: 135.863, is_pline_overridden: true, lobby_area_sqm: 19.64, is_lobby_overridden: true, is_active: true },
        { id: 4, floor_name: 'Third Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 2.85, pline_area_sqm: 135.863, is_pline_overridden: true, lobby_area_sqm: 19.64, is_lobby_overridden: true, is_active: true },
        { id: 5, floor_name: 'Fourth Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 2.85, pline_area_sqm: 135.863, is_pline_overridden: true, lobby_area_sqm: 19.64, is_lobby_overridden: true, is_active: true },
        { id: 6, floor_name: 'Fifth Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 2.85, pline_area_sqm: 135.863, is_pline_overridden: true, lobby_area_sqm: 19.64, is_lobby_overridden: true, is_active: true },
        { id: 7, floor_name: 'Sixth Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 2.85, pline_area_sqm: 135.863, is_pline_overridden: true, lobby_area_sqm: 19.64, is_lobby_overridden: true, is_active: true },
        { id: 8, floor_name: 'Seventh Floor', floor_type: 'habitable', usage_type: 'Residential', height_meters: 2.85, pline_area_sqm: 135.863, is_pline_overridden: true, lobby_area_sqm: 19.64, is_lobby_overridden: true, is_active: true }
      ];
      const area = calculateAreaMetrics({
        plot_area_sqm: 270,
        dp_deductions_sqm: 0,
        plot_classification: 'nmc',
        road_width_category: '12_15',
        building_use: 'Residential',
        existing_builtup_area_sqm: 0,
        dividing_factor: 1.6,
        recon_tdr_factor: 0.3
      }, floors);

      const expectedSum = 7 * 135.863; // 951.041
      expect(area.reconciliations.proposed_after_existing_sqm).toBeCloseTo(expectedSum, 4);
      expect(area.reconciliations.dividing_result_sqm).toBeCloseTo(expectedSum / 1.6, 4);
      expect(area.reconciliations.ancillary_reconciliation_sqm).toBeCloseTo(expectedSum - expectedSum / 1.6, 4);
      expect(area.reconciliations.basic_fsi_recon_sqm).toBeCloseTo(297, 4);
      expect(area.reconciliations.tdr_recon_sqm).toBeCloseTo(81, 4);
      expect(area.reconciliations.paid_fsi_required_sqm).toBeCloseTo(expectedSum / 1.6 - 297 - 81, 4);
      expect(area.reconciliations.margin_m).toBeCloseTo((7 * 2.85) / 5, 2);
    });

    test('Receipts, Loading (fixed & inherited), Super Built-up, Unit Price & Profit match Excel 10.764', () => {
      const area = calculateAreaMetrics({
        plot_area_sqm: 270,
        dp_deductions_sqm: 0,
        plot_classification: 'nmc',
        road_width_category: '12_15',
        proposed_paid_fsi_factor: 0.5,
        proposed_tdr_factor: 0.545,
        building_use: 'Residential'
      }, []);

      const salableUnits = [
        {
          id: 1,
          unit_type: 'RESIDENTIAL UNITS 01',
          carpet_area_sqm: 151.0175 + 135.49, // Area (SQ M)!F68 + F69
          loading_mode: 'fixed_sqft',
          super_buildup_loading_sqft: 300,
          unit_count: 3,
          landowner_unit_count: 0,
          rate_per_sqft: 6000
        }
      ];

      const fin = calculateFinancialMetrics({
        rr_rate_per_sqm: 24340,
        estimated_cost_a_rate: 15000,
        estimated_cost_b_rate: 26620,
        parking_area_sqm: 225,
        cost_of_construction_rate: 20000,
        cost_of_plot_rate_per_sqm: 50000,
        is_cost_of_plot_included: true,
        rent_tenements: 3,
        rent_per_tenement_per_month: 15000,
        rent_months: 24,
        stacked_parking_slots: 10,
        stacked_parking_cost_per_slot: 200000,
        bpms_staff_charges: 100000,
        airport_noc: 25000,
        fire_noc: 500000,
        entertainment_charges: 300000,
        extra_stamp_duty: 0,
        consultants_fee_pct: 0
      }, [], salableUnits, area);

      // Excel FINANCIAL VIABILITY!D50=3083.96673, E50=3383.96673, H50=20303800.38, I50=60911401.14
      const u = fin.evaluatedSalableUnits[0];
      expect(u.carpet_area_sqft).toBeCloseTo(3083.97, 2);
      expect(u.super_buildup_area_sqft).toBeCloseTo(3383.97, 2);
      expect(fin.totalReceipts).toBeCloseTo(60911401.14, 0);
      expect(fin.netProfit).toBeCloseTo(fin.totalReceipts - fin.totalProjectCost, 2);
    });

    test('Manual overrides are preserved and Calculation Traceability metadata is populated', () => {
      const area = calculateAreaMetrics({
        plot_area_sqm: 270,
        dp_deductions_sqm: 0,
        plot_classification: 'nmc',
        road_width_category: '12_15',
        proposed_paid_fsi_factor: 0.5,
        proposed_tdr_factor: 0.545,
        building_use: 'Residential'
      }, []);

      const fin = calculateFinancialMetrics({
        rr_rate_per_sqm: 24340,
        overrides: {
          statutory_DEVELOPMENT_CHARGES: { override_val: 500000, calculated_basis_val: 451088.35 },
          cost_of_plot: { override_val: 8100000, calculated_basis_val: 13500000 }
        }
      }, [], [], area);

      const devCharge = fin.evaluatedStatutoryCharges.find((c) => c.charge_code === 'DEVELOPMENT_CHARGES');
      expect(devCharge.has_override).toBe(true);
      expect(devCharge.effective_amount).toBe(500000);
      expect(fin.costOfPlotH).toBe(8100000);

      // Phase 7 Traceability checks
      expect(area.calculationTrace.plotable_area_sqm.excelCell).toBe('Area (SQ M)!E10');
      expect(area.calculationTrace.proposed_pline_sqm.excelCell).toBe('Area (SQ M)!F18');
      expect(fin.calculationTrace.total_project_cost.excelCell).toBe('FINANCIAL VIABILITY!J43');
      expect(fin.calculationTrace.category_h_cost_of_plot.manualOverrideStatus).toBe(true);
      expect(fin.calculationTrace.timestamp).toBeTruthy();
    });
  });
});
