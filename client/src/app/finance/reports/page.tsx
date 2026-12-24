'use client';

import React, { useState, useMemo } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import {
  Download,
  Calendar,
  Building2,
  Users,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  Copy,
  Check,
  MoreHorizontal,
  FileText,
  CreditCard,
  BarChart3,
  Receipt,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  Filter,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

interface Transaction {
  id: string;
  date: string;
  client: string;
  invoiceNo: string;
  type: 'Payment' | 'Refund';
  typeColor: 'green' | 'red';
  method: string;
  amount: number;
  status: 'Success' | 'Processing' | 'Failed';
  utr: string;
}

const mockTransactions: Transaction[] = [
  {
    id: 'tx-1',
    date: '16 May 2024',
    client: '3B Films Limited',
    invoiceNo: 'NETSEC/26-27/08/03',
    type: 'Payment',
    typeColor: 'green',
    method: 'NEFT / RTGS',
    amount: 93633,
    status: 'Success',
    utr: 'INDBR52026081912440',
  },
  {
    id: 'tx-2',
    date: '12 May 2024',
    client: 'Zenith Health Solutions',
    invoiceNo: 'INV-2024-044',
    type: 'Payment',
    typeColor: 'green',
    method: 'Corporate Cheque',
    amount: 28000,
    status: 'Processing',
    utr: 'CHQ-441029',
  },
  {
    id: 'tx-3',
    date: '08 May 2024',
    client: 'Kavya Tech Pvt Ltd',
    invoiceNo: 'INV-2024-038',
    type: 'Payment',
    typeColor: 'green',
    method: 'UPI',
    amount: 45000,
    status: 'Success',
    utr: 'UPI/412985320991',
  },
  {
    id: 'tx-4',
    date: '05 May 2024',
    client: 'Indus Industries',
    invoiceNo: 'INV-2024-036',
    type: 'Payment',
    typeColor: 'red',
    method: 'Cash',
    amount: 15000,
    status: 'Success',
    utr: 'CASH-20240505',
  },
  {
    id: 'tx-5',
    date: '28 Apr 2024',
    client: 'Shree Construction',
    invoiceNo: 'INV-2024-032',
    type: 'Payment',
    typeColor: 'green',
    method: 'NEFT / RTGS',
    amount: 120000,
    status: 'Success',
    utr: 'INDBR52024042810021',
  },
  {
    id: 'tx-6',
    date: '22 Apr 2024',
    client: 'Apex Global Logistics',
    invoiceNo: 'INV-2024-029',
    type: 'Payment',
    typeColor: 'green',
    method: 'NEFT / RTGS',
    amount: 86400,
    status: 'Success',
    utr: 'HDFCR52024042299102',
  },
  {
    id: 'tx-7',
    date: '15 Apr 2024',
    client: 'CyberCore Defense Labs',
    invoiceNo: 'INV-2024-025',
    type: 'Payment',
    typeColor: 'green',
    method: 'Corporate Cheque',
    amount: 175000,
    status: 'Processing',
    utr: 'CHQ-981240',
  },
  {
    id: 'tx-8',
    date: '10 Apr 2024',
    client: 'Falcon Cloud Infra',
    invoiceNo: 'INV-2024-021',
    type: 'Payment',
    typeColor: 'green',
    method: 'UPI',
    amount: 52000,
    status: 'Success',
    utr: 'UPI/410294829103',
  },
];

// Monthly bar chart data Jan - Dec
const monthlyIncomeReceipts = [
  { month: 'Jan', invoiced: 3.2, received: 2.2 },
  { month: 'Feb', invoiced: 3.8, received: 2.8 },
  { month: 'Mar', invoiced: 4.5, received: 3.2 },
  { month: 'Apr', invoiced: 5.0, received: 4.0 },
  { month: 'May', invoiced: 7.2, received: 5.2 },
  { month: 'Jun', invoiced: 4.8, received: 3.8 },
  { month: 'Jul', invoiced: 4.2, received: 2.9 },
  { month: 'Aug', invoiced: 5.5, received: 4.7 },
  { month: 'Sep', invoiced: 3.5, received: 2.4 },
  { month: 'Oct', invoiced: 4.6, received: 3.4 },
  { month: 'Nov', invoiced: 4.9, received: 3.6 },
  { month: 'Dec', invoiced: 7.5, received: 5.2 },
];

export default function FinanceReportsPage() {
  // Filters
  const [dateRange, setDateRange] = useState('01 Jan 2024 - 31 Dec 2024');
  const [selectedClient, setSelectedClient] = useState('All Clients');
  const [selectedStatus, setSelectedStatus] = useState('All Status');
  const [selectedMethod, setSelectedMethod] = useState('All Methods');
  const [searchQuery, setSearchQuery] = useState('');

  // Tabs
  const [activeTab, setActiveTab] = useState<
    'transactions' | 'client_summary' | 'invoice_summary' | 'payment_method' | 'monthly_report'
  >('transactions');

  // Copy feedback state
  const [copiedUtr, setCopiedUtr] = useState<string | null>(null);

  const handleCopyUtr = (utr: string) => {
    navigator.clipboard.writeText(utr);
    setCopiedUtr(utr);
    showGlobalToast?.(`Copied ${utr} to clipboard`, 'success');
    setTimeout(() => setCopiedUtr(null), 2000);
  };

  const handleExport = () => {
    showGlobalToast?.('Exporting Finance Report (CSV / PDF)...', 'success');
  };

  const handleResetFilters = () => {
    setSelectedClient('All Clients');
    setSelectedStatus('All Status');
    setSelectedMethod('All Methods');
    setSearchQuery('');
    showGlobalToast?.('Filters reset to defaults', 'info');
  };

  // Filtered transactions
  const filteredTransactions = useMemo(() => {
    return mockTransactions.filter((tx) => {
      if (selectedClient !== 'All Clients' && tx.client !== selectedClient) return false;
      if (selectedStatus !== 'All Status' && tx.status !== selectedStatus) return false;
      if (selectedMethod !== 'All Methods' && tx.method !== selectedMethod) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesClient = tx.client.toLowerCase().includes(q);
        const matchesInvoice = tx.invoiceNo.toLowerCase().includes(q);
        const matchesUtr = tx.utr.toLowerCase().includes(q);
        const matchesMethod = tx.method.toLowerCase().includes(q);
        if (!matchesClient && !matchesInvoice && !matchesUtr && !matchesMethod) return false;
      }
      return true;
    });
  }, [selectedClient, selectedStatus, selectedMethod, searchQuery]);

  return (
    <>
      <Header
        title="Finance Reports"
        subtitle="Overview of revenue, collections, pending payments and client-wise financial reports"
      />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1720px] w-full mx-auto font-sans">
        {/* TOP BAR: TITLE, SUBTITLE & EXPORT BUTTON */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Finance Reports
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              Overview of revenue, collections, pending payments and client-wise financial reports
            </p>
          </div>

          <button
            onClick={handleExport}
            className="inline-flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold shadow-2xs transition-all cursor-pointer hover:border-slate-300"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Export Report</span>
          </button>
        </div>

        {/* 4 KPI METRIC CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* 1. Total Invoiced */}
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-medium text-slate-500 block mb-1">Total Invoiced</span>
                <span className="text-2xl font-bold text-slate-900 tracking-tight">₹24,85,600</span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-lg">
                ₹
              </div>
            </div>
            <div className="flex items-center justify-between mt-4 pt-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                <ArrowUpRight className="w-3.5 h-3.5" />
                +12.5% vs last month
              </span>
              {/* Sparkline wave */}
              <svg className="w-20 h-6 text-emerald-500" viewBox="0 0 80 24" fill="none">
                <path
                  d="M0 18 Q 20 22, 35 14 T 60 12 T 80 4"
                  stroke="#10b981"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          {/* 2. Total Received */}
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-medium text-slate-500 block mb-1">Total Received</span>
                <span className="text-2xl font-bold text-slate-900 tracking-tight">₹18,42,250</span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Clock className="w-5 h-5 text-blue-600" />
              </div>
            </div>
            <div className="flex items-center justify-between mt-4 pt-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                <ArrowUpRight className="w-3.5 h-3.5" />
                +18.3% vs last month
              </span>
              {/* Sparkline wave */}
              <svg className="w-20 h-6 text-blue-600" viewBox="0 0 80 24" fill="none">
                <path
                  d="M0 20 Q 25 18, 45 15 T 65 8 T 80 4"
                  stroke="#2563eb"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          {/* 3. Pending Amount */}
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-medium text-slate-500 block mb-1">Pending Amount</span>
                <span className="text-2xl font-bold text-slate-900 tracking-tight">₹6,43,350</span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Clock className="w-5 h-5 text-amber-500" />
              </div>
            </div>
            <div className="flex items-center justify-between mt-4 pt-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                <ArrowDownRight className="w-3.5 h-3.5 text-emerald-600" />
                -5.2% vs last month
              </span>
              {/* Sparkline wave */}
              <svg className="w-20 h-6 text-amber-500" viewBox="0 0 80 24" fill="none">
                <path
                  d="M0 16 Q 20 18, 40 12 T 60 14 T 80 5"
                  stroke="#f59e0b"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          {/* 4. Active Clients */}
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-medium text-slate-500 block mb-1">Active Clients</span>
                <span className="text-2xl font-bold text-slate-900 tracking-tight">9</span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <Users className="w-5 h-5 text-purple-600" />
              </div>
            </div>
            <div className="flex items-center justify-between mt-4 pt-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                <ArrowUpRight className="w-3.5 h-3.5" />
                +12.5% vs last month
              </span>
              {/* Sparkline wave */}
              <svg className="w-20 h-6 text-purple-600" viewBox="0 0 80 24" fill="none">
                <path
                  d="M0 18 Q 25 20, 50 14 T 70 8 T 80 4"
                  stroke="#9333ea"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* MIDDLE SECTION: INCOME VS RECEIPTS BAR CHART & PAYMENT STATUS DONUT */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* INCOME VS RECEIPTS (8 cols) */}
          <div className="lg:col-span-8 bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs flex flex-col justify-between">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-6">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <FileText className="w-4 h-4 text-blue-600" />
                </div>
                <h2 className="text-base font-bold text-slate-900">Income vs Receipts</h2>
              </div>

              {/* Legend */}
              <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-200"></span>
                  <span>Invoiced</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
                  <span>Received</span>
                </div>
              </div>
            </div>

            {/* Bar Chart Area */}
            <div className="relative pt-2 pb-2">
              {/* Y Axis Grid lines */}
              <div className="space-y-7 relative">
                {['₹8L', '₹6L', '₹4L', '₹2L', '₹0'].map((val, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <span className="text-[11px] font-medium text-slate-400 w-8 text-right">
                      {val}
                    </span>
                    <div className="flex-1 border-b border-slate-100"></div>
                  </div>
                ))}
              </div>

              {/* Bars Overlay */}
              <div className="absolute inset-0 pl-11 pr-2 pb-5 pt-3 flex items-end justify-between gap-1 sm:gap-2">
                {monthlyIncomeReceipts.map((item, idx) => {
                  const maxLakh = 8.5;
                  const invHeight = `${(item.invoiced / maxLakh) * 100}%`;
                  const recHeight = `${(item.received / maxLakh) * 100}%`;

                  return (
                    <div
                      key={idx}
                      className="flex-1 flex flex-col items-center justify-end h-full group"
                    >
                      {/* Tooltip */}
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-4 pointer-events-none bg-slate-900 text-white text-[10px] py-1 px-2 rounded shadow-md z-10 whitespace-nowrap">
                        {item.month}: Invoiced ₹{item.invoiced}L | Received ₹{item.received}L
                      </div>

                      <div className="w-full flex items-end justify-center gap-1 h-[82%]">
                        {/* Invoiced Bar */}
                        <div
                          style={{ height: invHeight }}
                          className="w-2.5 sm:w-3.5 bg-blue-200 rounded-t-sm transition-all hover:bg-blue-300"
                        ></div>
                        {/* Received Bar */}
                        <div
                          style={{ height: recHeight }}
                          className="w-2.5 sm:w-3.5 bg-blue-600 rounded-t-sm transition-all hover:bg-blue-700"
                        ></div>
                      </div>

                      {/* Month Label */}
                      <span className="text-[11px] font-medium text-slate-500 mt-2">
                        {item.month}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* PAYMENT STATUS DONUT (4 cols) */}
          <div className="lg:col-span-4 bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs flex flex-col justify-between">
            {/* Header */}
            <div className="flex items-center gap-2.5 pb-4">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
              </div>
              <h2 className="text-base font-bold text-slate-900">Payment Status</h2>
            </div>

            {/* Donut and Legend */}
            <div className="flex flex-col sm:flex-row lg:flex-row items-center justify-between gap-6 my-auto py-2">
              {/* Donut graphic */}
              <div className="relative w-44 h-44 flex items-center justify-center shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  {/* Background circle */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="transparent"
                    stroke="#f1f5f9"
                    strokeWidth="15"
                  />
                  {/* Green segment (Received 74%) */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="transparent"
                    stroke="#10b981"
                    strokeWidth="15"
                    strokeDasharray="238.76"
                    strokeDashoffset="62"
                    strokeLinecap="round"
                  />
                  {/* Orange segment (Pending 26%) */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="transparent"
                    stroke="#f59e0b"
                    strokeWidth="15"
                    strokeDasharray="50 200"
                    strokeDashoffset="-185"
                  />
                  {/* Red segment (Overdue 8%) */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="transparent"
                    stroke="#ef4444"
                    strokeWidth="15"
                    strokeDasharray="20 220"
                    strokeDashoffset="-235"
                  />
                </svg>

                {/* Center text */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                  <span className="text-xl font-bold text-slate-900 tracking-tight">₹24.85L</span>
                  <span className="text-[11px] text-slate-400 font-medium">Total Invoiced</span>
                </div>
              </div>

              {/* Status List */}
              <div className="w-full space-y-4">
                {/* Received */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                    <div>
                      <span className="text-xs text-slate-500 block font-medium">Received</span>
                      <span className="text-sm font-bold text-slate-900">₹18,42,250</span>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-slate-600">74%</span>
                </div>

                {/* Pending */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                    <div>
                      <span className="text-xs text-slate-500 block font-medium">Pending</span>
                      <span className="text-sm font-bold text-slate-900">₹6,43,350</span>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-slate-600">26%</span>
                </div>

                {/* Overdue */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
                    <div>
                      <span className="text-xs text-slate-500 block font-medium">Overdue</span>
                      <span className="text-sm font-bold text-slate-900">₹1,28,000</span>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-slate-600">8%</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* FILTER BAR */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-2xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            {/* Date Range */}
            <div>
              <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                Date Range
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value)}
                  className="w-full pl-8.5 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {/* Client */}
            <div>
              <label className="text-[11px] font-semibold text-slate-500 block mb-1">Client</label>
              <div className="relative">
                <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <select
                  value={selectedClient}
                  onChange={(e) => setSelectedClient(e.target.value)}
                  className="w-full pl-8.5 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer appearance-none"
                >
                  <option value="All Clients">All Clients</option>
                  <option value="3B Films Limited">3B Films Limited</option>
                  <option value="Zenith Health Solutions">Zenith Health Solutions</option>
                  <option value="Kavya Tech Pvt Ltd">Kavya Tech Pvt Ltd</option>
                  <option value="Indus Industries">Indus Industries</option>
                  <option value="Shree Construction">Shree Construction</option>
                </select>
              </div>
            </div>

            {/* Status */}
            <div>
              <label className="text-[11px] font-semibold text-slate-500 block mb-1">Status</label>
              <div className="relative">
                <FileText className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full pl-8.5 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer appearance-none"
                >
                  <option value="All Status">All Status</option>
                  <option value="Success">Success</option>
                  <option value="Processing">Processing</option>
                  <option value="Failed">Failed</option>
                </select>
              </div>
            </div>

            {/* Payment Method */}
            <div>
              <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                Payment Method
              </label>
              <select
                value={selectedMethod}
                onChange={(e) => setSelectedMethod(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer appearance-none"
              >
                <option value="All Methods">All Methods</option>
                <option value="NEFT / RTGS">NEFT / RTGS</option>
                <option value="Corporate Cheque">Corporate Cheque</option>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
              </select>
            </div>

            {/* Apply Filters */}
            <div>
              <button
                onClick={() =>
                  showGlobalToast?.(
                    `Filters applied: ${selectedClient}, ${selectedStatus}`,
                    'success'
                  )
                }
                className="w-full bg-[#155EEF] hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-xl text-xs shadow-xs transition-all cursor-pointer"
              >
                Apply Filters
              </button>
            </div>

            {/* Reset */}
            <div>
              <button
                onClick={handleResetFilters}
                className="w-full bg-white hover:bg-slate-50 text-slate-700 font-semibold py-2 px-4 rounded-xl text-xs border border-slate-200 transition-all cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        {/* TABS NAVIGATION */}
        <div className="flex items-center gap-6 border-b border-slate-200 text-xs sm:text-sm font-semibold overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveTab('transactions')}
            className={`pb-3.5 inline-flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'transactions'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Transactions</span>
          </button>

          <button
            onClick={() => setActiveTab('client_summary')}
            className={`pb-3.5 inline-flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'client_summary'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Client Summary</span>
          </button>

          <button
            onClick={() => setActiveTab('invoice_summary')}
            className={`pb-3.5 inline-flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'invoice_summary'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Invoice Summary</span>
          </button>

          <button
            onClick={() => setActiveTab('payment_method')}
            className={`pb-3.5 inline-flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'payment_method'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Payment Method</span>
          </button>

          <button
            onClick={() => setActiveTab('monthly_report')}
            className={`pb-3.5 inline-flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'monthly_report'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Monthly Report</span>
          </button>
        </div>

        {/* TAB CONTENTS */}
        {activeTab === 'transactions' && (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs overflow-hidden">
            {/* Table Header Controls */}
            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">All Finance Transactions</h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Showing {filteredTransactions.length} transactions • Total ₹24,85,600
                </p>
              </div>

              {/* Search Bar */}
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search by client, invoice, UTR..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 transition-all"
                />
              </div>
            </div>

            {/* Transactions Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/50 text-[11px] font-semibold text-slate-400 tracking-wider uppercase">
                    <th className="py-3.5 px-5">DATE</th>
                    <th className="py-3.5 px-5">CLIENT</th>
                    <th className="py-3.5 px-5">INVOICE #</th>
                    <th className="py-3.5 px-5">TYPE</th>
                    <th className="py-3.5 px-5">METHOD</th>
                    <th className="py-3.5 px-5">AMOUNT</th>
                    <th className="py-3.5 px-5">STATUS</th>
                    <th className="py-3.5 px-5">UTR / REFERENCE</th>
                    <th className="py-3.5 px-5 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                  {filteredTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Date */}
                      <td className="py-4 px-5 text-slate-600 font-medium whitespace-nowrap">
                        {tx.date}
                      </td>

                      {/* Client */}
                      <td className="py-4 px-5 font-semibold text-slate-900 whitespace-nowrap">
                        {tx.client}
                      </td>

                      {/* Invoice No */}
                      <td className="py-4 px-5 font-medium text-slate-600 whitespace-nowrap">
                        {tx.invoiceNo}
                      </td>

                      {/* Type Badge */}
                      <td className="py-4 px-5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                            tx.typeColor === 'green'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {tx.type}
                        </span>
                      </td>

                      {/* Method Badge */}
                      <td className="py-4 px-5 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700">
                          {tx.method}
                        </span>
                      </td>

                      {/* Amount */}
                      <td className="py-4 px-5 font-bold text-slate-900 whitespace-nowrap">
                        ₹{tx.amount.toLocaleString('en-IN')}
                      </td>

                      {/* Status */}
                      <td className="py-4 px-5 whitespace-nowrap">
                        {tx.status === 'Success' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Success
                          </span>
                        ) : tx.status === 'Processing' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            <Clock className="w-3 h-3 text-amber-600" />
                            Processing
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            <AlertCircle className="w-3 h-3 text-rose-600" />
                            Failed
                          </span>
                        )}
                      </td>

                      {/* UTR / Reference */}
                      <td className="py-4 px-5 whitespace-nowrap">
                        <div className="flex items-center gap-2 font-mono text-[11px] text-slate-600">
                          <span>{tx.utr}</span>
                          <button
                            onClick={() => handleCopyUtr(tx.utr)}
                            className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-600 transition-colors"
                            title="Copy UTR Reference"
                          >
                            {copiedUtr === tx.utr ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <button
                          onClick={() =>
                            showGlobalToast?.(
                              `Viewing options for ${tx.invoiceNo}`,
                              'info'
                            )
                          }
                          className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* OTHER TAB 2: CLIENT SUMMARY */}
        {activeTab === 'client_summary' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-4">
            <h3 className="text-base font-bold text-slate-900">Client-wise Revenue Ledger</h3>
            <p className="text-xs text-slate-500">
              Aggregated invoices, total collections and outstanding amounts by client
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <span className="text-xs text-slate-500 block">3B Films Limited</span>
                <span className="text-lg font-bold text-slate-900">₹93,633</span>
                <span className="text-[11px] text-emerald-600 font-medium block mt-1">
                  100% Cleared (0 Pending)
                </span>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <span className="text-xs text-slate-500 block">Zenith Health Solutions</span>
                <span className="text-lg font-bold text-slate-900">₹28,000</span>
                <span className="text-[11px] text-amber-600 font-medium block mt-1">
                  In Clearing (Corporate Cheque)
                </span>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <span className="text-xs text-slate-500 block">Shree Construction</span>
                <span className="text-lg font-bold text-slate-900">₹1,20,000</span>
                <span className="text-[11px] text-emerald-600 font-medium block mt-1">
                  Cleared via NEFT
                </span>
              </div>
            </div>
          </div>
        )}

        {/* OTHER TAB 3: INVOICE SUMMARY */}
        {activeTab === 'invoice_summary' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-4">
            <h3 className="text-base font-bold text-slate-900">Invoice Reconciliation</h3>
            <p className="text-xs text-slate-500">
              Track status of invoiced receivables against issued tax invoices
            </p>
            <div className="border border-slate-100 rounded-xl overflow-hidden text-xs">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-400 font-semibold uppercase text-[11px]">
                  <tr>
                    <th className="p-3">Invoice No</th>
                    <th className="p-3">Client</th>
                    <th className="p-3">Total Amount</th>
                    <th className="p-3">Paid Amount</th>
                    <th className="p-3">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="p-3 font-medium">NETSEC/26-27/08/03</td>
                    <td className="p-3">3B Films Limited</td>
                    <td className="p-3 font-bold">₹93,633</td>
                    <td className="p-3 text-emerald-600 font-semibold">₹93,633</td>
                    <td className="p-3 text-slate-400">₹0.00</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium">INV-2024-044</td>
                    <td className="p-3">Zenith Health Solutions</td>
                    <td className="p-3 font-bold">₹28,000</td>
                    <td className="p-3 text-amber-600 font-semibold">₹28,000 (Processing)</td>
                    <td className="p-3 text-slate-400">₹0.00</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* OTHER TAB 4: PAYMENT METHOD */}
        {activeTab === 'payment_method' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-4">
            <h3 className="text-base font-bold text-slate-900">Payment Gateway & Channel Distribution</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl border border-slate-200">
                <span className="text-xs text-slate-500 block">NEFT / RTGS</span>
                <span className="text-xl font-bold text-blue-600">₹14,20,033</span>
                <span className="text-[11px] text-slate-400 block mt-1">77% of collections</span>
              </div>
              <div className="p-4 rounded-xl border border-slate-200">
                <span className="text-xs text-slate-500 block">Corporate Cheque</span>
                <span className="text-xl font-bold text-purple-600">₹2,03,000</span>
                <span className="text-[11px] text-slate-400 block mt-1">11% of collections</span>
              </div>
              <div className="p-4 rounded-xl border border-slate-200">
                <span className="text-xs text-slate-500 block">UPI Instant</span>
                <span className="text-xl font-bold text-emerald-600">₹1,54,217</span>
                <span className="text-[11px] text-slate-400 block mt-1">8% of collections</span>
              </div>
              <div className="p-4 rounded-xl border border-slate-200">
                <span className="text-xs text-slate-500 block">Cash Settlements</span>
                <span className="text-xl font-bold text-amber-600">₹65,000</span>
                <span className="text-[11px] text-slate-400 block mt-1">4% of collections</span>
              </div>
            </div>
          </div>
        )}

        {/* OTHER TAB 5: MONTHLY REPORT */}
        {activeTab === 'monthly_report' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-4">
            <h3 className="text-base font-bold text-slate-900">Annual Financial Year Performance</h3>
            <p className="text-xs text-slate-500">
              Monthly breakdown of billings vs actual realization
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              {monthlyIncomeReceipts.map((m, idx) => (
                <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-xs font-bold text-slate-700 block">{m.month} 2024</span>
                  <span className="text-xs text-slate-500 block mt-1">Inv: ₹{m.invoiced}L</span>
                  <span className="text-xs font-semibold text-blue-600 block">Rec: ₹{m.received}L</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </>
  );
}
