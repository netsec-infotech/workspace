'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  BarChart3,
  TrendingUp,
  Clock,
  TrendingDown,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Plus,
  Calendar,
  Download,
  Star,
  Eye,
  Edit,
  X,
  Lightbulb,
  FileText,
  Users,
  AlertTriangle,
  Award,
} from 'lucide-react';

interface PerformanceRecord {
  id: number;
  empId: string;
  name: string;
  avatar: string;
  department: string;
  rating: number;
  lastReview: string;
  nextReview: string;
  status: 'High Performer' | 'Good' | 'Average' | 'Needs Improvement';
}

const initialPerformanceData: PerformanceRecord[] = [
  {
    id: 1,
    empId: 'NSI001',
    name: 'Himanshu Chavda',
    avatar: '',
    department: 'Development',
    rating: 4.8,
    lastReview: '10 Apr 2026',
    nextReview: '10 Oct 2026',
    status: 'High Performer',
  },
  {
    id: 2,
    empId: 'NSI002',
    name: 'Neha Sharma',
    avatar: '',
    department: 'HR',
    rating: 4.2,
    lastReview: '12 Apr 2026',
    nextReview: '12 Oct 2026',
    status: 'Good',
  },
  {
    id: 3,
    empId: 'NSI003',
    name: 'Rahul Patel',
    avatar: '',
    department: 'Backend Team',
    rating: 3.9,
    lastReview: '15 Apr 2026',
    nextReview: '15 Oct 2026',
    status: 'Good',
  },
  {
    id: 4,
    empId: 'NSI004',
    name: 'Pooja Verma',
    avatar: '',
    department: 'Finance',
    rating: 3.1,
    lastReview: '18 Apr 2026',
    nextReview: '18 Oct 2026',
    status: 'Average',
  },
  {
    id: 5,
    empId: 'NSI005',
    name: 'Amit Mehta',
    avatar: '',
    department: 'Marketing',
    rating: 2.8,
    lastReview: '20 Apr 2026',
    nextReview: '20 Oct 2026',
    status: 'Needs Improvement',
  },
  {
    id: 6,
    empId: 'NSI006',
    name: 'Karan Shah',
    avatar: '',
    department: 'Operations',
    rating: 4.5,
    lastReview: '22 Apr 2026',
    nextReview: '22 Oct 2026',
    status: 'High Performer',
  },
  {
    id: 7,
    empId: 'NSI007',
    name: 'Priya Desai',
    avatar: '',
    department: 'Development',
    rating: 4.0,
    lastReview: '25 Apr 2026',
    nextReview: '25 Oct 2026',
    status: 'Good',
  },
  {
    id: 8,
    empId: 'NSI008',
    name: 'Vishal Parmar',
    avatar: '',
    department: 'Backend Team',
    rating: 3.6,
    lastReview: '28 Apr 2026',
    nextReview: '28 Oct 2026',
    status: 'Average',
  },
  {
    id: 9,
    empId: 'NSI009',
    name: 'Rohit Chavda',
    avatar: '',
    department: 'Support',
    rating: 2.5,
    lastReview: '01 May 2026',
    nextReview: '01 Nov 2026',
    status: 'Needs Improvement',
  },
  {
    id: 10,
    empId: 'NSI010',
    name: 'Jatin Rohit',
    avatar: '',
    department: 'Design',
    rating: 4.1,
    lastReview: '05 May 2026',
    nextReview: '05 Nov 2026',
    status: 'Good',
  },
];

const upcomingReviewsList = [
  {
    name: 'Himanshu Chavda',
    avatar: '',
    dept: 'Development',
    date: '10 Oct 2026',
    daysText: 'In 2 days',
    badgeColor: 'bg-rose-50 text-rose-600 border-rose-100',
  },
  {
    name: 'Neha Sharma',
    avatar: '',
    dept: 'HR',
    date: '12 Oct 2026',
    daysText: 'In 4 days',
    badgeColor: 'bg-amber-50 text-amber-600 border-amber-100',
  },
  {
    name: 'Rahul Patel',
    avatar: '',
    dept: 'Backend Team',
    date: '15 Oct 2026',
    daysText: 'In 7 days',
    badgeColor: 'bg-amber-50 text-amber-600 border-amber-100',
  },
  {
    name: 'Pooja Verma',
    avatar: '',
    dept: 'Finance',
    date: '18 Oct 2026',
    daysText: 'In 10 days',
    badgeColor: 'bg-purple-50 text-purple-600 border-purple-100',
  },
  {
    name: 'Amit Mehta',
    avatar: '',
    dept: 'Marketing',
    date: '20 Oct 2026',
    daysText: 'In 12 days',
    badgeColor: 'bg-purple-50 text-purple-600 border-purple-100',
  },
];

const departmentPerformanceList = [
  { name: 'Development', rating: 4.2, color: 'bg-[#155EEF]', width: '84%' },
  { name: 'HR', rating: 4.0, color: 'bg-[#7C5CFC]', width: '80%' },
  { name: 'Backend Team', rating: 3.8, color: 'bg-amber-500', width: '76%' },
  { name: 'Finance', rating: 3.5, color: 'bg-teal-500', width: '70%' },
  { name: 'Marketing', rating: 3.7, color: 'bg-cyan-500', width: '74%' },
  { name: 'Operations', rating: 4.1, color: 'bg-blue-600', width: '82%' },
  { name: 'Support', rating: 3.6, color: 'bg-indigo-600', width: '72%' },
  { name: 'Design', rating: 4.0, color: 'bg-pink-500', width: '80%' },
];

export default function PerformancePage() {
  const [performanceList, setPerformanceList] = useState<PerformanceRecord[]>(initialPerformanceData);
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All Departments');
  const [ratingFilter, setRatingFilter] = useState('All Ratings');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [openActionId, setOpenActionId] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [trendRange, setTrendRange] = useState('Last 6 Months');

  // Modals state
  const [showAddReviewModal, setShowAddReviewModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [viewDetailsEmp, setViewDetailsEmp] = useState<PerformanceRecord | null>(null);

  // New review form
  const [newReview, setNewReview] = useState({
    empId: 'NSI001',
    name: 'Himanshu Chavda',
    department: 'Development',
    rating: 4.5,
    status: 'High Performer' as PerformanceRecord['status'],
    nextReview: '10 Nov 2026',
    comments: '',
  });

  // Filtered
  const filteredList = useMemo(() => {
    return performanceList.filter((item) => {
      const matchesSearch =
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.empId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.department.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesDept =
        departmentFilter === 'All Departments' || item.department === departmentFilter;

      const matchesStatus =
        statusFilter === 'All Status' || item.status === statusFilter;

      let matchesRating = true;
      if (ratingFilter === '4.5+') {
        matchesRating = item.rating >= 4.5;
      } else if (ratingFilter === '3.5 - 4.4') {
        matchesRating = item.rating >= 3.5 && item.rating < 4.5;
      } else if (ratingFilter === '2.5 - 3.4') {
        matchesRating = item.rating >= 2.5 && item.rating < 3.5;
      } else if (ratingFilter === 'Below 2.5') {
        matchesRating = item.rating < 2.5;
      }

      return matchesSearch && matchesDept && matchesStatus && matchesRating;
    });
  }, [performanceList, searchQuery, departmentFilter, statusFilter, ratingFilter]);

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

  const handleClearFilters = () => {
    setSearchQuery('');
    setDepartmentFilter('All Departments');
    setRatingFilter('All Ratings');
    setStatusFilter('All Status');
  };

  const getStatusBadge = (status: PerformanceRecord['status']) => {
    switch (status) {
      case 'High Performer':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-100 font-semibold';
      case 'Good':
        return 'bg-emerald-50/70 text-emerald-600 border border-emerald-100/60 font-semibold';
      case 'Average':
        return 'bg-amber-50 text-amber-700 border border-amber-100 font-semibold';
      case 'Needs Improvement':
        return 'bg-rose-50 text-rose-700 border border-rose-100 font-semibold';
      default:
        return 'bg-slate-50 text-slate-700 border border-slate-200 font-semibold';
    }
  };

  const renderStars = (rating: number) => {
    const fullStars = Math.floor(rating);
    const hasHalfStar = rating % 1 >= 0.5;
    const stars = [];

    for (let i = 1; i <= 5; i++) {
      if (i <= fullStars) {
        stars.push(
          <Star key={i} className="w-3.5 h-3.5 fill-amber-400 text-amber-400 inline" />
        );
      } else if (i === fullStars + 1 && hasHalfStar) {
        stars.push(
          <Star key={i} className="w-3.5 h-3.5 fill-amber-400/50 text-amber-400 inline" />
        );
      } else {
        stars.push(
          <Star key={i} className="w-3.5 h-3.5 text-slate-200 fill-slate-100 inline" />
        );
      }
    }
    return stars;
  };

  const handleAddReview = () => {
    const newId = performanceList.length + 1;
    const added: PerformanceRecord = {
      id: newId,
      empId: newReview.empId,
      name: newReview.name,
      avatar: '',
      department: newReview.department,
      rating: newReview.rating,
      lastReview: '07 Oct 2026',
      nextReview: newReview.nextReview,
      status: newReview.status,
    };
    setPerformanceList([added, ...performanceList]);
    setShowAddReviewModal(false);
    showGlobalToast('Performance Review Added', `Review for "${newReview.name}" saved successfully!`, 'success');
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
              <h1 className="text-2xl font-bold text-[#111B4D] tracking-tight">Performance Management</h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Track employee performance, set goals and conduct performance reviews.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-2.5">
            <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5 self-start sm:self-auto">
              <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
              <span>&gt;</span>
              <Link href="/hrms" className="hover:text-blue-600 transition-colors">HRMS</Link>
              <span>&gt;</span>
              <span className="text-blue-600 font-semibold">Performance</span>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setShowAddReviewModal(true)}
                className="px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add Review</span>
              </button>

              <button
                type="button"
                onClick={() => setShowExportModal(true)}
                className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs sm:text-sm font-semibold shadow-2xs flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Export</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>
            </div>
          </div>
        </div>

        {/* 4 KPI Metric Cards (Matching media_1791357859801.jpg) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {/* Card 1: Total Employees */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <BarChart3 className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Total Employees</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">24</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Active Employees</p>
            </div>
          </div>

          {/* Card 2: High Performers */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">High Performers</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">8</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">33% of total</p>
            </div>
          </div>

          {/* Card 3: Under Review */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Under Review</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">5</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">21% of total</p>
            </div>
          </div>

          {/* Card 4: Needs Improvement */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <TrendingDown className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Needs Improvement</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">3</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">12% of total</p>
            </div>
          </div>
        </div>

        {/* 2-Column Main Section (Left ~71%, Right ~29%) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (8.5 cols ≈ 71%) */}
          <div className="lg:col-span-8 space-y-5">
            {/* Middle Row: 2 Charts (Performance Rating Distribution & Performance Trends) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              {/* Left Chart: Performance Rating Distribution (5 cols) */}
              <div className="md:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4 flex flex-col justify-between">
                <h3 className="text-sm font-bold text-[#111B4D]">Performance Rating Distribution</h3>

                <div className="flex items-center justify-between gap-3">
                  {/* Donut Chart */}
                  <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                      <circle cx="50" cy="50" r="38" fill="none" stroke="#F1F5F9" strokeWidth="12" />
                      {/* Excellent: 33% (dash 78.8) */}
                      <circle
                        cx="50"
                        cy="50"
                        r="38"
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="12"
                        strokeDasharray="78.8 238.76"
                        strokeDashoffset="0"
                      />
                      {/* Good: 42% (dash 100.2) */}
                      <circle
                        cx="50"
                        cy="50"
                        r="38"
                        fill="none"
                        stroke="#2563EB"
                        strokeWidth="12"
                        strokeDasharray="100.2 238.76"
                        strokeDashoffset="-78.8"
                      />
                      {/* Average: 17% (dash 40.6) */}
                      <circle
                        cx="50"
                        cy="50"
                        r="38"
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="12"
                        strokeDasharray="40.6 238.76"
                        strokeDashoffset="-179"
                      />
                      {/* Below Average: 8% (dash 19.1) */}
                      <circle
                        cx="50"
                        cy="50"
                        r="38"
                        fill="none"
                        stroke="#EF4444"
                        strokeWidth="12"
                        strokeDasharray="19.1 238.76"
                        strokeDashoffset="-219.6"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-xl font-bold text-[#111B4D] leading-none">24</span>
                      <span className="text-[10px] text-slate-400 font-medium mt-0.5">Employees</span>
                    </div>
                  </div>

                  {/* Legend */}
                  <div className="space-y-1.5 text-xs flex-1 min-w-0">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1.5 text-slate-600 truncate">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        <span className="truncate">Excellent (4.5 - 5.0)</span>
                      </span>
                      <div className="flex items-center gap-2 shrink-0 font-medium ml-1">
                        <span className="font-bold text-[#111B4D]">8</span>
                        <span className="text-slate-400 text-[10px]">33%</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1.5 text-slate-600 truncate">
                        <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                        <span className="truncate">Good (3.5 - 4.4)</span>
                      </span>
                      <div className="flex items-center gap-2 shrink-0 font-medium ml-1">
                        <span className="font-bold text-[#111B4D]">10</span>
                        <span className="text-slate-400 text-[10px]">42%</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1.5 text-slate-600 truncate">
                        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                        <span className="truncate">Average (2.5 - 3.4)</span>
                      </span>
                      <div className="flex items-center gap-2 shrink-0 font-medium ml-1">
                        <span className="font-bold text-[#111B4D]">4</span>
                        <span className="text-slate-400 text-[10px]">17%</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1.5 text-slate-600 truncate">
                        <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                        <span className="truncate">Below Average (1.5 - 2.4)</span>
                      </span>
                      <div className="flex items-center gap-2 shrink-0 font-medium ml-1">
                        <span className="font-bold text-[#111B4D]">2</span>
                        <span className="text-slate-400 text-[10px]">8%</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Chart: Performance Trends (7 cols) */}
              <div className="md:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#111B4D]">Performance Trends</h3>
                  <div className="relative">
                    <select
                      value={trendRange}
                      onChange={(e) => setTrendRange(e.target.value)}
                      className="appearance-none pl-3 pr-7 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer focus:outline-none"
                    >
                      <option value="Last 6 Months">Last 6 Months</option>
                      <option value="Last Year">Last Year</option>
                      <option value="Quarterly">Quarterly</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* SVG Trend Line Chart */}
                <div className="relative h-36 w-full pt-2">
                  <svg className="w-full h-full overflow-visible" viewBox="0 0 400 130">
                    <defs>
                      <linearGradient id="trendGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#155EEF" stopOpacity="0.25" />
                        <stop offset="100%" stopColor="#155EEF" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>

                    {/* Y-axis grid lines */}
                    <line x1="25" y1="15" x2="390" y2="15" stroke="#F1F5F9" strokeWidth="1" strokeDasharray="3 3" />
                    <line x1="25" y1="45" x2="390" y2="45" stroke="#F1F5F9" strokeWidth="1" strokeDasharray="3 3" />
                    <line x1="25" y1="75" x2="390" y2="75" stroke="#F1F5F9" strokeWidth="1" strokeDasharray="3 3" />
                    <line x1="25" y1="105" x2="390" y2="105" stroke="#F1F5F9" strokeWidth="1" />

                    {/* Y labels */}
                    <text x="12" y="18" fill="#94A3B8" fontSize="10" textAnchor="end">5</text>
                    <text x="12" y="48" fill="#94A3B8" fontSize="10" textAnchor="end">4</text>
                    <text x="12" y="78" fill="#94A3B8" fontSize="10" textAnchor="end">3</text>
                    <text x="12" y="108" fill="#94A3B8" fontSize="10" textAnchor="end">2</text>

                    {/* Gradient Area under line */}
                    {/* Points: Apr(40, 75), May(100, 68), Jun(160, 65), Jul(220, 52), Aug(280, 52), Sep(340, 42), Oct(385, 45) */}
                    <path
                      d="M 40,75 C 70,72 80,68 100,68 C 120,68 140,65 160,65 C 180,65 200,52 220,52 C 240,52 260,52 280,52 C 300,52 320,42 340,42 C 360,42 375,44 385,45 L 385,105 L 40,105 Z"
                      fill="url(#trendGradient)"
                    />

                    {/* Trend Line Curve */}
                    <path
                      d="M 40,75 C 70,72 80,68 100,68 C 120,68 140,65 160,65 C 180,65 200,52 220,52 C 240,52 260,52 280,52 C 300,52 320,42 340,42 C 360,42 375,44 385,45"
                      fill="none"
                      stroke="#155EEF"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />

                    {/* Interactive Points */}
                    <circle cx="40" cy="75" r="3.5" fill="#FFFFFF" stroke="#155EEF" strokeWidth="2.5" />
                    <circle cx="100" cy="68" r="3.5" fill="#FFFFFF" stroke="#155EEF" strokeWidth="2.5" />
                    <circle cx="160" cy="65" r="3.5" fill="#FFFFFF" stroke="#155EEF" strokeWidth="2.5" />
                    <circle cx="220" cy="52" r="3.5" fill="#FFFFFF" stroke="#155EEF" strokeWidth="2.5" />
                    <circle cx="280" cy="52" r="3.5" fill="#FFFFFF" stroke="#155EEF" strokeWidth="2.5" />
                    <circle cx="340" cy="42" r="3.5" fill="#FFFFFF" stroke="#155EEF" strokeWidth="2.5" />
                    <circle cx="385" cy="45" r="3.5" fill="#FFFFFF" stroke="#155EEF" strokeWidth="2.5" />

                    {/* X labels */}
                    <text x="40" y="122" fill="#94A3B8" fontSize="10" textAnchor="middle">Apr</text>
                    <text x="100" y="122" fill="#94A3B8" fontSize="10" textAnchor="middle">May</text>
                    <text x="160" y="122" fill="#94A3B8" fontSize="10" textAnchor="middle">Jun</text>
                    <text x="220" y="122" fill="#94A3B8" fontSize="10" textAnchor="middle">Jul</text>
                    <text x="280" y="122" fill="#94A3B8" fontSize="10" textAnchor="middle">Aug</text>
                    <text x="340" y="122" fill="#94A3B8" fontSize="10" textAnchor="middle">Sep</text>
                    <text x="385" y="122" fill="#94A3B8" fontSize="10" textAnchor="middle">Oct</text>
                  </svg>
                </div>
              </div>
            </div>

            {/* Filter Bar Row */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                {/* Search */}
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search employee by name, ID or department..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 placeholder-slate-400 font-medium text-xs"
                  />
                </div>

                {/* Dropdowns */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative min-w-[130px]">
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

                  <div className="relative min-w-[110px]">
                    <select
                      value={ratingFilter}
                      onChange={(e) => setRatingFilter(e.target.value)}
                      className="w-full appearance-none pl-3.5 pr-8 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                    >
                      <option value="All Ratings">All Ratings</option>
                      <option value="4.5+">4.5+ Stars</option>
                      <option value="3.5 - 4.4">3.5 - 4.4</option>
                      <option value="2.5 - 3.4">2.5 - 3.4</option>
                      <option value="Below 2.5">Below 2.5</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  <div className="relative min-w-[110px]">
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="w-full appearance-none pl-3.5 pr-8 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                    >
                      <option value="All Status">All Status</option>
                      <option value="High Performer">High Performer</option>
                      <option value="Good">Good</option>
                      <option value="Average">Average</option>
                      <option value="Needs Improvement">Needs Improvement</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  {/* Date Range Selector */}
                  <div className="flex items-center gap-1.5 px-3 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>01 Oct 2026 - 31 Oct 2026</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            </div>

            {/* Performance Table */}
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
                      <th className="py-3.5 px-4">Employee</th>
                      <th className="py-3.5 px-4">Department</th>
                      <th className="py-3.5 px-4">Current Rating</th>
                      <th className="py-3.5 px-4">Last Review</th>
                      <th className="py-3.5 px-4">Next Review</th>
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
                            <div className="flex items-center gap-3">
                              <img
                                src={item.avatar}
                                alt={item.name}
                                className="w-8 h-8 rounded-full object-cover shrink-0 ring-1 ring-slate-100"
                              />
                              <div>
                                <p className="font-bold text-[#111B4D] tracking-tight leading-tight">
                                  {item.name}
                                </p>
                                <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                                  {item.empId}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 font-medium text-slate-600">
                            {item.department}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className={`font-bold ${item.rating >= 4.0 ? 'text-emerald-600' : item.rating >= 3.0 ? 'text-amber-600' : 'text-rose-600'}`}>
                                {item.rating.toFixed(1)}
                              </span>
                              <div className="flex items-center gap-0.5">
                                {renderStars(item.rating)}
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-slate-700 font-medium">
                            {item.lastReview}
                          </td>

                          <td className="py-3.5 px-4 text-slate-700 font-medium">
                            {item.nextReview}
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
                                className="absolute right-4 top-10 w-44 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-30 animate-in fade-in zoom-in-95 text-left text-xs divide-y divide-slate-100"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setViewDetailsEmp(item);
                                    setOpenActionId(null);
                                  }}
                                  className="w-full px-3 py-2 font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View Appraisal</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    alert(`Edit review for ${item.name}`);
                                    setOpenActionId(null);
                                  }}
                                  className="w-full px-3 py-2 font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                  <span>Edit Review</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    alert(`Scheduled next review for ${item.name}`);
                                    setOpenActionId(null);
                                  }}
                                  className="w-full px-3 py-2 font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2"
                                >
                                  <Calendar className="w-3.5 h-3.5" />
                                  <span>Schedule Review</span>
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
                <div>Showing 1 to 10 of 24 employees</div>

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
            {/* Card 1: Upcoming Reviews */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#155EEF]" />
                  <h3 className="text-sm font-bold text-[#111B4D]">Upcoming Reviews</h3>
                </div>
                <button type="button" className="text-xs text-[#155EEF] hover:underline font-semibold flex items-center gap-1">
                  View All →
                </button>
              </div>

              <div className="space-y-3.5">
                {upcomingReviewsList.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2.5 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={item.avatar}
                        alt={item.name}
                        className="w-8 h-8 rounded-full object-cover shrink-0 ring-1 ring-slate-100"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-[#111B4D] truncate">{item.name}</p>
                        <div className="flex items-center gap-2 text-[10px] text-slate-400 font-medium">
                          <span className="truncate">{item.dept}</span>
                          <span>•</span>
                          <span className="flex items-center gap-1 shrink-0">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            {item.date}
                          </span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0 border ${item.badgeColor}`}
                    >
                      {item.daysText}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 2: Department Performance */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#155EEF]" />
                  <h3 className="text-sm font-bold text-[#111B4D]">Department Performance</h3>
                </div>
                <div className="relative">
                  <select className="appearance-none pl-2 pr-6 py-0.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer focus:outline-none">
                    <option>This Month</option>
                    <option>Last Month</option>
                    <option>This Quarter</option>
                  </select>
                  <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div className="space-y-2.5">
                {departmentPerformanceList.map((dept, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-700 text-[11px]">{dept.name}</span>
                      <span className="font-bold text-[#111B4D] text-[11px]">{dept.rating.toFixed(1)}</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${dept.color}`}
                        style={{ width: dept.width }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 3: Performance Insights */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3.5">
              <div className="flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-[#155EEF]" />
                <h3 className="text-sm font-bold text-[#111B4D]">Performance Insights</h3>
              </div>

              <div className="space-y-3 text-xs">
                {/* Insight 1 */}
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-[#111B4D]">15% improvement</h4>
                    <p className="text-slate-500 text-[11px] leading-tight mt-0.5">
                      Average performance increased by 15% this quarter.
                    </p>
                  </div>
                </div>

                {/* Insight 2 */}
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-[#111B4D]">8 high performers</h4>
                    <p className="text-slate-500 text-[11px] leading-tight mt-0.5">
                      33% of employees are high performers.
                    </p>
                  </div>
                </div>

                {/* Insight 3 */}
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 mt-0.5">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-[#111B4D]">3 employees need attention</h4>
                    <p className="text-slate-500 text-[11px] leading-tight mt-0.5">
                      12% of employees have ratings below 3.0.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ADD REVIEW MODAL */}
      {showAddReviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Award className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-[#111B4D]">Add Employee Review</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddReviewModal(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Select Employee</label>
                <select
                  value={newReview.empId}
                  onChange={(e) => {
                    const emp = performanceList.find((p) => p.empId === e.target.value);
                    if (emp) {
                      setNewReview({
                        ...newReview,
                        empId: emp.empId,
                        name: emp.name,
                        department: emp.department,
                      });
                    }
                  }}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                >
                  {performanceList.map((emp) => (
                    <option key={emp.id} value={emp.empId}>
                      {emp.name} ({emp.empId}) - {emp.department}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Rating (1.0 to 5.0)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={newReview.rating}
                    onChange={(e) =>
                      setNewReview({ ...newReview, rating: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Status</label>
                  <select
                    value={newReview.status}
                    onChange={(e) =>
                      setNewReview({
                        ...newReview,
                        status: e.target.value as PerformanceRecord['status'],
                      })
                    }
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                  >
                    <option value="High Performer">High Performer</option>
                    <option value="Good">Good</option>
                    <option value="Average">Average</option>
                    <option value="Needs Improvement">Needs Improvement</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Next Review Date</label>
                <input
                  type="date"
                  defaultValue="2026-11-10"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Evaluation & Feedback</label>
                <textarea
                  rows={2}
                  placeholder="Key goals achieved, milestones, areas of growth..."
                  value={newReview.comments}
                  onChange={(e) => setNewReview({ ...newReview, comments: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddReviewModal(false)}
                className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 font-semibold text-xs transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddReview}
                className="px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl font-semibold text-xs shadow-xs transition-colors"
              >
                Save Review
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXPORT MODAL */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Download className="w-4 h-4 text-blue-600" />
                <h3 className="text-base font-bold text-[#111B4D]">Export Performance Data</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Select format to export performance appraisal metrics:
            </p>

            <div className="space-y-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  alert('Exporting appraisal report as Excel (.xlsx)...');
                  setShowExportModal(false);
                }}
                className="w-full p-3 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 flex items-center justify-between font-semibold text-slate-700 transition-colors"
              >
                <span>Excel Spreadsheet (.xlsx)</span>
                <span className="text-[11px] text-blue-600">Download</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  alert('Exporting appraisal report as CSV (.csv)...');
                  setShowExportModal(false);
                }}
                className="w-full p-3 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 flex items-center justify-between font-semibold text-slate-700 transition-colors"
              >
                <span>CSV Document (.csv)</span>
                <span className="text-[11px] text-blue-600">Download</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  alert('Exporting executive appraisal summary as PDF (.pdf)...');
                  setShowExportModal(false);
                }}
                className="w-full p-3 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 flex items-center justify-between font-semibold text-slate-700 transition-colors"
              >
                <span>PDF Appraisal Report (.pdf)</span>
                <span className="text-[11px] text-blue-600">Download</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW APPRAISAL DETAILS MODAL */}
      {viewDetailsEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <img
                  src={viewDetailsEmp.avatar}
                  alt={viewDetailsEmp.name}
                  className="w-10 h-10 rounded-full object-cover ring-2 ring-blue-100"
                />
                <div>
                  <h3 className="text-base font-bold text-[#111B4D]">{viewDetailsEmp.name}</h3>
                  <p className="text-xs text-slate-400 font-mono">
                    {viewDetailsEmp.empId} • {viewDetailsEmp.department}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewDetailsEmp(null)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl text-xs">
              <div>
                <span className="text-slate-400">Current Rating:</span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="font-bold text-slate-800 text-sm">{viewDetailsEmp.rating}</span>
                  <div className="flex items-center">{renderStars(viewDetailsEmp.rating)}</div>
                </div>
              </div>
              <div>
                <span className="text-slate-400">Status:</span>
                <p className="font-bold text-slate-800 mt-0.5">{viewDetailsEmp.status}</p>
              </div>
              <div>
                <span className="text-slate-400">Last Review Date:</span>
                <p className="font-bold text-slate-800 mt-0.5">{viewDetailsEmp.lastReview}</p>
              </div>
              <div>
                <span className="text-slate-400">Next Scheduled Review:</span>
                <p className="font-bold text-slate-800 mt-0.5">{viewDetailsEmp.nextReview}</p>
              </div>
            </div>

            <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100 text-xs space-y-1">
              <h5 className="font-bold text-[#111B4D]">Performance Summary</h5>
              <p className="text-slate-600 leading-relaxed">
                Consistently delivers top-tier sprint goals with outstanding quality. Demonstrated strong initiative in team cross-collaboration and technical documentation.
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setViewDetailsEmp(null)}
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
