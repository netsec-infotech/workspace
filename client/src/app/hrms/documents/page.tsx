'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  FileText,
  Users,
  FolderOpen,
  Clock,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Plus,
  Download,
  Eye,
  Trash2,
  CheckCircle2,
  AlertCircle,
  FileCheck,
  Briefcase,
  GraduationCap,
  CreditCard,
  HeartPulse,
  Folder,
  X,
  UploadCloud,
} from 'lucide-react';

interface DocumentRecord {
  id: number;
  name: string;
  docIconColor: string;
  empId: string;
  employeeName: string;
  avatar: string;
  type: string;
  uploadDate: string;
  expiryDate: string;
  status: 'Verified' | 'Valid' | 'Expiring Soon' | 'Pending';
}

const initialDocumentsData: DocumentRecord[] = [
  {
    id: 1,
    name: 'Aadhaar Card',
    docIconColor: 'text-red-500 bg-red-50',
    empId: 'NSI001',
    employeeName: 'Himanshu Chavda',
    avatar: '',
    type: 'Identity Proof',
    uploadDate: '01 Oct 2026',
    expiryDate: '-',
    status: 'Verified',
  },
  {
    id: 2,
    name: 'PAN Card',
    docIconColor: 'text-blue-500 bg-blue-50',
    empId: 'NSI002',
    employeeName: 'Neha Sharma',
    avatar: '',
    type: 'Identity Proof',
    uploadDate: '12 Sep 2026',
    expiryDate: '-',
    status: 'Verified',
  },
  {
    id: 3,
    name: 'Offer Letter',
    docIconColor: 'text-blue-500 bg-blue-50',
    empId: 'NSI003',
    employeeName: 'Rahul Patel',
    avatar: '',
    type: 'Employment',
    uploadDate: '15 Aug 2026',
    expiryDate: '-',
    status: 'Verified',
  },
  {
    id: 4,
    name: 'Appointment Letter',
    docIconColor: 'text-red-500 bg-red-50',
    empId: 'NSI004',
    employeeName: 'Pooja Verma',
    avatar: '',
    type: 'Employment',
    uploadDate: '20 Aug 2026',
    expiryDate: '-',
    status: 'Verified',
  },
  {
    id: 5,
    name: 'Salary Slip - Sep 2026',
    docIconColor: 'text-teal-500 bg-teal-50',
    empId: 'NSI005',
    employeeName: 'Amit Mehta',
    avatar: '',
    type: 'Salary',
    uploadDate: '01 Oct 2026',
    expiryDate: '-',
    status: 'Verified',
  },
  {
    id: 6,
    name: 'Academic Certificate',
    docIconColor: 'text-purple-500 bg-purple-50',
    empId: 'NSI006',
    employeeName: 'Karan Shah',
    avatar: '',
    type: 'Education',
    uploadDate: '10 Aug 2026',
    expiryDate: '-',
    status: 'Verified',
  },
  {
    id: 7,
    name: 'Experience Letter',
    docIconColor: 'text-blue-500 bg-blue-50',
    empId: 'NSI007',
    employeeName: 'Priya Desai',
    avatar: '',
    type: 'Experience',
    uploadDate: '05 Sep 2026',
    expiryDate: '-',
    status: 'Verified',
  },
  {
    id: 8,
    name: 'Medical Certificate',
    docIconColor: 'text-red-500 bg-red-50',
    empId: 'NSI008',
    employeeName: 'Vishal Parmar',
    avatar: '',
    type: 'Medical',
    uploadDate: '12 Sep 2026',
    expiryDate: '12 Sep 2027',
    status: 'Valid',
  },
  {
    id: 9,
    name: 'Passport Copy',
    docIconColor: 'text-blue-500 bg-blue-50',
    empId: 'NSI009',
    employeeName: 'Rohit Chavda',
    avatar: '',
    type: 'Identity Proof',
    uploadDate: '18 Aug 2026',
    expiryDate: '18 Aug 2031',
    status: 'Valid',
  },
  {
    id: 10,
    name: 'Driving License',
    docIconColor: 'text-rose-500 bg-rose-50',
    empId: 'NSI010',
    employeeName: 'Jatin Rohit',
    avatar: '',
    type: 'Identity Proof',
    uploadDate: '22 Sep 2026',
    expiryDate: '22 Sep 2027',
    status: 'Expiring Soon',
  },
];

const documentCategories = [
  { name: 'Identity Proof', count: 56, icon: Users, color: 'text-blue-600 bg-blue-50' },
  { name: 'Employment', count: 48, icon: Briefcase, color: 'text-purple-600 bg-purple-50' },
  { name: 'Education', count: 36, icon: GraduationCap, color: 'text-amber-600 bg-amber-50' },
  { name: 'Experience', count: 24, icon: FileCheck, color: 'text-blue-600 bg-blue-50' },
  { name: 'Salary', count: 28, icon: CreditCard, color: 'text-teal-600 bg-teal-50' },
  { name: 'Medical', count: 16, icon: HeartPulse, color: 'text-rose-600 bg-rose-50' },
  { name: 'Others', count: 40, icon: Folder, color: 'text-slate-600 bg-slate-100' },
];

const expiringDocsList = [
  {
    name: 'Medical Certificate',
    emp: 'Amit Mehta',
    avatar: '',
    days: '15 days',
  },
  {
    name: 'Driving License',
    emp: 'Jatin Rohit',
    avatar: '',
    days: '25 days',
  },
  {
    name: 'Passport Copy',
    emp: 'Vishal Parmar',
    avatar: '',
    days: '28 days',
  },
];

const recentUploadsList = [
  {
    name: 'Salary Slip - Sep 2026',
    emp: 'Amit Mehta',
    time: '2 hours ago',
    iconColor: 'text-teal-500 bg-teal-50',
  },
  {
    name: 'Experience Letter',
    emp: 'Priya Desai',
    time: '5 hours ago',
    iconColor: 'text-blue-500 bg-blue-50',
  },
  {
    name: 'Academic Certificate',
    emp: 'Karan Shah',
    time: '1 day ago',
    iconColor: 'text-purple-500 bg-purple-50',
  },
  {
    name: 'PAN Card',
    emp: 'Neha Sharma',
    time: '1 day ago',
    iconColor: 'text-blue-500 bg-blue-50',
  },
  {
    name: 'Offer Letter',
    emp: 'Rahul Patel',
    time: '2 days ago',
    iconColor: 'text-blue-500 bg-blue-50',
  },
];

export default function DocumentManagementPage() {
  const [documents, setDocuments] = useState<DocumentRecord[]>(initialDocumentsData);
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All Departments');
  const [typeFilter, setTypeFilter] = useState('All Document Types');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [openActionId, setOpenActionId] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  // Modals state
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);

  // New Document state
  const [newDoc, setNewDoc] = useState({
    name: '',
    employeeName: 'Himanshu Chavda',
    empId: 'NSI001',
    type: 'Identity Proof',
    expiryDate: '',
  });

  const filteredList = useMemo(() => {
    return documents.filter((doc) => {
      const matchesSearch =
        doc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        doc.employeeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        doc.empId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        doc.type.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesType =
        typeFilter === 'All Document Types' || doc.type === typeFilter;

      return matchesSearch && matchesType;
    });
  }, [documents, searchQuery, typeFilter]);

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(filteredList.map((i) => i.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: number) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const getStatusBadge = (status: DocumentRecord['status']) => {
    switch (status) {
      case 'Verified':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-100 font-semibold';
      case 'Valid':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-100 font-semibold';
      case 'Expiring Soon':
        return 'bg-amber-50 text-amber-700 border border-amber-100 font-semibold';
      case 'Pending':
        return 'bg-blue-50 text-blue-700 border border-blue-100 font-semibold';
      default:
        return 'bg-slate-50 text-slate-700 border border-slate-200 font-semibold';
    }
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDoc.name) return;

    const added: DocumentRecord = {
      id: documents.length + 1,
      name: newDoc.name,
      docIconColor: 'text-blue-500 bg-blue-50',
      empId: newDoc.empId,
      employeeName: newDoc.employeeName,
      avatar: '',
      type: newDoc.type,
      uploadDate: '07 Oct 2026',
      expiryDate: newDoc.expiryDate || '-',
      status: 'Verified',
    };

    setDocuments([added, ...documents]);
    setShowUploadModal(false);
    showGlobalToast('Document Uploaded', `Document "${newDoc.name}" uploaded successfully!`, 'success');
    setNewDoc({
      name: '',
      employeeName: 'Himanshu Chavda',
      empId: 'NSI001',
      type: 'Identity Proof',
      expiryDate: '',
    });
  };

  return (
    <div className="min-h-screen bg-[#F7FAFF] flex flex-col font-sans">
      <Header />

      <main className="p-4 sm:p-6 lg:p-7 space-y-6 max-w-[1720px] w-full mx-auto flex-1">
        {/* Top Header & Breadcrumbs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/hrms"
              className="w-10 h-10 flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back to HRMS"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-[#111B4D] tracking-tight">Document Management</h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Store, manage and access employee documents securely.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-2.5">
            <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5 self-start sm:self-auto">
              <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
              <span>&gt;</span>
              <Link href="/hrms" className="hover:text-blue-600 transition-colors">HRMS</Link>
              <span>&gt;</span>
              <span className="text-blue-600 font-semibold">Documents</span>
            </div>

            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className="px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-1.5 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Upload Document</span>
            </button>
          </div>
        </div>

        {/* 4 KPI Summary Cards (Matching media_1791361946750.jpg) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {/* Card 1: Total Documents */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Total Documents</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">248</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">All Employees</p>
            </div>
          </div>

          {/* Card 2: Employees */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Employees</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">24</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Active Employees</p>
            </div>
          </div>

          {/* Card 3: Document Types */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <FolderOpen className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Document Types</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">18</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Categories</p>
            </div>
          </div>

          {/* Card 4: Expiring Soon */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Expiring Soon</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">6</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Next 30 Days</p>
            </div>
          </div>
        </div>

        {/* 2-Column Main Section (Left ~71%, Right ~29%) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (8.5 cols ≈ 71%) */}
          <div className="lg:col-span-8 space-y-4">
            {/* Filter Bar Row */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                {/* Search */}
                <div className="relative flex-1 min-w-[240px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search document name, employee, type..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 placeholder-slate-400 font-medium text-xs"
                  />
                </div>

                {/* Dropdowns */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative min-w-[140px]">
                    <select
                      value={departmentFilter}
                      onChange={(e) => setDepartmentFilter(e.target.value)}
                      className="w-full appearance-none pl-3.5 pr-8 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                    >
                      <option value="All Departments">All Departments</option>
                      <option value="Development">Development</option>
                      <option value="Backend Team">Backend Team</option>
                      <option value="HR">HR</option>
                      <option value="Finance">Finance</option>
                      <option value="Marketing">Marketing</option>
                      <option value="Operations">Operations</option>
                      <option value="Support">Support</option>
                      <option value="Design">Design</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  <div className="relative min-w-[150px]">
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value)}
                      className="w-full appearance-none pl-3.5 pr-8 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                    >
                      <option value="All Document Types">All Document Types</option>
                      <option value="Identity Proof">Identity Proof</option>
                      <option value="Employment">Employment</option>
                      <option value="Education">Education</option>
                      <option value="Experience">Experience</option>
                      <option value="Salary">Salary</option>
                      <option value="Medical">Medical</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>
            </div>

            {/* Documents Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3.5 px-4 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.length === filteredList.length && filteredList.length > 0}
                          onChange={(e) => handleSelectAll(e.target.checked)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </th>
                      <th className="py-3.5 px-3 w-10 text-center">#</th>
                      <th className="py-3.5 px-4">Document Name</th>
                      <th className="py-3.5 px-4">Employee</th>
                      <th className="py-3.5 px-4">Type</th>
                      <th className="py-3.5 px-4">Upload Date</th>
                      <th className="py-3.5 px-4">Expiry Date</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-center w-16">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                    {filteredList.map((item) => {
                      const isSelected = selectedIds.includes(item.id);
                      const isMenuOpen = openActionId === item.id;

                      return (
                        <tr
                          key={item.id}
                          className={`hover:bg-blue-50/20 transition-colors ${
                            isSelected ? 'bg-blue-50/30' : ''
                          }`}
                        >
                          <td className="py-3.5 px-4 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleSelectOne(item.id)}
                              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                          </td>

                          <td className="py-3.5 px-3 text-center font-medium text-slate-400">
                            {item.id}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${item.docIconColor}`}>
                                <FileText className="w-3.5 h-3.5" />
                              </div>
                              <span className="font-bold text-[#111B4D] hover:text-blue-600 cursor-pointer" onClick={() => setPreviewDoc(item)}>
                                {item.name}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <img
                                src={item.avatar}
                                alt={item.employeeName}
                                className="w-7 h-7 rounded-full object-cover shrink-0 ring-1 ring-slate-100"
                              />
                              <div>
                                <p className="font-bold text-[#111B4D] tracking-tight leading-tight">
                                  {item.employeeName}
                                </p>
                                <p className="text-[10px] text-slate-400 font-mono">
                                  {item.empId}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 font-medium text-slate-600">
                            {item.type}
                          </td>

                          <td className="py-3.5 px-4 text-slate-700 font-medium">
                            {item.uploadDate}
                          </td>

                          <td className="py-3.5 px-4 text-slate-700 font-medium">
                            {item.expiryDate}
                          </td>

                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-block px-3 py-0.5 rounded-full text-[11px] ${getStatusBadge(
                                item.status
                              )}`}
                            >
                              {item.status}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-center relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenActionId(isMenuOpen ? null : item.id);
                              }}
                              className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-all ${
                                isMenuOpen
                                  ? 'bg-blue-50 border-blue-200 text-blue-600'
                                  : 'border-slate-200 bg-white text-slate-400 hover:text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>

                            {isMenuOpen && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-4 top-10 w-40 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-30 animate-in fade-in zoom-in-95 text-left text-xs divide-y divide-slate-100"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewDoc(item);
                                    setOpenActionId(null);
                                  }}
                                  className="w-full px-3 py-2 font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View Document</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    alert(`Downloading ${item.name}...`);
                                    setOpenActionId(null);
                                  }}
                                  className="w-full px-3 py-2 font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    showGlobalToast('Document Verified', `Document "${item.name}" verified successfully!`, 'success');
                                    setOpenActionId(null);
                                  }}
                                  className="w-full px-3 py-2 font-medium text-emerald-600 hover:bg-emerald-50 flex items-center gap-2"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Verify Document</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (confirm(`Delete ${item.name}?`)) {
                                      setDocuments(documents.filter((d) => d.id !== item.id));
                                      showGlobalToast('Document Deleted', `Document "${item.name}" was removed.`, 'warning');
                                    }
                                    setOpenActionId(null);
                                  }}
                                  className="w-full px-3 py-2 font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Table Footer */}
              <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 font-medium">
                <div>Showing 1 to 10 of 248 documents</div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled
                    className="w-8 h-8 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-400 opacity-40 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    className="w-8 h-8 rounded-xl font-bold bg-[#155EEF] text-white shadow-xs text-xs flex items-center justify-center"
                  >
                    1
                  </button>
                  <button
                    type="button"
                    className="w-8 h-8 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs flex items-center justify-center"
                  >
                    2
                  </button>
                  <button
                    type="button"
                    className="w-8 h-8 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs flex items-center justify-center"
                  >
                    3
                  </button>
                  <button
                    type="button"
                    className="w-8 h-8 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs flex items-center justify-center"
                  >
                    4
                  </button>
                  <button
                    type="button"
                    className="w-8 h-8 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs flex items-center justify-center"
                  >
                    5
                  </button>

                  <button
                    type="button"
                    className="w-8 h-8 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (4 cols ≈ 29%) */}
          <div className="lg:col-span-4 space-y-5">
            {/* Card 1: Document Categories */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3.5">
              <div className="flex items-center gap-2">
                <Folder className="w-4 h-4 text-purple-600" />
                <h3 className="text-sm font-bold text-[#111B4D]">Document Categories</h3>
              </div>

              <div className="space-y-1.5">
                {documentCategories.map((cat, idx) => {
                  const Icon = cat.icon;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setTypeFilter(cat.name === 'Others' ? 'All Document Types' : cat.name)}
                      className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 transition-colors text-xs text-left group"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${cat.color}`}>
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <span className="font-semibold text-slate-700 group-hover:text-blue-600 transition-colors">
                          {cat.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-400 group-hover:text-blue-600">
                        <span className="font-bold text-[#111B4D]">{cat.count}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Card 2: Expiring Documents */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-purple-600" />
                  <h3 className="text-sm font-bold text-[#111B4D]">Expiring Documents</h3>
                </div>
                <button type="button" className="text-xs text-blue-600 hover:underline font-semibold">
                  View All →
                </button>
              </div>

              <div className="space-y-3">
                {expiringDocsList.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={item.avatar}
                        alt={item.emp}
                        className="w-8 h-8 rounded-full object-cover shrink-0 ring-1 ring-slate-100"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-[#111B4D] truncate">{item.name}</p>
                        <p className="text-[10px] text-slate-400 font-medium">Expires in {item.days}</p>
                      </div>
                    </div>

                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-100 shrink-0">
                      {item.days}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 3: Recent Uploads */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-[#111B4D]">Recent Uploads</h3>
                </div>
                <button type="button" className="text-xs text-blue-600 hover:underline font-semibold">
                  View All →
                </button>
              </div>

              <div className="space-y-3">
                {recentUploadsList.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${item.iconColor}`}>
                        <FileText className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-[#111B4D] truncate">{item.name}</p>
                        <p className="text-[10px] text-slate-400 font-medium">{item.emp}</p>
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-400 font-medium shrink-0">
                      {item.time}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* UPLOAD DOCUMENT MODAL */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                  <UploadCloud className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-[#111B4D]">Upload New Document</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Document Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Passport Copy, Degree Certificate"
                  value={newDoc.name}
                  onChange={(e) => setNewDoc({ ...newDoc, name: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Select Employee</label>
                <select
                  value={newDoc.empId}
                  onChange={(e) => {
                    const emp = initialDocumentsData.find((d) => d.empId === e.target.value);
                    if (emp) {
                      setNewDoc({ ...newDoc, empId: emp.empId, employeeName: emp.employeeName });
                    }
                  }}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                >
                  {initialDocumentsData.map((d) => (
                    <option key={d.id} value={d.empId}>
                      {d.employeeName} ({d.empId})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Document Category</label>
                  <select
                    value={newDoc.type}
                    onChange={(e) => setNewDoc({ ...newDoc, type: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                  >
                    <option value="Identity Proof">Identity Proof</option>
                    <option value="Employment">Employment</option>
                    <option value="Education">Education</option>
                    <option value="Experience">Experience</option>
                    <option value="Salary">Salary</option>
                    <option value="Medical">Medical</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Expiry Date (Optional)</label>
                  <input
                    type="date"
                    value={newDoc.expiryDate}
                    onChange={(e) => setNewDoc({ ...newDoc, expiryDate: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                  />
                </div>
              </div>

              {/* Upload Drop Area */}
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Attach File</label>
                <div className="border-2 border-dashed border-slate-200 rounded-xl p-4 text-center hover:border-blue-500 transition-colors bg-slate-50/50 cursor-pointer">
                  <UploadCloud className="w-6 h-6 text-slate-400 mx-auto mb-1" />
                  <p className="text-slate-600 font-medium">Click to upload or drag & drop</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">PDF, PNG, JPG up to 10MB</p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 font-semibold text-xs transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl font-semibold text-xs shadow-xs transition-colors"
                >
                  Upload File
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DOCUMENT PREVIEW MODAL */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${previewDoc.docIconColor}`}>
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#111B4D]">{previewDoc.name}</h3>
                  <p className="text-xs text-slate-400 font-medium">
                    {previewDoc.type} • {previewDoc.employeeName} ({previewDoc.empId})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Status:</span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] ${getStatusBadge(previewDoc.status)}`}>
                  {previewDoc.status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Upload Date:</span>
                <span className="font-semibold text-slate-800">{previewDoc.uploadDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Expiry Date:</span>
                <span className="font-semibold text-slate-800">{previewDoc.expiryDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Verification Hash:</span>
                <span className="font-mono text-slate-500">SHA256: 4f9c8d...7e21</span>
              </div>
            </div>

            <div className="h-40 border border-slate-200 rounded-xl flex items-center justify-center bg-slate-100/50 text-slate-400 text-xs flex-col gap-2">
              <FileText className="w-8 h-8 text-slate-300" />
              <span>Secure Document Preview Protected</span>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => alert(`Downloading ${previewDoc.name}...`)}
                className="px-3.5 py-2 border border-slate-200 rounded-xl text-slate-700 hover:bg-slate-50 font-semibold text-xs flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Download Document</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
