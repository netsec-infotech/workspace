'use client';

import React, { useState, useMemo } from 'react';
import {
  Shield,
  ShieldCheck,
  Users,
  UserCheck,
  User,
  Crown,
  Settings,
  Briefcase,
  BarChart3,
  Headphones,
  Search,
  Plus,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  ChevronUp,
  MoreHorizontal,
  Copy,
  Save,
  CheckCircle2,
  Lock,
  Eye,
  Pencil,
  Trash2,
  Download,
  LayoutGrid,
  Layers,
  Building2,
  FolderKanban,
  CreditCard,
  Receipt,
  TrendingDown,
  Clock,
  Calendar,
  TrendingUp,
  UserPlus,
  FileText,
  Users2,
  CheckSquare,
  Home,
  Check,
  X,
  Sparkles,
  Info,
  Sliders,
  Landmark,
  Bell,
  GitBranch,
  CornerDownRight,
} from 'lucide-react';
import { showGlobalToast } from '@/components/Header';
import CreateRoleView from './CreateRoleView';
import {
  getPermissionHierarchy,
  PermissionAction,
} from '@/config/navigationRegistry';

export interface RolePermissionMatrixItem {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  assign?: boolean;
  approve?: boolean;
  export: boolean;
}

export interface SubModuleItem {
  id: string;
  name: string;
  desc: string;
  icon: React.ElementType;
  actions?: PermissionAction[];
}

export interface ParentModuleGroup {
  id: string;
  name: string;
  desc: string;
  icon: React.ElementType;
  subModules: SubModuleItem[];
}

// SINGLE SOURCE OF TRUTH: derived automatically from NAVIGATION_REGISTRY (zero duplicates)
export const moduleHierarchy: ParentModuleGroup[] = getPermissionHierarchy();

// Flat list of all unique sub-modules derived from the registry
export const availableModules = moduleHierarchy.flatMap((grp) =>
  grp.subModules.map((sub) => ({
    id: sub.id,
    name: sub.name,
    desc: sub.desc,
    icon: sub.icon,
    actions: sub.actions || (['view', 'create', 'edit', 'delete', 'export'] as PermissionAction[]),
    groupId: grp.id,
    groupName: grp.name,
  }))
);

export interface SystemRole {
  id: number;
  name: string;
  description: string;
  status: 'Active' | 'Inactive';
  user_count: number;
  icon_type: string;
  created_at?: string;
  permissions: Record<string, RolePermissionMatrixItem>;
}

const PROTECTED_SYSTEM_ROLES = new Set(['super admin', 'super administrator', 'admin', 'administrator', 'employee']);

export function buildRoleMatrix(allowed: string[], readOnly: string[] = []): Record<string, RolePermissionMatrixItem> {
  const m: Record<string, RolePermissionMatrixItem> = {};
  availableModules.forEach((mod) => {
    const isAll = allowed.includes('all');
    const isAllowed = isAll || allowed.includes(mod.id) || (mod.groupId && allowed.includes(mod.groupId));
    const isRO = readOnly.includes(mod.id);
    const acts = mod.actions || [];
    m[mod.id] = {
      view: isAllowed && acts.includes('view'),
      create: isAllowed && !isRO && acts.includes('create'),
      edit: isAllowed && !isRO && acts.includes('edit'),
      delete: isAllowed && isAll && acts.includes('delete'),
      assign: isAllowed && !isRO && acts.includes('assign'),
      approve: isAllowed && !isRO && acts.includes('approve'),
      export: isAllowed && acts.includes('export'),
    };
  });
  return m;
}

export const defaultRolesList: SystemRole[] = [
  {
    id: 1,
    name: 'Super Admin',
    description: 'Full system access with all permissions',
    status: 'Active',
    user_count: 5,
    icon_type: 'crown',
    permissions: buildRoleMatrix(['all']),
  },
  {
    id: 2,
    name: 'Admin',
    description: 'Manage users, settings and overall operations',
    status: 'Active',
    user_count: 8,
    icon_type: 'settings',
    permissions: buildRoleMatrix([
      'dashboard',
      'services',
      'clients',
      'projects',
      'employees',
      'attendance',
      'leave',
      'documents',
      'policies',
      'reports',
      'settings',
      'users_roles',
      'team',
      'tasks',
      'calendar',
      'settings_company',
      'settings_general',
      'settings_bank',
      'settings_notifications',
      'settings_security',
    ]),
  },
  {
    id: 4,
    name: 'HR Manager',
    description: 'Manage employees, attendance and payroll',
    status: 'Active',
    user_count: 4,
    icon_type: 'users',
    permissions: buildRoleMatrix([
      'dashboard',
      'hrms',
      'employees',
      'attendance',
      'leave',
      'payroll',
      'performance',
      'recruitment',
      'documents',
      'policies',
      'reports',
    ]),
  },
  {
    id: 8,
    name: 'Team Lead',
    description: 'Manage team members and tasks',
    status: 'Active',
    user_count: 6,
    icon_type: 'user-check',
    permissions: buildRoleMatrix([
      'dashboard',
      'projects',
      'employees',
      'attendance',
      'leave',
      'performance',
      'tasks',
      'my_tasks',
      'calendar',
    ]),
  },
  {
    id: 3,
    name: 'Employee',
    description: 'Basic access for daily operations',
    status: 'Active',
    user_count: 18,
    icon_type: 'user',
    permissions: buildRoleMatrix(
      ['dashboard', 'attendance', 'leave', 'documents', 'tasks', 'my_tasks', 'calendar'],
      ['dashboard', 'documents']
    ),
  },
  {
    id: 10,
    name: 'Client',
    description: 'Client portal access with limited permissions',
    status: 'Active',
    user_count: 3,
    icon_type: 'briefcase',
    permissions: buildRoleMatrix(
      ['dashboard', 'projects', 'invoices', 'services', 'documents'],
      ['dashboard', 'projects', 'invoices', 'services', 'documents']
    ),
  },
  {
    id: 11,
    name: 'Finance Manager',
    description: 'Manage financial data and reports',
    status: 'Active',
    user_count: 2,
    icon_type: 'bar-chart',
    permissions: buildRoleMatrix(['dashboard', 'finance', 'invoices', 'expenses', 'payments', 'reports']),
  },
  {
    id: 12,
    name: 'Custom Role - Support',
    description: 'Support team access',
    status: 'Inactive',
    user_count: 4,
    icon_type: 'headphones',
    permissions: buildRoleMatrix(['dashboard', 'clients', 'services', 'reports'], ['services', 'reports']),
  },
];

interface RolesAndPermissionsViewProps {
  roles: SystemRole[];
  setRoles: React.Dispatch<React.SetStateAction<SystemRole[]>>;
  users: any[];
  isReadOnly?: boolean;
}

export default function RolesAndPermissionsView({
  roles,
  setRoles,
  users,
  isReadOnly = false,
}: RolesAndPermissionsViewProps) {
  const [selectedRoleId, setSelectedRoleId] = useState<number>(roles[0]?.id || 1);
  const [roleSearch, setRoleSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All Status' | 'Active' | 'Inactive'>('All Status');
  const [activeSubTab, setActiveSubTab] = useState<'permissions' | 'details' | 'users' | 'logs'>('permissions');
  const [moduleSearch, setModuleSearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const [openMenuRoleId, setOpenMenuRoleId] = useState<number | null>(null);

  const countActivePermissions = (r: SystemRole): number => {
    const perms = r.permissions || {};
    let total = 0;
    Object.values(perms).forEach((p: any) => {
      if (p && typeof p === 'object') {
        ['view', 'create', 'edit', 'delete', 'assign', 'approve', 'export'].forEach((k) => {
          if (p[k]) total += 1;
        });
      }
    });
    return total;
  };

  const handleToggleRoleStatus = async (role: SystemRole) => {
    setOpenMenuRoleId(null);
    const isProtected = role.name.toLowerCase() === 'super admin' || role.name.toLowerCase() === 'super administrator';
    const nextStatus: 'Active' | 'Inactive' = role.status === 'Active' ? 'Inactive' : 'Active';
    if (isProtected && nextStatus === 'Inactive') {
      showGlobalToast('Protected Role', `System role "${role.name}" cannot be deactivated.`, 'error');
      return;
    }
    if (nextStatus === 'Inactive') {
      const ok = window.confirm(
        `Deactivate role "${role.name}"?\n\nExisting users assigned to this role will lose role-based access immediately, and new users cannot be assigned to it. Role data will be preserved.`
      );
      if (!ok) return;
    }
    try {
      const res = await fetch(`/api/auth/roles/${role.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed to update status (${res.status})`);
      if (data.role) {
        setRoles((prev) => prev.map((r) => (r.id === data.role.id ? data.role : r)));
      }
      showGlobalToast(
        nextStatus === 'Active' ? 'Role Activated' : 'Role Deactivated',
        `Role "${role.name}" is now ${nextStatus}. ${Number(data.updated_users_count || 0)} user(s) updated.`,
        'success'
      );
    } catch (err: any) {
      showGlobalToast('Status Error', err.message || 'Could not update role status.', 'error');
    }
  };

  const handleDeleteRole = async (role: SystemRole) => {
    setOpenMenuRoleId(null);
    if (PROTECTED_SYSTEM_ROLES.has(role.name.toLowerCase())) {
      showGlobalToast('Protected Role', `System-protected role "${role.name}" cannot be deleted.`, 'error');
      return;
    }
    if ((role.user_count || 0) > 0) {
      showGlobalToast(
        'Cannot Delete Role',
        `"${role.name}" is assigned to ${role.user_count} user(s). Reassign them to another active role first.`,
        'error'
      );
      return;
    }
    if (!window.confirm(`Permanently delete role "${role.name}"? This action cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/auth/roles/${role.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed to delete role (${res.status})`);
      setRoles((prev) => {
        const next = prev.filter((r) => r.id !== role.id);
        if (selectedRoleId === role.id && next.length > 0) setSelectedRoleId(next[0].id);
        return next;
      });
      showGlobalToast('Role Deleted', `Role "${role.name}" has been deleted.`, 'success');
    } catch (err: any) {
      showGlobalToast('Delete Failed', err.message || 'Unable to delete role.', 'error');
    }
  };

  // Expand / Collapse state for hierarchical module groups
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    moduleHierarchy.forEach((grp) => {
      init[grp.id] = true; // Default expanded
    });
    return init;
  });

  // Modal form state
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [newRoleStatus, setNewRoleStatus] = useState<'Active' | 'Inactive'>('Active');
  const [newRoleIcon, setNewRoleIcon] = useState('shield');

  // Currently selected role
  const selectedRole = useMemo(() => {
    return roles.find((r) => r.id === selectedRoleId) || roles[0];
  }, [roles, selectedRoleId]);

  // Filtered roles list
  const filteredRoles = useMemo(() => {
    return roles.filter((r) => {
      if (statusFilter !== 'All Status' && r.status !== statusFilter) return false;
      if (roleSearch.trim()) {
        const q = roleSearch.toLowerCase();
        return r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q);
      }
      return true;
    });
  }, [roles, statusFilter, roleSearch]);

  // Role icon helper
  const getRoleIcon = (name: string, iconType?: string) => {
    if (name === 'Super Admin' || iconType === 'crown') {
      return { Icon: Crown, bg: 'bg-amber-50 text-amber-600 border border-amber-200' };
    }
    if (name === 'Admin' || iconType === 'settings') {
      return { Icon: Settings, bg: 'bg-purple-50 text-purple-600 border border-purple-200' };
    }
    if (name === 'HR Manager' || iconType === 'users') {
      return { Icon: Users, bg: 'bg-violet-50 text-violet-600 border border-violet-200' };
    }
    if (name === 'Team Lead' || iconType === 'user-check') {
      return { Icon: UserCheck, bg: 'bg-teal-50 text-teal-600 border border-teal-200' };
    }
    if (name === 'Employee' || iconType === 'user') {
      return { Icon: User, bg: 'bg-blue-50 text-blue-600 border border-blue-200' };
    }
    if (name === 'Client' || iconType === 'briefcase') {
      return { Icon: Briefcase, bg: 'bg-pink-50 text-pink-600 border border-pink-200' };
    }
    if (name === 'Finance Manager' || iconType === 'bar-chart') {
      return { Icon: BarChart3, bg: 'bg-amber-50 text-amber-600 border border-amber-200' };
    }
    return { Icon: Headphones, bg: 'bg-sky-50 text-sky-600 border border-sky-200' };
  };

  // Group Expand / Collapse toggle
  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

  const areAllGroupsExpanded = useMemo(() => {
    return moduleHierarchy.every((grp) => expandedGroups[grp.id]);
  }, [expandedGroups]);

  const handleToggleExpandAll = () => {
    const nextState = !areAllGroupsExpanded;
    const update: Record<string, boolean> = {};
    moduleHierarchy.forEach((grp) => {
      update[grp.id] = nextState;
    });
    setExpandedGroups(update);
  };

  // Single cell toggle
  const handleToggleCell = (moduleId: string, action: keyof RolePermissionMatrixItem) => {
    if (isReadOnly || !selectedRole) return;
    setRoles((prev) =>
      prev.map((r) => {
        if (r.id !== selectedRole.id) return r;
        const currentPerms = r.permissions || {};
        const cell = currentPerms[moduleId] || { view: false, create: false, edit: false, delete: false, export: false };
        return {
          ...r,
          permissions: {
            ...currentPerms,
            [moduleId]: {
              ...cell,
              [action]: !cell[action],
            },
          },
        };
      })
    );
  };

  // Row select all (all actions for a submodule)
  const handleToggleSubModuleRow = (moduleId: string) => {
    if (isReadOnly || !selectedRole) return;
    const cell = selectedRole.permissions?.[moduleId] || { view: false, create: false, edit: false, delete: false, export: false };
    const allOn = cell.view && cell.create && cell.edit && cell.delete && cell.export;
    const target = !allOn;

    setRoles((prev) =>
      prev.map((r) => {
        if (r.id !== selectedRole.id) return r;
        return {
          ...r,
          permissions: {
            ...r.permissions,
            [moduleId]: {
              view: target,
              create: target,
              edit: target,
              delete: target,
              export: target,
            },
          },
        };
      })
    );
  };

  // Parent Group column toggle (e.g. check "View" for all submodules in Finance)
  const handleToggleGroupAction = (group: ParentModuleGroup, action: keyof RolePermissionMatrixItem) => {
    if (isReadOnly || !selectedRole) return;
    const currentPerms = selectedRole.permissions || {};
    const allChecked = group.subModules.every((s) => currentPerms[s.id]?.[action]);
    const target = !allChecked;

    setRoles((prev) =>
      prev.map((r) => {
        if (r.id !== selectedRole.id) return r;
        const next = { ...r.permissions };
        group.subModules.forEach((s) => {
          next[s.id] = {
            ...(next[s.id] || { view: false, create: false, edit: false, delete: false, export: false }),
            [action]: target,
          };
        });
        return { ...r, permissions: next };
      })
    );
  };

  // Parent Group complete toggle (all actions for all submodules in group)
  const handleToggleEntireGroup = (group: ParentModuleGroup) => {
    if (isReadOnly || !selectedRole) return;
    const currentPerms = selectedRole.permissions || {};
    const isGroupFullyChecked = group.subModules.every((s) => {
      const cell = currentPerms[s.id];
      return cell?.view && cell?.create && cell?.edit && cell?.delete && cell?.export;
    });
    const target = !isGroupFullyChecked;

    setRoles((prev) =>
      prev.map((r) => {
        if (r.id !== selectedRole.id) return r;
        const next = { ...r.permissions };
        group.subModules.forEach((s) => {
          next[s.id] = {
            view: target,
            create: target,
            edit: target,
            delete: target,
            export: target,
          };
        });
        return { ...r, permissions: next };
      })
    );
  };

  // Entire matrix column toggle (e.g. View for ALL modules)
  const handleToggleColumn = (action: keyof RolePermissionMatrixItem) => {
    if (isReadOnly || !selectedRole) return;
    const currentPerms = selectedRole.permissions || {};
    const allChecked = availableModules.every((m) => currentPerms[m.id]?.[action]);
    const targetVal = !allChecked;

    setRoles((prev) =>
      prev.map((r) => {
        if (r.id !== selectedRole.id) return r;
        const next = { ...r.permissions };
        availableModules.forEach((m) => {
          next[m.id] = {
            ...(next[m.id] || { view: false, create: false, edit: false, delete: false, export: false }),
            [action]: targetVal,
          };
        });
        return { ...r, permissions: next };
      })
    );
  };

  // Toggle entire matrix
  const handleToggleAll = () => {
    if (isReadOnly || !selectedRole) return;
    const currentPerms = selectedRole.permissions || {};
    const isAllChecked = availableModules.every((m) => {
      const c = currentPerms[m.id];
      return c?.view && c?.create && c?.edit && c?.delete && c?.export;
    });
    const target = !isAllChecked;

    setRoles((prev) =>
      prev.map((r) => {
        if (r.id !== selectedRole.id) return r;
        const next: Record<string, RolePermissionMatrixItem> = {};
        availableModules.forEach((m) => {
          next[m.id] = {
            view: target,
            create: target,
            edit: target,
            delete: target,
            export: target,
          };
        });
        return { ...r, permissions: next };
      })
    );
  };

  // Check state helpers
  const isColAllChecked = (action: keyof RolePermissionMatrixItem) => {
    if (!selectedRole) return false;
    const perms = selectedRole.permissions || {};
    return availableModules.length > 0 && availableModules.every((m) => perms[m.id]?.[action]);
  };

  const isGroupColAllChecked = (group: ParentModuleGroup, action: keyof RolePermissionMatrixItem) => {
    if (!selectedRole) return false;
    const perms = selectedRole.permissions || {};
    return group.subModules.every((s) => perms[s.id]?.[action]);
  };

  const isGroupFullyChecked = (group: ParentModuleGroup) => {
    if (!selectedRole) return false;
    const perms = selectedRole.permissions || {};
    return group.subModules.every((s) => {
      const c = perms[s.id];
      return c?.view && c?.create && c?.edit && c?.delete && c?.export;
    });
  };

  const isTableAllChecked = () => {
    if (!selectedRole) return false;
    const perms = selectedRole.permissions || {};
    return availableModules.length > 0 && availableModules.every((m) => {
      const c = perms[m.id];
      return c?.view && c?.create && c?.edit && c?.delete && c?.export;
    });
  };

  // Save changes to backend
  const handleSaveChanges = async () => {
    if (!selectedRole) return;
    setIsSaving(true);
    try {
      const res = await fetch(`/api/auth/roles/${selectedRole.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: selectedRole.name,
          description: selectedRole.description,
          status: selectedRole.status,
          permissions: selectedRole.permissions,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to save role permissions (${res.status})`);
      }

      if (data.role) {
        setRoles((prev) => prev.map((r) => (r.id === data.role.id ? data.role : r)));
      }

      const syncedCount = Number(data.updated_users_count || 0);
      showGlobalToast(
        'Permissions Saved',
        syncedCount > 0
          ? `Access matrix for "${selectedRole.name}" saved and automatically applied to ${syncedCount} assigned user(s).`
          : `Access matrix for role "${selectedRole.name}" updated and saved to PostgreSQL.`,
        'success'
      );
    } catch (err: any) {
      console.error('Error saving role:', err);
      showGlobalToast(
        'Save Error',
        err.message || 'Could not update role permissions.',
        'error'
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Duplicate Role
  const handleDuplicate = async () => {
    if (!selectedRole) return;
    try {
      const res = await fetch(`/api/auth/roles/${selectedRole.id}/duplicate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to duplicate role (${res.status})`);
      }
      setRoles((prev) => [...prev, data.role]);
      setSelectedRoleId(data.role.id);
      showGlobalToast('Role Duplicated', `Created "${data.role.name}" successfully.`, 'success');
    } catch (err: any) {
      showGlobalToast('Duplicate Failed', err?.message || 'Unable to duplicate role on server.', 'error');
    }
  };

  // Filter hierarchy based on search input
  const filteredHierarchy = useMemo(() => {
    if (!moduleSearch.trim()) return moduleHierarchy;
    const q = moduleSearch.toLowerCase();
    return moduleHierarchy
      .map((grp) => {
        const matchesGroup = grp.name.toLowerCase().includes(q) || grp.desc.toLowerCase().includes(q);
        const matchingSub = grp.subModules.filter(
          (s) => s.name.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q)
        );
        if (matchesGroup) return grp;
        if (matchingSub.length > 0) {
          return {
            ...grp,
            subModules: matchingSub,
          };
        }
        return null;
      })
      .filter(Boolean) as ParentModuleGroup[];
  }, [moduleSearch]);

  const assignedUsers = useMemo(() => {
    if (!selectedRole) return [];
    return users.filter(
      (u) =>
        (u.role && u.role.toLowerCase() === selectedRole.name.toLowerCase()) ||
        (selectedRole.name === 'Super Admin' && u.role === 'Super Admin') ||
        (selectedRole.name === 'Employee' && (u.role === 'Employee' || !u.role))
    );
  }, [users, selectedRole]);

  if (isCreatingRole) {
    return (
      <CreateRoleView
        onCancel={() => setIsCreatingRole(false)}
        onSuccess={(newRole) => {
          setRoles((prev) => {
            const exists = prev.some((r) => r.id === newRole.id || r.name.toLowerCase() === newRole.name.toLowerCase());
            return exists ? prev : [...prev, newRole];
          });
          setSelectedRoleId(newRole.id);
          setIsCreatingRole(false);
        }}
        existingRoles={roles}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* 2. TWO-COLUMN MAIN CONTENT (LEFT: ROLES LIST, RIGHT: COLLAPSIBLE MATRIX) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ======================================================== */}
        {/* LEFT COLUMN: ROLES LIST */}
        {/* ======================================================== */}
        <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <FileText className="w-4.5 h-4.5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 leading-tight">Roles List</h3>
                <p className="text-[11px] text-slate-400">Select a role to configure permissions.</p>
              </div>
            </div>

            {!isReadOnly ? (
              <button
                onClick={() => setIsCreatingRole(true)}
                className="inline-flex items-center gap-1.5 bg-[#155EEF] hover:bg-blue-700 text-white text-xs font-semibold px-3.5 py-2 rounded-xl shadow-xs transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Role</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold">
                <Lock className="w-3.5 h-3.5" />
                <span>View Only</span>
              </span>
            )}
          </div>

          {/* Search & Filter Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-7 relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search roles..."
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="sm:col-span-5 relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer appearance-none pr-7"
              >
                <option value="All Status">All Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Roles List */}
          <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
            {filteredRoles.map((r) => {
              const { Icon, bg } = getRoleIcon(r.name, r.icon_type);
              const isSelected = selectedRoleId === r.id;

              return (
                <div
                  key={r.id}
                  onClick={() => setSelectedRoleId(r.id)}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-blue-50/50 border-blue-500 ring-2 ring-blue-500/20 shadow-xs'
                      : 'bg-white border-slate-200/70 hover:border-slate-300 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${bg}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                        {r.name}
                      </h4>
                      <p className="text-[11px] text-slate-400 font-medium truncate">
                        {r.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 relative">
                    <div className="hidden sm:flex flex-col items-end leading-tight mr-1">
                      <span className="text-[11px] font-bold text-slate-700 whitespace-nowrap">
                        {r.user_count} Users
                      </span>
                      <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
                        {countActivePermissions(r)} Perms
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        r.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-600 border border-emerald-200/60'
                          : 'bg-rose-50 text-rose-600 border border-rose-200/60'
                      }`}
                    >
                      {r.status}
                    </span>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuRoleId((prev) => (prev === r.id ? null : r.id));
                        }}
                        className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                        aria-label={`Actions for ${r.name}`}
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    )}

                    {openMenuRoleId === r.id && !isReadOnly && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-8 z-50 w-44 bg-white rounded-xl border border-slate-200 shadow-xl py-1 text-xs font-semibold"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRoleId(r.id);
                            setActiveSubTab('permissions');
                            setOpenMenuRoleId(null);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-slate-50 text-slate-700 flex items-center gap-2"
                        >
                          <Pencil className="w-3.5 h-3.5 text-blue-600" /> Edit Role
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleRoleStatus(r)}
                          className="w-full text-left px-3 py-2 hover:bg-slate-50 text-slate-700 flex items-center gap-2"
                        >
                          <CheckCircle2 className={`w-3.5 h-3.5 ${r.status === 'Active' ? 'text-amber-600' : 'text-emerald-600'}`} />
                          {r.status === 'Active' ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRole(r)}
                          className="w-full text-left px-3 py-2 hover:bg-rose-50 text-rose-600 flex items-center gap-2 border-t border-slate-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete Role
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing {filteredRoles.length} of {roles.length} roles
            </span>
          </div>
        </div>

        {/* ======================================================== */}
        {/* RIGHT COLUMN: HIERARCHICAL COLLAPSIBLE PERMISSIONS MATRIX */}
        {/* ======================================================== */}
        <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-4">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <Shield className="w-4.5 h-4.5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 leading-tight">
                  Role Permissions: <span className="text-blue-600">{selectedRole?.name}</span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  Granular module & submenu access control synced with backend database.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              {isReadOnly ? (
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold shadow-2xs">
                  <Lock className="w-3.5 h-3.5 text-amber-600" />
                  <span>View Only Mode (Read Only)</span>
                </div>
              ) : (
                <>
                  <button
                    onClick={handleDuplicate}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    <span>Duplicate</span>
                  </button>

                  <button
                    onClick={handleSaveChanges}
                    disabled={isSaving}
                    className="inline-flex items-center gap-1.5 bg-[#155EEF] hover:bg-blue-700 text-white text-xs font-semibold px-4 py-1.5 rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-70"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Sub-tabs Row + Expand/Collapse All Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 text-xs font-semibold pb-2.5">
            <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
              <button
                onClick={() => setActiveSubTab('permissions')}
                className={`pb-1 flex items-center gap-1.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeSubTab === 'permissions'
                    ? 'border-blue-600 text-blue-600 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Permissions Matrix</span>
              </button>

              <button
                onClick={() => setActiveSubTab('details')}
                className={`pb-1 flex items-center gap-1.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeSubTab === 'details'
                    ? 'border-blue-600 text-blue-600 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Info className="w-3.5 h-3.5" />
                <span>Role Details</span>
              </button>

              <button
                onClick={() => setActiveSubTab('users')}
                className={`pb-1 flex items-center gap-1.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeSubTab === 'users'
                    ? 'border-blue-600 text-blue-600 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Assigned Users ({assignedUsers.length})</span>
              </button>
            </div>

            {/* Quick Actions Strip */}
            {activeSubTab === 'permissions' && (
              <div className="flex items-center gap-2 shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Filter modules..."
                    value={moduleSearch}
                    onChange={(e) => setModuleSearch(e.target.value)}
                    className="pl-8 pr-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-blue-500 w-36 sm:w-44"
                  />
                </div>

                <button
                  onClick={handleToggleExpandAll}
                  className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  {areAllGroupsExpanded ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5 text-slate-600" />
                      <span>Collapse All</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-600" />
                      <span>Expand All</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* TAB 1: HIERARCHICAL PERMISSIONS TABLE */}
          {activeSubTab === 'permissions' && (
            <div className="overflow-x-auto rounded-xl border border-slate-100 shadow-2xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-semibold text-slate-700">
                    <th className="py-3 px-4 font-bold text-slate-800 min-w-[260px]">
                      <div className="flex items-center justify-between">
                        <span>Modules &amp; Permissions</span>
                        <span className="text-[11px] text-slate-400 font-normal">Click chevron to toggle</span>
                      </div>
                    </th>
                    <th className="py-3 px-2 sm:px-3 text-center min-w-[70px]">
                      <div className="inline-flex items-center gap-1 text-blue-600 font-bold">
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </div>
                    </th>
                    <th className="py-3 px-2 sm:px-3 text-center min-w-[70px]">
                      <div className="inline-flex items-center gap-1 text-emerald-600 font-bold">
                        <Plus className="w-3.5 h-3.5" />
                        <span>Create</span>
                      </div>
                    </th>
                    <th className="py-3 px-2 sm:px-3 text-center min-w-[70px]">
                      <div className="inline-flex items-center gap-1 text-indigo-600 font-bold">
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </div>
                    </th>
                    <th className="py-3 px-2 sm:px-3 text-center min-w-[70px]">
                      <div className="inline-flex items-center gap-1 text-rose-600 font-bold">
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </div>
                    </th>
                    <th className="py-3 px-2 sm:px-3 text-center min-w-[70px]">
                      <div className="inline-flex items-center gap-1 text-sky-600 font-bold">
                        <Download className="w-3.5 h-3.5" />
                        <span>Export</span>
                      </div>
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredHierarchy.map((group) => {
                    const GroupIcon = group.icon;
                    const isExpanded = !!expandedGroups[group.id];
                    const isGroupAllOn = isGroupFullyChecked(group);

                    return (
                      <React.Fragment key={group.id}>
                        {/* 1. PARENT GROUP HEADER ROW */}
                        <tr className="bg-slate-100/70 hover:bg-slate-100 transition-colors font-bold text-slate-900 border-t border-slate-200">
                          <td className="py-2.5 px-4">
                            <div className="flex items-center justify-between gap-2">
                              <div
                                onClick={() => toggleGroup(group.id)}
                                className="flex items-center gap-2 cursor-pointer select-none"
                              >
                                <button
                                  type="button"
                                  className="p-1 rounded hover:bg-slate-200 text-slate-600 transition-colors"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-4 h-4 text-blue-600" />
                                  ) : (
                                    <ChevronRight className="w-4 h-4 text-slate-500" />
                                  )}
                                </button>
                                <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                                  <GroupIcon className="w-4 h-4" />
                                </div>
                                <div>
                                  <span className="font-extrabold text-slate-900">{group.name}</span>
                                  <span className="ml-2 text-[10px] font-semibold text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200">
                                    {group.subModules.length} submodules
                                  </span>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleToggleEntireGroup(group)}
                                className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 underline cursor-pointer"
                              >
                                {isGroupAllOn ? 'Uncheck All' : 'Check All'}
                              </button>
                            </div>
                          </td>

                          {/* Group-level Column Toggles */}
                          <td className="py-2.5 px-2 sm:px-3 text-center">
                            <input
                              type="checkbox"
                              title={`Toggle View for all in ${group.name}`}
                              checked={isGroupColAllChecked(group, 'view')}
                              onChange={() => handleToggleGroupAction(group, 'view')}
                              className="w-4 h-4 rounded text-blue-600 focus:ring-0 cursor-pointer accent-blue-600"
                            />
                          </td>
                          <td className="py-2.5 px-2 sm:px-3 text-center">
                            <input
                              type="checkbox"
                              title={`Toggle Create for all in ${group.name}`}
                              checked={isGroupColAllChecked(group, 'create')}
                              onChange={() => handleToggleGroupAction(group, 'create')}
                              className="w-4 h-4 rounded text-emerald-600 focus:ring-0 cursor-pointer accent-emerald-600"
                            />
                          </td>
                          <td className="py-2.5 px-2 sm:px-3 text-center">
                            <input
                              type="checkbox"
                              title={`Toggle Edit for all in ${group.name}`}
                              checked={isGroupColAllChecked(group, 'edit')}
                              onChange={() => handleToggleGroupAction(group, 'edit')}
                              className="w-4 h-4 rounded text-indigo-600 focus:ring-0 cursor-pointer accent-indigo-600"
                            />
                          </td>
                          <td className="py-2.5 px-2 sm:px-3 text-center">
                            <input
                              type="checkbox"
                              title={`Toggle Delete for all in ${group.name}`}
                              checked={isGroupColAllChecked(group, 'delete')}
                              onChange={() => handleToggleGroupAction(group, 'delete')}
                              className="w-4 h-4 rounded text-rose-600 focus:ring-0 cursor-pointer accent-rose-600"
                            />
                          </td>
                          <td className="py-2.5 px-2 sm:px-3 text-center">
                            <input
                              type="checkbox"
                              title={`Toggle Export for all in ${group.name}`}
                              checked={isGroupColAllChecked(group, 'export')}
                              onChange={() => handleToggleGroupAction(group, 'export')}
                              className="w-4 h-4 rounded text-sky-600 focus:ring-0 cursor-pointer accent-sky-600"
                            />
                          </td>
                        </tr>

                        {/* 2. NESTED SUBMODULE ROWS (WHEN EXPANDED) */}
                        {isExpanded &&
                          group.subModules.map((sub) => {
                            const SubIcon = sub.icon;
                            const cell = selectedRole?.permissions?.[sub.id] || {
                              view: false,
                              create: false,
                              edit: false,
                              delete: false,
                              export: false,
                            };
                            const isSubAllOn =
                              cell.view && cell.create && cell.edit && cell.delete && cell.export;

                            return (
                              <tr
                                key={sub.id}
                                className="hover:bg-blue-50/30 transition-colors bg-white font-medium text-slate-700"
                              >
                                <td className="py-2.5 px-4 pl-9">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <CornerDownRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                                      <div className="w-6 h-6 rounded-md bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                                        <SubIcon className="w-3.5 h-3.5" />
                                      </div>
                                      <div className="min-w-0">
                                        <div className="font-semibold text-slate-900 truncate">{sub.name}</div>
                                        <div className="text-[10px] text-slate-400 truncate">{sub.desc}</div>
                                      </div>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => handleToggleSubModuleRow(sub.id)}
                                      className="text-[10px] text-slate-400 hover:text-slate-600 hover:underline cursor-pointer shrink-0 hidden sm:inline"
                                    >
                                      {isSubAllOn ? 'Clear' : 'All'}
                                    </button>
                                  </div>
                                </td>

                                {/* View Checkbox */}
                                <td className="py-2.5 px-2 sm:px-3 text-center">
                                  <input
                                    type="checkbox"
                                    disabled={isReadOnly}
                                    checked={!!cell.view}
                                    onChange={() => handleToggleCell(sub.id, 'view')}
                                    className={`w-4 h-4 rounded text-blue-600 focus:ring-0 accent-blue-600 ${isReadOnly ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                                  />
                                </td>

                                {/* Create Checkbox */}
                                <td className="py-2.5 px-2 sm:px-3 text-center">
                                  <input
                                    type="checkbox"
                                    disabled={isReadOnly}
                                    checked={!!cell.create}
                                    onChange={() => handleToggleCell(sub.id, 'create')}
                                    className={`w-4 h-4 rounded text-emerald-600 focus:ring-0 accent-emerald-600 ${isReadOnly ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                                  />
                                </td>

                                {/* Edit Checkbox */}
                                <td className="py-2.5 px-2 sm:px-3 text-center">
                                  <input
                                    type="checkbox"
                                    disabled={isReadOnly}
                                    checked={!!cell.edit}
                                    onChange={() => handleToggleCell(sub.id, 'edit')}
                                    className={`w-4 h-4 rounded text-indigo-600 focus:ring-0 accent-indigo-600 ${isReadOnly ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                                  />
                                </td>

                                {/* Delete Checkbox */}
                                <td className="py-2.5 px-2 sm:px-3 text-center">
                                  <input
                                    type="checkbox"
                                    disabled={isReadOnly}
                                    checked={!!cell.delete}
                                    onChange={() => handleToggleCell(sub.id, 'delete')}
                                    className={`w-4 h-4 rounded text-rose-600 focus:ring-0 accent-rose-600 ${isReadOnly ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                                  />
                                </td>

                                {/* Export Checkbox */}
                                <td className="py-2.5 px-2 sm:px-3 text-center">
                                  <input
                                    type="checkbox"
                                    disabled={isReadOnly}
                                    checked={!!cell.export}
                                    onChange={() => handleToggleCell(sub.id, 'export')}
                                    className={`w-4 h-4 rounded text-sky-600 focus:ring-0 accent-sky-600 ${isReadOnly ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                                  />
                                </td>
                              </tr>
                            );
                          })}
                      </React.Fragment>
                    );
                  })}
                </tbody>

                {/* 3. TABLE FOOTER: GLOBAL COLUMN SELECT ALL */}
                <tfoot>
                  <tr className="bg-slate-50 border-t-2 border-slate-200 text-xs font-semibold text-slate-700">
                    <td className="py-3 px-4">
                      <label className="flex items-center gap-2 cursor-pointer font-extrabold text-slate-900">
                        <input
                          type="checkbox"
                          checked={isTableAllChecked()}
                          onChange={handleToggleAll}
                          className="w-4 h-4 rounded text-blue-600 focus:ring-0 cursor-pointer accent-blue-600"
                        />
                        <span>Select All Modules & Actions</span>
                      </label>
                    </td>

                    <td className="py-3 px-2 sm:px-3 text-center">
                      <label className="inline-flex items-center gap-1 cursor-pointer text-[11px] font-bold text-blue-600">
                        <input
                          type="checkbox"
                          checked={isColAllChecked('view')}
                          onChange={() => handleToggleColumn('view')}
                          className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-0 cursor-pointer accent-blue-600"
                        />
                        <span>All</span>
                      </label>
                    </td>

                    <td className="py-3 px-2 sm:px-3 text-center">
                      <label className="inline-flex items-center gap-1 cursor-pointer text-[11px] font-bold text-emerald-600">
                        <input
                          type="checkbox"
                          checked={isColAllChecked('create')}
                          onChange={() => handleToggleColumn('create')}
                          className="w-3.5 h-3.5 rounded text-emerald-600 focus:ring-0 cursor-pointer accent-emerald-600"
                        />
                        <span>All</span>
                      </label>
                    </td>

                    <td className="py-3 px-2 sm:px-3 text-center">
                      <label className="inline-flex items-center gap-1 cursor-pointer text-[11px] font-bold text-indigo-600">
                        <input
                          type="checkbox"
                          checked={isColAllChecked('edit')}
                          onChange={() => handleToggleColumn('edit')}
                          className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-0 cursor-pointer accent-indigo-600"
                        />
                        <span>All</span>
                      </label>
                    </td>

                    <td className="py-3 px-2 sm:px-3 text-center">
                      <label className="inline-flex items-center gap-1 cursor-pointer text-[11px] font-bold text-rose-600">
                        <input
                          type="checkbox"
                          checked={isColAllChecked('delete')}
                          onChange={() => handleToggleColumn('delete')}
                          className="w-3.5 h-3.5 rounded text-rose-600 focus:ring-0 cursor-pointer accent-rose-600"
                        />
                        <span>All</span>
                      </label>
                    </td>

                    <td className="py-3 px-2 sm:px-3 text-center">
                      <label className="inline-flex items-center gap-1 cursor-pointer text-[11px] font-bold text-sky-600">
                        <input
                          type="checkbox"
                          checked={isColAllChecked('export')}
                          onChange={() => handleToggleColumn('export')}
                          className="w-3.5 h-3.5 rounded text-sky-600 focus:ring-0 cursor-pointer accent-sky-600"
                        />
                        <span>All</span>
                      </label>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* TAB 2: ROLE DETAILS */}
          {activeSubTab === 'details' && (
            <div className="bg-slate-50/70 rounded-2xl p-6 border border-slate-200/70 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="text-slate-400 font-semibold block mb-1">Role Name</span>
                  <span className="text-sm font-bold text-slate-800">{selectedRole?.name}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block mb-1">Status</span>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      selectedRole?.status === 'Active'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {selectedRole?.status}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-slate-400 font-semibold block mb-1">Description</span>
                  <p className="text-slate-700 font-medium leading-relaxed">
                    {selectedRole?.description}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block mb-1">Total Assigned Users</span>
                  <span className="text-xs font-bold text-slate-800">
                    {assignedUsers.length} team members
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block mb-1">Active Permissions</span>
                  <span className="text-xs font-bold text-slate-800">
                    {selectedRole ? countActivePermissions(selectedRole) : 0} enabled actions
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block mb-1">Created Date</span>
                  <span className="text-xs font-bold text-slate-800">
                    {selectedRole?.created_at
                      ? new Date(selectedRole.created_at).toLocaleDateString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })
                      : 'System Default'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block mb-1">Security Level</span>
                  <span className="text-xs font-bold text-blue-600">Enterprise RBAC 2.0</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: USERS LIST */}
          {activeSubTab === 'users' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 font-medium">
                Team members currently assigned the <strong className="text-slate-800">{selectedRole?.name}</strong> role:
              </p>
              {assignedUsers.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto">
                  {assignedUsers.map((u) => (
                    <div
                      key={u.id}
                      className="p-3 bg-slate-50/70 border border-slate-200/70 rounded-xl flex items-center gap-3"
                    >
                      <img
                        src={u.avatar || u.avatar_img || ''}
                        alt={u.name}
                        className="w-9 h-9 rounded-full object-cover shrink-0 ring-2 ring-blue-500/10"
                      />
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-slate-800 truncate">{u.name}</h4>
                        <p className="text-[11px] text-slate-400 truncate">{u.email}</p>
                        <span className="inline-block text-[10px] font-semibold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded mt-0.5">
                          {u.department || 'General'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-500">
                  No users currently assigned to this role.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* CREATE ROLE MODAL */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Create New System Role</h3>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Role Name</label>
                <input
                  type="text"
                  placeholder="e.g., Security Lead, NOC Analyst"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Description</label>
                <textarea
                  rows={2}
                  placeholder="Describe role responsibilities and privileges"
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Status</label>
                <select
                  value={newRoleStatus}
                  onChange={(e) => setNewRoleStatus(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (!newRoleName.trim()) {
                    showGlobalToast('Validation Error', 'Role name cannot be empty', 'error');
                    return;
                  }
                  try {
                    const res = await fetch('/api/auth/roles', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        name: newRoleName.trim(),
                        description: newRoleDesc.trim() || 'Custom created role',
                        status: newRoleStatus,
                        icon_type: 'shield',
                        permissions: buildRoleMatrix(['dashboard', 'projects', 'tasks']),
                      }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      throw new Error(data.error || `Failed to create role (${res.status})`);
                    }
                    setRoles((prev) => [...prev, data.role]);
                    setSelectedRoleId(data.role.id);
                    showGlobalToast('Role Created', `Role "${data.role.name}" has been created and saved.`, 'success');
                    setIsCreateModalOpen(false);
                    setNewRoleName('');
                    setNewRoleDesc('');
                  } catch (err: any) {
                    showGlobalToast('Error', err.message || 'Failed to create role', 'error');
                  }
                }}
                className="px-4 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 shadow-xs"
              >
                Create Role
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
