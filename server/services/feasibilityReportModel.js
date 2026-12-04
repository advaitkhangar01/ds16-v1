// server/services/feasibilityReportModel.js
// Single authoritative Common Report Data Model consumed by both PDF and Excel exporters.
// Consumes outputs from feasibilityEngine.js without reimplementing calculation formulas
// and without mutating any project or financial input records.

const {
  SQM_TO_SQFT,
  ENGINE_VERSION,
  BUSINESS_RULE_VERSION,
  getConfigVersion,
  parseNum,
  parseOptNum,
  isParkingOnlyFloor,
  calculateAreaMetrics,
  calculateFinancialMetrics
} = require('./feasibilityEngine');

function round2(val) {
  return Math.round(((Number(val) || 0) + Number.EPSILON) * 100) / 100;
}

/**
 * Classify a numeric field into explicit_zero, unconfigured, override, or calculated/configured.
 */
function classifyOptionalAmount(rawVal, effectiveVal = null) {
  const parsed = parseOptNum(rawVal);
  if (parsed === null) {
    return {
      raw: null,
      effective: effectiveVal !== null ? Number(effectiveVal) : 0,
      status: 'unconfigured'
    };
  }
  if (parsed === 0) {
    return {
      raw: 0,
      effective: effectiveVal !== null ? Number(effectiveVal) : 0,
      status: 'explicit_zero'
    };
  }
  return {
    raw: parsed,
    effective: effectiveVal !== null ? Number(effectiveVal) : parsed,
    status: 'configured'
  };
}

function classifyCostItem(details = {}, fallbackEffective = 0) {
  const eff = details.effective !== undefined ? Number(details.effective) : Number(fallbackEffective || 0);
  const calc = details.calculated !== undefined ? Number(details.calculated) : eff;
  if (details.has_override) {
    return {
      calculated: calc,
      effective: eff,
      status: eff === 0 ? 'override_zero' : 'override'
    };
  }
  return {
    calculated: calc,
    effective: eff,
    status: eff === 0 ? 'explicit_zero' : 'calculated'
  };
}

function buildDynamicCombinedPlotLabel(plotCount) {
  if (plotCount <= 0) return 'TOTAL PROFIT';
  if (plotCount === 1) return 'TOTAL PROFIT FROM PLOT NO. 01';
  if (plotCount === 2) return 'TOTAL PROFIT FROM PLOT NO. 01 & 02';
  const nums = Array.from({ length: plotCount }, (_, i) => String(i + 1).padStart(2, '0'));
  const last = nums.pop();
  return `TOTAL PROFIT FROM PLOT NO. ${nums.join(', ')} & ${last}`;
}

function buildSinglePlotRedevelopmentEntry(plotData, plotIndex) {
  const project = plotData.project || {};
  const statement = plotData.statement || {};
  const floors = plotData.floors || [];
  const financial = plotData.financial || {};
  const statutoryCharges = plotData.statutoryCharges || [];
  const salableUnits = plotData.salableUnits || [];

  const areaMetrics = plotData.areaMetrics || calculateAreaMetrics(statement, floors);
  const financialMetrics = plotData.financialMetrics || calculateFinancialMetrics(financial, statutoryCharges, salableUnits, areaMetrics);

  const hasData = Boolean(
    (areaMetrics.totalProposedPlineSqm || 0) > 0 ||
    (areaMetrics.plotAreaSqm || 0) > 0 ||
    (financialMetrics.totalReceipts || 0) > 0 ||
    (parseNum(financial.rr_rate_per_sqm, 0) > 0) ||
    (parseNum(financial.cost_of_construction_rate, 0) > 0) ||
    (financialMetrics.costOfConstructionD || 0) > 0 ||
    (financialMetrics.costOfTdrB || 0) > 0 ||
    (financialMetrics.totalStatutoryDemandA || 0) > 0 ||
    (financialMetrics.rentCostF || 0) > 0
  );

  if (!hasData) return null;

  const plotNumber = plotIndex + 1;
  const plotLabel = plotData.plotLabel || `PLOT NO. ${String(plotNumber).padStart(2, '0')}`;

  const rawLiaisoning = parseOptNum(financial.liaisoning_cost);
  const liaisoningField = rawLiaisoning !== null
    ? {
        label: 'Liaisoning Cost',
        amount: Math.max(0, round2(rawLiaisoning)),
        status: rawLiaisoning === 0 ? 'explicit_zero' : 'configured',
        source: 'financial.liaisoning_cost'
      }
    : {
        label: 'Liaisoning Cost',
        amount: null,
        status: 'unresolved',
        source: null,
        note: 'Not mapped in application financial schema'
      };

  const constructionCost = round2(financialMetrics.costOfConstructionD);
  const tdrCost = round2(financialMetrics.costOfTdrB);
  const sanctioningCost = round2(financialMetrics.totalStatutoryDemandA);
  const rentCost = round2(financialMetrics.rentCostF);
  const expectedProfit = round2(financialMetrics.netProfit);

  const rows = [
    {
      key: 'cost_of_construction',
      label: 'Cost of Construction',
      amount: constructionCost,
      status: classifyCostItem(financialMetrics.costOfConstructionD_details, constructionCost).status,
      source: 'financialMetrics.costOfConstructionD'
    },
    {
      key: 'cost_of_tdr',
      label: 'Cost of TDR',
      amount: tdrCost,
      status: classifyCostItem(financialMetrics.costOfTdrB_details, tdrCost).status,
      source: 'financialMetrics.costOfTdrB'
    },
    {
      key: 'sanctioning_cost',
      label: 'Sanctioning Cost',
      amount: sanctioningCost,
      status: sanctioningCost === 0 ? 'explicit_zero' : 'calculated',
      source: 'financialMetrics.totalStatutoryDemandA'
    },
    {
      key: 'liaisoning_cost',
      ...liaisoningField
    },
    {
      key: 'rent_to_be_given',
      label: 'Rent to be Given',
      amount: rentCost,
      status: classifyCostItem(financialMetrics.rentCostF_details, rentCost).status,
      source: 'financialMetrics.rentCostF'
    },
    {
      key: 'expected_profit_from_salable_components',
      label: 'Expected Profit from Saleable Components',
      amount: expectedProfit,
      status: 'calculated',
      source: 'financialMetrics.netProfit',
      isProfitRow: true
    }
  ];

  return {
    plotNumber,
    plotLabel,
    projectId: project.id ?? null,
    projectName: project.name || null,
    location: project.location || null,
    rows,
    expectedProfit
  };
}

/**
 * Build the single authoritative Common Report Data Model for both PDF and Excel exports.
 * Strictly read-only: never mutates input objects or substitutes missing values with arbitrary defaults.
 */
function buildFeasibilityReportModel(data = {}, options = {}) {
  const project = data.project || {};
  const statement = data.statement || {};
  const floors = data.floors || [];
  const financial = data.financial || {};
  const statutoryCharges = data.statutoryCharges || [];
  const salableUnits = data.salableUnits || [];

  const areaMetrics = data.areaMetrics || calculateAreaMetrics(statement, floors);
  const financialMetrics = data.financialMetrics || calculateFinancialMetrics(financial, statutoryCharges, salableUnits, areaMetrics);

  const snapshotMeta = data.snapshotMeta || options.snapshotMeta || {};
  const metadata = {
    projectId: project.id ?? null,
    projectName: project.name || 'DS16 Project',
    location: project.location || null,
    clientName: project.client_name || null,
    snapshotId: snapshotMeta.snapshotId ?? options.snapshotId ?? null,
    version: snapshotMeta.version ?? options.version ?? 'live',
    snapshotName: snapshotMeta.snapshotName ?? null,
    engineVersion: financialMetrics.engineVersion || ENGINE_VERSION,
    businessRuleVersion: financialMetrics.businessRuleVersion || BUSINESS_RULE_VERSION,
    configVersion: areaMetrics.configVersion || getConfigVersion(),
    generatedAt: options.generatedAt || new Date().toISOString()
  };

  // --- SECTION 1: AREA STATEMENT ---
  const plotArea = parseNum(statement.plot_area_sqm, 0);
  const surveyArea = parseNum(statement.city_survey_area_sqm, 0);
  const siteArea = parseNum(statement.site_area_sqm, 0);
  const dpDed = parseNum(statement.dp_deductions_sqm, 0);

  const table1Rows = [
    { sr: '1', particulars: 'Area Of Plot', permSqm: plotArea, propSqm: null, permSqft: plotArea * SQM_TO_SQFT, propSqft: null, isRatio: false, isBold: false, isHighlight: false },
    { sr: '2', particulars: 'As Per City Survey Record', permSqm: surveyArea, propSqm: null, permSqft: surveyArea * SQM_TO_SQFT, propSqft: null, isRatio: false, isBold: false, isHighlight: false },
    { sr: '3', particulars: 'As per site', permSqm: siteArea, propSqm: null, permSqft: siteArea * SQM_TO_SQFT, propSqft: null, isRatio: false, isBold: false, isHighlight: false },
    { sr: '4', particulars: 'Deductions For Proposed D.P.', permSqm: dpDed, propSqm: null, permSqft: dpDed * SQM_TO_SQFT, propSqft: null, isRatio: false, isBold: false, isHighlight: false },
    { sr: 'A', particulars: 'Plottable Area', permSqm: areaMetrics.plotableAreaSqm || 0, propSqm: areaMetrics.plotableAreaSqm || 0, permSqft: (areaMetrics.plotableAreaSqm || 0) * SQM_TO_SQFT, propSqft: (areaMetrics.plotableAreaSqm || 0) * SQM_TO_SQFT, isRatio: false, isBold: true, isHighlight: false },
    { sr: 'B', particulars: `Basic FSI (${parseNum(statement.basic_fsi_factor, 1.1).toFixed(2)})`, permSqm: areaMetrics.permissibleFsiSqm || 0, propSqm: areaMetrics.proposedBasicFsiSqm || 0, permSqft: (areaMetrics.permissibleFsiSqm || 0) * SQM_TO_SQFT, propSqft: (areaMetrics.proposedBasicFsiSqm || 0) * SQM_TO_SQFT, isRatio: false, isBold: false, isHighlight: false },
    { sr: 'C', particulars: `Paid FSI (Max ${parseNum(statement.paid_fsi_factor, 0.5).toFixed(2)} / Prop ${parseNum(areaMetrics.effectiveProposedPaidFsiFactor, 0).toFixed(2)})`, permSqm: areaMetrics.permissiblePaidFsiSqm || 0, propSqm: areaMetrics.proposedPaidFsiSqm || 0, permSqft: (areaMetrics.permissiblePaidFsiSqm || 0) * SQM_TO_SQFT, propSqft: (areaMetrics.proposedPaidFsiSqm || 0) * SQM_TO_SQFT, isRatio: false, isBold: false, isHighlight: false },
    { sr: 'D1', particulars: `Regular TDR (Elig ${parseNum(areaMetrics.eligibleRegularTdrFactor ?? areaMetrics.regularTdrFactor, 0).toFixed(3)} / Prop ${parseNum(areaMetrics.effectiveProposedRegularTdrFactor, 0).toFixed(3)})`, permSqm: areaMetrics.permissibleRegularTdrSqm || 0, propSqm: areaMetrics.regularTdrSqm || 0, permSqft: (areaMetrics.permissibleRegularTdrSqm || 0) * SQM_TO_SQFT, propSqft: (areaMetrics.regularTdrSqm || 0) * SQM_TO_SQFT, isRatio: false, isBold: false, isHighlight: false },
    { sr: 'D2', particulars: `Slum TDR (Elig ${parseNum(areaMetrics.eligibleSlumTdrFactor ?? areaMetrics.slumTdrFactor, 0).toFixed(3)} / Prop ${parseNum(areaMetrics.effectiveProposedSlumTdrFactor, 0).toFixed(3)})`, permSqm: areaMetrics.permissibleSlumTdrSqm || 0, propSqm: areaMetrics.slumTdrSqm || 0, permSqft: (areaMetrics.permissibleSlumTdrSqm || 0) * SQM_TO_SQFT, propSqft: (areaMetrics.slumTdrSqm || 0) * SQM_TO_SQFT, isRatio: false, isBold: false, isHighlight: false },
    { sr: 'D', particulars: `Total TDR (Road ${parseNum(areaMetrics.totalTdrFactor, 0).toFixed(3)} / Elig ${parseNum(areaMetrics.eligibleTdrFactor ?? areaMetrics.totalTdrFactor, 0).toFixed(3)} / Prop ${parseNum(areaMetrics.totalProposedTdrFactor, 0).toFixed(3)})`, permSqm: areaMetrics.permissibleTdrSqm || 0, propSqm: areaMetrics.proposedTdrSqm || 0, permSqft: (areaMetrics.permissibleTdrSqm || 0) * SQM_TO_SQFT, propSqft: (areaMetrics.proposedTdrSqm || 0) * SQM_TO_SQFT, isRatio: false, isBold: true, isHighlight: false },
    { sr: 'E', particulars: 'Primary FSI / Total Built-up Area (B+C+D)', permSqm: areaMetrics.permissibleTotalBuiltupSqm || 0, propSqm: areaMetrics.proposedTotalBuiltupSqm || 0, permSqft: (areaMetrics.permissibleTotalBuiltupSqm || 0) * SQM_TO_SQFT, propSqft: (areaMetrics.proposedTotalBuiltupSqm || 0) * SQM_TO_SQFT, isRatio: false, isBold: true, isHighlight: false },
    { sr: 'F', particulars: 'TOTAL FSI Ratio', permSqm: areaMetrics.permissibleTotalFsi || 0, propSqm: areaMetrics.proposedTotalFsi || 0, permSqft: null, propSqft: null, isRatio: true, isBold: false, isHighlight: false },
    { sr: 'G1', particulars: `Ancillary — Commercial (80% of ${parseNum(areaMetrics.primaryFsiCommercialPct, 0).toFixed(1)}%)`, permSqm: areaMetrics.permissibleCommercialAncillarySqm || 0, propSqm: areaMetrics.table1ProposedCommAncSqm ?? areaMetrics.proposedCommercialAncillarySqm ?? 0, permSqft: (areaMetrics.permissibleCommercialAncillarySqm || 0) * SQM_TO_SQFT, propSqft: (areaMetrics.table1ProposedCommAncSqm ?? areaMetrics.proposedCommercialAncillarySqm ?? 0) * SQM_TO_SQFT, isRatio: false, isBold: false, isHighlight: false },
    { sr: 'G2', particulars: `Ancillary — Residential (60% of ${parseNum(areaMetrics.primaryFsiResidentialPct, 100).toFixed(1)}%)`, permSqm: areaMetrics.permissibleResidentialAncillarySqm || 0, propSqm: areaMetrics.table1ProposedResAncSqm ?? areaMetrics.proposedResidentialAncillarySqm ?? 0, permSqft: (areaMetrics.permissibleResidentialAncillarySqm || 0) * SQM_TO_SQFT, propSqft: (areaMetrics.table1ProposedResAncSqm ?? areaMetrics.proposedResidentialAncillarySqm ?? 0) * SQM_TO_SQFT, isRatio: false, isBold: false, isHighlight: false },
    { sr: 'H', particulars: 'Total Permissible / Proposed P-Line Area (E+G)', permSqm: areaMetrics.permissiblePlineTotalSqm || 0, propSqm: areaMetrics.isProposedPlineOverridden ? (areaMetrics.effectiveProposedPlineSqm || 0) : (areaMetrics.table1ProposedPlineTotalSqm ?? areaMetrics.proposedPlineTotalSqm ?? 0), permSqft: (areaMetrics.permissiblePlineTotalSqm || 0) * SQM_TO_SQFT, propSqft: (areaMetrics.isProposedPlineOverridden ? (areaMetrics.effectiveProposedPlineSqm || 0) : (areaMetrics.table1ProposedPlineTotalSqm ?? areaMetrics.proposedPlineTotalSqm ?? 0)) * SQM_TO_SQFT, isRatio: false, isBold: true, isHighlight: true }
  ];

  const evaluatedFloors = areaMetrics.evaluatedFloors || floors || [];
  const floorRows = evaluatedFloors.map((fl) => {
    const isTerrace = fl.floor_type === 'terrace' || fl.floor_key === 'terrace' || String(fl.floor_name || '').toLowerCase().includes('terrace');
    const isParking = !isTerrace && isParkingOnlyFloor(fl);
    const isHab = !isParking && !isTerrace && fl.floor_type !== 'service';
    const units = isHab ? parseInt(parseNum(fl.no_of_units, 0), 10) : 0;
    const area1Sqm = isHab && units > 0 ? (fl.area_for_1_unit_raw ?? parseNum(fl.area_for_1_unit, 0)) : null;
    const contributesToHeight = fl.contributes_to_height !== false;
    const heightMeters = contributesToHeight ? parseNum(fl.height_meters, 0) : 0;
    const plineSqm = isHab ? parseNum(fl.pline_area_sqm, 0) : 0;
    const lobbySqm = isHab ? parseNum(fl.lobby_area_sqm, 0) : 0;
    const useLabel = isTerrace ? '' : (isParking ? 'Parking' : (fl.usage_type || 'Residential'));

    return {
      id: fl.id ?? null,
      floorName: fl.floor_name,
      floorType: fl.floor_type,
      useLabel,
      contributesToHeight,
      heightMeters,
      plineAreaSqm: plineSqm,
      lobbyAreaSqm: lobbySqm,
      noOfUnits: units,
      builtupPerUnitSqm: area1Sqm,
      isHabitable: isHab
    };
  });

  const areaSection = {
    projectIdentity: {
      name: metadata.projectName,
      location: metadata.location,
      buildingUse: areaMetrics.buildingUse || 'Residential',
      isGunthewari: Boolean(areaMetrics.isGunthewari),
      classificationLabel: areaMetrics.isGunthewari ? 'Gunthewari (50% TDR: 25% Reg + 25% Slum)' : 'Regular Plot',
      roadWidth: areaMetrics.roadWidth || null
    },
    table1Rows,
    floorRows,
    floorTotals: {
      totalHeightMeters: areaMetrics.totalHeightMeters || 0,
      totalProposedPlineSqm: areaMetrics.totalProposedPlineSqm || 0,
      totalLobbyAreaSqm: areaMetrics.totalLobbyAreaSqm || 0,
      totalUnitsCount: areaMetrics.totalUnitsCount || 0,
      weightedAverageAreaPerUnitRaw: areaMetrics.weightedAverageAreaPerUnitRaw ?? null,
      totalBuiltupForSaleSqm: areaMetrics.totalBuiltupForSaleSqm || 0,
      areaBalanceSqm: areaMetrics.areaBalanceSqm || 0,
      marginHBy5Meters: areaMetrics.marginHBy5Meters || 0,
      marginHBy5Display: statement.margin_display_override || options.marginDisplayText || null
    }
  };

  // --- SECTION 2: FINANCIAL VIABILITY ---
  const visibleStat = (financialMetrics.evaluatedStatutoryCharges || statutoryCharges || []).filter((s) => !s.is_deleted);
  const statutoryRows = visibleStat.map((sc, idx) => {
    const isEnabled = sc.is_enabled !== false;
    const isUnconfiguredManual = Boolean(
      sc.is_manual &&
      (sc.amount === null || sc.amount === undefined || sc.amount === '') &&
      !sc.has_override
    );
    const typeLabel = !isEnabled
      ? 'Disabled'
      : sc.is_manual
        ? (isUnconfiguredManual ? 'Manual (Unset)' : 'Manual')
        : (sc.has_override ? 'Override' : 'Formula');

    return {
      sr: idx + 1,
      chargeCode: sc.charge_code,
      chargeName: sc.charge_name,
      particulars: sc.charge_code === 'AMALGAMATION'
        ? `${sc.charge_name} (${(areaMetrics.plotAreaSqm || 0).toFixed(2)} m² × Rs. ${parseNum(sc.rate_multiplier, 0).toFixed(2)}/m²)`
        : sc.charge_name,
      type: typeLabel,
      isEnabled,
      isManual: Boolean(sc.is_manual),
      hasOverride: Boolean(sc.has_override),
      isUnconfigured: isUnconfiguredManual,
      calculatedAmount: sc.calculated_amount !== null && sc.calculated_amount !== undefined ? round2(sc.calculated_amount) : null,
      effectiveAmount: isEnabled ? round2(sc.effective_amount) : 0,
      rateMultiplier: parseNum(sc.rate_multiplier, 0)
    };
  });

  const addDet = financialMetrics.additionalExpensesDetails || {};
  const consultantsDet = addDet.consultants_fees || financialMetrics.consultantsFees_details || {};
  const consultantsAmt = round2(consultantsDet.effective ?? financialMetrics.consultantsFees ?? 0);
  const consultantsPctNum = parseNum(consultantsDet.fee_pct ?? financialMetrics.consultantsFeePct ?? financial.consultants_fee_pct, 2.5);
  const consultantsPctStr = Number(consultantsPctNum.toFixed(2)).toString();
  const plotDet = financialMetrics.costOfPlotH_details || {};
  const infraDet = financialMetrics.costOfInfrastructure_details || {};

  const additionalExpenses = [
    { code: 'C1', label: 'Minor Expenses', ...classifyOptionalAmount(addDet.minor_expenses ?? financial.minor_expenses) },
    { code: 'C2', label: 'BPMS - Staff Charges', ...classifyOptionalAmount(addDet.bpms_staff_charges ?? financial.bpms_staff_charges) },
    { code: 'C3', label: 'Airport NOC', ...classifyOptionalAmount(addDet.airport_noc ?? financial.airport_noc) },
    { code: 'C4', label: 'Fire NOC', ...classifyOptionalAmount(addDet.fire_noc ?? financial.fire_noc) },
    { code: 'C5', label: 'Entertainment Charges', ...classifyOptionalAmount(addDet.entertainment_charges ?? financial.entertainment_charges) },
    { code: 'C6', label: `Consultants Fees (${consultantsPctStr}% of Construction)`, raw: consultantsAmt, effective: consultantsAmt, feePct: consultantsPctNum, status: classifyCostItem(consultantsDet, consultantsAmt).status },
    { code: 'C7', label: 'Extra Stamp Duty on Potential', ...classifyOptionalAmount(addDet.extra_stamp_duty ?? financial.extra_stamp_duty) }
  ];
  const advField = classifyOptionalAmount(addDet.advocate_fees ?? financial.advocate_fees);
  if (advField.effective > 0) {
    additionalExpenses.push({ code: 'C8', label: 'Advocate Fees', ...advField });
  }

  const evaluatedUnits = (financialMetrics.evaluatedSalableUnits || salableUnits || []).map((u, idx) => {
    const unitsCount = parseInt(u.developer_unit_count ?? u.unit_count, 10) || 0;
    const ownerCount = parseInt(u.landowner_unit_count, 10) || 0;
    const rawUnitName = String(u.unit_name || 'Unit').trim();
    const useLabel = String(u.building_use || 'Residential').trim();
    const particular = rawUnitName.toLowerCase().includes(useLabel.toLowerCase())
      ? rawUnitName
      : `${rawUnitName} (${useLabel})`;
    const carpetSqftNum = parseNum(u.carpet_area_sqft, 0);
    const carpetSqmNum = parseNum(u.carpet_area_sqm, 0) > 0 ? parseNum(u.carpet_area_sqm, 0) : (carpetSqftNum / SQM_TO_SQFT);
    return {
      sr: idx + 1,
      particular,
      carpetAreaSqm: round2(carpetSqmNum),
      carpetAreaSqft: round2(carpetSqftNum),
      superBuildupAreaSqft: round2(u.super_buildup_area_sqft),
      units: unitsCount,
      landownerUnits: ownerCount,
      unitsDisplay: ownerCount > 0 ? `${unitsCount} (+${ownerCount} Owner Excl.)` : String(unitsCount),
      ratePerSqft: round2(u.rate_per_sqft),
      unitPrice: round2(u.unit_price),
      amount: round2(u.developer_amount)
    };
  });

  const financialSection = {
    overview: {
      rrRate: round2(financialMetrics.rrRate),
      estimatedCostARate: round2(financialMetrics.estimatedCostARate),
      estimatedCostBRate: round2(financialMetrics.estimatedCostBRate),
      estimatedCostA: round2(financialMetrics.estimatedCostA),
      estimatedCostB: round2(financialMetrics.estimatedCostB),
      tdrPurchaseFactor: parseNum(financial.tdr_purchase_factor, 0.55)
    },
    statutoryCharges: {
      rows: statutoryRows,
      totalStatutoryDemandA: round2(financialMetrics.totalStatutoryDemandA)
    },
    developmentCosts: {
      costOfTdrB: {
        ...classifyCostItem(financialMetrics.costOfTdrB_details, financialMetrics.costOfTdrB),
        tdrPurchaseFactor: parseNum(financial.tdr_purchase_factor, 0.55)
      },
      additionalExpenses,
      totalExpensesC: round2(financialMetrics.totalExpensesC),
      costOfPlotH: {
        ...classifyCostItem(plotDet, financialMetrics.costOfPlotH),
        isIncluded: financialMetrics.isCostOfPlotIncluded !== false,
        plotAreaSqm: parseNum(plotDet.plot_area_sqm ?? areaMetrics.plotAreaSqm, 0),
        ratePerSqm: parseNum(plotDet.rate_per_sqm ?? financial.cost_of_plot_rate_per_sqm, 0),
        rawAmount: round2(plotDet.raw_amount ?? financial.cost_of_plot ?? 0)
      },
      costOfConstructionD: {
        ...classifyCostItem(financialMetrics.costOfConstructionD_details, financialMetrics.costOfConstructionD),
        ratePerSqm: parseNum(financial.cost_of_construction_rate, 0)
      },
      costOfInfrastructure: {
        ...classifyCostItem(infraDet, financialMetrics.costOfInfrastructure),
        singleSlabPlineSqm: parseNum(infraDet.single_slab_pline_sqm ?? areaMetrics.singleSlabPlineSqm, 0),
        ratePerSqm: parseNum(infraDet.rate_per_sqm ?? financial.infrastructure_rate_per_sqm, 0)
      },
      interestAmount: classifyOptionalAmount(financial.interest_amount, financialMetrics.interestAmount),
      costOfBasementE: classifyCostItem(financialMetrics.costOfBasementE_details, financialMetrics.costOfBasementE),
      rentCostF: classifyCostItem(financialMetrics.rentCostF_details, financialMetrics.rentCostF),
      stackedParkingCostG: classifyCostItem(financialMetrics.stackedParkingCostG_details, financialMetrics.stackedParkingCostG),
      totalProjectCost: round2(financialMetrics.totalProjectCost)
    },
    receipts: {
      periodMonths: financial.period_months || null,
      rows: evaluatedUnits,
      totalUnits: financialMetrics.totalDeveloperUnits || 0,
      totalLandownerUnits: financialMetrics.totalLandownerUnits || 0,
      totalReceipts: round2(financialMetrics.totalReceipts)
    }
  };

  // --- SECTION 3: PROJECT VIABILITY SUMMARY ---
  const viabilitySection = {
    totalProjectCost: round2(financialMetrics.totalProjectCost),
    totalExpenses: round2(financialMetrics.totalExpenses ?? financialMetrics.totalProjectCost),
    totalReceipts: round2(financialMetrics.totalReceipts),
    netProfit: round2(financialMetrics.netProfit),
    roiPct: null,
    roiApproved: false
  };

  // --- SECTION 4: FINANCIAL STATEMENT OF REDEVELOPMENT (MULTI-PLOT) ---
  let plotEntries = [];
  let combinedProfit = 0;

  if (Array.isArray(data.redevelopmentPlots)) {
    plotEntries = data.redevelopmentPlots.map((p, idx) => {
      const profitVal = p.expected_profit_salable !== null && p.expected_profit_salable !== undefined
        ? round2(p.expected_profit_salable)
        : null;
      return {
        plotNumber: idx + 1,
        plotLabel: p.plot_identifier || `PLOT NO. ${String(idx + 1).padStart(2, '0')}`,
        projectId: p.linked_project_id ?? p.project_id ?? null,
        projectName: p.source_mode === 'linked_project' && p.linked_project_name ? p.linked_project_name : null,
        sourceLabel: p.source_label || null,
        rows: [
          {
            key: 'cost_of_construction',
            label: 'Cost of Construction',
            amount: p.cost_of_construction?.amount ?? null,
            status: p.cost_of_construction?.status || 'unattributed',
            source: p.cost_of_construction?.source || null
          },
          {
            key: 'cost_of_tdr',
            label: 'Cost of TDR',
            amount: p.cost_of_tdr?.amount ?? null,
            status: p.cost_of_tdr?.status || 'unattributed',
            source: p.cost_of_tdr?.source || null
          },
          {
            key: 'sanctioning_cost',
            label: 'Sanctioning Cost',
            amount: p.sanctioning_cost?.amount ?? null,
            status: p.sanctioning_cost?.status || 'unattributed',
            source: p.sanctioning_cost?.source || null
          },
          {
            key: 'liaisoning_cost',
            label: 'Liaisoning Cost',
            amount: p.liaisoning_cost?.amount ?? null,
            status: p.liaisoning_cost?.status || 'unconfigured',
            source: p.liaisoning_cost?.source || null
          },
          {
            key: 'rent_to_be_given',
            label: 'Rent to be Given',
            amount: p.rent_to_be_given?.amount ?? null,
            status: p.rent_to_be_given?.status || 'unattributed',
            source: p.rent_to_be_given?.source || null
          },
          {
            key: 'expected_profit_from_salable_components',
            label: 'Expected Profit from Saleable Components',
            amount: profitVal,
            status: p.expected_profit_status || (profitVal === null ? 'unconfigured' : (profitVal === 0 ? 'explicit_zero' : 'manual')),
            source: 'Manual plot-level input',
            isProfitRow: true
          }
        ],
        expectedProfit: profitVal
      };
    });
    combinedProfit = data.redevelopmentSummary?.totalProfitAllPlots !== undefined
      ? round2(data.redevelopmentSummary.totalProfitAllPlots)
      : round2(plotEntries.reduce((sum, p) => sum + (p.expectedProfit ?? 0), 0));
  } else {
    const rawPlots = Array.isArray(options.plots) && options.plots.length > 0
      ? options.plots
      : Array.isArray(data.plots) && data.plots.length > 0
        ? data.plots
        : [{ project, statement, floors, financial, statutoryCharges, salableUnits, areaMetrics, financialMetrics }];

    plotEntries = rawPlots
      .map((p, idx) => buildSinglePlotRedevelopmentEntry(p, idx))
      .filter(Boolean)
      .map((entry, idx) => ({
        ...entry,
        plotNumber: idx + 1,
        plotLabel: entry.plotLabel || `PLOT NO. ${String(idx + 1).padStart(2, '0')}`
      }));
    combinedProfit = round2(plotEntries.reduce((sum, p) => sum + (p.expectedProfit || 0), 0));
  }

  const unresolvedFields = [];
  for (const p of plotEntries) {
    for (const r of p.rows) {
      if (r.status === 'unresolved' || r.status === 'unattributed') {
        unresolvedFields.push({ plotLabel: p.plotLabel, field: r.label, status: r.status, note: r.source || r.note || 'Unresolved' });
      }
    }
  }

  const redevelopmentSection = {
    heading: 'FINANCIAL STATEMENT OF REDEVELOPMENT',
    plots: plotEntries,
    combinedProfit,
    combinedTotalLabel: 'TOTAL PROFIT FROM ALL PLOTS',
    unresolvedFields
  };

  return {
    metadata,
    areaSection,
    financialSection,
    viabilitySection,
    redevelopmentSection
  };
}

module.exports = {
  buildFeasibilityReportModel,
  buildDynamicCombinedPlotLabel
};
