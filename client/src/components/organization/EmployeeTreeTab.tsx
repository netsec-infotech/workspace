'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import {
  Search,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Users,
  Building2,
  Briefcase,
  Mail,
  Phone,
  MapPin,
  Calendar,
  X,
  ExternalLink,
  AlertTriangle,
  ChevronsDownUp,
  ChevronsUpDown,
  UserCheck,
  Shield,
  Award,
  RefreshCw,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { apiJson } from '@/lib/api';
import { isSuperAdmin } from '@/utils/rbac';
import type { OrgEmployeeNode, OrgTreeResponse } from './types';

function isAdminUser(user: any): boolean {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;
  const r = String(user.role || '').trim().toLowerCase();
  return r === 'admin' || r === 'administrator' || r === 'hr manager' || r === 'manager';
}

function statusDotColor(status: string) {
  const s = String(status || '').toLowerCase();
  if (s === 'active') return 'bg-emerald-500';
  if (s === 'on leave') return 'bg-amber-500';
  return 'bg-rose-500';
}

function statusBadgeClasses(status: string) {
  const s = String(status || '').toLowerCase();
  if (s === 'active') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (s === 'on leave') return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-rose-50 text-rose-700 border-rose-200';
}

export default function EmployeeTreeTab({ currentUser }: { currentUser: any }) {
  const canManage = isAdminUser(currentUser);
  const [data, setData] = useState<OrgTreeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [designationFilter, setDesignationFilter] = useState('All');
  const [managerFilter, setManagerFilter] = useState('All');
  const [includeInactive, setIncludeInactive] = useState(false);

  // Interactive tree state
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Pan & Zoom state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const loadTree = useCallback(async (showInactive = includeInactive) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<OrgTreeResponse>(
        `/api/organization/tree?includeInactive=${showInactive ? 'true' : 'false'}`
      );
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to load organization hierarchy.');
    } finally {
      setLoading(false);
    }
  }, [includeInactive]);

  useEffect(() => {
    loadTree(includeInactive);
  }, [includeInactive, loadTree]);

  const nodeMap = useMemo(() => {
    const m = new Map<string, OrgEmployeeNode>();
    for (const n of data?.nodes || []) {
      m.set(n.id, n);
    }
    return m;
  }, [data]);

  const selectedNode = selectedId ? nodeMap.get(selectedId) || null : null;

  // Ancestor path highlight for selected employee
  const highlightedPath = useMemo(() => {
    const set = new Set<string>();
    let cur = selectedId;
    const guard = new Set<string>();
    while (cur && !guard.has(cur)) {
      guard.add(cur);
      set.add(cur);
      cur = nodeMap.get(cur)?.resolvedManagerId || null;
    }
    return set;
  }, [selectedId, nodeMap]);

  // Filter matching
  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    deptFilter !== 'All' ||
    designationFilter !== 'All' ||
    managerFilter !== 'All';

  const matchedIds = useMemo(() => {
    if (!data) return new Set<string>();
    const q = searchQuery.trim().toLowerCase();
    const matches = new Set<string>();
    for (const n of data.nodes) {
      if (deptFilter !== 'All' && n.department !== deptFilter) continue;
      if (designationFilter !== 'All' && n.designation !== designationFilter) continue;
      if (managerFilter !== 'All' && n.resolvedManagerId !== managerFilter) continue;
      if (q) {
        const hay = `${n.name} ${n.designation} ${n.department} ${n.employeeId} ${n.email}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      matches.add(n.id);
    }
    return matches;
  }, [data, searchQuery, deptFilter, designationFilter, managerFilter]);

  // Keep ancestors of matched nodes visible in the tree when filtering
  const visibleIds = useMemo(() => {
    if (!data) return new Set<string>();
    if (!hasActiveFilters) return new Set(data.nodes.map((n) => n.id));
    const vis = new Set<string>();
    for (const id of Array.from(matchedIds)) {
      let cur: string | null = id;
      const guard = new Set<string>();
      while (cur && !guard.has(cur)) {
        guard.add(cur);
        vis.add(cur);
        cur = nodeMap.get(cur)?.resolvedManagerId || null;
      }
    }
    return vis;
  }, [data, hasActiveFilters, matchedIds, nodeMap]);

  const toggleCollapse = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => setCollapsedIds(new Set());
  const collapseAll = () => {
    if (!data) return;
    const managerIds = data.nodes
      .filter((n) => n.directReportsCount > 0 && !data.rootIds.includes(n.id))
      .map((n) => n.id);
    setCollapsedIds(new Set(managerIds));
  };

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const fitToScreen = useCallback(() => {
    const viewport = viewportRef.current;
    const canvas = canvasRef.current;
    if (!viewport || !canvas) return;
    const vw = viewport.clientWidth - 48;
    const vh = viewport.clientHeight - 48;
    const cw = canvas.scrollWidth;
    const ch = canvas.scrollHeight;
    if (cw <= 0 || ch <= 0) return;
    const scale = Math.min(1.1, Math.max(0.45, Math.min(vw / cw, vh / ch)));
    setZoom(Number(scale.toFixed(2)));
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    if (!loading && data) {
      const t = setTimeout(() => fitToScreen(), 120);
      return () => clearTimeout(t);
    }
  }, [loading, data, fitToScreen]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a, input, select')) return;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    setPan({
      x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom((z) => Number(Math.min(1.8, Math.max(0.4, z + delta)).toFixed(2)));
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setDeptFilter('All');
    setDesignationFilter('All');
    setManagerFilter('All');
  };

  const renderBranch = (nodeId: string, depth = 0): React.ReactNode => {
    const node = nodeMap.get(nodeId);
    if (!node || !visibleIds.has(nodeId)) return null;

    const visibleChildren = (node.directReportIds || []).filter((cid) => visibleIds.has(cid));
    const hasChildren = visibleChildren.length > 0;
    const isCollapsed = !hasActiveFilters && collapsedIds.has(node.id);
    const isSelected = selectedId === node.id;
    const isInPath = selectedId ? highlightedPath.has(node.id) : false;
    const isMatch = hasActiveFilters && matchedIds.has(node.id);
    const isDimmed = hasActiveFilters && !isMatch;

    return (
      <div key={node.id} className="flex flex-col items-center relative">
        {/* Card */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setSelectedId(node.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setSelectedId(node.id);
            }
          }}
          className={`relative w-[252px] rounded-2xl border p-3.5 text-left transition-all cursor-pointer select-none group ${
            isSelected
              ? 'bg-blue-50/90 border-[#0d52b9] ring-2 ring-[#0d52b9]/25 shadow-md'
              : isInPath
              ? 'bg-blue-50/50 border-blue-400 shadow-sm'
              : node.isVirtualRoot
              ? 'bg-gradient-to-br from-[#00194b] to-[#0d52b9] border-[#00194b] text-white shadow-md'
              : 'bg-white border-slate-200 hover:border-[#0d52b9]/60 hover:shadow-md shadow-2xs'
          } ${isDimmed ? 'opacity-55' : 'opacity-100'} ${isMatch ? 'ring-2 ring-blue-500/30 border-blue-500' : ''}`}
        >
          <div className="flex items-start gap-3">
            <div className="relative shrink-0">
              <UserAvatar
                name={node.name}
                src={node.avatarImg}
                sizeClass="w-11 h-11 text-sm"
                className={
                  node.isVirtualRoot
                    ? 'ring-2 ring-white/30'
                    : isSelected
                    ? 'ring-2 ring-[#0d52b9]/30'
                    : 'ring-1 ring-slate-100'
                }
              />
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 ${
                  node.isVirtualRoot ? 'border-[#00194b]' : 'border-white'
                } ${statusDotColor(node.status)}`}
                title={node.status}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <p
                  className={`text-[13px] font-bold truncate leading-snug ${
                    node.isVirtualRoot ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {node.name}
                </p>
                {node.isVirtualRoot && (
                  <Shield className="w-3.5 h-3.5 text-blue-200 shrink-0" />
                )}
              </div>
              <p
                className={`text-[11px] font-medium truncate mt-0.5 ${
                  node.isVirtualRoot ? 'text-blue-100' : 'text-slate-500'
                }`}
              >
                {node.designation}
              </p>

              <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold truncate max-w-[125px] ${
                    node.isVirtualRoot
                      ? 'bg-white/15 text-white border border-white/20'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {node.department}
                </span>

                {node.directReportsCount > 0 && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      node.isVirtualRoot
                        ? 'bg-white/20 text-white'
                        : 'bg-blue-50 text-[#0d52b9]'
                    }`}
                    title={`${node.directReportsCount} direct • ${node.totalReportsCount} total reporting employees`}
                  >
                    <Users className="w-2.5 h-2.5" />
                    {node.directReportsCount}
                    {node.totalReportsCount > node.directReportsCount
                      ? ` / ${node.totalReportsCount}`
                      : ''}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Expand / Collapse button on manager cards */}
          {hasChildren && (
            <button
              type="button"
              onClick={(e) => toggleCollapse(node.id, e)}
              title={isCollapsed ? `Expand ${visibleChildren.length} direct reports` : 'Collapse branch'}
              className={`absolute left-1/2 -translate-x-1/2 -bottom-3 z-10 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border shadow-xs transition-colors cursor-pointer ${
                node.isVirtualRoot
                  ? 'bg-white text-[#00194b] border-blue-200 hover:bg-blue-50'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-[#0d52b9] hover:text-[#0d52b9]'
              }`}
            >
              {isCollapsed ? (
                <>
                  <ChevronDown className="w-3 h-3" />
                  <span>{visibleChildren.length}</span>
                </>
              ) : (
                <ChevronUp className="w-3 h-3" />
              )}
            </button>
          )}
        </div>

        {/* Children with clean vertical + horizontal connectors */}
        {hasChildren && !isCollapsed && (
          <div className="flex flex-col items-center">
            {/* Stem down from parent card */}
            <div
              className={`w-[2px] h-8 transition-colors ${
                isInPath ? 'bg-[#0d52b9]/70' : 'bg-slate-300'
              }`}
            />

            <div className="flex items-start">
              {visibleChildren.map((childId, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === visibleChildren.length - 1;
                const isOnly = visibleChildren.length === 1;
                const childInPath = selectedId ? highlightedPath.has(childId) : false;

                return (
                  <div key={childId} className="flex flex-col items-center relative px-4">
                    {/* Horizontal connector bars */}
                    {!isOnly && (
                      <>
                        {!isFirst && (
                          <div
                            className={`absolute top-0 left-0 right-1/2 h-[2px] ${
                              childInPath ? 'bg-[#0d52b9]/70' : 'bg-slate-300'
                            }`}
                          />
                        )}
                        {!isLast && (
                          <div
                            className={`absolute top-0 left-1/2 right-0 h-[2px] ${
                              childInPath ? 'bg-[#0d52b9]/70' : 'bg-slate-300'
                            }`}
                          />
                        )}
                      </>
                    )}
                    {/* Stem down to child */}
                    <div
                      className={`w-[2px] h-6 ${
                        childInPath ? 'bg-[#0d52b9]/70' : 'bg-slate-300'
                      }`}
                    />
                    {renderBranch(childId, depth + 1)}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const directReports = useMemo(() => {
    if (!selectedNode) return [];
    return (selectedNode.directReportIds || [])
      .map((id) => nodeMap.get(id))
      .filter(Boolean) as OrgEmployeeNode[];
  }, [selectedNode, nodeMap]);

  const reportingManagerNode = useMemo(() => {
    if (!selectedNode?.resolvedManagerId) return null;
    return nodeMap.get(selectedNode.resolvedManagerId) || null;
  }, [selectedNode, nodeMap]);

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Active Employees', value: data.meta.activeCount, icon: Users, color: 'text-[#0d52b9] bg-blue-50' },
            { label: 'Departments', value: data.meta.departmentsCount, icon: Building2, color: 'text-emerald-600 bg-emerald-50' },
            { label: 'People Managers', value: data.meta.managersCount, icon: UserCheck, color: 'text-indigo-600 bg-indigo-50' },
            { label: 'Inactive Employees', value: data.meta.inactiveCount, icon: Briefcase, color: 'text-slate-600 bg-slate-100' },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-2xs flex items-center justify-between"
              >
                <div>
                  <p className="text-[11px] font-medium text-slate-500">{stat.label}</p>
                  <p className="text-xl font-bold text-slate-900 mt-0.5">{stat.value}</p>
                </div>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${stat.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Cycle auto-resolution notice */}
      {data && data.meta.cycleBrokenLinks.length > 0 && canManage && (
        <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-2.5 text-xs text-amber-800">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <p>
            <span className="font-bold">Circular reporting link resolved automatically:</span>{' '}
            {data.meta.cycleBrokenLinks
              .map((c) => `${c.employeeName} (${c.employeeId}) was detached from ${c.detachedFrom}`)
              .join('; ')}
            . You can update reporting managers anytime in{' '}
            <Link href="/hrms/employees" className="underline font-semibold hover:text-amber-900">
              HRMS Employees
            </Link>
            .
          </p>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs flex flex-col xl:flex-row xl:items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, designation, department, or ID..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium px-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="All">All Departments</option>
            {(data?.facets.departments || []).map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          <select
            value={designationFilter}
            onChange={(e) => setDesignationFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium px-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="All">All Designations</option>
            {(data?.facets.designations || []).map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          <select
            value={managerFilter}
            onChange={(e) => setManagerFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium px-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="All">All Managers</option>
            {(data?.facets.managers || []).map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
              className="rounded border-slate-300 text-[#0d52b9] focus:ring-[#0d52b9]"
            />
            Inactive
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
            >
              Clear
            </button>
          )}

          <div className="h-5 w-px bg-slate-200 hidden sm:block" />

          <button
            type="button"
            onClick={expandAll}
            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            title="Expand All Branches"
          >
            <ChevronsUpDown className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Expand</span>
          </button>

          <button
            type="button"
            onClick={collapseAll}
            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            title="Collapse Branches"
          >
            <ChevronsDownUp className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Collapse</span>
          </button>

          <button
            type="button"
            onClick={() => loadTree(includeInactive)}
            className="p-2 text-slate-500 hover:text-[#0d52b9] hover:bg-blue-50 rounded-xl transition-colors cursor-pointer"
            title="Refresh from HRMS database"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Interactive Tree Canvas + Optional Profile Drawer */}
      <div className="relative bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="h-[540px] flex flex-col items-center justify-center gap-3 text-slate-500">
            <RefreshCw className="w-6 h-6 animate-spin text-[#0d52b9]" />
            <p className="text-xs font-medium">Loading live organization hierarchy...</p>
          </div>
        ) : error ? (
          <div className="h-[540px] flex flex-col items-center justify-center gap-3 p-6 text-center">
            <AlertTriangle className="w-8 h-8 text-rose-500" />
            <p className="text-sm font-bold text-slate-800">Failed to load Organization Tree</p>
            <p className="text-xs text-slate-500 max-w-md">{error}</p>
            <button
              type="button"
              onClick={() => loadTree(includeInactive)}
              className="px-4 py-2 bg-[#0d52b9] text-white rounded-xl text-xs font-semibold hover:bg-[#093f93] transition-colors cursor-pointer"
            >
              Try Again
            </button>
          </div>
        ) : !data || data.rootIds.length === 0 ? (
          <div className="h-[540px] flex flex-col items-center justify-center gap-2 p-6 text-center text-slate-500">
            <Users className="w-8 h-8 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">No employees found</p>
            <p className="text-xs">Add employees in HRMS to populate the organization tree.</p>
          </div>
        ) : hasActiveFilters && matchedIds.size === 0 ? (
          <div className="h-[540px] flex flex-col items-center justify-center gap-2 p-6 text-center text-slate-500">
            <Search className="w-8 h-8 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">No matching employees</p>
            <p className="text-xs">Try adjusting your search or filter selections.</p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-2 px-3.5 py-1.5 bg-blue-50 text-[#0d52b9] rounded-xl text-xs font-semibold hover:bg-blue-100 cursor-pointer"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <div
            ref={viewportRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onWheel={handleWheel}
            className={`relative h-[600px] overflow-auto bg-[#f8fafc] ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            style={{
              backgroundImage: 'radial-gradient(rgba(148,163,184,0.28) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          >
            <div className="min-w-full min-h-full flex items-start justify-center p-10">
              <div
                ref={canvasRef}
                className="inline-flex items-start gap-10 transition-transform duration-150 origin-top"
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                }}
              >
                {data.rootIds.map((rid) => renderBranch(rid))}
              </div>
            </div>

            {/* Bottom-right Zoom & Navigation Controls */}
            <div className="sticky bottom-4 float-right mr-4 z-20 inline-flex items-center gap-1 bg-white/95 backdrop-blur-md border border-slate-200 rounded-xl p-1 shadow-md">
              <button
                type="button"
                onClick={() => setZoom((z) => Number(Math.max(0.4, z - 0.1).toFixed(2)))}
                className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="px-2 text-[11px] font-bold text-slate-700 min-w-[44px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Number(Math.min(1.8, z + 0.1).toFixed(2)))}
                className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <div className="h-4 w-px bg-slate-200 mx-0.5" />
              <button
                type="button"
                onClick={fitToScreen}
                className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                title="Fit to Screen"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={resetView}
                className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                title="Reset View"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Selected Employee Profile Side Drawer */}
        {selectedNode && (
          <div className="absolute inset-y-0 right-0 w-full max-w-sm bg-white border-l border-slate-200 shadow-2xl z-30 flex flex-col animate-in slide-in-from-right duration-200">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-slate-900">Employee Profile</h3>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="Close profile panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Identity Header */}
              <div className="flex items-center gap-3.5">
                <UserAvatar
                  name={selectedNode.name}
                  src={selectedNode.avatarImg}
                  sizeClass="w-14 h-14 text-lg"
                  className="ring-2 ring-slate-100"
                />
                <div className="min-w-0">
                  <h4 className="text-base font-bold text-slate-900 truncate">{selectedNode.name}</h4>
                  <p className="text-xs font-medium text-slate-500 truncate">{selectedNode.designation}</p>
                  <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusBadgeClasses(selectedNode.status)}`}>
                      {selectedNode.status}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                      {selectedNode.employeeId}
                    </span>
                  </div>
                </div>
              </div>

              {/* Quick Meta */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-semibold text-slate-400">Department</p>
                  <p className="font-bold text-slate-800 mt-0.5 truncate">{selectedNode.department}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-semibold text-slate-400">Work Type</p>
                  <p className="font-bold text-slate-800 mt-0.5">{selectedNode.workType || 'Office'}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-semibold text-slate-400">Direct Reports</p>
                  <p className="font-bold text-[#0d52b9] mt-0.5">{selectedNode.directReportsCount}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-semibold text-slate-400">Total Team Size</p>
                  <p className="font-bold text-slate-800 mt-0.5">{selectedNode.totalReportsCount}</p>
                </div>
              </div>

              {/* Contact & Work Details */}
              <div className="space-y-2.5 border-t border-slate-100 pt-4">
                {selectedNode.email && (
                  <div className="flex items-center gap-2.5 text-slate-600">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{selectedNode.email}</span>
                  </div>
                )}
                {selectedNode.phone && (
                  <div className="flex items-center gap-2.5 text-slate-600">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{selectedNode.phone}</span>
                  </div>
                )}
                {selectedNode.location && (
                  <div className="flex items-center gap-2.5 text-slate-600">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{selectedNode.location}</span>
                  </div>
                )}
                {selectedNode.joiningDate && (
                  <div className="flex items-center gap-2.5 text-slate-600">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Joined {selectedNode.joiningDate}</span>
                  </div>
                )}
                {canManage && selectedNode.performanceRating && (
                  <div className="flex items-center gap-2.5 text-slate-600">
                    <Award className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      Performance: <strong className="text-slate-800">{selectedNode.performanceRating}</strong>
                      {selectedNode.performanceScore ? ` (${selectedNode.performanceScore}%)` : ''}
                    </span>
                  </div>
                )}
              </div>

              {/* Reporting Manager */}
              <div className="border-t border-slate-100 pt-4 space-y-2">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Reporting Manager
                </p>
                {reportingManagerNode ? (
                  <button
                    type="button"
                    onClick={() => setSelectedId(reportingManagerNode.id)}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-200 hover:border-blue-200 transition-colors text-left cursor-pointer"
                  >
                    <UserAvatar
                      name={reportingManagerNode.name}
                      src={reportingManagerNode.avatarImg}
                      sizeClass="w-8 h-8 text-[11px]"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{reportingManagerNode.name}</p>
                      <p className="text-[10px] text-slate-500 truncate">{reportingManagerNode.designation}</p>
                    </div>
                  </button>
                ) : (
                  <p className="text-slate-400 italic">
                    {selectedNode.isVirtualRoot ? 'Top-level Organization Head' : 'No reporting manager assigned'}
                  </p>
                )}
              </div>

              {/* Direct Reporting Employees */}
              <div className="border-t border-slate-100 pt-4 space-y-2">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Direct Reports ({directReports.length})
                </p>
                {directReports.length > 0 ? (
                  <div className="space-y-1.5">
                    {directReports.map((rep) => (
                      <button
                        key={rep.id}
                        type="button"
                        onClick={() => setSelectedId(rep.id)}
                        className="w-full flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-100 hover:border-blue-200 transition-colors text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar name={rep.name} src={rep.avatarImg} sizeClass="w-7 h-7 text-[10px]" />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate">{rep.name}</p>
                            <p className="text-[10px] text-slate-500 truncate">{rep.designation}</p>
                          </div>
                        </div>
                        {rep.directReportsCount > 0 && (
                          <span className="text-[10px] font-bold text-[#0d52b9] bg-blue-50 px-1.5 py-0.5 rounded-md shrink-0">
                            +{rep.directReportsCount}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-400 italic">No direct reporting employees.</p>
                )}
              </div>
            </div>

            {canManage && !selectedNode.isVirtualRoot && (
              <div className="p-4 border-t border-slate-100 bg-slate-50/60 flex items-center gap-2 shrink-0">
                <Link
                  href={`/hrms/employees/${selectedNode.id}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#0d52b9] text-white rounded-xl text-xs font-semibold hover:bg-[#093f93] transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  View Full Record
                </Link>
                <Link
                  href={`/hrms/employees/${selectedNode.id}/edit`}
                  className="px-3 py-2 border border-slate-200 bg-white text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 transition-colors"
                >
                  Edit
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
