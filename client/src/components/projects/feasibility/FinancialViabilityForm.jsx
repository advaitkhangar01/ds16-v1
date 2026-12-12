// client/src/components/projects/feasibility/FinancialViabilityForm.jsx
// Authentic Excel-structured Financial Viability sheet matching Sample Financial Viability Asolkar Sir.xlsx:
//   Area Overview Strip | Cost A/B & RR | Section A (Statutory + NMC Demand) | Section B (Cost of TDR)
//   | Section C (Additional Expenses) | Development Costs (H, D, Infra, Interest, E, F, G)
//   | Receipts (Period Required & Salable Units Cost) | Project Viability

import React, { useState } from 'react';
import {
  Sliders,
  RotateCcw,
  Plus,
  Pencil,
  Trash2,
  X,
  Check
} from 'lucide-react';
import { formatArea, formatNum, formatINR } from '../../../utils/feasibilityCalculations';

/**
 * Smooth numeric input preserving cursor focus during typing.
 */
function NumInput({
  value,
  decimals = 2,
  isInt = false,
  nullable = false,
  disabled = false,
  placeholder = '0',
  max = undefined,
  className = '',
  ariaLabel = '',
  onChangeNum
}) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState('');

  const formattedOutside =
    value === null || value === undefined || value === ''
      ? ''
      : isInt
        ? String(parseInt(value, 10) || 0)
        : Number(value).toFixed(decimals);

  return (
    <input
      type="number"
      step={isInt ? '1' : 'any'}
      min="0"
      max={max}
      aria-label={ariaLabel || undefined}
      disabled={disabled}
      placeholder={placeholder}
      value={focused ? text : formattedOutside}
      onFocus={() => {
        setFocused(true);
        setText(formattedOutside);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        if (raw === '') {
          onChangeNum(nullable ? null : 0);
        } else {
          const parsed = isInt ? parseInt(raw, 10) : parseFloat(raw);
          if (Number.isFinite(parsed) && parsed >= 0) {
            onChangeNum(parsed);
          }
        }
      }}
      onBlur={() => setFocused(false)}
      className={className}
    />
  );
}

const EMPTY_UNIT_FORM = {
  source_floor_id: '',
  unit_name: '',
  building_use: 'Residential',
  carpet_area_sqft: '',
  loading_mode: 'fixed_sqft',
  loading_source: 'unit',
  super_buildup_loading_sqft: '0',
  loading_pct: '0',
  unit_count: '1',
  landowner_unit_count: '0',
  rate_per_sqft: '0'
};

function OverrideControl({ overKey, title, currVal, calcVal, hasOverride, hasBasisDrift = false, canEdit, onOpenOverride, onResetOverride }) {
  if (!canEdit) return <span className="text-[10px] text-slate-500">Read-only</span>;
  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => onOpenOverride(overKey, title, currVal, calcVal)}
        title={hasBasisDrift ? 'Underlying formula basis changed after this override was saved' : undefined}
        className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition flex items-center gap-1 ${
          hasBasisDrift
            ? 'bg-rose-100 text-rose-900 border-rose-300 hover:bg-rose-200'
            : hasOverride
              ? 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200'
              : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
        }`}
      >
        <Sliders className="w-2.5 h-2.5" />
        <span>{hasBasisDrift ? 'Overridden · basis changed' : (hasOverride ? 'Overridden' : 'Calculated')}</span>
      </button>
      {hasOverride && (
        <button
          type="button"
          title="Reset to calculated formula"
          aria-label={`Reset ${title} to calculated`}
          onClick={() => onResetOverride(overKey)}
          className="text-rose-600 hover:text-rose-800"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

export default function FinancialViabilityForm({
  statement = {},
  financial = {},
  statutoryCharges = [],
  salableUnits = [],
  areaMetrics = {},
  financialMetrics = {},
  unitDisplay = 'sq_m',
  canEdit = false,
  onUpdateFinancial,
  onUpdateStatutoryCharge,
  onOpenOverride,
  onResetOverride,
  onAddSalableUnit,
  onEditSalableUnit,
  onDeleteSalableUnit,
  onSyncSalableUnitsFromFloors,
  onEditAreaStatement
}) {
  const [unitFormOpen, setUnitFormOpen] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState(null);
  const [unitForm, setUnitForm] = useState(EMPTY_UNIT_FORM);
  const [unitSaving, setUnitSaving] = useState(false);

  const floorUnitAreas = financialMetrics.floorUnitAreas || [];

  const unitShort = unitDisplay === 'sq_ft' ? 'Sq. Ft.' : 'Sq. Mtr.';
  const effPlineSqm = Number(
    areaMetrics.totalProposedPlineSqm > 0
      ? areaMetrics.totalProposedPlineSqm
      : (areaMetrics.effectiveProposedPlineSqm ?? areaMetrics.calculatedProposedPlineSqm ?? 0)
  );

  const visibleStat = (financialMetrics.evaluatedStatutoryCharges || statutoryCharges || []).filter(
    (s) => !s.is_deleted
  );

  const evaluatedUnits = financialMetrics.evaluatedSalableUnits || salableUnits || [];

  const tdrDet = financialMetrics.costOfTdrB_details || {};
  const addDet = financialMetrics.additionalExpensesDetails || {};
  const consultantsDet = addDet.consultants_fees || financialMetrics.consultantsFees_details || {};
  const plotDet = financialMetrics.costOfPlotH_details || {};
  const constDet = financialMetrics.costOfConstructionD_details || {};
  const infraDet = financialMetrics.costOfInfrastructure_details || {};
  const baseDet = financialMetrics.costOfBasementE_details || {};
  const rentDet = financialMetrics.rentCostF_details || {};
  const stackDet = financialMetrics.stackedParkingCostG_details || {};

  const isPlotIncluded = financialMetrics.isCostOfPlotIncluded !== false;
  const savedPlotRaw = Number(plotDet.raw_amount ?? financial.cost_of_plot ?? 0);
  const plotAreaSqm = Number(plotDet.plot_area_sqm ?? areaMetrics.plotAreaSqm ?? 0);
  const singleSlabPlineSqm = Number(infraDet.single_slab_pline_sqm ?? areaMetrics.singleSlabPlineSqm ?? 0);

  const inlineInputCls =
    'w-28 px-2 py-1 text-right text-xs bg-white border border-slate-300 rounded focus:ring-2 focus:ring-slate-900 font-mono disabled:bg-slate-100 disabled:text-slate-500';
  const smallNumCls =
    'w-20 px-1.5 py-1 text-right text-xs bg-white border border-slate-300 rounded focus:ring-2 focus:ring-slate-900 font-mono disabled:bg-slate-100';

  // Open Salable Unit Add / Edit drawer
  const openAddUnit = () => {
    setEditingUnitId(null);
    setUnitForm({
      ...EMPTY_UNIT_FORM,
      building_use: statement.building_use === 'Commercial' ? 'Commercial' : 'Residential'
    });
    setUnitFormOpen(true);
  };

  const openEditUnit = (u) => {
    setEditingUnitId(u.id);
    const isInherited = u.loading_source === 'inherited';
    setUnitForm({
      source_floor_id: u.source_floor_id ? String(u.source_floor_id) : '',
      unit_name: u.unit_name || '',
      building_use: u.building_use || 'Residential',
      carpet_area_sqft: String(Number(u.carpet_area_sqft ?? 0)),
      loading_mode: isInherited
        ? 'inherited'
        : (u.loading_mode === 'percentage' ? 'percentage' : (u.loading_mode === 'not_configured' ? 'not_configured' : 'fixed_sqft')),
      loading_source: isInherited ? 'inherited' : 'unit',
      super_buildup_loading_sqft: String(Number(u.super_buildup_loading_sqft ?? 0)),
      loading_pct: String(Number(u.loading_pct ?? 0)),
      unit_count: String(parseInt(u.unit_count, 10) || 0),
      landowner_unit_count: String(parseInt(u.landowner_unit_count, 10) || 0),
      rate_per_sqft: String(Number(u.rate_per_sqft ?? 0))
    });
    setUnitFormOpen(true);
  };

  const handleSelectSourceFloor = (floorIdStr) => {
    if (!floorIdStr) {
      setUnitForm((p) => ({ ...p, source_floor_id: '' }));
      return;
    }
    const fl = floorUnitAreas.find((f) => String(f.floor_id) === String(floorIdStr));
    if (!fl) return;
    setUnitForm((p) => ({
      ...p,
      source_floor_id: String(fl.floor_id),
      unit_name: p.unit_name || `${fl.floor_name} Units`,
      building_use: fl.usage_type === 'Commercial' ? 'Commercial' : 'Residential',
      carpet_area_sqft: Number(fl.area_per_unit_sqft ?? fl.area_for_1_unit_sqft ?? 0).toFixed(4),
      unit_count: String(fl.no_of_units || 0),
      loading_mode: editingUnitId ? p.loading_mode : 'inherited',
      loading_source: editingUnitId ? p.loading_source : 'inherited'
    }));
  };

  const submitUnitForm = async (e) => {
    e.preventDefault();
    setUnitSaving(true);
    const parsedFloorId = unitForm.source_floor_id ? parseInt(unitForm.source_floor_id, 10) : null;
    const isInherited = unitForm.loading_mode === 'inherited';
    const payload = {
      source_floor_id: Number.isInteger(parsedFloorId) && parsedFloorId > 0 ? parsedFloorId : null,
      unit_name: unitForm.unit_name.trim() || 'Salable Unit',
      building_use: unitForm.building_use,
      carpet_area_sqft: parseFloat(unitForm.carpet_area_sqft) || 0,
      loading_mode: unitForm.loading_mode,
      loading_source: isInherited ? 'inherited' : 'unit',
      super_buildup_loading_sqft: parseFloat(unitForm.super_buildup_loading_sqft) || 0,
      loading_pct: parseFloat(unitForm.loading_pct) || 0,
      unit_count: Math.max(0, parseInt(unitForm.unit_count, 10) || 0),
      landowner_unit_count: Math.max(0, parseInt(unitForm.landowner_unit_count, 10) || 0),
      rate_per_sqft: Math.max(0, parseFloat(unitForm.rate_per_sqft) || 0)
    };
    const ok = editingUnitId
      ? await onEditSalableUnit(editingUnitId, payload)
      : await onAddSalableUnit(payload);
    setUnitSaving(false);
    if (ok) {
      setUnitFormOpen(false);
      setEditingUnitId(null);
    }
  };

  return (
    <div className="space-y-4">
      <nav aria-label="Financial Viability sections" className="sticky top-0 z-20 flex gap-2 overflow-x-auto border border-slate-300 bg-white px-2 py-1.5 text-xs">
        {[
          ['fin-overview', 'Area overview'], ['fin-rates', 'Rates'], ['fin-statutory', 'Statutory'],
          ['fin-expenses', 'Expenses'], ['fin-development', 'Development'], ['fin-inventory', 'Inventory'], ['fin-viability', 'Viability']
        ].map(([id, label]) => <a key={id} href={`#${id}`} className="shrink-0 px-2 py-1 text-slate-700 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-900">{label}</a>)}
      </nav>
      {/* 1. Top Area Overview Strip (Read-Only synced from Area Statement) */}
      <div id="fin-overview" className="scroll-mt-16 bg-white border border-slate-300 overflow-hidden">
        <div className="bg-slate-900 text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-bold tracking-wide uppercase">
              Area Overview Strip ({unitShort}) — Synced from Area Statement
            </h3>
            {areaMetrics.classificationLabel && (
              <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-semibold bg-slate-800 text-white border border-slate-600">
                Plot Classification: {areaMetrics.classificationLabel} · Road Width Category: {areaMetrics.roadWidthCategoryLabel || 'Unavailable'}
              </span>
            )}
          </div>
          {onEditAreaStatement && <button type="button" onClick={onEditAreaStatement} className="border border-slate-500 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">Edit Area Statement</button>}
          <span className="text-[11px] text-slate-300">
            Statutory &amp; RR Rate basis: Sq. Mtr. (Effective P-Line: {formatNum(effPlineSqm, 2)} m²)
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] border-collapse font-mono">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-300 font-sans">
                <th className="py-1.5 px-2.5 text-left border-r border-slate-200">Tier</th>
                <th className="py-1.5 px-2 text-right border-r border-slate-200">PLOT AREA</th>
                <th className="py-1.5 px-2 text-right border-r border-slate-200">BASIC FSI</th>
                <th className="py-1.5 px-2 text-right border-r border-slate-200">PAID FSI</th>
                <th className="py-1.5 px-2 text-right border-r border-slate-200">TDR</th>
                <th className="py-1.5 px-2 text-right border-r border-slate-200">PRIMARY BUILTUP</th>
                <th className="py-1.5 px-2 text-right border-r border-slate-200">COMM. ANC (80%)</th>
                <th className="py-1.5 px-2 text-right border-r border-slate-200">RES. ANC (60%)</th>
                <th className="py-1.5 px-2.5 text-right">TOTAL P-LINE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr className="bg-slate-50 text-slate-600">
                <td className="py-1 px-2.5 font-sans font-semibold border-r border-slate-200">Factors</td>
                <td className="py-1 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.plotableAreaSqm, unitDisplay, 2)}</td>
                <td className="py-1 px-2 text-right border-r border-slate-200">{formatNum(statement.basic_fsi_factor ?? areaMetrics.basicFsiFactor, 2)}</td>
                <td className="py-1 px-2 text-right border-r border-slate-200">{formatNum(areaMetrics.effectiveProposedPaidFsiFactor, 3)}</td>
                <td className="py-1 px-2 text-right border-r border-slate-200">{formatNum(areaMetrics.totalProposedTdrFactor, 3)}</td>
                <td className="py-1 px-2 text-right border-r border-slate-200">{formatNum(areaMetrics.proposedTotalFsi, 3)}</td>
                <td className="py-1 px-2 text-right border-r border-slate-200">{formatNum(areaMetrics.commAncillaryPct, 2)}</td>
                <td className="py-1 px-2 text-right border-r border-slate-200">{formatNum(areaMetrics.resAncillaryPct, 2)}</td>
                <td className="py-1 px-2.5 text-right text-slate-400">—</td>
              </tr>
              <tr>
                <td className="py-1.5 px-2.5 font-sans font-semibold text-slate-700 border-r border-slate-200">PERMISSIBLE</td>
                <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.plotableAreaSqm, unitDisplay, 2)}</td>
                <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.permissibleFsiSqm, unitDisplay, 2)}</td>
                <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.permissiblePaidFsiSqm, unitDisplay, 2)}</td>
                <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.permissibleTdrSqm, unitDisplay, 2)}</td>
                <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.permissibleTotalBuiltupSqm, unitDisplay, 2)}</td>
                <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.permissibleCommercialAncillarySqm, unitDisplay, 2)}</td>
                <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.permissibleResidentialAncillarySqm, unitDisplay, 2)}</td>
                <td className="py-1.5 px-2.5 text-right font-semibold">{formatArea(areaMetrics.permissiblePlineTotalSqm, unitDisplay, 2)}</td>
              </tr>
              <tr className="bg-amber-50/60 font-bold text-slate-900">
                <td className="py-1.5 px-2.5 font-sans border-r border-slate-200">PROPOSED</td>
                <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.plotableAreaSqm, unitDisplay, 2)}</td>
                <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.proposedBasicFsiSqm, unitDisplay, 2)}</td>
                <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.proposedPaidFsiSqm, unitDisplay, 2)}</td>
                <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.proposedTdrSqm, unitDisplay, 2)}</td>
                <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.proposedTotalBuiltupSqm, unitDisplay, 2)}</td>
                <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.table1ProposedCommAncSqm ?? areaMetrics.proposedCommercialAncillarySqm, unitDisplay, 2)}</td>
                <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatArea(areaMetrics.table1ProposedResAncSqm ?? areaMetrics.proposedResidentialAncillarySqm, unitDisplay, 2)}</td>
                <td className="py-1.5 px-2.5 text-right text-emerald-900">{formatArea(effPlineSqm, unitDisplay, 2)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Cost Norms & Ready Reckoner Rate */}
      <div id="fin-rates" className="scroll-mt-16 bg-white border border-slate-300 overflow-hidden">
        <div className="bg-slate-100 border-b border-slate-200 px-4 py-2 text-xs font-bold text-slate-800 uppercase tracking-wide">
          Cost Norms &amp; Ready Reckoner Rate (₹ / Sq. Mtr.)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="py-2 px-4 font-semibold text-slate-800 w-72 border-r border-slate-200">ESTIMATED COST-A</td>
                <td className="py-2 px-3 border-r border-slate-200 w-44">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400">₹</span>
                    <NumInput
                      disabled={!canEdit}
                      value={financial.estimated_cost_a_rate ?? financialMetrics.estimatedCostARate ?? ''}
                      placeholder="From ruleset"
                      className={inlineInputCls}
                      onChangeNum={(v) => onUpdateFinancial({ estimated_cost_a_rate: v })}
                    />
                    <span className="text-[10px] text-slate-500">/ m²</span>
                  </div>
                </td>
                <td className="py-2 px-3 text-right font-mono text-slate-600 border-r border-slate-200 w-40">
                  × {formatNum(effPlineSqm, 2)} m²
                </td>
                <td className="py-2 px-4 text-right font-mono font-bold text-slate-900">
                  {formatINR(financialMetrics.estimatedCostA)}
                </td>
              </tr>
              <tr>
                <td className="py-2 px-4 font-semibold text-slate-800 border-r border-slate-200">ESTIMATED COST-B</td>
                <td className="py-2 px-3 border-r border-slate-200">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400">₹</span>
                    <NumInput
                      disabled={!canEdit}
                      value={financial.estimated_cost_b_rate ?? financialMetrics.estimatedCostBRate ?? ''}
                      placeholder="From ruleset"
                      className={inlineInputCls}
                      onChangeNum={(v) => onUpdateFinancial({ estimated_cost_b_rate: v })}
                    />
                    <span className="text-[10px] text-slate-500">/ m²</span>
                  </div>
                </td>
                <td className="py-2 px-3 text-right font-mono text-slate-600 border-r border-slate-200">
                  × {formatNum(effPlineSqm, 2)} m²
                </td>
                <td className="py-2 px-4 text-right font-mono font-bold text-slate-900">
                  {formatINR(financialMetrics.estimatedCostB)}
                </td>
              </tr>
              <tr className="bg-slate-50">
                <td className="py-2 px-4 font-bold text-slate-900 border-r border-slate-200">RR RATES RS</td>
                <td className="py-2 px-3 border-r border-slate-200">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400">₹</span>
                    <NumInput
                      disabled={!canEdit}
                      value={financial.rr_rate_per_sqm}
                      className={inlineInputCls}
                      onChangeNum={(v) => onUpdateFinancial({ rr_rate_per_sqm: v })}
                    />
                    <span className="text-[10px] text-slate-500">/ m²</span>
                  </div>
                </td>
                <td colSpan={2} className="py-2 px-4 text-[11px] text-slate-500">
                  Ready Reckoner base rate used by statutory charges and TDR purchase cost
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Section A: Statutory Charges & NMC Demand */}
      <div id="fin-statutory" className="scroll-mt-16 bg-white border border-slate-300 overflow-hidden">
        <div className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between">
          <h3 className="text-xs font-bold tracking-wide uppercase">
            Section A — Statutory Charges &amp; NMC Demand
          </h3>
          <span className="text-xs font-mono font-bold text-emerald-300">
            Total A: {formatINR(financialMetrics.totalStatutoryDemandA)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-xs border-collapse">
            <thead>
              <tr className="sticky top-0 z-10 bg-slate-100 text-slate-700 border-b border-slate-300 text-[11px]">
                <th className="py-2 px-2 text-center border-r border-slate-200 w-10">Included?</th>
                <th className="py-2 px-2 text-center border-r border-slate-200 w-10">Sr.</th>
                <th className="py-2 px-3 text-left border-r border-slate-200">Particulars</th>
                <th className="py-2 px-3 text-right border-r border-slate-200 w-28">Rate / Basis</th>
                <th className="py-2 px-3 text-right border-r border-slate-200 w-36">Calculated Charge (₹)</th>
                <th className="py-2 px-3 text-right border-r border-slate-200 w-36">Applied Charge (₹)</th>
                <th className="py-2 px-3 text-center w-28">Value Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleStat.map((sc, idx) => {
                const isEnabled = sc.is_enabled !== false;
                const isManualParking = sc.charge_code === 'LABOUR_WELFARE_PARKING';
                const isManualRainWater = sc.charge_code === 'RAIN_WATER_HARVESTING';
                const isAmalgamation = sc.charge_code === 'AMALGAMATION';
                const isManualRow = isManualParking || isManualRainWater;
                const isPctRr = sc.calculation_basis === 'pct_of_rr';

                return (
                  <tr key={sc.id || sc.charge_code} className={!isEnabled ? 'bg-slate-50 text-slate-400' : 'bg-white'}>
                    <td className="py-1.5 px-2 text-center border-r border-slate-200">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={isEnabled}
                        onChange={(e) => onUpdateStatutoryCharge(sc.id, { is_enabled: e.target.checked })}
                        className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                      />
                    </td>
                    <td className="py-1.5 px-2 text-center border-r border-slate-200 font-mono">{idx + 1}</td>
                    <td className="py-1.5 px-3 border-r border-slate-200">
                      <div className="font-medium text-slate-800">{sc.charge_name}</div>
                      {isManualParking && (
                        <span className="text-[10px] text-indigo-700 font-medium">Direct Manual Admin Input (FR-28)</span>
                      )}
                      {isManualRainWater && (
                        <span className="text-[10px] text-indigo-700 font-medium">Direct Manual Input (₹)</span>
                      )}
                      {isAmalgamation && (
                        <span className="text-[10px] text-slate-500 font-medium">
                          Basis: Plot Area ({formatNum(areaMetrics.plotAreaSqm, 2)} m²) × Rate/m²
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 px-3 text-right border-r border-slate-200">
                      {isPctRr ? (
                        <div className="inline-flex items-center gap-1">
                          <NumInput
                            decimals={2}
                            disabled={!canEdit || !isEnabled}
                            value={sc.rr_percentage ?? 0}
                            className="w-16 px-1.5 py-0.5 text-right text-xs bg-white border border-slate-300 rounded font-mono"
                            onChangeNum={(v) => onUpdateStatutoryCharge(sc.id, { rr_percentage: v })}
                          />
                          <span className="text-[10px] text-slate-500">%</span>
                        </div>
                      ) : isAmalgamation ? (
                        <div className="inline-flex items-center gap-1">
                          <NumInput
                            decimals={2}
                            disabled={!canEdit || !isEnabled}
                            value={sc.rate_multiplier ?? 0}
                            className="w-20 px-1.5 py-0.5 text-right text-xs bg-white border border-slate-300 rounded font-mono"
                            onChangeNum={(v) => onUpdateStatutoryCharge(sc.id, { rate_multiplier: v })}
                          />
                          <span className="text-[10px] text-slate-500">/m²</span>
                        </div>
                      ) : isManualRainWater ? (
                        <NumInput
                          decimals={2}
                          nullable
                          placeholder="Blank"
                          disabled={!canEdit || !isEnabled}
                          value={sc.amount ?? ''}
                          className="w-24 px-1.5 py-0.5 text-right text-xs bg-white border border-slate-300 rounded font-mono"
                          onChangeNum={(v) => onUpdateStatutoryCharge(sc.id, { amount: v })}
                        />
                      ) : isManualParking || sc.is_custom ? (
                        <NumInput
                          decimals={2}
                          disabled={!canEdit || !isEnabled}
                          value={sc.amount ?? 0}
                          className="w-24 px-1.5 py-0.5 text-right text-xs bg-white border border-slate-300 rounded font-mono"
                          onChangeNum={(v) => onUpdateStatutoryCharge(sc.id, { amount: v })}
                        />
                      ) : (
                        <span className="text-[10px] text-slate-500 font-medium">{sc.calculation_basis_label || '—'}</span>
                      )}
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono border-r border-slate-200">
                      {sc.calculated_amount !== null && sc.calculated_amount !== undefined
                        ? formatINR(sc.calculated_amount)
                        : <span className="text-[11px] font-sans text-slate-400">Manual</span>}
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono font-semibold border-r border-slate-200 text-slate-900">
                      {formatINR(isEnabled ? sc.effective_amount : 0)}
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      {isManualRow ? (
                        <span className="text-[10px] text-slate-400 font-medium">Manual</span>
                      ) : (
                        <OverrideControl
                          overKey={`statutory_${sc.charge_code}`}
                          title={sc.charge_name}
                          currVal={sc.effective_amount}
                          calcVal={sc.calculated_amount ?? sc.amount ?? 0}
                          hasOverride={sc.has_override}
                          hasBasisDrift={Boolean(sc.has_basis_drift)}
                          canEdit={canEdit}
                          onOpenOverride={onOpenOverride}
                          onResetOverride={onResetOverride}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold border-t-2 border-slate-400 text-slate-900">
                <td colSpan={5} className="py-2 px-4 text-right uppercase border-r border-slate-200">
                  NMC / DEMAND RS (TOTAL SECTION A)
                </td>
                <td className="py-2 px-3 text-right font-mono border-r border-slate-200">
                  {formatINR(financialMetrics.totalStatutoryDemandA)}
                </td>
                <td className="py-2 px-3 text-center font-mono text-xs">A</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 4. Section B (Cost of TDR) + Section C (Additional Expenses) */}
      <div id="fin-expenses" className="scroll-mt-16 grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Section B: TDR Purchase Cost */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col">
          <div className="bg-slate-800 text-white px-4 py-2 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide">Section B — Cost of TDR</h3>
            <span className="text-xs font-mono font-bold text-amber-300">B: {formatINR(financialMetrics.costOfTdrB)}</span>
          </div>
          <div className="p-4 space-y-3 flex-1">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                <div className="text-[10px] text-slate-500 uppercase font-semibold">Consumed TDR Area</div>
                <div className="font-mono font-bold text-slate-900 text-sm mt-0.5">
                  {formatNum(areaMetrics.proposedTdrSqm, 3)} m²
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Reg: {formatNum(areaMetrics.regularTdrSqm, 2)} | Slum: {formatNum(areaMetrics.slumTdrSqm, 2)}
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  TDR Purchase Factor (% of RR Rate)
                </label>
                <div className="flex items-center gap-1.5">
                  <NumInput
                    decimals={2}
                    disabled={!canEdit}
                    value={Number(financial.tdr_purchase_factor ?? 0.55) * 100}
                    className={inlineInputCls}
                    onChangeNum={(pct) => onUpdateFinancial({ tdr_purchase_factor: Math.round((pct / 100) * 10000) / 10000 })}
                  />
                  <span className="text-xs text-slate-600 font-semibold">%</span>
                </div>
                <div className="text-[10px] text-slate-500 mt-1">
                  Default: 55% of RR ({formatINR(Number(financial.tdr_purchase_factor ?? 0.55) * Number(financial.rr_rate_per_sqm || 0))}/m²)
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 flex items-center justify-between text-xs">
              <div>
                <div className="text-slate-600">
                  Calculated: <span className="font-mono font-semibold">{formatINR(tdrDet.calculated)}</span>
                </div>
                <div className="text-slate-900 font-bold text-sm mt-0.5">
                  Final Cost B: <span className="font-mono">{formatINR(financialMetrics.costOfTdrB)}</span>
                </div>
              </div>
              <OverrideControl
                overKey="cost_of_tdr"
                title="Cost of TDR (Section B)"
                currVal={financialMetrics.costOfTdrB}
                calcVal={tdrDet.calculated}
                hasOverride={tdrDet.has_override}
                hasBasisDrift={Boolean(tdrDet.has_basis_drift)}
                canEdit={canEdit}
                onOpenOverride={onOpenOverride}
                onResetOverride={onResetOverride}
              />
            </div>
          </div>
        </div>

        {/* Section C: Additional Project Expenses */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="bg-slate-800 text-white px-4 py-2 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide">Section C — Additional Expenses</h3>
            <span className="text-xs font-mono font-bold text-emerald-300">C: {formatINR(financialMetrics.totalExpensesC)}</span>
          </div>
          <div className="divide-y divide-slate-200 text-xs">
            {[
              ['minor_expenses', '1. Minor Expenses', true, null],
              ['bpms_staff_charges', '2. BPMS — Staff Charges', false, null],
              ['airport_noc', '3. Airport NOC', false, null],
              ['fire_noc', '4. Fire NOC', false, null],
              ['entertainment_charges', '5. Entertainment Charges', false, null]
            ].map(([fieldKey, label, isNullable, defaultVal]) => (
              <div key={fieldKey} className="px-4 py-1.5 flex items-center justify-between gap-2">
                <span className="text-slate-700 font-medium">{label}</span>
                <div className="flex items-center gap-1">
                  <span className="text-slate-400">₹</span>
                  <NumInput
                    decimals={2}
                    nullable={isNullable}
                    placeholder={isNullable ? 'Blank' : '0'}
                    disabled={!canEdit}
                    value={isNullable ? (financial[fieldKey] ?? '') : (financial[fieldKey] ?? defaultVal)}
                    className={inlineInputCls}
                    onChangeNum={(v) => onUpdateFinancial({ [fieldKey]: v })}
                  />
                </div>
              </div>
            ))}

            {/* 6. Consultants Fees (2.5% of Cost of Construction, Overridable) */}
            <div className="px-4 py-1.5 flex items-center justify-between gap-2 bg-slate-50/50">
              <div>
                <span className="text-slate-700 font-medium">6. Consultants Fees</span>
                <span className="ml-1.5 text-[10px] text-slate-500">
                  (2.5% of Const.: {formatINR(consultantsDet.calculated ?? 0)})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold text-slate-900">
                  {formatINR(consultantsDet.effective ?? financialMetrics.consultantsFees ?? 0)}
                </span>
                <OverrideControl
                  overKey="consultants_fees"
                  title="Consultants Fees (2.5% of Cost of Construction)"
                  currVal={consultantsDet.effective ?? financialMetrics.consultantsFees ?? 0}
                  calcVal={consultantsDet.calculated ?? 0}
                  hasOverride={Boolean(consultantsDet.has_override)}
                  hasBasisDrift={Boolean(consultantsDet.has_basis_drift)}
                  canEdit={canEdit}
                  onOpenOverride={onOpenOverride}
                  onResetOverride={onResetOverride}
                />
              </div>
            </div>

            {/* 7. Extra Stamp Duty on Potential (Blank by default) */}
            <div className="px-4 py-1.5 flex items-center justify-between gap-2">
              <span className="text-slate-700 font-medium">7. Extra Stamp Duty on Potential</span>
              <div className="flex items-center gap-1">
                <span className="text-slate-400">₹</span>
                <NumInput
                  decimals={2}
                  nullable
                  placeholder="Blank"
                  disabled={!canEdit}
                  value={financial.extra_stamp_duty ?? ''}
                  className={inlineInputCls}
                  onChangeNum={(v) => onUpdateFinancial({ extra_stamp_duty: v })}
                />
              </div>
            </div>

            {/* C8 Advocate Fees: persisted project input included once by the calculation engine. */}
            <div className="px-4 py-1.5 flex items-center justify-between gap-2">
              <span className="text-slate-700 font-medium">8. Advocate Fees</span>
              <div className="flex items-center gap-1">
                <span className="text-slate-400">₹</span>
                <NumInput
                  decimals={2}
                  nullable
                  placeholder="Blank"
                  disabled={!canEdit}
                  value={financial.advocate_fees ?? ''}
                  className={inlineInputCls}
                  onChangeNum={(v) => onUpdateFinancial({ advocate_fees: v })}
                />
              </div>
            </div>

            <div className="px-4 py-2 bg-slate-100 flex items-center justify-between font-bold text-slate-900">
              <span>TOTAL ADDITIONAL EXPENSES (C)</span>
              <span className="font-mono">{formatINR(financialMetrics.totalExpensesC)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Project Development Costs (H, D, Infra, Interest, E, F, G) */}
      <div id="fin-development" className="scroll-mt-16 bg-white border border-slate-300 overflow-hidden">
        <div className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between">
          <h3 className="text-xs font-bold tracking-wide uppercase">
            Project Development Costs (Sections H, D, Infrastructure, Interest, E, F, G)
          </h3>
          <span className="text-xs font-mono font-bold text-amber-300">
            Dev. Subtotal: {formatINR(financialMetrics.developmentCostsSubtotal ?? (
              (financialMetrics.costOfPlotH || 0) +
              (financialMetrics.costOfConstructionD || 0) +
              (financialMetrics.costOfInfrastructure || 0) +
              (financialMetrics.interestAmount || 0) +
              (financialMetrics.costOfBasementE || 0) +
              (financialMetrics.rentCostF || 0) +
              (financialMetrics.stackedParkingCostG || 0)
            ))}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-xs border-collapse">
            <thead>
              <tr className="sticky top-0 z-10 bg-slate-100 text-slate-700 border-b border-slate-300 text-[11px]">
                <th className="py-2 px-2.5 text-center border-r border-slate-200 w-12">Code</th>
                <th className="py-2 px-3 text-left border-r border-slate-200">Component</th>
                <th className="py-2 px-3 text-left border-r border-slate-200">Basis / Rate Inputs</th>
                <th className="py-2 px-3 text-right border-r border-slate-200 w-36">Calculated (₹)</th>
                <th className="py-2 px-3 text-right border-r border-slate-200 w-36">Final Cost (₹)</th>
                <th className="py-2 px-3 text-center w-28">Override</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {/* Cost of Plot H */}
              <tr className={isPlotIncluded ? 'bg-white' : 'bg-amber-50/40'}>
                <td className="py-2 px-2.5 text-center font-mono font-bold border-r border-slate-200">H</td>
                <td className="py-2 px-3 border-r border-slate-200">
                  <div className="font-semibold text-slate-800">COST OF PLOT</div>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 mt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={isPlotIncluded}
                      onChange={(e) => onUpdateFinancial({ is_cost_of_plot_included: e.target.checked }, true)}
                      className="rounded border-slate-300 text-slate-900"
                    />
                    <span>Include in Total Project Cost</span>
                  </label>
                </td>
                <td className="py-2 px-3 border-r border-slate-200">
                  <div className="flex items-center gap-1.5 font-mono">
                    <span className="text-slate-600">{formatNum(plotAreaSqm, 2)} m² × ₹</span>
                    <NumInput
                      decimals={2}
                      disabled={!canEdit}
                      value={financial.cost_of_plot_rate_per_sqm ?? plotDet.rate_per_sqm ?? 0}
                      className={smallNumCls}
                      onChangeNum={(v) => onUpdateFinancial({ cost_of_plot_rate_per_sqm: v })}
                    />
                    <span className="text-slate-500 font-sans">/ m²</span>
                  </div>
                  {!isPlotIncluded && (
                    <div className="text-[10px] text-amber-800 mt-0.5">
                      Excluded from project total (Saved: {formatINR(savedPlotRaw)})
                    </div>
                  )}
                </td>
                <td className="py-2 px-3 text-right font-mono border-r border-slate-200">
                  {formatINR(savedPlotRaw)}
                </td>
                <td className="py-2 px-3 text-right font-mono font-bold border-r border-slate-200">
                  {formatINR(financialMetrics.costOfPlotH)}
                </td>
                <td className="py-2 px-3 text-center text-[10px] text-slate-400">Toggleable</td>
              </tr>

              {/* Civil Construction D */}
              <tr>
                <td className="py-2 px-2.5 text-center font-mono font-bold border-r border-slate-200">D</td>
                <td className="py-2 px-3 font-semibold text-slate-800 border-r border-slate-200">
                  COST OF CONSTRUCTION
                </td>
                <td className="py-2 px-3 border-r border-slate-200">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono text-slate-600">{formatNum(effPlineSqm, 2)} m² × ₹</span>
                    <NumInput
                      decimals={2}
                      disabled={!canEdit}
                      value={financial.cost_of_construction_rate ?? 0}
                      className={inlineInputCls}
                      onChangeNum={(v) => onUpdateFinancial({ cost_of_construction_rate: v })}
                    />
                    <span className="text-[10px] text-slate-500">/ m²</span>
                  </div>
                </td>
                <td className="py-2 px-3 text-right font-mono border-r border-slate-200">{formatINR(constDet.calculated)}</td>
                <td className="py-2 px-3 text-right font-mono font-bold border-r border-slate-200">{formatINR(financialMetrics.costOfConstructionD)}</td>
                <td className="py-2 px-3 text-center">
                  <OverrideControl
                    overKey="cost_of_construction"
                    title="Cost of Construction (Section D)"
                    currVal={financialMetrics.costOfConstructionD}
                    calcVal={constDet.calculated}
                    hasOverride={constDet.has_override}
                    hasBasisDrift={Boolean(constDet.has_basis_drift)}
                    canEdit={canEdit}
                    onOpenOverride={onOpenOverride}
                    onResetOverride={onResetOverride}
                  />
                </td>
              </tr>

              {/* Infrastructure */}
              <tr>
                <td className="py-2 px-2.5 text-center font-mono border-r border-slate-200">—</td>
                <td className="py-2 px-3 font-semibold text-slate-800 border-r border-slate-200">
                  COST OF INFRASTRUCTURE CONSTRUCTION
                </td>
                <td className="py-2 px-3 border-r border-slate-200">
                  <div className="flex items-center gap-1.5 font-mono">
                    <span className="text-slate-600">2 × {formatNum(singleSlabPlineSqm, 2)} m² × ₹</span>
                    <NumInput
                      decimals={2}
                      disabled={!canEdit}
                      value={financial.infrastructure_rate_per_sqm ?? infraDet.rate_per_sqm ?? 0}
                      className={smallNumCls}
                      onChangeNum={(v) => onUpdateFinancial({ infrastructure_rate_per_sqm: v })}
                    />
                    <span className="text-slate-500 font-sans">/ m²</span>
                  </div>
                </td>
                <td className="py-2 px-3 text-right font-mono border-r border-slate-200">{formatINR(infraDet.calculated ?? financialMetrics.costOfInfrastructure ?? 0)}</td>
                <td className="py-2 px-3 text-right font-mono font-bold border-r border-slate-200">{formatINR(financialMetrics.costOfInfrastructure)}</td>
                <td className="py-2 px-3 text-center">
                  <OverrideControl
                    overKey="cost_of_infrastructure"
                    title="Cost of Infrastructure Construction"
                    currVal={financialMetrics.costOfInfrastructure}
                    calcVal={infraDet.calculated ?? 0}
                    hasOverride={Boolean(infraDet.has_override)}
                    hasBasisDrift={Boolean(infraDet.has_basis_drift)}
                    canEdit={canEdit}
                    onOpenOverride={onOpenOverride}
                    onResetOverride={onResetOverride}
                  />
                </td>
              </tr>

              {/* Interest */}
              <tr>
                <td className="py-2 px-2.5 text-center font-mono border-r border-slate-200">—</td>
                <td className="py-2 px-3 font-semibold text-slate-800 border-r border-slate-200">INTEREST</td>
                <td className="py-2 px-3 border-r border-slate-200">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400">₹</span>
                    <NumInput
                      decimals={2}
                      disabled={!canEdit}
                      value={financial.interest_amount ?? 0}
                      className={inlineInputCls}
                      onChangeNum={(v) => onUpdateFinancial({ interest_amount: v })}
                    />
                  </div>
                </td>
                <td className="py-2 px-3 text-right font-mono border-r border-slate-200">{formatINR(financial.interest_amount)}</td>
                <td className="py-2 px-3 text-right font-mono font-bold border-r border-slate-200">{formatINR(financialMetrics.interestAmount)}</td>
                <td className="py-2 px-3 text-center text-[10px] text-slate-400">Direct</td>
              </tr>

              {/* Basement E */}
              <tr>
                <td className="py-2 px-2.5 text-center font-mono font-bold border-r border-slate-200">E</td>
                <td className="py-2 px-3 font-semibold text-slate-800 border-r border-slate-200">
                  COST OF BASEMENT CONSTRUCTION
                </td>
                <td className="py-2 px-3 border-r border-slate-200">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <NumInput
                      decimals={2}
                      disabled={!canEdit}
                      value={financial.basement_area_sqm ?? 0}
                      className={smallNumCls}
                      onChangeNum={(v) => onUpdateFinancial({ basement_area_sqm: v })}
                    />
                    <span className="text-[10px] text-slate-500">m² × ₹</span>
                    <NumInput
                      decimals={2}
                      disabled={!canEdit}
                      value={financial.basement_rate_per_sqm ?? 0}
                      className={inlineInputCls}
                      onChangeNum={(v) => onUpdateFinancial({ basement_rate_per_sqm: v })}
                    />
                  </div>
                </td>
                <td className="py-2 px-3 text-right font-mono border-r border-slate-200">{formatINR(baseDet.calculated)}</td>
                <td className="py-2 px-3 text-right font-mono font-bold border-r border-slate-200">{formatINR(financialMetrics.costOfBasementE)}</td>
                <td className="py-2 px-3 text-center">
                  <OverrideControl
                    overKey="cost_of_basement"
                    title="Cost of Basement Construction (Section E)"
                    currVal={financialMetrics.costOfBasementE}
                    calcVal={baseDet.calculated}
                    hasOverride={baseDet.has_override}
                    hasBasisDrift={Boolean(baseDet.has_basis_drift)}
                    canEdit={canEdit}
                    onOpenOverride={onOpenOverride}
                    onResetOverride={onResetOverride}
                  />
                </td>
              </tr>

              {/* Rent F */}
              <tr>
                <td className="py-2 px-2.5 text-center font-mono font-bold border-r border-slate-200">F</td>
                <td className="py-2 px-3 font-semibold text-slate-800 border-r border-slate-200">RENT</td>
                <td className="py-2 px-3 border-r border-slate-200">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <NumInput
                      isInt
                      disabled={!canEdit}
                      value={financial.rent_tenements ?? 0}
                      className="w-14 px-1.5 py-1 text-right text-xs bg-white border border-slate-300 rounded font-mono"
                      onChangeNum={(v) => onUpdateFinancial({ rent_tenements: v })}
                    />
                    <span className="text-[10px] text-slate-500">ten. × ₹</span>
                    <NumInput
                      decimals={2}
                      disabled={!canEdit}
                      value={financial.rent_per_tenement_per_month ?? 0}
                      className={smallNumCls}
                      onChangeNum={(v) => onUpdateFinancial({ rent_per_tenement_per_month: v })}
                    />
                    <span className="text-[10px] text-slate-500">×</span>
                    <NumInput
                      isInt
                      disabled={!canEdit}
                      value={financial.rent_months ?? 0}
                      className="w-14 px-1.5 py-1 text-right text-xs bg-white border border-slate-300 rounded font-mono"
                      onChangeNum={(v) => onUpdateFinancial({ rent_months: v })}
                    />
                    <span className="text-[10px] text-slate-500">mo</span>
                  </div>
                </td>
                <td className="py-2 px-3 text-right font-mono border-r border-slate-200">{formatINR(rentDet.calculated)}</td>
                <td className="py-2 px-3 text-right font-mono font-bold border-r border-slate-200">{formatINR(financialMetrics.rentCostF)}</td>
                <td className="py-2 px-3 text-center">
                  <OverrideControl
                    overKey="rent_amount"
                    title="Rent (Section F)"
                    currVal={financialMetrics.rentCostF}
                    calcVal={rentDet.calculated}
                    hasOverride={rentDet.has_override}
                    hasBasisDrift={Boolean(rentDet.has_basis_drift)}
                    canEdit={canEdit}
                    onOpenOverride={onOpenOverride}
                    onResetOverride={onResetOverride}
                  />
                </td>
              </tr>

              {/* Stacked Parking G */}
              <tr>
                <td className="py-2 px-2.5 text-center font-mono font-bold border-r border-slate-200">G</td>
                <td className="py-2 px-3 font-semibold text-slate-800 border-r border-slate-200">STACKED PARKING</td>
                <td className="py-2 px-3 border-r border-slate-200">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <NumInput
                      isInt
                      disabled={!canEdit}
                      value={financial.stacked_parking_slots ?? 0}
                      className="w-16 px-1.5 py-1 text-right text-xs bg-white border border-slate-300 rounded font-mono"
                      onChangeNum={(v) => onUpdateFinancial({ stacked_parking_slots: v })}
                    />
                    <span className="text-[10px] text-slate-500">slots × ₹</span>
                    <NumInput
                      decimals={2}
                      disabled={!canEdit}
                      value={financial.stacked_parking_cost_per_slot ?? 0}
                      className={inlineInputCls}
                      onChangeNum={(v) => onUpdateFinancial({ stacked_parking_cost_per_slot: v })}
                    />
                  </div>
                </td>
                <td className="py-2 px-3 text-right font-mono border-r border-slate-200">{formatINR(stackDet.calculated)}</td>
                <td className="py-2 px-3 text-right font-mono font-bold border-r border-slate-200">{formatINR(financialMetrics.stackedParkingCostG)}</td>
                <td className="py-2 px-3 text-center">
                  <OverrideControl
                    overKey="stacked_parking_cost"
                    title="Stacked Parking (Section G)"
                    currVal={financialMetrics.stackedParkingCostG}
                    calcVal={stackDet.calculated}
                    hasOverride={stackDet.has_override}
                    hasBasisDrift={Boolean(stackDet.has_basis_drift)}
                    canEdit={canEdit}
                    onOpenOverride={onOpenOverride}
                    onResetOverride={onResetOverride}
                  />
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-semibold border-t border-slate-300 text-slate-800">
                <td colSpan={4} className="py-2 px-4 text-right border-r border-slate-200">
                  DEVELOPMENT COSTS SUBTOTAL (H + D + Infra + Interest + E + F + G)
                </td>
                <td className="py-2 px-3 text-right font-mono border-r border-slate-200">
                  {formatINR(financialMetrics.developmentCostsSubtotal ?? (
                    (financialMetrics.costOfPlotH || 0) +
                    (financialMetrics.costOfConstructionD || 0) +
                    (financialMetrics.costOfInfrastructure || 0) +
                    (financialMetrics.interestAmount || 0) +
                    (financialMetrics.costOfBasementE || 0) +
                    (financialMetrics.rentCostF || 0) +
                    (financialMetrics.stackedParkingCostG || 0)
                  ))}
                </td>
                <td />
              </tr>
              <tr className="bg-slate-50 text-[11px] text-slate-600 border-t border-slate-200">
                <td colSpan={4} className="py-1.5 px-4 text-right border-r border-slate-200">
                  Plus Statutory (A: {formatINR(financialMetrics.totalStatutoryDemandA)}) + TDR (B: {formatINR(financialMetrics.costOfTdrB)}) + Additional (C: {formatINR(financialMetrics.totalExpensesC)})
                </td>
                <td className="py-1.5 px-3 text-right font-mono border-r border-slate-200">
                  {formatINR(
                    (financialMetrics.totalStatutoryDemandA || 0) +
                    (financialMetrics.costOfTdrB || 0) +
                    (financialMetrics.totalExpensesC || 0)
                  )}
                </td>
                <td />
              </tr>
              <tr className="bg-amber-50 font-bold border-t-2 border-slate-400 text-slate-900">
                <td colSpan={4} className="py-2.5 px-4 text-right border-r border-slate-200">
                  TOTAL PROJECT COST (A + B + C + D + E + F + G + H + Infra + Interest)
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-sm border-r border-slate-200">
                  {formatINR(financialMetrics.totalProjectCost)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 6. Receipts (1. Period Required | 2. Salable Units Cost | 3. Total) */}
      <div id="fin-inventory" className="scroll-mt-16 bg-white border border-slate-300 overflow-hidden">
        <div className="bg-slate-900 text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold tracking-wide uppercase">
            Receipts (Salable Units &amp; Project Duration)
          </h3>
          {canEdit && (
            <div className="flex items-center gap-2">
              {floorUnitAreas.length > 0 && onSyncSalableUnitsFromFloors && (
                <button
                  type="button"
                  onClick={onSyncSalableUnitsFromFloors}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>Sync Floor Units</span>
                </button>
              )}
              <button
                type="button"
                onClick={openAddUnit}
                className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>Add Salable Unit Row</span>
              </button>
            </div>
          )}
        </div>

        {/* Row 1: Period Required */}
        <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-semibold text-slate-800">1. Period Required</div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              disabled={!canEdit}
              value={financial.period_months ?? ''}
              placeholder="e.g., 21-24 Months"
              onChange={(e) => onUpdateFinancial({ period_months: e.target.value })}
              className="w-48 px-2.5 py-1 text-xs bg-white border border-slate-300 rounded font-medium focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        {/* Read-only synced floor summary from Area Statement (single source of truth) */}
        {floorUnitAreas.length > 0 && (
          <div className="px-4 py-2 border-b border-slate-200 bg-indigo-50/40 text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold text-indigo-950">Area Statement Floor Units:</span>
              {floorUnitAreas.map((fl) => (
                <span key={fl.floor_id} className="font-mono">
                  <span className="font-sans font-medium text-slate-800">{fl.floor_name}</span>:{' '}
                  {fl.no_of_units} × {formatNum(fl.area_per_unit_sqm ?? fl.area_for_1_unit_sqm, 3)} m² ({formatNum(fl.area_per_unit_sqft ?? fl.area_for_1_unit_sqft, 2)} ft²)
                </span>
              ))}
            </div>
            <span className="font-mono text-indigo-900 font-semibold">
              Weighted Avg: {formatNum(financialMetrics.weightedAverageAreaPerUnitSqft ?? areaMetrics.weightedAverageAreaPerUnitSqft, 2)} ft²/unit
            </span>
          </div>
        )}

        {/* Project Default Loading Configuration for Inherited Floors */}
        <div className="px-4 py-2 border-b border-slate-200 bg-slate-50 text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-800">Default Loading (Inherited Floors):</span>
            <select
              disabled={!canEdit}
              value={financial.default_loading_mode || ''}
              onChange={(e) => {
                const mode = e.target.value || null;
                onUpdateFinancial({
                  default_loading_mode: mode,
                  default_loading_pct: mode === 'percentage' ? (financial.default_loading_pct ?? null) : null,
                  default_loading_sqft: mode === 'fixed_sqft' ? (financial.default_loading_sqft ?? null) : null
                });
              }}
              className="px-2 py-1 bg-white border border-slate-300 rounded text-xs disabled:bg-slate-100"
            >
              <option value="">Not Configured (0.00 ft²)</option>
              <option value="percentage">Percentage (+ % of Base Area)</option>
              <option value="fixed_sqft">Fixed Area (+ ft²)</option>
            </select>
            {financial.default_loading_mode === 'percentage' && (
              <div className="inline-flex items-center gap-1">
                <input
                  type="number"
                  step="any"
                  min="0"
                  disabled={!canEdit}
                  value={financial.default_loading_pct ?? ''}
                  placeholder="% Loading"
                  onChange={(e) => onUpdateFinancial({
                    default_loading_mode: 'percentage',
                    default_loading_pct: e.target.value === '' ? null : parseFloat(e.target.value)
                  })}
                  className="w-24 px-2 py-1 text-right bg-white border border-slate-300 rounded text-xs font-mono disabled:bg-slate-100"
                />
                <span className="text-slate-500">%</span>
              </div>
            )}
            {financial.default_loading_mode === 'fixed_sqft' && (
              <div className="inline-flex items-center gap-1">
                <input
                  type="number"
                  step="any"
                  min="0"
                  disabled={!canEdit}
                  value={financial.default_loading_sqft ?? ''}
                  placeholder="Sq Ft"
                  onChange={(e) => onUpdateFinancial({
                    default_loading_mode: 'fixed_sqft',
                    default_loading_sqft: e.target.value === '' ? null : parseFloat(e.target.value)
                  })}
                  className="w-24 px-2 py-1 text-right bg-white border border-slate-300 rounded text-xs font-mono disabled:bg-slate-100"
                />
                <span className="text-slate-500">ft²</span>
              </div>
            )}
            <span className="px-2 py-0.5 rounded bg-slate-200/70 text-slate-700 font-mono text-[10px]">
              {financial.default_loading_mode === 'percentage'
                ? (financial.default_loading_pct !== null && financial.default_loading_pct !== undefined && financial.default_loading_pct !== ''
                    ? `Effective: +${formatNum(financial.default_loading_pct, 2)}% (Inherited)`
                    : 'Effective: 0% (Enter %)')
                : financial.default_loading_mode === 'fixed_sqft'
                  ? (financial.default_loading_sqft !== null && financial.default_loading_sqft !== undefined && financial.default_loading_sqft !== ''
                      ? `Effective: +${formatNum(financial.default_loading_sqft, 2)} ft² (Inherited)`
                      : 'Effective: 0.00 ft² (Enter ft²)')
                  : 'Effective: 0.00 ft² (Not Configured)'}
            </span>
          </div>
          <span className="text-[10px] text-slate-500">
            Applies to synced floors using Inherited mode; manual floor overrides are preserved.
          </span>
        </div>

        {/* Inline Add / Edit Salable Unit Drawer */}
        {unitFormOpen && (
          <form onSubmit={submitUnitForm} className="p-4 bg-indigo-50/70 border-b border-indigo-200 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-indigo-950">
                {editingUnitId ? 'Edit Salable Unit Typology' : 'Add Salable Unit Typology'}
              </h4>
              <button type="button" onClick={() => setUnitFormOpen(false)} className="text-slate-500 hover:text-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            {floorUnitAreas.length > 0 && (
              <div className="text-xs">
                <label className="block text-[11px] font-semibold text-indigo-950 mb-1">
                  Link to Area Statement Floor (Optional — locks area &amp; unit count to Floor Saleable ÷ Units)
                </label>
                <select
                  value={unitForm.source_floor_id}
                  onChange={(e) => handleSelectSourceFloor(e.target.value)}
                  className="w-full sm:w-96 px-2.5 py-1.5 bg-white border border-indigo-300 rounded text-xs"
                >
                  <option value="">Manual Custom Unit Row (Unlinked)</option>
                  {floorUnitAreas.map((fl) => (
                    <option key={fl.floor_id} value={fl.floor_id}>
                      {fl.floor_name} ({fl.usage_type}) — {fl.no_of_units} units @ {formatNum(fl.area_per_unit_sqm ?? fl.area_for_1_unit_sqm, 3)} m² ({formatNum(fl.area_per_unit_sqft ?? fl.area_for_1_unit_sqft, 2)} ft²)
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Unit Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., 2 BHK Flat / Shop"
                  value={unitForm.unit_name}
                  onChange={(e) => setUnitForm((p) => ({ ...p, unit_name: e.target.value }))}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Use Type</label>
                <select
                  value={unitForm.building_use}
                  onChange={(e) => setUnitForm((p) => ({ ...p, building_use: e.target.value }))}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                >
                  <option value="Residential">Residential</option>
                  <option value="Commercial">Commercial</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {unitForm.source_floor_id ? 'Floor Area / Unit (ft², Synced)' : 'Carpet Area (Sq Ft)'}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  disabled={Boolean(unitForm.source_floor_id)}
                  value={unitForm.carpet_area_sqft}
                  onChange={(e) => setUnitForm((p) => ({ ...p, carpet_area_sqft: e.target.value }))}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono disabled:bg-slate-100 disabled:text-slate-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Loading Method</label>
                <div className="flex gap-1.5">
                  <select
                    value={unitForm.loading_mode}
                    onChange={(e) => setUnitForm((p) => ({
                      ...p,
                      loading_mode: e.target.value,
                      loading_source: e.target.value === 'inherited' ? 'inherited' : 'unit'
                    }))}
                    className="w-36 px-2 py-1.5 bg-white border border-slate-300 rounded text-xs"
                  >
                    <option value="inherited">Inherited (Default)</option>
                    <option value="fixed_sqft">Fixed Area (+ ft²)</option>
                    <option value="percentage">Percentage (+ %)</option>
                    <option value="not_configured">Not Configured (0.00 ft²)</option>
                  </select>
                  {unitForm.loading_mode === 'inherited' ? (
                    <div className="flex-1 px-2.5 py-1.5 bg-slate-100 border border-slate-300 rounded text-[11px] font-mono text-slate-700 flex items-center">
                      {financial.default_loading_mode === 'percentage'
                        ? `${formatNum(financial.default_loading_pct, 2)}% (Project Default)`
                        : financial.default_loading_mode === 'fixed_sqft'
                          ? `Fixed ${formatNum(financial.default_loading_sqft, 2)} ft² (Project Default)`
                          : 'Not configured (0.00 ft²)'}
                    </div>
                  ) : unitForm.loading_mode === 'not_configured' ? (
                    <div className="flex-1 px-2.5 py-1.5 bg-slate-100 border border-slate-300 rounded text-[11px] font-mono text-slate-600 flex items-center">
                      0.00 ft² (Not Configured)
                    </div>
                  ) : unitForm.loading_mode === 'percentage' ? (
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="% Loading"
                      value={unitForm.loading_pct}
                      onChange={(e) => setUnitForm((p) => ({ ...p, loading_pct: e.target.value }))}
                      className="flex-1 px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                    />
                  ) : (
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="Sq Ft Loading"
                      value={unitForm.super_buildup_loading_sqft}
                      onChange={(e) => setUnitForm((p) => ({ ...p, super_buildup_loading_sqft: e.target.value }))}
                      className="flex-1 px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                    />
                  )}
                </div>
                <div className="mt-1 text-[10px] text-slate-500 font-mono">
                  Super B/Up Area:{' '}
                  {(() => {
                    const c = parseFloat(unitForm.carpet_area_sqft) || 0;
                    let l = 0;
                    if (unitForm.loading_mode === 'inherited') {
                      if (financial.default_loading_mode === 'percentage') {
                        l = c * ((parseFloat(financial.default_loading_pct) || 0) / 100);
                      } else if (financial.default_loading_mode === 'fixed_sqft') {
                        l = parseFloat(financial.default_loading_sqft) || 0;
                      }
                    } else if (unitForm.loading_mode === 'not_configured') {
                      l = 0;
                    } else if (unitForm.loading_mode === 'percentage') {
                      l = c * ((parseFloat(unitForm.loading_pct) || 0) / 100);
                    } else {
                      l = parseFloat(unitForm.super_buildup_loading_sqft) || 0;
                    }
                    return `${formatNum(c + l, 2)} ft² (Base ${formatNum(c, 2)} + Loading ${formatNum(l, 2)})`;
                  })()}
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Total Units {unitForm.source_floor_id ? '(Synced)' : ''}
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  disabled={Boolean(unitForm.source_floor_id)}
                  value={unitForm.unit_count}
                  onChange={(e) => setUnitForm((p) => ({ ...p, unit_count: e.target.value }))}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono disabled:bg-slate-100 disabled:text-slate-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Landowner Units (Excluded)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={unitForm.landowner_unit_count}
                  onChange={(e) => setUnitForm((p) => ({ ...p, landowner_unit_count: e.target.value }))}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Rate / Sq Ft (₹)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={unitForm.rate_per_sqft}
                  onChange={(e) => setUnitForm((p) => ({ ...p, rate_per_sqft: e.target.value }))}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                />
              </div>
              <div className="flex items-end justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUnitFormOpen(false)}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={unitSaving}
                  className="px-3.5 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded hover:bg-slate-800 flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{unitSaving ? 'Saving...' : (editingUnitId ? 'Update' : 'Add Unit')}</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Row 2 & 3: Salable Units Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-xs border-collapse">
            <thead>
              <tr className="sticky top-0 z-10 bg-slate-100 text-slate-700 border-b border-slate-300 text-[11px]">
                <th className="py-2 px-3 text-left border-r border-slate-200">Salable Units Cost</th>
                <th className="py-2 px-2 text-right border-r border-slate-200">Base Area (ft²)</th>
                <th className="py-2 px-2 text-left border-r border-slate-200">Loading Method</th>
                <th className="py-2 px-2 text-right border-r border-slate-200">Loading (ft²)</th>
                <th className="py-2 px-2 text-right border-r border-slate-200">Super Built-up (ft²)</th>
                <th className="py-2 px-2 text-center border-r border-slate-200">Units</th>
                <th className="py-2 px-2 text-right border-r border-slate-200">Rate/ Sq ft</th>
                <th className="py-2 px-2 text-right border-r border-slate-200">Unit Price</th>
                <th className="py-2 px-3 text-right border-r border-slate-200">Amount (Rs.)</th>
                {canEdit && <th className="py-2 px-2 text-center w-16">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono">
              {evaluatedUnits.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 10 : 9} className="py-6 text-center font-sans text-slate-500">
                    No salable unit rows added. Click &ldquo;Add Salable Unit Row&rdquo; above.
                  </td>
                </tr>
              ) : (
                evaluatedUnits.map((u) => {
                  const devUnits = u.developer_unit_count ?? (parseInt(u.unit_count, 10) || 0);
                  const ownUnits = u.landowner_unit_count ?? 0;
                  const loadingSqftVal = Number(u.super_buildup_loading_sqft || 0);
                  const isZeroLoading = loadingSqftVal <= 0;
                  const methodLabel = u.loading_source === 'inherited'
                    ? (u.loading_inherited_from
                        ? `Inherited (${u.loading_mode === 'percentage' ? `${formatNum(u.loading_pct, 2)}%` : `Fixed ${formatNum(loadingSqftVal, 2)} ft²`})`
                        : 'Inherited (Not Configured)')
                    : (u.loading_mode === 'not_configured'
                        ? 'Not Configured (0.00 ft²)'
                        : u.loading_mode === 'percentage'
                          ? `Percentage (${formatNum(u.loading_pct, 2)}%)`
                          : (isZeroLoading && !u.is_super_buildup_area_overridden ? 'Fixed Area (0.00 ft²)' : `Fixed Area (${formatNum(loadingSqftVal, 2)} ft²)`));
                  return (
                    <tr key={u.id} className="bg-white">
                      <td className="py-1.5 px-3 font-sans border-r border-slate-200">
                        <div>
                          <span className="font-medium text-slate-800">{u.unit_name || 'Salable Unit'}</span>
                          <span className="text-[10px] text-slate-500 ml-1.5">({u.building_use || 'Residential'})</span>
                        </div>
                        {u.is_floor_linked && (
                          <div className="text-[10px] text-indigo-700 font-medium">
                            Floor Area: {u.source_floor_name || `Floor #${u.source_floor_id}`} ({formatNum(u.carpet_area_sqm ?? u.area_for_1_unit_sqm, 3)} m²)
                          </div>
                        )}
                      </td>
                      <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatNum(u.carpet_area_sqft, 2)}</td>
                      <td className="py-1.5 px-2 text-left font-sans border-r border-slate-200">
                        <div className={`text-[11px] font-medium ${isZeroLoading && !u.is_super_buildup_area_overridden ? 'text-amber-700' : 'text-slate-700'}`}>
                          {methodLabel}
                        </div>
                        <div className="text-[9px] text-slate-500">
                          {u.loading_source === 'inherited'
                            ? (u.loading_inherited_from ? 'Project Default (Inherited)' : 'Set Default Loading above')
                            : 'Unit-level override'}
                        </div>
                      </td>
                      <td className="py-1.5 px-2 text-right border-r border-slate-200">
                        <span className={isZeroLoading ? 'text-amber-700' : 'text-slate-800'}>
                          {formatNum(loadingSqftVal, 2)}
                        </span>
                      </td>
                      <td className="py-1.5 px-2 text-right border-r border-slate-200 font-semibold">
                        {formatNum(u.super_buildup_area_sqft, 2)}
                        <div className="text-[9px] font-sans font-normal text-slate-600">
                          {u.is_super_buildup_area_overridden
                            ? 'Manual value'
                            : (isZeroLoading ? 'Base only (0 loading)' : 'Base + Loading')}
                        </div>
                      </td>
                      <td className="py-1.5 px-2 text-center border-r border-slate-200">
                        <span className="font-semibold text-slate-900">{devUnits}</span>
                        {ownUnits > 0 && (
                          <span className="text-[10px] text-amber-700 ml-1">({ownUnits} Owner)</span>
                        )}
                      </td>
                      <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatINR(u.rate_per_sqft)}</td>
                      <td className="py-1.5 px-2 text-right border-r border-slate-200">{formatINR(u.unit_price)}</td>
                      <td className="py-1.5 px-3 text-right font-bold text-slate-900 border-r border-slate-200">{formatINR(u.developer_amount)}</td>
                      {canEdit && (
                        <td className="py-1.5 px-2 text-center">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              title="Edit unit"
                              onClick={() => openEditUnit(u)}
                              className="text-slate-500 hover:text-slate-900"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Delete unit"
                              onClick={() => onDeleteSalableUnit(u.id)}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="bg-emerald-50 font-bold border-t-2 border-slate-400 text-slate-900 font-mono">
                <td colSpan={5} className="py-2 px-3 font-sans border-r border-slate-200">
                  3. Total Receipts
                  {(financialMetrics.totalLandownerUnits || 0) > 0 && (
                    <span className="text-[11px] font-normal text-amber-800 ml-2">
                      ({financialMetrics.totalLandownerUnits} Landowner units excluded from revenue)
                    </span>
                  )}
                </td>
                <td className="py-2 px-2 text-center border-r border-slate-200">{financialMetrics.totalDeveloperUnits || 0}</td>
                <td colSpan={2} className="py-2 px-2 border-r border-slate-200" />
                <td className="py-2 px-3 text-right text-sm text-emerald-900 border-r border-slate-200">
                  {formatINR(financialMetrics.totalReceipts)}
                </td>
                {canEdit && <td />}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 7. Project Viability Closing Table */}
      <div id="fin-viability" className="scroll-mt-16 bg-white border border-slate-300 overflow-hidden max-w-2xl">
        <div className="bg-slate-900 text-white px-4 py-2">
          <h3 className="text-xs font-bold tracking-wide uppercase">Project Viability</h3>
        </div>
        <table className="w-full text-xs border-collapse">
          <tbody className="divide-y divide-slate-200">
            <tr>
              <td className="py-2 px-3 text-center font-mono w-12 border-r border-slate-200">1</td>
              <td className="py-2 px-4 font-semibold text-slate-800 border-r border-slate-200">Project Cost</td>
              <td className="py-2 px-4 text-right font-mono font-semibold text-slate-900">{formatINR(financialMetrics.totalProjectCost)}</td>
            </tr>
            <tr>
              <td className="py-2 px-3 text-center font-mono border-r border-slate-200">2</td>
              <td className="py-2 px-4 font-semibold text-slate-800 border-r border-slate-200">Total Receipts</td>
              <td className="py-2 px-4 text-right font-mono font-semibold text-slate-900">{formatINR(financialMetrics.totalReceipts)}</td>
            </tr>
            <tr className={(financialMetrics.netProfit || 0) >= 0 ? 'bg-emerald-50' : 'bg-rose-50'}>
              <td className="py-2.5 px-3 text-center font-mono font-bold border-r border-slate-200">3</td>
              <td className="py-2.5 px-4 font-bold text-slate-900 border-r border-slate-200">Profit (Receipts − Cost)</td>
              <td className={`py-2.5 px-4 text-right font-mono text-sm font-bold ${(financialMetrics.netProfit || 0) >= 0 ? 'text-emerald-900' : 'text-rose-800'}`}>
                {formatINR(financialMetrics.netProfit)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

    </div>
  );
}
