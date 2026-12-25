'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, ChevronDown, Check, X } from 'lucide-react';

export interface EligibleEmployee {
  id: number;
  name: string;
  designation?: string;
  department?: string;
  avatar_img?: string;
  role?: string;
}

export function getEmployeeInitials(name?: string) {
  return String(name || 'U')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

interface EmployeeMultiSelectProps {
  employees: EligibleEmployee[];
  selectedIds: number[];
  onChange: (nextIds: number[]) => void;
  multiple?: boolean;
  placeholder?: string;
  compact?: boolean;
  id?: string;
  'aria-label'?: string;
}

export default function EmployeeMultiSelect({
  employees,
  selectedIds,
  onChange,
  multiple = true,
  placeholder,
  compact = false,
  id,
  'aria-label': ariaLabel,
}: EmployeeMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const uniqueSelectedIds = useMemo(() => {
    const seen = new Set<number>();
    const out: number[] = [];
    for (const raw of selectedIds) {
      const n = Number(raw);
      if (Number.isInteger(n) && n > 0 && !seen.has(n)) {
        seen.add(n);
        out.push(n);
      }
    }
    return out;
  }, [selectedIds]);

  const selectedEmployees = useMemo(
    () =>
      uniqueSelectedIds
        .map((eid) => employees.find((e) => e.id === eid))
        .filter((e): e is EligibleEmployee => Boolean(e)),
    [employees, uniqueSelectedIds]
  );

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    const prefix = employees.filter((m) => m.name.toLowerCase().startsWith(q));
    const others = employees.filter(
      (m) =>
        !m.name.toLowerCase().startsWith(q) &&
        `${m.name} ${m.designation || ''} ${m.department || ''} ${m.role || ''}`
          .toLowerCase()
          .includes(q)
    );
    return [...prefix, ...others];
  }, [employees, search]);

  const handleToggle = (empId: number) => {
    if (!multiple) {
      onChange(uniqueSelectedIds.includes(empId) ? [] : [empId]);
      setOpen(false);
      return;
    }
    if (uniqueSelectedIds.includes(empId)) {
      onChange(uniqueSelectedIds.filter((x) => x !== empId));
    } else {
      onChange([...uniqueSelectedIds, empId]);
    }
  };

  const handleRemove = (e: React.MouseEvent, empId: number) => {
    e.preventDefault();
    e.stopPropagation();
    onChange(uniqueSelectedIds.filter((x) => x !== empId));
    // Keep search input usable after removal
    if (open) {
      inputRef.current?.focus();
    }
  };

  const defaultPlaceholder = multiple
    ? selectedEmployees.length === 0
      ? 'Search employee name...'
      : 'Add another...'
    : selectedEmployees.length === 0
      ? 'Select reviewer...'
      : '';

  return (
    <div className="relative" ref={containerRef}>
      <div
        id={id}
        onClick={() => {
          setOpen(true);
          inputRef.current?.focus();
        }}
        className={`${
          compact ? 'min-h-[34px] px-2 py-1' : 'min-h-[38px] px-2.5 py-1.5'
        } rounded-xl border bg-slate-50 flex flex-wrap items-center gap-1.5 cursor-text transition-colors ${
          open
            ? 'border-[#7157DB] bg-white ring-2 ring-[#7157DB]/15'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        {selectedEmployees.map((m) => (
          <span
            key={m.id}
            data-testid={`employee-chip-${m.id}`}
            className="inline-flex items-center gap-1 pl-1 pr-1.5 py-0.5 rounded-full bg-[#2E1A47] text-white text-[11px] font-semibold max-w-full"
          >
            <span className="w-4 h-4 rounded-full bg-[#7157DB] text-[8px] font-bold flex items-center justify-center shrink-0">
              {getEmployeeInitials(m.name)}
            </span>
            <span className="truncate max-w-[140px]">{m.name}</span>
            <button
              type="button"
              aria-label={`Remove ${m.name}`}
              onClick={(e) => handleRemove(e, m.id)}
              className="ml-0.5 p-0.5 rounded-full hover:bg-white/20 hover:text-rose-200 transition-colors"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </span>
        ))}

        <div className="flex items-center gap-1 flex-1 min-w-[90px]">
          <Search className="w-3 h-3 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            aria-label={ariaLabel || placeholder || 'Search employees'}
            value={search}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setSearch(e.target.value);
              setOpen(true);
            }}
            placeholder={placeholder || defaultPlaceholder}
            className="w-full bg-transparent text-xs focus:outline-none text-slate-800 placeholder:text-slate-400"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={(e) => {
                e.stopPropagation();
                setSearch('');
                inputRef.current?.focus();
              }}
              className="text-slate-400 hover:text-slate-600 p-0.5"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </div>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl z-50 max-h-64 overflow-y-auto p-1.5 space-y-0.5">
          {filteredEmployees.length === 0 ? (
            <div className="py-6 text-center text-[11px] text-slate-400">
              No employees match &quot;{search}&quot;
            </div>
          ) : (
            filteredEmployees.map((m) => {
              const isSelected = uniqueSelectedIds.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleToggle(m.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2.5 transition-colors ${
                    isSelected
                      ? 'bg-purple-50 border border-[#7157DB]/30'
                      : 'hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {m.avatar_img ? (
                      <img
                        src={m.avatar_img}
                        alt={m.name}
                        className="w-7 h-7 rounded-full object-cover shrink-0 border border-slate-200"
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#2E1A47] to-[#7157DB] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                        {getEmployeeInitials(m.name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#101526] truncate">
                        {m.name}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {m.designation || m.role || 'Employee'}
                        {m.department ? ` · ${m.department}` : ''}
                      </div>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="w-5 h-5 rounded-full bg-[#7157DB] text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
