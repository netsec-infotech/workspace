'use client';

import React, { useEffect } from 'react';
import ConfigureTaxPage, {
  TaxSettingsData,
  defaultTaxSettings,
  indianStatesList,
} from './ConfigureTaxPage';

export interface TaxConfiguration {
  taxType: string;
  placeOfSupply: string;
  gstType: 'CGST & SGST' | 'IGST';
  addCess: boolean;
  cessPercent: number;
  isReverseCharge: boolean;
  defaultGstRate?: number;
  pricingType?: 'Tax Exclusive' | 'Tax Inclusive';
  roundOff?: boolean;
  roundOffType?: string;
  gstStatus?: 'Registered' | 'Not Registered';
  gstin?: string;
  hsnSacList?: any[];
}

export const defaultTaxConfig: TaxConfiguration = {
  taxType: 'GST (India)',
  placeOfSupply: 'Gujarat (24)',
  gstType: 'CGST & SGST',
  addCess: false,
  cessPercent: 0,
  isReverseCharge: false,
  defaultGstRate: 18,
  pricingType: 'Tax Exclusive',
  roundOff: true,
  roundOffType: 'Nearest Rupee (₹1)',
  gstStatus: 'Registered',
  gstin: '24AAACC7769A1Z9',
  hsnSacList: defaultTaxSettings.hsnSacList,
};

export { indianStatesList };

interface ConfigureTaxModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave?: (config: any) => void;
  initialConfig?: Partial<TaxSettingsData> | Partial<TaxConfiguration>;
}

export default function ConfigureTaxModal({
  isOpen,
  onClose,
  onSave,
  initialConfig,
}: ConfigureTaxModalProps) {
  // Lock body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [isOpen]);

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSaved = (newSettings: TaxSettingsData) => {
    if (onSave) {
      onSave({
        ...newSettings,
        taxType: newSettings.gstStatus === 'Registered' ? 'GST (India)' : 'None / Exempt',
        gstType: newSettings.taxType === 'IGST' ? 'IGST' : 'CGST & SGST',
        isReverseCharge: newSettings.reverseCharge,
        addCess: false,
        cessPercent: 0,
      });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 lg:p-6 overflow-y-auto overscroll-contain">
      {/* 1. Backdrop Overlay (Click outside to close) */}
      <div
        className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs transition-opacity cursor-pointer"
        onClick={onClose}
        aria-label="Click outside to close"
      />

      {/* 2. Main Full-Sized Modal Container */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 bg-[#f8fafc] rounded-3xl max-w-6xl w-full my-auto max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200/80 cursor-default"
      >
        <ConfigureTaxPage onBack={onClose} onSaved={handleSaved} initialSettings={initialConfig as any} />
      </div>
    </div>
  );
}
