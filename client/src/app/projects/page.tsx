'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import { useModulePermission } from '@/utils/rbac';
import {
  Folder,
  CheckCircle2,
  Search,
  SlidersHorizontal,
  Download,
  MoreVertical,
  Plus,
  Edit2,
  Trash2,
  Eye,
  Building2,
  Globe,
  Smartphone,
  Server,
  Database,
  ShoppingBag,
  Shield,
  Layers,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  Lock,
} from 'lucide-react';

interface TeamMember {
  name: string;
  role?: string;
  avatar?: string;
}

interface ProjectItem {
  id: number;
  project_code: string;
  title: string;
  client_name: string;
  service: string;
  category?: string;
  status: 'In Progress' | 'Completed' | 'Planning' | 'On Hold' | 'Overdue';
  progress: number;
  start_date: string;
  due_date: string;
  days_left: string;
  budget?: string;
  project_manager: string;
  team_members?: TeamMember[] | string;
  description: string;
  icon_bg: string;
  icon_type: string;
  created_at?: string;
}

export default function ProjectsPage() {
  const router = useRouter();
  const { canCreate, canEdit, canDelete, canExport, isViewOnly } = useModulePermission('projects');
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'All' | 'In Progress' | 'Completed' | 'On Hold' | 'Overdue'>('All');
  const [selectedCategory, setSelectedCategory] = useState('All Projects');

  // Selection & Active Item
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [activeProject, setActiveProject] = useState<ProjectItem | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    title: '',
    project_code: '',
    client_name: '',
    service: 'Web Development',
    status: 'In Progress',
    progress: 50,
    start_date: new Date().toISOString().split('T')[0],
    due_date: '',
    days_left: '45 days left',
    budget: '₹2,50,000',
    project_manager: 'Himanshu Chavda',
    description: '',
    icon_bg: 'bg-emerald-600',
    icon_type: 'portal',
  });

  // Fetch Projects from API
  const fetchProjects = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/projects');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setProjects(data);
          if (!activeProject && data.length > 0) {
            setActiveProject(data[0]);
          } else if (activeProject) {
            // Keep updated active project reference
            const found = data.find((p) => p.id === activeProject.id);
            if (found) setActiveProject(found);
          }
        }
      }
    } catch (err) {
      console.error('Failed to fetch projects:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  // Stats computation
  const stats = useMemo(() => {
    const total = projects.length;
    const inProgress = projects.filter((p) => p.status === 'In Progress' || p.status === 'Planning').length;
    const completed = projects.filter((p) => p.status === 'Completed').length;
    const onHold = projects.filter((p) => p.status === 'On Hold').length;
    const overdue = projects.filter((p) => p.status === 'Overdue').length;
    return { total, inProgress, completed, onHold, overdue };
  }, [projects]);

  // Filtered Projects
  const filteredProjects = useMemo(() => {
    return projects.filter((project) => {
      // Tab Filter
      if (activeTab === 'In Progress' && project.status !== 'In Progress' && project.status !== 'Planning') {
        return false;
      }
      if (activeTab === 'Completed' && project.status !== 'Completed') {
        return false;
      }
      if (activeTab === 'On Hold' && project.status !== 'On Hold') {
        return false;
      }
      if (activeTab === 'Overdue' && project.status !== 'Overdue') {
        return false;
      }

      // Category / Service Dropdown Filter
      if (selectedCategory !== 'All Projects') {
        if (project.service !== selectedCategory && project.category !== selectedCategory) {
          return false;
        }
      }

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = project.title?.toLowerCase().includes(q);
        const matchesCode = project.project_code?.toLowerCase().includes(q);
        const matchesClient = project.client_name?.toLowerCase().includes(q);
        const matchesService = project.service?.toLowerCase().includes(q);
        return matchesTitle || matchesCode || matchesClient || matchesService;
      }

      return true;
    });
  }, [projects, activeTab, selectedCategory, searchQuery]);

  // Pagination calculation
  const totalPages = Math.ceil(filteredProjects.length / itemsPerPage) || 1;
  const paginatedProjects = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredProjects.slice(start, start + itemsPerPage);
  }, [filteredProjects, currentPage, itemsPerPage]);

  // Ensure current active project is valid
  useEffect(() => {
    if (filteredProjects.length > 0) {
      if (!activeProject || !filteredProjects.some((p) => p.id === activeProject.id)) {
        setActiveProject(filteredProjects[0]);
      }
    }
  }, [filteredProjects, activeProject]);

  // Handle Multi-Select Checkboxes
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(paginatedProjects.map((p) => p.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Helper for Project Icons
  const renderProjectIcon = (iconType: string, bgClass: string) => {
    const size = 'w-5 h-5 text-white';
    let IconComp = Layers;
    switch (iconType) {
      case 'portal':
      case 'navigation':
        IconComp = Globe;
        break;
      case 'building':
        IconComp = Building2;
        break;
      case 'trophy':
        IconComp = CheckCircle2;
        break;
      case 'globe':
        IconComp = Globe;
        break;
      case 'smartphone':
        IconComp = Smartphone;
        break;
      case 'shield':
        IconComp = Shield;
        break;
      case 'server':
        IconComp = Server;
        break;
      case 'database':
        IconComp = Database;
        break;
      case 'shopping':
        IconComp = ShoppingBag;
        break;
      case 'cloud':
        IconComp = Layers;
        break;
      default:
        IconComp = Layers;
    }
    return (
      <div className={`w-10 h-10 rounded-xl ${bgClass || 'bg-blue-600'} flex items-center justify-center shadow-xs shrink-0`}>
        <IconComp className={size} />
      </div>
    );
  };

  // Status Badge Class
  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'In Progress':
        return 'bg-blue-50 text-blue-600 border border-blue-200/60';
      case 'Completed':
        return 'bg-emerald-50 text-emerald-600 border border-emerald-200/60';
      case 'Planning':
        return 'bg-purple-50 text-purple-600 border border-purple-200/60';
      case 'On Hold':
        return 'bg-amber-50 text-amber-600 border border-amber-200/60';
      case 'Overdue':
        return 'bg-rose-50 text-rose-600 border border-rose-200/60';
      default:
        return 'bg-slate-50 text-slate-600 border border-slate-200';
    }
  };

  // Progress Bar Color
  const getProgressColor = (status: string) => {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-500';
      case 'In Progress':
        return 'bg-blue-600';
      case 'Planning':
        return 'bg-purple-500';
      case 'On Hold':
        return 'bg-amber-500';
      case 'Overdue':
        return 'bg-rose-500';
      default:
        return 'bg-blue-600';
    }
  };

  // Parse Team Members
  const getTeamList = (members: any): TeamMember[] => {
    if (!members) return [];
    if (typeof members === 'string') {
      try {
        return JSON.parse(members);
      } catch (e) {
        return [];
      }
    }
    if (Array.isArray(members)) return members;
    return [];
  };

  // Format Date for Display: '2026-10-15' -> '15 Oct 2026'
  const formatDateDisplay = (dateString?: string) => {
    if (!dateString) return '—';
    try {
      const d = new Date(dateString);
      if (isNaN(d.getTime())) return dateString;
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return dateString;
    }
  };

  // Export to CSV
  const handleExportCSV = () => {
    if (!canExport) {
      showGlobalToast('Export Restricted', 'Your role does not have permission to export projects.', 'error');
      return;
    }
    if (projects.length === 0) return;
    const headers = ['Project Code', 'Title', 'Client', 'Service', 'Status', 'Progress (%)', 'Due Date', 'Budget', 'Project Manager'];
    const rows = filteredProjects.map((p) => [
      `"${p.project_code || ''}"`,
      `"${p.title || ''}"`,
      `"${p.client_name || ''}"`,
      `"${p.service || ''}"`,
      `"${p.status || ''}"`,
      p.progress || 0,
      `"${formatDateDisplay(p.due_date)}"`,
      `"${p.budget || ''}"`,
      `"${p.project_manager || ''}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `NetSec_Projects_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Add Project Submit
  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      if (res.ok) {
        const created = await res.json();
        setShowAddModal(false);
        fetchProjects();
        setActiveProject(created);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Open Edit Modal
  const openEditModal = (proj: ProjectItem) => {
    setFormData({
      title: proj.title || '',
      project_code: proj.project_code || '',
      client_name: proj.client_name || '',
      service: proj.service || 'Web Development',
      status: proj.status || 'In Progress',
      progress: proj.progress || 0,
      start_date: proj.start_date ? proj.start_date.split('T')[0] : '',
      due_date: proj.due_date ? proj.due_date.split('T')[0] : '',
      days_left: proj.days_left || '45 days left',
      budget: proj.budget || '₹2,50,000',
      project_manager: proj.project_manager || 'Himanshu Chavda',
      description: proj.description || '',
      icon_bg: proj.icon_bg || 'bg-blue-600',
      icon_type: proj.icon_type || 'globe',
    });
    setShowEditModal(true);
  };

  // Save Edit Submit
  const handleUpdateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject) return;
    try {
      const res = await fetch(`/api/projects/${activeProject.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      if (res.ok) {
        const updated = await res.json();
        setShowEditModal(false);
        fetchProjects();
        setActiveProject(updated);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Delete Project
  const handleDeleteProject = async (id: number) => {
    if (!canDelete) {
      showGlobalToast('Permission Denied', 'You do not have permission to delete projects.', 'error');
      return;
    }
    if (!confirm('Are you sure you want to delete this project?')) return;
    try {
      const res = await fetch(`/api/projects/${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showGlobalToast('Project Deleted', 'Project removed from database.', 'success');
        fetchProjects();
        if (activeProject?.id === id) {
          setActiveProject(null);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1720px] w-full mx-auto font-sans">
        {/* View-Only Banner */}
        {isViewOnly && (
          <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold text-amber-900 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>View-Only Mode: Your role has read-only permission. Creating, modifying, or deleting projects is restricted.</span>
            </div>
            <span className="self-start sm:self-auto px-2 py-0.5 rounded bg-amber-200 text-amber-900 text-[10px] font-extrabold uppercase">Read Only</span>
          </div>
        )}

        {/* Top Header & Page Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Projects</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Manage and track all your projects, tasks, and deliverables.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Breadcrumb */}
            <div className="text-xs text-slate-400 font-medium mr-2 hidden sm:flex items-center gap-1.5">
              <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
              <span>&gt;</span>
              <span className="text-slate-700 font-semibold">Projects</span>
            </div>

            {/* Dropdown Filter */}
            <div className="relative">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="appearance-none bg-white border border-slate-200/90 text-slate-700 text-xs font-semibold px-3.5 py-2 pr-8 rounded-xl hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs transition-all cursor-pointer"
              >
                <option value="All Projects">All Projects</option>
                <option value="Web Development">Web Development</option>
                <option value="Website Development">Website Development</option>
                <option value="Mobile App">Mobile App</option>
                <option value="IT Infrastructure">IT Infrastructure</option>
                <option value="Cloud Services">Cloud Services</option>
                <option value="Cyber Security">Cyber Security</option>
                <option value="E-commerce">E-commerce</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* + Add Project Button (Matching Service page) */}
            {!isViewOnly && canCreate ? (
              <Link
                href="/projects/new"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-sm shadow-blue-500/20 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Project</span>
              </Link>
            ) : (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs">
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                <span>View Only</span>
              </div>
            )}
          </div>
        </div>

        {/* Tab Filters & Search Controls Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200/80 pb-1">
          {/* Status Tabs */}
          <div className="flex items-center gap-6 overflow-x-auto text-sm no-scrollbar">
            <button
              onClick={() => { setActiveTab('All'); setCurrentPage(1); }}
              className={`pb-3 font-semibold transition-all whitespace-nowrap border-b-2 ${
                activeTab === 'All'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              All Projects ({stats.total})
            </button>
            <button
              onClick={() => { setActiveTab('In Progress'); setCurrentPage(1); }}
              className={`pb-3 font-semibold transition-all whitespace-nowrap border-b-2 ${
                activeTab === 'In Progress'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              In Progress ({stats.inProgress})
            </button>
            <button
              onClick={() => { setActiveTab('Completed'); setCurrentPage(1); }}
              className={`pb-3 font-semibold transition-all whitespace-nowrap border-b-2 ${
                activeTab === 'Completed'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Completed ({stats.completed})
            </button>
            <button
              onClick={() => { setActiveTab('On Hold'); setCurrentPage(1); }}
              className={`pb-3 font-semibold transition-all whitespace-nowrap border-b-2 ${
                activeTab === 'On Hold'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              On Hold ({stats.onHold})
            </button>
            <button
              onClick={() => { setActiveTab('Overdue'); setCurrentPage(1); }}
              className={`pb-3 font-semibold transition-all whitespace-nowrap border-b-2 ${
                activeTab === 'Overdue'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Overdue ({stats.overdue})
            </button>
          </div>

          {/* Right Search, Filters & Export */}
          <div className="flex items-center gap-3 pb-3">
            {/* Search Input */}
            <div className="relative w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search projects..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                className="w-full pl-9 pr-4 py-1.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
              />
            </div>

            {/* Filters Button */}
            <button
              onClick={() => {
                if (selectedCategory !== 'All Projects') setSelectedCategory('All Projects');
                else setSelectedCategory('Web Development');
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200/90 hover:bg-slate-50 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
              <span>Filters</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {/* Export Button */}
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200/90 hover:bg-slate-50 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs transition-colors"
              title="Export to CSV"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export</span>
            </button>

            {/* More Options */}
            <div className="relative">
              <button
                onClick={() => setMenuOpenId(menuOpenId === -999 ? null : -999)}
                className="p-1.5 bg-white border border-slate-200/90 hover:bg-slate-50 rounded-xl text-slate-500 hover:text-slate-800 shadow-2xs transition-colors"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
              {menuOpenId === -999 && (
                <div className="absolute right-0 mt-2 w-44 bg-white rounded-xl shadow-lg border border-slate-100 py-1.5 z-40">
                  <button
                    onClick={() => { fetchProjects(); setMenuOpenId(null); }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Refresh List
                  </button>
                  <button
                    onClick={() => { setSelectedIds(paginatedProjects.map((p) => p.id)); setMenuOpenId(null); }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Select All on Page
                  </button>
                  <button
                    onClick={() => { setSelectedIds([]); setMenuOpenId(null); }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Deselect All
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Full-Width Table View */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col justify-between">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[850px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={
                        paginatedProjects.length > 0 &&
                        paginatedProjects.every((p) => selectedIds.includes(p.id))
                      }
                      onChange={handleSelectAll}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                    />
                  </th>
                  <th className="py-3.5 px-3">Project Name</th>
                  <th className="py-3.5 px-3">Client</th>
                  <th className="py-3.5 px-3">Service</th>
                  <th className="py-3.5 px-3">Status</th>
                  <th className="py-3.5 px-3">Progress</th>
                  <th className="py-3.5 px-3">Timeline</th>
                  <th className="py-3.5 px-3">Budget</th>
                  <th className="py-3.5 px-3">Team</th>
                  <th className="py-3.5 pr-4 pl-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-400">
                      <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent mb-2"></div>
                      <p>Loading projects from database...</p>
                    </td>
                  </tr>
                ) : paginatedProjects.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-400">
                      <Folder className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="font-semibold text-slate-600">No projects found</p>
                      <p className="text-xs text-slate-400 mt-1">Try adjusting your filters or search criteria.</p>
                    </td>
                  </tr>
                ) : (
                  paginatedProjects.map((proj) => {
                    const teamMembers = getTeamList(proj.team_members);

                    return (
                      <tr
                        key={proj.id}
                        onClick={() => router.push(`/projects/${proj.id}`)}
                        className="transition-colors cursor-pointer group hover:bg-slate-50/70"
                      >
                        {/* Checkbox */}
                        <td
                          className="py-3.5 pl-4 pr-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(proj.id)}
                            onChange={() => handleSelectOne(proj.id)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                          />
                        </td>

                        {/* Project Name & Code */}
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-3">
                            {renderProjectIcon(proj.icon_type, proj.icon_bg)}
                            <div>
                              <h4 className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                                {proj.title}
                              </h4>
                              <span className="text-[11px] text-slate-400 font-medium">
                                {proj.project_code}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Client */}
                        <td className="py-3.5 px-3 text-slate-600 font-medium whitespace-nowrap">
                          {proj.client_name}
                        </td>

                        {/* Service Badge */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span className="inline-block px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-blue-50 text-blue-600 border border-blue-200/50">
                            {proj.service || proj.category || 'Web Development'}
                          </span>
                        </td>

                        {/* Status Badge */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${getStatusBadge(
                              proj.status
                            )}`}
                          >
                            {proj.status}
                          </span>
                        </td>

                        {/* Progress */}
                        <td className="py-3.5 px-3 w-32 whitespace-nowrap">
                          <div className="space-y-1">
                            <span className="text-[11px] font-bold text-slate-700">
                              {proj.progress}%
                            </span>
                            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${getProgressColor(proj.status)}`}
                                style={{ width: `${proj.progress}%` }}
                              ></div>
                            </div>
                          </div>
                        </td>

                        {/* Timeline */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <p className="font-semibold text-slate-800">
                            {proj.status === 'On Hold' && !proj.due_date ? '—' : formatDateDisplay(proj.due_date)}
                          </p>
                          <p
                            className={`text-[10px] font-medium ${
                              proj.status === 'Completed'
                                ? 'text-emerald-600'
                                : proj.status === 'On Hold'
                                ? 'text-orange-500'
                                : proj.status === 'Overdue'
                                ? 'text-rose-600'
                                : 'text-slate-400'
                            }`}
                          >
                            {proj.days_left || (proj.status === 'Completed' ? 'Completed' : 'In Progress')}
                          </p>
                        </td>

                        {/* Budget */}
                        <td className="py-3.5 px-3 whitespace-nowrap font-semibold text-slate-800 font-mono">
                          {proj.budget || '₹2,50,000'}
                        </td>

                        {/* Team Avatars */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex items-center -space-x-2">
                            {teamMembers.slice(0, 2).map((m, idx) => (
                              <img
                                key={idx}
                                src={m.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${m.name}`}
                                alt={m.name}
                                title={`${m.name} (${m.role || 'Member'})`}
                                className="w-7 h-7 rounded-full border-2 border-white object-cover shadow-2xs"
                              />
                            ))}
                            {teamMembers.length > 2 && (
                              <div className="w-7 h-7 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold flex items-center justify-center border-2 border-white shadow-2xs">
                                +{teamMembers.length - 2}
                              </div>
                            )}
                            {teamMembers.length === 0 && (
                              <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 text-[10px] font-bold flex items-center justify-center border-2 border-white">
                                HC
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Actions Menu (Icon Only) */}
                        <td
                          className="py-3.5 pr-4 pl-2 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              href={`/projects/${proj.id}`}
                              className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                              title="View Project Details"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </Link>
                            {canEdit ? (
                              <Link
                                href={`/projects/${proj.id}/edit`}
                                className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                                title="Edit Project"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Link>
                            ) : (
                              <span
                                className="p-1.5 rounded-lg text-slate-300 bg-slate-100 cursor-not-allowed opacity-50"
                                title="Edit restricted"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </span>
                            )}
                            {canDelete ? (
                              <button
                                type="button"
                                onClick={() => handleDeleteProject(proj.id)}
                                className="p-1.5 rounded-lg text-rose-600 bg-rose-50/80 hover:bg-rose-100 transition-colors cursor-pointer"
                                title="Delete Project"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <span
                                className="p-1.5 rounded-lg text-slate-300 bg-slate-100 cursor-not-allowed opacity-50"
                                title="Delete restricted"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </span>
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

          {/* Pagination Bar */}
          <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <div>
              Showing{' '}
              <span className="font-semibold text-slate-800">
                {filteredProjects.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}
              </span>{' '}
              to{' '}
              <span className="font-semibold text-slate-800">
                {Math.min(currentPage * itemsPerPage, filteredProjects.length)}
              </span>{' '}
              of{' '}
              <span className="font-semibold text-slate-800">
                {filteredProjects.length}
              </span>{' '}
              projects
            </div>

            {/* Page Buttons */}
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                <button
                  key={page}
                  onClick={() => setCurrentPage(page)}
                  className={`w-7 h-7 rounded-lg text-xs font-semibold transition-colors ${
                    currentPage === page
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {page}
                </button>
              ))}
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Page Size Selector */}
            <div className="flex items-center gap-2">
              <span>Show</span>
              <select
                value={itemsPerPage}
                onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                className="bg-white border border-slate-200 rounded-lg px-2 py-1 font-semibold text-slate-700 text-xs focus:outline-none"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
              </select>
              <span>per page</span>
            </div>
          </div>
        </div>
      </main>

      {/* MODAL: ADD NEW PROJECT */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-100 max-w-lg w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">Add New Project</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Project Code</label>
                  <input
                    type="text"
                    required
                    value={formData.project_code}
                    onChange={(e) => setFormData({ ...formData, project_code: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Service Category</label>
                  <select
                    value={formData.service}
                    onChange={(e) => setFormData({ ...formData, service: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="Web Development">Web Development</option>
                    <option value="Website Development">Website Development</option>
                    <option value="Mobile App">Mobile App</option>
                    <option value="IT Infrastructure">IT Infrastructure</option>
                    <option value="Cloud Services">Cloud Services</option>
                    <option value="Cyber Security">Cyber Security</option>
                    <option value="E-commerce">E-commerce</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Project Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Evegah Mobility Portal"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Client Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Evegah Mobility Pvt. Ltd."
                    value={formData.client_name}
                    onChange={(e) => setFormData({ ...formData, client_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Planning">Planning</option>
                    <option value="On Hold">On Hold</option>
                    <option value="Overdue">Overdue</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Start Date</label>
                  <input
                    type="date"
                    value={formData.start_date}
                    onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Due Date</label>
                  <input
                    type="date"
                    value={formData.due_date}
                    onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Progress ({formData.progress}%)</label>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={formData.progress}
                    onChange={(e) => setFormData({ ...formData, progress: Number(e.target.value) })}
                    className="w-full mt-2"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Description</label>
                <textarea
                  rows={3}
                  placeholder="Enter project deliverables and specifications..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-700 hover:bg-slate-50 font-semibold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-xs shadow-xs"
                >
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT PROJECT */}
      {showEditModal && activeProject && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-100 max-w-lg w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">Edit Project: {activeProject.project_code}</h3>
              <button
                onClick={() => setShowEditModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateProject} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Project Title</label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Client Name</label>
                  <input
                    type="text"
                    required
                    value={formData.client_name}
                    onChange={(e) => setFormData({ ...formData, client_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Service Category</label>
                  <select
                    value={formData.service}
                    onChange={(e) => setFormData({ ...formData, service: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="Web Development">Web Development</option>
                    <option value="Website Development">Website Development</option>
                    <option value="Mobile App">Mobile App</option>
                    <option value="IT Infrastructure">IT Infrastructure</option>
                    <option value="Cloud Services">Cloud Services</option>
                    <option value="Cyber Security">Cyber Security</option>
                    <option value="E-commerce">E-commerce</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Planning">Planning</option>
                    <option value="On Hold">On Hold</option>
                    <option value="Overdue">Overdue</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Progress ({formData.progress}%)</label>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={formData.progress}
                    onChange={(e) => setFormData({ ...formData, progress: Number(e.target.value) })}
                    className="w-full mt-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Start Date</label>
                  <input
                    type="date"
                    value={formData.start_date}
                    onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Due Date</label>
                  <input
                    type="date"
                    value={formData.due_date}
                    onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Project Manager</label>
                <input
                  type="text"
                  value={formData.project_manager}
                  onChange={(e) => setFormData({ ...formData, project_manager: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Description</label>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-700 hover:bg-slate-50 font-semibold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-xs shadow-xs"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
