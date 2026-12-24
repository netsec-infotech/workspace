'use client';

import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Sliders,
  FileText,
  Layers,
  MapPin,
  Percent,
  Tag,
  RotateCcw,
  Calculator,
  LayoutGrid,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Save,
  Check,
  X,
  ShieldAlert,
} from 'lucide-react';
import { showGlobalToast } from '@/components/Header';

export interface HsnSacItem {
  id: string;
  code: string;
  description: string;
  rate: number;
}

export interface TaxSettingsData {
  gstStatus: 'Registered' | 'Not Registered';
  gstin: string;
  taxType: 'CGST + SGST' | 'IGST';
  placeOfSupply: string;
  defaultGstRate: number;
  pricingType: 'Tax Exclusive' | 'Tax Inclusive';
  reverseCharge: boolean;
  roundOff: boolean;
  roundOffType: string;
  hsnSacList: HsnSacItem[];
}

export const defaultTaxSettings: TaxSettingsData = {
  gstStatus: 'Registered',
  gstin: '24AAACC7769A1Z9',
  taxType: 'CGST + SGST',
  placeOfSupply: 'Gujarat (24)',
  defaultGstRate: 18,
  pricingType: 'Tax Exclusive',
  reverseCharge: false,
  roundOff: true,
  roundOffType: 'Nearest Rupee (₹1)',
  hsnSacList: [
    { id: '1', code: '852351', description: 'Office 2024 Professional License', rate: 18 },
    { id: '2', code: '998313', description: 'Service Charge', rate: 18 },
    { id: '3', code: '998314', description: 'Online Support', rate: 18 },
  ],
};

export const indianStatesList: string[] = [
  'Gujarat (24)',
  'Maharashtra (27)',
  'Karnataka (29)',
  'Delhi (07)',
  'Tamil Nadu (33)',
  'Telangana (36)',
  'Uttar Pradesh (09)',
  'West Bengal (19)',
  'Rajasthan (08)',
  'Haryana (06)',
  'Madhya Pradesh (23)',
  'Andhra Pradesh (37)',
  'Punjab (03)',
  'Kerala (32)',
  'Bihar (10)',
  'Odisha (21)',
  'Assam (18)',
  'Goa (30)',
  'Chandigarh (04)',
  'Himachal Pradesh (02)',
  'Jammu & Kashmir (01)',
  'Uttarakhand (05)',
  'Jharkhand (20)',
  'Chhattisgarh (22)',
  'Other Territory',
];

interface ConfigureTaxPageProps {
  onBack?: () => void;
  onSaved?: (settings: TaxSettingsData) => void;
  initialSettings?: Partial<TaxSettingsData>;
}

export default function ConfigureTaxPage({
  onBack,
  onSaved,
  initialSettings,
}: ConfigureTaxPageProps) {
  const [formData, setFormData] = useState<TaxSettingsData>({
    ...defaultTaxSettings,
    ...initialSettings,
  });

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Modal for Add / Edit HSN/SAC
  const [showHsnModal, setShowHsnModal] = useState(false);
  const [editingHsnId, setEditingHsnId] = useState<string | null>(null);
  const [hsnFormCode, setHsnFormCode] = useState('');
  const [hsnFormDesc, setHsnFormDesc] = useState('');
  const [hsnFormRate, setHsnFormRate] = useState<number>(18);

  // Fetch settings from backend on mount
  useEffect(() => {
    let isMounted = true;
    async function fetchTaxSettings() {
      try {
        setIsLoading(true);
        const res = await fetch('/api/settings/tax');
        if (res.ok) {
          const data = await res.json();
          if (data && data.taxConfig && isMounted) {
            setFormData((prev) => ({
              ...prev,
              ...data.taxConfig,
            }));
          }
        }
      } catch (err) {
        console.error('Failed to load tax settings from server:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    fetchTaxSettings();
    return () => {
      isMounted = false;
    };
  }, []);

  // Validate GSTIN format: 2 digits + 5 letters + 4 digits + 1 letter + 1 alphanumeric + Z + 1 alphanumeric
  const isValidGstin = (gst: string) => {
    const clean = gst.trim().toUpperCase();
    return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(clean);
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      const res = await fetch('/api/settings/tax', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (!res.ok) {
        throw new Error('Failed to save tax settings');
      }

      showGlobalToast(
        'Configuration Saved',
        'Tax rates and preferences updated successfully.',
        'success'
      );

      if (onSaved) {
        onSaved(formData);
      } else if (onBack) {
        onBack();
      }
    } catch (err: any) {
      console.error('Error saving tax settings:', err);
      showGlobalToast('Save Error', err.message || 'Could not save tax settings', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const openAddHsn = () => {
    setEditingHsnId(null);
    setHsnFormCode('');
    setHsnFormDesc('');
    setHsnFormRate(formData.defaultGstRate || 18);
    setShowHsnModal(true);
  };

  const openEditHsn = (item: HsnSacItem) => {
    setEditingHsnId(item.id);
    setHsnFormCode(item.code);
    setHsnFormDesc(item.description);
    setHsnFormRate(item.rate);
    setShowHsnModal(true);
  };

  const handleSaveHsnItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hsnFormCode.trim()) {
      showGlobalToast('Validation Error', 'HSN/SAC Code is required', 'warning');
      return;
    }

    if (editingHsnId) {
      setFormData((prev) => ({
        ...prev,
        hsnSacList: prev.hsnSacList.map((item) =>
          item.id === editingHsnId
            ? {
                ...item,
                code: hsnFormCode.trim(),
                description: hsnFormDesc.trim(),
                rate: Number(hsnFormRate) || 0,
              }
            : item
        ),
      }));
      showGlobalToast('Updated', 'HSN/SAC record updated.', 'info');
    } else {
      const newItem: HsnSacItem = {
        id: Date.now().toString(),
        code: hsnFormCode.trim(),
        description: hsnFormDesc.trim(),
        rate: Number(hsnFormRate) || 0,
      };
      setFormData((prev) => ({
        ...prev,
        hsnSacList: [...prev.hsnSacList, newItem],
      }));
      showGlobalToast('Added', 'New HSN/SAC code added.', 'success');
    }
    setShowHsnModal(false);
  };

  const handleDeleteHsnItem = (id: string) => {
    setFormData((prev) => ({
      ...prev,
      hsnSacList: prev.hsnSacList.filter((item) => item.id !== id),
    }));
    showGlobalToast('Removed', 'HSN/SAC code removed from configuration.', 'info');
  };

  return (
    <div className="w-full max-w-[1720px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6 font-sans">
      {/* 1. TOP HEADER WITH BACK ARROW & TITLE */}
      <div className="flex items-center gap-4">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-full border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center transition-all shadow-xs cursor-pointer shrink-0"
            title="Go Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}

        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-purple-50 text-purple-600 border border-purple-200/80 flex items-center justify-center shrink-0 shadow-2xs">
            <Sliders className="w-5 h-5 text-purple-600" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight">
              Configure Tax
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5 line-clamp-1">
              Set up GST, tax rates, and other tax-related preferences for invoices and billing.
            </p>
          </div>
        </div>
      </div>

      {/* 2. MAIN 2-COLUMN GRID (Left Cards: 8 cols, Right Summary & Help: 4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: 8 Cols */}
        <div className="lg:col-span-8 space-y-6">
          {/* CARD 1: GST Registration */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-purple-50 text-purple-600 shrink-0">
                <FileText className="w-4.5 h-4.5 text-purple-600" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">GST Registration</h3>
                <p className="text-xs text-slate-500">Set your GST registration status.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              {/* Radio: Registered under GST */}
              <label
                className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                  formData.gstStatus === 'Registered'
                    ? 'border-purple-600 bg-purple-50/40 text-purple-950 font-bold shadow-2xs'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="gstStatus"
                  value="Registered"
                  checked={formData.gstStatus === 'Registered'}
                  onChange={() => setFormData({ ...formData, gstStatus: 'Registered' })}
                  className="w-4 h-4 text-purple-600 accent-purple-600 cursor-pointer"
                />
                <span className="text-xs">Registered under GST</span>
              </label>

              {/* Radio: Not Registered */}
              <label
                className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                  formData.gstStatus === 'Not Registered'
                    ? 'border-purple-600 bg-purple-50/40 text-purple-950 font-bold shadow-2xs'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="gstStatus"
                  value="Not Registered"
                  checked={formData.gstStatus === 'Not Registered'}
                  onChange={() => setFormData({ ...formData, gstStatus: 'Not Registered' })}
                  className="w-4 h-4 text-purple-600 accent-purple-600 cursor-pointer"
                />
                <span className="text-xs">Not Registered (Composition / Exempt)</span>
              </label>
            </div>

            {/* GSTIN Input Box (Visible if Registered) */}
            {formData.gstStatus === 'Registered' && (
              <div className="pt-2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  GSTIN (GST Registration Number)
                </label>
                <div className="flex items-center gap-3">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      maxLength={15}
                      value={formData.gstin}
                      onChange={(e) =>
                        setFormData({ ...formData, gstin: e.target.value.toUpperCase().trim() })
                      }
                      placeholder="e.g. 24AAACC7769A1Z9"
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-600 font-mono text-sm tracking-wider uppercase text-slate-900 transition-all"
                    />
                  </div>

                  {/* Validation Badge */}
                  {isValidGstin(formData.gstin) ? (
                    <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold shrink-0">
                      <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
                      Valid
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold shrink-0">
                      <X className="w-3.5 h-3.5 text-rose-600 stroke-[3]" />
                      Invalid format
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ROW OF 2 CARDS: Tax Type & Place of Supply */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* CARD 2: Tax Type */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-purple-50 text-purple-600 shrink-0">
                  <Layers className="w-4.5 h-4.5 text-purple-600" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Tax Type</h3>
                  <p className="text-xs text-slate-500">Choose how GST will be applied.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {/* CGST + SGST */}
                <label
                  className={`flex flex-col p-3 rounded-xl border cursor-pointer transition-all ${
                    formData.taxType === 'CGST + SGST'
                      ? 'border-purple-600 bg-purple-50/40 text-purple-950 font-bold ring-1 ring-purple-500/20 shadow-2xs'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="taxType"
                      value="CGST + SGST"
                      checked={formData.taxType === 'CGST + SGST'}
                      onChange={() => setFormData({ ...formData, taxType: 'CGST + SGST' })}
                      className="w-4 h-4 text-purple-600 accent-purple-600 cursor-pointer"
                    />
                    <span className="text-xs">CGST + SGST</span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-normal mt-1 pl-6">
                    (Intra-State)
                  </span>
                </label>

                {/* IGST */}
                <label
                  className={`flex flex-col p-3 rounded-xl border cursor-pointer transition-all ${
                    formData.taxType === 'IGST'
                      ? 'border-purple-600 bg-purple-50/40 text-purple-950 font-bold ring-1 ring-purple-500/20 shadow-2xs'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="taxType"
                      value="IGST"
                      checked={formData.taxType === 'IGST'}
                      onChange={() => setFormData({ ...formData, taxType: 'IGST' })}
                      className="w-4 h-4 text-purple-600 accent-purple-600 cursor-pointer"
                    />
                    <span className="text-xs">IGST</span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-normal mt-1 pl-6">
                    (Inter-State)
                  </span>
                </label>
              </div>
            </div>

            {/* CARD 3: Place of Supply */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-purple-50 text-purple-600 shrink-0">
                  <MapPin className="w-4.5 h-4.5 text-purple-600" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Place of Supply <span className="text-rose-500">*</span>
                  </h3>
                  <p className="text-xs text-slate-500">Set the state for tax computation.</p>
                </div>
              </div>

              <div className="pt-1">
                <select
                  value={formData.placeOfSupply}
                  onChange={(e) => {
                    const nextState = e.target.value;
                    const isIntraState = nextState.includes('Gujarat');
                    setFormData({
                      ...formData,
                      placeOfSupply: nextState,
                      taxType: isIntraState ? 'CGST + SGST' : 'IGST',
                    });
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-600 text-xs font-semibold text-slate-800 transition-all cursor-pointer"
                >
                  {indianStatesList.map((state) => (
                    <option key={state} value={state}>
                      {state}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* ROW OF 2 CARDS: Default GST Rate & Pricing Type */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* CARD 4: Default GST Rate */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-purple-50 text-purple-600 shrink-0">
                  <Percent className="w-4.5 h-4.5 text-purple-600" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Default GST Rate</h3>
                  <p className="text-xs text-slate-500">Set default GST rate for new invoice items.</p>
                </div>
              </div>

              {/* 5 Radio options: 0%, 5%, 12%, 18%, 28% */}
              <div className="flex items-center justify-between gap-1.5 pt-1">
                {[0, 5, 12, 18, 28].map((rate) => {
                  const isSelected = formData.defaultGstRate === rate;
                  return (
                    <label
                      key={rate}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl border cursor-pointer transition-all text-xs ${
                        isSelected
                          ? 'border-purple-600 bg-purple-50/50 text-purple-900 font-bold shadow-2xs'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-600 font-medium'
                      }`}
                    >
                      <input
                        type="radio"
                        name="defaultGstRate"
                        value={rate}
                        checked={isSelected}
                        onChange={() => setFormData({ ...formData, defaultGstRate: rate })}
                        className="w-3.5 h-3.5 text-purple-600 accent-purple-600 cursor-pointer"
                      />
                      <span>{rate}%</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* CARD 5: Pricing Type */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-purple-50 text-purple-600 shrink-0">
                  <Tag className="w-4.5 h-4.5 text-purple-600" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Pricing Type</h3>
                  <p className="text-xs text-slate-500">Choose how item prices are handled.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {/* Tax Exclusive */}
                <label
                  className={`flex flex-col p-3 rounded-xl border cursor-pointer transition-all ${
                    formData.pricingType === 'Tax Exclusive'
                      ? 'border-purple-600 bg-purple-50/40 text-purple-950 font-bold ring-1 ring-purple-500/20 shadow-2xs'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="pricingType"
                      value="Tax Exclusive"
                      checked={formData.pricingType === 'Tax Exclusive'}
                      onChange={() => setFormData({ ...formData, pricingType: 'Tax Exclusive' })}
                      className="w-4 h-4 text-purple-600 accent-purple-600 cursor-pointer"
                    />
                    <span className="text-xs">Tax Exclusive</span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-normal mt-1 pl-6">
                    (Add tax on item price)
                  </span>
                </label>

                {/* Tax Inclusive */}
                <label
                  className={`flex flex-col p-3 rounded-xl border cursor-pointer transition-all ${
                    formData.pricingType === 'Tax Inclusive'
                      ? 'border-purple-600 bg-purple-50/40 text-purple-950 font-bold ring-1 ring-purple-500/20 shadow-2xs'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="pricingType"
                      value="Tax Inclusive"
                      checked={formData.pricingType === 'Tax Inclusive'}
                      onChange={() => setFormData({ ...formData, pricingType: 'Tax Inclusive' })}
                      className="w-4 h-4 text-purple-600 accent-purple-600 cursor-pointer"
                    />
                    <span className="text-xs">Tax Inclusive</span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-normal mt-1 pl-6">
                    (Price includes tax)
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* ROW OF 2 CARDS: Reverse Charge (RCM) & Round Off */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* CARD 6: Reverse Charge (RCM) */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-purple-50 text-purple-600 shrink-0">
                  <RotateCcw className="w-4.5 h-4.5 text-purple-600" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Reverse Charge (RCM)</h3>
                  <p className="text-xs text-slate-500">
                    Enable if reverse charge mechanism is applicable.
                  </p>
                </div>
              </div>

              {/* Toggle Switch */}
              <button
                type="button"
                onClick={() => setFormData({ ...formData, reverseCharge: !formData.reverseCharge })}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  formData.reverseCharge ? 'bg-purple-600' : 'bg-slate-200'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    formData.reverseCharge ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* CARD 7: Round Off */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-purple-50 text-purple-600 shrink-0">
                    <Calculator className="w-4.5 h-4.5 text-purple-600" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Round Off</h3>
                    <p className="text-xs text-slate-500">Round the total amount in invoice.</p>
                  </div>
                </div>

                {/* Toggle Switch */}
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, roundOff: !formData.roundOff })}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    formData.roundOff ? 'bg-purple-600' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                      formData.roundOff ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Round To Selector (When Round Off is Active) */}
              {formData.roundOff && (
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <span className="text-xs font-semibold text-slate-600">Round to</span>
                  <select
                    value={formData.roundOffType}
                    onChange={(e) => setFormData({ ...formData, roundOffType: e.target.value })}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-purple-600 cursor-pointer"
                  >
                    <option value="Nearest Rupee (₹1)">Nearest Rupee (₹1)</option>
                    <option value="Nearest 50 Paise (₹0.50)">Nearest 50 Paise (₹0.50)</option>
                    <option value="Nearest 10 Rupees (₹10)">Nearest 10 Rupees (₹10)</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* CARD 8: HSN/SAC Wise Tax Configuration */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-purple-50 text-purple-600 shrink-0">
                  <LayoutGrid className="w-4.5 h-4.5 text-purple-600" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    HSN/SAC Wise Tax Configuration
                  </h3>
                  <p className="text-xs text-slate-500">
                    Add or override GST rates for specific HSN/SAC codes.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={openAddHsn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-purple-300 text-purple-700 bg-purple-50/80 hover:bg-purple-100 text-xs font-bold transition-all shadow-2xs self-start sm:self-auto cursor-pointer"
              >
                <Plus className="w-4 h-4 text-purple-600" />
                <span>Add HSN/SAC</span>
              </button>
            </div>

            {/* HSN/SAC Table */}
            <div className="border border-slate-100 rounded-xl overflow-hidden overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-100 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4 w-12 text-center">#</th>
                    <th className="py-3 px-4 w-36">HSN/SAC Code</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4 w-28 text-center">GST Rate</th>
                    <th className="py-3 px-4 w-24 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {formData.hsnSacList.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No HSN/SAC codes configured. Click &quot;+ Add HSN/SAC&quot; to create one.
                      </td>
                    </tr>
                  ) : (
                    formData.hsnSacList.map((item, index) => (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 text-center text-slate-400 font-mono font-medium">
                          {index + 1}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">
                          {item.code}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-700">
                          {item.description}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="inline-block px-2.5 py-1 rounded-md bg-purple-50 text-purple-700 border border-purple-200/70 font-bold text-xs">
                            {item.rate}%
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditHsn(item)}
                              className="p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors cursor-pointer"
                              title="Edit"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteHsnItem(item.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete"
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

        {/* RIGHT COLUMN: 4 Cols (Summary & Quick Help) */}
        <div className="lg:col-span-4 space-y-6">
          {/* CARD A: Tax Configuration Summary */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-start gap-3 pb-3 border-b border-slate-100">
              <div className="p-2 rounded-xl bg-purple-50 text-purple-600 shrink-0">
                <FileText className="w-4.5 h-4.5 text-purple-600" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 pt-1">
                Tax Configuration Summary
              </h3>
            </div>

            <div className="space-y-3 text-xs">
              {/* GST Status */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-500">
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  <span>GST Status</span>
                </div>
                <span className="font-bold text-slate-900">{formData.gstStatus}</span>
              </div>

              {/* GSTIN */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-500">
                  <Tag className="w-3.5 h-3.5 text-slate-400" />
                  <span>GSTIN</span>
                </div>
                <span className="font-mono font-bold text-slate-900 text-[11px]">
                  {formData.gstStatus === 'Registered' ? formData.gstin || 'Not set' : 'Exempt'}
                </span>
              </div>

              {/* Tax Type */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-500">
                  <Layers className="w-3.5 h-3.5 text-slate-400" />
                  <span>Tax Type</span>
                </div>
                <span className="font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200/60">
                  {formData.taxType}
                </span>
              </div>

              {/* Place of Supply */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-500">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>Place of Supply</span>
                </div>
                <span className="font-bold text-slate-900">{formData.placeOfSupply}</span>
              </div>

              {/* Default GST Rate */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-500">
                  <Percent className="w-3.5 h-3.5 text-slate-400" />
                  <span>Default GST Rate</span>
                </div>
                <span className="font-bold text-slate-900">{formData.defaultGstRate}%</span>
              </div>

              {/* Pricing Type */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-500">
                  <Tag className="w-3.5 h-3.5 text-slate-400" />
                  <span>Pricing Type</span>
                </div>
                <span className="font-bold text-slate-900">{formData.pricingType}</span>
              </div>

              {/* Reverse Charge */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-500">
                  <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                  <span>Reverse Charge</span>
                </div>
                <span
                  className={`font-bold ${
                    formData.reverseCharge ? 'text-emerald-600' : 'text-slate-500'
                  }`}
                >
                  {formData.reverseCharge ? 'Enabled' : 'Disabled'}
                </span>
              </div>

              {/* Round Off */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-500">
                  <Calculator className="w-3.5 h-3.5 text-slate-400" />
                  <span>Round Off</span>
                </div>
                <span
                  className={`font-bold ${
                    formData.roundOff ? 'text-purple-700' : 'text-slate-500'
                  }`}
                >
                  {formData.roundOff ? `Enabled (${formData.roundOffType})` : 'Disabled'}
                </span>
              </div>
            </div>
          </div>

          {/* CARD B: Quick Help */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-purple-50 text-purple-600 shrink-0">
                <HelpCircle className="w-4.5 h-4.5 text-purple-600" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 pt-1">Quick Help</h3>
            </div>

            <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed list-disc list-inside">
              <li>
                <span className="font-semibold text-slate-800">Select Registered under GST</span> if
                you have a valid GSTIN.
              </li>
              <li>
                <span className="font-semibold text-slate-800">Choose CGST + SGST</span> for
                same-state (intra-state) transactions.
              </li>
              <li>
                <span className="font-semibold text-slate-800">Choose IGST</span> for
                different-state (inter-state) transactions.
              </li>
              <li>
                <span className="font-semibold text-slate-800">Set a default GST rate</span> which
                will apply to new items automatically.
              </li>
              <li>
                <span className="font-semibold text-slate-800">Add HSN/SAC codes</span> to apply
                specific tax rates per product or service line.
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* 3. BOTTOM ACTION BAR (Cancel & Save Configuration) */}
      <div className="pt-4 border-t border-slate-200/80 flex items-center justify-end gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
          >
            Cancel
          </button>
        )}

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-sm shadow-purple-500/20 transition-all cursor-pointer disabled:opacity-50"
        >
          {isSaving ? (
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          <span>Save Configuration</span>
        </button>
      </div>

      {/* 4. MODAL: ADD / EDIT HSN/SAC CODE */}
      {showHsnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop (click outside to close) */}
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs transition-opacity cursor-pointer"
            onClick={() => setShowHsnModal(false)}
          />

          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 cursor-default"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h4 className="text-sm font-bold text-slate-900">
                {editingHsnId ? 'Edit HSN/SAC Code' : 'Add HSN/SAC Code'}
              </h4>
              <button
                type="button"
                onClick={() => setShowHsnModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveHsnItem} className="space-y-4 pt-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  HSN / SAC Code <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 998313 or 852351"
                  value={hsnFormCode}
                  onChange={(e) => setHsnFormCode(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-600 font-mono text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Description / Service Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Software License or Technical Consulting"
                  value={hsnFormDesc}
                  onChange={(e) => setHsnFormDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-600 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  GST Rate (% Applicable)
                </label>
                <select
                  value={hsnFormRate}
                  onChange={(e) => setHsnFormRate(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-600 font-bold text-xs text-slate-900"
                >
                  <option value={0}>0% (Nil / Exempt)</option>
                  <option value={5}>5%</option>
                  <option value={12}>12%</option>
                  <option value={18}>18% (Standard Services)</option>
                  <option value={28}>28%</option>
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowHsnModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold shadow-xs cursor-pointer"
                >
                  {editingHsnId ? 'Update HSN/SAC' : 'Add to List'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
