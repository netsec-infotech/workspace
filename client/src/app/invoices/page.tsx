'use client';

import React, { useEffect, useState, useMemo, useRef, Suspense } from 'react';
import Header from '@/components/Header';
import { useSearchParams } from 'next/navigation';
import { useModulePermission } from '@/utils/rbac';
import {
  CreditCard,
  Plus,
  Printer,
  FileText,
  FileSpreadsheet,
  CheckCircle2,
  Clock,
  AlertCircle,
  Eye,
  LayoutList,
  FileCheck,
  Trash2,
  Search,
  Filter,
  ArrowRight,
  X,
  Send,
  Sliders,
  IndianRupee,
  FileCheck2,
  Download,
  Building2,
  Check,
  Sparkles,
  FileEdit,
  Landmark,
  ExternalLink,
  Lock,
} from 'lucide-react';
import MetricCard from '@/components/MetricCard';
import { BankLogoBadge, BankAccount } from '@/components/BankSettingsTab';
import TaxInvoiceView, {
  TaxInvoiceData,
  TaxInvoiceViewHandle,
  defaultSampleInvoice,
  InvoiceItem,
  extractPanFromGstin,
} from '@/components/TaxInvoiceView';
import ConfigureTaxModal, {
  TaxConfiguration,
  defaultTaxConfig,
} from '@/components/ConfigureTaxModal';
import ConfigureTaxPage from '@/components/ConfigureTaxPage';

const STATE_GST_CODES: Record<string, string> = {
  '01': 'Jammu & Kashmir (01)',
  '02': 'Himachal Pradesh (02)',
  '03': 'Punjab (03)',
  '04': 'Chandigarh (04)',
  '05': 'Uttarakhand (05)',
  '06': 'Haryana (06)',
  '07': 'Delhi (07)',
  '08': 'Rajasthan (08)',
  '09': 'Uttar Pradesh (09)',
  '10': 'Bihar (10)',
  '11': 'Sikkim (11)',
  '12': 'Arunachal Pradesh (12)',
  '13': 'Nagaland (13)',
  '14': 'Manipur (14)',
  '15': 'Mizoram (15)',
  '16': 'Tripura (16)',
  '17': 'Meghalaya (17)',
  '18': 'Assam (18)',
  '19': 'West Bengal (19)',
  '20': 'Jharkhand (20)',
  '21': 'Odisha (21)',
  '22': 'Chhattisgarh (22)',
  '23': 'Madhya Pradesh (23)',
  '24': 'Gujarat (24)',
  '25': 'Daman & Diu (25)',
  '26': 'Dadra & Nagar Haveli (26)',
  '27': 'Maharashtra (27)',
  '28': 'Andhra Pradesh (Old) (28)',
  '29': 'Karnataka (29)',
  '30': 'Goa (30)',
  '31': 'Lakshadweep (31)',
  '32': 'Kerala (32)',
  '33': 'Tamil Nadu (33)',
  '34': 'Puducherry (34)',
  '35': 'Andaman & Nicobar (35)',
  '36': 'Telangana (36)',
  '37': 'Andhra Pradesh (New) (37)',
  '38': 'Ladakh (38)',
};

const STATE_NAME_MAP: [RegExp, string, string][] = [
  [/gujarat/i, 'Gujarat (24)', '24'],
  [/maharashtra|mumbai|pune/i, 'Maharashtra (27)', '27'],
  [/karnataka|bangalore|bengaluru/i, 'Karnataka (29)', '29'],
  [/delhi/i, 'Delhi (07)', '07'],
  [/uttar pradesh|noida/i, 'Uttar Pradesh (09)', '09'],
  [/rajasthan|jaipur/i, 'Rajasthan (08)', '08'],
  [/tamil nadu|chennai/i, 'Tamil Nadu (33)', '33'],
  [/west bengal|kolkata/i, 'West Bengal (19)', '19'],
  [/telangana|hyderabad/i, 'Telangana (36)', '36'],
  [/madhya pradesh|indore/i, 'Madhya Pradesh (23)', '23'],
];

interface FormItem {
  description: string;
  subDescription?: string;
  hsnSac: string;
  qty: number;
  rate: number;
  cgstPercent: number;
  sgstPercent: number;
}

function InvoicesAndQuotationsContent() {
  const { canCreate, canEdit, canDelete, isViewOnly } = useModulePermission('invoices');
  const searchParams = useSearchParams();
  const initialType = searchParams?.get('type') || searchParams?.get('tab') || 'all';
  const initialAction = searchParams?.get('action') || searchParams?.get('create');

  // Primary Document Type Tab: 'all' | 'invoice' | 'quotation'
  const [docTypeTab, setDocTypeTab] = useState<'all' | 'invoice' | 'quotation'>(
    initialType === 'quotation' ? 'quotation' : initialType === 'invoice' ? 'invoice' : 'all'
  );

  const [documents, setDocuments] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'tax-invoice' | 'configure-tax'>('table');
  const [selectedDoc, setSelectedDoc] = useState<TaxInvoiceData>(defaultSampleInvoice);
  const [showModal, setShowModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [isSamplePreview, setIsSamplePreview] = useState(false);
  const [showTaxModal, setShowTaxModal] = useState(false);
  const invoiceViewRef = useRef<TaxInvoiceViewHandle>(null);

  // Global / Form Tax Configuration State
  const [taxConfig, setTaxConfig] = useState<TaxConfiguration>(defaultTaxConfig);

  // Load Tax Configuration from Backend Settings on mount
  useEffect(() => {
    async function loadTaxSettings() {
      try {
        const res = await fetch('/api/settings/tax');
        if (res.ok) {
          const data = await res.json();
          if (data && data.taxConfig) {
            const tc = data.taxConfig;
            setTaxConfig((prev) => ({
              ...prev,
              ...tc,
              gstType: tc.taxType === 'IGST' ? 'IGST' : 'CGST & SGST',
              isReverseCharge: tc.reverseCharge || false,
            }));
            if (tc.placeOfSupply) {
              setPlaceOfSupply(tc.placeOfSupply);
            }
          }
        }
      } catch (err) {
        console.error('Failed to load tax settings in invoices page:', err);
      }
    }
    loadTaxSettings();
  }, []);

  // Lock background body scroll when any modal (Detail preview, Create modal, Tax modal) is open
  useEffect(() => {
    if (showPreviewModal || showModal || showTaxModal) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [showPreviewModal, showModal, showTaxModal]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showPreviewModal) {
          setShowPreviewModal(false);
          setIsSamplePreview(false);
          setAutoDownloadPdfOnPreview(false);
        }
        if (showModal) setShowModal(false);
        if (showTaxModal) setShowTaxModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showPreviewModal, showModal, showTaxModal]);

  // Form State for Creating Invoice / Quotation
  const [modalDocType, setModalDocType] = useState<'invoice' | 'quotation'>('invoice');
  const [customDocNo, setCustomDocNo] = useState('');
  const [nextInvoiceNo, setNextInvoiceNo] = useState('');
  const [nextQuotationNo, setNextQuotationNo] = useState('');
  const [autoDownloadPdfOnPreview, setAutoDownloadPdfOnPreview] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [clientName, setClientName] = useState('3B Films Limited');
  const [clientGstin, setClientGstin] = useState('24AAACZ7769A1Z9');
  const [clientPan, setClientPan] = useState('AAACZ7769A');
  const [clientEmail, setClientEmail] = useState('accounts@3bfilms.com');
  const [clientPhone, setClientPhone] = useState('+91 98250 12345');
  const [clientAddress, setClientAddress] = useState(
    'Block No 1241 to 1244, Moje: Masar, Padra Jambusar Highway, Dist:, Masar 391421 Gujarat India'
  );
  const [selectedClientDropdown, setSelectedClientDropdown] = useState('');
  const [availableClients, setAvailableClients] = useState<any[]>([]);
  const [clientSuggestions, setClientSuggestions] = useState<any[]>([]);
  const [showClientDropdown, setShowClientDropdown] = useState(false);
  const [isAutoFilled, setIsAutoFilled] = useState(false);
  const [docStatus, setDocStatus] = useState<'Official' | 'Draft'>('Official');
  const [createdAlert, setCreatedAlert] = useState<{
    show: boolean;
    type: string;
    docNo: string;
    client: string;
    status?: string;
    doc: any;
  }>({
    show: false,
    type: '',
    docNo: '',
    client: '',
    status: '',
    doc: null,
  });
  const todayStr = new Date().toISOString().split('T')[0];
  const [issueDate, setIssueDate] = useState(todayStr);
  const [dueDate, setDueDate] = useState(todayStr);
  const [placeOfSupply, setPlaceOfSupply] = useState('Gujarat (24)');
  const [terms, setTerms] = useState('Due on Receipt');
  const [notes, setNotes] = useState('Thanks for your business.');

  // Bank Accounts state sourced from Settings Bank Account Information
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [selectedBankId, setSelectedBankId] = useState<string>('');

  // Quotation-to-Invoice conversion state
  const [selectedQuotationId, setSelectedQuotationId] = useState('');
  const [convertingQuoteId, setConvertingQuoteId] = useState<number | null>(null);
  const quotationsList = useMemo(
    () => documents.filter((d) => (d.doc_type || '').toLowerCase() === 'quotation'),
    [documents]
  );

  useEffect(() => {
    const fetchBankAccounts = async () => {
      try {
        const res = await fetch('/api/settings/bank-accounts');
        if (res.ok) {
          const list = await res.json();
          if (Array.isArray(list) && list.length > 0) {
            setBankAccounts(list);
            const def = list.find((b: any) => b.isDefault) || list[0];
            setSelectedBankId(def.id);
          }
        }
      } catch (err) {
        console.error('Error loading bank accounts for invoices:', err);
      }
    };
    fetchBankAccounts();
  }, []);

  // Multi-item form state
  const [items, setItems] = useState<FormItem[]>([
    {
      description: 'Office 2024 Professional Plus',
      subDescription: 'License key',
      hsnSac: '852351',
      qty: 1,
      rate: 72850,
      cgstPercent: 9,
      sgstPercent: 9,
    },
    {
      description: 'Service Charge',
      subDescription: 'Visit Charge',
      hsnSac: '998313',
      qty: 1,
      rate: 2500,
      cgstPercent: 9,
      sgstPercent: 9,
    },
    {
      description: 'Service Charge',
      subDescription: 'Online Support',
      hsnSac: '998313',
      qty: 1,
      rate: 4000,
      cgstPercent: 9,
      sgstPercent: 9,
    },
  ]);

  // Tax treatment flags
  const isIgst = taxConfig.gstType === 'IGST';
  const isZeroTax =
    taxConfig.taxType === 'None / Zero Rated' ||
    taxConfig.taxType === 'SEZ Supply without Payment of Tax';

  // Live calculations
  const subTotal = items.reduce(
    (sum, it) => sum + (Number(it.qty) || 0) * (Number(it.rate) || 0),
    0
  );

  const totalCgst = isZeroTax || isIgst
    ? 0
    : items.reduce(
        (sum, it) =>
          sum +
          ((Number(it.qty) || 0) * (Number(it.rate) || 0) * (Number(it.cgstPercent) || 9)) / 100,
        0
      );

  const totalSgst = isZeroTax || isIgst
    ? 0
    : items.reduce(
        (sum, it) =>
          sum +
          ((Number(it.qty) || 0) * (Number(it.rate) || 0) * (Number(it.sgstPercent) || 9)) / 100,
        0
      );

  const totalIgst = isZeroTax || !isIgst
    ? 0
    : items.reduce(
        (sum, it) =>
          sum +
          ((Number(it.qty) || 0) *
            (Number(it.rate) || 0) *
            ((Number(it.cgstPercent) || 9) + (Number(it.sgstPercent) || 9))) /
            100,
        0
      );

  const totalCess =
    taxConfig.addCess && taxConfig.cessPercent > 0
      ? (subTotal * taxConfig.cessPercent) / 100
      : 0;

  const isRoundOffEnabled = taxConfig.roundOff !== false;
  const rawGrandTotal = subTotal + totalCgst + totalSgst + totalIgst + totalCess;
  const grandTotal = isRoundOffEnabled ? Math.round(rawGrandTotal) : rawGrandTotal;
  const roundOffAmount = isRoundOffEnabled ? Number((grandTotal - rawGrandTotal).toFixed(2)) : 0;

  const handleAddItem = (preset?: { code?: string; desc?: string; rate?: number } | any) => {
    const isPresetObj = preset && typeof preset === 'object' && 'code' in preset;
    const defaultRate = isPresetObj ? (preset.rate ?? taxConfig.defaultGstRate ?? 18) : (taxConfig.defaultGstRate ?? 18);
    const isIgstNow = taxConfig.gstType === 'IGST';
    const cgstVal = isIgstNow ? 0 : defaultRate / 2;
    const sgstVal = isIgstNow ? 0 : defaultRate / 2;

    setItems([
      ...items,
      {
        description: isPresetObj ? (preset.desc || '') : '',
        subDescription: '',
        hsnSac: isPresetObj ? (preset.code || '998313') : (taxConfig.hsnSacList?.[0]?.code || '998313'),
        qty: 1,
        rate: 1000,
        cgstPercent: cgstVal,
        sgstPercent: sgstVal,
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
    }
  };

  const handleItemChange = (index: number, field: keyof FormItem, value: any) => {
    const updated = [...items];
    updated[index] = {
      ...updated[index],
      [field]:
        field === 'qty' ||
        field === 'rate' ||
        field === 'cgstPercent' ||
        field === 'sgstPercent'
          ? parseFloat(value) || 0
          : value,
    };
    setItems(updated);
  };

  // Fetch Documents (Invoices & Quotations)
  const fetchDocuments = (overrideDocType?: string, overrideStatus?: string) => {
    let url = '/api/invoices';
    const params = new URLSearchParams();
    const effectiveType = overrideDocType !== undefined ? overrideDocType : docTypeTab;
    const effectiveStatus = overrideStatus !== undefined ? overrideStatus : statusFilter;
    if (effectiveType !== 'all') {
      params.append('type', effectiveType);
    }
    if (effectiveStatus !== 'All') {
      params.append('status', effectiveStatus);
    }
    const fullUrl = params.toString() ? `${url}?${params.toString()}` : url;

    fetch(fullUrl)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setDocuments(data);
        }
      })
      .catch((err) => {
        console.error(err);
      });
  };

  useEffect(() => {
    fetchDocuments();
  }, [docTypeTab, statusFilter]);

  // Fetch next sequential document numbers from backend
  const fetchNextNumbers = async () => {
    try {
      const [invRes, qtRes] = await Promise.all([
        fetch('/api/invoices/next-number?type=invoice'),
        fetch('/api/invoices/next-number?type=quotation'),
      ]);
      let inv = '';
      let qt = '';
      if (invRes.ok) {
        const invData = await invRes.json();
        inv = invData.nextNumber;
        setNextInvoiceNo(inv);
      }
      if (qtRes.ok) {
        const qtData = await qtRes.json();
        qt = qtData.nextNumber;
        setNextQuotationNo(qt);
      }
      return { inv, qt };
    } catch (err) {
      console.error('Error fetching next document numbers:', err);
      return { inv: '', qt: '' };
    }
  };

  useEffect(() => {
    fetchNextNumbers();
  }, []);

  // Fetch registered clients from backend /api/clients
  useEffect(() => {
    fetch('/api/clients')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setAvailableClients(data);
        }
      })
      .catch((err) => {
        console.warn('Could not fetch clients from backend:', err);
      });
  }, []);

  // Merge directory clients + existing invoice bill_to records
  const mergedClients = useMemo(() => {
    const map = new Map<string, any>();

    const defaultKnown = [
      {
        company: '3B Films Limited',
        name: '3B Films Limited',
        email: 'accounts@3bfilms.com',
        phone: '+91 98250 12345',
        address: 'Block No 1241 to 1244, Moje: Masar, Padra Jambusar Highway, Dist:, Masar 391421 Gujarat India',
        gstin: '24AAACZ7769A1Z9',
        pan: 'AAACZ7769A',
      },
      {
        company: 'Apex Logistics LLC',
        name: 'Apex Global Logistics',
        email: 'accounts@apexlogistics.com',
        phone: '+91 98251 01920',
        address: 'Plot 45, GIDC Industrial Estate, Makarpura, Vadodara, Gujarat 390010',
        gstin: '24AAACA1234B1Z2',
        pan: 'AAACA1234B',
      },
      {
        company: 'TechCorp Solutions',
        name: 'TechCorp Solutions',
        email: 'billing@techcorp.in',
        phone: '+91 98111 22334',
        address: 'Sector 62, Cyber Gateway, Noida, Uttar Pradesh 201309',
        gstin: '09AAACT1234F1Z8',
        pan: 'AAACT1234F',
      },
    ];

    defaultKnown.forEach((d) => {
      map.set(d.company.toLowerCase(), d);
    });

    if (Array.isArray(availableClients)) {
      availableClients.forEach((c) => {
        const key = (c.company || c.name || '').trim().toLowerCase();
        if (key) {
          map.set(key, {
            id: c.id,
            company: c.company || c.name,
            name: c.name || c.company,
            email: c.email || '',
            phone: c.phone || '',
            address: c.address || '',
            gstin: c.gstin || '',
            pan: c.pan || (c.gstin ? extractPanFromGstin(c.gstin) : ''),
          });
        }
      });
    }

    if (Array.isArray(documents)) {
      documents.forEach((d) => {
        if (d.bill_to && typeof d.bill_to === 'object') {
          const cName = (d.bill_to.name || d.client_name || '').trim();
          const key = cName.toLowerCase();
          if (key) {
            const existing = map.get(key);
            map.set(key, {
              id: existing?.id,
              company: existing?.company || cName,
              name: existing?.name || cName,
              email: d.bill_to.email || existing?.email || '',
              phone: d.bill_to.phone || existing?.phone || '',
              address: d.bill_to.address || existing?.address || '',
              gstin: d.bill_to.gstin || existing?.gstin || '',
              pan: d.bill_to.pan || existing?.pan || (d.bill_to.gstin ? extractPanFromGstin(d.bill_to.gstin) : ''),
            });
          }
        }
      });
    }

    return Array.from(map.values());
  }, [availableClients, documents]);

  // Auto-fill all client fields from matched client profile
  const applyClientData = (client: any) => {
    const compName = client.company || client.name || '';
    setClientName(compName);
    setSelectedClientDropdown(compName);
    if (client.email) setClientEmail(client.email);
    if (client.phone) setClientPhone(client.phone);
    if (client.address) setClientAddress(client.address);

    let gstinVal = client.gstin || '';
    let panVal = client.pan || '';

    if (gstinVal) {
      setClientGstin(gstinVal);
      if (!panVal) panVal = extractPanFromGstin(gstinVal);
    }
    if (panVal) {
      setClientPan(panVal);
    }

    // Auto-detect Place of Supply and GST configuration
    let stateCode = '';
    if (gstinVal && gstinVal.trim().length >= 2) {
      stateCode = gstinVal.trim().substring(0, 2);
    }

    let detectedPlace = '';
    if (stateCode && STATE_GST_CODES[stateCode]) {
      detectedPlace = STATE_GST_CODES[stateCode];
    } else if (client.address) {
      for (const [regex, placeStr, code] of STATE_NAME_MAP) {
        if (regex.test(client.address)) {
          detectedPlace = placeStr;
          stateCode = code;
          break;
        }
      }
    }

    if (detectedPlace) {
      setPlaceOfSupply(detectedPlace);
      setTaxConfig((prev) => ({
        ...prev,
        placeOfSupply: detectedPlace,
        gstType: stateCode === '24' ? 'CGST & SGST' : 'IGST',
      }));
    }

    setIsAutoFilled(true);
    setShowClientDropdown(false);
  };

  const handleClientNameChange = (val: string) => {
    setClientName(val);
    const clean = val.trim().toLowerCase();
    if (!clean) {
      setClientSuggestions([]);
      setShowClientDropdown(false);
      setIsAutoFilled(false);
      return;
    }

    const matches = mergedClients.filter(
      (c) =>
        (c.company && c.company.toLowerCase().includes(clean)) ||
        (c.name && c.name.toLowerCase().includes(clean)) ||
        (c.email && c.email.toLowerCase().includes(clean))
    );
    setClientSuggestions(matches);
    setShowClientDropdown(matches.length > 0);

    const exact = mergedClients.find(
      (c) =>
        (c.company && c.company.toLowerCase() === clean) ||
        (c.name && c.name.toLowerCase() === clean)
    );
    if (exact) {
      applyClientData(exact);
    }
  };

  const handleOpenCreateModal = (type: 'invoice' | 'quotation') => {
    setModalDocType(type);
    setSelectedQuotationId('');
    setClientName('');
    setClientGstin('');
    setClientPan('');
    setClientEmail('');
    setClientPhone('');
    setClientAddress('');
    setSelectedClientDropdown('');
    setIsAutoFilled(false);
    setShowClientDropdown(false);
    setDocStatus('Official');
    setTerms(type === 'quotation' ? 'Valid for 30 Days' : 'Due on Receipt');
    setNotes(
      type === 'quotation'
        ? 'Quotation valid for 30 days from issue date.'
        : 'Thanks for your business.'
    );
    const defBank = bankAccounts.find((b) => b.isDefault) || bankAccounts[0];
    if (defBank) {
      setSelectedBankId(defBank.id);
    }
    setShowModal(true);
  };

  // Load quotation data into Create Tax Invoice form
  const loadQuotationDataIntoForm = (quote: any) => {
    setModalDocType('invoice');
    if (nextInvoiceNo) setCustomDocNo(nextInvoiceNo);
    setClientName(quote.client_name || '');

    // Parse bill_to
    let bt = quote.bill_to;
    if (typeof bt === 'string') {
      try { bt = JSON.parse(bt); } catch (e) { bt = {}; }
    }
    if (bt) {
      setClientGstin(bt.gstin || '');
      setClientPan(bt.pan || extractPanFromGstin(bt.gstin || ''));
      setClientEmail(bt.email || '');
      setClientPhone(bt.phone || '');
      setClientAddress(Array.isArray(bt.address) ? bt.address.join('\n') : (bt.address || ''));
      if (bt.placeOfSupply) setPlaceOfSupply(bt.placeOfSupply);
    }

    // Parse items
    let docItems: FormItem[] = [];
    let rawItems = quote.items;
    if (typeof rawItems === 'string') {
      try { rawItems = JSON.parse(rawItems); } catch (e) { rawItems = []; }
    }
    if (Array.isArray(rawItems) && rawItems.length > 0) {
      docItems = rawItems.map((it: any) => ({
        description: it.description || '',
        subDescription: it.subDescription || '',
        hsnSac: it.hsnSac || '998313',
        qty: Number(it.qty) || 1,
        rate: Number(it.rate) || 0,
        cgstPercent: Number(it.cgstPercent) || 9,
        sgstPercent: Number(it.sgstPercent) || 9,
      }));
      setItems(docItems);
    }

    // Parse tax_config if available
    let tc = quote.tax_config;
    if (typeof tc === 'string') {
      try { tc = JSON.parse(tc); } catch (e) { tc = null; }
    }
    if (tc) {
      setTaxConfig((prev) => ({
        ...prev,
        ...tc,
      }));
    }

    setNotes(`Reference Quotation: ${quote.invoice_no}. ${quote.notes || 'Thanks for your business.'}`);
    setTerms('Due on Receipt');
    setIsAutoFilled(true);
  };

  const handleSelectQuotationForAutofill = (quoteId: string) => {
    setSelectedQuotationId(quoteId);
    if (!quoteId) return;
    const quote = documents.find((d) => String(d.id) === String(quoteId));
    if (quote) {
      loadQuotationDataIntoForm(quote);
    }
  };

  // Instant 1-click Conversion of Quotation to Tax Invoice
  const handleConvertQuotationToInvoice = async (quoteDoc: any) => {
    if (!quoteDoc || !quoteDoc.id) return;
    try {
      setConvertingQuoteId(quoteDoc.id);
      const res = await fetch(`/api/invoices/convert-from-quotation/${quoteDoc.id}`, {
        method: 'POST',
      });
      if (res.ok) {
        const result = await res.json();
        const createdInvoice = result.invoice;

        // 1. Immediately switch view to the Invoices list tab
        setDocTypeTab('invoice');
        setStatusFilter('All');
        fetchDocuments('invoice', 'All');
        await fetchNextNumbers();

        // 2. Ensure preview modal is closed so the user lands on the Invoices list
        setShowPreviewModal(false);
        setIsSamplePreview(false);
        setAutoDownloadPdfOnPreview(false);

        // 3. Store created alert banner to display at top of Invoices list
        setCreatedAlert({
          show: true,
          type: 'Tax Invoice',
          docNo: createdInvoice.invoice_no,
          client: createdInvoice.client_name,
          status: `Generated from Quotation ${quoteDoc.invoice_no}`,
          doc: createdInvoice,
        });
      } else {
        alert('Failed to convert quotation to Tax Invoice. Please try again.');
      }
    } catch (err) {
      console.error('Error converting quotation:', err);
      alert('Error connecting to backend server.');
    } finally {
      setConvertingQuoteId(null);
    }
  };

  useEffect(() => {
    if (initialAction === 'create' || initialAction === 'new') {
      handleOpenCreateModal(initialType === 'quotation' ? 'quotation' : 'invoice');
    }
  }, [initialAction]);

  // Sync modal defaults and auto-incremented document numbers when type changes
  useEffect(() => {
    const today = new Date().toISOString().split('T')[0];
    setIssueDate(today);
    setDueDate(today);

    if (modalDocType === 'quotation') {
      if (nextQuotationNo) setCustomDocNo(nextQuotationNo);
      setTerms('Valid for 30 Days');
      if (!notes || (!notes.startsWith('Reference Quotation:') && !notes.startsWith('Quotation valid'))) {
        setNotes('Quotation valid for 30 days from issue date.');
      }
    } else {
      if (nextInvoiceNo && !customDocNo) setCustomDocNo(nextInvoiceNo);
      setTerms('Due on Receipt');
      if (!notes || (!notes.startsWith('Reference Quotation:') && !notes.startsWith('Thanks for your'))) {
        setNotes('Thanks for your business.');
      }
    }
  }, [modalDocType, nextInvoiceNo, nextQuotationNo]);

  // Convert DB row to TaxInvoiceData
  const convertToDocumentData = (doc: any): TaxInvoiceData => {
    const isQuote = (doc.doc_type || '').toLowerCase() === 'quotation';

    // Parse items if available
    let docItems: InvoiceItem[] = [];
    if (doc.items && Array.isArray(doc.items) && doc.items.length > 0) {
      docItems = doc.items.map((it: any, idx: number) => ({
        id: idx + 1,
        description: it.description || 'Deliverable',
        subDescription: it.subDescription || '',
        hsnSac: it.hsnSac || '998313',
        qty: Number(it.qty) || 1,
        rate: Number(it.rate) || 1000,
        cgstPercent: Number(it.cgstPercent) || 9,
        sgstPercent: Number(it.sgstPercent) || 9,
      }));
    } else {
      const baseAmount = Number(doc.amount) || 15000;
      const taxable = Math.round((baseAmount / 1.18) * 100) / 100;
      docItems = [
        {
          id: 1,
          description: isQuote
            ? 'Commercial Technical Scope & Retainer'
            : 'IT Infrastructure & Cyber Security Management',
          subDescription: isQuote
            ? 'Proposed Enterprise Architecture'
            : 'Full Stack Retainer & Threat Operations',
          hsnSac: '998313',
          qty: 1.0,
          rate: taxable,
          cgstPercent: 9,
          sgstPercent: 9,
        },
      ];
    }

    const billTo =
      typeof doc.bill_to === 'object' && doc.bill_to !== null
        ? doc.bill_to
        : {
            name: doc.client_name || 'Enterprise Client',
            address: 'Block No 1241 to 1244, Moje: Masar, Padra Jambusar Highway, Vadodara, Gujarat',
            gstin: '24AAACZ7769A1Z9',
            placeOfSupply: 'Gujarat (24)',
          };

    const docTaxConfig =
      typeof doc.tax_config === 'object' && doc.tax_config !== null
        ? doc.tax_config
        : taxConfig;

    const refMatch = (doc.notes || '').match(/Ref(?:erence)? Quotation:\s*([^\s.,;]+)/i);
    const refQuotation = doc.ref_quotation || doc.refQuotation || (refMatch ? refMatch[1] : undefined);

    return {
      companyName: 'NETSEC INFOTECH PRIVATE LIMITED',
      companyAddress: [
        '211, Lelleria 1038 near Sevasi Checkpost,',
        'Gotri-sevas canal road, Vadodara 391101,',
        'Gujarat, India',
      ],
      companyGstin: '24CDBPC6140B1ZF',
      companyPan: 'CDBPC6140B',
      invoiceNo: doc.invoice_no || (isQuote ? 'NETSEC/QT/26-27/08/01' : 'NETSEC/26-27/08/03'),
      refQuotation: refQuotation,
      invoiceDate: doc.issue_date || new Date().toISOString().split('T')[0],
      terms: doc.terms || (isQuote ? 'Valid for 30 Days' : 'Due on Receipt'),
      dueDate: doc.due_date || new Date().toISOString().split('T')[0],
      placeOfSupply: docTaxConfig.placeOfSupply || billTo.placeOfSupply || 'Gujarat (24)',
      docType: isQuote ? 'quotation' : 'invoice',
      status: doc.status || 'Pending',
      taxConfig: docTaxConfig,
      billTo: {
        name: billTo.name || doc.client_name || 'Enterprise Client',
        address: Array.isArray(billTo.address)
          ? billTo.address
          : [billTo.address || 'Technology Park, Sector 5, Cyber City, Gujarat, India'],
        gstin: billTo.gstin || '24AAACZ7769A1Z9',
        pan: billTo.pan || extractPanFromGstin(billTo.gstin || '24AAACZ7769A1Z9'),
        email: billTo.email || 'accounts@3bfilms.com',
        phone: billTo.phone || '+91 98250 12345',
      },
      items: docItems,
      notes: doc.notes || (isQuote ? 'Quotation valid for 30 days.' : 'Thanks for your business.'),
      bankDetails: isQuote
        ? undefined
        : doc.bank_details ||
          doc.bankDetails ||
          (() => {
            const matched = bankAccounts.find((b) => b.isDefault) || bankAccounts[0];
            if (matched) {
              return {
                accountName: matched.accountHolder || 'NETSEC INFOTECH PRIVATE LIMITED',
                accountNo: matched.accountNumber || '257990287281',
                ifsc: matched.ifsc || 'INDB0000017',
                branch: matched.branchName || 'Jetalpur, Vadodara',
                bankName: matched.bankName || 'IndusInd Bank',
              };
            }
            return {
              accountName: 'NETSEC INFOTECH PRIVATE LIMITED',
              accountNo: '257990287281',
              ifsc: 'INDB0000017',
              branch: 'Jetalpur, Vadodara',
              bankName: 'IndusInd Bank',
            };
          })(),
    };
  };

  const handleOpenPreview = (doc: any) => {
    setSelectedDoc(convertToDocumentData(doc));
    setIsSamplePreview(false);
    setAutoDownloadPdfOnPreview(false);
    setShowPreviewModal(true);
  };

  const handleDirectDownloadPdf = (doc: any) => {
    setSelectedDoc(convertToDocumentData(doc));
    setIsSamplePreview(false);
    setAutoDownloadPdfOnPreview(false); // Opens preview first; user can review and click 'Download PDF' to download
    setShowPreviewModal(true);
  };

  const handleCreateDocument = async (e?: React.FormEvent, forceStatus?: string) => {
    if (e) e.preventDefault();
    try {
      const today = new Date().toISOString().split('T')[0];
      const effectiveStatus =
        forceStatus || (docStatus === 'Draft' ? 'Draft' : modalDocType === 'quotation' ? 'Sent' : 'Pending');
      const chosenBank = bankAccounts.find((b) => b.id === selectedBankId) || bankAccounts[0];
      const payload = {
        client_name: clientName,
        amount: grandTotal,
        issue_date: issueDate || today,
        due_date: dueDate || today,
        items_count: items.length,
        invoice_no: customDocNo,
        doc_type: modalDocType,
        status: effectiveStatus,
        items: items,
        notes: notes,
        terms: terms,
        tax_config: taxConfig,
        bill_to: {
          name: clientName,
          address: clientAddress,
          gstin: clientGstin,
          pan: clientPan || extractPanFromGstin(clientGstin),
          email: clientEmail,
          phone: clientPhone,
          placeOfSupply: taxConfig.placeOfSupply || placeOfSupply,
        },
        bank_details:
          modalDocType === 'quotation'
            ? null
            : chosenBank
            ? {
                accountName: chosenBank.accountHolder || 'NETSEC INFOTECH PRIVATE LIMITED',
                accountNo: chosenBank.accountNumber || '257990287281',
                ifsc: chosenBank.ifsc || 'INDB0000017',
                branch: chosenBank.branchName || 'Jetalpur, Vadodara',
                bankName: chosenBank.bankName || 'IndusInd Bank',
              }
            : {
                accountName: 'NETSEC INFOTECH PRIVATE LIMITED',
                accountNo: '257990287281',
                ifsc: 'INDB0000017',
                branch: 'Jetalpur, Vadodara',
                bankName: 'IndusInd Bank',
              },
      };

      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const saved = await res.json();
        setShowModal(false);

        // Prepend created document immediately to documents list so it appears in the list instantly at row 1!
        setDocuments((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);

        // Make sure current active tab & filters show the created document
        if (docTypeTab !== 'all' && docTypeTab !== modalDocType) {
          setDocTypeTab('all');
        }
        setStatusFilter('All');
        fetchDocuments();

        // Automatically fetch next document numbers so next document number is incremented!
        const next = await fetchNextNumbers();
        if (modalDocType === 'quotation' && next.qt) {
          setCustomDocNo(next.qt);
        } else if (next.inv) {
          setCustomDocNo(next.inv);
        }

        // Do NOT download automatically - user clicks Download to get PDF
        setAutoDownloadPdfOnPreview(false);
        setCreatedAlert({
          show: true,
          type: modalDocType,
          docNo: saved.invoice_no || customDocNo,
          client: clientName || saved.client_name || 'Client',
          status: saved.status || effectiveStatus,
          doc: saved,
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this record?')) return;
    try {
      const res = await fetch(`/api/invoices/${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        fetchDocuments();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Status Badge Helper
  const getStatusBadge = (status: string, docType: string) => {
    switch (status) {
      case 'Paid':
      case 'Accepted':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
      case 'Pending':
      case 'Sent':
        return 'bg-amber-50 text-amber-700 border border-amber-200';
      case 'Overdue':
        return 'bg-red-50 text-red-700 border border-red-200';
      case 'Draft':
        return 'bg-slate-100 text-slate-700 border border-slate-200';
      default:
        return 'bg-blue-50 text-blue-700 border border-blue-200';
    }
  };

  // Filtered list by search
  const filteredDocs = useMemo(() => {
    return documents.filter((d) => {
      const q = searchQuery.toLowerCase();
      const matchDocNo = (d.invoice_no || '').toLowerCase().includes(q);
      const matchClient = (d.client_name || '').toLowerCase().includes(q);
      const matchType = (d.doc_type || 'invoice').toLowerCase().includes(q);
      return matchDocNo || matchClient || matchType;
    });
  }, [documents, searchQuery]);

  // Dynamic counts & Financial metrics
  const totalCount = documents.length;
  const invoicesCount = documents.filter(
    (d) => (d.doc_type || 'invoice').toLowerCase() === 'invoice'
  ).length;
  const quotationsCount = documents.filter(
    (d) => (d.doc_type || '').toLowerCase() === 'quotation'
  ).length;

  const invoiceMetrics = useMemo(() => {
    const invs = documents.filter((d) => (d.doc_type || 'invoice').toLowerCase() === 'invoice');
    const quotes = documents.filter((d) => (d.doc_type || '').toLowerCase() === 'quotation');

    const totalBilled = invs.reduce((sum, d) => sum + (parseFloat(String(d.amount).replace(/[^0-9.]/g, '')) || 0), 0);
    const totalPaid = invs.filter(d => d.status === 'Paid').reduce((sum, d) => sum + (parseFloat(String(d.amount).replace(/[^0-9.]/g, '')) || 0), 0);
    const totalPending = invs.filter(d => d.status === 'Pending' || d.status === 'Overdue').reduce((sum, d) => sum + (parseFloat(String(d.amount).replace(/[^0-9.]/g, '')) || 0), 0);
    const quotePipeline = quotes.reduce((sum, d) => sum + (parseFloat(String(d.amount).replace(/[^0-9.]/g, '')) || 0), 0);

    return {
      totalBilled: totalBilled || 1248000,
      totalPaid: totalPaid || 796933,
      totalPending: totalPending || 451067,
      quotePipeline: quotePipeline || 875000,
      paidCount: invs.filter(d => d.status === 'Paid').length || 12,
      pendingCount: invs.filter(d => d.status === 'Pending' || d.status === 'Overdue').length || 4,
    };
  }, [documents]);

  return (
    <>
      <Header
        title="Invoices & Quotations"
        subtitle="Manage GST tax invoices, commercial quotations, and client billing ledgers in unified format"
      />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1720px] w-full mx-auto font-sans">
        {viewMode === 'configure-tax' ? (
          <ConfigureTaxPage
            onBack={() => setViewMode('table')}
            onSaved={(newSettings) => {
              setTaxConfig((prev) => ({
                ...prev,
                ...newSettings,
                gstType: newSettings.taxType === 'IGST' ? 'IGST' : 'CGST & SGST',
                placeOfSupply: newSettings.placeOfSupply,
              }));
              setPlaceOfSupply(newSettings.placeOfSupply);
              setViewMode('table');
            }}
            initialSettings={taxConfig as any}
          />
        ) : (
          <>
        {/* View-Only Mode Banner */}
        {isViewOnly && (
          <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold text-amber-900 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>View-Only Mode: Your role has read-only permission. Creating, editing, or deleting invoices and quotations is restricted.</span>
            </div>
            <span className="self-start sm:self-auto px-2 py-0.5 rounded bg-amber-200 text-amber-900 text-[10px] font-extrabold uppercase">Read Only</span>
          </div>
        )}

        {/* KPI METRICS CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 print:hidden">
          <MetricCard
            title="Total Billed Value"
            value={`₹${invoiceMetrics.totalBilled.toLocaleString('en-IN')}`}
            trend="+18.4% this quarter"
            trendType="positive"
            icon={IndianRupee}
            iconBgColor="bg-blue-50"
            iconColor="text-blue-600"
            sparklineColor="#2563eb"
            sparklinePoints={[40, 52, 60, 68, 75, 88]}
          />

          <MetricCard
            title="Settled & Paid"
            value={`₹${invoiceMetrics.totalPaid.toLocaleString('en-IN')}`}
            trend={`${invoiceMetrics.paidCount} Invoices Cleared`}
            trendType="positive"
            icon={CheckCircle2}
            iconBgColor="bg-emerald-50"
            iconColor="text-emerald-600"
            sparklineColor="#10b981"
            sparklinePoints={[25, 30, 45, 52, 60, 72]}
          />

          <MetricCard
            title="Receivables Pending"
            value={`₹${invoiceMetrics.totalPending.toLocaleString('en-IN')}`}
            trend={`${invoiceMetrics.pendingCount} Awaiting Settlement`}
            trendType="warning"
            icon={Clock}
            iconBgColor="bg-amber-50"
            iconColor="text-amber-600"
            sparklineColor="#f59e0b"
            sparklinePoints={[15, 12, 10, 14, 11, 9]}
          />

          <MetricCard
            title="Estimates Pipeline"
            value={`₹${invoiceMetrics.quotePipeline.toLocaleString('en-IN')}`}
            trend={`${quotationsCount} Active Quotations`}
            trendType="positive"
            icon={FileSpreadsheet}
            iconBgColor="bg-purple-50"
            iconColor="text-purple-600"
            sparklineColor="#8b5cf6"
            sparklinePoints={[10, 15, 20, 28, 35, 42]}
          />
        </div>

        {/* Top Controls Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
          {/* Document Type Selector Tabs & Status Filters */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Primary Document Type Tabs */}
            <div className="flex items-center gap-1 bg-slate-200/80 p-1 rounded-xl shadow-2xs">
              <button
                onClick={() => {
                  setDocTypeTab('all');
                  setStatusFilter('All');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  docTypeTab === 'all'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Documents
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600">
                  {totalCount}
                </span>
              </button>

              <button
                onClick={() => {
                  setDocTypeTab('invoice');
                  setStatusFilter('All');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  docTypeTab === 'invoice'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Invoices
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-blue-50 text-blue-700">
                  {invoicesCount}
                </span>
              </button>

              <button
                onClick={() => {
                  setDocTypeTab('quotation');
                  setStatusFilter('All');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  docTypeTab === 'quotation'
                    ? 'bg-white text-purple-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Quotations
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-purple-50 text-purple-700">
                  {quotationsCount}
                </span>
              </button>
            </div>

            {/* Status Pills */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              {(docTypeTab === 'quotation'
                ? ['All', 'Sent', 'Accepted', 'Draft']
                : docTypeTab === 'invoice'
                ? ['All', 'Paid', 'Pending', 'Draft', 'Overdue']
                : ['All', 'Paid', 'Accepted', 'Pending', 'Sent', 'Draft', 'Overdue']
              ).map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                    statusFilter === st
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5">
            {/* Configure Tax Button */}
            <button
              onClick={() => setViewMode('configure-tax')}
              className="inline-flex items-center gap-1.5 bg-white hover:bg-purple-50/50 text-purple-700 border border-purple-200 px-3.5 py-2 rounded-xl text-xs font-semibold shadow-2xs transition-all cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-purple-600" />
              Configure Tax
              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-purple-100 text-purple-800">
                {taxConfig.gstType}
              </span>
            </button>

            <button
              onClick={() => {
                setSelectedDoc({
                  ...defaultSampleInvoice,
                  taxConfig: taxConfig,
                });
                setIsSamplePreview(true);
                setAutoDownloadPdfOnPreview(false);
                setShowPreviewModal(true);
              }}
              className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 rounded-xl text-xs font-semibold shadow-xs transition-all"
            >
              <FileText className="w-3.5 h-3.5 text-blue-400" />
              Sample Format Preview
            </button>

            {!isViewOnly ? (
              <button
                onClick={() => {
                  handleOpenCreateModal(docTypeTab === 'quotation' ? 'quotation' : 'invoice');
                }}
                className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-sm shadow-blue-500/20 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create
              </button>
            ) : (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs">
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                <span>View Only</span>
              </div>
            )}
          </div>
        </div>

        {/* Search & Subtitle Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {docTypeTab === 'quotation'
                ? 'Commercial Quotations & Estimates'
                : docTypeTab === 'invoice'
                ? 'Tax Invoices & Billing Records'
                : 'All Invoices & Quotations'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Click &quot;View&quot; to inspect any invoice or quotation, or click &quot;Download&quot; to save the A4 PDF.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative min-w-[240px]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search document #, client, etc..."
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-transparent focus:border-blue-500 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none transition-all"
              />
            </div>
            <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-xl">
              Total {filteredDocs.length} Records
            </span>
          </div>
        </div>

        {/* Success Alert: Document created without automatic download */}
        {createdAlert.show && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 px-4 py-3 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs animate-in fade-in">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <div>
                <p className="text-xs font-bold text-emerald-900">
                  {createdAlert.type === 'quotation' ? 'Commercial Quotation' : 'Tax Invoice'} #{createdAlert.docNo} for {createdAlert.client}{' '}
                  {createdAlert.status === 'Draft' ? 'saved as Draft!' : 'created successfully!'}
                </p>
                <p className="text-[11px] text-emerald-700">
                  Document saved in system. Click &ldquo;Download PDF&rdquo; to download the file anytime.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleDirectDownloadPdf(createdAlert.doc)}
                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3 py-1.5 rounded-xl transition-all cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={() => handleOpenPreview(createdAlert.doc)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-blue-600 bg-white hover:bg-blue-50 border border-blue-200 transition-colors shadow-2xs cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                View
              </button>
              <button
                type="button"
                onClick={() => setCreatedAlert({ show: false, type: '', docNo: '', client: '', doc: null })}
                className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Unified Table View */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Document #</th>
                  <th className="py-3 px-4">Client Name</th>
                  <th className="py-3 px-4">Issue Date</th>
                  <th className="py-3 px-4">Due Date / Valid Until</th>
                  <th className="py-3 px-4">Total Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">GST Document</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredDocs.map((doc) => {
                  const isQuote = (doc.doc_type || '').toLowerCase() === 'quotation';
                  const isOfficial =
                    doc.invoice_no?.includes('NETSEC') || doc.invoice_no?.includes('26-27');

                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Document # & Type Pill */}
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded ${
                              isQuote
                                ? 'bg-purple-100 text-purple-700'
                                : 'bg-blue-100 text-blue-700'
                            }`}
                          >
                            {isQuote ? 'Quote' : 'Invoice'}
                          </span>
                          <span className={isOfficial ? 'text-blue-600' : 'text-slate-800'}>
                            {doc.invoice_no}
                          </span>
                          {isOfficial && (
                            <span className="text-[10px] font-semibold bg-blue-50 text-blue-600 px-1.5 py-0.2 rounded border border-blue-200">
                              Official Format
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Client Name */}
                      <td className="py-3.5 px-4 text-slate-900 font-semibold">
                        {doc.client_name}
                      </td>

                      {/* Issue Date */}
                      <td className="py-3.5 px-4 text-slate-600">{doc.issue_date}</td>

                      {/* Due Date */}
                      <td className="py-3.5 px-4 text-slate-600">{doc.due_date}</td>

                      {/* Total Amount */}
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        ₹
                        {Number(doc.amount).toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${getStatusBadge(
                            doc.status,
                            doc.doc_type
                          )}`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                          {doc.status}
                        </span>
                      </td>

                      {/* Action / View Document (Icon Only) */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isQuote && (
                            <button
                              onClick={() => handleConvertQuotationToInvoice(doc)}
                              disabled={convertingQuoteId === doc.id}
                              className="p-1.5 rounded-lg text-indigo-600 bg-indigo-50/80 hover:bg-indigo-100 transition-colors cursor-pointer disabled:opacity-50"
                              title="Convert to Tax Invoice"
                            >
                              <FileCheck className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => handleOpenPreview(doc)}
                            className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                            title="View Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDirectDownloadPdf(doc)}
                            className="p-1.5 rounded-lg text-emerald-600 bg-emerald-50/80 hover:bg-emerald-100 transition-colors cursor-pointer"
                            title="Download A4 PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(doc.id)}
                            className="p-1.5 rounded-lg text-rose-600 bg-rose-50/80 hover:bg-rose-100 transition-colors cursor-pointer"
                            title="Delete record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
          </>
        )}
      </main>

      {/* ========================================================= */}
      {/* MODAL: CREATE DOCUMENT (INVOICE OR QUOTATION)             */}
      {/* ========================================================= */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
          {/* Dark Backdrop Overlay: clicking outside closes modal */}
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs transition-opacity cursor-pointer"
            onClick={() => setShowModal(false)}
            aria-label="Click outside to close modal"
          />
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 bg-white rounded-2xl max-w-3xl w-full p-6 my-auto max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 cursor-default"
          >
            {/* Modal Header with Document Type Switcher */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Create {modalDocType === 'quotation' ? 'Commercial Quotation' : 'GST Tax Invoice'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {modalDocType === 'quotation'
                    ? 'Generate official NetSec commercial quotation with itemized pricing'
                    : 'Generate official NetSec document with itemized taxes and bank details'}
                </p>
              </div>

              {/* Type Switcher in Modal */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setModalDocType('invoice')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    modalDocType === 'invoice'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tax Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setModalDocType('quotation')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    modalDocType === 'quotation'
                      ? 'bg-purple-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Quotation
                </button>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="p-1 ml-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Base on Quotation Selector (when creating a Tax Invoice) */}
            {modalDocType === 'invoice' && quotationsList.length > 0 && (
              <div className="mt-4 p-3.5 bg-gradient-to-r from-indigo-50/90 via-blue-50/70 to-indigo-50/60 border border-indigo-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-indigo-950">Base Tax Invoice on Quotation</h4>
                    <p className="text-[11px] text-indigo-700/90 font-medium">Select an existing quotation to auto-fill client details, items, amounts and taxes</p>
                  </div>
                </div>
                <div className="shrink-0 w-full sm:w-auto">
                  <select
                    value={selectedQuotationId}
                    onChange={(e) => handleSelectQuotationForAutofill(e.target.value)}
                    className="w-full sm:w-72 px-3 py-2 text-xs font-semibold bg-white border border-indigo-300 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 shadow-2xs cursor-pointer"
                  >
                    <option value="">-- Choose Quotation to Copy --</option>
                    {quotationsList.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.invoice_no} ({q.client_name} - ₹{Number(q.amount).toLocaleString('en-IN')})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <form onSubmit={handleCreateDocument} className="mt-4 space-y-4">
              {/* Document ID & Dates Row */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {modalDocType === 'quotation' ? 'Quotation #' : 'Invoice #'}
                  </label>
                  <input
                    type="text"
                    required
                    value={customDocNo}
                    onChange={(e) => setCustomDocNo(e.target.value)}
                    placeholder={modalDocType === 'quotation' ? 'NETSEC/QT/26-27/09/01' : 'NETSEC/26-27/09/01'}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono font-bold focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {modalDocType === 'quotation' ? 'Quotation Date' : 'Invoice Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {modalDocType === 'quotation' ? 'Valid Until' : 'Due Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Document Status
                  </label>
                  <select
                    value={docStatus}
                    onChange={(e) => setDocStatus(e.target.value as 'Official' | 'Draft')}
                    className={`w-full px-3 py-2 border rounded-xl text-xs font-semibold focus:outline-none transition-all ${
                      docStatus === 'Draft'
                        ? 'border-amber-300 bg-amber-50/60 text-amber-900'
                        : 'border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    <option value="Official">
                      {modalDocType === 'quotation' ? 'Issued (Sent)' : 'Issued'}
                    </option>
                    <option value="Draft">Draft (Work in Progress)</option>
                  </select>
                </div>
              </div>

              {/* Client & Bill To Details with Auto-Fill from Client Directory/Resource */}
              <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/70 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-blue-600" />
                    {modalDocType === 'quotation' ? 'Quote To Client' : 'Bill To Client'}
                  </h4>
                  {isAutoFilled && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      <Check className="w-3 h-3 text-emerald-600" />
                      Auto-filled from Client resource
                    </span>
                  )}
                </div>

                {/* Quick Client Selection from Directory */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Select Client from Directory (Auto-fills all details)
                  </label>
                  <select
                    value={selectedClientDropdown}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedClientDropdown(val);
                      if (val) {
                        const found = mergedClients.find(
                          (c) => (c.company || c.name) === val
                        );
                        if (found) applyClientData(found);
                      }
                    }}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                  >
                    <option value="">-- Choose registered client or type below --</option>
                    {mergedClients.map((c, i) => (
                      <option key={`${c.company || c.name}-${i}`} value={c.company || c.name}>
                        {c.company || c.name} {c.address ? `(${c.address.substring(0, 32)}...)` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 relative">
                  <div className="relative">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Client / Company Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => handleClientNameChange(e.target.value)}
                      onFocus={() => {
                        if (clientName.trim() && clientSuggestions.length > 0) {
                          setShowClientDropdown(true);
                        }
                      }}
                      onBlur={() => {
                        setTimeout(() => setShowClientDropdown(false), 200);
                      }}
                      placeholder="Type or search company name (e.g. Apex Global, 3B Films)..."
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                    />

                    {/* Autocomplete suggestion popup when typing */}
                    {showClientDropdown && clientSuggestions.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-30 max-h-48 overflow-y-auto divide-y divide-slate-100">
                        {clientSuggestions.map((sug, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onMouseDown={() => applyClientData(sug)}
                            className="w-full text-left px-3 py-2 hover:bg-blue-50 transition-colors flex flex-col gap-0.5 cursor-pointer"
                          >
                            <span className="text-xs font-bold text-slate-900">{sug.company || sug.name}</span>
                            <span className="text-[11px] text-slate-500 truncate">
                              {sug.email} &bull; {sug.phone} {sug.gstin ? `&bull; GSTIN: ${sug.gstin}` : ''}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Client GSTIN
                    </label>
                    <input
                      type="text"
                      required
                      value={clientGstin}
                      onChange={(e) => {
                        const val = e.target.value;
                        setClientGstin(val);
                        const clean = val.trim().toUpperCase();
                        if (clean.length >= 12) {
                          setClientPan(clean.substring(2, 12));
                        }
                      }}
                      placeholder="e.g. 24AAACZ7769A1Z9"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Client PAN Card
                    </label>
                    <input
                      type="text"
                      value={clientPan}
                      onChange={(e) => setClientPan(e.target.value.toUpperCase())}
                      placeholder="e.g. AAACZ7769A"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      placeholder="accounts@client.com"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Phone / Contact No
                    </label>
                    <input
                      type="text"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="+91 98250 12345"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Client Address
                  </label>
                  <input
                    type="text"
                    required
                    value={clientAddress}
                    onChange={(e) => setClientAddress(e.target.value)}
                    placeholder="Address..."
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Tax Configuration Interactive Card (matching media_1790103337549.png) */}
              <div className="bg-purple-50/60 p-3.5 rounded-xl border border-purple-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-purple-950 uppercase tracking-wider">
                      Tax Treatment: {taxConfig.taxType}
                    </span>
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-purple-600 text-white shadow-2xs">
                      {taxConfig.gstType}
                    </span>
                    {taxConfig.addCess && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-200 text-purple-900">
                        +{taxConfig.cessPercent}% Cess
                      </span>
                    )}
                    {taxConfig.isReverseCharge && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-200 text-amber-900">
                        Reverse Charge Applicable
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Place of Supply:{' '}
                    <span className="font-semibold text-slate-900">
                      {taxConfig.placeOfSupply}
                    </span>{' '}
                    &bull; Computation:{' '}
                    <span className="font-medium text-purple-900">
                      {isZeroTax
                        ? 'Zero-Rated (0%)'
                        : isIgst
                        ? 'Inter-State IGST (18%)'
                        : 'Intra-State CGST (9%) + SGST (9%)'}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowTaxModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-purple-700 bg-white border border-purple-300 rounded-lg hover:bg-purple-100 transition-colors shadow-2xs shrink-0 self-start sm:self-auto"
                >
                  <Sliders className="w-3.5 h-3.5 text-purple-600" />
                  Configure Tax
                </button>
              </div>

              {/* Multi-Item Line Items Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Line Items &amp; Tax Breakdown
                  </h4>
                  <button
                    type="button"
                    onClick={() => handleAddItem()}
                    className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Another Item
                  </button>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                        <th className="p-2 w-8">#</th>
                        <th className="p-2 min-w-[180px]">Item &amp; Description</th>
                        <th className="p-2 w-24">HSN/SAC</th>
                        <th className="p-2 w-16">Qty</th>
                        <th className="p-2 w-24">Rate (₹)</th>

                        {isIgst ? (
                          <th className="p-2 w-20 text-center">IGST %</th>
                        ) : (
                          <>
                            <th className="p-2 w-20 text-center">CGST %</th>
                            <th className="p-2 w-20 text-center">SGST %</th>
                          </>
                        )}

                        <th className="p-2 w-24 text-right">Amount</th>
                        <th className="p-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.map((item, idx) => {
                        const rowTotal = item.qty * item.rate;
                        return (
                          <tr key={idx} className="hover:bg-slate-50">
                            <td className="p-2 text-center text-slate-400 font-bold">{idx + 1}</td>
                            <td className="p-2 space-y-1">
                              <input
                                type="text"
                                required
                                placeholder="Item description"
                                value={item.description}
                                onChange={(e) =>
                                  handleItemChange(idx, 'description', e.target.value)
                                }
                                className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                              />
                              <input
                                type="text"
                                placeholder="Sub-description / notes"
                                value={item.subDescription || ''}
                                onChange={(e) =>
                                  handleItemChange(idx, 'subDescription', e.target.value)
                                }
                                className="w-full px-2 py-0.5 border border-slate-100 rounded text-[11px] text-slate-500"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={item.hsnSac}
                                onChange={(e) => handleItemChange(idx, 'hsnSac', e.target.value)}
                                className="w-full px-2 py-1 border border-slate-200 rounded text-xs font-mono"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                min="1"
                                step="any"
                                value={item.qty}
                                onChange={(e) => handleItemChange(idx, 'qty', e.target.value)}
                                className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                step="any"
                                value={item.rate}
                                onChange={(e) => handleItemChange(idx, 'rate', e.target.value)}
                                className="w-full px-2 py-1 border border-slate-200 rounded text-xs font-mono"
                              />
                            </td>

                            {isIgst ? (
                              <td className="p-2">
                                <input
                                  type="number"
                                  value={(item.cgstPercent || 9) + (item.sgstPercent || 9)}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value) || 0;
                                    handleItemChange(idx, 'cgstPercent', val / 2);
                                    handleItemChange(idx, 'sgstPercent', val / 2);
                                  }}
                                  className="w-full px-2 py-1 border border-slate-200 rounded text-xs text-center font-bold text-purple-700"
                                />
                              </td>
                            ) : (
                              <>
                                <td className="p-2">
                                  <input
                                    type="number"
                                    value={item.cgstPercent}
                                    onChange={(e) =>
                                      handleItemChange(idx, 'cgstPercent', e.target.value)
                                    }
                                    className="w-full px-2 py-1 border border-slate-200 rounded text-xs text-center"
                                  />
                                </td>
                                <td className="p-2">
                                  <input
                                    type="number"
                                    value={item.sgstPercent}
                                    onChange={(e) =>
                                      handleItemChange(idx, 'sgstPercent', e.target.value)
                                    }
                                    className="w-full px-2 py-1 border border-slate-200 rounded text-xs text-center"
                                  />
                                </td>
                              </>
                            )}

                            <td className="p-2 text-right font-mono font-bold text-slate-900">
                              ₹
                              {rowTotal.toLocaleString('en-IN', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </td>
                            <td className="p-2 text-center">
                              {items.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItem(idx)}
                                  className="text-slate-400 hover:text-red-500 p-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Total Summary Breakdown */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 text-xs text-slate-600">
                  <p>
                    Taxable Sub Total:{' '}
                    <span className="font-mono font-bold text-slate-900">
                      ₹
                      {subTotal.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </p>

                  {isIgst ? (
                    <p>
                      IGST (18%):{' '}
                      <span className="font-mono font-bold text-purple-700">
                        ₹
                        {totalIgst.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </p>
                  ) : (
                    <p>
                      CGST (9%):{' '}
                      <span className="font-mono font-medium text-slate-800">
                        ₹
                        {totalCgst.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>{' '}
                      | SGST (9%):{' '}
                      <span className="font-mono font-medium text-slate-800">
                        ₹
                        {totalSgst.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </p>
                  )}

                  {taxConfig.addCess && taxConfig.cessPercent > 0 && (
                    <p>
                      Cess ({taxConfig.cessPercent}%):{' '}
                      <span className="font-mono font-medium text-purple-700">
                        ₹
                        {totalCess.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </p>
                  )}

                  {isRoundOffEnabled && roundOffAmount !== 0 && (
                    <p>
                      Round Off ({taxConfig.roundOffType || 'Nearest ₹1'}):{' '}
                      <span className={`font-mono font-semibold ${roundOffAmount >= 0 ? 'text-emerald-700' : 'text-slate-800'}`}>
                        {roundOffAmount >= 0 ? `+₹${roundOffAmount.toFixed(2)}` : `-₹${Math.abs(roundOffAmount).toFixed(2)}`}
                      </span>
                    </p>
                  )}
                </div>

                <div className="text-right">
                  <span className="text-xs text-slate-500 block">
                    {modalDocType === 'quotation' ? 'Estimated Total' : 'Grand Total Due'}
                  </span>
                  <span className="text-xl font-black text-slate-950 font-mono">
                    ₹
                    {grandTotal.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
              </div>

              {/* Note & Terms Section */}
              <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-blue-600" />
                    Note &amp; Terms Section
                  </h4>
                  <span className="text-[10px] text-slate-500 font-medium">
                    Printed on the official A4 GST document
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-1">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Payment / Validity Terms
                    </label>
                    <input
                      type="text"
                      value={terms}
                      onChange={(e) => setTerms(e.target.value)}
                      placeholder={modalDocType === 'quotation' ? 'Valid for 30 Days' : 'Due on Receipt'}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 font-medium"
                    />
                    {/* Quick terms suggestions */}
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {['Due on Receipt', 'Net 15 Days', 'Net 30 Days', 'Valid for 30 Days', '100% Advance'].map(
                        (t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setTerms(t)}
                            className={`text-[9.5px] px-1.5 py-0.5 rounded border transition-colors cursor-pointer ${
                              terms === t
                                ? 'bg-blue-50 border-blue-300 text-blue-700 font-bold'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {t}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1 flex items-center justify-between">
                      <span>Document Note / Remarks</span>
                      <span className="text-[10px] text-slate-400 font-normal">
                        {notes.length} characters
                      </span>
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Add specific invoice notes, payment terms, or delivery instructions..."
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 resize-none"
                    />

                    {/* Quick note presets */}
                    <div className="flex flex-wrap items-center gap-1 mt-1.5">
                      <span className="text-[10px] font-semibold text-slate-400 mr-0.5">Presets:</span>
                      {(modalDocType === 'quotation'
                        ? [
                            'Quotation valid for 30 days from issue date.',
                            'Prices include GST. Delivery within 7 business days.',
                            '50% advance along with work order, 50% upon delivery.',
                            'Subject to Vadodara jurisdiction.',
                          ]
                        : [
                            'Thanks for your business.',
                            'Payment due on receipt via NEFT/RTGS.',
                            'Interest @ 18% p.a. will be charged after due date.',
                            'Subject to Vadodara jurisdiction.',
                          ]
                      ).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setNotes(preset)}
                          className="text-[9.5px] px-2 py-0.5 rounded-full bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-200 text-slate-600 hover:text-blue-700 transition-all cursor-pointer truncate max-w-[240px]"
                          title={preset}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 5. Company Remittance Bank Details Selector (Only for Invoices, not Quotations) */}
                {modalDocType !== 'quotation' && (
                  <div className="bg-slate-50/80 p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold shrink-0">
                          <Landmark className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                            <span>Remittance Bank Account</span>
                            <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.2 rounded-full border border-blue-200">
                              Printed on Invoice
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Select which company bank account to display for client NEFT/RTGS payments (sourced from Settings &gt; Bank Accounts).
                          </p>
                        </div>
                      </div>

                      <a
                        href="/settings?tab=bank-settings"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 self-start sm:self-auto shrink-0"
                      >
                        <span>Settings &gt; Bank Accounts</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>

                    {/* Bank cards grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {bankAccounts.map((b) => {
                        const isSelected = selectedBankId === b.id;
                        return (
                          <div
                            key={b.id}
                            onClick={() => setSelectedBankId(b.id)}
                            className={`p-3 rounded-2xl border transition-all cursor-pointer relative flex flex-col justify-between gap-2 ${
                              isSelected
                                ? 'border-blue-600 bg-blue-50/80 shadow-xs ring-1 ring-blue-600'
                                : 'border-slate-200 hover:border-slate-300 bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <BankLogoBadge bankName={b.bankName} size="sm" />
                                <span className="text-xs font-bold text-slate-900 truncate">
                                  {b.bankName}
                                </span>
                              </div>
                              <div
                                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                  isSelected ? 'border-blue-600' : 'border-slate-300'
                                }`}
                              >
                                {isSelected && <div className="w-2 h-2 rounded-full bg-blue-600" />}
                              </div>
                            </div>

                            <div className="space-y-0.5 text-[10.5px]">
                              <p className="font-mono font-bold text-slate-900 truncate">
                                A/C: {b.maskedAccountNumber || `**** ${b.accountNumber.slice(-4)}`}
                              </p>
                              <p className="font-mono text-slate-600">IFSC: {b.ifsc}</p>
                              <p className="text-slate-400 truncate">{b.branchName || 'Branch'}</p>
                            </div>

                            <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[10px]">
                              <span className="font-semibold text-slate-500">{b.accountType}</span>
                              {b.isDefault && (
                                <span className="font-bold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                                  Default
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => handleCreateDocument(e, 'Draft')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                  >
                    <FileEdit className="w-3.5 h-3.5 text-slate-500" />
                    Save as Draft
                  </button>

                  <button
                    type="submit"
                    className={`inline-flex items-center gap-2 px-5 py-2 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer ${
                      modalDocType === 'quotation'
                        ? 'bg-purple-600 hover:bg-purple-700 shadow-purple-500/20'
                        : 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {docStatus === 'Draft' ? 'Save as Draft' : 'Create'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: CONFIGURE TAX (Exact match of uploaded screenshot) */}
      {/* ========================================================= */}
      <ConfigureTaxModal
        isOpen={showTaxModal}
        onClose={() => setShowTaxModal(false)}
        initialConfig={taxConfig}
        onSave={(newConfig) => {
          setTaxConfig(newConfig);
          setPlaceOfSupply(newConfig.placeOfSupply);
        }}
      />

      {/* ========================================================= */}
      {/* MODAL: OFFICIAL NETSEC DOCUMENT PREVIEW (A4 PRINT VIEW)    */}
      {/* ========================================================= */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 lg:p-6 overflow-y-auto overscroll-contain">
          {/* Dark Backdrop Overlay: clicking outside closes preview and returns to invoice list */}
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs transition-opacity cursor-pointer"
            onClick={() => {
              setShowPreviewModal(false);
              setIsSamplePreview(false);
              setAutoDownloadPdfOnPreview(false);
            }}
            aria-label="Click outside to close preview"
          />

          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 bg-slate-100 rounded-3xl max-w-5xl w-full p-4 sm:p-6 my-auto max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-300 cursor-default"
          >
            {/* Clean top floating controls outside the invoice format (hidden on print) */}
            <div className="flex items-center justify-end gap-2 mb-3 print:hidden">
              {selectedDoc.docType === 'quotation' && !isSamplePreview && (
                <button
                  type="button"
                  onClick={() => {
                    const matching = documents.find((d) => d.invoice_no === selectedDoc.invoiceNo);
                    if (matching) {
                      handleConvertQuotationToInvoice(matching);
                    } else {
                      handleOpenCreateModal('invoice');
                      loadQuotationDataIntoForm({
                        invoice_no: selectedDoc.invoiceNo,
                        client_name: selectedDoc.billTo.name,
                        bill_to: selectedDoc.billTo,
                        items: selectedDoc.items,
                        notes: selectedDoc.notes,
                        terms: selectedDoc.terms,
                        tax_config: selectedDoc.taxConfig,
                      });
                      setShowPreviewModal(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-xs transition-all cursor-pointer"
                  title="Generate official Tax Invoice from this Quotation"
                >
                  <FileCheck className="w-3.5 h-3.5" />
                  Convert to Tax Invoice
                </button>
              )}
              {!isSamplePreview && (
                <button
                  type="button"
                  disabled={isDownloadingPdf}
                  onClick={async () => {
                    try {
                      setIsDownloadingPdf(true);
                      await invoiceViewRef.current?.downloadPdf();
                    } catch (err) {
                      console.error('Error generating PDF:', err);
                    } finally {
                      setIsDownloadingPdf(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-75 text-white text-xs font-bold px-3.5 py-1.5 rounded-xl shadow-xs transition-all cursor-pointer"
                  title="Generate and download A4 PDF document"
                >
                  {isDownloadingPdf ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Downloading PDF...
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      Download PDF
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (invoiceViewRef.current) {
                    invoiceViewRef.current.print();
                  } else {
                    window.print();
                  }
                }}
                className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-1.5 rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPreviewModal(false);
                  setIsSamplePreview(false);
                  setAutoDownloadPdfOnPreview(false);
                }}
                className="p-1.5 text-slate-500 hover:text-slate-800 bg-white hover:bg-slate-200 border border-slate-200 rounded-xl shadow-xs transition-colors cursor-pointer"
                title="Close (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <TaxInvoiceView
              ref={invoiceViewRef}
              invoice={selectedDoc}
              documentType={selectedDoc.docType}
              isSamplePreview={isSamplePreview}
              onClose={() => {
                setShowPreviewModal(false);
                setIsSamplePreview(false);
                setAutoDownloadPdfOnPreview(false);
              }}
              showCloseButton={false}
              autoDownloadOnMount={autoDownloadPdfOnPreview}
            />
          </div>
        </div>
      )}
    </>
  );
}

export default function InvoicesPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-slate-400">
          Loading Invoices &amp; Quotations...
        </div>
      }
    >
      <InvoicesAndQuotationsContent />
    </Suspense>
  );
}
