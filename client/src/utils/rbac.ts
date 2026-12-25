'use client';

import { useState, useEffect } from 'react';

export interface ModulePermission {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  export: boolean;
  isViewOnly: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canExport: boolean;
}

export const fullAccessPermission: ModulePermission = {
  view: true,
  create: true,
  edit: true,
  delete: true,
  export: true,
  isViewOnly: false,
  canCreate: true,
  canEdit: true,
  canDelete: true,
  canExport: true,
};

export const noAccessPermission: ModulePermission = {
  view: false,
  create: false,
  edit: false,
  delete: false,
  export: false,
  isViewOnly: false,
  canCreate: false,
  canEdit: false,
  canDelete: false,
  canExport: false,
};

export const viewOnlyPermission: ModulePermission = {
  view: true,
  create: false,
  edit: false,
  delete: false,
  export: false,
  isViewOnly: true,
  canCreate: false,
  canEdit: false,
  canDelete: false,
  canExport: false,
};

/**
 * Get current user from localStorage
 */
export function getCurrentUser(): any {
  if (typeof window === 'undefined') return null;
  try {
    const stored = localStorage.getItem('netsec_user');
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    console.error('Error reading netsec_user:', e);
  }
  return null;
}

/**
 * Check if a user is Super Admin (mirrors backend isSuperAdmin)
 */
export function isSuperAdmin(userOverride?: any): boolean {
  const user = userOverride !== undefined ? userOverride : getCurrentUser();
  if (!user) return false;
  const roleName = String(user.role || '').trim().toLowerCase();
  const perms = user.permissions;
  return (
    roleName === 'super admin' ||
    roleName === 'super administrator' ||
    (Array.isArray(perms) && perms.some((p) => String(p).toLowerCase() === 'all')) ||
    (perms && typeof perms === 'object' && !Array.isArray(perms) && Boolean(perms.all))
  );
}

/**
 * Check permission for a specific module
 * moduleKey e.g. 'team', 'users_roles', 'projects', 'services', 'invoices', etc.
 */
export function checkModulePermission(moduleKey: string, userOverride?: any): ModulePermission {
  const user = userOverride !== undefined ? userOverride : getCurrentUser();

  // Fail-closed: if no user is logged in, deny access
  if (!user) {
    return noAccessPermission;
  }

  // Super Admin has full permissions across all modules
  const roleName = String(user.role || '').trim().toLowerCase();
  const perms = user.permissions;

  if (
    roleName === 'super admin' ||
    roleName === 'super administrator' ||
    (Array.isArray(perms) && perms.some((p) => String(p).toLowerCase() === 'all')) ||
    (perms && typeof perms === 'object' && !Array.isArray(perms) && Boolean(perms.all))
  ) {
    return fullAccessPermission;
  }

  const key = moduleKey.toLowerCase();

  // 1. Array of permission strings (e.g. ['team:view', 'projects:edit'] or ['team', 'projects'])
  if (Array.isArray(perms)) {
    const lowerArr = perms.map((p) => String(p).toLowerCase());
    
    // Direct view flag
    const hasView = lowerArr.includes(key) || lowerArr.includes(`${key}:view`) || lowerArr.includes(`${key}_view`);
    const hasCreate = lowerArr.includes(`${key}:create`) || lowerArr.includes(`${key}_create`);
    const hasEdit = lowerArr.includes(`${key}:edit`) || lowerArr.includes(`${key}_edit`);
    const hasDelete = lowerArr.includes(`${key}:delete`) || lowerArr.includes(`${key}_delete`);
    const hasExport = lowerArr.includes(`${key}:export`) || lowerArr.includes(`${key}_export`);

    if (!hasView && !hasCreate && !hasEdit) {
      return noAccessPermission;
    }

    const isViewOnly = hasView && !hasCreate && !hasEdit && !hasDelete;

    return {
      view: hasView || hasEdit || hasCreate,
      create: hasCreate,
      edit: hasEdit,
      delete: hasDelete,
      export: hasExport,
      isViewOnly,
      canCreate: hasCreate,
      canEdit: hasEdit,
      canDelete: hasDelete,
      canExport: hasExport,
    };
  }

  // 2. Object format (e.g. { team: { view: true, create: false, edit: false, delete: false, export: false } })
  if (typeof perms === 'object' && perms !== null) {
    if (perms.all) return fullAccessPermission;

    // Check direct key, or lowercase variant, or known aliases
    let modPerm = perms[key] || perms[moduleKey];
    if (!modPerm) {
      const matchKey = Object.keys(perms).find((k) => k.toLowerCase() === key);
      if (matchKey) {
        modPerm = perms[matchKey];
      }
    }

    // Secondary fallback for module aliases (e.g., team <-> users_roles, invoices <-> finance)
    if (!modPerm) {
      if (key === 'team' || key === 'users_roles') modPerm = perms['team'] || perms['users_roles'];
      if (key === 'invoices' || key === 'finance') modPerm = perms['invoices'] || perms['finance'];
      if (key === 'employees' || key === 'hrms') modPerm = perms['employees'] || perms['hrms'];
      if (key === 'clients') modPerm = perms['clients'] || perms['client_groups'];
      if (key === 'projects') modPerm = perms['projects'] || perms['project_board'];
      if (key === 'services') modPerm = perms['services'] || perms['services_categories'];
    }

    if (modPerm) {
      if (typeof modPerm === 'boolean') {
        return modPerm ? fullAccessPermission : noAccessPermission;
      }

      if (typeof modPerm === 'object') {
        const view = !!modPerm.view;
        const create = !!modPerm.create;
        const edit = !!modPerm.edit;
        const del = !!modPerm.delete;
        const exp = !!modPerm.export;
        
        if (!view && !create && !edit && !del && !exp) {
          return noAccessPermission;
        }

        const isViewOnly = view && !create && !edit && !del;

        return {
          view: view || edit || create,
          create,
          edit,
          delete: del,
          export: exp,
          isViewOnly,
          canCreate: create,
          canEdit: edit,
          canDelete: del,
          canExport: exp,
        };
      }
    }
  }

  // Fail-closed: strictly follow permissions configured in the backend database
  return noAccessPermission;
}

/**
 * React Hook for checking module permissions with live sync on netsec-auth-change
 */
export function useModulePermission(moduleKey: string): ModulePermission {
  const [permission, setPermission] = useState<ModulePermission>(() => checkModulePermission(moduleKey));

  useEffect(() => {
    const update = () => {
      setPermission(checkModulePermission(moduleKey));
    };
    update();

    window.addEventListener('netsec-auth-change', update);
    window.addEventListener('storage', update);

    return () => {
      window.removeEventListener('netsec-auth-change', update);
      window.removeEventListener('storage', update);
    };
  }, [moduleKey]);

  return permission;
}
