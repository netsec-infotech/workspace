'use client';

import React, { useRef, useState } from 'react';
import {
  X,
  Receipt,
  FileText,
  Download,
  Trash2,
  Upload,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Edit3,
  Clock,
  Calendar,
  Briefcase,
  Users,
  CreditCard,
  User,
  Store,
  Hash,
  History,
  Image as ImageIcon,
  AlertTriangle,
} from 'lucide-react';
import { showGlobalToast } from '@/components/Header';
import {
  ExpenseCategory,
  ExpenseRecord,
  formatINR,
  formatDate,
  getCurrentActorName,
} from './types';
import { StatusBadge, CategoryBadge, TypeBadge, RecurrenceBadge } from './ExpenseBadges';

/* ============================================================ */
/* RECEIPT PREVIEW / REPLACE / DELETE MODAL                     */
/* ============================================================ */
export function ReceiptPreviewModal({
  expense,
  onClose,
  onChanged,
}: {
  expense: ExpenseRecord;
  onClose: () => void;
  onChanged: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [isBusy, setIsBusy] = useState(false);

  const hasDataUrl = !!expense.receipt_url && expense.receipt_url.startsWith('data:');
  const isImage =
    expense.receipt_url?.startsWith('data:image/') ||
    /\.(png|jpe?g|webp|gif)$/i.test(expense.receipt_file_name || '');
  const isPdf =
    expense.receipt_url?.startsWith('data:application/pdf') ||
    /\.pdf$/i.test(expense.receipt_file_name || '');

  const handleDownload = () => {
    const filename = expense.receipt_file_name || `${expense.title.replace(/\s+/g, '_')}_Receipt`;
    if (hasDataUrl && expense.receipt_url) {
      const link = document.createElement('a');
      link.href = expense.receipt_url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showGlobalToast('Download Started', `Downloading ${filename}`, 'info');
    } else if (expense.receipt_url) {
      window.open(expense.receipt_url, '_blank', 'noopener,noreferrer');
    } else {
      showGlobalToast('No File Data', 'Upload a real image or PDF file to download.', 'warning');
    }
  };

  const handleUploadReplace = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showGlobalToast('File Too Large', 'Receipt must be 5MB or smaller.', 'error');
      return;
    }
    const sizeStr = file.size >= 1024 * 1024
      ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
      : `${Math.max(1, Math.round(file.size / 1024))} KB`;

    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        setIsBusy(true);
        const res = await fetch(`/api/expenses/${expense.id}/receipt`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            receipt_url: (ev.target?.result as string) || '',
            receipt_file_name: file.name,
            receipt_file_size: sizeStr,
            actor: getCurrentActorName(),
          }),
        });
        if (res.ok) {
          showGlobalToast('Receipt Updated', `Uploaded ${file.name}.`, 'success');
          onChanged();
          onClose();
        } else {
          showGlobalToast('Upload Error', 'Failed to save receipt.', 'error');
        }
      } finally {
        setIsBusy(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteReceipt = async () => {
    if (!confirm(`Delete the attached receipt for "${expense.title}"?`)) return;
    try {
      setIsBusy(true);
      const res = await fetch(`/api/expenses/${expense.id}/receipt`, { method: 'DELETE' });
      if (res.ok) {
        showGlobalToast('Receipt Removed', 'Receipt removed from expense.', 'success');
        onChanged();
        onClose();
      }
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs cursor-pointer" onClick={onClose} />
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-5 animate-in fade-in zoom-in-95"
      >
        <input
          type="file"
          ref={fileRef}
          onChange={handleUploadReplace}
          accept="image/png,image/jpeg,image/webp,.pdf"
          className="hidden"
        />

        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Receipt / Bill Document</h3>
              <p className="text-[11px] text-slate-400">
                Expense #{expense.id} &bull; {expense.title} &bull; {formatINR(expense.amount)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Metadata bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs bg-slate-50 border border-slate-100 p-3 rounded-2xl">
          <div>
            <p className="text-[10px] text-slate-400 uppercase font-semibold">File Name</p>
            <p className="font-bold text-slate-800 truncate">{expense.receipt_file_name || 'None'}</p>
          </div>
          <div>
            <p className="text-[10px] text-slate-400 uppercase font-semibold">Size</p>
            <p className="font-mono font-semibold text-slate-700">{expense.receipt_file_size || '—'}</p>
          </div>
          <div>
            <p className="text-[10px] text-slate-400 uppercase font-semibold">Category</p>
            <p className="font-semibold text-blue-700">{expense.category}</p>
          </div>
          <div>
            <p className="text-[10px] text-slate-400 uppercase font-semibold">Date</p>
            <p className="font-semibold text-slate-700">{formatDate(expense.expense_date)}</p>
          </div>
        </div>

        {/* Actual preview */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 overflow-hidden min-h-[220px] flex flex-col items-center justify-center p-4 text-center">
          {hasDataUrl && isImage && expense.receipt_url ? (
            <img
              src={expense.receipt_url}
              alt={expense.receipt_file_name || 'Receipt'}
              className="max-h-[420px] w-auto object-contain rounded-xl shadow-xs"
            />
          ) : hasDataUrl && isPdf && expense.receipt_url ? (
            <iframe
              src={expense.receipt_url}
              title={expense.receipt_file_name || 'Receipt PDF'}
              className="w-full h-[380px] rounded-xl bg-white border border-slate-200"
            />
          ) : expense.receipt_file_name ? (
            <div className="space-y-2.5 py-6">
              <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-200 mx-auto">
                {isImage ? <ImageIcon className="w-8 h-8" /> : <FileText className="w-8 h-8" />}
              </div>
              <p className="text-xs font-bold text-slate-900">{expense.receipt_file_name}</p>
              <p className="text-[11px] text-slate-400 max-w-sm">
                This record references a filename without embedded binary preview data. Click &ldquo;Replace File&rdquo; to upload an actual image or PDF receipt.
              </p>
            </div>
          ) : (
            <div className="space-y-2 py-6">
              <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
              <p className="text-xs font-bold text-slate-800">No Receipt Attached</p>
              <p className="text-[11px] text-slate-400">Upload a PNG, JPG, WEBP, or PDF bill for audit compliance.</p>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
          <div className="flex items-center gap-2">
            {expense.receipt_file_name && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleDeleteReceipt}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5" />
              {expense.receipt_file_name ? 'Replace File' : 'Upload Receipt'}
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm shadow-blue-500/20 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Receipt
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================ */
/* APPROVE / REJECT MODAL                                       */
/* ============================================================ */
export function ApprovalActionModal({
  expense,
  mode,
  onClose,
  onDone,
}: {
  expense: ExpenseRecord;
  mode: 'approve' | 'reject';
  onClose: () => void;
  onDone: () => void;
}) {
  const [text, setText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'reject' && !text.trim()) {
      showGlobalToast('Reason Required', 'Please provide a reason for rejecting this expense.', 'error');
      return;
    }
    try {
      setIsSubmitting(true);
      const actor = getCurrentActorName();
      const res = await fetch(`/api/expenses/${expense.id}/${mode}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'approve'
            ? { reviewed_by: actor, note: text.trim() }
            : { reviewed_by: actor, reason: text.trim() }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        showGlobalToast('Action Failed', data?.error || 'Could not update expense status.', 'error');
        return;
      }
      showGlobalToast(
        mode === 'approve' ? 'Expense Approved' : 'Expense Rejected',
        `"${expense.title}" has been ${mode === 'approve' ? 'approved' : 'rejected'}.`,
        mode === 'approve' ? 'success' : 'warning'
      );
      onDone();
      onClose();
    } catch {
      showGlobalToast('Error', 'Server communication failed.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs cursor-pointer" onClick={onClose} />
      <form
        onSubmit={handleConfirm}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center border ${
              mode === 'approve'
                ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
                : 'bg-rose-50 text-rose-600 border-rose-200'
            }`}>
              {mode === 'approve' ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {mode === 'approve' ? 'Approve Expense' : 'Reject Expense'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {expense.title} &bull; {formatINR(expense.amount)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-slate-500">Type / Category</span>
            <span className="font-semibold text-slate-800">{expense.expense_type} &bull; {expense.category}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Department</span>
            <span className="font-semibold text-slate-800">{expense.department || '—'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">{expense.expense_type === 'Employee Claim' ? 'Claimant' : 'Paid By'}</span>
            <span className="font-semibold text-slate-800">{expense.employee_name || expense.paid_by}</span>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700">
            {mode === 'approve' ? 'Approval Note (Optional)' : 'Rejection Reason'}
            {mode === 'reject' && <span className="text-rose-500 ml-0.5">*</span>}
          </label>
          <textarea
            rows={3}
            required={mode === 'reject'}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              mode === 'approve'
                ? 'e.g., Receipt verified, approved for payout'
                : 'e.g., Missing tax invoice, duplicate claim, or exceeds policy limit'
            }
            className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 resize-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className={`px-5 py-2 rounded-xl text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-60 ${
              mode === 'approve'
                ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20'
                : 'bg-rose-600 hover:bg-rose-700 shadow-rose-500/20'
            }`}
          >
            {isSubmitting ? 'Processing...' : mode === 'approve' ? 'Confirm Approval' : 'Confirm Rejection'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ============================================================ */
/* EXPENSE DETAIL & AUDIT HISTORY DRAWER                        */
/* ============================================================ */
export function ExpenseDetailDrawer({
  expense,
  categories,
  onClose,
  onEdit,
  onApprove,
  onReject,
  onMarkPaid,
  onResubmit,
  onOpenReceipt,
  onDelete,
}: {
  expense: ExpenseRecord;
  categories: ExpenseCategory[];
  onClose: () => void;
  onEdit: (e: ExpenseRecord) => void;
  onApprove: (e: ExpenseRecord) => void;
  onReject: (e: ExpenseRecord) => void;
  onMarkPaid: (e: ExpenseRecord) => void;
  onResubmit: (e: ExpenseRecord) => void;
  onOpenReceipt: (e: ExpenseRecord) => void;
  onDelete: (id: number) => void;
}) {
  const trail = Array.isArray(expense.audit_trail) ? [...expense.audit_trail].reverse() : [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs cursor-pointer" onClick={onClose} />
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 bg-white w-full max-w-lg h-full shadow-2xl border-l border-slate-200 flex flex-col animate-in slide-in-from-right duration-200"
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-mono font-bold text-slate-400">#{expense.id}</span>
              <StatusBadge status={expense.status} />
              <TypeBadge type={expense.expense_type} />
              <RecurrenceBadge recurrence={expense.recurrence} active={expense.is_recurring_active !== false} />
            </div>
            <h2 className="text-lg font-bold text-slate-900 truncate">{expense.title}</h2>
            <p className="text-xl font-extrabold text-slate-900 font-mono">{formatINR(expense.amount)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Rejection banner */}
          {expense.status === 'Rejected' && expense.rejection_reason && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <XCircle className="w-4 h-4 text-rose-600" />
                Rejected{expense.reviewed_by ? ` by ${expense.reviewed_by}` : ''}
              </p>
              <p className="text-rose-700">{expense.rejection_reason}</p>
            </div>
          )}

          {/* Approval banner */}
          {(expense.status === 'Approved' || expense.status === 'Paid') && expense.reviewed_by && (
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-emerald-800 text-xs space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Approved by {expense.reviewed_by}
                {expense.reviewed_at && (
                  <span className="font-normal text-emerald-600">&bull; {formatDate(expense.reviewed_at)}</span>
                )}
              </p>
              {expense.approval_note && <p className="text-emerald-700">{expense.approval_note}</p>}
            </div>
          )}

          {/* Core Details Grid */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
              <p className="text-[10px] font-bold uppercase text-slate-400">Category</p>
              <CategoryBadge category={expense.category} categories={categories} />
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
              <p className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1"><Calendar className="w-3 h-3" /> Expense Date</p>
              <p className="font-bold text-slate-800">{formatDate(expense.expense_date)}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
              <p className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1"><Users className="w-3 h-3" /> Department</p>
              <p className="font-bold text-slate-800">{expense.department || expense.team || 'Unassigned'}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
              <p className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1"><Briefcase className="w-3 h-3" /> Project / Client</p>
              <p className="font-bold text-slate-800 truncate">{expense.project_client || '—'}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
              <p className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1"><User className="w-3 h-3" /> {expense.expense_type === 'Employee Claim' ? 'Claimant' : 'Paid By'}</p>
              <p className="font-bold text-slate-800">{expense.employee_name || expense.paid_by}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
              <p className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1"><CreditCard className="w-3 h-3" /> Payment Method</p>
              <p className="font-bold text-slate-800">{expense.payment_method}</p>
            </div>
            {expense.vendor_name && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <p className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1"><Store className="w-3 h-3" /> Vendor</p>
                <p className="font-bold text-slate-800">{expense.vendor_name}</p>
              </div>
            )}
            {expense.reference_no && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <p className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1"><Hash className="w-3 h-3" /> Ref / Bill No.</p>
                <p className="font-bold font-mono text-slate-800">{expense.reference_no}</p>
              </div>
            )}
            {expense.recurrence !== 'One Time' && expense.next_due_date && (
              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1 col-span-2">
                <p className="text-[10px] font-bold uppercase text-indigo-500">Next Recurring Due Date</p>
                <p className="font-bold text-indigo-900">{formatDate(expense.next_due_date)} ({expense.recurrence})</p>
              </div>
            )}
          </div>

          {/* Description */}
          {expense.description && (
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Description</h4>
              <p className="text-xs text-slate-700 bg-slate-50 border border-slate-100 p-3.5 rounded-xl leading-relaxed">
                {expense.description}
              </p>
            </div>
          )}

          {/* Receipt Card */}
          <div className="space-y-1.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Attached Receipt / Bill</h4>
            <button
              type="button"
              onClick={() => onOpenReceipt(expense)}
              className="w-full flex items-center justify-between p-3.5 rounded-2xl border border-slate-200 hover:border-blue-300 bg-white hover:bg-blue-50/40 transition-all cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
                  <Receipt className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {expense.receipt_file_name || 'No receipt attached — Click to upload'}
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono">
                    {expense.receipt_file_size || 'Click to view or upload'}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold text-blue-600 shrink-0">Open →</span>
            </button>
          </div>

          {/* Audit Trail / Workflow History */}
          <div className="space-y-2.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" />
              Approval & Expense History
            </h4>
            {trail.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No history events recorded.</p>
            ) : (
              <div className="space-y-2.5 border-l-2 border-slate-100 ml-2 pl-4">
                {trail.map((entry) => (
                  <div key={entry.id} className="relative">
                    <span className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-blue-500 ring-4 ring-white" />
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{entry.action}</span>
                        <span className="text-[10px] text-slate-400 flex items-center gap-1 shrink-0">
                          <Clock className="w-2.5 h-2.5" />
                          {new Date(entry.timestamp).toLocaleString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        By <span className="font-semibold text-slate-700">{entry.actor}</span>
                      </p>
                      {entry.note && <p className="text-[11px] text-slate-600 mt-1">{entry.note}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Action Bar */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(expense);
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onDelete(expense.id);
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {expense.status === 'Pending' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onReject(expense);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onApprove(expense);
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approve
                </button>
              </>
            )}
            {expense.status === 'Approved' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onMarkPaid(expense);
                }}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {expense.expense_type === 'Employee Claim' ? 'Mark Reimbursed' : 'Mark as Paid'}
              </button>
            )}
            {expense.status === 'Rejected' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onResubmit(expense);
                }}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Resubmit
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
