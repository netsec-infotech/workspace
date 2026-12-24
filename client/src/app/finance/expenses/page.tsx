'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  Plus,
  Download,
  Search,
  Calendar,
  CreditCard,
  Users,
  ChevronDown,
  CheckCircle2,
  XCircle,
  Receipt,
  Clock,
  Repeat,
  Edit3,
  Trash2,
  Eye,
  RotateCcw,
  UserCheck,
  Briefcase,
  Tag,
  SlidersHorizontal,
  X,
  Wallet,
} from 'lucide-react';
import {
  ExpenseRecord,
  ExpenseCategory,
  ExpenseType,
  ProjectOption,
  EmployeeOption,
  DEFAULT_DEPARTMENTS,
  formatINR,
  formatDate,
  normalizeDateInput,
  getMonthlyRunRate,
  getCurrentActorName,
  exportExpensesToCSV,
} from '@/components/expenses/types';
import { StatusBadge, CategoryBadge, TypeBadge, RecurrenceBadge } from '@/components/expenses/ExpenseBadges';
import ExpenseForm from '@/components/expenses/ExpenseForm';
import {
  ReceiptPreviewModal,
  ApprovalActionModal,
  ExpenseDetailDrawer,
} from '@/components/expenses/ExpenseModals';
import CategoriesTab from '@/components/expenses/CategoriesTab';
import BreakdownTab from '@/components/expenses/BreakdownTab';
import RecurringTab from '@/components/expenses/RecurringTab';

type TabKey =
  | 'All Expenses'
  | 'Approvals'
  | 'Employee Claims'
  | 'Recurring'
  | 'By Project'
  | 'By Department'
  | 'Categories';

type DatePreset = 'All Time' | 'This Month' | 'Last 30 Days' | 'This Quarter' | 'This Year' | 'Custom';

export default function ExpensesPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('All Expenses');

  // Data state
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [selectedDepartment, setSelectedDepartment] = useState('All Departments');
  const [selectedProject, setSelectedProject] = useState('All Projects');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [selectedType, setSelectedType] = useState('All');
  const [datePreset, setDatePreset] = useState<DatePreset>('All Time');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // View & Modal state
  const [showForm, setShowForm] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [defaultFormType, setDefaultFormType] = useState<ExpenseType>('Company Expense');
  const [receiptModalExpense, setReceiptModalExpense] = useState<ExpenseRecord | null>(null);
  const [detailExpense, setDetailExpense] = useState<ExpenseRecord | null>(null);
  const [workflowModal, setWorkflowModal] = useState<{ expense: ExpenseRecord; mode: 'approve' | 'reject' } | null>(null);

  const loadAll = useCallback(async () => {
    if (typeof window !== 'undefined' && !localStorage.getItem('token')) {
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      const [expRes, catRes, projRes, empRes] = await Promise.all([
        fetch('/api/expenses'),
        fetch('/api/expenses/categories'),
        fetch('/api/projects'),
        fetch('/api/employees'),
      ]);

      if (expRes.ok) {
        const rows = await expRes.json();
        setExpenses(
          (Array.isArray(rows) ? rows : []).map((r: any) => ({
            ...r,
            amount: parseFloat(r.amount) || 0,
            department: r.department || r.team || '',
            expense_type: r.expense_type || (r.is_reimbursable === 'Yes' ? 'Employee Claim' : 'Company Expense'),
            status: r.status || (r.paid_by === 'Pending' ? 'Pending' : 'Approved'),
            recurrence: r.recurrence || 'One Time',
            audit_trail: Array.isArray(r.audit_trail) ? r.audit_trail : [],
          }))
        );
      }
      if (catRes.ok) {
        const cats = await catRes.json();
        setCategories(
          (Array.isArray(cats) ? cats : []).map((c: any) => ({
            ...c,
            monthly_budget: parseFloat(c.monthly_budget) || 0,
            total_spent: parseFloat(c.total_spent) || 0,
            pending_amount: parseFloat(c.pending_amount) || 0,
          }))
        );
      }
      if (projRes.ok) {
        const projs = await projRes.json();
        setProjects(Array.isArray(projs) ? projs : []);
      }
      if (empRes.ok) {
        const emps = await empRes.json();
        setEmployees(Array.isArray(emps) ? emps : []);
      }
    } catch (err) {
      console.error('Failed to load expense data:', err);
      showGlobalToast('Load Error', 'Could not load expense data from server.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('new') === 'true') {
        setEditingExpense(null);
        setDefaultFormType('Company Expense');
        setShowForm(true);
      } else if (params.get('claim') === 'true') {
        setEditingExpense(null);
        setDefaultFormType('Employee Claim');
        setShowForm(true);
      }
      const tabParam = params.get('tab')?.toLowerCase();
      if (tabParam === 'categories') setActiveTab('Categories');
      else if (tabParam === 'recurring') setActiveTab('Recurring');
      else if (tabParam === 'claims') setActiveTab('Employee Claims');
      else if (tabParam === 'approvals') setActiveTab('Approvals');
      else if (tabParam === 'projects') setActiveTab('By Project');
      else if (tabParam === 'departments') setActiveTab('By Department');
    }
  }, [loadAll]);

  // Lock body scroll when any modal/drawer is open
  useEffect(() => {
    if (receiptModalExpense || detailExpense || workflowModal) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [receiptModalExpense, detailExpense, workflowModal]);

  // Escape key closes modals
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setReceiptModalExpense(null);
        setDetailExpense(null);
        setWorkflowModal(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Combined dynamic department options
  const departmentOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_DEPARTMENTS);
    employees.forEach((e) => e.department && set.add(e.department));
    expenses.forEach((e) => {
      if (e.department) set.add(e.department);
      if (e.team) set.add(e.team);
    });
    return Array.from(set).sort();
  }, [employees, expenses]);

  // Combined project filter options
  const projectFilterOptions = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => p.title && set.add(p.title));
    expenses.forEach((e) => {
      if (e.project_client && e.project_client !== '—') set.add(e.project_client);
    });
    return Array.from(set).sort();
  }, [projects, expenses]);

  // Compute effective date window for presets
  const dateRangeBounds = useMemo(() => {
    const now = new Date();
    const toISO = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    if (datePreset === 'All Time') return { from: '', to: '' };
    if (datePreset === 'This Month') {
      return { from: toISO(new Date(now.getFullYear(), now.getMonth(), 1)), to: toISO(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
    }
    if (datePreset === 'Last 30 Days') {
      const start = new Date(now);
      start.setDate(start.getDate() - 30);
      return { from: toISO(start), to: toISO(now) };
    }
    if (datePreset === 'This Quarter') {
      const qStart = Math.floor(now.getMonth() / 3) * 3;
      return { from: toISO(new Date(now.getFullYear(), qStart, 1)), to: toISO(new Date(now.getFullYear(), qStart + 3, 0)) };
    }
    if (datePreset === 'This Year') {
      return { from: `${now.getFullYear()}-01-01`, to: `${now.getFullYear()}-12-31` };
    }
    return { from: customFrom, to: customTo };
  }, [datePreset, customFrom, customTo]);

  // Filtered expenses for table tabs
  const filteredExpenses = useMemo(() => {
    return expenses.filter((item) => {
      if (activeTab === 'Approvals' && item.status !== 'Pending') return false;
      if (
        activeTab === 'Employee Claims' &&
        item.expense_type !== 'Employee Claim' &&
        item.is_reimbursable !== 'Yes'
      ) {
        return false;
      }

      if (selectedCategory !== 'All Categories' && item.category.toLowerCase() !== selectedCategory.toLowerCase()) {
        return false;
      }
      if (selectedDepartment !== 'All Departments') {
        const dept = item.department || item.team || 'Unassigned';
        if (dept.toLowerCase() !== selectedDepartment.toLowerCase()) return false;
      }
      if (selectedProject !== 'All Projects') {
        const proj = item.project_client && item.project_client !== '—' ? item.project_client : 'Unassigned / General';
        if (proj.toLowerCase() !== selectedProject.toLowerCase()) return false;
      }
      if (activeTab !== 'Approvals' && selectedStatus !== 'All' && item.status !== selectedStatus) {
        return false;
      }
      if (activeTab !== 'Employee Claims' && selectedType !== 'All' && item.expense_type !== selectedType) {
        return false;
      }

      const itemDate = normalizeDateInput(item.expense_date);
      if (dateRangeBounds.from && itemDate && itemDate < dateRangeBounds.from) return false;
      if (dateRangeBounds.to && itemDate && itemDate > dateRangeBounds.to) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = [
          item.title,
          item.category,
          item.paid_by,
          item.employee_name,
          item.project_client,
          item.department,
          item.team,
          item.vendor_name,
          item.reference_no,
          item.description,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    expenses,
    activeTab,
    selectedCategory,
    selectedDepartment,
    selectedProject,
    selectedStatus,
    selectedType,
    dateRangeBounds,
    searchQuery,
  ]);

  // Live KPI metrics
  const kpis = useMemo(() => {
    let totalSpend = 0;
    let pendingAmount = 0;
    let pendingCount = 0;
    let paidAmount = 0;
    let claimsPendingAmount = 0;
    let claimsCount = 0;
    let claimsReimbursableAmount = 0;
    let recurringCount = 0;
    let recurringMonthly = 0;

    for (const e of expenses) {
      const amt = Number(e.amount) || 0;
      const isClaim = e.expense_type === 'Employee Claim' || e.is_reimbursable === 'Yes';
      if (e.status !== 'Rejected') totalSpend += amt;
      if (e.status === 'Pending') {
        pendingAmount += amt;
        pendingCount += 1;
      }
      if (e.status === 'Paid') paidAmount += amt;
      if (isClaim) {
        claimsCount += 1;
        if (e.status === 'Pending') claimsPendingAmount += amt;
        if (e.status === 'Approved') claimsReimbursableAmount += amt;
      }
      if (e.recurrence && e.recurrence !== 'One Time') {
        recurringCount += 1;
        if (e.is_recurring_active !== false) {
          recurringMonthly += getMonthlyRunRate(amt, e.recurrence);
        }
      }
    }

    return {
      totalSpend,
      pendingAmount,
      pendingCount,
      paidAmount,
      claimsCount,
      claimsPendingAmount,
      claimsReimbursableAmount,
      recurringCount,
      recurringMonthly,
    };
  }, [expenses]);

  const hasActiveFilters =
    searchQuery !== '' ||
    selectedCategory !== 'All Categories' ||
    selectedDepartment !== 'All Departments' ||
    selectedProject !== 'All Projects' ||
    selectedStatus !== 'All' ||
    selectedType !== 'All' ||
    datePreset !== 'All Time';

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedCategory('All Categories');
    setSelectedDepartment('All Departments');
    setSelectedProject('All Projects');
    setSelectedStatus('All');
    setSelectedType('All');
    setDatePreset('All Time');
    setCustomFrom('');
    setCustomTo('');
  };

  // Actions
  const openCreateExpense = (type: ExpenseType = 'Company Expense') => {
    setEditingExpense(null);
    setDefaultFormType(type);
    setShowForm(true);
  };

  const openEditExpense = (item: ExpenseRecord) => {
    setEditingExpense(item);
    setDefaultFormType(item.expense_type || 'Company Expense');
    setShowForm(true);
  };

  const handleMarkAsPaid = async (item: ExpenseRecord) => {
    try {
      const res = await fetch(`/api/expenses/${item.id}/pay`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paid_by: item.paid_by === 'Pending' ? 'Company Account' : item.paid_by,
          actor: getCurrentActorName(),
        }),
      });
      if (res.ok) {
        const label = item.expense_type === 'Employee Claim' ? 'Reimbursed' : 'Paid';
        showGlobalToast(`Marked as ${label}`, `"${item.title}" has been marked as ${label}.`, 'success');
        loadAll();
      }
    } catch {
      showGlobalToast('Error', 'Could not update expense status.', 'error');
    }
  };

  const handleResubmit = async (item: ExpenseRecord) => {
    try {
      const res = await fetch(`/api/expenses/${item.id}/resubmit`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor: getCurrentActorName() }),
      });
      if (res.ok) {
        showGlobalToast('Resubmitted', `"${item.title}" moved back to Pending approval.`, 'info');
        loadAll();
      }
    } catch {
      showGlobalToast('Error', 'Could not resubmit expense.', 'error');
    }
  };

  const handleDeleteExpense = async (id: number) => {
    if (!confirm('Are you sure you want to permanently delete this expense record?')) return;
    try {
      const res = await fetch(`/api/expenses/${id}`, { method: 'DELETE' });
      if (res.ok) {
        showGlobalToast('Expense Deleted', 'Expense record removed successfully.', 'success');
        loadAll();
      }
    } catch {
      showGlobalToast('Error', 'Could not delete expense.', 'error');
    }
  };

  const handleExportCSV = () => {
    if (filteredExpenses.length === 0) {
      showGlobalToast('Nothing to Export', 'No matching expense records to export.', 'warning');
      return;
    }
    const todayStr = new Date().toISOString().split('T')[0];
    exportExpensesToCSV(filteredExpenses, `netsec-expenses-${todayStr}.csv`);
    showGlobalToast('CSV Exported', `Exported ${filteredExpenses.length} expense record(s).`, 'success');
  };

  const tabs: { key: TabKey; label: string; count?: number; icon: React.ElementType }[] = [
    { key: 'All Expenses', label: 'All Expenses', count: expenses.length, icon: Receipt },
    { key: 'Approvals', label: 'Approvals', count: kpis.pendingCount, icon: Clock },
    { key: 'Employee Claims', label: 'Employee Claims', count: kpis.claimsCount, icon: UserCheck },
    { key: 'Recurring', label: 'Recurring', count: kpis.recurringCount, icon: Repeat },
    { key: 'By Project', label: 'By Project', icon: Briefcase },
    { key: 'By Department', label: 'By Department', icon: Users },
    { key: 'Categories', label: 'Categories', count: categories.length, icon: Tag },
  ];

  const isTableTab = activeTab === 'All Expenses' || activeTab === 'Approvals' || activeTab === 'Employee Claims';

  return (
    <>
      <Header
        title={
          showForm
            ? editingExpense
              ? 'Edit Expense'
              : defaultFormType === 'Employee Claim'
                ? 'Submit Expense Claim'
                : 'Add Expense'
            : 'Expense Management'
        }
        subtitle={
          showForm
            ? 'Record expenses, attach bills, and route for approval'
            : 'Categories, employee claims, approvals, projects, departments & recurring expenses'
        }
        breadcrumb={showForm ? (editingExpense ? 'Edit Expense' : 'New Expense') : 'Expense Management'}
      />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1720px] w-full mx-auto font-sans">
        {showForm ? (
          <ExpenseForm
            editingExpense={editingExpense}
            defaultExpenseType={defaultFormType}
            categories={categories}
            projects={projects}
            departments={departmentOptions}
            employees={employees}
            onCancel={() => {
              setShowForm(false);
              setEditingExpense(null);
            }}
            onSaved={() => {
              setShowForm(false);
              setEditingExpense(null);
              loadAll();
            }}
          />
        ) : (
          <>
            {/* Top Header Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => window.history.back()}
                  className="w-10 h-10 rounded-full bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 flex items-center justify-center text-slate-700 transition-all shadow-2xs cursor-pointer shrink-0"
                  title="Go Back"
                >
                  <ArrowLeft className="w-4 h-4 text-blue-600" />
                </button>
                <div>
                  <h1 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight">Expense Management</h1>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Track company spend, employee claims, approvals, receipts, and recurring bills
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
                <button
                  type="button"
                  onClick={() => openCreateExpense('Employee Claim')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 transition-colors cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  Submit Claim
                </button>
                <button
                  type="button"
                  onClick={() => openCreateExpense('Company Expense')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-sm shadow-blue-500/20 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Expense
                </button>
              </div>
            </div>

            {/* 5 Live KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">Total Expenses</p>
                  <h3 className="text-lg font-bold text-slate-900 font-mono truncate">{formatINR(kpis.totalSpend)}</h3>
                  <p className="text-[10px] text-slate-400">Excl. rejected &bull; {expenses.length} total</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('Approvals')}
                className="bg-white hover:border-amber-300 rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5 text-left transition-all cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">Pending Approval</p>
                  <h3 className="text-lg font-bold text-slate-900 font-mono truncate">{formatINR(kpis.pendingAmount)}</h3>
                  <p className="text-[10px] text-amber-600 font-bold">{kpis.pendingCount} awaiting review →</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('Employee Claims')}
                className="bg-white hover:border-purple-300 rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5 text-left transition-all cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">Employee Claims</p>
                  <h3 className="text-lg font-bold text-slate-900 font-mono truncate">
                    {formatINR(kpis.claimsPendingAmount + kpis.claimsReimbursableAmount)}
                  </h3>
                  <p className="text-[10px] text-purple-600 font-semibold">{kpis.claimsCount} claims submitted →</p>
                </div>
              </button>

              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">Paid / Reimbursed</p>
                  <h3 className="text-lg font-bold text-slate-900 font-mono truncate">{formatINR(kpis.paidAmount)}</h3>
                  <p className="text-[10px] text-emerald-600 font-semibold">Settled payouts</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('Recurring')}
                className="bg-white hover:border-indigo-300 rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5 text-left transition-all cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <Repeat className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">Recurring / Month</p>
                  <h3 className="text-lg font-bold text-slate-900 font-mono truncate">
                    {formatINR(Math.round(kpis.recurringMonthly))}
                  </h3>
                  <p className="text-[10px] text-indigo-600 font-semibold">{kpis.recurringCount} schedules →</p>
                </div>
              </button>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                        : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          active
                            ? 'bg-white/20 text-white'
                            : tab.key === 'Approvals' && tab.count > 0
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* ============================================================ */}
            {/* TAB CONTENTS                                                 */}
            {/* ============================================================ */}
            {isTableTab && (
              <div className="space-y-4">
                {/* Contextual banner on Employee Claims */}
                {activeTab === 'Employee Claims' && (
                  <div className="bg-purple-50/60 border border-purple-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-purple-900 space-y-0.5">
                      <p className="font-bold flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-purple-600" />
                        Employee Expense Claims & Reimbursements
                      </p>
                      <p className="text-purple-700">
                        Pending review: <span className="font-bold font-mono">{formatINR(kpis.claimsPendingAmount)}</span> &bull; Approved & awaiting reimbursement: <span className="font-bold font-mono">{formatINR(kpis.claimsReimbursableAmount)}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCreateExpense('Employee Claim')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer self-start sm:self-auto"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      New Employee Claim
                    </button>
                  </div>
                )}

                {/* Search & Filter Toolbar */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* Search */}
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Search title, vendor, employee, project, ref..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 bg-slate-50/70 border border-slate-200 rounded-xl text-xs focus:outline-none focus:bg-white focus:border-blue-500 text-slate-800"
                      />
                    </div>

                    {/* Category */}
                    <div className="relative">
                      <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        className="appearance-none bg-white border border-slate-200 rounded-xl px-3 py-2 pr-7 text-xs font-semibold text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="All Categories">All Categories</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>

                    {/* Department */}
                    <div className="relative">
                      <select
                        value={selectedDepartment}
                        onChange={(e) => setSelectedDepartment(e.target.value)}
                        className="appearance-none bg-white border border-slate-200 rounded-xl px-3 py-2 pr-7 text-xs font-semibold text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="All Departments">All Departments</option>
                        {departmentOptions.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>

                    {/* Date Preset */}
                    <div className="relative">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        value={datePreset}
                        onChange={(e) => setDatePreset(e.target.value as DatePreset)}
                        className="appearance-none bg-white border border-slate-200 rounded-xl pl-8 pr-7 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="All Time">All Time</option>
                        <option value="This Month">This Month</option>
                        <option value="Last 30 Days">Last 30 Days</option>
                        <option value="This Quarter">This Quarter</option>
                        <option value="This Year">This Year</option>
                        <option value="Custom">Custom Range</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>

                    {/* More Filters Toggle */}
                    <button
                      type="button"
                      onClick={() => setShowAdvancedFilters((p) => !p)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        showAdvancedFilters || selectedProject !== 'All Projects' || selectedStatus !== 'All' || selectedType !== 'All'
                          ? 'bg-blue-50 border-blue-200 text-blue-700'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Filters
                    </button>

                    {/* Export CSV */}
                    <button
                      type="button"
                      onClick={handleExportCSV}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-500" />
                      Export CSV
                    </button>

                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-xl cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Clear
                      </button>
                    )}
                  </div>

                  {/* Advanced Filter Row */}
                  {(showAdvancedFilters || datePreset === 'Custom') && (
                    <div className="flex flex-wrap items-center gap-2.5 pt-2.5 border-t border-slate-100">
                      {/* Project filter */}
                      <div className="relative">
                        <select
                          value={selectedProject}
                          onChange={(e) => setSelectedProject(e.target.value)}
                          className="appearance-none bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 pr-7 text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                        >
                          <option value="All Projects">All Projects</option>
                          <option value="Unassigned / General">Unassigned / General</option>
                          {projectFilterOptions.map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>

                      {/* Status filter */}
                      {activeTab !== 'Approvals' && (
                        <div className="relative">
                          <select
                            value={selectedStatus}
                            onChange={(e) => setSelectedStatus(e.target.value)}
                            className="appearance-none bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 pr-7 text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                          >
                            <option value="All">All Statuses</option>
                            <option value="Pending">Pending</option>
                            <option value="Approved">Approved</option>
                            <option value="Rejected">Rejected</option>
                            <option value="Paid">Paid / Reimbursed</option>
                          </select>
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      )}

                      {/* Expense Type filter */}
                      {activeTab !== 'Employee Claims' && (
                        <div className="relative">
                          <select
                            value={selectedType}
                            onChange={(e) => setSelectedType(e.target.value)}
                            className="appearance-none bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 pr-7 text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                          >
                            <option value="All">All Types</option>
                            <option value="Company Expense">Company Expenses</option>
                            <option value="Employee Claim">Employee Claims</option>
                          </select>
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      )}

                      {/* Custom date inputs */}
                      {datePreset === 'Custom' && (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-slate-500 font-medium">From</span>
                          <input
                            type="date"
                            value={customFrom}
                            onChange={(e) => setCustomFrom(e.target.value)}
                            className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                          />
                          <span className="text-slate-500 font-medium">To</span>
                          <input
                            type="date"
                            value={customTo}
                            onChange={(e) => setCustomTo(e.target.value)}
                            className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                          />
                        </div>
                      )}

                      <span className="ml-auto text-[11px] font-medium text-slate-400">
                        Showing <strong className="text-slate-700">{filteredExpenses.length}</strong> record(s) &bull; Total:{' '}
                        <strong className="text-slate-900 font-mono">
                          {formatINR(
                            filteredExpenses.reduce((s, r) => s + (r.status === 'Rejected' ? 0 : Number(r.amount) || 0), 0)
                          )}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>

                {/* Expense History Table */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/80 border-b border-slate-100 text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                        <tr>
                          <th className="px-4 py-3.5 w-10">#</th>
                          <th className="px-4 py-3.5">Date</th>
                          <th className="px-4 py-3.5 min-w-[190px]">Expense</th>
                          <th className="px-4 py-3.5">Category</th>
                          <th className="px-4 py-3.5">Project / Client</th>
                          <th className="px-4 py-3.5">Department</th>
                          <th className="px-4 py-3.5">{activeTab === 'Employee Claims' ? 'Claimant' : 'Paid By'}</th>
                          <th className="px-4 py-3.5 text-right">Amount</th>
                          <th className="px-4 py-3.5">Status</th>
                          <th className="px-4 py-3.5 text-center">Receipt</th>
                          <th className="px-4 py-3.5 text-right min-w-[175px]">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredExpenses.length === 0 ? (
                          <tr>
                            <td colSpan={11} className="py-14 text-center text-slate-400">
                              {isLoading
                                ? 'Loading expenses from database...'
                                : activeTab === 'Approvals'
                                  ? 'All caught up! No expenses pending approval.'
                                  : 'No expense records match the selected filters.'}
                            </td>
                          </tr>
                        ) : (
                          filteredExpenses.map((item, idx) => (
                            <tr
                              key={item.id}
                              onClick={() => setDetailExpense(item)}
                              className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                            >
                              <td className="px-4 py-3.5 font-mono text-slate-400">{idx + 1}</td>
                              <td className="px-4 py-3.5 font-medium text-slate-600 whitespace-nowrap">
                                {formatDate(item.expense_date)}
                              </td>
                              <td className="px-4 py-3.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-slate-900">{item.title}</span>
                                  <TypeBadge type={item.expense_type} />
                                  <RecurrenceBadge recurrence={item.recurrence} active={item.is_recurring_active !== false} />
                                </div>
                                {(item.vendor_name || item.reference_no) && (
                                  <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[230px]">
                                    {[item.vendor_name, item.reference_no].filter(Boolean).join(' • ')}
                                  </div>
                                )}
                                {item.status === 'Rejected' && item.rejection_reason && (
                                  <div className="text-[10px] text-rose-600 font-medium mt-0.5 truncate max-w-[230px]">
                                    Reason: {item.rejection_reason}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3.5">
                                <CategoryBadge category={item.category} categories={categories} />
                              </td>
                              <td className="px-4 py-3.5 text-slate-600 font-medium max-w-[160px] truncate">
                                {item.project_client || '—'}
                              </td>
                              <td className="px-4 py-3.5 text-slate-600 font-medium whitespace-nowrap">
                                {item.department || item.team || '—'}
                              </td>
                              <td className="px-4 py-3.5 font-semibold text-slate-800 whitespace-nowrap">
                                {item.expense_type === 'Employee Claim' && item.employee_name
                                  ? item.employee_name
                                  : item.paid_by === 'Pending'
                                    ? <span className="text-amber-600">Pending</span>
                                    : item.paid_by}
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                                {formatINR(item.amount)}
                              </td>
                              <td className="px-4 py-3.5">
                                <StatusBadge status={item.status} />
                              </td>
                              <td
                                className="px-4 py-3.5 text-center"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => setReceiptModalExpense(item)}
                                  className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border transition-colors cursor-pointer ${
                                    item.receipt_file_name
                                      ? 'bg-blue-50/80 hover:bg-blue-100 text-blue-600 border-blue-200/70'
                                      : 'bg-amber-50 hover:bg-amber-100 text-amber-600 border-amber-200'
                                  }`}
                                  title={item.receipt_file_name ? `View ${item.receipt_file_name}` : 'No receipt — Click to upload'}
                                >
                                  <Receipt className="w-4 h-4" />
                                </button>
                              </td>
                              <td
                                className="px-4 py-3.5 text-right"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center justify-end gap-1">
                                  {item.status === 'Pending' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setWorkflowModal({ expense: item, mode: 'approve' })}
                                        className="p-1.5 rounded-lg text-emerald-600 bg-emerald-50 hover:bg-emerald-100 cursor-pointer"
                                        title="Approve"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setWorkflowModal({ expense: item, mode: 'reject' })}
                                        className="p-1.5 rounded-lg text-rose-600 bg-rose-50 hover:bg-rose-100 cursor-pointer"
                                        title="Reject"
                                      >
                                        <XCircle className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                  {item.status === 'Approved' && (
                                    <button
                                      type="button"
                                      onClick={() => handleMarkAsPaid(item)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 cursor-pointer border border-emerald-200/70"
                                      title={item.expense_type === 'Employee Claim' ? 'Mark Reimbursed' : 'Mark as Paid'}
                                    >
                                      <CreditCard className="w-3 h-3" />
                                      Pay
                                    </button>
                                  )}
                                  {item.status === 'Rejected' && (
                                    <button
                                      type="button"
                                      onClick={() => handleResubmit(item)}
                                      className="p-1.5 rounded-lg text-amber-600 bg-amber-50 hover:bg-amber-100 cursor-pointer"
                                      title="Resubmit for Approval"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setDetailExpense(item)}
                                    className="p-1.5 rounded-lg text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                                    title="View Details & History"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditExpense(item)}
                                    className="p-1.5 rounded-lg text-blue-600 bg-blue-50 hover:bg-blue-100 cursor-pointer"
                                    title="Edit Expense"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteExpense(item.id)}
                                    className="p-1.5 rounded-lg text-rose-600 bg-rose-50 hover:bg-rose-100 cursor-pointer"
                                    title="Delete Expense"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'Recurring' && (
              <RecurringTab
                expenses={expenses}
                categories={categories}
                onRefresh={loadAll}
                onEdit={openEditExpense}
                onCreateRecurring={() => openCreateExpense('Company Expense')}
              />
            )}

            {activeTab === 'By Project' && (
              <BreakdownTab
                mode="project"
                expenses={expenses}
                projects={projects}
                onDrillDown={(projectName) => {
                  clearFilters();
                  setSelectedProject(projectName);
                  setShowAdvancedFilters(true);
                  setActiveTab('All Expenses');
                }}
              />
            )}

            {activeTab === 'By Department' && (
              <BreakdownTab
                mode="department"
                expenses={expenses}
                projects={projects}
                onDrillDown={(deptName) => {
                  clearFilters();
                  setSelectedDepartment(deptName);
                  setActiveTab('All Expenses');
                }}
              />
            )}

            {activeTab === 'Categories' && (
              <CategoriesTab
                categories={categories}
                onRefresh={loadAll}
                onFilterByCategory={(catName) => {
                  clearFilters();
                  setSelectedCategory(catName);
                  setActiveTab('All Expenses');
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Modals & Drawer */}
      {receiptModalExpense && (
        <ReceiptPreviewModal
          expense={receiptModalExpense}
          onClose={() => setReceiptModalExpense(null)}
          onChanged={loadAll}
        />
      )}

      {workflowModal && (
        <ApprovalActionModal
          expense={workflowModal.expense}
          mode={workflowModal.mode}
          onClose={() => setWorkflowModal(null)}
          onDone={loadAll}
        />
      )}

      {detailExpense && (
        <ExpenseDetailDrawer
          expense={detailExpense}
          categories={categories}
          onClose={() => setDetailExpense(null)}
          onEdit={openEditExpense}
          onApprove={(e) => setWorkflowModal({ expense: e, mode: 'approve' })}
          onReject={(e) => setWorkflowModal({ expense: e, mode: 'reject' })}
          onMarkPaid={handleMarkAsPaid}
          onResubmit={handleResubmit}
          onOpenReceipt={(e) => setReceiptModalExpense(e)}
          onDelete={handleDeleteExpense}
        />
      )}
    </>
  );
}
