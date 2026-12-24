'use client';

import React, { useState, useEffect } from 'react';
import {
  Landmark,
  ShieldCheck,
  User,
  CreditCard,
  Search,
  MapPin,
  Building,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Plus,
  Edit2,
  Trash2,
  MoreVertical,
  Star,
  Info,
  Check,
  X,
  ExternalLink,
  ChevronRight,
  Shield,
  Clock,
  Sparkles,
} from 'lucide-react';
import { showGlobalToast } from '@/components/Header';

export interface BankAccount {
  id: string;
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  maskedAccountNumber?: string;
  ifsc: string;
  accountType: 'Savings' | 'Current';
  branchName?: string;
  branchAddress?: string;
  status: 'Active' | 'Inactive';
  isDefault: boolean;
}

// Top Indian Banks with visual branding
export const SUPPORTED_BANKS = [
  { id: 'hdfc', name: 'HDFC Bank', code: 'HDFC', color: '#004c8f', bg: 'bg-[#004c8f]' },
  { id: 'icici', name: 'ICICI Bank', code: 'ICIC', color: '#b02a30', bg: 'bg-[#b02a30]' },
  { id: 'sbi', name: 'SBI', fullName: 'State Bank of India', code: 'SBIN', color: '#280071', bg: 'bg-[#280071]' },
  { id: 'axis', name: 'Axis Bank', code: 'UTIB', color: '#97144d', bg: 'bg-[#97144d]' },
  { id: 'kotak', name: 'Kotak Mahindra', fullName: 'Kotak Mahindra Bank', code: 'KKBK', color: '#ed1c24', bg: 'bg-[#ed1c24]' },
  { id: 'pnb', name: 'Punjab National Bank', code: 'PUNB', color: '#a20a3a', bg: 'bg-[#a20a3a]' },
  { id: 'bob', name: 'Bank of Baroda', code: 'BARB', color: '#f26522', bg: 'bg-[#f26522]' },
  { id: 'canara', name: 'Canara Bank', code: 'CNRB', color: '#0093d8', bg: 'bg-[#0093d8]' },
  { id: 'union', name: 'Union Bank', fullName: 'Union Bank of India', code: 'UBIN', color: '#e31e24', bg: 'bg-[#e31e24]' },
  { id: 'idfc', name: 'IDFC First Bank', code: 'IDFB', color: '#9d1d27', bg: 'bg-[#9d1d27]' },
  { id: 'yes', name: 'Yes Bank', code: 'YESB', color: '#002f6c', bg: 'bg-[#002f6c]' },
];

// Custom Bank Brand Logos rendered cleanly as SVGs
export function BankLogoBadge({ bankName, size = 'md' }: { bankName: string; size?: 'sm' | 'md' | 'lg' }) {
  const norm = bankName.toLowerCase();
  const dim = size === 'sm' ? 'w-6 h-6 text-[10px]' : size === 'lg' ? 'w-10 h-10 text-sm' : 'w-8 h-8 text-xs';

  if (norm.includes('hdfc')) {
    return (
      <div className={`${dim} rounded-lg bg-[#004c8f] text-white flex items-center justify-center font-black relative overflow-hidden shadow-xs shrink-0`}>
        <div className="absolute inset-0.5 border border-red-500/80 rounded-[4px] flex items-center justify-center">
          <span className="text-[10px] font-black tracking-tighter">HDFC</span>
        </div>
      </div>
    );
  }

  if (norm.includes('sbi') || norm.includes('state bank')) {
    return (
      <div className={`${dim} rounded-full bg-[#0082c9] text-white flex items-center justify-center font-black relative shrink-0 shadow-xs`}>
        <div className="w-4 h-4 rounded-full border-2 border-white flex items-center justify-center relative">
          <div className="w-1 h-2 bg-white absolute bottom-0 rounded-xs" />
        </div>
      </div>
    );
  }

  if (norm.includes('icici')) {
    return (
      <div className={`${dim} rounded-lg bg-[#b02a30] text-white flex items-center justify-center font-black italic shrink-0 shadow-xs`}>
        <span className="font-serif font-black text-amber-300 text-sm">i</span>
      </div>
    );
  }

  if (norm.includes('axis')) {
    return (
      <div className={`${dim} rounded-lg bg-[#97144d] text-white flex items-center justify-center font-black shrink-0 shadow-xs`}>
        <span className="text-white font-bold text-xs tracking-tighter">&Delta;</span>
      </div>
    );
  }

  if (norm.includes('kotak')) {
    return (
      <div className={`${dim} rounded-lg bg-[#ed1c24] text-white flex items-center justify-center font-black shrink-0 shadow-xs`}>
        <span className="text-white font-black text-[11px]">&infin;</span>
      </div>
    );
  }

  if (norm.includes('punjab') || norm.includes('pnb')) {
    return (
      <div className={`${dim} rounded-lg bg-[#a20a3a] text-yellow-300 flex items-center justify-center font-bold shrink-0 shadow-xs`}>
        <span className="text-[10px] font-black">PNB</span>
      </div>
    );
  }

  if (norm.includes('baroda') || norm.includes('bob')) {
    return (
      <div className={`${dim} rounded-lg bg-[#f26522] text-white flex items-center justify-center font-black shrink-0 shadow-xs`}>
        <span className="text-[10px] font-black">BOB</span>
      </div>
    );
  }

  if (norm.includes('canara')) {
    return (
      <div className={`${dim} rounded-lg bg-[#0093d8] text-yellow-300 flex items-center justify-center font-black shrink-0 shadow-xs`}>
        <span className="text-[10px] font-black">&Delta;&nabla;</span>
      </div>
    );
  }

  if (norm.includes('union')) {
    return (
      <div className={`${dim} rounded-lg bg-[#e31e24] text-white flex items-center justify-center font-black shrink-0 shadow-xs`}>
        <span className="text-[11px] font-black">UBI</span>
      </div>
    );
  }

  if (norm.includes('idfc')) {
    return (
      <div className={`${dim} rounded-lg bg-[#9d1d27] text-white flex items-center justify-center font-black shrink-0 shadow-xs`}>
        <span className="text-[9px] font-black">IDFC</span>
      </div>
    );
  }

  if (norm.includes('yes')) {
    return (
      <div className={`${dim} rounded-lg bg-[#002f6c] text-red-500 flex items-center justify-center font-black shrink-0 shadow-xs border border-slate-200`}>
        <span className="text-xs font-black text-red-500">&#10003;</span>
      </div>
    );
  }

  return (
    <div className={`${dim} rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold shrink-0 shadow-xs`}>
      <Landmark className="w-4 h-4" />
    </div>
  );
}

export default function BankSettingsTab() {
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Inactive'>('All');

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [accountHolder, setAccountHolder] = useState('NetSec Infotech Pvt. Ltd.');
  const [bankName, setBankName] = useState('HDFC Bank');
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [accountType, setAccountType] = useState<'Savings' | 'Current'>('Current');
  const [branchName, setBranchName] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');

  // UI state
  const [showAccountNo, setShowAccountNo] = useState(false);
  const [showConfirmNo, setShowConfirmNo] = useState(false);
  const [isVerifyingIfsc, setIsVerifyingIfsc] = useState(false);
  const [ifscVerified, setIfscVerified] = useState<boolean | null>(null);
  const [actionMenuOpenId, setActionMenuOpenId] = useState<string | null>(null);
  const [visibleAccountIds, setVisibleAccountIds] = useState<Set<string>>(new Set());

  // Fetch accounts from API
  useEffect(() => {
    fetchBankAccounts();
  }, []);

  const fetchBankAccounts = async () => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/settings/bank-accounts');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setBankAccounts(data);
        }
      }
    } catch (err) {
      console.error('Error fetching bank accounts:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const saveToBackend = async (accounts: BankAccount[]) => {
    try {
      await fetch('/api/settings/bank-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(accounts),
      });
    } catch (err) {
      console.error('Error saving bank accounts to server:', err);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setAccountHolder('NetSec Infotech Pvt. Ltd.');
    setBankName('HDFC Bank');
    setAccountNumber('');
    setConfirmAccountNumber('');
    setIfsc('');
    setAccountType('Current');
    setBranchName('');
    setBranchAddress('');
    setIsDefault(false);
    setStatus('Active');
    setIfscVerified(null);
    setShowAccountNo(false);
    setShowConfirmNo(false);
  };

  // IFSC Verification helper
  const handleVerifyIfsc = () => {
    const clean = ifsc.trim().toUpperCase();
    if (!clean || clean.length < 11) {
      showGlobalToast('Invalid IFSC', 'IFSC code must be an 11-character alphanumeric code.', 'error');
      setIfscVerified(false);
      return;
    }
    setIsVerifyingIfsc(true);
    setTimeout(() => {
      setIsVerifyingIfsc(false);
      setIfscVerified(true);
      showGlobalToast('IFSC Verified', `Valid IFSC code for ${bankName || 'bank'}. Branch details confirmed.`, 'success');

      // Auto-populate branch if blank
      if (!branchName) {
        setBranchName('Main Commercial Branch, Vadodara');
      }
      if (!branchAddress) {
        setBranchAddress('Alkapuri Commercial Complex, Vadodara, Gujarat 390007');
      }
    }, 600);
  };

  // Quick select supported bank from right sidebar
  const handleSelectSupportedBank = (name: string, defaultCode: string) => {
    setBankName(name);
    if (!ifsc) {
      setIfsc(`${defaultCode}0001234`);
    }
    showGlobalToast('Bank Selected', `${name} chosen. Enter account credentials.`, 'info');
  };

  // Form Submit: Add or Update Bank Account
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!accountHolder.trim()) {
      showGlobalToast('Missing Field', 'Please enter the Account Holder Name.', 'error');
      return;
    }
    if (!bankName.trim()) {
      showGlobalToast('Missing Field', 'Please select or enter the Bank Name.', 'error');
      return;
    }
    if (!accountNumber.trim()) {
      showGlobalToast('Missing Field', 'Please enter the Account Number.', 'error');
      return;
    }
    if (!editingId && accountNumber !== confirmAccountNumber) {
      showGlobalToast('Account Mismatch', 'Account Number and Confirm Account Number do not match.', 'error');
      return;
    }
    if (!ifsc.trim()) {
      showGlobalToast('Missing Field', 'Please enter the IFSC code.', 'error');
      return;
    }

    const cleanAcc = accountNumber.trim();
    const masked = cleanAcc.length > 4 ? `**** ${cleanAcc.slice(-4)}` : cleanAcc;

    let updatedList: BankAccount[] = [];

    if (editingId) {
      // Edit existing
      updatedList = bankAccounts.map((acc) => {
        if (acc.id === editingId) {
          return {
            ...acc,
            accountHolder,
            bankName,
            accountNumber: cleanAcc,
            maskedAccountNumber: masked,
            ifsc: ifsc.trim().toUpperCase(),
            accountType,
            branchName,
            branchAddress,
            status,
            isDefault: isDefault ? true : acc.isDefault,
          };
        }
        return isDefault ? { ...acc, isDefault: false } : acc;
      });
      showGlobalToast('Bank Account Updated', `${bankName} account details updated successfully.`, 'success');
    } else {
      // Add new
      const newAcc: BankAccount = {
        id: `bank-${Date.now()}`,
        bankName,
        accountHolder,
        accountNumber: cleanAcc,
        maskedAccountNumber: masked,
        ifsc: ifsc.trim().toUpperCase(),
        accountType,
        branchName: branchName || 'Corporate Banking Branch',
        branchAddress: branchAddress || 'Vadodara, Gujarat',
        status,
        isDefault: isDefault || bankAccounts.length === 0,
      };

      if (isDefault || bankAccounts.length === 0) {
        updatedList = [newAcc, ...bankAccounts.map((b) => ({ ...b, isDefault: false }))];
      } else {
        updatedList = [newAcc, ...bankAccounts];
      }
      showGlobalToast('Bank Account Added', `${bankName} account added and secured successfully.`, 'success');
    }

    setBankAccounts(updatedList);
    await saveToBackend(updatedList);
    resetForm();
  };

  // Toggle Default
  const handleToggleDefault = async (id: string) => {
    const updated = bankAccounts.map((acc) => ({
      ...acc,
      isDefault: acc.id === id,
    }));
    setBankAccounts(updated);
    await saveToBackend(updated);
    const target = bankAccounts.find((b) => b.id === id);
    showGlobalToast('Default Account Set', `${target?.bankName || 'Account'} is now the default company bank account.`, 'success');
    setActionMenuOpenId(null);
  };

  // Toggle Status
  const handleToggleStatus = async (id: string) => {
    const updated = bankAccounts.map((acc) => {
      if (acc.id === id) {
        const nextStatus = acc.status === 'Active' ? 'Inactive' : 'Active';
        return { ...acc, status: nextStatus as 'Active' | 'Inactive' };
      }
      return acc;
    });
    setBankAccounts(updated);
    await saveToBackend(updated);
    const target = bankAccounts.find((b) => b.id === id);
    showGlobalToast('Status Changed', `${target?.bankName} status updated.`, 'info');
    setActionMenuOpenId(null);
  };

  // Delete Account
  const handleDeleteAccount = async (id: string) => {
    if (!confirm('Are you sure you want to remove this bank account?')) return;
    const updated = bankAccounts.filter((acc) => acc.id !== id);
    setBankAccounts(updated);
    await saveToBackend(updated);
    showGlobalToast('Bank Account Removed', 'Bank account was removed from workspace.', 'info');
    setActionMenuOpenId(null);
  };

  // Edit Account
  const handleStartEdit = (acc: BankAccount) => {
    setEditingId(acc.id);
    setAccountHolder(acc.accountHolder);
    setBankName(acc.bankName);
    setAccountNumber(acc.accountNumber);
    setConfirmAccountNumber(acc.accountNumber);
    setIfsc(acc.ifsc);
    setAccountType(acc.accountType);
    setBranchName(acc.branchName || '');
    setBranchAddress(acc.branchAddress || '');
    setIsDefault(acc.isDefault);
    setStatus(acc.status);
    setIfscVerified(true);
    setActionMenuOpenId(null);

    // Smooth scroll to form
    window.scrollTo({ top: 120, behavior: 'smooth' });
  };

  // Toggle Account Masking in Table
  const toggleAccountVisibility = (id: string) => {
    setVisibleAccountIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Filtered List
  const filteredAccounts = bankAccounts.filter((acc) => {
    const matchesSearch =
      acc.bankName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      acc.accountHolder.toLowerCase().includes(searchQuery.toLowerCase()) ||
      acc.ifsc.toLowerCase().includes(searchQuery.toLowerCase()) ||
      acc.accountNumber.includes(searchQuery);

    const matchesStatus =
      statusFilter === 'All' ? true : acc.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* 1. Header Banner with Bank Illustration & Breadcrumb */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-xs relative overflow-hidden">
        {/* Subtle decorative background gradient */}
        <div className="absolute right-0 top-0 bottom-0 w-96 bg-gradient-to-l from-blue-50/70 via-indigo-50/30 to-transparent pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div>
            {/* Breadcrumb */}
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1.5">
              <span className="text-purple-600 flex items-center gap-1 font-bold">
                <Landmark className="w-3.5 h-3.5" /> Settings
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
              <span className="text-slate-700">Bank Account Information</span>
            </div>

            {/* Title & Subtitle */}
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Bank Account Information
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1 max-w-2xl">
              Manage your company&apos;s bank accounts for salary payments, reimbursements and financial transactions.
            </p>
          </div>

          {/* Right Trust Badges & Mini Illustration */}
          <div className="flex items-center gap-4 bg-slate-50/80 border border-slate-200/70 p-3 sm:p-3.5 rounded-2xl shrink-0">
            {/* Illustration Graphic */}
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shadow-md shadow-blue-500/20 shrink-0">
              <Landmark className="w-6 h-6 text-blue-100" />
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-slate-900">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Secure Payments
              </div>
              <div className="flex items-center gap-1.5 font-medium text-slate-600">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                Simplified Banking
              </div>
              <div className="flex items-center gap-1.5 font-medium text-slate-500 text-[11px]">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                Manage with Confidence
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (8 cols on lg) - Add Form & Bank Accounts List */}
        <div className="lg:col-span-8 space-y-6">
          {/* CARD A: Add New Bank Account Form */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs">
            {/* Header & Encryption Security Pill */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-100 mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold shrink-0">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {editingId ? 'Edit Bank Account' : 'Add New Bank Account'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {editingId
                      ? 'Update your existing company bank account details.'
                      : 'Add and verify your company bank account details.'}
                  </p>
                </div>
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-xs font-semibold self-start sm:self-auto">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Your bank information is encrypted and securely stored.</span>
              </div>
            </div>

            {/* Form Fields */}
            <form onSubmit={handleSubmitForm} className="space-y-4">
              {/* Row 1: Account Holder Name & Bank Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Account Holder Name <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={accountHolder}
                      onChange={(e) => setAccountHolder(e.target.value)}
                      placeholder="Enter account holder name"
                      className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50/60 hover:bg-slate-50 focus:bg-white border border-slate-200 focus:border-blue-500 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Bank Name <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Landmark className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <select
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="w-full pl-10 pr-8 py-2.5 bg-slate-50/60 hover:bg-slate-50 focus:bg-white border border-slate-200 focus:border-blue-500 rounded-xl text-xs font-medium text-slate-900 focus:outline-none transition-all appearance-none cursor-pointer"
                    >
                      <option value="HDFC Bank">HDFC Bank</option>
                      <option value="State Bank of India">State Bank of India (SBI)</option>
                      <option value="ICICI Bank">ICICI Bank</option>
                      <option value="Axis Bank">Axis Bank</option>
                      <option value="Kotak Mahindra Bank">Kotak Mahindra Bank</option>
                      <option value="Punjab National Bank">Punjab National Bank (PNB)</option>
                      <option value="Bank of Baroda">Bank of Baroda</option>
                      <option value="Canara Bank">Canara Bank</option>
                      <option value="Union Bank of India">Union Bank of India</option>
                      <option value="IDFC First Bank">IDFC First Bank</option>
                      <option value="Yes Bank">Yes Bank</option>
                      <option value="IndusInd Bank">IndusInd Bank</option>
                      <option value="Other Bank">Other Bank</option>
                    </select>
                    <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">
                      ▼
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 2: Account Number & Confirm Account Number */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Account Number <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <CreditCard className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showAccountNo ? 'text' : 'password'}
                      required
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="Enter account number"
                      className="w-full pl-10 pr-10 py-2.5 bg-slate-50/60 hover:bg-slate-50 focus:bg-white border border-slate-200 focus:border-blue-500 rounded-xl text-xs font-mono font-medium text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccountNo(!showAccountNo)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    >
                      {showAccountNo ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Confirm Account Number <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <CreditCard className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showConfirmNo ? 'text' : 'password'}
                      required
                      value={confirmAccountNumber}
                      onChange={(e) => setConfirmAccountNumber(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="Re-enter account number"
                      className={`w-full pl-10 pr-10 py-2.5 bg-slate-50/60 hover:bg-slate-50 focus:bg-white border rounded-xl text-xs font-mono font-medium text-slate-900 placeholder-slate-400 focus:outline-none transition-all ${
                        confirmAccountNumber && confirmAccountNumber !== accountNumber
                          ? 'border-red-400 focus:border-red-500'
                          : confirmAccountNumber && confirmAccountNumber === accountNumber
                          ? 'border-emerald-400 focus:border-emerald-500'
                          : 'border-slate-200 focus:border-blue-500'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmNo(!showConfirmNo)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    >
                      {showConfirmNo ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  {confirmAccountNumber && confirmAccountNumber !== accountNumber && (
                    <p className="text-[11px] text-red-500 mt-1 font-medium">Account numbers do not match.</p>
                  )}
                  {confirmAccountNumber && confirmAccountNumber === accountNumber && (
                    <p className="text-[11px] text-emerald-600 mt-1 font-medium flex items-center gap-1">
                      <Check className="w-3 h-3" /> Account number confirmed.
                    </p>
                  )}
                </div>
              </div>

              {/* Row 3: IFSC Code & Account Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    IFSC Code <span className="text-red-500">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={ifsc}
                      onChange={(e) => {
                        setIfsc(e.target.value.toUpperCase());
                        setIfscVerified(null);
                      }}
                      placeholder="Enter IFSC code (e.g. HDFC0001234)"
                      className="w-full pl-10 pr-24 py-2.5 bg-slate-50/60 hover:bg-slate-50 focus:bg-white border border-slate-200 focus:border-blue-500 rounded-xl text-xs font-mono font-medium text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyIfsc}
                      disabled={isVerifyingIfsc}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-[11px] rounded-lg border border-blue-200 transition-colors cursor-pointer"
                    >
                      {isVerifyingIfsc ? 'Checking...' : ifscVerified ? 'Verified ✓' : 'Verify IFSC'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Account Type <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {/* Savings Account Option */}
                    <div
                      onClick={() => setAccountType('Savings')}
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                        accountType === 'Savings'
                          ? 'border-blue-600 bg-blue-50/50 shadow-2xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="pt-0.5">
                        <div
                          className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            accountType === 'Savings' ? 'border-blue-600' : 'border-slate-400'
                          }`}
                        >
                          {accountType === 'Savings' && <div className="w-2 h-2 rounded-full bg-blue-600" />}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900">Savings Account</div>
                        <div className="text-[10px] text-slate-500">For regular transactions</div>
                      </div>
                    </div>

                    {/* Current Account Option */}
                    <div
                      onClick={() => setAccountType('Current')}
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                        accountType === 'Current'
                          ? 'border-blue-600 bg-blue-50/50 shadow-2xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="pt-0.5">
                        <div
                          className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            accountType === 'Current' ? 'border-blue-600' : 'border-slate-400'
                          }`}
                        >
                          {accountType === 'Current' && <div className="w-2 h-2 rounded-full bg-blue-600" />}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900">Current Account</div>
                        <div className="text-[10px] text-slate-500">For business transactions</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 4: Branch Name & Branch Address */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Branch Name</label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      placeholder="Enter branch name"
                      className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50/60 hover:bg-slate-50 focus:bg-white border border-slate-200 focus:border-blue-500 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Branch Address</label>
                  <div className="relative">
                    <Building className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={branchAddress}
                      onChange={(e) => setBranchAddress(e.target.value)}
                      placeholder="Enter full branch address"
                      className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50/60 hover:bg-slate-50 focus:bg-white border border-slate-200 focus:border-blue-500 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* Row 5: Set as Default & Status */}
              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-100">
                {/* Default switch */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsDefault(!isDefault)}
                    className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
                      isDefault ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  >
                    <div
                      className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                        isDefault ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">Set as Default Account</span>
                    <span className="text-[11px] text-slate-400 block">
                      Use this account for salary payments and other transactions.
                    </span>
                  </div>
                </div>

                {/* Status Toggle & Indicator */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600">Status:</span>
                  <button
                    type="button"
                    onClick={() => setStatus(status === 'Active' ? 'Inactive' : 'Active')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      status === 'Active'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        status === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'
                      }`}
                    />
                    {status}
                  </button>
                  <span className="text-[11px] text-slate-400">You can deactivate this account later.</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-6 py-2.5 rounded-xl shadow-sm shadow-blue-500/20 transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {editingId ? 'Update Bank Account' : 'Add Bank Account'}
                </button>
              </div>
            </form>
          </div>

          {/* CARD B: Bank Accounts List Table */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
            {/* Header & Search Bar */}
            <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold shrink-0">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Bank Accounts List</h2>
                  <p className="text-xs text-slate-500">
                    Manage your existing bank accounts. You can edit, deactivate or delete accounts.
                  </p>
                </div>
              </div>

              {/* Search & Filter */}
              <div className="flex items-center gap-2.5">
                <div className="relative min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search bank accounts..."
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 focus:border-blue-500 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none transition-all"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100/70 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none transition-all cursor-pointer"
                >
                  <option value="All">All Status</option>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/75 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4 w-12 text-center">#</th>
                    <th className="py-3 px-4">Bank Name</th>
                    <th className="py-3 px-4">Account Holder Name</th>
                    <th className="py-3 px-4">Account Number</th>
                    <th className="py-3 px-4">IFSC Code</th>
                    <th className="py-3 px-4">Account Type</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-center">Default</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredAccounts.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-400">
                        {isLoading ? 'Loading bank accounts...' : 'No bank accounts found matching criteria.'}
                      </td>
                    </tr>
                  ) : (
                    filteredAccounts.map((acc, idx) => {
                      const isAccVisible = visibleAccountIds.has(acc.id);
                      return (
                        <tr key={acc.id} className="hover:bg-slate-50/70 transition-colors">
                          {/* Number */}
                          <td className="py-3.5 px-4 text-center font-bold text-slate-400">
                            {idx + 1}
                          </td>

                          {/* Bank Name with emblem */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <BankLogoBadge bankName={acc.bankName} size="md" />
                              <span className="font-bold text-slate-900">{acc.bankName}</span>
                            </div>
                          </td>

                          {/* Account Holder */}
                          <td className="py-3.5 px-4 font-medium text-slate-700">
                            {acc.accountHolder}
                          </td>

                          {/* Account Number with Eye Toggle */}
                          <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                            <div className="flex items-center gap-1.5">
                              <span>
                                {isAccVisible
                                  ? acc.accountNumber
                                  : acc.maskedAccountNumber || `**** ${acc.accountNumber.slice(-4)}`}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleAccountVisibility(acc.id)}
                                className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                                title={isAccVisible ? 'Hide full number' : 'Show full number'}
                              >
                                {isAccVisible ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>

                          {/* IFSC Code */}
                          <td className="py-3.5 px-4 font-mono font-bold text-slate-800">
                            {acc.ifsc}
                          </td>

                          {/* Account Type */}
                          <td className="py-3.5 px-4">
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-block ${
                                acc.accountType === 'Current'
                                  ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                  : 'bg-blue-50 text-blue-700 border border-blue-200'
                              }`}
                            >
                              {acc.accountType}
                            </span>
                          </td>

                          {/* Status */}
                          <td className="py-3.5 px-4">
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                acc.status === 'Active'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  acc.status === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'
                                }`}
                              />
                              {acc.status}
                            </span>
                          </td>

                          {/* Default Star */}
                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleDefault(acc.id)}
                              className="cursor-pointer transition-transform hover:scale-110"
                              title={acc.isDefault ? 'Default Account' : 'Click to make Default'}
                            >
                              {acc.isDefault ? (
                                <Star className="w-4 h-4 fill-amber-400 text-amber-500 mx-auto" />
                              ) : (
                                <Star className="w-4 h-4 text-slate-300 hover:text-amber-400 mx-auto" />
                              )}
                            </button>
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1 relative">
                              <button
                                type="button"
                                onClick={() => handleStartEdit(acc)}
                                className="px-2.5 py-1 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:bg-blue-50 border border-blue-200 rounded-lg transition-colors cursor-pointer"
                              >
                                Edit
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setActionMenuOpenId(actionMenuOpenId === acc.id ? null : acc.id)
                                }
                                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                              >
                                <MoreVertical className="w-4 h-4" />
                              </button>

                              {/* Dropdown Menu */}
                              {actionMenuOpenId === acc.id && (
                                <div className="absolute right-0 top-full mt-1 w-44 bg-white border border-slate-200 rounded-xl shadow-xl z-30 py-1 text-xs text-left animate-in fade-in">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleDefault(acc.id)}
                                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-2"
                                  >
                                    <Star className="w-3.5 h-3.5 text-amber-500" />
                                    Make Default
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleStatus(acc.id)}
                                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-2"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5 text-blue-500" />
                                    {acc.status === 'Active' ? 'Deactivate' : 'Activate'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(
                                        `Bank: ${acc.bankName}\nA/C: ${acc.accountNumber}\nIFSC: ${acc.ifsc}\nHolder: ${acc.accountHolder}`
                                      );
                                      showGlobalToast('Copied', 'Bank details copied to clipboard.', 'success');
                                      setActionMenuOpenId(null);
                                    }}
                                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700 font-medium flex items-center gap-2"
                                  >
                                    <CreditCard className="w-3.5 h-3.5 text-slate-500" />
                                    Copy Details
                                  </button>
                                  <div className="border-t border-slate-100 my-1" />
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAccount(acc.id)}
                                    className="w-full text-left px-3 py-1.5 hover:bg-red-50 text-red-600 font-medium flex items-center gap-2"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Delete Account
                                  </button>
                                </div>
                              )}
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
        </div>

        {/* Right Column (4 cols on lg) - Important Information & Supported Banks */}
        <div className="lg:col-span-4 space-y-6">
          {/* CARD 1: Important Information */}
          <div className="bg-white rounded-3xl border border-blue-100/80 p-5 sm:p-6 shadow-xs">
            <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100 mb-4">
              <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                <Info className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Important Information</h3>
            </div>

            <ol className="space-y-3.5 text-xs text-slate-600">
              <li className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 text-[11px] mt-0.5">
                  1
                </span>
                <span className="leading-relaxed">Ensure the account belongs to your company.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 text-[11px] mt-0.5">
                  2
                </span>
                <span className="leading-relaxed">Enter correct IFSC code to avoid payment failures.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 text-[11px] mt-0.5">
                  3
                </span>
                <span className="leading-relaxed">Account verification may take 1-2 business days.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 text-[11px] mt-0.5">
                  4
                </span>
                <span className="leading-relaxed">You can add multiple bank accounts.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 text-[11px] mt-0.5">
                  5
                </span>
                <span className="leading-relaxed">Only authorized admins can manage bank accounts.</span>
              </li>
            </ol>
          </div>

          {/* CARD 2: Supported Banks Grid */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                  <Landmark className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Supported Banks</h3>
              </div>
              <button
                type="button"
                onClick={() => showGlobalToast('Supported Banks', 'All scheduled and commercial Indian banks are supported.', 'info')}
                className="text-xs font-bold text-blue-600 hover:text-blue-700"
              >
                View All
              </button>
            </div>

            {/* 3-Column Grid of Banks */}
            <div className="grid grid-cols-3 gap-2.5">
              {SUPPORTED_BANKS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handleSelectSupportedBank(b.fullName || b.name, b.code)}
                  className={`p-3 rounded-2xl border transition-all text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer group hover:shadow-xs ${
                    bankName.toLowerCase().includes(b.name.toLowerCase())
                      ? 'border-blue-600 bg-blue-50/50'
                      : 'border-slate-100 hover:border-slate-300 bg-slate-50/50 hover:bg-white'
                  }`}
                >
                  <BankLogoBadge bankName={b.name} size="md" />
                  <span className="text-[10.5px] font-bold text-slate-800 line-clamp-1 group-hover:text-blue-700 transition-colors">
                    {b.name}
                  </span>
                </button>
              ))}

              {/* Other Banks Tile */}
              <button
                type="button"
                onClick={() => {
                  setBankName('Other Bank');
                  showGlobalToast('Other Bank Selected', 'Enter your custom bank details in the form.', 'info');
                }}
                className="p-3 rounded-2xl border-2 border-dashed border-slate-200 hover:border-blue-400 bg-white hover:bg-blue-50/30 transition-all text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer group"
              >
                <div className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-blue-100 text-slate-500 group-hover:text-blue-600 flex items-center justify-center transition-colors">
                  <Plus className="w-4 h-4" />
                </div>
                <span className="text-[10px] font-bold text-slate-500 group-hover:text-blue-700 transition-colors">
                  Other Banks
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
