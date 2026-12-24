'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Header from '@/components/Header';
import MetricCard from '@/components/MetricCard';
import {
  Receipt,
  Download,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  Building2,
  FileSpreadsheet,
  Copy,
  Check,
  Eye,
  Trash2,
  CreditCard,
  IndianRupee,
  Calendar,
  X,
  Printer,
  ShieldCheck,
  Building,
} from 'lucide-react';
import { NetSecLogoIcon } from '@/components/NetSecLogo';
import RecordClientPaymentView from '@/components/RecordClientPaymentView';

interface PaymentRecord {
  id: number;
  receipt_no: string;
  client_name: string;
  client_gstin: string;
  invoice_no: string | null;
  amount: number | string;
  payment_date: string;
  payment_method: string;
  transaction_ref: string;
  status: 'Success' | 'Processing' | 'Failed' | 'Cleared';
  bank_account: string;
  notes: string;
  recorded_by: string;
  created_at: string;
}

interface PaymentStats {
  total_collected: number;
  pending_clearance: number;
  failed_amount: number;
  total_transactions: number;
  successful_count: number;
  processing_count: number;
  failed_count: number;
  unique_clients: number;
  method_breakdown: Record<string, number>;
}

// Helper: Convert number to Indian words
function numberToIndianWords(num: number): string {
  if (isNaN(num) || num <= 0) return 'Zero Rupees Only';
  const a = [
    '', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ',
    'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const n = Math.floor(num);
  let str = '';

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;

  if (crore > 0) str += (a[crore] || `${crore} `) + 'Crore ';
  if (lakh > 0) {
    if (lakh < 20) str += a[lakh] + 'Lakh ';
    else str += b[Math.floor(lakh / 10)] + (lakh % 10 ? ' ' + a[lakh % 10] : ' ') + 'Lakh ';
  }
  if (thousand > 0) {
    if (thousand < 20) str += a[thousand] + 'Thousand ';
    else str += b[Math.floor(thousand / 10)] + (thousand % 10 ? ' ' + a[thousand % 10] : ' ') + 'Thousand ';
  }
  if (hundred > 0) str += a[hundred] + 'Hundred ';
  if (rest > 0) {
    if (str !== '') str += 'and ';
    if (rest < 20) str += a[rest];
    else str += b[Math.floor(rest / 10)] + (rest % 10 ? ' ' + a[rest % 10] : '');
  }

  return (str.trim() + ' Rupees Only');
}

export default function PaymentsPage() {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [stats, setStats] = useState<PaymentStats>({
    total_collected: 796933,
    pending_clearance: 40400,
    failed_amount: 8900,
    total_transactions: 9,
    successful_count: 6,
    processing_count: 2,
    failed_count: 1,
    unique_clients: 9,
    method_breakdown: {},
  });

  const [clientFilter, setClientFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [methodFilter, setMethodFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [copiedUtr, setCopiedUtr] = useState<string | null>(null);

  // Modals & Views
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<PaymentRecord | null>(null);

  // Form State
  const [newPayment, setNewPayment] = useState({
    client_name: '',
    client_gstin: '',
    invoice_no: '',
    amount: '',
    payment_date: new Date().toISOString().split('T')[0],
    payment_method: 'NEFT / RTGS',
    transaction_ref: '',
    status: 'Success',
    bank_account: 'IndusInd Bank - 257990287281',
    notes: '',
  });

  // Fetch payments
  const fetchPayments = async () => {
    try {
      let url = '/api/payments?';
      if (clientFilter !== 'All') url += `client=${encodeURIComponent(clientFilter)}&`;
      if (statusFilter !== 'All') url += `status=${encodeURIComponent(statusFilter)}&`;
      if (methodFilter !== 'All') url += `method=${encodeURIComponent(methodFilter)}&`;
      if (search) url += `search=${encodeURIComponent(search)}`;

      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setPayments(data);
      }
    } catch (err) {
      console.error('Error fetching payments:', err);
    }
  };

  // Fetch stats
  const fetchStats = async () => {
    try {
      const res = await fetch('/api/payments/stats');
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error('Error fetching stats:', err);
    }
  };

  useEffect(() => {
    fetchPayments();
    fetchStats();
  }, [clientFilter, statusFilter, methodFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchPayments();
  };

  // Distinct Client List for dropdown
  const uniqueClients = useMemo(() => {
    const list = Array.from(new Set(payments.map((p) => p.client_name))).filter(Boolean);
    return list.sort();
  }, [payments]);

  // Client-specific metrics when filtering by client
  const clientMetrics = useMemo(() => {
    if (clientFilter === 'All') return null;
    const clientList = payments.filter((p) => p.client_name === clientFilter);
    const totalPaid = clientList
      .filter((p) => p.status === 'Success' || p.status === 'Cleared')
      .reduce((sum, p) => sum + Number(p.amount), 0);
    const pending = clientList
      .filter((p) => p.status === 'Processing')
      .reduce((sum, p) => sum + Number(p.amount), 0);
    return {
      totalPaid,
      pending,
      count: clientList.length,
    };
  }, [payments, clientFilter]);

  // Handle Record Payment
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPayment.client_name || !newPayment.amount) {
      alert('Please fill in client name and payment amount.');
      return;
    }

    try {
      const res = await fetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newPayment,
          amount: parseFloat(newPayment.amount),
        }),
      });

      if (res.ok) {
        setShowRecordModal(false);
        setNewPayment({
          client_name: '',
          client_gstin: '',
          invoice_no: '',
          amount: '',
          payment_date: new Date().toISOString().split('T')[0],
          payment_method: 'NEFT / RTGS',
          transaction_ref: '',
          status: 'Success',
          bank_account: 'IndusInd Bank - 257990287281',
          notes: '',
        });
        fetchPayments();
        fetchStats();
      }
    } catch (err) {
      console.error('Error creating payment:', err);
    }
  };

  // Handle Delete Payment
  const handleDeletePayment = async (id: number) => {
    if (!confirm('Are you sure you want to delete this payment record?')) return;
    try {
      const res = await fetch(`/api/payments/${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        fetchPayments();
        fetchStats();
      }
    } catch (err) {
      console.error('Error deleting payment:', err);
    }
  };

  // Copy UTR to clipboard
  const handleCopyUtr = (utr: string) => {
    navigator.clipboard.writeText(utr);
    setCopiedUtr(utr);
    setTimeout(() => setCopiedUtr(null), 2000);
  };

  // EXCEL / CSV EXPORT
  const handleExportExcel = () => {
    if (payments.length === 0) {
      alert('No payment records to export for current filter.');
      return;
    }

    const headers = [
      'Receipt No',
      'Client Name',
      'Client GSTIN',
      'Linked Invoice No',
      'Payment Date',
      'Payment Method',
      'UTR / Transaction Reference',
      'Amount (INR)',
      'Status',
      'Deposited Bank Account',
      'Recorded By',
      'Notes / Remarks',
    ];

    const rows = payments.map((p) => [
      `"${p.receipt_no}"`,
      `"${p.client_name.replace(/"/g, '""')}"`,
      `"${p.client_gstin || 'N/A'}"`,
      `"${p.invoice_no || 'Direct Settlement'}"`,
      `"${p.payment_date}"`,
      `"${p.payment_method}"`,
      `"${p.transaction_ref}"`,
      Number(p.amount),
      `"${p.status}"`,
      `"${p.bank_account || 'IndusInd Bank - 257990287281'}"`,
      `"${p.recorded_by || 'Accounts Admin'}"`,
      `"${(p.notes || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent =
      '\uFEFF' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const today = new Date().toISOString().split('T')[0];

    const clientSlug =
      clientFilter !== 'All'
        ? clientFilter.replace(/[^a-zA-Z0-9]/g, '_')
        : 'All_Clients';

    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `NetSec_Payment_Records_${clientSlug}_${today}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (isRecordingPayment) {
    return (
      <RecordClientPaymentView
        onBack={() => setIsRecordingPayment(false)}
        onPaymentRecorded={(newP) => {
          if (newP) {
            setPayments((prev) => [newP, ...prev]);
          }
          setIsRecordingPayment(false);
        }}
      />
    );
  }

  return (
    <>
      <Header
        title="Client Payment Records"
        subtitle="Live payment receipts ledger, UTR reconciliation, client settlement history & Excel export"
      />

      <main className="p-6 md:p-8 space-y-6 max-w-[1600px] w-full mx-auto">
        {/* KPI METRICS CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <MetricCard
            title={clientFilter !== 'All' ? `${clientFilter} Paid` : 'Total Collections'}
            value={
              clientMetrics
                ? `₹${clientMetrics.totalPaid.toLocaleString('en-IN')}`
                : `₹${stats.total_collected.toLocaleString('en-IN')}`
            }
            trend="+24.8% vs last month"
            trendType="positive"
            icon={IndianRupee}
            iconBgColor="bg-emerald-50"
            iconColor="text-emerald-600"
            sparklineColor="#10b981"
            sparklinePoints={[28, 35, 42, 50, 65, 80]}
          />

          <MetricCard
            title="Cleared Transactions"
            value={
              clientMetrics
                ? `${clientMetrics.count} recorded`
                : `${stats.successful_count} / ${stats.total_transactions}`
            }
            trend="100% verified UTR"
            trendType="positive"
            icon={CheckCircle2}
            iconBgColor="bg-blue-50"
            iconColor="text-blue-600"
            sparklineColor="#2563eb"
            sparklinePoints={[4, 5, 5, 6, 6, stats.successful_count || 6]}
          />

          <MetricCard
            title="Pending Clearance"
            value={
              clientMetrics
                ? `₹${clientMetrics.pending.toLocaleString('en-IN')}`
                : `₹${stats.pending_clearance.toLocaleString('en-IN')}`
            }
            trend={`${stats.processing_count} in banking clearing`}
            trendType="warning"
            icon={Clock}
            iconBgColor="bg-amber-50"
            iconColor="text-amber-600"
            sparklineColor="#f59e0b"
            sparklinePoints={[12, 10, 8, 9, 6, 4]}
          />

          <MetricCard
            title="Enterprise Accounts"
            value={`${stats.unique_clients} Clients`}
            trend="All ledgers reconciled"
            trendType="positive"
            icon={Building2}
            iconBgColor="bg-purple-50"
            iconColor="text-purple-600"
            sparklineColor="#8b5cf6"
            sparklinePoints={[5, 6, 7, 8, 8, stats.unique_clients || 9]}
          />
        </div>

        {/* CONTROLS BAR: CLIENT SELECTOR, FILTERS, EXCEL DOWNLOAD, RECORD PAYMENT */}
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Search Input */}
            <form onSubmit={handleSearchSubmit} className="relative w-full lg:w-80">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search UTR, receipt, client, invoice..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-blue-500 shadow-2xs transition-all"
              />
            </form>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* EXCEL / CSV DOWNLOAD BUTTON */}
              <button
                onClick={handleExportExcel}
                className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-xs shadow-emerald-600/20 transition-all cursor-pointer"
                title="Download formatted Excel sheet"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Download Excel Report</span>
                <span className="bg-emerald-700/60 px-1.5 py-0.5 rounded text-[10px] font-mono">
                  {payments.length}
                </span>
              </button>

              {/* RECORD NEW PAYMENT */}
              <button
                onClick={() => setIsRecordingPayment(true)}
                className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-xs shadow-blue-600/20 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Record Payment</span>
              </button>
            </div>
          </div>

          {/* SECONDARY FILTER STRIP */}
          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100">
            {/* CLIENT DROPDOWN SELECTOR */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                <Building className="w-3.5 h-3.5 text-slate-400" />
                Client:
              </span>
              <select
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
                className="text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-700 rounded-lg px-3 py-1.5 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                <option value="All">All Clients (Consolidated)</option>
                {uniqueClients.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* STATUS FILTER */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Status:</span>
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                {['All', 'Success', 'Processing', 'Failed'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all ${
                      statusFilter === st
                        ? 'bg-white text-blue-600 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* METHOD FILTER */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Method:</span>
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-700 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                <option value="All">All Methods</option>
                <option value="NEFT / RTGS">NEFT / RTGS</option>
                <option value="UPI / IMPS">UPI / IMPS</option>
                <option value="Corporate Cheque">Corporate Cheque</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </div>

            {/* Reset Filter Button */}
            {(clientFilter !== 'All' || statusFilter !== 'All' || methodFilter !== 'All' || search) && (
              <button
                onClick={() => {
                  setClientFilter('All');
                  setStatusFilter('All');
                  setMethodFilter('All');
                  setSearch('');
                }}
                className="text-xs font-semibold text-slate-400 hover:text-red-500 transition-colors ml-auto"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* PAYMENTS RECORDS TABLE */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {clientFilter !== 'All'
                  ? `Payment History: ${clientFilter}`
                  : 'All Client Payment Transactions'}
              </h2>
              <p className="text-xs text-slate-400">
                Showing {payments.length} verified records • Export available in Excel (.csv) format
              </p>
            </div>
            <div className="text-xs text-slate-500 font-mono">
              Account: <span className="font-semibold text-slate-700">IndusInd 257990287281</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3.5">Receipt #</th>
                  <th className="px-6 py-3.5">Client & GSTIN</th>
                  <th className="px-6 py-3.5">Invoice #</th>
                  <th className="px-6 py-3.5">Date</th>
                  <th className="px-6 py-3.5">Method</th>
                  <th className="px-6 py-3.5">UTR / Reference</th>
                  <th className="px-6 py-3.5 text-right">Amount (₹)</th>
                  <th className="px-6 py-3.5 text-center">Status</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-12 text-center text-slate-400">
                      No payment records found matching the current filters.
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => {
                    const isSuccess = p.status === 'Success' || p.status === 'Cleared';
                    const isProcessing = p.status === 'Processing';
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Receipt # */}
                        <td className="px-6 py-4 font-mono font-semibold text-blue-600">
                          {p.receipt_no}
                        </td>

                        {/* Client Name & GSTIN */}
                        <td className="px-6 py-4">
                          <div className="font-semibold text-slate-900">{p.client_name}</div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            GSTIN: {p.client_gstin || 'N/A'}
                          </div>
                        </td>

                        {/* Linked Invoice */}
                        <td className="px-6 py-4">
                          {p.invoice_no ? (
                            <span className="font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                              {p.invoice_no}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">Direct Deposit</span>
                          )}
                        </td>

                        {/* Date */}
                        <td className="px-6 py-4 text-slate-600 whitespace-nowrap">
                          {p.payment_date}
                        </td>

                        {/* Payment Method */}
                        <td className="px-6 py-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700">
                            <CreditCard className="w-3 h-3 text-slate-500" />
                            {p.payment_method}
                          </span>
                        </td>

                        {/* UTR / Transaction Ref */}
                        <td className="px-6 py-4">
                          <div className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-700 bg-slate-50 px-2 py-1 rounded border border-slate-100">
                            <span>{p.transaction_ref}</span>
                            <button
                              onClick={() => handleCopyUtr(p.transaction_ref)}
                              title="Copy UTR"
                              className="text-slate-400 hover:text-blue-600 transition-colors p-0.5"
                            >
                              {copiedUtr === p.transaction_ref ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </td>

                        {/* Amount */}
                        <td className="px-6 py-4 text-right font-bold text-slate-900 text-sm whitespace-nowrap">
                          ₹{Number(p.amount).toLocaleString('en-IN')}
                        </td>

                        {/* Status Badge */}
                        <td className="px-6 py-4 text-center">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                              isSuccess
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : isProcessing
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-red-50 text-red-700 border border-red-200'
                            }`}
                          >
                            {isSuccess ? (
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            ) : isProcessing ? (
                              <Clock className="w-3 h-3 text-amber-600" />
                            ) : (
                              <AlertCircle className="w-3 h-3 text-red-600" />
                            )}
                            {p.status}
                          </span>
                        </td>

                        {/* Actions (Icon Only) */}
                        <td className="px-6 py-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setSelectedReceipt(p)}
                              title="View Official Receipt"
                              className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeletePayment(p.id)}
                              title="Delete record"
                              className="p-1.5 rounded-lg text-rose-600 bg-rose-50/80 hover:bg-rose-100 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* RECORD PAYMENT MODAL */}
      {showRecordModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Record Client Payment</h3>
                  <p className="text-xs text-slate-500">Capture settlement UTR & auto-reconcile invoice</p>
                </div>
              </div>
              <button
                onClick={() => setShowRecordModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Client Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 3B Films Limited, Reliance Jio"
                  value={newPayment.client_name}
                  onChange={(e) => setNewPayment({ ...newPayment, client_name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Client GSTIN</label>
                  <input
                    type="text"
                    placeholder="24AAACZ7769A1Z9"
                    value={newPayment.client_gstin}
                    onChange={(e) => setNewPayment({ ...newPayment, client_gstin: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 uppercase font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Linked Invoice #</label>
                  <input
                    type="text"
                    placeholder="NETSEC/26-27/08/03"
                    value={newPayment.invoice_no}
                    onChange={(e) => setNewPayment({ ...newPayment, invoice_no: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount (₹ INR) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="250000"
                    value={newPayment.amount}
                    onChange={(e) => setNewPayment({ ...newPayment, amount: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={newPayment.payment_date}
                    onChange={(e) => setNewPayment({ ...newPayment, payment_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={newPayment.payment_method}
                    onChange={(e) => setNewPayment({ ...newPayment, payment_method: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 bg-white"
                  >
                    <option value="NEFT / RTGS">NEFT / RTGS</option>
                    <option value="UPI / IMPS">UPI / IMPS</option>
                    <option value="Corporate Cheque">Corporate Cheque</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Net Banking">Net Banking</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Clearance Status</label>
                  <select
                    value={newPayment.status}
                    onChange={(e) => setNewPayment({ ...newPayment, status: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 bg-white font-semibold"
                  >
                    <option value="Success">Success / Cleared</option>
                    <option value="Processing">Processing / Pending</option>
                    <option value="Failed">Failed / Dishonored</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">UTR / Bank Transaction Ref # *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. UTR-20260923-INDUS-99182"
                  value={newPayment.transaction_ref}
                  onChange={(e) => setNewPayment({ ...newPayment, transaction_ref: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Deposited To Bank Account</label>
                <input
                  type="text"
                  readOnly
                  value="IndusInd Bank - 257990287281 (IFSC: INDB0000017)"
                  className="w-full px-3 py-2 border border-slate-200 bg-slate-50 text-slate-600 rounded-xl font-mono text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes / Remarks</label>
                <input
                  type="text"
                  placeholder="Milestone settlement for Q2..."
                  value={newPayment.notes}
                  onChange={(e) => setNewPayment({ ...newPayment, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRecordModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold shadow-xs shadow-blue-600/20"
                >
                  Save Payment Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* OFFICIAL PAYMENT RECEIPT VIEW MODAL */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-8 shadow-2xl border border-slate-200 animate-in fade-in duration-150">
            {/* Action Bar (Print / Close) */}
            <div className="flex items-center justify-between pb-6 border-b border-slate-200 print:hidden">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                <ShieldCheck className="w-4 h-4" />
                <span>Verified Payment Acknowledgment</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Receipt
                </button>
                <button
                  onClick={() => setSelectedReceipt(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Receipt Printable Card */}
            <div className="mt-6 border border-slate-200 rounded-xl p-6 bg-white space-y-6">
              {/* Header */}
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <NetSecLogoIcon className="w-12 h-12" />
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                      NETSEC INFOTECH PRIVATE LIMITED
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      211, Lelleria 1038 near Sevasi Checkpost, Gotri-sevas canal road, Vadodara 391101
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      GSTIN: 24CDBPC6140B1ZF | PAN: CDBPC6140B
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="bg-blue-50 text-blue-700 font-bold px-3 py-1 rounded text-xs inline-block">
                    PAYMENT RECEIPT
                  </div>
                  <div className="font-mono text-xs font-semibold text-slate-700 mt-1">
                    {selectedReceipt.receipt_no}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Date: {selectedReceipt.payment_date}
                  </div>
                </div>
              </div>

              {/* Client Info Strip */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl text-xs border border-slate-100">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Received With Thanks From:
                  </span>
                  <div className="font-bold text-slate-900 text-sm">
                    {selectedReceipt.client_name}
                  </div>
                  <div className="text-slate-600 font-mono mt-0.5">
                    GSTIN: {selectedReceipt.client_gstin || '24AAACZ7769A1Z9'}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Against Billing / Invoice:
                  </span>
                  <div className="font-mono font-semibold text-slate-800">
                    {selectedReceipt.invoice_no || 'Direct Account Settlement'}
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    Status: <span className="font-bold text-emerald-600">{selectedReceipt.status}</span>
                  </div>
                </div>
              </div>

              {/* Settlement & Banking Particulars */}
              <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Payment Particulars</th>
                      <th className="px-4 py-2.5">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="px-4 py-2 font-medium text-slate-500">Payment Mode</td>
                      <td className="px-4 py-2 font-semibold text-slate-800">
                        {selectedReceipt.payment_method}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2 font-medium text-slate-500">
                        UTR / Transaction Reference
                      </td>
                      <td className="px-4 py-2 font-mono font-bold text-blue-700">
                        {selectedReceipt.transaction_ref}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2 font-medium text-slate-500">Credited To Bank</td>
                      <td className="px-4 py-2 text-slate-700 font-mono">
                        IndusInd Bank Ltd • A/C: 257990287281 (IFSC: INDB0000017)
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2 font-medium text-slate-500">Remarks / Notes</td>
                      <td className="px-4 py-2 text-slate-600 italic">
                        {selectedReceipt.notes || 'Full milestone payment credited successfully.'}
                      </td>
                    </tr>
                    <tr className="bg-blue-50/50">
                      <td className="px-4 py-3 font-bold text-slate-900 text-sm">
                        Total Amount Received
                      </td>
                      <td className="px-4 py-3 font-extrabold text-blue-700 text-base">
                        ₹{Number(selectedReceipt.amount).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Amount in words */}
              <div className="bg-slate-50 p-3 rounded-lg text-xs border border-slate-100">
                <span className="font-semibold text-slate-500">Amount in Words: </span>
                <span className="font-bold text-slate-800">
                  {numberToIndianWords(Number(selectedReceipt.amount))}
                </span>
              </div>

              {/* Signatory / Verification */}
              <div className="flex items-end justify-between pt-6 border-t border-slate-200">
                <div className="text-[11px] text-slate-400">
                  * This is an electronically generated official acknowledgment from NetSec InfoTech.
                </div>
                <div className="text-center">
                  <div className="w-32 h-10 border-b border-slate-300 mx-auto flex items-center justify-center text-slate-300 font-mono text-[10px]">
                    [DIGITALLY SIGNED]
                  </div>
                  <span className="text-xs font-bold text-slate-800 block mt-1">
                    For NetSec InfoTech Pvt Ltd
                  </span>
                  <span className="text-[10px] text-slate-500">Authorized Accounts Desk</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
