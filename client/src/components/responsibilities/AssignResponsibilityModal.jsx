// client/src/components/responsibilities/AssignResponsibilityModal.jsx
// Modal for Admin to assign a new responsibility to an employee with createPortal

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/client';
import toast from 'react-hot-toast';
import { PlusCircle, X, User, Info } from 'lucide-react';

export default function AssignResponsibilityModal({ isOpen, onClose, onSuccess, defaultUserId }) {
  const [employees, setEmployees] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState(defaultUserId || '');
  const [description, setDescription] = useState('');
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (defaultUserId) {
      setSelectedUserId(defaultUserId);
    }
  }, [defaultUserId]);

  useEffect(() => {
    if (!isOpen) return;

    async function loadStaff() {
      setLoadingEmployees(true);
      try {
        const { data } = await api.get('/staff');
        setEmployees(data.staff || []);
      } catch (err) {
        toast.error('Failed to load employee list');
      } finally {
        setLoadingEmployees(false);
      }
    }
    loadStaff();
  }, [isOpen]);

  // Lock background scroll when modal is open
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

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();

    const trimmed = description.trim();
    if (!trimmed) {
      return toast.error('Responsibility description cannot be empty');
    }

    if (!selectedUserId) {
      return toast.error('Please select an employee');
    }

    setSubmitting(true);
    try {
      await api.post('/responsibilities', {
        userId: parseInt(selectedUserId, 10),
        description: trimmed,
      });

      toast.success('Responsibility assigned successfully');
      setDescription('');
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to assign responsibility');
    } finally {
      setSubmitting(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl bg-white rounded-3xl border border-gray-100 shadow-2xl my-auto flex flex-col max-h-[90vh] overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header - Fixed */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 bg-white shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-primary shrink-0 shadow-sm">
              <PlusCircle size={22} />
            </div>
            <div>
              <h3 className="text-base font-black text-gray-900 tracking-tight">
                Assign Responsibility
              </h3>
              <p className="text-xs text-gray-400 font-medium mt-0.5">
                Assign a key deliverable or role obligation to a team member
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={submitting}
            className="text-gray-400 hover:text-gray-700 transition-colors p-2 hover:bg-gray-100 rounded-full"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} id="assign-resp-form" className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Employee Selector */}
          <div>
            <label className="text-xs font-bold text-gray-700 uppercase tracking-wider block mb-2">
              Assigned Employee <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <User className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                required
                disabled={loadingEmployees || submitting}
                className="w-full bg-slate-50/80 border border-gray-200 rounded-xl pl-11 pr-4 py-3 text-xs font-bold text-gray-800 focus:outline-none focus:border-primary focus:bg-white transition-all disabled:opacity-50"
              >
                <option value="">-- Select Employee --</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} (@{emp.username}) — {emp.role}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Responsibility Description */}
          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                Responsibility Description <span className="text-red-500">*</span>
              </label>
              <span className="text-[11px] text-gray-400 font-semibold font-mono">
                {description.trim().length} chars
              </span>
            </div>
            <div className="relative">
              <textarea
                required
                rows={4}
                placeholder="e.g. Prepare architectural drawings, coordinate municipal submissions, and resolve pending drawing queries for assigned projects."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={submitting}
                className="w-full bg-slate-50/80 border border-gray-200 rounded-xl p-4 text-xs font-medium text-gray-900 focus:outline-none focus:border-primary focus:bg-white transition-all leading-relaxed resize-y min-h-[120px] max-h-[240px] disabled:opacity-50"
              />
            </div>
            <p className="text-[11px] text-gray-400 mt-1.5 font-medium leading-normal">
              State the specific obligation clearly. Multiple lines and paragraphs are fully supported.
            </p>
          </div>

          {/* Workflow Explanation Banner */}
          <div className="bg-orange-50/60 border border-orange-100/80 rounded-2xl p-4 flex items-start gap-3 text-xs text-orange-950 font-medium">
            <Info size={16} className="text-primary shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-orange-900">Workflow Lifecycle</p>
              <p className="text-[11px] text-orange-800/90 leading-relaxed">
                The responsibility is created in <strong className="text-orange-950">Pending</strong> status. The employee must complete the work and check their box to confirm completion, after which you will be notified to review and verify it.
              </p>
            </div>
          </div>
        </form>

        {/* Footer - Fixed */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/70 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-200/60 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="assign-resp-form"
            disabled={submitting || !description.trim()}
            className="btn-primary py-2.5 px-6 text-xs font-black uppercase tracking-wider disabled:opacity-50 flex items-center gap-2 shadow-sm"
          >
            {submitting ? 'Assigning...' : 'Assign Responsibility'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
