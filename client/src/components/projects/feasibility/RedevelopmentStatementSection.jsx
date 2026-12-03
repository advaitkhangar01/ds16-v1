// client/src/components/projects/feasibility/RedevelopmentStatementSection.jsx
// Multi-Plot Financial Statement of Redevelopment section placed after Project Viability Summary.

import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Check, X, Info } from 'lucide-react';
import { formatINR } from '../../../utils/feasibilityCalculations';

function ReadOnlyCostCell({ item }) {
  if (!item || item.status === 'unresolved') {
    return (
      <span
        className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded"
        title={item?.source || 'Not mapped in DS16 financial schema'}
      >
        <span>Unresolved (Not Mapped)</span>
        <Info className="w-3 h-3" />
      </span>
    );
  }
  if (item.status === 'unattributed' || item.amount === null || item.amount === undefined) {
    return (
      <span
        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded"
        title={item?.source || 'No plot-level feasibility linked'}
      >
        <span>Unattributed</span>
        <Info className="w-3 h-3" />
      </span>
    );
  }
  return (
    <span className="font-mono font-semibold text-slate-900" title={item.source || 'Calculated'}>
      {formatINR(item.amount)}
    </span>
  );
}

export default function RedevelopmentStatementSection({
  plots = [],
  summary = {},
  availableLinkProjects = [],
  canEdit = false,
  onAddPlot,
  onUpdatePlot,
  onDeletePlot
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [newIdent, setNewIdent] = useState('');
  const [newSourceMode, setNewSourceMode] = useState('unattributed');
  const [newLinkedProjectId, setNewLinkedProjectId] = useState('');
  const [newLiaisoning, setNewLiaisoning] = useState('');
  const [newProfit, setNewProfit] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [editingIdentId, setEditingIdentId] = useState(null);
  const [editIdentVal, setEditIdentVal] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [profitDrafts, setProfitDrafts] = useState({});
  const [liaisoningDrafts, setLiaisoningDrafts] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});

  const hasParentPlot = plots.some((p) => p.source_mode === 'parent_project');

  const openAddForm = () => {
    const nextNum = String(plots.length + 1).padStart(2, '0');
    setNewIdent(`PLOT NO. ${nextNum}`);
    setNewSourceMode(hasParentPlot ? 'unattributed' : 'parent_project');
    setNewLinkedProjectId('');
    setNewLiaisoning('');
    setNewProfit('');
    setAddOpen(true);
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newIdent.trim() || !onAddPlot) return;
    setSubmitting(true);
    try {
      const ok = await onAddPlot({
        plot_identifier: newIdent.trim(),
        source_mode: newSourceMode,
        linked_project_id: newSourceMode === 'linked_project' ? Number(newLinkedProjectId) : null,
        liaisoning_cost: newLiaisoning === '' ? null : Number(newLiaisoning),
        expected_profit_salable: newProfit === '' ? null : Number(newProfit)
      });
      if (ok) setAddOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveIdent = async (plotId) => {
    if (!editIdentVal.trim() || !onUpdatePlot) return;
    const ok = await onUpdatePlot(plotId, { plot_identifier: editIdentVal.trim() });
    if (ok) setEditingIdentId(null);
  };

  const handleMoneyCommit = async (plotId, fieldKey, currentVal, rawVal) => {
    if (!onUpdatePlot) return;
    const errKey = `${plotId}:${fieldKey}`;
    const trimmed = String(rawVal ?? '').trim();
    const nextVal = trimmed === '' ? null : Number(trimmed);
    if (nextVal !== null && (!Number.isFinite(nextVal) || nextVal < 0)) {
      setFieldErrors((prev) => ({ ...prev, [errKey]: 'Enter 0 or a positive amount' }));
      return;
    }
    setFieldErrors((prev) => {
      if (!prev[errKey]) return prev;
      const copy = { ...prev };
      delete copy[errKey];
      return copy;
    });
    const normCurrent = currentVal === undefined ? null : currentVal;
    if (nextVal === normCurrent) return;
    await onUpdatePlot(plotId, { [fieldKey]: nextVal });
  };

  const totalProfit = Number(summary?.totalProfitAllPlots ?? plots.reduce((s, p) => s + (Number(p.expected_profit_salable) || 0), 0));

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="bg-slate-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold tracking-wide uppercase">
            FINANCIAL STATEMENT OF REDEVELOPMENT
          </h3>
          <p className="text-[10px] text-slate-300 mt-0.5">
            Multi-plot redevelopment costs (engine-calculated) &amp; manual Expected Profit from Salable Components
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openAddForm}
            className="px-3 py-1.5 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Plot</span>
          </button>
        )}
      </div>

      {/* Add Plot Drawer */}
      {addOpen && canEdit && (
        <form onSubmit={handleAddSubmit} className="p-4 bg-slate-50 border-b border-slate-200 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-900">Add Redevelopment Plot</span>
            <button type="button" onClick={() => setAddOpen(false)} className="text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Plot Number / Identifier *</label>
              <input
                type="text"
                required
                value={newIdent}
                onChange={(e) => setNewIdent(e.target.value)}
                placeholder="e.g. PLOT NO. 01"
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Cost Attribution Source</label>
              <select
                value={newSourceMode}
                onChange={(e) => setNewSourceMode(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
              >
                <option value="parent_project" disabled={hasParentPlot}>
                  This Project (Parent Feasibility){hasParentPlot ? ' — Already Assigned' : ''}
                </option>
                <option value="linked_project">Link Independent Project</option>
                <option value="unattributed">Unattributed (Manual Profit Only)</option>
              </select>
            </div>
            {newSourceMode === 'linked_project' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Select Linked Plot Project *</label>
                <select
                  required
                  value={newLinkedProjectId}
                  onChange={(e) => setNewLinkedProjectId(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                >
                  <option value="">Choose project...</option>
                  {availableLinkProjects.map((lp) => (
                    <option key={lp.id} value={lp.id}>
                      #{lp.id} — {lp.name}{lp.location ? ` (${lp.location})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Liaisoning Cost (Optional, ₹)</label>
              <input
                type="number"
                step="any"
                min="0"
                value={newLiaisoning}
                onChange={(e) => setNewLiaisoning(e.target.value)}
                placeholder="Not entered"
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Expected Profit (Optional, ₹)</label>
              <input
                type="number"
                step="any"
                min="0"
                value={newProfit}
                onChange={(e) => setNewProfit(e.target.value)}
                placeholder="Enter manual profit"
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddOpen(false)} className="px-3 py-1.5 bg-white border border-slate-300 rounded text-slate-700">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-3.5 py-1.5 bg-slate-900 text-white rounded font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? 'Adding...' : 'Save Plot'}
            </button>
          </div>
        </form>
      )}

      {/* Plot Tables */}
      <div className="p-4 space-y-4">
        {plots.length === 0 ? (
          <div className="text-center py-6 text-xs text-slate-500 border border-dashed border-slate-300 rounded-lg">
            No plots added to Financial Statement of Redevelopment yet.
            {canEdit && ' Click "Add Plot" above to configure Plot No. 01 and additional plots.'}
          </div>
        ) : (
          plots.map((plot) => {
            const savedLiaisoning = plot.liaisoning_cost?.amount ?? null;
            const liaisoningDraftVal = liaisoningDrafts[plot.id] !== undefined
              ? liaisoningDrafts[plot.id]
              : (savedLiaisoning !== null && savedLiaisoning !== undefined ? String(savedLiaisoning) : '');
            const liaisonErr = fieldErrors[`${plot.id}:liaisoning_cost`];

            const draftVal = profitDrafts[plot.id] !== undefined
              ? profitDrafts[plot.id]
              : (plot.expected_profit_salable !== null && plot.expected_profit_salable !== undefined
                  ? String(plot.expected_profit_salable)
                  : '');
            const profitErr = fieldErrors[`${plot.id}:expected_profit_salable`];

            return (
              <div key={plot.id} className="border border-slate-300 rounded-lg overflow-hidden">
                <div className="bg-slate-100 px-3 py-2 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {editingIdentId === plot.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editIdentVal}
                          onChange={(e) => setEditIdentVal(e.target.value)}
                          className="px-2 py-0.5 text-xs font-bold bg-white border border-slate-400 rounded"
                        />
                        <button type="button" onClick={() => handleSaveIdent(plot.id)} className="text-emerald-700 hover:text-emerald-900" title="Save identifier">
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => setEditingIdentId(null)} className="text-slate-500 hover:text-slate-800" title="Cancel">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="text-xs font-bold text-slate-900 uppercase">{plot.plot_identifier}</span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingIdentId(plot.id);
                              setEditIdentVal(plot.plot_identifier);
                            }}
                            className="text-slate-500 hover:text-slate-900"
                            title="Edit plot identifier"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        )}
                      </>
                    )}
                    <span className="text-[10px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                      {plot.source_label}
                    </span>
                  </div>

                  {canEdit && (
                    <div className="flex items-center gap-2">
                      {confirmDeleteId === plot.id ? (
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <span className="text-rose-700 font-semibold">Remove plot?</span>
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeletePlot(plot.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-0.5 bg-rose-600 text-white rounded font-semibold hover:bg-rose-700"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-0.5 bg-white border border-slate-300 rounded text-slate-700"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(plot.id)}
                          className="text-slate-400 hover:text-rose-600 flex items-center gap-1 text-[11px]"
                          title="Remove plot"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-700">
                      <th className="py-1.5 px-3 text-left border-r border-slate-200">Particulars</th>
                      <th className="py-1.5 px-3 text-right w-48 sm:w-64">Amount (Rs.)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="py-1.5 px-3 text-slate-800 border-r border-slate-200">Cost of Construction</td>
                      <td className="py-1.5 px-3 text-right"><ReadOnlyCostCell item={plot.cost_of_construction} /></td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 text-slate-800 border-r border-slate-200">Cost of TDR</td>
                      <td className="py-1.5 px-3 text-right"><ReadOnlyCostCell item={plot.cost_of_tdr} /></td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 text-slate-800 border-r border-slate-200">Sanctioning Cost</td>
                      <td className="py-1.5 px-3 text-right"><ReadOnlyCostCell item={plot.sanctioning_cost} /></td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 text-slate-800 border-r border-slate-200">Liaisoning Cost (₹)</td>
                      <td className="py-1.5 px-3 text-right">
                        {canEdit ? (
                          <div className="inline-flex flex-col items-end">
                            <div className="inline-flex items-center gap-1">
                              <span className="text-slate-500">₹</span>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                aria-label={`${plot.plot_identifier} Liaisoning Cost`}
                                placeholder="Not entered"
                                value={liaisoningDraftVal}
                                onChange={(e) => setLiaisoningDrafts((prev) => ({ ...prev, [plot.id]: e.target.value }))}
                                onBlur={() => handleMoneyCommit(plot.id, 'liaisoning_cost', savedLiaisoning, liaisoningDraftVal)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') e.currentTarget.blur();
                                }}
                                className={`w-32 sm:w-40 px-2 py-1 text-right text-xs bg-white border rounded font-mono font-semibold text-slate-900 focus:ring-2 ${liaisonErr ? 'border-rose-500 focus:ring-rose-500' : 'border-slate-300 focus:ring-slate-500'}`}
                              />
                            </div>
                            {liaisonErr && <span className="text-[10px] text-rose-600 mt-0.5">{liaisonErr}</span>}
                          </div>
                        ) : (
                          <span className="font-mono font-semibold text-slate-900">
                            {savedLiaisoning !== null && savedLiaisoning !== undefined
                              ? formatINR(savedLiaisoning)
                              : 'Not Entered'}
                          </span>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 text-slate-800 border-r border-slate-200">Rent to be Given</td>
                      <td className="py-1.5 px-3 text-right"><ReadOnlyCostCell item={plot.rent_to_be_given} /></td>
                    </tr>
                    <tr className="bg-emerald-50/60">
                      <td className="py-2 px-3 font-bold text-slate-900 border-r border-slate-200">
                        EXPECTED PROFIT FROM SALABLE COMPONENTS
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        {canEdit ? (
                          <div className="inline-flex flex-col items-end">
                            <div className="inline-flex items-center gap-1">
                              <span className="text-slate-500">₹</span>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                aria-label={`${plot.plot_identifier} Expected Profit`}
                                placeholder="Not entered"
                                value={draftVal}
                                onChange={(e) => setProfitDrafts((prev) => ({ ...prev, [plot.id]: e.target.value }))}
                                onBlur={() => handleMoneyCommit(plot.id, 'expected_profit_salable', plot.expected_profit_salable, draftVal)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.currentTarget.blur();
                                  }
                                }}
                                className={`w-32 sm:w-40 px-2 py-1 text-right text-xs bg-white border rounded font-mono font-bold text-emerald-950 focus:ring-2 ${profitErr ? 'border-rose-500 focus:ring-rose-500' : 'border-emerald-400 focus:ring-emerald-600'}`}
                              />
                            </div>
                            {profitErr && <span className="text-[10px] text-rose-600 mt-0.5">{profitErr}</span>}
                          </div>
                        ) : (
                          <span className="font-mono font-bold text-emerald-900">
                            {plot.expected_profit_salable !== null && plot.expected_profit_salable !== undefined
                              ? formatINR(plot.expected_profit_salable)
                              : 'Not Entered'}
                          </span>
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Combined Profit Footer */}
      {plots.length > 0 && (
        <div className="bg-amber-50 border-t-2 border-slate-400 px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-900 uppercase">
            TOTAL PROFIT FROM ALL PLOTS
          </span>
          <span className="font-mono text-sm font-bold text-slate-900">
            {formatINR(totalProfit)}
          </span>
        </div>
      )}
    </div>
  );
}
