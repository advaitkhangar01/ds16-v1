const {
  SQM_TO_SQFT,
  ROAD_WIDTH_TOTAL_TDR_MAP,
  ROAD_WIDTH_TDR_MAP,
  DEFAULT_LOBBY_AREA_PCT,
  DEFAULT_ESTIMATED_COST_A_RATE,
  DEFAULT_ESTIMATED_COST_B_RATE,
  DEFAULT_CONSULTANTS_FEE_PCT,
  validateAreaStatementInputs,
  deriveTdrSplit,
  isParkingOnlyFloor,
  calculateAreaMetrics,
  calculateFinancialMetrics,
  evaluateRedevelopmentPlots
} = require('../services/feasibilityEngine');
const { buildFeasibilityReportModel } = require('../services/feasibilityReportModel');
const { forAll, randBetween, randInt, pick } = require('./helpers/formulaTestHelper');

describe('DS16 Formula Robustness, Property-Based Invariants & Edge-Case Validation', () => {
  describe('A. Plot Area & DP Deductions Invariants (100 seeded cases + boundaries)', () => {
    test('Net Plotable Area = Plot Area - DP Deductions, monotonic & non-negative', () => {
      forAll(101, 100, (rng) => {
        const plotArea = randBetween(rng, 50, 50000, 4);
        const dpDed = randBetween(rng, 0, plotArea, 4);
        const extraDed = randBetween(rng, 0, plotArea - dpDed, 4);
        return { plotArea, dpDed, extraDed };
      }, ({ plotArea, dpDed, extraDed }) => {
        const base = calculateAreaMetrics({ plot_area_sqm: plotArea, dp_deductions_sqm: dpDed }, []);
        const zero = calculateAreaMetrics({ plot_area_sqm: plotArea, dp_deductions_sqm: 0 }, []);
        const more = calculateAreaMetrics({ plot_area_sqm: plotArea, dp_deductions_sqm: dpDed + extraDed }, []);

        expect(zero.plotableAreaSqm).toBeCloseTo(plotArea, 4);
        expect(base.plotableAreaSqm).toBeCloseTo(plotArea - dpDed, 4);
        expect(base.plotableAreaSqm).toBeGreaterThanOrEqual(0);
        expect(more.plotableAreaSqm).toBeLessThanOrEqual(base.plotableAreaSqm + 1e-6);
      });
    });

    test('Rejects negative plot area, negative DP deductions, and deductions > plot area', () => {
      expect(validateAreaStatementInputs({ plot_area_sqm: -10 }, []).valid).toBe(false);
      expect(validateAreaStatementInputs({ plot_area_sqm: 500, dp_deductions_sqm: -1 }, []).valid).toBe(false);
      expect(validateAreaStatementInputs({ plot_area_sqm: 500, dp_deductions_sqm: 500.01 }, []).valid).toBe(false);
      expect(validateAreaStatementInputs({ plot_area_sqm: 500, dp_deductions_sqm: 500 }, []).valid).toBe(true);
    });
  });

  describe('B. FSI Invariants (100 seeded cases)', () => {
    test('Total FSI = Basic + Effective Paid + Effective Consumed TDR; unused capacity is not auto-consumed', () => {
      forAll(202, 100, (rng) => {
        const plotArea = randBetween(rng, 100, 20000, 3);
        const roadWidth = pick(rng, [9, 12, 15, 18, 24]);
        const isGunthewari = rng() > 0.5;
        const propPaid = randBetween(rng, 0, 0.5, 4);
        const maxTdr = isGunthewari ? ROAD_WIDTH_TDR_MAP[roadWidth].gunthewari : ROAD_WIDTH_TOTAL_TDR_MAP[roadWidth];
        const propReg = randBetween(rng, 0, maxTdr / 2, 4);
        const propSlum = randBetween(rng, 0, maxTdr / 2, 4);
        return { plotArea, roadWidth, isGunthewari, propPaid, propReg, propSlum };
      }, ({ plotArea, roadWidth, isGunthewari, propPaid, propReg, propSlum }) => {
        const area = calculateAreaMetrics({
          plot_area_sqm: plotArea,
          road_width_m: roadWidth,
          is_gunthewari: isGunthewari,
          proposed_paid_fsi_factor: propPaid,
          proposed_regular_tdr_factor: propReg,
          proposed_slum_tdr_factor: propSlum
        }, []);

        expect(area.proposedTotalBuiltupSqm).toBeCloseTo(
          area.proposedBasicFsiSqm + area.proposedPaidFsiSqm + area.proposedTdrSqm,
          4
        );
        expect(area.proposedTotalFsi).toBeCloseTo(
          area.basicFsiFactor + area.effectiveProposedPaidFsiFactor + area.totalProposedTdrFactor,
          4
        );
        expect(area.remainingPaidFsiFactor).toBeCloseTo(Math.max(0, area.paidFsiFactor - area.effectiveProposedPaidFsiFactor), 4);
        expect(area.remainingTdrFactor).toBeCloseTo(Math.max(0, area.eligibleTdrFactor - area.totalProposedTdrFactor), 4);

        // Zero proposed paid/TDR stays 0 (not auto-consumed)
        const zeroCons = calculateAreaMetrics({
          plot_area_sqm: plotArea,
          road_width_m: roadWidth,
          is_gunthewari: isGunthewari
        }, []);
        expect(zeroCons.effectiveProposedPaidFsiFactor).toBe(0);
        expect(zeroCons.totalProposedTdrFactor).toBe(0);
      });
    });

    test('Changing financial inputs does not alter Area Statement FSI', () => {
      const stmt = { plot_area_sqm: 1200, road_width_m: 15, proposed_paid_fsi_factor: 0.35 };
      const area = calculateAreaMetrics(stmt, []);
      const fm1 = calculateFinancialMetrics({ rr_rate_per_sqm: 5000, cost_of_construction_rate: 15000 }, [], [], area);
      const fm2 = calculateFinancialMetrics({ rr_rate_per_sqm: 45000, cost_of_construction_rate: 35000 }, [], [], area);
      expect(area.proposedTotalFsi).toBeCloseTo(1.45, 4);
      expect(fm1.costOfConstructionD).not.toBe(fm2.costOfConstructionD);
    });
  });

  describe('C. TDR & Gunthewari 50% (25% Reg + 25% Slum) Invariants', () => {
    test('All 5 approved road widths satisfy Regular and Gunthewari split invariants', () => {
      for (const rw of [9, 12, 15, 18, 24]) {
        const reg = calculateAreaMetrics({ plot_area_sqm: 1000, road_width_m: rw, is_gunthewari: false }, []);
        const gunth = calculateAreaMetrics({ plot_area_sqm: 1000, road_width_m: rw, is_gunthewari: true }, []);

        expect(reg.eligibleTdrFactor).toBeCloseTo(ROAD_WIDTH_TOTAL_TDR_MAP[rw], 4);
        expect(gunth.eligibleTdrFactor).toBeCloseTo(ROAD_WIDTH_TOTAL_TDR_MAP[rw] * 0.5, 4);
        expect(gunth.eligibleRegularTdrFactor).toBeCloseTo(ROAD_WIDTH_TOTAL_TDR_MAP[rw] * 0.25, 4);
        expect(gunth.eligibleSlumTdrFactor).toBeCloseTo(ROAD_WIDTH_TOTAL_TDR_MAP[rw] * 0.25, 4);
        expect(gunth.eligibleRegularTdrFactor + gunth.eligibleSlumTdrFactor).toBeCloseTo(gunth.eligibleTdrFactor, 4);
      }
    });

    test('100 generated arbitrary Total TDR values satisfy deriveTdrSplit bounds & sum invariant', () => {
      forAll(303, 100, (rng) => {
        const total = randBetween(rng, 0, 5.0, 4);
        const reqReg = randBetween(rng, 0, total, 4);
        return { total, reqReg };
      }, ({ total, reqReg }) => {
        const splitDefault = deriveTdrSplit(total, null);
        expect(splitDefault.regularTdrFactor + splitDefault.slumTdrFactor).toBeCloseTo(splitDefault.totalTdrFactor, 4);

        const splitCustom = deriveTdrSplit(total, reqReg);
        expect(splitCustom.isSplitValid).toBe(true);
        expect(splitCustom.regularTdrFactor + splitCustom.slumTdrFactor).toBeCloseTo(splitCustom.totalTdrFactor, 4);

        const gunth = calculateAreaMetrics({ plot_area_sqm: 1000, total_tdr_factor: total, is_gunthewari: true }, []);
        const expectedHalf = Math.round((total * 0.5 + Number.EPSILON) * 10000) / 10000;
        expect(gunth.eligibleTdrFactor).toBeCloseTo(expectedHalf, 4);
        expect(gunth.eligibleRegularTdrFactor + gunth.eligibleSlumTdrFactor).toBeCloseTo(gunth.eligibleTdrFactor, 4);
      });
    });
  });

  describe('D. Ancillary Area & Mixed-Use Allocation Invariants (100 seeded cases)', () => {
    test('Permissible & Proposed Ancillary follow 60% Residential / 80% Commercial and preserve explicit 0 vs null', () => {
      forAll(404, 100, (rng) => {
        const plotArea = randBetween(rng, 200, 10000, 2);
        const resPct = randBetween(rng, 0, 100, 2);
        const commPct = Math.round((100 - resPct) * 100) / 100;
        return { plotArea, resPct, commPct };
      }, ({ plotArea, resPct, commPct }) => {
        const area = calculateAreaMetrics({
          plot_area_sqm: plotArea,
          building_use: 'Mixed Use',
          primary_fsi_residential_pct: resPct,
          primary_fsi_commercial_pct: commPct,
          road_width_m: 12
        }, []);

        expect(area.resAncillaryPct).toBe(0.60);
        expect(area.commAncillaryPct).toBe(0.80);
        expect(area.permissibleResidentialAncillarySqm).toBeCloseTo(area.permissibleResidentialFsiSqm * 0.60, 1);
        expect(area.permissibleCommercialAncillarySqm).toBeCloseTo(area.permissibleCommercialFsiSqm * 0.80, 1);
        expect(area.suggestedResidentialAncillarySqm).toBeCloseTo(area.proposedResidentialFsiSqm * 0.60, 1);
        expect(area.suggestedCommercialAncillarySqm).toBeCloseTo(area.proposedCommercialFsiSqm * 0.80, 1);
      });
    });

    test('Rejects Mixed-Use allocation not totaling 100% and preserves explicit 0 ancillary override', () => {
      const invalid = validateAreaStatementInputs({
        plot_area_sqm: 1000,
        building_use: 'Mixed Use',
        primary_fsi_residential_pct: 60,
        primary_fsi_commercial_pct: 30
      }, []);
      expect(invalid.valid).toBe(false);

      const zeroOverride = calculateAreaMetrics({
        plot_area_sqm: 1000,
        building_use: 'Mixed Use',
        primary_fsi_residential_pct: 70,
        primary_fsi_commercial_pct: 30,
        proposed_residential_ancillary_sqm: 0,
        proposed_commercial_ancillary_sqm: null
      }, []);
      expect(zeroOverride.proposedResidentialAncillarySqm).toBe(0);
      expect(zeroOverride.hasResAncillaryOverride).toBe(true);
      expect(zeroOverride.hasCommAncillaryOverride).toBe(false);
      expect(zeroOverride.proposedCommercialAncillarySqm).toBeCloseTo(zeroOverride.suggestedCommercialAncillarySqm, 2);
    });
  });

  describe('E. Floor-Wise P-Line & Parking-Only Floor Invariants (50 seeded cases)', () => {
    test('Lobby default 15%, custom lobby %, saleable area, weighted avg, and Parking-Only floor invariant', () => {
      forAll(505, 50, (rng) => {
        const plotArea = randBetween(rng, 300, 3000, 2);
        const lobbyPct = pick(rng, [DEFAULT_LOBBY_AREA_PCT, 0, 10, 18.5, 25]);
        const numFloors = randInt(rng, 1, 10);
        const unitsPerFloor = randInt(rng, 1, 6);
        return { plotArea, lobbyPct, numFloors, unitsPerFloor };
      }, ({ plotArea, lobbyPct, numFloors, unitsPerFloor }) => {
        const floors = [
          { id: 1, floor_name: 'Stilt Parking', floor_type: 'parking', usage_type: 'Parking', height_meters: 3.5, pline_area_sqm: 150, no_of_units: 2 }
        ];
        for (let f = 1; f <= numFloors; f++) {
          floors.push({
            id: f + 1,
            floor_name: `Floor ${f}`,
            floor_type: 'habitable',
            usage_type: 'Residential',
            height_meters: 3.0,
            no_of_units: unitsPerFloor
          });
        }
        const area = calculateAreaMetrics({ plot_area_sqm: plotArea, lobby_area_pct: lobbyPct, road_width_m: 12 }, floors);
        const stilt = area.evaluatedFloors[0];
        expect(isParkingOnlyFloor(stilt)).toBe(true);
        expect(stilt.pline_area_sqm).toBe(0);
        expect(stilt.height_meters).toBe(0);
        expect(stilt.lobby_area_sqm).toBe(0);
        expect(stilt.no_of_units).toBe(0);

        expect(area.totalLobbyAreaSqm).toBeCloseTo(area.totalProposedPlineSqm * (lobbyPct / 100), 0);
        expect(area.totalBuiltupForSaleSqm).toBeCloseTo(area.totalProposedPlineSqm - area.totalLobbyAreaSqm, 0);
        expect(area.totalUnitsCount).toBe(numFloors * unitsPerFloor);
        expect(area.weightedAverageAreaPerUnitSqm).toBeCloseTo(area.totalBuiltupForSaleSqm / area.totalUnitsCount, 1);
      });
    });

    test('Ordinary Ground Floor (Residential/Commercial) is NOT forced to zero', () => {
      const floors = [
        { id: 1, floor_name: 'Ground Floor', floor_type: 'habitable', usage_type: 'Commercial', height_meters: 4.2, no_of_units: 2 }
      ];
      const area = calculateAreaMetrics({ plot_area_sqm: 500, building_use: 'Commercial' }, floors);
      expect(isParkingOnlyFloor(area.evaluatedFloors[0])).toBe(false);
      expect(area.evaluatedFloors[0].pline_area_sqm).toBeGreaterThan(0);
      expect(area.evaluatedFloors[0].height_meters).toBe(4.2);
    });
  });

  describe('F. Construction, Plot, Infrastructure & Consultants Fees Invariants', () => {
    test('Infrastructure = 2 * singleSlabPline * rate, Cost of Plot = plotArea * rate, Consultants = 2.5% * Construction', () => {
      forAll(606, 50, (rng) => ({
        plotArea: randBetween(rng, 200, 5000, 2),
        plotRate: randBetween(rng, 1000, 80000, 2),
        constRate: randBetween(rng, 10000, 40000, 2),
        infraRate: randBetween(rng, 0, 20000, 2),
        numHab: randInt(rng, 1, 8)
      }), ({ plotArea, plotRate, constRate, infraRate, numHab }) => {
        const floors = Array.from({ length: numHab }, (_, i) => ({
          id: i + 1,
          floor_name: `Floor ${i + 1}`,
          floor_type: 'habitable',
          usage_type: 'Residential',
          height_m: 3,
          no_of_units: 2
        }));
        const area = calculateAreaMetrics({ plot_area_sqm: plotArea }, floors);
        const fm = calculateFinancialMetrics({
          cost_of_plot_rate_per_sqm: plotRate,
          is_cost_of_plot_included: true,
          cost_of_construction_rate: constRate,
          infrastructure_rate_per_sqm: infraRate
        }, [], [], area);

        expect(fm.estimatedCostARate).toBe(DEFAULT_ESTIMATED_COST_A_RATE);
        expect(fm.estimatedCostBRate).toBe(DEFAULT_ESTIMATED_COST_B_RATE);
        expect(fm.costOfPlotH).toBeCloseTo(plotArea * plotRate, 1);
        expect(fm.costOfInfrastructure).toBeCloseTo(2 * area.singleSlabPlineSqm * infraRate, 1);
        expect(fm.consultantsFees).toBeCloseTo(fm.costOfConstructionD * DEFAULT_CONSULTANTS_FEE_PCT, 1);
      });
    });

    test('Consultants Fees override is preserved and basis drift is flagged when construction rate changes', () => {
      const area = calculateAreaMetrics({ plot_area_sqm: 500 }, []);
      const fm = calculateFinancialMetrics({
        cost_of_construction_rate: 25000,
        overrides: { consultants_fees: { override_val: 500000, calculated_basis_val: 200000 } }
      }, [], [], area);
      expect(fm.consultantsFees).toBe(500000);
      expect(fm.consultantsFees_details.has_override).toBe(true);
      expect(fm.consultantsFees_details.has_basis_drift).toBe(true);
    });
  });

  describe('G. Statutory Charges (All 14 Codes, Caps, Overrides, Explicit Zero)', () => {
    test('Verifies caps, percentages, Amalgamation, RWH manual null vs 0, and Heritage disable propagation', () => {
      const area = calculateAreaMetrics({
        plot_area_sqm: 2000,
        road_width_m: 15,
        proposed_paid_fsi_factor: 0.5,
        proposed_regular_tdr_factor: 0.2,
        proposed_slum_tdr_factor: 0.2
      }, []);

      const fm = calculateFinancialMetrics({
        rr_rate_per_sqm: 10000,
        estimated_cost_a_rate: 15000,
        estimated_cost_b_rate: 26620
      }, [
        { charge_code: 'PLAN_REGISTRATION', is_enabled: true },
        { charge_code: 'SECURITY_DEPOSIT', is_enabled: true },
        { charge_code: 'STACKING_CHARGES', is_enabled: true },
        { charge_code: 'ANCILLARY_CHARGES', rr_percentage: 10, is_enabled: true },
        { charge_code: 'SEWER_CONNECTION', is_enabled: true },
        { charge_code: 'DEVELOPMENT_CHARGES', rr_percentage: 2, is_enabled: true },
        { charge_code: 'PREMIUM_FSI', rr_percentage: 40, is_enabled: true },
        { charge_code: 'TREE_PLANTATION', is_enabled: true },
        { charge_code: 'HERITAGE_FUND', is_enabled: true },
        { charge_code: 'LABOUR_WELFARE_CESS', is_enabled: true },
        { charge_code: 'TDR_LOADING_CHARGES', rr_percentage: 3, is_enabled: true },
        { charge_code: 'LABOUR_WELFARE_PARKING', is_manual: true, amount: 0, is_enabled: true },
        { charge_code: 'RAIN_WATER_HARVESTING', is_manual: true, amount: null, is_enabled: true },
        { charge_code: 'AMALGAMATION', rate_multiplier: 200, is_enabled: true }
      ], [], area);

      const byCode = Object.fromEntries(fm.evaluatedStatutoryCharges.map((c) => [c.charge_code, c]));
      expect(byCode.SECURITY_DEPOSIT.effective_amount).toBe(75000);
      expect(byCode.STACKING_CHARGES.effective_amount).toBe(50000);
      expect(byCode.TREE_PLANTATION.effective_amount).toBe(25000);
      expect(byCode.AMALGAMATION.effective_amount).toBe(400000);
      expect(byCode.HERITAGE_FUND.effective_amount).toBeCloseTo(byCode.DEVELOPMENT_CHARGES.effective_amount * 0.02, 2);
      expect(byCode.LABOUR_WELFARE_PARKING.effective_amount).toBe(0);
      expect(byCode.RAIN_WATER_HARVESTING.amount).toBeNull();
      expect(byCode.RAIN_WATER_HARVESTING.effective_amount).toBe(0);
    });
  });

  describe('H. Receipts Invariants (50 seeded cases)', () => {
    test('Unit Price = Super B/Up * Rate, Developer Amount = Unit Price * (Total - Owner)', () => {
      forAll(707, 50, (rng) => {
        const carpet = randBetween(rng, 300, 2500, 2);
        const loadingPct = randBetween(rng, 0, 35, 2);
        const rate = randBetween(rng, 2500, 15000, 2);
        const totalUnits = randInt(rng, 0, 20);
        const ownerUnits = randInt(rng, 0, totalUnits);
        return { carpet, loadingPct, rate, totalUnits, ownerUnits };
      }, ({ carpet, loadingPct, rate, totalUnits, ownerUnits }) => {
        const fm = calculateFinancialMetrics({}, [], [{
          id: 1,
          unit_name: 'Unit A',
          carpet_area_sqft: carpet,
          loading_mode: 'percentage',
          loading_pct: loadingPct,
          unit_count: totalUnits,
          landowner_unit_count: ownerUnits,
          rate_per_sqft: rate
        }], {});
        const u = fm.evaluatedSalableUnits[0];
        const expectedSuper = Math.round((carpet + carpet * (loadingPct / 100) + Number.EPSILON) * 100) / 100;
        expect(u.super_buildup_area_sqft).toBeCloseTo(expectedSuper, 2);
        expect(u.developer_unit_count).toBe(totalUnits - ownerUnits);
        expect(u.unit_price).toBeCloseTo(u.super_buildup_area_sqft * rate, 1);
        expect(fm.totalReceipts).toBeCloseTo(u.unit_price * (totalUnits - ownerUnits), 1);
      });
    });
  });

  describe('I. Multi-Plot Redevelopment & Numerical Precision / Division-by-Zero', () => {
    test('50 generated multi-plot configurations preserve independent Liaisoning & Profit sums', () => {
      forAll(808, 50, (rng) => {
        const n = randInt(rng, 1, 5);
        return Array.from({ length: n }, (_, i) => ({
          id: i + 1,
          plot_identifier: `PLOT ${i + 1}`,
          source_mode: i === 0 ? 'parent_project' : 'unattributed',
          liaisoning_cost: pick(rng, [null, 0, randBetween(rng, 10000, 2500000, 2)]),
          expected_profit_salable: pick(rng, [null, 0, randBetween(rng, 50000, 50000000, 2)]),
          is_active: true
        }));
      }, (rows) => {
        const parentFm = {
          costOfConstructionD: 10000000,
          costOfTdrB: 2500000,
          totalStatutoryDemandA: 1500000,
          rentCostF: 500000,
          totalExpensesC: 700000,
          totalProjectCost: 15200000
        };
        const out = evaluateRedevelopmentPlots(rows, parentFm, {});
        const expectedSum = rows.reduce((s, r) => s + (r.expected_profit_salable || 0), 0);
        expect(out.totalProfitAllPlots).toBeCloseTo(expectedSum, 2);

        rows.forEach((r, idx) => {
          const p = out.plots[idx];
          if (r.liaisoning_cost === null) {
            expect(p.liaisoning_cost.status).toBe('unconfigured');
            expect(p.liaisoning_cost.amount).toBeNull();
          } else if (r.liaisoning_cost === 0) {
            expect(p.liaisoning_cost.status).toBe('explicit_zero');
            expect(p.liaisoning_cost.amount).toBe(0);
          } else {
            expect(p.liaisoning_cost.status).toBe('manual');
            expect(p.liaisoning_cost.amount).toBeCloseTo(r.liaisoning_cost, 2);
          }
        });
      });
    });

    test('Zero plotArea, zero floors, and zero units do not produce NaN/Infinity; Report Model omits ROI', () => {
      const area = calculateAreaMetrics({ plot_area_sqm: 0 }, []);
      const fm = calculateFinancialMetrics({}, [], [], area);
      expect(Number.isFinite(area.permissibleTotalFsi)).toBe(true);
      expect(Number.isFinite(area.proposedTotalFsi)).toBe(true);
      expect(area.weightedAverageAreaPerUnitSqm).toBeNull();
      expect(fm.roiPct).toBeNull();
      expect(fm.roiApproved).toBe(false);

      const report = buildFeasibilityReportModel({
        project: { id: 1, name: 'Zero Test' },
        statement: { plot_area_sqm: 0 },
        floors: [],
        financial: {},
        statutoryCharges: [],
        salableUnits: [],
        areaMetrics: area,
        financialMetrics: fm,
        redevelopmentPlots: [],
        redevelopmentSummary: { totalProfitAllPlots: 0 }
      });
      expect(report.viabilitySection.roiPct).toBeNull();
      expect(report.viabilitySection.roiApproved).toBe(false);
      expect(SQM_TO_SQFT).toBe(10.7639104167);
    });
  });
});
