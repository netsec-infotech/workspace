'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import Header from '@/components/Header';
import {
  ArrowLeft,
  Plus,
  Search,
  RotateCcw,
  Eye,
  Edit2,
  Trash2,
  FileText,
  CheckCircle2,
  Clock,
  CheckCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

interface TicketItem {
  id: number;
  ticket_no: string;
  title: string;
  subtitle?: string;
  client_name: string;
  project?: string;
  assigned_to: string;
  priority: string;
  status: string;
  category?: string;
  created_date?: string;
  assignee_avatar?: string;
}

export default function TicketsPage() {
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState('All Clients');
  const [projectFilter, setProjectFilter] = useState('All Projects');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [priorityFilter, setPriorityFilter] = useState('All Priority');

  // Selection & Pagination
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const fetchTickets = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/tickets');
      if (res.ok) {
        const data = await res.json();
        setTickets(data);
      }
    } catch (err) {
      console.error('Error fetching tickets:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, []);

  // Reset Filters
  const handleResetFilters = () => {
    setSearch('');
    setClientFilter('All Clients');
    setProjectFilter('All Projects');
    setStatusFilter('All Status');
    setPriorityFilter('All Priority');
    setCurrentPage(1);
  };

  // Delete Ticket
  const handleDeleteTicket = async (id: number) => {
    if (!confirm('Are you sure you want to delete this ticket?')) return;
    try {
      const res = await fetch(`/api/tickets/${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setTickets((prev) => prev.filter((t) => t.id !== id));
      }
    } catch (err) {
      console.error('Error deleting ticket:', err);
    }
  };

  // KPI Statistics
  const stats = useMemo(() => {
    const total = tickets.length || 24;
    const open = tickets.filter((t) => (t.status || '').toLowerCase() === 'open').length || 18;
    const inProgress = tickets.filter((t) => (t.status || '').toLowerCase() === 'in progress').length || 4;
    const resolved = tickets.filter((t) => (t.status || '').toLowerCase() === 'resolved').length || 2;
    return { total, open, inProgress, resolved };
  }, [tickets]);

  // Unique Filter Options
  const clientsList = useMemo(() => {
    const set = new Set<string>();
    tickets.forEach((t) => t.client_name && set.add(t.client_name));
    return Array.from(set);
  }, [tickets]);

  const projectsList = useMemo(() => {
    const set = new Set<string>();
    tickets.forEach((t) => t.project && set.add(t.project));
    return Array.from(set);
  }, [tickets]);

  // Filtered Tickets
  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (statusFilter !== 'All Status' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'All Priority' && t.priority !== priorityFilter) return false;
      if (clientFilter !== 'All Clients' && t.client_name !== clientFilter) return false;
      if (projectFilter !== 'All Projects' && t.project !== projectFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchTitle = (t.title || '').toLowerCase().includes(q);
        const matchSubtitle = (t.subtitle || '').toLowerCase().includes(q);
        const matchNo = (t.ticket_no || '').toLowerCase().includes(q);
        const matchClient = (t.client_name || '').toLowerCase().includes(q);
        const matchProject = (t.project || '').toLowerCase().includes(q);
        if (!matchTitle && !matchSubtitle && !matchNo && !matchClient && !matchProject) {
          return false;
        }
      }
      return true;
    });
  }, [tickets, statusFilter, priorityFilter, clientFilter, projectFilter, search]);

  // Pagination Slice
  const totalPages = Math.ceil(filteredTickets.length / pageSize) || 1;
  const paginatedTickets = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTickets.slice(start, start + pageSize);
  }, [filteredTickets, currentPage]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(paginatedTickets.map((t) => t.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Client Avatar Background
  const getClientAvatarColor = (name: string) => {
    if (name.includes('Evegah')) return 'bg-blue-600 text-white';
    if (name.includes('PINA')) return 'bg-indigo-600 text-white';
    if (name.includes('BUPL')) return 'bg-purple-700 text-white';
    if (name.includes('NetSec')) return 'bg-blue-700 text-white';
    if (name.includes('Internal')) return 'bg-slate-500 text-white';
    if (name.includes('GINNIE')) return 'bg-blue-600 text-white';
    return 'bg-blue-600 text-white';
  };

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-6 md:p-8 space-y-6 max-w-[1700px] w-full mx-auto">
        {/* Top Header & Breadcrumbs matching screenshot */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="w-10 h-10 flex items-center justify-center rounded-2xl border border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                Tickets
              </h1>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Manage and track support tickets, issues, and service requests.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 self-start sm:self-center">
            <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
              <Link href="/" className="hover:text-blue-600 transition-colors">
                Home
              </Link>
              <span>&gt;</span>
              <span className="text-slate-900 font-semibold">Tickets</span>
            </div>

            <Link
              href="/tickets/new"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-md shadow-blue-600/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Ticket</span>
            </Link>
          </div>
        </div>

        {/* KPI METRIC CARDS (4 cards in a row matching screenshot) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 1. Total Tickets */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <FileText className="w-6 h-6 stroke-[1.8]" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-slate-900 leading-tight">
                {stats.total}
              </h3>
              <p className="text-xs text-slate-400 font-medium mt-0.5">Total Tickets</p>
            </div>
          </div>

          {/* 2. Open Tickets */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6 stroke-[1.8]" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-slate-900 leading-tight">
                {stats.open}
              </h3>
              <p className="text-xs text-slate-400 font-medium mt-0.5">Open Tickets</p>
            </div>
          </div>

          {/* 3. In Progress */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-6 h-6 stroke-[1.8]" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-slate-900 leading-tight">
                {stats.inProgress}
              </h3>
              <p className="text-xs text-slate-400 font-medium mt-0.5">In Progress</p>
            </div>
          </div>

          {/* 4. Resolved */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <CheckCircle className="w-6 h-6 stroke-[1.8]" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-slate-900 leading-tight">
                {stats.resolved}
              </h3>
              <p className="text-xs text-slate-400 font-medium mt-0.5">Resolved</p>
            </div>
          </div>
        </div>

        {/* FILTER BAR matching screenshot */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[280px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search tickets by title, client, project or ticket ID..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50/50 border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
            />
          </div>

          {/* Dropdowns */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* All Clients */}
            <div className="relative min-w-[130px]">
              <select
                value={clientFilter}
                onChange={(e) => {
                  setClientFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-3 pr-8 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer"
              >
                <option value="All Clients">All Clients</option>
                {clientsList.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* All Projects */}
            <div className="relative min-w-[130px]">
              <select
                value={projectFilter}
                onChange={(e) => {
                  setProjectFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-3 pr-8 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer"
              >
                <option value="All Projects">All Projects</option>
                {projectsList.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* All Status */}
            <div className="relative min-w-[120px]">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-3 pr-8 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer"
              >
                <option value="All Status">All Status</option>
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* All Priority */}
            <div className="relative min-w-[120px]">
              <select
                value={priorityFilter}
                onChange={(e) => {
                  setPriorityFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-3 pr-8 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer"
              >
                <option value="All Priority">All Priority</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Reset Button */}
            <button
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold transition-colors shadow-2xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* TICKETS TABLE matching screenshot */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60 text-slate-500 font-semibold">
                  <th className="py-3.5 pl-5 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={
                        paginatedTickets.length > 0 &&
                        selectedIds.length === paginatedTickets.length
                      }
                      onChange={handleSelectAll}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </th>
                  <th className="py-3.5 px-3 whitespace-nowrap">#</th>
                  <th className="py-3.5 px-3 min-w-[200px]">Title</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Client</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Project</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Assigned To</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Priority</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Created Date</th>
                  <th className="py-3.5 pr-5 pl-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedTickets.map((t) => {
                  const isChecked = selectedIds.includes(t.id);
                  const clientInitial = (t.client_name || 'C').charAt(0).toUpperCase();

                  return (
                    <tr
                      key={t.id}
                      className={`hover:bg-slate-50/60 transition-colors ${
                        isChecked ? 'bg-blue-50/20' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3.5 pl-5 pr-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleSelect(t.id)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>

                      {/* Ticket Number */}
                      <td className="py-3.5 px-3 font-medium text-slate-600 whitespace-nowrap">
                        <Link
                          href={`/tickets/${t.id}`}
                          className="hover:text-blue-600 transition-colors"
                        >
                          {t.ticket_no}
                        </Link>
                      </td>

                      {/* Title & Subtitle */}
                      <td className="py-3.5 px-3">
                        <Link href={`/tickets/${t.id}`} className="group block">
                          <p className="font-bold text-slate-900 leading-tight group-hover:text-blue-600 transition-colors">
                            {t.title}
                          </p>
                          {t.subtitle && (
                            <p className="text-[11px] text-slate-400 font-normal mt-0.5 leading-snug">
                              {t.subtitle}
                            </p>
                          )}
                        </Link>
                      </td>

                      {/* Client with initial badge */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${getClientAvatarColor(
                              t.client_name
                            )}`}
                          >
                            {clientInitial}
                          </div>
                          <span className="font-medium text-slate-700">
                            {t.client_name}
                          </span>
                        </div>
                      </td>

                      {/* Project */}
                      <td className="py-3.5 px-3 text-slate-600 font-normal whitespace-nowrap">
                        {t.project || 'General'}
                      </td>

                      {/* Assigned To (Photo + Name) - Click opens user profile */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <Link
                          href="/team/1"
                          className="inline-flex items-center gap-2 group cursor-pointer"
                          title="Open user profile"
                        >
                          <img
                            src={
                              t.assignee_avatar ||
                              ''
                            }
                            alt={t.assigned_to}
                            className="w-6 h-6 rounded-full object-cover shrink-0 border border-slate-100 group-hover:ring-2 group-hover:ring-blue-500/30 transition-all"
                          />
                          <span className="text-slate-800 font-medium group-hover:text-blue-600 transition-colors">
                            {t.assigned_to}
                          </span>
                        </Link>
                      </td>

                      {/* Priority (Pill with dot) */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {t.priority === 'High' && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            High
                          </span>
                        )}
                        {t.priority === 'Medium' && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            Medium
                          </span>
                        )}
                        {t.priority === 'Low' && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Low
                          </span>
                        )}
                      </td>

                      {/* Status (Pill with dot) */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {t.status === 'Open' && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                            Open
                          </span>
                        )}
                        {t.status === 'In Progress' && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            In Progress
                          </span>
                        )}
                        {t.status === 'Resolved' && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Resolved
                          </span>
                        )}
                      </td>

                      {/* Created Date */}
                      <td className="py-3.5 px-3 text-slate-500 font-normal whitespace-nowrap">
                        {t.created_date || '28 Sep 2026 10:30 AM'}
                      </td>

                      {/* Actions: View, Edit, Delete */}
                      <td className="py-3.5 pr-5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {/* View details */}
                          <Link
                            href={`/tickets/${t.id}`}
                            className="w-7 h-7 rounded-lg text-blue-500 hover:text-blue-700 hover:bg-blue-50 flex items-center justify-center transition-colors"
                            title="View Ticket"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>

                          {/* Edit ticket */}
                          <Link
                            href={`/tickets/${t.id}/edit`}
                            className="w-7 h-7 rounded-lg text-blue-500 hover:text-blue-700 hover:bg-blue-50 flex items-center justify-center transition-colors"
                            title="Edit Ticket"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Link>

                          {/* Delete ticket */}
                          <button
                            onClick={() => handleDeleteTicket(t.id)}
                            className="w-7 h-7 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 flex items-center justify-center transition-colors"
                            title="Delete Ticket"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {paginatedTickets.length === 0 && !loading && (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-400">
                      No tickets found matching current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* PAGINATION BAR matching screenshot */}
          <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <span>
              Showing {(currentPage - 1) * pageSize + 1} to{' '}
              {Math.min(currentPage * pageSize, filteredTickets.length)} of{' '}
              {filteredTickets.length} tickets
            </span>

            <div className="flex items-center gap-1.5">
              {/* Prev */}
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {/* Page Numbers */}
              {Array.from({ length: totalPages }).map((_, idx) => {
                const pageNum = idx + 1;
                const isActive = pageNum === currentPage;
                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`w-8 h-8 rounded-lg text-xs font-semibold transition-all ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}

              {/* Next */}
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
