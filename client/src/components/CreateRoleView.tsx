'use client';

import React, { useState } from 'react';
import {
  Home,
  ChevronRight,
  ChevronDown,
  Lock,
  Workflow,
  Sparkles,
  Shield,
  Users,
  CheckCircle2,
  FileText
} from 'lucide-react';
import { showGlobalToast } from '@/components/Header';
import { buildRoleMatrix, SystemRole } from './RolesAndPermissionsView';

interface CreateRoleViewProps {
  onCancel: () => void;
  onSuccess?: (newRole: SystemRole) => void;
  existingRoles?: SystemRole[];
}

export default function CreateRoleView({
  onCancel,
  onSuccess,
  existingRoles = []
}: CreateRoleViewProps) {
  const [roleName, setRoleName] = useState('HR Manager');
  const [roleType, setRoleType] = useState('Predefined');
  const [roleDesc, setRoleDesc] = useState(
    'Manage employees, attendance and payroll related activities.'
  );
  const [roleStatus, setRoleStatus] = useState<'Active' | 'Inactive'>('Active');
  const [isDefaultRole, setIsDefaultRole] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!roleName.trim()) {
      showGlobalToast('Validation Error', 'Role Name is required.', 'error');
      return;
    }
    if (!roleDesc.trim()) {
      showGlobalToast('Validation Error', 'Role Description is required.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const defaultModules =
        roleName.toLowerCase().includes('hr')
          ? ['dashboard', 'hrms', 'employees', 'attendance', 'leave', 'payroll']
          : ['dashboard', 'projects', 'tasks'];

      const res = await fetch('/api/auth/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: roleName.trim(),
          description: roleDesc.trim(),
          status: roleStatus,
          icon_type: roleName.toLowerCase().includes('hr') ? 'users' : 'shield',
          permissions: buildRoleMatrix(defaultModules),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to create role (${res.status})`);
      }

      const createdRole: SystemRole = data.role;

      showGlobalToast(
        'Role Created Successfully',
        `Role "${createdRole.name}" has been created and saved to the database.`,
        'success'
      );

      if (onSuccess) {
        onSuccess(createdRole);
      } else {
        onCancel();
      }
    } catch (err: any) {
      console.error('Error creating role:', err);
      showGlobalToast(
        'Role Creation Failed',
        err?.message || 'Unable to save role to the server. Please check your permissions and try again.',
        'error'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-200">
      {/* 1. BREADCRUMB */}
      <nav className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-500">
        <button
          type="button"
          onClick={onCancel}
          className="hover:text-slate-800 transition-colors flex items-center gap-1.5"
        >
          <Home className="w-4 h-4 text-slate-400" />
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
        <span
          onClick={onCancel}
          className="hover:text-slate-800 cursor-pointer transition-colors"
        >
          Team
        </span>
        <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
        <span
          onClick={onCancel}
          className="hover:text-slate-800 cursor-pointer transition-colors"
        >
          Users &amp; Roles
        </span>
        <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
        <span className="text-slate-900 font-bold">Create Role</span>
      </nav>

      {/* 2. TOP HERO BANNER */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-50/60 via-indigo-50/40 to-purple-50/50 border border-slate-200/70 p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-2xs">
        {/* Left Info */}
        <div className="space-y-1.5 z-10 max-w-xl">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Create New Role
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed font-normal">
            Define a role with basic details to control what users can access in the system.
          </p>
        </div>

        {/* Center / Right Illustration & Floating Callout Card */}
        <div className="flex items-center gap-4 sm:gap-6 z-10 w-full md:w-auto justify-end">
          {/* Decorative Modern Character & Tablet Graphic */}
          <div className="relative hidden lg:flex items-center justify-center shrink-0 w-36 h-28">
            <div className="absolute inset-0 bg-gradient-to-tr from-purple-200/50 to-blue-200/30 rounded-full blur-xl pointer-events-none" />
            <svg
              className="w-32 h-28 relative z-10 drop-shadow-md"
              viewBox="0 0 160 140"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Floating Shield Badge */}
              <g transform="translate(10, 25)">
                <rect width="28" height="28" rx="8" fill="#7F56D9" />
                <path
                  d="M14 8L8 11V16C8 19.5 10.5 22.8 14 23.6C17.5 22.8 20 19.5 20 16V11L14 8Z"
                  stroke="white"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>

              {/* Character head & body holding tablet */}
              <ellipse cx="90" cy="45" rx="18" ry="20" fill="#F4B896" />
              <path
                d="M72 42C72 30 80 22 92 22C104 22 110 32 108 42C106 36 98 34 90 34C82 34 76 38 72 42Z"
                fill="#1E293B"
              />
              {/* Glasses */}
              <rect x="79" y="42" width="10" height="7" rx="2" stroke="#0F172A" strokeWidth="1.5" />
              <rect x="92" y="42" width="10" height="7" rx="2" stroke="#0F172A" strokeWidth="1.5" />
              <line x1="89" y1="45" x2="92" y2="45" stroke="#0F172A" strokeWidth="1.5" />

              {/* Shoulders & Suit */}
              <path
                d="M62 90C62 70 74 65 90 65C106 65 118 70 118 90V110H62V90Z"
                fill="#4F46E5"
              />
              <path d="M84 65L90 82L96 65" fill="#EEF2F6" />
              <path d="M88 78L90 100L92 78" fill="#F59E0B" />

              {/* Tablet Held in Hands */}
              <rect
                x="88"
                y="74"
                width="42"
                height="32"
                rx="4"
                fill="#1E293B"
                stroke="#64748B"
                strokeWidth="1.5"
              />
              <rect x="92" y="78" width="34" height="24" rx="2" fill="#3B82F6" opacity="0.9" />
              <line x1="96" y1="84" x2="114" y2="84" stroke="white" strokeWidth="2" strokeLinecap="round" />
              <line x1="96" y1="90" x2="120" y2="90" stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
              <line x1="96" y1="95" x2="110" y2="95" stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />

              {/* Hands */}
              <circle cx="86" cy="88" r="5" fill="#F4B896" />
              <circle cx="130" cy="94" r="5" fill="#F4B896" />

              {/* Floating Document Nodes */}
              <g transform="translate(130, 20)">
                <rect width="22" height="22" rx="6" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1" />
                <path d="M6 8H16M6 11H13M6 14H16" stroke="#64748B" strokeWidth="1.2" strokeLinecap="round" />
              </g>
            </svg>
          </div>

          {/* Right Callout Card */}
          <div className="bg-white/85 backdrop-blur-md rounded-2xl p-4 sm:p-5 border border-white/80 shadow-2xs max-w-xs shrink-0">
            <h4 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-1.5">
              <span>Create Role</span>
            </h4>
            <p className="text-xs text-slate-500 leading-relaxed font-normal">
              Organize your team with the right roles to ensure a secure and efficient workspace.
            </p>
          </div>
        </div>
      </div>

      {/* 3. MAIN FORM CARD */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-2xs space-y-6">
        {/* Section Header */}
        <div className="flex items-center gap-3.5 pb-2">
          <div className="w-11 h-11 rounded-xl bg-[#7F56D9] text-white flex items-center justify-center shadow-xs shrink-0">
            <Workflow className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              Role Information
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter the basic details for the new role.
            </p>
          </div>
        </div>

        {/* Form Fields */}
        <div className="space-y-5 pt-2">
          {/* Role Name */}
          <div className="space-y-1.5">
            <label className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1">
              <span>Role Name</span>
              <span className="text-rose-500 font-bold">*</span>
            </label>
            <input
              type="text"
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              placeholder="e.g. HR Manager"
              className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition-all shadow-2xs"
            />
          </div>

          {/* Role Type */}
          <div className="space-y-1.5">
            <label className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1">
              <span>Role Type</span>
              <span className="text-rose-500 font-bold">*</span>
            </label>
            <div className="relative">
              <select
                value={roleType}
                onChange={(e) => setRoleType(e.target.value)}
                className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition-all appearance-none cursor-pointer pr-10 shadow-2xs"
              >
                <option value="Predefined">Predefined</option>
                <option value="Custom">Custom</option>
                <option value="System">System</option>
              </select>
              <ChevronDown className="w-4 h-4 text-blue-600 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Role Description */}
          <div className="space-y-1.5">
            <label className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1">
              <span>Role Description</span>
              <span className="text-rose-500 font-bold">*</span>
            </label>
            <textarea
              rows={4}
              maxLength={250}
              value={roleDesc}
              onChange={(e) => setRoleDesc(e.target.value)}
              placeholder="Manage employees, attendance and payroll related activities."
              className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-normal text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition-all resize-y shadow-2xs leading-relaxed"
            />
            <div className="text-right text-xs text-slate-400 font-medium">
              {roleDesc.length}/250
            </div>
          </div>

          {/* Status Radio Buttons */}
          <div className="space-y-2 pt-1">
            <label className="text-xs sm:text-sm font-bold text-slate-800 block">
              Status
            </label>
            <div className="flex items-center gap-8">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="radio"
                  name="roleStatus"
                  value="Active"
                  checked={roleStatus === 'Active'}
                  onChange={() => setRoleStatus('Active')}
                  className="w-4 h-4 text-blue-600 focus:ring-blue-500 accent-blue-600 cursor-pointer"
                />
                <span className="text-sm font-medium text-slate-800">Active</span>
              </label>

              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="radio"
                  name="roleStatus"
                  value="Inactive"
                  checked={roleStatus === 'Inactive'}
                  onChange={() => setRoleStatus('Inactive')}
                  className="w-4 h-4 text-blue-600 focus:ring-blue-500 accent-blue-600 cursor-pointer"
                />
                <span className="text-sm font-medium text-slate-800">Inactive</span>
              </label>
            </div>
          </div>

          {/* Set as Default Role */}
          <div className="flex items-start gap-3 pt-2">
            <input
              type="checkbox"
              id="setDefaultRoleCheckbox"
              checked={isDefaultRole}
              onChange={(e) => setIsDefaultRole(e.target.checked)}
              className="w-4 h-4 mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 accent-blue-600 cursor-pointer"
            />
            <div>
              <label
                htmlFor="setDefaultRoleCheckbox"
                className="text-sm font-bold text-slate-800 cursor-pointer block select-none"
              >
                Set as Default Role
              </label>
              <p className="text-xs text-slate-500 mt-0.5 select-none font-normal">
                New users will be assigned this role by default.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 4. BOTTOM ACTION BAR */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="px-6 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 transition-colors shadow-2xs active:scale-95 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => handleSubmit()}
          disabled={isSubmitting}
          className="px-6 py-2.5 rounded-xl bg-[#155EEF] hover:bg-blue-700 text-white text-sm font-semibold transition-all shadow-xs flex items-center gap-2 active:scale-95 cursor-pointer disabled:opacity-60"
        >
          <Lock className="w-4 h-4" />
          <span>{isSubmitting ? 'Creating...' : 'Create Role'}</span>
        </button>
      </div>
    </div>
  );
}
