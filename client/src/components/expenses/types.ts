import {
  Wallet,
  Laptop,
  Server,
  Building,
  Megaphone,
  Plane,
  Tag,
  CreditCard,
  Users,
  Briefcase,
  Shield,
  Zap,
  LucideIcon,
} from 'lucide-react';

export type ExpenseStatus = 'Pending' | 'Approved' | 'Rejected' | 'Paid';
export type ExpenseType = 'Company Expense' | 'Employee Claim';
export type ExpenseRecurrence = 'One Time' | 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly' | 'Yearly';

export interface AuditEntry {
  id: string;
  action: string;
  actor: string;
  note?: string;
  timestamp: string;
}

export interface ExpenseRecord {
  id: number;
  title: string;
  category: string;
  amount: number;
  expense_date: string;
  payment_method: string;
  paid_by: string;
  project_client: string;
  project_id?: number | null;
  team?: string;
  department: string;
  vendor_name?: string;
  reference_no?: string;
  description?: string;
  is_reimbursable: string;
  recurrence: ExpenseRecurrence;
  status: ExpenseStatus;
  expense_type: ExpenseType;
  employee_name?: string | null;
  employee_id?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  approval_note?: string | null;
  rejection_reason?: string | null;
  next_due_date?: string | null;
  is_recurring_active?: boolean;
  last_generated_at?: string | null;
  parent_recurring_id?: number | null;
  receipt_url?: string | null;
  receipt_file_name?: string | null;
  receipt_file_size?: string | null;
  audit_trail?: AuditEntry[];
  created_at?: string;
  updated_at?: string;
}

export interface ExpenseCategory {
  id: number;
  name: string;
  description?: string;
  icon: string;
  color: string;
  monthly_budget: number;
  is_active?: boolean;
  expense_count?: number;
  total_spent?: number;
  pending_amount?: number;
}

export interface ExpenseSummary {
  totals: {
    totalAmount: number;
    paidAmount: number;
    approvedAmount: number;
    pendingAmount: number;
    rejectedAmount: number;
    claimsCount: number;
    claimsPendingCount: number;
    claimsPendingAmount: number;
    claimsReimbursableAmount: number;
    recurringCount: number;
    recurringActiveCount: number;
    recurringMonthlyRunRate: number;
    totalCount: number;
  };
  byCategory: {
    category: string;
    count: number;
    total: number;
    pending: number;
    approved: number;
    paid: number;
    rejected: number;
  }[];
  byProject: {
    project: string;
    project_id?: number | null;
    count: number;
    total: number;
    pending: number;
    approved: number;
    paid: number;
    rejected: number;
  }[];
  byDepartment: {
    department: string;
    count: number;
    total: number;
    pending: number;
    approved: number;
    paid: number;
    rejected: number;
  }[];
}

export interface ProjectOption {
  id: number;
  project_code?: string;
  title: string;
  client_name?: string;
  budget?: string;
}

export interface EmployeeOption {
  id: string;
  employeeId?: string;
  name: string;
  department?: string;
  designation?: string;
}

export const DEFAULT_DEPARTMENTS = [
  'Operations',
  'Engineering',
  'Development',
  'Design',
  'Sales & Marketing',
  'Business',
  'Human Resources',
  'Finance',
  'Management',
];

export const PAYMENT_METHODS = [
  'Bank Transfer',
  'Credit Card',
  'Debit Card',
  'UPI',
  'Cash',
  'Company Account',
  'Cheque',
];

export const RECURRENCE_OPTIONS: ExpenseRecurrence[] = [
  'One Time',
  'Daily',
  'Weekly',
  'Monthly',
  'Quarterly',
  'Yearly',
];

export const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  wallet: Wallet,
  laptop: Laptop,
  server: Server,
  building: Building,
  megaphone: Megaphone,
  plane: Plane,
  tag: Tag,
  card: CreditCard,
  users: Users,
  briefcase: Briefcase,
  shield: Shield,
  zap: Zap,
};

export const CATEGORY_COLOR_MAP: Record<string, { bg: string; text: string; border: string; bar: string; hex: string }> = {
  emerald: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', bar: 'bg-emerald-500', hex: '#10b981' },
  indigo: { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', bar: 'bg-indigo-500', hex: '#6366f1' },
  cyan: { bg: 'bg-cyan-50', text: 'text-cyan-700', border: 'border-cyan-200', bar: 'bg-cyan-500', hex: '#06b6d4' },
  blue: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', bar: 'bg-blue-500', hex: '#3b82f6' },
  rose: { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200', bar: 'bg-rose-500', hex: '#f43f5e' },
  amber: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', bar: 'bg-amber-500', hex: '#f59e0b' },
  purple: { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200', bar: 'bg-purple-500', hex: '#a855f7' },
  slate: { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200', bar: 'bg-slate-500', hex: '#64748b' },
};

export function getCategoryVisuals(categoryName: string, categories: ExpenseCategory[]) {
  const match = categories.find((c) => c.name.toLowerCase() === (categoryName || '').toLowerCase());
  const iconKey = match?.icon || (() => {
    const lower = (categoryName || '').toLowerCase();
    if (lower.includes('salary') || lower.includes('payroll')) return 'wallet';
    if (lower.includes('software') || lower.includes('saas')) return 'laptop';
    if (lower.includes('infra') || lower.includes('server') || lower.includes('host')) return 'server';
    if (lower.includes('office') || lower.includes('rent')) return 'building';
    if (lower.includes('market') || lower.includes('ad')) return 'megaphone';
    if (lower.includes('travel') || lower.includes('trip')) return 'plane';
    return 'tag';
  })();
  const colorKey = match?.color || (() => {
    const lower = (categoryName || '').toLowerCase();
    if (lower.includes('salary')) return 'emerald';
    if (lower.includes('software')) return 'indigo';
    if (lower.includes('infra')) return 'cyan';
    if (lower.includes('office')) return 'blue';
    if (lower.includes('market')) return 'rose';
    if (lower.includes('travel')) return 'amber';
    return 'slate';
  })();
  return {
    Icon: CATEGORY_ICON_MAP[iconKey] || Tag,
    colors: CATEGORY_COLOR_MAP[colorKey] || CATEGORY_COLOR_MAP.slate,
  };
}

export function formatINR(value: number | string | undefined | null): string {
  const num = typeof value === 'number' ? value : parseFloat(String(value || '0')) || 0;
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function normalizeDateInput(dateStr?: string | null): string {
  if (!dateStr) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function parseBudgetString(budget?: string | null): number {
  if (!budget) return 0;
  const cleaned = String(budget).replace(/[^0-9.]/g, '');
  return parseFloat(cleaned) || 0;
}

export function getMonthlyRunRate(amount: number, recurrence?: string): number {
  switch (recurrence) {
    case 'Daily':
      return amount * 30;
    case 'Weekly':
      return amount * 4.33;
    case 'Monthly':
      return amount;
    case 'Quarterly':
      return amount / 3;
    case 'Yearly':
      return amount / 12;
    default:
      return 0;
  }
}

export function getCurrentActorName(): string {
  if (typeof window === 'undefined') return 'Finance Admin';
  try {
    const raw = localStorage.getItem('netsec_user');
    if (raw) {
      const user = JSON.parse(raw);
      return user?.name || 'Finance Admin';
    }
  } catch {
    // ignore
  }
  return 'Finance Admin';
}

export function exportExpensesToCSV(rows: ExpenseRecord[], filename = 'expenses-export.csv') {
  const headers = [
    'ID',
    'Date',
    'Title',
    'Type',
    'Category',
    'Amount (INR)',
    'Status',
    'Department',
    'Project / Client',
    'Employee',
    'Paid By',
    'Vendor',
    'Reference No',
    'Payment Method',
    'Reimbursable',
    'Recurrence',
    'Next Due Date',
    'Reviewed By',
    'Rejection Reason',
    'Receipt File',
    'Description',
  ];

  const esc = (v: unknown) => {
    const s = String(v ?? '').replace(/\r?\n/g, ' ');
    return `"${s.replace(/"/g, '""')}"`;
  };

  const lines = [
    headers.map(esc).join(','),
    ...rows.map((r) =>
      [
        r.id,
        normalizeDateInput(r.expense_date),
        r.title,
        r.expense_type || 'Company Expense',
        r.category,
        r.amount,
        r.status,
        r.department || r.team || '',
        r.project_client || '',
        r.employee_name || '',
        r.paid_by || '',
        r.vendor_name || '',
        r.reference_no || '',
        r.payment_method || '',
        r.is_reimbursable || 'No',
        r.recurrence || 'One Time',
        normalizeDateInput(r.next_due_date),
        r.reviewed_by || '',
        r.rejection_reason || '',
        r.receipt_file_name || '',
        r.description || '',
      ]
        .map(esc)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
