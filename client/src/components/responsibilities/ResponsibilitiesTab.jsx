// client/src/components/responsibilities/ResponsibilitiesTab.jsx
// Spacious, clean, and modern interface for My Profile -> Responsibilities sub-tab

import React, { useState, useMemo } from 'react';
import api from '../../api/client';
import toast from 'react-hot-toast';
import { formatDateIST } from '../../utils/time';
import {
  CheckSquare,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Trash2,
  ShieldCheck,
  UserCheck,
  Search,
  Filter,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  AcknowledgeConfirmModal,
  ResetAckConfirmModal,
  ReverseVerificationConfirmModal,
} from './ResponsibilityConfirmModals';
import AssignResponsibilityModal from './AssignResponsibilityModal';

export default function ResponsibilitiesTab({
  responsibilities = [],
  employee,
  currentUser,
  onRefresh,
}) {
  const isAdmin = currentUser?.role === 'admin';
  const isEmployeeSelf = currentUser?.id === employee?.id;

  // Modals state
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [acknowledgeTarget, setAcknowledgeTarget] = useState(null);
  const [resetAckTarget, setResetAckTarget] = useState(null);
  const [reverseVerificationTarget, setReverseVerificationTarget] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Search and filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'pending' | 'awaiting' | 'completed'

  // Counts across all responsibilities
  const counts = useMemo(() => {
    let pending = 0;
    let awaiting = 0;
    let completed = 0;

    responsibilities.forEach((r) => {
      if (r.employee_acknowledged && r.admin_verified) {
        completed++;
      } else if (r.employee_acknowledged && !r.admin_verified) {
        awaiting++;
      } else {
        pending++;
      }
    });

    return { total: responsibilities.length, pending, awaiting, completed };
  }, [responsibilities]);

  // Sorting & Filtering:
  // Order: 1. Pending -> 2. Awaiting Admin Verification -> 3. Completed
  // Secondary: oldest first (created_at ASC), stable by id ASC
  const filteredAndSortedResponsibilities = useMemo(() => {
    return responsibilities
      .filter((r) => {
        // Status filter
        if (filterStatus === 'pending') {
          if (r.employee_acknowledged || r.admin_verified) return false;
        } else if (filterStatus === 'awaiting') {
          if (!r.employee_acknowledged || r.admin_verified) return false;
        } else if (filterStatus === 'completed') {
          if (!r.employee_acknowledged || !r.admin_verified) return false;
        }

        // Search query
        if (searchQuery.trim()) {
          const query = searchQuery.toLowerCase();
          const matchesDesc = r.description.toLowerCase().includes(query);
          const matchesCreator = r.creator_name && r.creator_name.toLowerCase().includes(query);
          if (!matchesDesc && !matchesCreator) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const getRank = (item) => {
          if (!item.employee_acknowledged && !item.admin_verified) return 1;
          if (item.employee_acknowledged && !item.admin_verified) return 2;
          return 3;
        };

        const rankA = getRank(a);
        const rankB = getRank(b);

        if (rankA !== rankB) return rankA - rankB;

        const dateA = new Date(a.created_at || 0).getTime();
        const dateB = new Date(b.created_at || 0).getTime();
        if (dateA !== dateB) return dateA - dateB;

        return a.id - b.id;
      });
  }, [responsibilities, filterStatus, searchQuery]);

  // Handlers
  async function handleConfirmAcknowledge() {
    if (!acknowledgeTarget) return;
    setActionLoading(true);
    try {
      await api.patch(`/responsibilities/${acknowledgeTarget.id}/acknowledge`);
      toast.success('Responsibility acknowledged and submitted for Admin verification');
      setAcknowledgeTarget(null);
      onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to acknowledge responsibility');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleConfirmResetAck() {
    if (!resetAckTarget) return;
    setActionLoading(true);
    try {
      await api.patch(`/responsibilities/${resetAckTarget.id}/reset-acknowledgement`);
      toast.success('Employee acknowledgement reset to Pending');
      setResetAckTarget(null);
      onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to reset acknowledgement');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleAdminVerify(resp) {
    if (!isAdmin) return;
    if (!resp.employee_acknowledged) {
      return toast.error('Cannot verify: Employee must acknowledge completion first.');
    }

    try {
      await api.patch(`/responsibilities/${resp.id}/verify`);
      toast.success('Responsibility verified and completed');
      onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to verify responsibility');
    }
  }

  async function handleConfirmReverseVerification() {
    if (!reverseVerificationTarget) return;
    setActionLoading(true);
    try {
      await api.patch(`/responsibilities/${reverseVerificationTarget.id}/reset-verification`);
      toast.success('Admin verification reversed to Awaiting Verification');
      setReverseVerificationTarget(null);
      onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to reverse verification');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDeleteResponsibility(id) {
    if (!isAdmin) return;
    if (!window.confirm('Are you sure you want to delete this responsibility? This action will be logged in the audit trail.')) {
      return;
    }

    try {
      await api.delete(`/responsibilities/${id}`);
      toast.success('Responsibility deleted');
      onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete responsibility');
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Spacious Header & Action Bar */}
      <div className="bg-white border border-gray-200/80 rounded-3xl p-6 sm:p-7 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-5 relative overflow-hidden">
        <div className="space-y-1.5 z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-100/70 border border-orange-200 flex items-center justify-center text-primary shadow-sm">
              <CheckSquare size={20} />
            </div>
            <div>
              <h2 className="text-lg font-black text-gray-900 tracking-tight">
                Assigned Responsibilities
              </h2>
              <p className="text-xs text-gray-400 font-medium">
                Individual work obligations, completion confirmations, and administrative verifications
              </p>
            </div>
          </div>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-3 z-10 shrink-0 no-print">
            <button
              onClick={() => setShowAssignModal(true)}
              className="btn-primary py-2.5 px-5 text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-sm shadow-orange-500/20"
            >
              <Plus size={16} />
              Assign Responsibility
            </button>
          </div>
        )}
      </div>

      {/* 2. Spacious KPI Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {/* Total Assigned */}
        <div className="bg-white border border-slate-200/90 p-5 sm:p-6 rounded-3xl shadow-sm relative overflow-hidden transition-all hover:border-slate-300">
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
              Total Assigned
            </p>
            <div className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500">
              <CheckSquare size={15} />
            </div>
          </div>
          <span className="text-2xl sm:text-3xl font-black text-slate-900 font-mono tracking-tight">
            {counts.total}
          </span>
          <p className="text-[11px] text-slate-400 mt-1 font-medium">
            Active obligation entries
          </p>
        </div>

        {/* Pending */}
        <div className="bg-white border border-slate-200/90 p-5 sm:p-6 rounded-3xl shadow-sm relative overflow-hidden transition-all hover:border-slate-300">
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
              Pending
            </p>
            <div className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500">
              <Clock size={15} />
            </div>
          </div>
          <span className="text-2xl sm:text-3xl font-black text-slate-700 font-mono tracking-tight">
            {counts.pending}
          </span>
          <p className="text-[11px] text-slate-400 mt-1 font-medium">
            Awaiting employee action
          </p>
        </div>

        {/* Awaiting Admin Verification */}
        <div className="bg-amber-50/40 border border-amber-200/80 p-5 sm:p-6 rounded-3xl shadow-sm relative overflow-hidden transition-all hover:border-amber-300">
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] font-black text-amber-800 uppercase tracking-widest">
              Awaiting Review
            </p>
            <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700">
              <AlertCircle size={15} />
            </div>
          </div>
          <span className="text-2xl sm:text-3xl font-black text-amber-800 font-mono tracking-tight">
            {counts.awaiting}
          </span>
          <p className="text-[11px] text-amber-700/80 mt-1 font-medium">
            Acknowledged by employee
          </p>
        </div>

        {/* Completed */}
        <div className="bg-emerald-50/40 border border-emerald-200/80 p-5 sm:p-6 rounded-3xl shadow-sm relative overflow-hidden transition-all hover:border-emerald-300">
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] font-black text-emerald-800 uppercase tracking-widest">
              Completed
            </p>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700">
              <CheckCircle2 size={15} />
            </div>
          </div>
          <span className="text-2xl sm:text-3xl font-black text-emerald-700 font-mono tracking-tight">
            {counts.completed}
          </span>
          <p className="text-[11px] text-emerald-700/80 mt-1 font-medium">
            Formally closed by Admin
          </p>
        </div>
      </div>

      {/* 3. Filter Bar & Search */}
      <div className="bg-white border border-gray-200/80 rounded-2xl p-3 sm:p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        {/* Status Filter Segment */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0 hide-scrollbar">
          {[
            { id: 'all', label: 'All', count: counts.total },
            { id: 'pending', label: 'Pending', count: counts.pending },
            { id: 'awaiting', label: 'Awaiting Verification', count: counts.awaiting },
            { id: 'completed', label: 'Completed', count: counts.completed },
          ].map((tab) => {
            const isActive = filterStatus === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setFilterStatus(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 border ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200/80 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-64">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search responsibilities..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-1.5 text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:border-primary focus:bg-white transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* 4. Spacious 4-Column Table */}
      {filteredAndSortedResponsibilities.length === 0 ? (
        <div className="bg-white border border-gray-200/80 rounded-3xl p-12 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-primary mx-auto shadow-sm">
            <CheckSquare size={24} />
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-black text-gray-900">
              {searchQuery || filterStatus !== 'all'
                ? 'No matching responsibilities found'
                : 'No responsibilities assigned yet'}
            </h4>
            <p className="text-xs text-gray-400 max-w-md mx-auto">
              {searchQuery || filterStatus !== 'all'
                ? 'Try adjusting your search query or switching filters to see other records.'
                : isAdmin
                ? 'Assign key obligations to this team member using the Assign Responsibility button above.'
                : 'Your assigned work responsibilities will appear here once configured by the Administrator.'}
            </p>
          </div>
          {isAdmin && !searchQuery && filterStatus === 'all' && (
            <button
              onClick={() => setShowAssignModal(true)}
              className="btn-primary py-2.5 px-5 text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 mx-auto shadow-sm"
            >
              <Plus size={15} />
              Assign Responsibility
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-gray-200/80 rounded-3xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs table-fixed">
              <thead>
                <tr className="bg-slate-50/80 border-b border-gray-200/90 text-[10px] font-black uppercase tracking-widest text-slate-400 select-none">
                  <th className="w-20 px-6 py-4 text-center">S.No.</th>
                  <th className="px-6 py-4">Responsibility Description</th>
                  <th className="w-48 px-6 py-4 text-center">Employee</th>
                  <th className="w-48 px-6 py-4 text-center">Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-medium text-gray-700">
                {filteredAndSortedResponsibilities.map((resp, idx) => {
                  const isAcknowledged = resp.employee_acknowledged === true;
                  const isVerified = resp.admin_verified === true;

                  // Status classification
                  let statusBadgeClass = 'bg-slate-100 text-slate-700 border-slate-200/80';
                  let statusLabel = 'Pending';
                  let rowHighlight = 'hover:bg-slate-50/60';

                  if (isAcknowledged && isVerified) {
                    statusLabel = 'Completed';
                    statusBadgeClass = 'bg-emerald-50 text-emerald-800 border-emerald-200';
                    rowHighlight = 'bg-emerald-50/15 hover:bg-emerald-50/30';
                  } else if (isAcknowledged && !isVerified) {
                    statusLabel = 'Awaiting Admin Verification';
                    statusBadgeClass = 'bg-amber-50 text-amber-800 border-amber-200';
                    rowHighlight = 'bg-amber-50/15 hover:bg-amber-50/30';
                  }

                  // Employee control states
                  let canClickEmployee = false;
                  let employeeButtonTooltip = '';

                  if (!isAcknowledged) {
                    if (isEmployeeSelf) {
                      canClickEmployee = true;
                      employeeButtonTooltip = 'Click to acknowledge that you have completed this responsibility';
                    } else {
                      employeeButtonTooltip = 'Awaiting employee acknowledgement';
                    }
                  } else {
                    if (isAdmin) {
                      canClickEmployee = true;
                      employeeButtonTooltip = 'Admin: Click to reset this employee acknowledgement back to Pending';
                    } else {
                      employeeButtonTooltip = 'Acknowledged (Cannot be modified by employee)';
                    }
                  }

                  // Admin control states
                  let canClickAdmin = false;
                  let adminButtonTooltip = '';

                  if (isAdmin) {
                    if (!isVerified) {
                      if (isAcknowledged) {
                        canClickAdmin = true;
                        adminButtonTooltip = 'Click to formally verify and complete this responsibility';
                      } else {
                        adminButtonTooltip = 'Requires employee acknowledgement first';
                      }
                    } else {
                      canClickAdmin = true;
                      adminButtonTooltip = 'Admin: Click to reverse verification back to Awaiting Verification';
                    }
                  } else {
                    adminButtonTooltip = isVerified ? 'Verified and closed by Admin' : 'Awaiting Admin verification';
                  }

                  return (
                    <tr key={resp.id} className={`transition-colors ${rowHighlight}`}>
                      {/* Column 1: S.No. (01, 02...) */}
                      <td className="px-6 py-6 text-center align-top select-none">
                        <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-slate-100 font-mono text-xs font-black text-slate-600 border border-slate-200/60 shadow-2xs">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </td>

                      {/* Column 2: Responsibility Description */}
                      <td className="px-6 py-6 align-top">
                        <div className="space-y-3">
                          {/* Full statement / paragraph with spacious line height */}
                          <p className="text-sm font-semibold text-slate-900 leading-relaxed break-words whitespace-pre-wrap">
                            {resp.description}
                          </p>

                          {/* Metadata & Status tags */}
                          <div className="flex items-center gap-3 flex-wrap pt-1 text-[11px] text-slate-400 font-medium">
                            {/* Visual Status Badge */}
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-wider border ${statusBadgeClass}`}
                            >
                              {statusLabel}
                            </span>

                            {/* Creator info */}
                            {resp.creator_name && (
                              <span className="flex items-center gap-1 text-slate-400">
                                <span>Assigned by</span>
                                <strong className="text-slate-700 font-semibold">{resp.creator_name}</strong>
                              </span>
                            )}

                            {/* Timestamps */}
                            {resp.employee_acknowledged_at && (
                              <span className="flex items-center gap-1.5 text-slate-500 font-medium">
                                <UserCheck size={13} className="text-primary shrink-0" />
                                <span>Ack: {formatDateIST(resp.employee_acknowledged_at)}</span>
                              </span>
                            )}

                            {resp.admin_verified_at && (
                              <span className="flex items-center gap-1.5 text-emerald-700 font-medium">
                                <ShieldCheck size={13} className="text-emerald-600 shrink-0" />
                                <span>Verified: {formatDateIST(resp.admin_verified_at)}</span>
                              </span>
                            )}

                            {/* Admin Delete Action */}
                            {isAdmin && (
                              <button
                                onClick={() => handleDeleteResponsibility(resp.id)}
                                className="text-slate-300 hover:text-red-600 transition-colors p-1 rounded-lg hover:bg-red-50 ml-auto no-print"
                                title="Delete responsibility record"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Column 3: Employee Checkbox & Status */}
                      <td className="px-6 py-6 text-center align-middle">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <button
                            type="button"
                            disabled={!canClickEmployee}
                            onClick={() => {
                              if (!canClickEmployee) return;
                              if (!isAcknowledged) {
                                setAcknowledgeTarget(resp);
                              } else if (isAdmin) {
                                setResetAckTarget(resp);
                              }
                            }}
                            title={employeeButtonTooltip}
                            className={`group relative flex items-center justify-center w-10 h-10 rounded-2xl border-2 transition-all ${
                              isAcknowledged
                                ? 'bg-orange-500 border-orange-500 text-white shadow-sm'
                                : canClickEmployee
                                ? 'bg-white border-slate-300 hover:border-primary hover:bg-orange-50/40 text-transparent hover:text-primary cursor-pointer active:scale-95'
                                : 'bg-slate-100 border-slate-200 text-slate-300 cursor-not-allowed opacity-70'
                            }`}
                          >
                            {isAcknowledged ? (
                              <Check size={20} strokeWidth={3} />
                            ) : canClickEmployee ? (
                              <Check size={18} strokeWidth={2.5} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                            ) : (
                              <span className="w-2 h-2 rounded-full bg-slate-300" />
                            )}
                          </button>

                          <div className="text-center">
                            <span
                              className={`text-[10px] font-black uppercase tracking-wider block ${
                                isAcknowledged ? 'text-orange-600 font-bold' : 'text-slate-400'
                              }`}
                            >
                              {isAcknowledged ? 'Acknowledged' : 'Pending'}
                            </span>
                            {isAdmin && isAcknowledged && (
                              <span className="text-[9px] text-red-500 font-semibold block cursor-pointer hover:underline mt-0.5">
                                Click to reset
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Column 4: Admin Checkbox & Status */}
                      <td className="px-6 py-6 text-center align-middle">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <button
                            type="button"
                            disabled={!canClickAdmin}
                            onClick={() => {
                              if (!canClickAdmin) return;
                              if (!isVerified) {
                                handleAdminVerify(resp);
                              } else {
                                setReverseVerificationTarget(resp);
                              }
                            }}
                            title={adminButtonTooltip}
                            className={`group relative flex items-center justify-center w-10 h-10 rounded-2xl border-2 transition-all ${
                              isVerified
                                ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                                : canClickAdmin
                                ? 'bg-white border-amber-300 hover:border-emerald-500 hover:bg-emerald-50/40 text-transparent hover:text-emerald-600 cursor-pointer active:scale-95 shadow-sm'
                                : 'bg-slate-100 border-slate-200 text-slate-300 cursor-not-allowed opacity-70'
                            }`}
                          >
                            {isVerified ? (
                              <ShieldCheck size={20} strokeWidth={2.5} />
                            ) : canClickAdmin ? (
                              <Check size={18} strokeWidth={2.5} className="opacity-0 group-hover:opacity-100 transition-opacity text-emerald-600" />
                            ) : (
                              <span className="w-2 h-2 rounded-full bg-slate-300" />
                            )}
                          </button>

                          <div className="text-center">
                            <span
                              className={`text-[10px] font-black uppercase tracking-wider block ${
                                isVerified
                                  ? 'text-emerald-700 font-bold'
                                  : isAcknowledged
                                  ? 'text-amber-700 font-bold'
                                  : 'text-slate-400'
                              }`}
                            >
                              {isVerified ? 'Verified' : isAcknowledged ? 'Needs Review' : 'Pending'}
                            </span>
                            {isAdmin && isVerified && (
                              <span className="text-[9px] text-amber-600 font-semibold block cursor-pointer hover:underline mt-0.5">
                                Click to reverse
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Confirmation Modals - Portaled to document.body */}
      <AcknowledgeConfirmModal
        responsibility={acknowledgeTarget}
        isOpen={Boolean(acknowledgeTarget)}
        onClose={() => setAcknowledgeTarget(null)}
        onConfirm={handleConfirmAcknowledge}
        loading={actionLoading}
      />

      <ResetAckConfirmModal
        responsibility={resetAckTarget}
        isOpen={Boolean(resetAckTarget)}
        onClose={() => setResetAckTarget(null)}
        onConfirm={handleConfirmResetAck}
        loading={actionLoading}
      />

      <ReverseVerificationConfirmModal
        responsibility={reverseVerificationTarget}
        isOpen={Boolean(reverseVerificationTarget)}
        onClose={() => setReverseVerificationTarget(null)}
        onConfirm={handleConfirmReverseVerification}
        loading={actionLoading}
      />

      {/* Admin Assign Modal - Portaled to document.body */}
      {isAdmin && (
        <AssignResponsibilityModal
          isOpen={showAssignModal}
          onClose={() => setShowAssignModal(false)}
          onSuccess={onRefresh}
          defaultUserId={employee?.id}
        />
      )}
    </div>
  );
}
