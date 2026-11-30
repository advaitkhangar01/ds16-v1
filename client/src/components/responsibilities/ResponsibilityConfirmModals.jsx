// client/src/components/responsibilities/ResponsibilityConfirmModals.jsx
// Confirmation dialogs for employee acknowledgement, admin reset, and admin reversal with createPortal

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, RotateCcw, X, ShieldAlert, Check } from 'lucide-react';

/**
 * 1. Employee Acknowledgement Confirmation Dialog (Mandatory interaction)
 */
export function AcknowledgeConfirmModal({ responsibility, isOpen, onClose, onConfirm, loading }) {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen || !responsibility) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-white rounded-3xl border border-gray-100 shadow-2xl my-auto flex flex-col max-h-[90vh] overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header - Fixed */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 bg-white shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-primary shrink-0 shadow-sm">
              <CheckCircle2 size={22} />
            </div>
            <div>
              <h3 className="text-base font-black text-gray-900 tracking-tight">
                Confirm Completion
              </h3>
              <p className="text-xs text-gray-400 font-medium mt-0.5">
                Employee Acknowledgement & Verification Submission
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="text-gray-400 hover:text-gray-700 transition-colors p-2 hover:bg-gray-100 rounded-full"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          <p className="text-xs text-gray-600 font-medium leading-relaxed">
            Are you sure you have completed all aspects of this assigned responsibility?
          </p>

          <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
              Responsibility Description
            </span>
            <p className="text-xs text-gray-900 font-semibold leading-relaxed whitespace-pre-wrap">
              {responsibility.description}
            </p>
          </div>

          <div className="p-4 bg-amber-50/70 border border-amber-200/80 rounded-2xl text-xs text-amber-900 font-medium flex items-start gap-3">
            <AlertTriangle size={18} className="shrink-0 mt-0.5 text-amber-600" />
            <div className="space-y-1">
              <p className="font-bold text-amber-950">Irreversible by Employee</p>
              <p className="text-[11px] text-amber-800 leading-relaxed">
                Once confirmed, your acknowledgement is final and submitted to Admin for formal verification. Only an Admin can reset it back to Pending.
              </p>
            </div>
          </div>
        </div>

        {/* Footer - Fixed */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/70 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-200/60 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="btn-primary py-2.5 px-6 text-xs font-black uppercase tracking-wider disabled:opacity-50 flex items-center gap-2 shadow-sm"
          >
            <Check size={15} />
            {loading ? 'Submitting...' : 'Confirm Completion'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * 2. Admin Reset Acknowledgement Dialog
 */
export function ResetAckConfirmModal({ responsibility, isOpen, onClose, onConfirm, loading }) {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen || !responsibility) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-white rounded-3xl border border-gray-100 shadow-2xl my-auto flex flex-col max-h-[90vh] overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header - Fixed */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 bg-white shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center text-red-600 shrink-0 shadow-sm">
              <RotateCcw size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-gray-900 tracking-tight">
                Reset Acknowledgement
              </h3>
              <p className="text-xs text-gray-400 font-medium mt-0.5">
                Admin Action: Return to Pending Status
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="text-gray-400 hover:text-gray-700 transition-colors p-2 hover:bg-gray-100 rounded-full"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          <p className="text-xs text-gray-600 font-medium leading-relaxed">
            Are you sure you want to reset this employee&apos;s completion status?
          </p>

          <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
              Target Responsibility
            </span>
            <p className="text-xs text-gray-900 font-semibold leading-relaxed whitespace-pre-wrap">
              {responsibility.description}
            </p>
          </div>

          <div className="p-4 bg-red-50/70 border border-red-200/80 rounded-2xl text-xs text-red-900 font-medium space-y-1">
            <p className="font-bold text-red-950">Result of Reset</p>
            <p className="text-[11px] text-red-800 leading-relaxed">
              This will clear both the employee acknowledgement and any admin verification, returning the record to <strong className="text-red-950">Pending</strong> status. The employee will be notified.
            </p>
          </div>
        </div>

        {/* Footer - Fixed */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/70 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-200/60 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-red-600 hover:bg-red-700 text-white shadow-sm transition-all disabled:opacity-50 flex items-center gap-2"
          >
            <RotateCcw size={14} />
            {loading ? 'Resetting...' : 'Reset to Pending'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * 3. Admin Reverse Verification Dialog
 */
export function ReverseVerificationConfirmModal({ responsibility, isOpen, onClose, onConfirm, loading }) {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen || !responsibility) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-white rounded-3xl border border-gray-100 shadow-2xl my-auto flex flex-col max-h-[90vh] overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header - Fixed */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 bg-white shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0 shadow-sm">
              <ShieldAlert size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-gray-900 tracking-tight">
                Reverse Admin Verification
              </h3>
              <p className="text-xs text-gray-400 font-medium mt-0.5">
                Admin Action: Reopen for Verification
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="text-gray-400 hover:text-gray-700 transition-colors p-2 hover:bg-gray-100 rounded-full"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          <p className="text-xs text-gray-600 font-medium leading-relaxed">
            Are you sure you want to reverse the verified completion of this responsibility?
          </p>

          <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
              Target Responsibility
            </span>
            <p className="text-xs text-gray-900 font-semibold leading-relaxed whitespace-pre-wrap">
              {responsibility.description}
            </p>
          </div>

          <div className="p-4 bg-amber-50/70 border border-amber-200/80 rounded-2xl text-xs text-amber-900 font-medium space-y-1">
            <p className="font-bold text-amber-950">Acknowledgement Preserved</p>
            <p className="text-[11px] text-amber-800 leading-relaxed">
              This responsibility will move back to <strong className="text-amber-950">Awaiting Admin Verification</strong>. The employee does NOT need to acknowledge again.
            </p>
          </div>
        </div>

        {/* Footer - Fixed */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/70 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-200/60 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-amber-600 hover:bg-amber-700 text-white shadow-sm transition-all disabled:opacity-50 flex items-center gap-2"
          >
            <ShieldAlert size={14} />
            {loading ? 'Reversing...' : 'Reverse Verification'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
