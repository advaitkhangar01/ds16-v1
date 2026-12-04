// client/src/components/projects/feasibility/AreaStatementForm.jsx
// Authentic Excel-structured Area Statement (1..4, A..H) & exact 6-column Floor-wise Proposed P-Line Table.
// All derived figures render strictly from backend `areaMetrics` returned by /feasibility & /preview.

import React, { useState } from 'react';
import {
  Building2,
  RefreshCw,
  RotateCcw,
  AlertTriangle,
  Lock,
  Info
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  ROAD_WIDTHS,
  ROAD_WIDTH_TOTAL_TDR_MAP,
  ROAD_WIDTH_TDR_MAP,
  AREA_BALANCE_ROUNDING_TOLERANCE_SQM,
  formatArea,
  formatNum,
  toDisplayArea,
  fromDisplayArea,
  deriveTdrSplit,
  isParkingOnlyFloor
} from '../../../utils/feasibilityCalculations';

/**
 * Unit-aware decimal input: edits smoothly in active unitDisplay ('sq_m' or 'sq_ft'),
 * validates on blur/commit (never silently clamping negative Net Plotable Area), and persists Sq M.
 */
function AreaUnitInput({
  valueSqm,
  unitDisplay,
  decimals = 3,
  nullable = false,
  disabled = false,
  placeholder = '0.000',
  className = '',
  onChangeSqm
}) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState('');

  const formattedOutside =
    valueSqm === null || valueSqm === undefined || valueSqm === ''
      ? ''
      : Number(toDisplayArea(valueSqm, unitDisplay)).toFixed(decimals);

  const commitSqm = (raw, isBlur = false) => {
    if (raw === '' && nullable) {
      const res = onChangeSqm(null);
      if (res && res.ok === false && isBlur) {
        toast.error(res.error);
        setFocused(false);
      } else if (isBlur) {
        setFocused(false);
      }
      return;
    }
    const valSqm = raw === '' ? 0 : fromDisplayArea(raw, unitDisplay);
    if (!Number.isFinite(valSqm) || valSqm < 0) {
      if (isBlur) setFocused(false);
      return;
    }
    const roundedSqm = Math.round(valSqm * 10000) / 10000;
    const res = onChangeSqm(roundedSqm);
    if (res && res.ok === false && isBlur) {
      toast.error(res.error);
      setFocused(false);
    } else if (isBlur) {
      setFocused(false);
    }
  };

  return (
    <input
      type="number"
      step="any"
      min="0"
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
        commitSqm(raw, false);
      }}
      onBlur={() => commitSqm(text, true)}
      className={className}
    />
  );
}

/**
 * Plain decimal input for dimensionless factors, meters, percentages, or nullable auto-suggest fields.
 * Rejects invalid entries on commit/blur instead of silently clamping.
 */
function PlainDecimalInput({
  value,
  decimals = 3,
  integerOnly = false,
  nullable = false,
  disabled = false,
  placeholder = '',
  className = '',
  onChangeValue
}) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState('');

  const formattedOutside =
    value === null || value === undefined || value === ''
      ? ''
      : integerOnly
        ? String(Math.round(Number(value)))
        : Number(value).toFixed(decimals);

  const commitVal = (raw, isBlur = false) => {
    if (raw === '') {
      const res = onChangeValue(nullable ? null : 0);
      if (res && res.ok === false && isBlur) toast.error(res.error);
      if (isBlur) setFocused(false);
      return;
    }
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed < 0 || (integerOnly && !Number.isInteger(parsed))) {
      if (isBlur) {
        toast.error(integerOnly ? 'Please enter a valid non-negative whole number.' : 'Please enter a valid non-negative number.');
        setFocused(false);
      }
      return;
    }
    const res = onChangeValue(parsed);
    if (res && res.ok === false && isBlur) {
      toast.error(res.error);
      setFocused(false);
    } else if (isBlur) {
      setFocused(false);
    }
  };

  return (
    <input
      type="number"
      step={integerOnly ? '1' : 'any'}
      min="0"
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
        commitVal(raw, false);
      }}
      onBlur={() => commitVal(text, true)}
      className={className}
    />
  );
}

export default function AreaStatementForm({
  project = null,
  statement = {},
  floors = [],
  areaMetrics = {},
  unitDisplay = 'sq_m',
  canEdit = false,
  onUpdateStatement,
  onUpdateFloor,
  onReconcileFloors,
  onEditProjectArea
}) {
  const unitShort = unitDisplay === 'sq_ft' ? 'Sq. Ft.' : 'Sq. Mtr.';
  const isGunthewari = Boolean(statement.is_gunthewari);
  const buildingUse = statement.building_use || 'Residential';
  const isMixedUse = buildingUse === 'Mixed Use';
  const roadWidth = statement.road_width_m ? Number(statement.road_width_m) : '';

  const evaluatedFloors = areaMetrics.evaluatedFloors || floors;
  const evalById = new Map(evaluatedFloors.map((f) => [f.id, f]));

  const primaryResPct =
    statement.primary_fsi_residential_pct !== null && statement.primary_fsi_residential_pct !== undefined
      ? Number(statement.primary_fsi_residential_pct)
      : Number(areaMetrics.primaryFsiResidentialPct ?? (buildingUse === 'Commercial' ? 0 : buildingUse === 'Mixed Use' ? 50 : 100));
  const primaryCommPct =
    statement.primary_fsi_commercial_pct !== null && statement.primary_fsi_commercial_pct !== undefined
      ? Number(statement.primary_fsi_commercial_pct)
      : Math.max(0, Math.round((100 - primaryResPct) * 100) / 100);
  const mixedSum = Math.round((primaryResPct + primaryCommPct) * 100) / 100;
  const isMixedBalanced = Math.abs(mixedSum - 100) <= 0.01 && primaryResPct > 0 && primaryCommPct > 0;

  // Switching classification updates eligibility only; underlying road-width 50/50 split stays intact
  const handleClassificationChange = (gunth) => {
    if (!canEdit) return;
    onUpdateStatement({
      is_gunthewari: gunth,
      proposed_regular_tdr_factor: null,
      proposed_slum_tdr_factor: null
    }, true);
  };

  // Total TDR is strictly road-width derived; changing road width resets to 50/50 & revalidates proposed consumption
  const handleRoadWidthChange = (val) => {
    if (!canEdit || !val) return;
    const w = Number(val);
    const tier = ROAD_WIDTH_TDR_MAP[w];
    if (!tier) return;
    const total = ROAD_WIDTH_TOTAL_TDR_MAP[w];
    onUpdateStatement({
      road_width_m: w,
      regular_tdr_factor: tier.regular,
      slum_tdr_factor: tier.slum,
      total_tdr_factor: total,
      tdr_factor: total,
      is_regular_tdr_overridden: false,
      reset_regular_tdr: true,
      proposed_regular_tdr_factor: null,
      proposed_slum_tdr_factor: null
    }, true);
  };

  const handleBuildingUseChange = (nextUse) => {
    if (!canEdit) return;
    const nextResPct = nextUse === 'Residential' ? 100 : nextUse === 'Commercial' ? 0 : 50;
    const nextCommPct = nextUse === 'Residential' ? 0 : nextUse === 'Commercial' ? 100 : 50;
    onUpdateStatement({
      building_use: nextUse,
      primary_fsi_residential_pct: nextResPct,
      primary_fsi_commercial_pct: nextCommPct
    }, true);
  };

  // Regular TDR editable only on Regular plots within road-width Total TDR; Slum = Total - Regular
  const handlePermRegTdrChange = (val) => {
    if (!canEdit || isGunthewari) return { ok: false, error: 'Gunthewari plots use fixed 50% TDR (25% Regular + 25% Slum); manual split override is disabled.' };
    if (!roadWidth || ROAD_WIDTH_TOTAL_TDR_MAP[roadWidth] === undefined) {
      return { ok: false, error: 'Select an Abutting Road Width (9m–24m) before editing Regular TDR.' };
    }
    const total = ROAD_WIDTH_TOTAL_TDR_MAP[roadWidth];
    const split = deriveTdrSplit(total, val, false);
    if (!split.isSplitValid) {
      return onUpdateStatement({
        total_tdr_factor: total,
        tdr_factor: total,
        regular_tdr_factor: val
      });
    }
    const propReg = statement.proposed_regular_tdr_factor;
    const propSlum = statement.proposed_slum_tdr_factor;
    return onUpdateStatement({
      total_tdr_factor: split.totalTdrFactor,
      tdr_factor: split.totalTdrFactor,
      regular_tdr_factor: split.regularTdrFactor,
      slum_tdr_factor: split.slumTdrFactor,
      is_regular_tdr_overridden: split.isRegularTdrOverridden,
      reset_regular_tdr: false,
      ...(propReg !== null && propReg !== undefined && propReg > split.regularTdrFactor ? { proposed_regular_tdr_factor: null } : {}),
      ...(propSlum !== null && propSlum !== undefined && propSlum > split.slumTdrFactor ? { proposed_slum_tdr_factor: null } : {})
    });
  };

  const handleResetRegularTdrSplit = () => {
    if (!canEdit || isGunthewari || !roadWidth || ROAD_WIDTH_TOTAL_TDR_MAP[roadWidth] === undefined) return;
    const tier = ROAD_WIDTH_TDR_MAP[roadWidth];
    const total = ROAD_WIDTH_TOTAL_TDR_MAP[roadWidth];
    onUpdateStatement({
      total_tdr_factor: total,
      tdr_factor: total,
      regular_tdr_factor: tier.regular,
      slum_tdr_factor: tier.slum,
      is_regular_tdr_overridden: false,
      reset_regular_tdr: true,
      proposed_regular_tdr_factor: null,
      proposed_slum_tdr_factor: null
    }, true);
  };

  const inputCls =
    'w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-slate-900 focus:border-slate-900 font-mono disabled:bg-slate-100 disabled:text-slate-500';
  const tblInputCls =
    'w-24 px-1.5 py-1 text-right text-xs bg-white border border-slate-300 rounded focus:ring-1 focus:ring-slate-900 font-mono disabled:bg-slate-100';

  const commAncPct = Number(areaMetrics.commAncillaryPct ?? 0.8);
  const resAncPct = Number(areaMetrics.resAncillaryPct ?? 0.6);

  return (
    <div className="space-y-4">
      {/* 1. Compact Contextual Plot, Classification & Factor Inputs */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-slate-700" />
            <h3 className="text-sm font-bold text-slate-900">Plot &amp; Permissible / Proposed Parameters</h3>
          </div>
          <span className="text-[11px] text-slate-500">Editing in {unitShort} (canonical storage in Sq. Mtr.)</span>
        </div>

        {/* Plot Area & Independent Records (FR-02 & Section 4) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <div className="flex items-center justify-between gap-1 mb-1">
              <label className="block text-[11px] font-semibold text-slate-700">1. Area Of Plot ({unitShort})</label>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                Inherited from Project
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="flex-1">
                <AreaUnitInput
                  valueSqm={statement.plot_area_sqm}
                  unitDisplay={unitDisplay}
                  disabled={true}
                  className={`${inputCls} bg-slate-50 text-slate-700 cursor-not-allowed`}
                />
              </div>
              {canEdit && onEditProjectArea && (
                <button
                  type="button"
                  onClick={onEditProjectArea}
                  className="px-2 py-1.5 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded transition-colors whitespace-nowrap"
                  title="Edit canonical Plot Area in Project Details"
                >
                  Edit in Project
                </button>
              )}
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">2. As Per City Survey Record ({unitShort})</label>
            <AreaUnitInput
              valueSqm={statement.city_survey_area_sqm}
              unitDisplay={unitDisplay}
              disabled={!canEdit}
              className={inputCls}
              onChangeSqm={(sqm) => onUpdateStatement({ city_survey_area_sqm: sqm })}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">3. As per site ({unitShort})</label>
            <AreaUnitInput
              valueSqm={statement.site_area_sqm}
              unitDisplay={unitDisplay}
              disabled={!canEdit}
              className={inputCls}
              onChangeSqm={(sqm) => onUpdateStatement({ site_area_sqm: sqm })}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">4. Deductions For Proposed D.P. ({unitShort})</label>
            <AreaUnitInput
              valueSqm={statement.dp_deductions_sqm}
              unitDisplay={unitDisplay}
              disabled={!canEdit}
              className={inputCls}
              onChangeSqm={(sqm) => onUpdateStatement({ dp_deductions_sqm: sqm })}
            />
          </div>
        </div>

        {/* Building Use, Mixed-Use Allocation & Road Width / Gunthewari Classification */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Building Use</label>
            <select
              disabled={!canEdit}
              value={buildingUse}
              onChange={(e) => handleBuildingUseChange(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-slate-900"
            >
              <option value="Residential">Residential</option>
              <option value="Commercial">Commercial</option>
              <option value="Mixed Use">Mixed Use</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Plot Classification</label>
            <select
              disabled={!canEdit}
              value={isGunthewari ? 'gunthewari' : 'regular'}
              onChange={(e) => handleClassificationChange(e.target.value === 'gunthewari')}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-slate-900"
            >
              <option value="regular">Regular Development (Regular + Slum TDR)</option>
              <option value="gunthewari">Gunthewari Plot (50% TDR: 25% Reg + 25% Slum)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Abutting Road Width</label>
            <select
              disabled={!canEdit}
              value={roadWidth}
              onChange={(e) => handleRoadWidthChange(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:ring-2 focus:ring-slate-900"
            >
              {!roadWidth && <option value="">Select Road Width (9m–24m)</option>}
              {ROAD_WIDTHS.map((w) => (
                <option key={w} value={w}>
                  {w} m ({isGunthewari ? `Road ${ROAD_WIDTH_TOTAL_TDR_MAP[w].toFixed(2)} → Elig. ${ROAD_WIDTH_TDR_MAP[w].gunthewari} (25%+25%)` : `Total ${ROAD_WIDTH_TOTAL_TDR_MAP[w].toFixed(2)}`})
                </option>
              ))}
            </select>
          </div>

          {isMixedUse ? (
            <div className={`border rounded-lg p-2 ${isMixedBalanced ? 'bg-indigo-50/70 border-indigo-200' : 'bg-rose-50 border-rose-300'}`}>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-bold text-indigo-950">
                  Primary FSI Allocation (Res + Comm = 100%)
                </label>
                <span className={`text-[10px] font-mono font-bold ${isMixedBalanced ? 'text-emerald-700' : 'text-rose-700'}`}>
                  Sum: {mixedSum.toFixed(1)}%
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <div className="flex-1">
                  <span className="text-[10px] text-indigo-800">Residential %</span>
                  <PlainDecimalInput
                    decimals={1}
                    disabled={!canEdit}
                    value={primaryResPct}
                    className="w-full px-2 py-1 text-xs bg-white border border-indigo-300 rounded font-mono"
                    onChangeValue={(val) => {
                      if (val <= 0 || val > 100) {
                        return { ok: false, error: 'Residential % must be greater than 0 and at most 100 for Mixed Use.' };
                      }
                      return onUpdateStatement({
                        primary_fsi_residential_pct: val,
                        primary_fsi_commercial_pct: primaryCommPct,
                        is_mixed_alloc_edit: true
                      });
                    }}
                  />
                </div>
                <div className="flex-1">
                  <span className="text-[10px] text-indigo-800">Commercial %</span>
                  <PlainDecimalInput
                    decimals={1}
                    disabled={!canEdit}
                    value={primaryCommPct}
                    className="w-full px-2 py-1 text-xs bg-white border border-indigo-300 rounded font-mono"
                    onChangeValue={(val) => {
                      if (val <= 0 || val > 100) {
                        return { ok: false, error: 'Commercial % must be greater than 0 and at most 100 for Mixed Use.' };
                      }
                      return onUpdateStatement({
                        primary_fsi_residential_pct: primaryResPct,
                        primary_fsi_commercial_pct: val,
                        is_mixed_alloc_edit: true
                      });
                    }}
                  />
                </div>
              </div>
              {(() => {
                const mixedInvalid =
                  primaryResPct <= 0 ||
                  primaryCommPct <= 0 ||
                  Math.abs(primaryResPct + primaryCommPct - 100) > 0.01;
                if (!mixedInvalid) return null;
                return (
                  <p className="text-[10px] font-medium text-rose-700 mt-1" role="alert">
                    {primaryResPct <= 0 || primaryCommPct <= 0
                      ? 'For Mixed Use buildings, both Residential % and Commercial % must be greater than 0%.'
                      : `Residential % + Commercial % must equal 100% (currently ${(primaryResPct + primaryCommPct).toFixed(1)}%).`}
                  </p>
                );
              })()}
            </div>
          ) : (
            <div className="flex items-end pb-1">
              {isGunthewari ? (
                <div className="w-full text-[11px] bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span>Gunthewari: 50% of Road Total TDR (25% Regular + 25% Slum).</span>
                </div>
              ) : (
                <div className="w-full text-[11px] bg-slate-50 border border-slate-200 text-slate-600 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                  <span>Total TDR road-derived (default 50/50); Slum = Total − Regular.</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Permissible & Proposed FSI/TDR Consumption Factors */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
          {/* Permissible Factors Box */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                Permissible Potential Factors
              </div>
              <div className="flex items-center gap-2">
                {areaMetrics.isRegularTdrOverridden && !isGunthewari && canEdit && (
                  <button
                    type="button"
                    onClick={handleResetRegularTdrSplit}
                    className="text-[10px] font-semibold text-indigo-700 hover:text-indigo-950 flex items-center gap-1 underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset 50/50 TDR
                  </button>
                )}
                <span className="text-[11px] font-mono font-semibold text-slate-700">
                  Road Total TDR: {formatNum(areaMetrics.totalTdrFactor, 3)}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Basic FSI</label>
                <PlainDecimalInput
                  decimals={2}
                  disabled={!canEdit}
                  value={statement.basic_fsi_factor ?? 1.1}
                  className={inputCls}
                  onChangeValue={(v) => onUpdateStatement({ basic_fsi_factor: v })}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Max Paid FSI</label>
                <PlainDecimalInput
                  decimals={2}
                  disabled={!canEdit}
                  value={statement.paid_fsi_factor ?? 0.5}
                  className={inputCls}
                  onChangeValue={(v) => onUpdateStatement({ paid_fsi_factor: v })}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                  Road Split Reg TDR {isGunthewari && '(25% Elig.)'}
                </label>
                <PlainDecimalInput
                  decimals={3}
                  disabled={!canEdit || isGunthewari || !roadWidth}
                  value={areaMetrics.regularTdrFactor ?? 0}
                  className={inputCls}
                  onChangeValue={handlePermRegTdrChange}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                  Road Split Slum TDR
                </label>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={formatNum(areaMetrics.slumTdrFactor ?? 0, 3)}
                  className={inputCls}
                />
              </div>
            </div>
            <div className="text-[10px] font-mono text-slate-600 pt-1 border-t border-slate-200 flex flex-wrap justify-between gap-2">
              <span>
                Eligible TDR: Reg <strong className="text-slate-900">{formatNum(areaMetrics.eligibleRegularTdrFactor, 3)}</strong>
                {' · '}Slum <strong className="text-slate-900">{formatNum(areaMetrics.eligibleSlumTdrFactor, 3)}</strong>
                {' · '}Total <strong className="text-slate-900">{formatNum(areaMetrics.eligibleTdrFactor ?? areaMetrics.totalTdrFactor, 3)}</strong>
              </span>
              {isGunthewari && (
                <span className="text-amber-800 font-sans font-semibold">Gunthewari: 50% TDR (25% Reg + 25% Slum)</span>
              )}
            </div>
          </div>

          {/* Proposed Consumption Factors Box */}
          <div className="bg-emerald-50/50 border border-emerald-200 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-900">
                Proposed Utilization Factors (Suggested / Effective)
              </div>
              {(areaMetrics.isProposedPaidFsiEdited || areaMetrics.isProposedTdrEdited) && canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateStatement(
                      {
                        proposed_paid_fsi_factor: null,
                        proposed_regular_tdr_factor: null,
                        proposed_slum_tdr_factor: null,
                        proposed_tdr_factor: null
                      },
                      true
                    )
                  }
                  className="text-[10px] font-semibold text-emerald-800 hover:text-emerald-950 flex items-center gap-1 underline"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset to Calculated
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                  Proposed Paid FSI{' '}
                  <span className="text-[9px] text-slate-500">
                    ({areaMetrics.isProposedPaidFsiEdited ? `Edited · Sug ${Number(areaMetrics.suggestedPaidFsiFactor ?? 0).toFixed(3)}` : `Suggested ${Number(areaMetrics.suggestedPaidFsiFactor ?? 0).toFixed(3)}`})
                  </span>
                </label>
                <PlainDecimalInput
                  decimals={3}
                  nullable
                  disabled={!canEdit}
                  value={
                    statement.proposed_paid_fsi_factor !== null && statement.proposed_paid_fsi_factor !== undefined
                      ? statement.proposed_paid_fsi_factor
                      : areaMetrics.effectiveProposedPaidFsiFactor
                  }
                  className={inputCls}
                  onChangeValue={(v) => onUpdateStatement({ proposed_paid_fsi_factor: v })}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                  Prop. Regular TDR{' '}
                  <span className="text-[9px] text-slate-500">
                    ({areaMetrics.isProposedTdrEdited ? `Edited · Sug ${Number(areaMetrics.suggestedRegularTdrFactor ?? 0).toFixed(3)}` : `Sug ${Number(areaMetrics.suggestedRegularTdrFactor ?? 0).toFixed(3)}`})
                  </span>
                </label>
                <PlainDecimalInput
                  decimals={3}
                  nullable
                  disabled={!canEdit}
                  value={
                    statement.proposed_regular_tdr_factor !== null && statement.proposed_regular_tdr_factor !== undefined
                      ? statement.proposed_regular_tdr_factor
                      : areaMetrics.effectiveProposedRegularTdrFactor
                  }
                  className={inputCls}
                  onChangeValue={(v) => onUpdateStatement({ proposed_regular_tdr_factor: v })}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                  Prop. Slum TDR{' '}
                  <span className="text-[9px] text-slate-500">
                    ({areaMetrics.isProposedTdrEdited ? `Edited · Sug ${Number(areaMetrics.suggestedSlumTdrFactor ?? 0).toFixed(3)}` : `Sug ${Number(areaMetrics.suggestedSlumTdrFactor ?? 0).toFixed(3)}`})
                  </span>
                </label>
                <PlainDecimalInput
                  decimals={3}
                  nullable
                  disabled={!canEdit}
                  value={
                    statement.proposed_slum_tdr_factor !== null && statement.proposed_slum_tdr_factor !== undefined
                      ? statement.proposed_slum_tdr_factor
                      : areaMetrics.effectiveProposedSlumTdrFactor
                  }
                  className={inputCls}
                  onChangeValue={(v) => onUpdateStatement({ proposed_slum_tdr_factor: v })}
                />
              </div>
            </div>
            <div className="text-[10px] font-mono text-emerald-900 pt-1 border-t border-emerald-200 flex flex-wrap justify-between gap-2">
              <span>
                Remaining Eligible: Paid FSI <strong>{formatNum(areaMetrics.remainingPaidFsiFactor, 3)}</strong>
                {' · '}Reg TDR <strong>{formatNum(areaMetrics.remainingRegularTdrFactor, 3)}</strong>
                {' · '}Slum TDR <strong>{formatNum(areaMetrics.remainingSlumTdrFactor, 3)}</strong>
              </span>
              <span>Total Rem TDR: <strong>{formatNum(areaMetrics.remainingTdrFactor, 3)}</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* 2A. TABLE A — PERMISSIBLE AREA STATEMENT */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="bg-slate-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold tracking-wide uppercase">
            Table A — Permissible Area Statement ({unitShort})
          </h3>
          <span className="text-[11px] text-slate-300">
            System-derived maximum permissible development potential (read-only)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-300 text-[11px]">
                <th className="py-2 px-3 text-left border-r border-slate-200">Particulars</th>
                <th className="py-2 px-3 text-left border-r border-slate-200">Basis / Notes</th>
                <th className="py-2 px-3 text-right border-r border-slate-200 w-28">Factor</th>
                <th className="py-2 px-3 text-right w-40">Permissible Area ({unitShort})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono">
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span>Area of Plot</span>
                    <span className="text-[9px] px-1 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                      Inherited from Project
                    </span>
                  </div>
                </td>
                <td className="py-1.5 px-3 font-sans text-slate-500 border-r border-slate-200">Project Plot Area</td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200 text-slate-400">—</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.plotAreaSqm, unitDisplay, 3)}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">As Per City Survey Record</td>
                <td className="py-1.5 px-3 font-sans text-slate-500 border-r border-slate-200">Independent PR record</td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200 text-slate-400">—</td>
                <td className="py-1.5 px-3 text-right text-slate-600">{formatArea(areaMetrics.citySurveyAreaSqm, unitDisplay, 3)}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">As per site</td>
                <td className="py-1.5 px-3 font-sans text-slate-500 border-r border-slate-200">Actual site measurement</td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200 text-slate-400">—</td>
                <td className="py-1.5 px-3 text-right text-slate-600">{formatArea(areaMetrics.siteAreaSqm, unitDisplay, 3)}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Proposed DP Deductions</td>
                <td className="py-1.5 px-3 font-sans text-slate-500 border-r border-slate-200">Configured deduction</td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200 text-slate-400">—</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.dpDeductionsSqm, unitDisplay, 3)}</td>
              </tr>
              <tr className="bg-slate-50 font-semibold">
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Net Plotable Area</td>
                <td className="py-1.5 px-3 font-sans font-normal text-slate-500 border-r border-slate-200">Plot Area − DP Deductions</td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200 text-slate-400">—</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.plotableAreaSqm, unitDisplay, 3)}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Basic FSI</td>
                <td className="py-1.5 px-3 font-sans text-slate-500 border-r border-slate-200">Approved factor</td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200">{formatNum(statement.basic_fsi_factor ?? 1.1, 3)}</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.permissibleFsiSqm, unitDisplay, 3)}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Paid FSI</td>
                <td className="py-1.5 px-3 font-sans text-slate-500 border-r border-slate-200">Permissible factor</td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200">{formatNum(statement.paid_fsi_factor ?? 0.5, 3)}</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.permissiblePaidFsiSqm, unitDisplay, 3)}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Regular TDR</td>
                <td className="py-1.5 px-3 font-sans text-slate-500 border-r border-slate-200">
                  {areaMetrics.isGunthewari
                    ? 'Gunthewari Regular TDR (25% of Total)'
                    : 'Eligible factor'}
                </td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200">{formatNum(areaMetrics.eligibleRegularTdrFactor ?? areaMetrics.regularTdrFactor, 3)}</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.permissibleRegularTdrSqm, unitDisplay, 3)}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Slum TDR</td>
                <td className="py-1.5 px-3 font-sans text-slate-500 border-r border-slate-200">
                  {areaMetrics.isGunthewari ? 'Gunthewari Slum TDR (25% of Total)' : 'Eligible factor'}
                </td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200">{formatNum(areaMetrics.eligibleSlumTdrFactor ?? areaMetrics.slumTdrFactor, 3)}</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.permissibleSlumTdrSqm, unitDisplay, 3)}</td>
              </tr>
              <tr className="bg-slate-100 font-bold">
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Total Permissible Primary FSI</td>
                <td className="py-1.5 px-3 font-sans font-normal text-slate-600 border-r border-slate-200">
                  Basic + Paid + Eligible TDR (Ratio: {formatNum(areaMetrics.permissibleTotalFsi, 3)})
                </td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200">{formatNum(areaMetrics.permissibleTotalFsi, 3)}</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.permissibleTotalBuiltupSqm, unitDisplay, 3)}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Residential Ancillary Area</td>
                <td className="py-1.5 px-3 font-sans text-slate-500 border-r border-slate-200">
                  {Math.round(resAncPct * 100)}% of Permissible Res. Primary FSI ({formatNum(areaMetrics.primaryFsiResidentialPct ?? 100, 1)}% alloc)
                </td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200">{Math.round(resAncPct * 100)}%</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.permissibleResidentialAncillarySqm, unitDisplay, 3)}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Commercial Ancillary Area</td>
                <td className="py-1.5 px-3 font-sans text-slate-500 border-r border-slate-200">
                  {Math.round(commAncPct * 100)}% of Permissible Comm. Primary FSI ({formatNum(areaMetrics.primaryFsiCommercialPct ?? 0, 1)}% alloc)
                </td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200">{Math.round(commAncPct * 100)}%</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.permissibleCommercialAncillarySqm, unitDisplay, 3)}</td>
              </tr>
              <tr className="bg-slate-50 font-semibold">
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Total Permissible Ancillary Area</td>
                <td className="py-1.5 px-3 font-sans font-normal text-slate-500 border-r border-slate-200">Residential + Commercial Permissible Ancillary</td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200 text-slate-400">—</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.permissibleTotalAncillarySqm, unitDisplay, 3)}</td>
              </tr>
              <tr className="bg-slate-900/5 font-bold border-t-2 border-slate-400">
                <td className="py-2 px-3 font-sans border-r border-slate-200">Total Permissible P-Line</td>
                <td className="py-2 px-3 font-sans font-normal text-slate-600 border-r border-slate-200">Total Permissible Primary FSI + Total Permissible Ancillary</td>
                <td className="py-2 px-3 text-right border-r border-slate-200 text-slate-400">—</td>
                <td className="py-2 px-3 text-right text-slate-900">{formatArea(areaMetrics.permissiblePlineTotalSqm, unitDisplay, 3)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 2B. TABLE B — PROPOSED AREA STATEMENT */}
      <div className="bg-white border border-emerald-200 rounded-xl shadow-sm overflow-hidden">
        <div className="bg-emerald-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold tracking-wide uppercase">
            Table B — Proposed Area Statement ({unitShort})
          </h3>
          <span className="text-[11px] text-emerald-100">
            Architect proposed consumption &amp; independently editable ancillary values (unused Paid FSI / TDR excluded from cost)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-emerald-50 text-slate-700 border-b border-emerald-200 text-[11px]">
                <th className="py-2 px-3 text-left border-r border-slate-200">Particulars</th>
                <th className="py-2 px-3 text-left border-r border-slate-200">Suggested / Status</th>
                <th className="py-2 px-3 text-right border-r border-slate-200 w-28">Factor</th>
                <th className="py-2 px-3 text-right w-48">Proposed Area ({unitShort})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono">
              <tr className="bg-slate-50 font-semibold">
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Net Plotable Area</td>
                <td className="py-1.5 px-3 font-sans font-normal text-slate-500 border-r border-slate-200">Plot Area − DP Deductions</td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200 text-slate-400">—</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.plotableAreaSqm, unitDisplay, 3)}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Basic FSI Proposed</td>
                <td className="py-1.5 px-3 font-sans text-slate-500 border-r border-slate-200">Base FSI of Net Plotable</td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200">{formatNum(statement.basic_fsi_factor ?? 1.1, 3)}</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.proposedBasicFsiSqm, unitDisplay, 3)}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Paid FSI Proposed</td>
                <td className="py-1.5 px-3 font-sans text-slate-500 border-r border-slate-200">
                  {areaMetrics.isProposedPaidFsiEdited ? 'Architect edited' : 'Suggested'} (Rem: {formatNum(areaMetrics.remainingPaidFsiFactor, 3)})
                </td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200 font-semibold text-emerald-800">{formatNum(areaMetrics.effectiveProposedPaidFsiFactor, 3)}</td>
                <td className="py-1.5 px-3 text-right font-semibold text-emerald-800">{formatArea(areaMetrics.proposedPaidFsiSqm, unitDisplay, 3)}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Regular TDR Proposed</td>
                <td className="py-1.5 px-3 font-sans text-slate-500 border-r border-slate-200">
                  {`Effective (Rem: ${formatNum(areaMetrics.remainingRegularTdrFactor, 3)})`}
                </td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200">{formatNum(areaMetrics.effectiveProposedRegularTdrFactor, 3)}</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.regularTdrSqm, unitDisplay, 3)}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Slum TDR Proposed</td>
                <td className="py-1.5 px-3 font-sans text-slate-500 border-r border-slate-200">
                  Effective (Rem: {formatNum(areaMetrics.remainingSlumTdrFactor, 3)})
                </td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200">{formatNum(areaMetrics.effectiveProposedSlumTdrFactor, 3)}</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.slumTdrSqm, unitDisplay, 3)}</td>
              </tr>
              <tr className="bg-slate-100 font-bold">
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Total Proposed Primary FSI</td>
                <td className="py-1.5 px-3 font-sans font-normal text-slate-600 border-r border-slate-200">
                  Basic + Paid + Consumed TDR (Ratio: {formatNum(areaMetrics.proposedTotalFsi, 3)})
                </td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200">{formatNum(areaMetrics.proposedTotalFsi, 3)}</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.proposedTotalBuiltupSqm, unitDisplay, 3)}</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span>Residential Ancillary Area</span>
                    {areaMetrics.hasResAncillaryOverride && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-semibold">
                        Override Active
                      </span>
                    )}
                    {areaMetrics.hasResAncillaryBasisDrift && (
                      <span
                        title="Proposed Primary FSI or allocation changed after this override was saved"
                        className="text-[9px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 border border-rose-300 font-semibold inline-flex items-center gap-0.5"
                      >
                        <AlertTriangle className="w-2.5 h-2.5" />
                        Basis Drift
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-1.5 px-3 font-sans text-slate-600 border-r border-slate-200">
                  Suggested ({Math.round(resAncPct * 100)}% of Proposed Res):{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {formatArea(areaMetrics.suggestedResidentialAncillarySqm, unitDisplay, 2)}
                  </span>
                </td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200">{Math.round(resAncPct * 100)}% sug.</td>
                <td className="py-1.5 px-3 text-right">
                  {canEdit ? (
                    <div className="inline-flex items-center gap-1.5 justify-end">
                      <AreaUnitInput
                        decimals={2}
                        nullable={true}
                        valueSqm={
                          statement.proposed_residential_ancillary_sqm !== null && statement.proposed_residential_ancillary_sqm !== undefined
                            ? statement.proposed_residential_ancillary_sqm
                            : areaMetrics.proposedResidentialAncillarySqm
                        }
                        unitDisplay={unitDisplay}
                        className={`w-28 px-2 py-1 text-right text-xs border rounded font-mono ${
                          areaMetrics.hasResAncillaryOverride
                            ? 'bg-amber-50 border-amber-400 font-semibold text-amber-900'
                            : 'bg-white border-slate-300'
                        }`}
                        onChangeSqm={(sqm) =>
                          onUpdateStatement({
                            proposed_residential_ancillary_sqm: sqm,
                            ...(statement.proposed_res_ancillary_basis_sqm === null || statement.proposed_res_ancillary_basis_sqm === undefined
                              ? { proposed_res_ancillary_basis_sqm: areaMetrics.suggestedResidentialAncillarySqm }
                              : {})
                          })
                        }
                      />
                      {areaMetrics.hasResAncillaryOverride && (
                        <button
                          type="button"
                          title="Reset Residential Ancillary to calculated suggestion"
                          onClick={() =>
                            onUpdateStatement(
                              { proposed_residential_ancillary_sqm: null, proposed_res_ancillary_basis_sqm: null },
                              true
                            )
                          }
                          className="text-amber-700 hover:text-amber-950 p-0.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ) : (
                    formatArea(areaMetrics.proposedResidentialAncillarySqm, unitDisplay, 3)
                  )}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span>Commercial Ancillary Area</span>
                    {areaMetrics.hasCommAncillaryOverride && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-semibold">
                        Override Active
                      </span>
                    )}
                    {areaMetrics.hasCommAncillaryBasisDrift && (
                      <span
                        title="Proposed Primary FSI or allocation changed after this override was saved"
                        className="text-[9px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 border border-rose-300 font-semibold inline-flex items-center gap-0.5"
                      >
                        <AlertTriangle className="w-2.5 h-2.5" />
                        Basis Drift
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-1.5 px-3 font-sans text-slate-600 border-r border-slate-200">
                  Suggested ({Math.round(commAncPct * 100)}% of Proposed Comm):{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {formatArea(areaMetrics.suggestedCommercialAncillarySqm, unitDisplay, 2)}
                  </span>
                </td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200">{Math.round(commAncPct * 100)}% sug.</td>
                <td className="py-1.5 px-3 text-right">
                  {canEdit ? (
                    <div className="inline-flex items-center gap-1.5 justify-end">
                      <AreaUnitInput
                        decimals={2}
                        nullable={true}
                        valueSqm={
                          statement.proposed_commercial_ancillary_sqm !== null && statement.proposed_commercial_ancillary_sqm !== undefined
                            ? statement.proposed_commercial_ancillary_sqm
                            : areaMetrics.proposedCommercialAncillarySqm
                        }
                        unitDisplay={unitDisplay}
                        className={`w-28 px-2 py-1 text-right text-xs border rounded font-mono ${
                          areaMetrics.hasCommAncillaryOverride
                            ? 'bg-amber-50 border-amber-400 font-semibold text-amber-900'
                            : 'bg-white border-slate-300'
                        }`}
                        onChangeSqm={(sqm) =>
                          onUpdateStatement({
                            proposed_commercial_ancillary_sqm: sqm,
                            ...(statement.proposed_comm_ancillary_basis_sqm === null || statement.proposed_comm_ancillary_basis_sqm === undefined
                              ? { proposed_comm_ancillary_basis_sqm: areaMetrics.suggestedCommercialAncillarySqm }
                              : {})
                          })
                        }
                      />
                      {areaMetrics.hasCommAncillaryOverride && (
                        <button
                          type="button"
                          title="Reset Commercial Ancillary to calculated suggestion"
                          onClick={() =>
                            onUpdateStatement(
                              { proposed_commercial_ancillary_sqm: null, proposed_comm_ancillary_basis_sqm: null },
                              true
                            )
                          }
                          className="text-amber-700 hover:text-amber-950 p-0.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ) : (
                    formatArea(areaMetrics.proposedCommercialAncillarySqm, unitDisplay, 3)
                  )}
                </td>
              </tr>
              <tr className="bg-slate-50 font-semibold">
                <td className="py-1.5 px-3 font-sans border-r border-slate-200">Total Proposed Ancillary Area</td>
                <td className="py-1.5 px-3 font-sans font-normal text-slate-500 border-r border-slate-200">Effective Res + Effective Comm Ancillary</td>
                <td className="py-1.5 px-3 text-right border-r border-slate-200 text-slate-400">—</td>
                <td className="py-1.5 px-3 text-right">{formatArea(areaMetrics.totalProposedAncillarySqm, unitDisplay, 3)}</td>
              </tr>
              <tr className="bg-emerald-50 font-bold border-t-2 border-emerald-400">
                <td className="py-2 px-3 font-sans border-r border-slate-200">Total Proposed P-Line</td>
                <td className="py-2 px-3 font-sans font-normal text-emerald-900 border-r border-slate-200">
                  {areaMetrics.isProposedPlineOverridden
                    ? 'Manual Total P-Line Override active'
                    : 'Total Proposed Primary FSI + Total Proposed Ancillary'}
                </td>
                <td className="py-2 px-3 text-right border-r border-slate-200 font-sans">
                  {canEdit && (
                    areaMetrics.isProposedPlineOverridden ? (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateStatement({
                            is_proposed_pline_overridden: false,
                            total_proposed_pline_override_sqm: null
                          }, true)
                        }
                        className="text-[10px] text-rose-700 underline hover:text-rose-900"
                      >
                        Reset Override
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateStatement({
                            is_proposed_pline_overridden: true,
                            total_proposed_pline_override_sqm: areaMetrics.calculatedProposedPlineSqm || 0
                          }, true)
                        }
                        className="text-[10px] text-slate-600 underline hover:text-slate-900"
                      >
                        Override P-Line
                      </button>
                    )
                  )}
                </td>
                <td className="py-2 px-3 text-right text-emerald-900">
                  {formatArea(
                    areaMetrics.isProposedPlineOverridden
                      ? areaMetrics.effectiveProposedPlineSqm
                      : (areaMetrics.table1ProposedPlineTotalSqm ?? areaMetrics.effectiveProposedPlineSqm),
                    unitDisplay,
                    3
                  )}
                </td>
              </tr>
              {statement.is_proposed_pline_overridden && (
                <tr className="bg-amber-50/70">
                  <td colSpan={3} className="py-1.5 px-3 text-right font-sans text-[11px] font-semibold text-amber-900 border-r border-slate-200">
                    Manual Proposed Total P-Line Override ({unitShort}) — Calc: {formatArea(areaMetrics.calculatedProposedPlineSqm, unitDisplay, 2)}:
                  </td>
                  <td className="py-1.5 px-3 text-right">
                    <AreaUnitInput
                      valueSqm={statement.total_proposed_pline_override_sqm}
                      unitDisplay={unitDisplay}
                      disabled={!canEdit}
                      className={tblInputCls}
                      onChangeSqm={(sqm) => onUpdateStatement({ total_proposed_pline_override_sqm: sqm })}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2C. SEPARATE PERMISSIBLE vs PROPOSED ANCILLARY AREA TABLES */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Permissible Ancillary Area Table */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between">
            <h3 className="text-xs font-bold tracking-wide uppercase">
              Permissible Ancillary Area ({unitShort})
            </h3>
            <span className="text-[10px] text-slate-300">Max calculation-driven potential</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 text-[11px]">
                  <th className="py-2 px-3 text-left border-r border-slate-200">Use</th>
                  <th className="py-2 px-3 text-right border-r border-slate-200">Primary FSI</th>
                  <th className="py-2 px-3 text-right border-r border-slate-200">Factor</th>
                  <th className="py-2 px-3 text-right">Permissible Ancillary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono">
                <tr>
                  <td className="py-1.5 px-3 font-sans border-r border-slate-200">Residential</td>
                  <td className="py-1.5 px-3 text-right border-r border-slate-200">{formatArea(areaMetrics.permissibleResidentialFsiSqm, unitDisplay, 3)}</td>
                  <td className="py-1.5 px-3 text-right border-r border-slate-200">{Math.round(resAncPct * 100)}%</td>
                  <td className="py-1.5 px-3 text-right font-semibold">{formatArea(areaMetrics.permissibleResidentialAncillarySqm, unitDisplay, 3)}</td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-sans border-r border-slate-200">Commercial</td>
                  <td className="py-1.5 px-3 text-right border-r border-slate-200">{formatArea(areaMetrics.permissibleCommercialFsiSqm, unitDisplay, 3)}</td>
                  <td className="py-1.5 px-3 text-right border-r border-slate-200">{Math.round(commAncPct * 100)}%</td>
                  <td className="py-1.5 px-3 text-right font-semibold">{formatArea(areaMetrics.permissibleCommercialAncillarySqm, unitDisplay, 3)}</td>
                </tr>
                <tr className="bg-slate-100 font-bold">
                  <td className="py-2 px-3 font-sans border-r border-slate-200">Total</td>
                  <td className="py-2 px-3 text-right border-r border-slate-200">{formatArea(areaMetrics.permissibleTotalBuiltupSqm, unitDisplay, 3)}</td>
                  <td className="py-2 px-3 text-right border-r border-slate-200 text-slate-400">—</td>
                  <td className="py-2 px-3 text-right text-slate-900">{formatArea(areaMetrics.permissibleTotalAncillarySqm, unitDisplay, 3)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Proposed Ancillary Area Table */}
        <div className="bg-white border border-emerald-200 rounded-xl shadow-sm overflow-hidden">
          <div className="bg-emerald-900 text-white px-4 py-2 flex items-center justify-between">
            <h3 className="text-xs font-bold tracking-wide uppercase">
              Proposed Ancillary Area ({unitShort})
            </h3>
            <span className="text-[10px] text-emerald-100">Independently editable vs permissible cap</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-emerald-50 text-slate-700 border-b border-emerald-200 text-[11px]">
                  <th className="py-2 px-2.5 text-left border-r border-slate-200">Use</th>
                  <th className="py-2 px-2.5 text-right border-r border-slate-200">Suggested</th>
                  <th className="py-2 px-2.5 text-right border-r border-slate-200">Proposed (Editable)</th>
                  <th className="py-2 px-2.5 text-right border-r border-slate-200">Max Permissible</th>
                  <th className="py-2 px-2.5 text-right border-r border-slate-200">Balance</th>
                  <th className="py-2 px-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono">
                {(() => {
                  const resRaw = statement.proposed_residential_ancillary_sqm;
                  const commRaw = statement.proposed_commercial_ancillary_sqm;
                  const resSuggested = areaMetrics.suggestedResidentialAncillarySqm || 0;
                  const commSuggested = areaMetrics.suggestedCommercialAncillarySqm || 0;
                  const resEffective = resRaw !== null && resRaw !== undefined ? Number(resRaw) : (areaMetrics.proposedResidentialAncillarySqm ?? resSuggested);
                  const commEffective = commRaw !== null && commRaw !== undefined ? Number(commRaw) : (areaMetrics.proposedCommercialAncillarySqm ?? commSuggested);
                  const resMaxPerm = areaMetrics.permissibleResidentialAncillarySqm || 0;
                  const commMaxPerm = areaMetrics.permissibleCommercialAncillarySqm || 0;

                  const rows = [
                    {
                      key: 'res',
                      label: 'Residential',
                      suggested: resSuggested,
                      effective: resEffective,
                      maxPerm: resMaxPerm,
                      rawVal: resRaw,
                      basisVal: statement.proposed_res_ancillary_basis_sqm,
                      hasOverride: areaMetrics.hasResAncillaryOverride || (resRaw !== null && resRaw !== undefined),
                      hasDrift: areaMetrics.hasResAncillaryBasisDrift,
                      fieldKey: 'proposed_residential_ancillary_sqm',
                      basisKey: 'proposed_res_ancillary_basis_sqm'
                    },
                    {
                      key: 'comm',
                      label: 'Commercial',
                      suggested: commSuggested,
                      effective: commEffective,
                      maxPerm: commMaxPerm,
                      rawVal: commRaw,
                      basisVal: statement.proposed_comm_ancillary_basis_sqm,
                      hasOverride: areaMetrics.hasCommAncillaryOverride || (commRaw !== null && commRaw !== undefined),
                      hasDrift: areaMetrics.hasCommAncillaryBasisDrift,
                      fieldKey: 'proposed_commercial_ancillary_sqm',
                      basisKey: 'proposed_comm_ancillary_basis_sqm'
                    }
                  ];

                  const totalSuggested = resSuggested + commSuggested;
                  const totalEffective = resEffective + commEffective;
                  const totalMaxPerm = areaMetrics.permissibleTotalAncillarySqm || (resMaxPerm + commMaxPerm);
                  const totalBalance = totalMaxPerm - totalEffective;

                  return (
                    <>
                      {rows.map((row) => {
                        const balance = row.maxPerm - row.effective;
                        const exceededBy = row.effective - row.maxPerm;
                        const exceeds = exceededBy > 0.01;
                        return (
                          <tr key={row.key}>
                            <td className="py-1.5 px-2.5 font-sans border-r border-slate-200 font-medium">{row.label}</td>
                            <td className="py-1.5 px-2.5 text-right border-r border-slate-200 text-slate-600">
                              {formatArea(row.suggested, unitDisplay, 2)}
                            </td>
                            <td className="py-1.5 px-2.5 text-right border-r border-slate-200">
                              {canEdit ? (
                                <div className="inline-flex items-center gap-1 justify-end">
                                  <AreaUnitInput
                                    decimals={2}
                                    nullable={true}
                                    valueSqm={row.rawVal !== null && row.rawVal !== undefined ? row.rawVal : row.effective}
                                    unitDisplay={unitDisplay}
                                    className={`w-24 px-1.5 py-1 text-right text-xs border rounded font-mono ${
                                      exceeds
                                        ? 'bg-rose-50 border-rose-400 text-rose-900 font-semibold'
                                        : row.hasOverride
                                          ? 'bg-amber-50 border-amber-400 text-amber-900 font-semibold'
                                          : 'bg-white border-slate-300'
                                    }`}
                                    onChangeSqm={(sqm) =>
                                      onUpdateStatement({
                                        [row.fieldKey]: sqm,
                                        ...(sqm !== null && (row.basisVal === null || row.basisVal === undefined)
                                          ? { [row.basisKey]: row.suggested }
                                          : sqm === null
                                            ? { [row.basisKey]: null }
                                            : {})
                                      })
                                    }
                                  />
                                  {row.hasOverride && (
                                    <button
                                      type="button"
                                      title={`Reset ${row.label} Ancillary to suggested`}
                                      onClick={() => onUpdateStatement({ [row.fieldKey]: null, [row.basisKey]: null }, true)}
                                      className="text-amber-700 hover:text-amber-950 p-0.5"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              ) : (
                                formatArea(row.effective, unitDisplay, 2)
                              )}
                            </td>
                            <td className="py-1.5 px-2.5 text-right border-r border-slate-200">{formatArea(row.maxPerm, unitDisplay, 2)}</td>
                            <td className={`py-1.5 px-2.5 text-right border-r border-slate-200 ${exceeds ? 'text-rose-700 font-bold' : 'text-emerald-800'}`}>
                              {formatArea(balance, unitDisplay, 2)}
                            </td>
                            <td className="py-1.5 px-2.5 text-center font-sans">
                              {exceeds ? (
                                <span
                                  title={`${row.label} Proposed exceeds Max Permissible by ${formatArea(exceededBy, unitDisplay, 2)} ${unitShort}`}
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold"
                                >
                                  Exceeds by {formatArea(exceededBy, unitDisplay, 2)}
                                </span>
                              ) : row.hasDrift ? (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">Basis Drift</span>
                              ) : row.hasOverride ? (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">Override</span>
                              ) : (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 font-medium">Valid</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-emerald-50 font-bold">
                        <td className="py-2 px-2.5 font-sans border-r border-slate-200">Total</td>
                        <td className="py-2 px-2.5 text-right border-r border-slate-200">
                          {formatArea(totalSuggested, unitDisplay, 2)}
                        </td>
                        <td className="py-2 px-2.5 text-right border-r border-slate-200">
                          {formatArea(totalEffective, unitDisplay, 2)}
                        </td>
                        <td className="py-2 px-2.5 text-right border-r border-slate-200">
                          {formatArea(totalMaxPerm, unitDisplay, 2)}
                        </td>
                        <td className={`py-2 px-2.5 text-right border-r border-slate-200 ${totalBalance < -0.01 ? 'text-rose-700' : ''}`}>
                          {formatArea(totalBalance, unitDisplay, 2)}
                        </td>
                        <td className="py-2 px-2.5 text-center font-sans text-[10px] text-slate-600">—</td>
                      </tr>
                    </>
                  );
                })()}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 3. Authentic Excel Table 2: Exact 6-Column Proposed P-Line Area Statement */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="bg-slate-800 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold tracking-wide uppercase">
              Table 2 — Proposed P-Line Area Statement ({unitShort})
            </h3>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Floors synchronized from Central Building Configuration ({areaMetrics.applicableHabitableFloorsCount || 0} habitable floors)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] bg-white/10 px-2.5 py-1 rounded border border-white/20">
              <span className="text-slate-200 font-semibold">Lobby Area %:</span>
              <PlainDecimalInput
                decimals={2}
                disabled={!canEdit}
                value={statement.lobby_area_pct ?? areaMetrics.lobbyAreaPct ?? 15}
                className="w-14 px-1.5 py-0.5 text-right text-xs bg-white text-slate-900 border border-slate-300 rounded font-mono disabled:bg-slate-200"
                onChangeValue={(v) => {
                  if (v < 0 || v > 100) {
                    return { ok: false, error: 'Lobby Area Percentage must be between 0 and 100.' };
                  }
                  return onUpdateStatement({ lobby_area_pct: v });
                }}
              />
              <span className="text-slate-300">%</span>
            </label>
            {canEdit && (
              <button
                type="button"
                onClick={onReconcileFloors}
                className="px-2.5 py-1 text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white rounded border border-white/20 flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Sync From Building Config</span>
              </button>
            )}
          </div>
        </div>

        {areaMetrics.isPlineInconsistent && areaMetrics.plineInconsistencyMessage && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>{areaMetrics.plineInconsistencyMessage}</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-300 text-[11px]">
                <th className="py-2 px-3 text-left border-r border-slate-200">1. Floor</th>
                <th className="py-2 px-3 text-center border-r border-slate-200">2. Height (m)</th>
                <th className="py-2 px-3 text-right border-r border-slate-200">3. P-Line Area ({unitShort})</th>
                <th className="py-2 px-3 text-right border-r border-slate-200">4. Lobby Area ({unitShort})</th>
                <th className="py-2 px-3 text-right border-r border-slate-200">5. No. of Units</th>
                <th className="py-2 px-3 text-right">6. Built-up for Sale (1 Unit) ({unitShort})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono">
              {floors.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center font-sans text-slate-500">
                    No floor rows configured. Click &ldquo;Sync From Building Config&rdquo;.
                  </td>
                </tr>
              ) : (
                floors.map((fl) => {
                  const ev = evalById.get(fl.id) || fl;
                  const isParking = isParkingOnlyFloor(fl) || Boolean(ev.is_parking);
                  const isGroundParking = Boolean(ev.is_ground_parking);
                  const isHabitable = !isParking && (ev.is_habitable !== undefined ? ev.is_habitable : (fl.floor_type !== 'parking' && fl.floor_type !== 'terrace' && fl.floor_type !== 'service'));
                  const isHeightContrib =
                    ev.contributes_to_height !== undefined
                      ? Boolean(ev.contributes_to_height)
                      : !(fl.floor_type === 'terrace' || fl.floor_subtype === 'basement' || /^basement/i.test(fl.floor_name || ''));
                  const unitCountVal = Number(ev.no_of_units ?? fl.no_of_units ?? 0);

                  return (
                    <tr key={fl.id} className={isHabitable ? 'bg-white' : 'bg-slate-50/70 text-slate-500'}>
                      <td className="py-1.5 px-3 font-sans font-medium text-slate-800 border-r border-slate-200 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{fl.floor_name}</span>
                          {isParking && (
                            <span className="text-[10px] font-sans px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-normal" title="Parking-only floor: 0.00 m² P-Line">
                              Parking
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-1.5 px-3 text-center border-r border-slate-200">
                        <div className="inline-flex items-center gap-1 justify-center">
                          <PlainDecimalInput
                            decimals={2}
                            disabled={!canEdit || isGroundParking}
                            value={isGroundParking ? 0 : (fl.height_meters ?? 0)}
                            className="w-20 px-1.5 py-0.5 text-center text-xs bg-white border border-slate-300 rounded font-mono disabled:bg-slate-100"
                            onChangeValue={(v) => onUpdateFloor(fl.id, { height_meters: v })}
                          />
                          {!isHeightContrib && (
                            <span
                              title={isGroundParking ? 'Ground Parking / Stilt Parking: 0.00 m height, excluded from Building Height H' : 'Basements and roof terrace are excluded from building height H (Margin H/5)'}
                              className="text-[9px] font-sans px-1 py-0.5 rounded bg-slate-200 text-slate-600"
                            >
                              Excl. H
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-1.5 px-3 text-right border-r border-slate-200">
                        <div className="inline-flex items-center gap-1">
                          {isHabitable ? (
                            <AreaUnitInput
                              decimals={2}
                              disabled={!canEdit}
                              valueSqm={fl.is_pline_overridden ? fl.pline_area_sqm : ev.pline_area_sqm}
                              unitDisplay={unitDisplay}
                              className={`w-24 px-1.5 py-0.5 text-right text-xs border rounded font-mono ${
                                fl.is_pline_overridden
                                  ? 'bg-amber-50 border-amber-400 font-semibold text-amber-900'
                                  : 'bg-white border-slate-300'
                              }`}
                              onChangeSqm={(sqm) =>
                                onUpdateFloor(fl.id, { pline_area_sqm: sqm, is_pline_overridden: true })
                              }
                            />
                          ) : (
                            <span className="text-slate-400">0.00</span>
                          )}
                          {isHabitable && fl.is_pline_overridden && canEdit && (
                            <button
                              type="button"
                              title="Reset manual P-Line override to equal distribution"
                              onClick={() => onUpdateFloor(fl.id, { is_pline_overridden: false }, true)}
                              className="text-amber-700 hover:text-amber-950"
                            >
                              <RotateCcw className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-1.5 px-3 text-right border-r border-slate-200">
                        <div className="inline-flex items-center gap-1">
                          {isHabitable ? (
                            <AreaUnitInput
                              decimals={2}
                              disabled={!canEdit}
                              valueSqm={fl.is_lobby_overridden ? fl.lobby_area_sqm : ev.lobby_area_sqm}
                              unitDisplay={unitDisplay}
                              className={`w-24 px-1.5 py-0.5 text-right text-xs border rounded font-mono ${
                                fl.is_lobby_overridden
                                  ? 'bg-amber-50 border-amber-400 font-semibold text-amber-900'
                                  : 'bg-white border-slate-300'
                              }`}
                              onChangeSqm={(sqm) =>
                                onUpdateFloor(fl.id, { lobby_area_sqm: sqm, is_lobby_overridden: true })
                              }
                            />
                          ) : (
                            <span className="text-slate-400">0.00</span>
                          )}
                          {isHabitable && fl.is_lobby_overridden && ev.is_lobby_basis_drift && (
                            <span
                              title={`Lobby basis drifted: Calculated is now ${Number(ev.calculated_lobby_sqm ?? 0).toFixed(2)} m² (was ${Number(ev.lobby_basis_sqm ?? 0).toFixed(2)} m²)`}
                              className="text-[9px] font-sans px-1 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300"
                            >
                              Drift
                            </span>
                          )}
                          {isHabitable && fl.is_lobby_overridden && canEdit && (
                            <button
                              type="button"
                              title={`Reset manual Lobby override to ${Number(areaMetrics.lobbyAreaPct ?? 15).toFixed(1)}%`}
                              onClick={() => onUpdateFloor(fl.id, { is_lobby_overridden: false }, true)}
                              className="text-amber-700 hover:text-amber-950"
                            >
                              <RotateCcw className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-1.5 px-3 text-right border-r border-slate-200">
                        {isHabitable ? (
                          <PlainDecimalInput
                            integerOnly
                            decimals={0}
                            disabled={!canEdit}
                            value={fl.no_of_units ?? 0}
                            className="w-20 px-1.5 py-0.5 text-right text-xs bg-white border border-slate-300 rounded font-mono disabled:bg-slate-100"
                            onChangeValue={(v) => onUpdateFloor(fl.id, { no_of_units: v })}
                          />
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-1.5 px-3 text-right font-semibold text-slate-900">
                        {isHabitable && unitCountVal > 0 ? (
                          formatArea(ev.area_for_1_unit_raw ?? ev.area_for_1_unit ?? 0, unitDisplay, 3)
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold border-t-2 border-slate-400 font-mono text-slate-900">
                <td className="py-2 px-3 font-sans border-r border-slate-200">TOTAL</td>
                <td className="py-2 px-3 text-center border-r border-slate-200" title="Above-ground building height H excluding basements and roof terrace">
                  {formatNum(areaMetrics.totalHeightMeters, 2)} m
                </td>
                <td className="py-2 px-3 text-right border-r border-slate-200 text-emerald-900">{formatArea(areaMetrics.totalProposedPlineSqm, unitDisplay, 2)}</td>
                <td className="py-2 px-3 text-right border-r border-slate-200">{formatArea(areaMetrics.totalLobbyAreaSqm, unitDisplay, 2)}</td>
                <td className="py-2 px-3 text-right border-r border-slate-200">{areaMetrics.totalUnitsCount ?? 0}</td>
                <td
                  className="py-2 px-3 text-right"
                  title="Weighted Average Area per Unit = Total Saleable Area (P-Line − Lobby) / Total Units"
                >
                  {(areaMetrics.totalUnitsCount || 0) > 0
                    ? `Avg: ${formatArea(areaMetrics.weightedAverageAreaPerUnitRaw ?? areaMetrics.weightedAverageAreaPerUnitSqm, unitDisplay, 3)}`
                    : '—'}
                </td>
              </tr>
              <tr className="bg-emerald-50/60 border-t border-slate-200 text-[11px]">
                <td colSpan={2} className="py-1.5 px-3 font-semibold text-slate-700 border-r border-slate-200">
                  Total Saleable Area (P-Line − Lobby)
                </td>
                <td className="py-1.5 px-3 text-right font-mono font-bold text-emerald-900 border-r border-slate-200">
                  {formatArea(areaMetrics.totalBuiltupForSaleSqm, unitDisplay, 3)}
                </td>
                <td colSpan={3} className="py-1.5 px-3 text-slate-600">
                  Col 6 TOTAL shows <strong className="text-slate-800">Weighted Average Area / Unit</strong> (Total Saleable ÷ Total Units)
                </td>
              </tr>
              <tr className="bg-slate-50 border-t border-slate-200 text-[11px]">
                <td colSpan={2} className="py-1.5 px-3 font-semibold text-slate-700 border-r border-slate-200">
                  Area Balance (Permissible H − Proposed Floor Sum)
                </td>
                <td className="py-1.5 px-3 text-right font-mono font-bold border-r border-slate-200">
                  <span className={areaMetrics.isAreaBalanceWithinTolerance === false ? 'text-amber-700' : 'text-slate-900'}>
                    {formatArea(areaMetrics.areaBalanceSqm, unitDisplay, 3)}
                  </span>
                  {areaMetrics.isAreaBalanceWithinTolerance !== false && Math.abs(Number(areaMetrics.areaBalanceSqm || 0)) > 0.0001 && (
                    <span className="ml-1.5 text-[10px] font-sans font-normal text-emerald-700">
                      (±{AREA_BALANCE_ROUNDING_TOLERANCE_SQM} tol.)
                    </span>
                  )}
                </td>
                <td colSpan={3} className="py-1.5 px-3 font-semibold text-slate-700">
                  Margin Required (Building Height H / 5, excl. Basement &amp; Terrace):{' '}
                  <span className="font-mono font-bold text-slate-900">{formatNum(areaMetrics.marginHBy5Meters, 2)} m</span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
