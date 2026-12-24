'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import Header, { showGlobalToast } from '@/components/Header';
import { useModulePermission } from '@/utils/rbac';
import {
  Globe,
  Smartphone,
  Shield,
  Cloud,
  Server,
  ShoppingCart,
  Wrench,
  Headphones,
  Plus,
  Search,
  ExternalLink,
  Edit2,
  Trash2,
  Eye,
  Layers,
  CheckCircle2,
  PauseCircle,
  Tag,
  Network,
  Megaphone,
  PenTool,
  Database,
  Bot,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Code,
  SlidersHorizontal,
  Lock,
} from 'lucide-react';

interface ServiceItem {
  id: number;
  name: string;
  category: string;
  description: string;
  percentage?: number;
  active_projects?: number;
  color?: string;
  status: string;
  starting_price?: string;
  tags: string[] | string;
  icon_type?: string;
  created_at?: string;
}

export default function ServicesPage() {
  const { canCreate, canEdit, canDelete, isViewOnly } = useModulePermission('services');
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Controls
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [sortBy, setSortBy] = useState('Latest First');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  // Multi-select state
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [currentService, setCurrentService] = useState<ServiceItem | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    category: 'Cloud Solutions',
    description: '',
    starting_price: '₹25,000',
    status: 'Active',
    tags: 'AWS, Azure, Cloud Migration',
    icon_type: 'cloud',
    color: '#2563eb',
  });

  // Fetch Services from Backend API
  const fetchServices = async () => {
    try {
      const res = await fetch('/api/services');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setServices(data);
        }
      }
    } catch (err) {
      console.error('Failed to fetch services:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchServices();
  }, []);

  // Parse Tags Helper
  const parseTags = (tags: string[] | string): string[] => {
    if (Array.isArray(tags)) return tags;
    if (typeof tags === 'string') {
      try {
        const parsed = JSON.parse(tags);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {
        return tags.split(',').map((t) => t.trim()).filter(Boolean);
      }
    }
    return [];
  };

  // Date Formatter Helper (e.g. 16 May 2024)
  const formatCreatedDate = (dateVal?: string) => {
    if (!dateVal) return '16 May 2024';
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return dateVal;
      const day = d.getDate().toString().padStart(2, '0');
      const month = d.toLocaleString('en-US', { month: 'short' });
      const year = d.getFullYear();
      return `${day} ${month} ${year}`;
    } catch {
      return dateVal;
    }
  };

  // Visuals Helper: Icon & Color matching Reference Image
  const getServiceVisuals = (name: string, iconType?: string) => {
    const n = name.toLowerCase();
    const t = (iconType || '').toLowerCase();

    if (n.includes('cloud') || t === 'cloud') {
      return {
        Icon: Cloud,
        iconColor: 'text-blue-600',
        bgColor: 'bg-blue-50 border-blue-100',
      };
    }
    if (n.includes('cyber') || n.includes('security') || t === 'shield') {
      return {
        Icon: Shield,
        iconColor: 'text-blue-600',
        bgColor: 'bg-blue-50 border-blue-100',
      };
    }
    if (n.includes('web dev') || n.includes('website') || t === 'code') {
      return {
        Icon: Code,
        iconColor: 'text-blue-600',
        bgColor: 'bg-blue-50 border-blue-100',
      };
    }
    if (n.includes('mobile') || n.includes('app') || t === 'smartphone') {
      return {
        Icon: Smartphone,
        iconColor: 'text-blue-600',
        bgColor: 'bg-blue-50 border-blue-100',
      };
    }
    if (n.includes('support') || n.includes('amc') || t === 'wrench') {
      return {
        Icon: Server,
        iconColor: 'text-blue-600',
        bgColor: 'bg-blue-50 border-blue-100',
      };
    }
    if (n.includes('network') || t === 'network') {
      return {
        Icon: Network,
        iconColor: 'text-blue-600',
        bgColor: 'bg-blue-50 border-blue-100',
      };
    }
    if (n.includes('commerce') || t === 'shopping-cart') {
      return {
        Icon: ShoppingCart,
        iconColor: 'text-blue-600',
        bgColor: 'bg-blue-50 border-blue-100',
      };
    }
    if (n.includes('marketing') || t === 'megaphone') {
      return {
        Icon: Megaphone,
        iconColor: 'text-purple-600',
        bgColor: 'bg-purple-50 border-purple-100',
      };
    }
    if (n.includes('design') || n.includes('ui/ux') || t === 'pen-tool') {
      return {
        Icon: PenTool,
        iconColor: 'text-blue-600',
        bgColor: 'bg-blue-50 border-blue-100',
      };
    }
    if (n.includes('database') || t === 'database') {
      return {
        Icon: Database,
        iconColor: 'text-blue-600',
        bgColor: 'bg-blue-50 border-blue-100',
      };
    }
    if (n.includes('ai') || n.includes('automation') || t === 'bot') {
      return {
        Icon: Bot,
        iconColor: 'text-emerald-600',
        bgColor: 'bg-emerald-50 border-emerald-100',
      };
    }
    return {
      Icon: Layers,
      iconColor: 'text-blue-600',
      bgColor: 'bg-blue-50 border-blue-100',
    };
  };

  // Pastel Category Pill Badge Styles (Identical to Reference Image)
  const getCategoryBadgeClass = (category: string) => {
    const cat = (category || '').toLowerCase();
    if (cat.includes('cloud')) return 'bg-blue-100 text-blue-700';
    if (cat.includes('security')) return 'bg-purple-100 text-purple-700';
    if (cat.includes('development')) return 'bg-emerald-100 text-emerald-700';
    if (cat.includes('support')) return 'bg-amber-100 text-amber-800';
    if (cat.includes('network')) return 'bg-pink-100 text-pink-700';
    if (cat.includes('commerce')) return 'bg-amber-100 text-amber-900';
    if (cat.includes('marketing')) return 'bg-rose-100 text-rose-700';
    if (cat.includes('design')) return 'bg-indigo-100 text-indigo-700';
    if (cat.includes('database')) return 'bg-red-100 text-red-700';
    return 'bg-slate-100 text-slate-700';
  };

  // Status Toggle Switch Handler
  const handleToggleStatus = async (id: number, currentStatus: string) => {
    const nextStatus = currentStatus === 'Active' ? 'Inactive' : 'Active';

    // Optimistic UI update
    setServices((prev) =>
      prev.map((s) => (s.id === id ? { ...s, status: nextStatus } : s))
    );

    try {
      const res = await fetch(`/api/services/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (!res.ok) {
        // Fallback to PUT if PATCH not available
        await fetch(`/api/services/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        });
      }
    } catch (err) {
      console.error('Failed to update status:', err);
      // Revert optimistic update on failure
      fetchServices();
    }
  };

  // Delete Service Handler
  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this service?')) return;
    try {
      const res = await fetch(`/api/services/${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setServices((prev) => prev.filter((s) => s.id !== id));
        setSelectedIds((prev) => prev.filter((item) => item !== id));
        showGlobalToast('Service Deleted', 'Service was removed successfully.', 'warning');
      }
    } catch (err) {
      console.error('Failed to delete service:', err);
    }
  };

  // Open Edit Modal with Prepopulated Data
  const openEdit = (s: ServiceItem) => {
    setCurrentService(s);
    setFormData({
      name: s.name,
      category: s.category || 'Cloud Solutions',
      description: s.description || '',
      starting_price: s.starting_price || '₹25,000',
      status: s.status || 'Active',
      tags: parseTags(s.tags).join(', '),
      icon_type: s.icon_type || 'cloud',
      color: s.color || '#2563eb',
    });
    setShowEditModal(true);
  };

  // Open Detail Modal
  const openDetail = (s: ServiceItem) => {
    setCurrentService(s);
    setShowDetailModal(true);
  };

  // Create Service Handler
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const tagArray = formData.tags.split(',').map((t) => t.trim()).filter(Boolean);
      const res = await fetch('/api/services', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          category: formData.category,
          description: formData.description,
          starting_price: formData.starting_price,
          status: formData.status,
          tags: tagArray,
          icon_type: formData.icon_type,
          color: formData.color,
        }),
      });

      if (res.ok) {
        setShowAddModal(false);
        showGlobalToast('Service Created', `Service "${formData.name}" created successfully!`, 'success');
        setFormData({
          name: '',
          category: 'Cloud Solutions',
          description: '',
          starting_price: '₹25,000',
          status: 'Active',
          tags: 'AWS, Azure, Cloud Migration',
          icon_type: 'cloud',
          color: '#2563eb',
        });
        fetchServices();
      }
    } catch (err) {
      console.error('Failed to create service:', err);
    }
  };

  // Update Service Handler
  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentService) return;
    try {
      const tagArray = formData.tags.split(',').map((t) => t.trim()).filter(Boolean);
      const res = await fetch(`/api/services/${currentService.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          category: formData.category,
          description: formData.description,
          starting_price: formData.starting_price,
          status: formData.status,
          tags: tagArray,
          icon_type: formData.icon_type,
          color: formData.color,
        }),
      });

      if (res.ok) {
        setShowEditModal(false);
        showGlobalToast('Service Updated', `Service "${formData.name}" updated successfully!`, 'success');
        setCurrentService(null);
        fetchServices();
      }
    } catch (err) {
      console.error('Failed to update service:', err);
    }
  };

  // Metric Computations
  const totalCount = services.length;
  const activeCount = services.filter((s) => s.status === 'Active').length;
  const inactiveCount = services.filter((s) => s.status === 'Inactive').length;
  const uniqueCategories = useMemo(() => {
    const cats = new Set(services.map((s) => s.category).filter(Boolean));
    return Array.from(cats);
  }, [services]);
  const categoriesCount = uniqueCategories.length || 6;

  // Filtered & Sorted Services
  const filteredServices = useMemo(() => {
    return services
      .filter((s) => {
        // Search
        const query = searchQuery.toLowerCase();
        const matchesSearch =
          !query ||
          s.name.toLowerCase().includes(query) ||
          s.description.toLowerCase().includes(query) ||
          s.category.toLowerCase().includes(query) ||
          parseTags(s.tags).some((t) => t.toLowerCase().includes(query));

        // Category Filter
        const matchesCategory =
          selectedCategory === 'All Categories' || s.category === selectedCategory;

        // Status Filter
        const matchesStatus =
          statusFilter === 'All Status' || s.status === statusFilter;

        return matchesSearch && matchesCategory && matchesStatus;
      })
      .sort((a, b) => {
        if (sortBy === 'Latest First') {
          return (new Date(b.created_at || '').getTime() || b.id) - (new Date(a.created_at || '').getTime() || a.id);
        }
        if (sortBy === 'Oldest First') {
          return (new Date(a.created_at || '').getTime() || a.id) - (new Date(b.created_at || '').getTime() || b.id);
        }
        if (sortBy === 'Name (A-Z)') {
          return a.name.localeCompare(b.name);
        }
        if (sortBy === 'Name (Z-A)') {
          return b.name.localeCompare(a.name);
        }
        return 0;
      });
  }, [services, searchQuery, selectedCategory, statusFilter, sortBy]);

  // Paginated Slices
  const totalPages = Math.ceil(filteredServices.length / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedServices = filteredServices.slice(startIndex, startIndex + itemsPerPage);

  // Handle Select All Checkbox
  const allCurrentPageSelected =
    paginatedServices.length > 0 &&
    paginatedServices.every((s) => selectedIds.includes(s.id));

  const handleSelectAll = () => {
    if (allCurrentPageSelected) {
      const pageIds = paginatedServices.map((s) => s.id);
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      const pageIds = paginatedServices.map((s) => s.id);
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleToggleRow = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <>
      {/* Top Header */}
      <Header showSubheader={false} />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1720px] w-full mx-auto font-sans">
        {/* View-Only Mode Banner */}
        {isViewOnly && (
          <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold text-amber-900 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>View-Only Mode: Your role has read-only permission. Creating, editing, or deleting services is restricted.</span>
            </div>
            <span className="self-start sm:self-auto px-2 py-0.5 rounded bg-amber-200 text-amber-900 text-[10px] font-extrabold uppercase">Read Only</span>
          </div>
        )}

        {/* 1. Page Title & Breadcrumb Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Services</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Manage your service offerings, categories and availability.
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-2">
            {/* Breadcrumb matching reference image */}
            <div className="text-xs text-slate-400 font-medium">
              Home &gt; <span className="text-slate-600 font-semibold">Services</span>
            </div>

            {!isViewOnly ? (
              <Link
                href="/services/new"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-sm shadow-blue-500/20 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Service</span>
              </Link>
            ) : (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs">
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                <span>View Only</span>
              </div>
            )}
          </div>
        </div>

        {/* 2. Filter & Controls Bar */}
        <div className="bg-white rounded-2xl p-3 border border-slate-100 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            {/* Search Input */}
            <div className="relative min-w-[240px] flex-1 max-w-sm">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search services..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-transparent focus:border-blue-500 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none transition-all"
              />
            </div>

            {/* Category Dropdown */}
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-slate-50 hover:bg-slate-100/80 border border-slate-200/60 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="All Categories">All Categories</option>
              {uniqueCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {/* Status Dropdown */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-slate-50 hover:bg-slate-100/80 border border-slate-200/60 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="All Status">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-slate-50 hover:bg-slate-100/80 border border-slate-200/60 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="Latest First">Sort by: Latest First</option>
              <option value="Oldest First">Sort by: Oldest First</option>
              <option value="Name (A-Z)">Sort by: Name (A-Z)</option>
              <option value="Name (Z-A)">Sort by: Name (Z-A)</option>
            </select>
          </div>

          {/* List vs Grid View Toggle Buttons with Selected Glass Effect */}
          <div className="flex items-center gap-1.5 self-end md:self-auto p-1 bg-slate-100/80 rounded-2xl border border-slate-200/60">
            <button
              onClick={() => setViewMode('list')}
              className={`p-2 rounded-xl transition-all cursor-pointer ${
                viewMode === 'list'
                  ? 'backdrop-blur-md bg-white text-blue-700 shadow-xs border border-white/80 font-bold ring-1 ring-blue-500/20'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Table View"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`p-2 rounded-xl transition-all cursor-pointer ${
                viewMode === 'grid'
                  ? 'backdrop-blur-md bg-white text-blue-700 shadow-xs border border-white/80 font-bold ring-1 ring-blue-500/20'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Grid View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4. Table View (Main View from Reference Image) */}
        {viewMode === 'list' ? (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] font-semibold text-slate-500 tracking-wider">
                    <th className="py-3 px-4 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={allCurrentPageSelected}
                        onChange={handleSelectAll}
                        className="rounded text-blue-600 focus:ring-blue-500 w-3.5 h-3.5 cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-3 w-10 text-center">#</th>
                    <th className="py-3 px-4 min-w-[240px]">Service</th>
                    <th className="py-3 px-4 min-w-[130px]">Category</th>
                    <th className="py-3 px-4 min-w-[280px]">Tags</th>
                    <th className="py-3 px-4 min-w-[120px]">Status</th>
                    <th className="py-3 px-4 min-w-[120px]">Created On</th>
                    <th className="py-3 px-4 min-w-[140px] text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        Loading services...
                      </td>
                    </tr>
                  ) : paginatedServices.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        No services found matching the criteria.
                      </td>
                    </tr>
                  ) : (
                    paginatedServices.map((service, index) => {
                      const visuals = getServiceVisuals(service.name, service.icon_type);
                      const Icon = visuals.Icon;
                      const isSelected = selectedIds.includes(service.id);
                      const tagsList = parseTags(service.tags);
                      const rowNum = startIndex + index + 1;

                      return (
                        <tr
                          key={service.id}
                          className={`hover:bg-slate-50/70 transition-colors ${
                            isSelected ? 'bg-blue-50/30' : ''
                          }`}
                        >
                          {/* Row Checkbox */}
                          <td className="py-3.5 px-4 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleRow(service.id)}
                              className="rounded text-blue-600 focus:ring-blue-500 w-3.5 h-3.5 cursor-pointer"
                            />
                          </td>

                          {/* Index # */}
                          <td className="py-3.5 px-3 text-center text-slate-400 font-medium">
                            {rowNum}
                          </td>

                          {/* Service: Icon + Name + Description */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${visuals.bgColor} ${visuals.iconColor}`}
                              >
                                <Icon className="w-4.5 h-4.5" />
                              </div>
                              <div className="min-w-0">
                                <h4 className="font-bold text-slate-900 leading-tight">
                                  {service.name}
                                </h4>
                                <p className="text-[11.5px] text-slate-400 truncate max-w-xs mt-0.5">
                                  {service.description}
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* Category Badge */}
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-block px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap ${getCategoryBadgeClass(
                                service.category
                              )}`}
                            >
                              {service.category}
                            </span>
                          </td>

                          {/* Tags */}
                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {tagsList.slice(0, 4).map((tag, tIdx) => (
                                <span
                                  key={tIdx}
                                  className="inline-block px-2 py-0.5 bg-slate-100/80 text-slate-600 rounded text-[11px] font-medium border border-slate-200/50 whitespace-nowrap"
                                >
                                  {tag}
                                </span>
                              ))}
                              {tagsList.length > 4 && (
                                <span className="text-[10px] text-slate-400 font-medium">
                                  +{tagsList.length - 4}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Status Toggle Switch */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(service.id, service.status)}
                                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                  service.status === 'Active'
                                    ? 'bg-emerald-500'
                                    : 'bg-slate-300'
                                }`}
                              >
                                <span
                                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                                    service.status === 'Active'
                                      ? 'translate-x-4'
                                      : 'translate-x-0'
                                  }`}
                                />
                              </button>
                              <span
                                className={`text-xs font-semibold ${
                                  service.status === 'Active'
                                    ? 'text-emerald-700'
                                    : 'text-slate-400'
                                }`}
                              >
                                {service.status === 'Active' ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                          </td>

                          {/* Created On Date */}
                          <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap font-medium text-[11.5px]">
                            {formatCreatedDate(service.created_at)}
                          </td>

                          {/* Action Buttons: Detail, Edit, Delete (Icon Only) */}
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Detail Button */}
                              <Link
                                href={`/services/${service.id}`}
                                className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                                title="View Details"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </Link>

                              {/* Edit Button */}
                              {canEdit ? (
                                <Link
                                  href={`/services/${service.id}/edit`}
                                  className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                                  title="Edit Service"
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

                              {/* Delete Button */}
                              {canDelete ? (
                                <button
                                  onClick={() => handleDelete(service.id)}
                                  className="p-1.5 rounded-lg text-rose-600 bg-rose-50/80 hover:bg-rose-100 transition-colors cursor-pointer"
                                  title="Delete Service"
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

            {/* Pagination Matching Screenshot */}
            <div className="px-6 py-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
              <div>
                Showing{' '}
                <span className="font-semibold text-slate-700">
                  {filteredServices.length === 0 ? 0 : startIndex + 1}
                </span>{' '}
                to{' '}
                <span className="font-semibold text-slate-700">
                  {Math.min(startIndex + itemsPerPage, filteredServices.length)}
                </span>{' '}
                of{' '}
                <span className="font-semibold text-slate-700">
                  {filteredServices.length}
                </span>{' '}
                services
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                  <button
                    key={page}
                    onClick={() => setCurrentPage(page)}
                    className={`w-8 h-8 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      currentPage === page
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {page}
                  </button>
                ))}

                <button
                  disabled={currentPage === totalPages || totalPages === 0}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* 5. Grid View Option */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {paginatedServices.map((service) => {
              const visuals = getServiceVisuals(service.name, service.icon_type);
              const Icon = visuals.Icon;
              const tagsList = parseTags(service.tags);

              return (
                <div
                  key={service.id}
                  className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center border ${visuals.bgColor} ${visuals.iconColor}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${getCategoryBadgeClass(
                          service.category
                        )}`}
                      >
                        {service.category}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-bold text-slate-900 text-base">{service.name}</h4>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                        {service.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {tagsList.map((tag, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 bg-slate-100/80 text-slate-600 rounded text-[11px] font-medium border border-slate-200/50"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(service.id, service.status)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          service.status === 'Active' ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                            service.status === 'Active' ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span
                        className={`text-xs font-semibold ${
                          service.status === 'Active' ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {service.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/services/${service.id}`}
                        className="p-1.5 rounded-lg text-blue-600 bg-blue-50 hover:bg-blue-100 cursor-pointer"
                        title="View Details"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </Link>
                      <Link
                        href={`/services/${service.id}/edit`}
                        className="p-1.5 rounded-lg text-blue-600 bg-blue-50 hover:bg-blue-100 cursor-pointer"
                        title="Edit Service"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </Link>
                      <button
                        onClick={() => handleDelete(service.id)}
                        className="p-1.5 rounded-lg text-rose-600 bg-rose-50 hover:bg-rose-100 cursor-pointer"
                        title="Delete Service"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ========================================================= */}
        {/* MODAL: ADD NEW SERVICE                                    */}
        {/* ========================================================= */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">Add New Service</h3>
                <button
                  onClick={() => setShowAddModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreate} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Service Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Cloud & DevOps"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                    >
                      <option value="Cloud Solutions">Cloud Solutions</option>
                      <option value="Security">Security</option>
                      <option value="Development">Development</option>
                      <option value="IT Support">IT Support</option>
                      <option value="Networking">Networking</option>
                      <option value="E-Commerce">E-Commerce</option>
                      <option value="Marketing">Marketing</option>
                      <option value="Design">Design</option>
                      <option value="Database">Database</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Starting Price
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. ₹25,000"
                      value={formData.starting_price}
                      onChange={(e) =>
                        setFormData({ ...formData, starting_price: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Short description of the service..."
                    value={formData.description}
                    onChange={(e) =>
                      setFormData({ ...formData, description: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tags (Comma Separated)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. AWS, Azure, Cloud Migration, DevOps"
                    value={formData.tags}
                    onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Status
                    </label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Icon Type
                    </label>
                    <select
                      value={formData.icon_type}
                      onChange={(e) => setFormData({ ...formData, icon_type: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                    >
                      <option value="cloud">Cloud</option>
                      <option value="shield">Shield / Security</option>
                      <option value="code">Code / Web</option>
                      <option value="smartphone">Smartphone / Mobile</option>
                      <option value="wrench">Wrench / Support</option>
                      <option value="network">Network</option>
                      <option value="shopping-cart">Shopping Cart</option>
                      <option value="megaphone">Megaphone / Marketing</option>
                      <option value="pen-tool">Pen Tool / Design</option>
                      <option value="database">Database</option>
                      <option value="bot">AI / Bot</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 cursor-pointer"
                  >
                    Save Service
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* MODAL: EDIT SERVICE                                       */}
        {/* ========================================================= */}
        {showEditModal && currentService && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">Edit Service</h3>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleUpdate} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Service Name
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                    >
                      <option value="Cloud Solutions">Cloud Solutions</option>
                      <option value="Security">Security</option>
                      <option value="Development">Development</option>
                      <option value="IT Support">IT Support</option>
                      <option value="Networking">Networking</option>
                      <option value="E-Commerce">E-Commerce</option>
                      <option value="Marketing">Marketing</option>
                      <option value="Design">Design</option>
                      <option value="Database">Database</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Starting Price
                    </label>
                    <input
                      type="text"
                      value={formData.starting_price}
                      onChange={(e) =>
                        setFormData({ ...formData, starting_price: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={formData.description}
                    onChange={(e) =>
                      setFormData({ ...formData, description: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tags (Comma Separated)
                  </label>
                  <input
                    type="text"
                    value={formData.tags}
                    onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Status
                    </label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Icon Type
                    </label>
                    <select
                      value={formData.icon_type}
                      onChange={(e) => setFormData({ ...formData, icon_type: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                    >
                      <option value="cloud">Cloud</option>
                      <option value="shield">Shield / Security</option>
                      <option value="code">Code / Web</option>
                      <option value="smartphone">Smartphone / Mobile</option>
                      <option value="wrench">Wrench / Support</option>
                      <option value="network">Network</option>
                      <option value="shopping-cart">Shopping Cart</option>
                      <option value="megaphone">Megaphone / Marketing</option>
                      <option value="pen-tool">Pen Tool / Design</option>
                      <option value="database">Database</option>
                      <option value="bot">AI / Bot</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 cursor-pointer"
                  >
                    Update Service
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* MODAL: DETAIL VIEW                                        */}
        {/* ========================================================= */}
        {showDetailModal && currentService && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  {(() => {
                    const visuals = getServiceVisuals(
                      currentService.name,
                      currentService.icon_type
                    );
                    const Icon = visuals.Icon;
                    return (
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center border ${visuals.bgColor} ${visuals.iconColor}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                    );
                  })()}
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {currentService.name}
                    </h3>
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10.5px] font-semibold mt-0.5 ${getCategoryBadgeClass(
                        currentService.category
                      )}`}
                    >
                      {currentService.category}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setShowDetailModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <span className="font-semibold text-slate-500 block mb-0.5">Description</span>
                  <p className="text-slate-800 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    {currentService.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    <span className="font-semibold text-slate-500 block mb-0.5">Starting Price</span>
                    <p className="text-sm font-bold text-slate-900">
                      {currentService.starting_price || '₹25,000'}
                    </p>
                  </div>

                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    <span className="font-semibold text-slate-500 block mb-0.5">Status</span>
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full font-bold text-[11px] ${
                        currentService.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {currentService.status}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="font-semibold text-slate-500 block mb-1">Tags & Technologies</span>
                  <div className="flex flex-wrap gap-1.5">
                    {parseTags(currentService.tags).map((tag, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-1 bg-slate-100 text-slate-700 rounded-md font-medium text-[11px]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-100 flex items-center justify-between">
                  <span>Created: {formatCreatedDate(currentService.created_at)}</span>
                  <span>Service ID: #{currentService.id}</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowDetailModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
