'use client';

import React, { useState } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  Building,
  Calendar,
  CreditCard,
  FileText,
  Upload,
  CheckCircle2,
  X,
  Plus,
  ChevronDown,
  Edit2,
  Check,
  Tag,
  DollarSign,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';

interface RecordClientPaymentProps {
  onBack?: () => void;
  onPaymentRecorded?: (payment: any) => void;
}

export default function RecordClientPaymentView({
  onBack,
  onPaymentRecorded,
}: RecordClientPaymentProps) {
  // Form State matching screenshot 1
  const [selectedClient, setSelectedClient] = useState('3B Films Limited');
  const [selectedInvoice, setSelectedInvoice] = useState('NETSEC/26-27/08/03');
  const [paymentDate, setPaymentDate] = useState('2024-05-16');
  const [paymentMethod, setPaymentMethod] = useState('NEFT / RTGS');
  const [transactionRef, setTransactionRef] = useState('INDBR52026081912440');
  const [receivedAmount, setReceivedAmount] = useState('93633');
  const [tdsDeducted, setTdsDeducted] = useState('0');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentNotes, setPaymentNotes] = useState(
    'Payment received for invoice NETSEC/26-27/08/03'
  );
  const [uploadedReceipt, setUploadedReceipt] = useState<{
    name: string;
    size: string;
  } | null>({
    name: 'payment_receipt.pdf',
    size: '2.4 MB',
  });

  // Client & Invoice details
  const clientInfo = {
    name: '3B Films Limited',
    gstin: '24AAAC27769A1Z9',
    invoiceNo: 'NETSEC/26-27/08/03',
    invoiceDate: '03 Aug 2026',
    invoiceAmount: 93633,
    pendingAmount: 93633,
    paidAmount: 0,
    status: 'Active',
  };

  const parsedReceived = parseFloat(receivedAmount) || 0;
  const parsedTds = parseFloat(tdsDeducted) || 0;
  const netAmount = parsedReceived;
  const remainingAmount = Math.max(0, clientInfo.invoiceAmount - (clientInfo.paidAmount + parsedReceived + parsedTds));

  const handleSavePayment = (e?: React.FormEvent, addAnother = false) => {
    if (e) e.preventDefault();
    if (!receivedAmount || parsedReceived <= 0) {
      showGlobalToast?.('Validation Error', 'Please enter a valid received amount.', 'warning');
      return;
    }

    const newRecord = {
      client_name: selectedClient,
      client_gstin: clientInfo.gstin,
      invoice_no: selectedInvoice,
      amount: parsedReceived,
      payment_date: paymentDate,
      payment_method: paymentMethod,
      transaction_ref: transactionRef,
      status: 'Success',
      bank_account: 'IndusInd Bank - 257990287281',
      notes: paymentNotes,
    };

    if (onPaymentRecorded) {
      onPaymentRecorded(newRecord);
    }
    showGlobalToast?.('Payment Recorded', `Payment of ₹${parsedReceived.toLocaleString('en-IN')} recorded successfully!`, 'success');

    if (addAnother) {
      setReceivedAmount('');
      setTransactionRef('');
      setPaymentReference('');
    } else if (onBack) {
      onBack();
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#111B4D] tracking-tight">
            Record Client Payment
          </h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Add a new payment record for client invoice, advance, or other collections
          </p>
        </div>

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-2xs transition-all self-start sm:self-auto cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Payment Records</span>
          </button>
        )}
      </div>

      {/* 2-Column Grid: Form Sections (Col 8) & Live Summary (Col 4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: 3 Step Cards */}
        <div className="lg:col-span-8 space-y-6">
          {/* CARD 1: Client & Invoice Details */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                1
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#111B4D]">Client &amp; Invoice Details</h3>
                <p className="text-[11px] text-slate-400">Select client and invoice to record the payment</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Client Select */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Client <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <div className="w-full flex items-center justify-between px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 shadow-2xs">
                    <div className="flex items-center gap-2 truncate">
                      <span className="w-5 h-5 rounded-md bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-600">
                        3F
                      </span>
                      <span className="truncate">{selectedClient}</span>
                    </div>
                    <div className="flex items-center gap-1 text-slate-400">
                      <X className="w-3.5 h-3.5 hover:text-slate-600 cursor-pointer" />
                      <ChevronDown className="w-4 h-4 ml-1" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Invoice Select */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Invoice <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <div className="w-full flex items-center justify-between px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 shadow-2xs">
                    <div className="flex items-center gap-2 truncate">
                      <FileText className="w-4 h-4 text-slate-400" />
                      <span className="font-mono text-xs">{selectedInvoice}</span>
                    </div>
                    <div className="flex items-center gap-1 text-slate-400">
                      <X className="w-3.5 h-3.5 hover:text-slate-600 cursor-pointer" />
                      <ChevronDown className="w-4 h-4 ml-1" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Client & Invoice Quick Info Strip */}
            <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <p className="font-bold text-slate-800 text-xs truncate">{clientInfo.name}</p>
                <p className="text-[11px] text-slate-400 font-mono mt-0.5">GSTIN: {clientInfo.gstin}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400 font-medium">Invoice Date</p>
                <p className="font-semibold text-slate-800 text-xs mt-0.5">{clientInfo.invoiceDate}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400 font-medium">Invoice Amount</p>
                <p className="font-bold text-slate-900 text-xs mt-0.5">₹{clientInfo.invoiceAmount.toLocaleString('en-IN')}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400 font-medium">Pending Amount</p>
                <p className="font-bold text-red-600 text-xs mt-0.5">₹{clientInfo.pendingAmount.toLocaleString('en-IN')}</p>
              </div>
            </div>
          </div>

          {/* CARD 2: Payment Details */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                2
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#111B4D]">Payment Details</h3>
                <p className="text-[11px] text-slate-400">Enter payment information</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Payment Date */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Payment Date <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:border-blue-500 shadow-2xs"
                  />
                </div>
              </div>

              {/* Payment Method */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Payment Method <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full pl-9 pr-8 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:border-blue-500 appearance-none shadow-2xs"
                  >
                    <option value="NEFT / RTGS">NEFT / RTGS</option>
                    <option value="UPI">UPI</option>
                    <option value="Corporate Cheque">Corporate Cheque</option>
                    <option value="Cash">Cash</option>
                    <option value="IMPS">IMPS</option>
                    <option value="Credit Card">Credit Card</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Transaction ID / UTR */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Transaction ID / UTR <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. INDBR52026081912440"
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 font-mono font-medium focus:outline-none focus:border-blue-500 shadow-2xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Received Amount */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Received Amount (₹) <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">₹</span>
                  <input
                    type="number"
                    value={receivedAmount}
                    onChange={(e) => setReceivedAmount(e.target.value)}
                    placeholder="Enter amount"
                    className="w-full pl-8 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 font-bold focus:outline-none focus:border-blue-500 shadow-2xs"
                  />
                </div>
              </div>

              {/* TDS Deducted */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  TDS Deducted (₹) <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">₹</span>
                  <input
                    type="number"
                    value={tdsDeducted}
                    onChange={(e) => setTdsDeducted(e.target.value)}
                    placeholder="0"
                    className="w-full pl-8 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:border-blue-500 shadow-2xs"
                  />
                </div>
              </div>

              {/* Net Amount (Read-only) */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Net Amount (₹)</label>
                <input
                  type="text"
                  readOnly
                  value={netAmount ? `${netAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '0.00'}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-bold shadow-2xs cursor-not-allowed"
                />
              </div>
            </div>

            {/* Payment Reference */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Payment Reference <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <div className="relative">
                <Tag className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="e.g. Bank reference, Cheque no, etc."
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 shadow-2xs font-medium"
                />
              </div>
            </div>
          </div>

          {/* CARD 3: Notes & Attachments */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                3
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#111B4D]">Notes &amp; Attachments</h3>
                <p className="text-[11px] text-slate-400">Add notes or upload payment receipt (optional)</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
              {/* Payment Notes */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Payment Notes <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <span className="text-[10px] text-slate-400">{paymentNotes.length}/500</span>
                </div>
                <textarea
                  rows={4}
                  maxLength={500}
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  placeholder="Add any internal remarks or notes..."
                  className="w-full p-3 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 shadow-2xs font-medium resize-none"
                />
              </div>

              {/* Upload Receipt */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Upload Receipt <span className="text-slate-400 font-normal">(Optional)</span>
                </label>

                {/* Upload Trigger Area */}
                <div
                  onClick={() =>
                    setUploadedReceipt({
                      name: 'payment_receipt.pdf',
                      size: '2.4 MB',
                    })
                  }
                  className="border-2 border-dashed border-blue-200 bg-blue-50/20 hover:bg-blue-50/40 rounded-xl p-4 text-center cursor-pointer transition-colors"
                >
                  <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-1.5">
                    <Upload className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-semibold text-blue-600">
                    Click to upload <span className="font-normal text-slate-500">or drag and drop</span>
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">PNG, JPG, PDF up to 5MB</p>
                </div>

                {/* Uploaded File Pill */}
                {uploadedReceipt && (
                  <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-slate-50/80 mt-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                        <FileText className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate">{uploadedReceipt.name}</p>
                        <p className="text-[10px] text-slate-400">{uploadedReceipt.size}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUploadedReceipt(null)}
                      className="text-slate-400 hover:text-slate-600 p-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Actions */}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={onBack}
              className="px-5 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleSavePayment(undefined, true)}
                className="px-5 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-xl text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Save &amp; Add Another</span>
              </button>

              <button
                type="button"
                onClick={(e) => handleSavePayment(e, false)}
                className="px-6 py-2.5 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-sm flex items-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Save Payment</span>
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Live Client & Invoice Summary, Payment Summary, Recent Payments */}
        <div className="lg:col-span-4 space-y-6">
          {/* Card 1: Client & Invoice Summary */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Building className="w-4 h-4 text-blue-600" />
                <h3 className="text-xs font-bold text-slate-800">Client &amp; Invoice Summary</h3>
              </div>
              <button
                type="button"
                className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                title="Edit"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Client Pill */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center text-sm shrink-0">
                3
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-slate-900 truncate">{clientInfo.name}</h4>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                    {clientInfo.status}
                  </span>
                </div>
              </div>
            </div>

            {/* Key-Value Breakdown */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium text-xs flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-slate-400" /> GSTIN
                </span>
                <span className="font-mono text-slate-700 text-xs uppercase">{clientInfo.gstin}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium text-xs flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-400" /> Invoice No.
                </span>
                <span className="font-mono text-slate-700 text-xs">{clientInfo.invoiceNo}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium text-xs flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" /> Invoice Date
                </span>
                <span className="font-semibold text-slate-700 text-xs">{clientInfo.invoiceDate}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium text-xs flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-slate-400" /> Invoice Amount
                </span>
                <span className="font-bold text-slate-900 text-xs">₹{clientInfo.invoiceAmount.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium text-xs flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" /> Paid Amount
                </span>
                <span className="font-semibold text-slate-700 text-xs">₹{clientInfo.paidAmount}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium text-xs flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-slate-400" /> Pending Amount
                </span>
                <span className="font-bold text-red-600 text-xs">₹{clientInfo.pendingAmount.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          {/* Card 2: Payment Summary */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <div className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-xs">
                ₹
              </div>
              <h3 className="text-xs font-bold text-slate-800">Payment Summary</h3>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Invoice Amount</span>
                <span className="font-bold text-slate-900">₹{clientInfo.invoiceAmount.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500">Previous Payments</span>
                <span className="font-semibold text-slate-700">₹0</span>
              </div>

              <div className="flex items-center justify-between text-emerald-600 font-bold bg-emerald-50/50 p-2 rounded-lg">
                <span>Current Payment</span>
                <span>₹{parsedReceived.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500">TDS Deducted</span>
                <span className="font-semibold text-slate-700">₹{parsedTds}</span>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Net Received Amount</span>
                <span className="text-sm font-extrabold text-blue-600">
                  ₹{netAmount.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-medium text-slate-500">Remaining Amount</span>
                <span className="text-xs font-bold text-emerald-600">₹{remainingAmount.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          {/* Card 3: Recent Payments for this Invoice */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <Calendar className="w-4 h-4 text-slate-400" />
              <h3 className="text-xs font-bold text-slate-800">Recent Payments for this Invoice</h3>
            </div>

            <div className="py-6 text-center space-y-2">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <FileText className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-slate-700">No previous payments</p>
              <p className="text-[11px] text-slate-400">This is the first payment for this invoice.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
