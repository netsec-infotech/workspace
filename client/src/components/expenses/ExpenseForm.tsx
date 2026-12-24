'use client';

import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  FileText,
  Calendar,
  CreditCard,
  User,
  Briefcase,
  Users,
  Layers,
  Repeat,
  Upload,
  X,
  AlertCircle,
  ChevronDown,
  Building2,
  UserCheck,
  Store,
  Hash,
  Image as ImageIcon,
} from 'lucide-react';
import { showGlobalToast } from '@/components/Header';
import {
  ExpenseCategory,
  ExpenseRecord,
  ExpenseRecurrence,
  ExpenseType,
  ProjectOption,
  EmployeeOption,
  PAYMENT_METHODS,
  RECURRENCE_OPTIONS,
  formatINR,
  formatDate,
  normalizeDateInput,
  getCategoryVisuals,
  getCurrentActorName,
} from './types';

interface ExpenseFormProps {
  editingExpense: ExpenseRecord | null;
  defaultExpenseType?: ExpenseType;
  categories: ExpenseCategory[];
  projects: ProjectOption[];
  departments: string[];
  employees: EmployeeOption[];
  onCancel: () => void;
  onSaved: () => void;
}

export default function ExpenseForm({
  editingExpense,
  defaultExpenseType = 'Company Expense',
  categories,
  projects,
  departments,
  employees,
  onCancel,
  onSaved,
}: ExpenseFormProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const initialType: ExpenseType = editingExpense?.expense_type || defaultExpenseType;

  const [formData, setFormData] = useState({
    expense_type: initialType,
    title: editingExpense?.title || '',
    category: editingExpense?.category || categories[0]?.name || 'Office',
    amount: editingExpense ? String(editingExpense.amount) : '',
    expense_date: editingExpense ? normalizeDateInput(editingExpense.expense_date) : new Date().toISOString().split('T')[0],
    payment_method: editingExpense?.payment_method || 'Bank Transfer',
    paid_by: editingExpense?.paid_by || (initialType === 'Employee Claim' ? '' : 'Company Account'),
    employee_name: editingExpense?.employee_name || '',
    employee_id: editingExpense?.employee_id || '',
    project_client: editingExpense?.project_client && editingExpense.project_client !== '—' ? editingExpense.project_client : '',
    project_id: editingExpense?.project_id ? String(editingExpense.project_id) : '',
    department: editingExpense?.department || editingExpense?.team || '',
    vendor_name: editingExpense?.vendor_name || '',
    reference_no: editingExpense?.reference_no || '',
    description: editingExpense?.description || '',
    is_reimbursable: editingExpense?.is_reimbursable || (initialType === 'Employee Claim' ? 'Yes' : 'No'),
    recurrence: (editingExpense?.recurrence || 'One Time') as ExpenseRecurrence,
    next_due_date: editingExpense?.next_due_date ? normalizeDateInput(editingExpense.next_due_date) : '',
    status: editingExpense?.status || 'Pending',
    receipt_file_name: editingExpense?.receipt_file_name || '',
    receipt_file_size: editingExpense?.receipt_file_size || '',
    receipt_url: editingExpense?.receipt_url || '',
  });

  const handleTypeSwitch = (nextType: ExpenseType) => {
    setFormData((prev) => ({
      ...prev,
      expense_type: nextType,
      is_reimbursable: nextType === 'Employee Claim' ? 'Yes' : 'No',
      paid_by: nextType === 'Employee Claim' ? (prev.employee_name || prev.paid_by || '') : 'Company Account',
      recurrence: nextType === 'Employee Claim' ? 'One Time' : prev.recurrence,
    }));
  };

  const handleEmployeeSelect = (empName: string) => {
    const emp = employees.find((e) => e.name === empName);
    setFormData((prev) => ({
      ...prev,
      employee_name: empName,
      employee_id: emp?.employeeId || '',
      paid_by: empName || prev.paid_by,
      department: emp?.department || prev.department,
    }));
  };

  const handleProjectSelect = (value: string) => {
    const proj = projects.find((p) => p.title === value);
    setFormData((prev) => ({
      ...prev,
      project_client: value,
      project_id: proj ? String(proj.id) : '',
    }));
  };

  const processFile = (file: File) => {
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type) && !file.name.match(/\.(png|jpe?g|webp|pdf)$/i)) {
      showGlobalToast('Invalid File', 'Please upload a PNG, JPG, WEBP, or PDF receipt.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showGlobalToast('File Too Large', 'Receipt file must be 5MB or smaller.', 'error');
      return;
    }
    const sizeStr = file.size >= 1024 * 1024
      ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
      : `${Math.max(1, Math.round(file.size / 1024))} KB`;

    const reader = new FileReader();
    reader.onload = (ev) => {
      setFormData((prev) => ({
        ...prev,
        receipt_file_name: file.name,
        receipt_file_size: sizeStr,
        receipt_url: (ev.target?.result as string) || '',
      }));
      showGlobalToast('Receipt Attached', `${file.name} (${sizeStr}) ready to save.`, 'success');
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(formData.amount.replace(/[^0-9.]/g, '')) || 0;

    if (!formData.title.trim()) {
      showGlobalToast('Validation Error', 'Please enter an expense title.', 'error');
      return;
    }
    if (numericAmount <= 0) {
      showGlobalToast('Validation Error', 'Please enter a valid positive amount.', 'error');
      return;
    }
    if (formData.expense_type === 'Employee Claim' && !formData.employee_name.trim()) {
      showGlobalToast('Employee Required', 'Please select the employee submitting this claim.', 'error');
      return;
    }
    if (!formData.receipt_file_name && !formData.receipt_url) {
      showGlobalToast('Receipt Required', 'Please upload a receipt, bill, or invoice document.', 'error');
      return;
    }

    const actor = getCurrentActorName();
    const payload = {
      title: formData.title.trim(),
      category: formData.category,
      amount: numericAmount,
      expense_date: formData.expense_date,
      payment_method: formData.payment_method,
      paid_by: formData.expense_type === 'Employee Claim'
        ? (formData.employee_name || formData.paid_by || 'Pending')
        : (formData.paid_by || 'Company Account'),
      project_client: formData.project_client || '—',
      project_id: formData.project_id ? parseInt(formData.project_id, 10) : null,
      department: formData.department || '',
      team: formData.department || '',
      vendor_name: formData.vendor_name.trim(),
      reference_no: formData.reference_no.trim(),
      description: formData.description.trim(),
      is_reimbursable: formData.expense_type === 'Employee Claim' ? 'Yes' : formData.is_reimbursable,
      recurrence: formData.recurrence,
      next_due_date: formData.recurrence !== 'One Time' && formData.next_due_date ? formData.next_due_date : null,
      status: editingExpense ? formData.status : 'Pending',
      expense_type: formData.expense_type,
      employee_name: formData.expense_type === 'Employee Claim' ? formData.employee_name.trim() : null,
      employee_id: formData.expense_type === 'Employee Claim' ? formData.employee_id.trim() : null,
      receipt_url: formData.receipt_url || '',
      receipt_file_name: formData.receipt_file_name,
      receipt_file_size: formData.receipt_file_size,
      created_by: actor,
      updated_by: actor,
    };

    try {
      setIsSubmitting(true);
      const url = editingExpense ? `/api/expenses/${editingExpense.id}` : '/api/expenses';
      const method = editingExpense ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showGlobalToast('Save Failed', data?.error || 'Could not save expense.', 'error');
        return;
      }
      showGlobalToast(
        editingExpense ? 'Expense Updated' : (formData.expense_type === 'Employee Claim' ? 'Claim Submitted' : 'Expense Added'),
        editingExpense
          ? `"${formData.title}" updated successfully.`
          : `"${formData.title}" submitted for approval.`,
        'success'
      );
      onSaved();
    } catch (err) {
      console.error(err);
      showGlobalToast('Connection Error', 'Failed to communicate with server.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isImageReceipt =
    formData.receipt_url?.startsWith('data:image/') ||
    /\.(png|jpe?g|webp|gif)$/i.test(formData.receipt_file_name || '');
  const numericAmount = parseFloat(formData.amount.replace(/[^0-9.]/g, '')) || 0;
  const catVisuals = getCategoryVisuals(formData.category, categories);
  const selectedCategoryObj = categories.find((c) => c.name === formData.category);

  // Merge custom project if editing a legacy project_client string
  const projectTitles = new Set(projects.map((p) => p.title));
  const hasLegacyProject = formData.project_client && !projectTitles.has(formData.project_client);

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Top bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="w-10 h-10 rounded-full bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 flex items-center justify-center text-slate-700 transition-all shadow-2xs cursor-pointer shrink-0"
            title="Back to Expenses"
          >
            <ArrowLeft className="w-4 h-4 text-blue-600" />
          </button>
          <div>
            <h1 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight">
              {editingExpense
                ? `Edit ${formData.expense_type === 'Employee Claim' ? 'Employee Claim' : 'Expense'}`
                : formData.expense_type === 'Employee Claim'
                  ? 'Submit Employee Expense Claim'
                  : 'Add New Expense'}
            </h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              {formData.expense_type === 'Employee Claim'
                ? 'Submit out-of-pocket expenses with receipt for manager approval & reimbursement'
                : 'Record a business expense linked to category, project, and department'}
            </p>
          </div>
        </div>

        {/* Expense Type Switcher */}
        <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => handleTypeSwitch('Company Expense')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              formData.expense_type === 'Company Expense'
                ? 'bg-white text-blue-700 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            Company Expense
          </button>
          <button
            type="button"
            onClick={() => handleTypeSwitch('Employee Claim')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              formData.expense_type === 'Employee Claim'
                ? 'bg-white text-purple-700 shadow-xs border border-purple-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            Employee Claim
          </button>
        </div>
      </div>

      {/* Hidden file input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/png,image/jpeg,image/webp,.pdf"
        className="hidden"
      />

      {/* 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 8 Cols */}
        <div className="lg:col-span-8 space-y-6">
          {/* Card 1: Expense Details */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Expense Details</h3>
                <p className="text-[11px] text-slate-400">Basic information, category, amount, and payer details</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Title */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Expense Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder={formData.expense_type === 'Employee Claim' ? 'e.g., Client visit cab fare' : 'e.g., AWS production hosting bill'}
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs text-slate-800 font-medium"
                />
              </div>

              {/* Category */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Category <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full appearance-none bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 pr-8 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs cursor-pointer"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {cat.name}{cat.description ? ` — ${cat.description}` : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                {selectedCategoryObj?.description && (
                  <p className="text-[10px] text-slate-400 pl-0.5">{selectedCategoryObj.description}</p>
                )}
              </div>

              {/* Amount */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Amount (INR) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-xs">₹</span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    className="w-full pl-8 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs text-slate-800 font-semibold font-mono"
                  />
                </div>
              </div>

              {/* Date */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Expense Date <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    required
                    value={formData.expense_date}
                    onChange={(e) => setFormData({ ...formData, expense_date: e.target.value })}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs text-slate-800 font-medium"
                  />
                </div>
              </div>

              {/* Employee selector (when Employee Claim) OR Paid By (when Company Expense) */}
              {formData.expense_type === 'Employee Claim' ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Claiming Employee <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <UserCheck className="w-3.5 h-3.5 text-purple-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      required
                      value={formData.employee_name}
                      onChange={(e) => handleEmployeeSelect(e.target.value)}
                      className="w-full appearance-none bg-purple-50/30 border border-purple-200 rounded-xl pl-9 pr-8 py-2.5 text-xs font-semibold text-purple-950 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 cursor-pointer"
                    >
                      <option value="">Select employee...</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.name}>
                          {emp.name}{emp.department ? ` (${emp.department})` : ''}
                        </option>
                      ))}
                      {formData.employee_name && !employees.some((e) => e.name === formData.employee_name) && (
                        <option value={formData.employee_name}>{formData.employee_name}</option>
                      )}
                    </select>
                    <ChevronDown className="w-4 h-4 text-purple-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Paid By <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={formData.paid_by}
                      onChange={(e) => setFormData({ ...formData, paid_by: e.target.value })}
                      className="w-full appearance-none bg-white border border-slate-200 rounded-xl pl-9 pr-8 py-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs cursor-pointer"
                    >
                      <option value="Company Account">Company Account</option>
                      <option value="Pending">Pending (Unpaid)</option>
                      <option value="Finance Team">Finance Team</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.name}>
                          {emp.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              )}

              {/* Payment Method */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Payment Method <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <CreditCard className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={formData.payment_method}
                    onChange={(e) => setFormData({ ...formData, payment_method: e.target.value })}
                    className="w-full appearance-none bg-white border border-slate-200 rounded-xl pl-9 pr-8 py-2.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs cursor-pointer"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Department */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Department</label>
                <div className="relative">
                  <Users className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    className="w-full appearance-none bg-white border border-slate-200 rounded-xl pl-9 pr-8 py-2.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs cursor-pointer"
                  >
                    <option value="">Select department...</option>
                    {departments.map((dept) => (
                      <option key={dept} value={dept}>{dept}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Project / Client */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Project / Client (Optional)</label>
                <div className="relative">
                  <Briefcase className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={formData.project_client}
                    onChange={(e) => handleProjectSelect(e.target.value)}
                    className="w-full appearance-none bg-white border border-slate-200 rounded-xl pl-9 pr-8 py-2.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs cursor-pointer"
                  >
                    <option value="">General / Unassigned</option>
                    {hasLegacyProject && (
                      <option value={formData.project_client}>{formData.project_client}</option>
                    )}
                    {projects.map((p) => (
                      <option key={p.id} value={p.title}>
                        {p.project_code ? `${p.project_code} — ` : ''}{p.title}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Vendor / Payee */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Vendor / Payee (Optional)</label>
                <div className="relative">
                  <Store className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="e.g., AWS, Google, Uber, Landlord"
                    value={formData.vendor_name}
                    onChange={(e) => setFormData({ ...formData, vendor_name: e.target.value })}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs text-slate-800 font-medium"
                  />
                </div>
              </div>

              {/* Bill / Reference Number */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Invoice / Reference No. (Optional)</label>
                <div className="relative">
                  <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="e.g., INV-2026-0451"
                    value={formData.reference_no}
                    onChange={(e) => setFormData({ ...formData, reference_no: e.target.value })}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs text-slate-800 font-mono font-medium"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Additional Information & Recurrence */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Additional Information & Schedule</h3>
                <p className="text-[11px] text-slate-400">Description, reimbursement flag, and recurring schedule</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
              {/* Description */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Description / Justification</label>
                <div className="relative">
                  <textarea
                    rows={5}
                    maxLength={500}
                    placeholder="Add context, business purpose, or billing notes..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full p-3.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs text-slate-800 resize-none"
                  />
                  <span className="absolute bottom-2.5 right-3 text-[10px] text-slate-400 font-mono">
                    {formData.description.length}/500
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                {/* Reimbursable toggle */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700">Is this expense reimbursable?</label>
                  <div className="flex items-center gap-6">
                    {['Yes', 'No'].map((val) => (
                      <label key={val} className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                        <input
                          type="radio"
                          name="is_reimbursable"
                          value={val}
                          disabled={formData.expense_type === 'Employee Claim'}
                          checked={formData.is_reimbursable === val}
                          onChange={() => setFormData({ ...formData, is_reimbursable: val })}
                          className="w-4 h-4 accent-blue-600 cursor-pointer disabled:opacity-50"
                        />
                        <span>{val}</span>
                      </label>
                    ))}
                  </div>
                  {formData.expense_type === 'Employee Claim' && (
                    <p className="text-[10px] text-purple-600 font-medium">Automatically set to Yes for Employee Expense Claims.</p>
                  )}
                </div>

                {/* Recurrence */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Recurrence Frequency</label>
                  <div className="relative">
                    <Repeat className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={formData.recurrence}
                      onChange={(e) => setFormData({ ...formData, recurrence: e.target.value as ExpenseRecurrence })}
                      className="w-full appearance-none bg-white border border-slate-200 rounded-xl pl-9 pr-8 py-2.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs cursor-pointer"
                    >
                      {RECURRENCE_OPTIONS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Optional Next Due Date when recurring */}
                {formData.recurrence !== 'One Time' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Next Due Date (Auto-calculated if empty)</label>
                    <input
                      type="date"
                      value={formData.next_due_date}
                      onChange={(e) => setFormData({ ...formData, next_due_date: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-indigo-50/40 border border-indigo-200 rounded-xl text-xs font-medium text-indigo-950 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: 4 Cols */}
        <div className="lg:col-span-4 space-y-6">
          {/* Card 3: Receipt / Bill Upload */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Receipt / Bill <span className="text-rose-500">*</span>
                </h3>
                <p className="text-[11px] text-slate-400">Drag & drop or browse PNG, JPG, WEBP, PDF (max 5MB)</p>
              </div>
            </div>

            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-2xl p-5 text-center transition-all cursor-pointer group ${
                isDragging
                  ? 'border-blue-500 bg-blue-50/70 scale-[1.01]'
                  : 'border-blue-200 bg-blue-50/20 hover:bg-blue-50/40'
              }`}
            >
              <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 group-hover:scale-110 flex items-center justify-center mx-auto mb-2 transition-transform">
                <Upload className="w-5 h-5" />
              </div>
              <h4 className="text-xs font-bold text-slate-900">
                {formData.receipt_file_name ? 'Replace Receipt / Bill' : 'Upload Receipt / Bill'}
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">Drop file here or click to browse</p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                className="mt-3 px-4 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 font-bold text-xs rounded-xl transition-colors cursor-pointer border border-blue-100"
              >
                Browse Files
              </button>
            </div>

            {/* Live Receipt Preview Thumbnail */}
            {formData.receipt_file_name ? (
              <div className="space-y-2.5">
                {isImageReceipt && formData.receipt_url && (
                  <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 max-h-40 flex items-center justify-center">
                    <img
                      src={formData.receipt_url}
                      alt={formData.receipt_file_name}
                      className="max-h-40 w-full object-contain"
                    />
                  </div>
                )}
                <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200/80 bg-slate-50/70">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg font-black text-[10px] flex items-center justify-center shrink-0 border ${
                        isImageReceipt
                          ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
                          : 'bg-rose-50 text-rose-600 border-rose-200'
                      }`}
                    >
                      {isImageReceipt ? <ImageIcon className="w-4 h-4" /> : 'PDF'}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate max-w-[175px]">
                        {formData.receipt_file_name}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono">{formData.receipt_file_size || 'Attached'}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, receipt_file_name: '', receipt_file_size: '', receipt_url: '' })}
                    className="text-slate-400 hover:text-rose-600 transition-colors p-1 rounded-lg hover:bg-rose-50 cursor-pointer"
                    title="Remove file"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-800 text-[11px] font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Attach a receipt or bill document before saving.</span>
              </div>
            )}
          </div>

          {/* Card 4: Live Expense Summary */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-emerald-600 font-extrabold text-base">₹</span>
                <h3 className="text-sm font-bold text-slate-900">Summary</h3>
              </div>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                formData.expense_type === 'Employee Claim'
                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}>
                {formData.expense_type}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Title</span>
                <span className="font-semibold text-slate-800 truncate">{formData.title || '—'}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Category</span>
                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${catVisuals.colors.bg} ${catVisuals.colors.text} ${catVisuals.colors.border}`}>
                  <catVisuals.Icon className="w-3 h-3" />
                  {formData.category}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Amount</span>
                <span className="font-extrabold text-slate-900 text-sm font-mono">{formatINR(numericAmount)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Date</span>
                <span className="font-semibold text-slate-800">{formatDate(formData.expense_date)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Department</span>
                <span className="font-semibold text-slate-800">{formData.department || '—'}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Project</span>
                <span className="font-semibold text-slate-800 truncate max-w-[160px]">{formData.project_client || 'General'}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{formData.expense_type === 'Employee Claim' ? 'Claimant' : 'Paid By'}</span>
                <span className="font-semibold text-slate-800">
                  {formData.expense_type === 'Employee Claim' ? (formData.employee_name || '—') : formData.paid_by}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Recurrence</span>
                <span className="font-semibold text-slate-800">{formData.recurrence}</span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <span className="text-slate-400">Initial Status</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                  {editingExpense ? formData.status : 'Pending Approval'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
        <button
          type="button"
          onClick={onCancel}
          className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition-all cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-sm shadow-blue-500/20 transition-all cursor-pointer"
        >
          {isSubmitting
            ? 'Saving...'
            : editingExpense
              ? 'Update Expense'
              : formData.expense_type === 'Employee Claim'
                ? 'Submit Claim for Approval →'
                : 'Save Expense →'}
        </button>
      </div>
    </form>
  );
}
