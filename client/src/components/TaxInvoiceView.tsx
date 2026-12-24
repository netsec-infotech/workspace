'use client';

import React, { useRef, useState, useEffect, forwardRef, useImperativeHandle } from 'react';
import { Printer, Download, X, FileText, FileSpreadsheet, Mail, Phone, CreditCard, Check } from 'lucide-react';
import { NetSecLogoIcon } from './NetSecLogo';
import { TaxConfiguration, defaultTaxConfig } from './ConfigureTaxModal';
import { generateAndDownloadPdf } from '@/utils/pdfGenerator';

export function formatIndianDate(dateStr?: string): string {
  if (!dateStr) {
    const today = new Date();
    return `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
  }
  if (dateStr.includes('/')) return dateStr;
  const parts = dateStr.split('T')[0].split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

export interface InvoiceItem {
  id?: number;
  description: string;
  subDescription?: string;
  hsnSac: string;
  qty: number;
  rate: number;
  cgstPercent: number;
  sgstPercent: number;
}

export function extractPanFromGstin(gstin: string): string {
  if (!gstin) return '';
  const clean = gstin.trim().toUpperCase();
  if (clean.length >= 12) {
    return clean.substring(2, 12);
  }
  return clean;
}

export interface TaxInvoiceData {
  companyName: string;
  companyAddress: string[];
  companyGstin: string;
  companyPan?: string;
  companyEmail?: string;
  companyPhone?: string;
  invoiceNo: string;
  refQuotation?: string;
  invoiceDate: string;
  terms: string;
  dueDate: string;
  placeOfSupply: string;
  status?: string;
  docType?: 'invoice' | 'quotation';
  taxConfig?: TaxConfiguration;
  billTo: {
    name: string;
    address: string[];
    gstin: string;
    pan?: string;
    email?: string;
    phone?: string;
  };
  items: InvoiceItem[];
  notes?: string;
  bankDetails?: {
    accountName: string;
    accountNo: string;
    ifsc: string;
    branch: string;
    bankName: string;
  };
}

export const defaultSampleInvoice: TaxInvoiceData = {
  companyName: 'NETSEC INFOTECH PRIVATE LIMITED',
  companyAddress: [
    '211, Lelleria 1038 near Sevasi Checkpost,',
    'Gotri-sevas canal road, Vadodara 391101,',
    'Gujarat, India',
  ],
  companyGstin: '24CDBPC6140B1ZF',
  companyPan: 'CDBPC6140B',
  companyEmail: 'billing@netsecinfotech.com',
  companyPhone: '+91 (0265) 2345678',
  invoiceNo: 'NETSEC/26-27/08/03',
  invoiceDate: '19/08/2026',
  terms: 'Due on Receipt',
  dueDate: '19/08/2026',
  placeOfSupply: 'Gujarat (24)',
  docType: 'invoice',
  taxConfig: defaultTaxConfig,
  billTo: {
    name: '3B Films Limited',
    address: [
      'Block No 1241 to 1244,',
      'Moje: Masar, Padra Jambusar Highway,',
      'Dist:, Masar',
      '391421 Gujarat',
      'India',
    ],
    gstin: '24AAACZ7769A1Z9',
    pan: 'AAACZ7769A',
    email: 'accounts@3bfilms.com',
    phone: '+91 98250 12345',
  },
  items: [
    {
      id: 1,
      description: 'Office 2024 Professional Plus',
      subDescription: 'License key',
      hsnSac: '852351',
      qty: 1.0,
      rate: 72850.0,
      cgstPercent: 9,
      sgstPercent: 9,
    },
    {
      id: 2,
      description: 'Service Charge',
      subDescription: 'Visit Charge',
      hsnSac: '998313',
      qty: 1.0,
      rate: 2500.0,
      cgstPercent: 9,
      sgstPercent: 9,
    },
    {
      id: 3,
      description: 'Service Charge',
      subDescription: 'Online Support',
      hsnSac: '998313',
      qty: 1.0,
      rate: 4000.0,
      cgstPercent: 9,
      sgstPercent: 9,
    },
  ],
  notes: 'Thanks for your business.',
  bankDetails: {
    accountName: 'NETSEC INFOTECH PRIVATE LIMITED',
    accountNo: '257990287281',
    ifsc: 'INDB0000017',
    branch: 'Jetalpur, Vadodara',
    bankName: 'IndusInd Bank',
  },
};

// Number to Words in Indian Rupees
function numberToIndianWords(num: number): string {
  const a = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function inWords(n: number): string {
    if (n === 0) return '';
    if (n < 20) return a[n];
    if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? '-' + a[n % 10] : '');
    if (n < 1000)
      return a[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' ' + inWords(n % 100) : '');
    if (n < 100000)
      return inWords(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 !== 0 ? ' ' + inWords(n % 1000) : '');
    if (n < 10000000)
      return inWords(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 !== 0 ? ' ' + inWords(n % 100000) : '');
    return inWords(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 !== 0 ? ' ' + inWords(n % 10000000) : '');
  }

  const rounded = Math.round(num);
  if (rounded === 0) return 'Zero';
  return 'Indian Rupee ' + inWords(rounded) + ' Only';
}

export interface TaxInvoiceViewHandle {
  downloadPdf: () => Promise<void>;
  print: () => void;
}

export interface TaxInvoiceViewProps {
  invoice?: TaxInvoiceData;
  documentType?: 'invoice' | 'quotation';
  onClose?: () => void;
  showCloseButton?: boolean;
  autoDownloadOnMount?: boolean;
  isSamplePreview?: boolean;
}

export const TaxInvoiceView = forwardRef<TaxInvoiceViewHandle, TaxInvoiceViewProps>(
  function TaxInvoiceView(
    {
      invoice = defaultSampleInvoice,
      documentType,
      onClose,
      showCloseButton = true,
      autoDownloadOnMount = false,
      isSamplePreview = false,
    },
    ref
  ) {
    const printRef = useRef<HTMLDivElement>(null);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

    useImperativeHandle(ref, () => ({
      downloadPdf: handleDownloadPdf,
      print: handlePrint,
    }));

  const effectiveType = documentType || invoice.docType || 'invoice';
  const isQuotation = effectiveType.toLowerCase() === 'quotation';
  const isDraft = (invoice.status || '').toLowerCase() === 'draft';

  // Tax Configuration
  const taxConfig = invoice.taxConfig || defaultTaxConfig;
  const isIgst = taxConfig.gstType === 'IGST';
  const isZeroTax = taxConfig.taxType === 'None / Zero Rated' || taxConfig.taxType === 'SEZ Supply without Payment of Tax';

  const subTotal = invoice.items.reduce((acc, item) => acc + item.qty * item.rate, 0);

  // Calculate CGST / SGST / IGST based on configuration
  const totalCgst = isZeroTax || isIgst
    ? 0
    : invoice.items.reduce(
        (acc, item) => acc + (item.qty * item.rate * (item.cgstPercent || 9)) / 100,
        0
      );

  const totalSgst = isZeroTax || isIgst
    ? 0
    : invoice.items.reduce(
        (acc, item) => acc + (item.qty * item.rate * (item.sgstPercent || 9)) / 100,
        0
      );

  const totalIgst = isZeroTax || !isIgst
    ? 0
    : invoice.items.reduce(
        (acc, item) => acc + (item.qty * item.rate * ((item.cgstPercent || 9) + (item.sgstPercent || 9))) / 100,
        0
      );

  const totalCess = taxConfig.addCess && taxConfig.cessPercent > 0
    ? (subTotal * taxConfig.cessPercent) / 100
    : 0;

  const grandTotal = subTotal + totalCgst + totalSgst + totalIgst + totalCess;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!printRef.current) return;
    const cleanDocNo = (invoice.invoiceNo || 'Document').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `${isQuotation ? 'NetSec_Quotation' : 'NetSec_Tax_Invoice'}_${cleanDocNo}`;
    await generateAndDownloadPdf(printRef.current, filename, setIsGeneratingPdf);
  };

  useEffect(() => {
    if (autoDownloadOnMount && printRef.current) {
      const timer = setTimeout(() => {
        handleDownloadPdf();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [autoDownloadOnMount]);

  const clientPan = invoice.billTo.pan || extractPanFromGstin(invoice.billTo.gstin);
  const companyPan = invoice.companyPan || extractPanFromGstin(invoice.companyGstin);

  return (
    <div className="space-y-4">
      {/* Global Print Style for Exact A4 Dimensions */}
      <style jsx global>{`
        @page {
          size: A4 portrait;
          margin: 4mm;
        }
        @media print {
          html, body {
            background: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .print\\:hidden {
            display: none !important;
          }
          .tax-invoice-document {
            width: 100% !important;
            max-width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            margin: 0 auto !important;
            border: 2px solid #0f172a !important;
            box-shadow: none !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Actual Printable Invoice / Quotation Container formatted for A4 */}
      <div
        ref={printRef}
        className="tax-invoice-document bg-white text-slate-900 border-2 border-slate-900 mx-auto w-full max-w-[794px] print:max-w-none print:w-full flex flex-col shadow-xl print:shadow-none print:border-2 print:border-slate-900 print:m-0 text-[11px] leading-tight select-text box-border overflow-hidden"
        style={{ fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
      >
        {/* 1. Header Section: Logo, Company Name, Address, GSTIN, PAN, Email, Phone */}
        <div className="p-3.5 flex flex-row items-start justify-between gap-3 border-b border-slate-700">
          {/* Company Branding & Address */}
          <div className="flex items-start gap-3">
            {/* NetSec Full Logo Only */}
            <div className="shrink-0 pt-0.5">
              <img
                src="/logo.png"
                alt="NetSec Logo"
                className="h-12 w-auto max-w-[160px] object-contain drop-shadow-xs"
              />
            </div>

            <div className="text-[11px] text-slate-800 space-y-0.5 pt-0.5">
              <h2 className="text-[13.5px] font-black text-slate-950 tracking-tight">
                {invoice.companyName}
              </h2>
              {invoice.companyAddress.map((line, idx) => (
                <p key={idx} className="text-slate-700 leading-tight">{line}</p>
              ))}

              {/* GSTIN & PAN Card */}
              <div className="pt-0.5 flex flex-wrap items-center gap-x-2.5 font-medium text-slate-900 text-[10.5px]">
                <span>
                  GSTIN: <strong className="font-mono">{invoice.companyGstin}</strong>
                </span>
                <span>&bull;</span>
                <span>
                  PAN: <strong className="font-mono">{companyPan}</strong>
                </span>
              </div>

              {/* Email & Contact Details */}
              <div className="flex flex-wrap items-center gap-x-2.5 text-[10.5px] text-slate-700">
                <span>
                  Email: <strong className="text-slate-900">{invoice.companyEmail || 'billing@netsecinfotech.com'}</strong>
                </span>
                <span>&bull;</span>
                <span>
                  Phone: <strong className="text-slate-900">{invoice.companyPhone || '+91 (0265) 2345678'}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Large Title: TAX INVOICE vs QUOTATION */}
          <div className="text-right pt-1 shrink-0">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-wider">
              {isQuotation ? 'QUOTATION' : 'TAX INVOICE'}
            </h1>
            {isDraft && (
              <span className="inline-block mt-1 px-2.5 py-0.5 rounded text-[10px] font-black uppercase tracking-widest bg-amber-100 text-amber-800 border border-amber-300">
                Draft Copy
              </span>
            )}
          </div>
        </div>

        {/* 2. Metadata Grid (Invoice/Quotation No, Dates, Place of supply, Reverse Charge) */}
        <div className="grid grid-cols-2 border-b border-slate-700 divide-x divide-slate-700">
          <div className="px-3 py-1.5 text-[11px] space-y-0.5">
            <div className="grid grid-cols-12">
              <span className="col-span-4 font-semibold text-slate-800">
                {isQuotation ? 'Quotation No' : 'Invoice No'}
              </span>
              <span className="col-span-8 font-bold text-slate-950 font-mono">: {invoice.invoiceNo}</span>
            </div>
            <div className="grid grid-cols-12">
              <span className="col-span-4 font-semibold text-slate-800">
                {isQuotation ? 'Quotation Date' : 'Invoice Date'}
              </span>
              <span className="col-span-8 font-bold text-slate-950">: {formatIndianDate(invoice.invoiceDate)}</span>
            </div>
            <div className="grid grid-cols-12">
              <span className="col-span-4 font-semibold text-slate-800">Terms</span>
              <span className="col-span-8 font-bold text-slate-950">
                : {invoice.terms || (isQuotation ? 'Valid for 30 Days' : 'Due on Receipt')}
              </span>
            </div>
            <div className="grid grid-cols-12">
              <span className="col-span-4 font-semibold text-slate-800">
                {isQuotation ? 'Valid Until' : 'Due Date'}
              </span>
              <span className="col-span-8 font-bold text-slate-950">: {formatIndianDate(invoice.dueDate)}</span>
            </div>
            {!isQuotation && invoice.refQuotation && (
              <div className="grid grid-cols-12 pt-0.5">
                <span className="col-span-4 font-bold text-indigo-900">Ref Quotation</span>
                <span className="col-span-8 font-mono font-bold text-indigo-700">: {invoice.refQuotation}</span>
              </div>
            )}
          </div>

          <div className="px-3 py-1.5 text-[11px] space-y-0.5">
            <div className="grid grid-cols-12">
              <span className="col-span-5 font-semibold text-slate-800">Place Of Supply</span>
              <span className="col-span-7 font-bold text-slate-950">
                : {taxConfig.placeOfSupply || invoice.placeOfSupply}
              </span>
            </div>
            <div className="grid grid-cols-12">
              <span className="col-span-5 font-semibold text-slate-800">GST Treatment</span>
              <span className="col-span-7 font-bold text-slate-950">
                : {taxConfig.taxType} ({isIgst ? 'Inter-state IGST' : 'Intra-state CGST & SGST'})
              </span>
            </div>
            <div className="grid grid-cols-12">
              <span className="col-span-5 font-semibold text-slate-800">Reverse Charge</span>
              <span className="col-span-7 font-bold text-slate-950">
                : {taxConfig.isReverseCharge ? 'Yes' : 'No'}
              </span>
            </div>
          </div>
        </div>

        {/* 3. Bill To / Quote To Section: Client Name, Address, GSTIN, PAN, Email, Phone */}
        <div className="border-b border-slate-700">
          <div className="px-3 py-1 bg-slate-100 font-bold text-[11px] text-slate-900 border-b border-slate-300">
            {isQuotation ? 'Quotation To' : 'Bill To'}
          </div>
          <div className="px-3 py-1.5 text-[11px] space-y-0.5">
            <p className="text-[12.5px] font-black text-slate-950">{invoice.billTo.name}</p>
            {invoice.billTo.address.map((line, idx) => (
              <p key={idx} className="text-slate-800 leading-tight">{line}</p>
            ))}

            {/* Client GSTIN & PAN */}
            <div className="pt-0.5 flex flex-wrap items-center gap-x-3 font-bold text-slate-950 text-[10.5px]">
              <p>
                GSTIN: <span className="font-mono">{invoice.billTo.gstin}</span>
              </p>
              {clientPan && (
                <>
                  <span>&bull;</span>
                  <p>
                    PAN: <span className="font-mono">{clientPan}</span>
                  </p>
                </>
              )}
            </div>

            {/* Client Email & Phone Contact */}
            {(invoice.billTo.email || invoice.billTo.phone) && (
              <div className="pt-0.5 flex flex-wrap items-center gap-x-3 text-slate-800 text-[10.5px]">
                {invoice.billTo.email && (
                  <p>
                    Email: <span className="font-semibold text-slate-950">{invoice.billTo.email}</span>
                  </p>
                )}
                {invoice.billTo.email && invoice.billTo.phone && <span>&bull;</span>}
                {invoice.billTo.phone && (
                  <p>
                    Phone / Contact: <span className="font-semibold text-slate-950">{invoice.billTo.phone}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 4. Itemized Table with CGST/SGST or IGST */}
        <div className="w-full border-b border-slate-700 overflow-hidden">
          <table className="w-full text-left border-collapse table-fixed text-[10.5px] leading-tight">
            <colgroup>
              <col style={{ width: '4%' }} />
              <col style={{ width: isIgst ? '32%' : '25%' }} />
              <col style={{ width: isIgst ? '11%' : '10%' }} />
              <col style={{ width: isIgst ? '7%' : '7%' }} />
              <col style={{ width: isIgst ? '14%' : '13%' }} />
              {isIgst ? (
                <>
                  <col style={{ width: '6%' }} />
                  <col style={{ width: '11%' }} />
                </>
              ) : (
                <>
                  <col style={{ width: '5%' }} />
                  <col style={{ width: '9%' }} />
                  <col style={{ width: '5%' }} />
                  <col style={{ width: '9%' }} />
                </>
              )}
              <col style={{ width: isIgst ? '15%' : '13%' }} />
            </colgroup>
            <thead>
              <tr className="border-b border-slate-700 bg-slate-100 font-bold text-slate-950 divide-x divide-slate-700 text-[10.5px]">
                <th className="px-1.5 py-1.5 text-center">#</th>
                <th className="px-2 py-1.5 text-left">Item &amp; Description</th>
                <th className="px-1 py-1.5 text-center">HSN/SAC</th>
                <th className="px-1 py-1.5 text-right">Qty</th>
                <th className="px-1.5 py-1.5 text-right">Rate</th>
                {isIgst ? (
                  <>
                    <th className="px-1 py-1.5 text-right">IGST %</th>
                    <th className="px-1.5 py-1.5 text-right">IGST Amt</th>
                  </>
                ) : (
                  <>
                    <th className="px-1 py-1.5 text-right">CGST %</th>
                    <th className="px-1.5 py-1.5 text-right">CGST Amt</th>
                    <th className="px-1 py-1.5 text-right">SGST %</th>
                    <th className="px-1.5 py-1.5 text-right">SGST Amt</th>
                  </>
                )}
                <th className="px-2 py-1.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-400">
              {invoice.items.map((item, idx) => {
                const itemTotal = item.qty * item.rate;
                const cgstAmt = isZeroTax || isIgst ? 0 : (itemTotal * (item.cgstPercent || 9)) / 100;
                const sgstAmt = isZeroTax || isIgst ? 0 : (itemTotal * (item.sgstPercent || 9)) / 100;
                const igstAmt = isZeroTax || !isIgst ? 0 : (itemTotal * ((item.cgstPercent || 9) + (item.sgstPercent || 9))) / 100;

                return (
                  <tr key={idx} className="divide-x divide-slate-400 align-top">
                    <td className="px-1.5 py-1.5 text-center text-slate-900">{idx + 1}</td>
                    <td className="px-2 py-1.5 break-words">
                      <p className="font-bold text-slate-950 leading-tight">{item.description}</p>
                      {item.subDescription && (
                        <p className="text-slate-600 text-[9.5px] mt-0.5 leading-tight">{item.subDescription}</p>
                      )}
                    </td>
                    <td className="px-1 py-1.5 text-center font-mono text-slate-800 text-[9.5px]">{item.hsnSac}</td>
                    <td className="px-1 py-1.5 text-right font-mono text-slate-900">{item.qty.toFixed(2)}</td>
                    <td className="px-1.5 py-1.5 text-right font-mono text-slate-900 whitespace-nowrap">
                      {item.rate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>

                    {isIgst ? (
                      <>
                        <td className="px-1 py-1.5 text-right text-slate-800 whitespace-nowrap">
                          {isZeroTax ? '0%' : `${(item.cgstPercent || 9) + (item.sgstPercent || 9)}%`}
                        </td>
                        <td className="px-1.5 py-1.5 text-right font-mono text-slate-900 whitespace-nowrap">
                          {igstAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-1 py-1.5 text-right text-slate-800 whitespace-nowrap">{isZeroTax ? '0%' : `${item.cgstPercent}%`}</td>
                        <td className="px-1.5 py-1.5 text-right font-mono text-slate-900 whitespace-nowrap">
                          {cgstAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="px-1 py-1.5 text-right text-slate-800 whitespace-nowrap">{isZeroTax ? '0%' : `${item.sgstPercent}%`}</td>
                        <td className="px-1.5 py-1.5 text-right font-mono text-slate-900 whitespace-nowrap">
                          {sgstAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </>
                    )}

                    <td className="px-2 py-1.5 text-right font-bold font-mono text-slate-950 whitespace-nowrap">
                      {itemTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* 5. Bottom Section: Bank Details, Words & Totals */}
        <div className="grid grid-cols-12 divide-x divide-slate-700">
          {/* Left Column (Total in words, Notes, Bank Details) */}
          <div className="col-span-7 p-3 space-y-2">
            <div>
              <p className="text-[10px] text-slate-600 font-semibold uppercase tracking-wider">Total In Words</p>
              <p className="font-bold italic text-slate-950 mt-0.5 text-[11px] leading-tight">
                {numberToIndianWords(grandTotal)}
              </p>
            </div>

            {invoice.notes && (
              <div>
                <p className="text-[10px] text-slate-600 font-semibold uppercase tracking-wider">Notes</p>
                <p className="text-slate-800 font-medium text-[10.5px] leading-tight">{invoice.notes}</p>
              </div>
            )}

            {!isQuotation && (
              <div className="pt-1.5 border-t border-slate-200">
                <p className="font-bold text-slate-950 text-[10.5px] mb-0.5">Bank Details :</p>
                <div className="text-[10px] text-slate-800 space-y-0.5 leading-tight">
                  <p className="font-bold text-slate-900">{invoice.bankDetails?.accountName || 'NETSEC INFOTECH PRIVATE LIMITED'}</p>
                  <p>A/C NO : <span className="font-mono font-semibold">{invoice.bankDetails?.accountNo || '257990287281'}</span></p>
                  <p>IFSC : <span className="font-mono font-semibold">{invoice.bankDetails?.ifsc || 'INDB0000017'}</span></p>
                  <p>Branch : {invoice.bankDetails?.branch || 'Jetalpur, Vadodara'}</p>
                  <p>Bank Name : {invoice.bankDetails?.bankName || 'IndusInd Bank'}</p>
                </div>
              </div>
            )}
          </div>

          {/* Right Column (Subtotal, CGST/SGST/IGST, Cess, Total, Balance Due, Signature) */}
          <div className="col-span-5 flex flex-col justify-between divide-y divide-slate-700">
            {/* Calculation rows */}
            <div className="p-2.5 space-y-1 text-[11px]">
              <div className="flex justify-between items-center">
                <span className="text-slate-700">Sub Total</span>
                <span className="font-mono font-bold text-slate-900">
                  {subTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              {isIgst ? (
                <div className="flex justify-between items-center">
                  <span className="text-slate-700">IGST (18%)</span>
                  <span className="font-mono font-medium text-slate-900">
                    {totalIgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-700">CGST (9%)</span>
                    <span className="font-mono font-medium text-slate-900">
                      {totalCgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-700">SGST (9%)</span>
                    <span className="font-mono font-medium text-slate-900">
                      {totalSgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </>
              )}

              {taxConfig.addCess && taxConfig.cessPercent > 0 && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-700">Cess ({taxConfig.cessPercent}%)</span>
                  <span className="font-mono font-medium text-slate-900">
                    {totalCess.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center pt-1.5 border-t border-slate-300">
                <span className="font-bold text-slate-950 text-[11.5px]">Total</span>
                <span className="font-mono font-black text-slate-950 text-[12.5px]">
                  ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between items-center pt-0.5 border-t border-slate-200">
                <span className="font-bold text-slate-950 text-[11.5px]">
                  {isQuotation ? 'Estimated Payable' : 'Balance Due'}
                </span>
                <span className="font-mono font-black text-slate-950 text-[12.5px]">
                  ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Signature Area matching the handwritten signature */}
            <div className="p-2 pt-4 text-center relative flex flex-col items-center justify-end min-h-[85px]">
              {/* Handwritten signature SVG in deep blue ink */}
              <div className="absolute top-1 w-36 h-16 pointer-events-none transform -rotate-6">
                <svg viewBox="0 0 200 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
                  <path
                    d="M30 75C40 60 55 25 65 35C75 45 60 70 80 50C90 40 105 30 115 45C125 60 110 75 130 55C140 45 155 35 170 30C185 25 170 50 160 65C150 80 140 90 135 95M130 55L175 20"
                    stroke="#1e3a8a"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M50 40C65 20 85 10 95 15"
                    stroke="#1e3a8a"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <div className="mt-7 border-t border-slate-300 w-40 pt-0.5 text-center">
                <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                  Authorized Signatory
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

export default TaxInvoiceView;
