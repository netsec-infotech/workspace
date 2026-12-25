'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import Header, { showGlobalToast } from '@/components/Header';
import { useModulePermission } from '@/utils/rbac';
import RolesAndPermissionsView, {
  availableModules,
  moduleHierarchy,
  ParentModuleGroup,
  SystemRole,
  defaultRolesList,
  RolePermissionMatrixItem,
  buildRoleMatrix,
} from '@/components/RolesAndPermissionsView';
import {
  Users,
  UserCheck,
  UserX,
  Shield,
  ShieldCheck,
  Search,
  Plus,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Mail,
  Phone,
  Copy,
  CheckSquare,
  CornerDownRight,
  Calendar,
  Building2,
  MapPin,
  CheckCircle2,
  Lock,
  Eye,
  Edit2,
  EyeOff,
  Upload,
  X,
  Check,
  Briefcase,
  LayoutGrid,
  Clock,
  CreditCard,
  TrendingUp,
  UserPlus,
  FileText,
  FolderKanban,
  BarChart3,
  Settings,
  Sliders,
  Sparkles,
  ArrowRight,
  User,
  Crown,
  Headphones,
  Layers,
  Receipt,
  TrendingDown,
  Users2,
  Save,
  Pencil,
  Trash2,
  Download,
  Home,
} from 'lucide-react';

interface SystemUser {
  id: number;
  name: string;
  username?: string;
  email: string;
  avatar: string;
  employeeId: string;
  department: string;
  role: 'Super Admin' | 'Administrator' | 'HR Manager' | 'Team Lead' | 'Finance Manager' | 'Employee' | 'Zone Manager' | 'Custom Role' | 'Department Manager';
  status: 'Active' | 'Inactive';
  lastLogin: string;
  phone?: string;
  designation?: string;
  reportingManager?: string;
  joiningDate?: string;
  employmentType?: string;
  workLocation?: string;
  shift?: string;
  permissions?: any;
}

const initialUsersList: SystemUser[] = [
  {
    id: 1,
    name: 'Himanshu Chavda',
    email: 'himanshu@netsec.com',
    avatar: '',
    employeeId: 'EMP001',
    department: 'Development',
    role: 'Super Admin',
    status: 'Active',
    lastLogin: '16 May 2024 10:45 AM',
    phone: '+91 98765 43210',
    designation: 'Lead Solution Architect',
    reportingManager: 'Executive Director',
    joiningDate: '01 Jun 2023',
    employmentType: 'Full Time',
    workLocation: 'Head Office',
    shift: 'General',
  },
  {
    id: 2,
    name: 'Neha Sharma',
    email: 'neha@netsec.com',
    avatar: '',
    employeeId: 'EMP002',
    department: 'HR',
    role: 'HR Manager',
    status: 'Active',
    lastLogin: '16 May 2024 09:18 AM',
    phone: '+91 98765 43211',
    designation: 'HR Lead',
    reportingManager: 'Himanshu Chavda',
    joiningDate: '15 Jul 2023',
    employmentType: 'Full Time',
    workLocation: 'Head Office',
    shift: 'General',
  },
  {
    id: 3,
    name: 'Rahul Patel',
    email: 'rahul@netsec.com',
    avatar: '',
    employeeId: 'EMP003',
    department: 'Backend Team',
    role: 'Team Lead',
    status: 'Active',
    lastLogin: '15 May 2024 06:45 PM',
    phone: '+91 98765 43212',
    designation: 'Senior Backend Engineer',
    reportingManager: 'Himanshu Chavda',
    joiningDate: '10 Aug 2023',
    employmentType: 'Full Time',
    workLocation: 'Head Office',
    shift: 'General',
  },
  {
    id: 4,
    name: 'Pooja Verma',
    email: 'pooja@netsec.com',
    avatar: '',
    employeeId: 'EMP004',
    department: 'Finance',
    role: 'Finance Manager',
    status: 'Active',
    lastLogin: '15 May 2024 04:12 PM',
    phone: '+91 98765 43213',
    designation: 'Finance Head',
    reportingManager: 'Executive Director',
    joiningDate: '01 Sep 2023',
    employmentType: 'Full Time',
    workLocation: 'Head Office',
    shift: 'General',
  },
  {
    id: 5,
    name: 'Amit Mehta',
    email: 'amit@netsec.com',
    avatar: '',
    employeeId: 'EMP005',
    department: 'Marketing',
    role: 'Employee',
    status: 'Inactive',
    lastLogin: '12 May 2024 11:20 AM',
    phone: '+91 98765 43214',
    designation: 'Marketing Executive',
    reportingManager: 'Karan Shah',
    joiningDate: '15 Nov 2023',
    employmentType: 'Full Time',
    workLocation: 'Head Office',
    shift: 'General',
  },
  {
    id: 6,
    name: 'Karan Shah',
    email: 'karan@netsec.com',
    avatar: '',
    employeeId: 'EMP006',
    department: 'Operations',
    role: 'Zone Manager',
    status: 'Active',
    lastLogin: '14 May 2024 08:30 PM',
    phone: '+91 98765 43215',
    designation: 'Operations Lead',
    reportingManager: 'Himanshu Chavda',
    joiningDate: '01 Jan 2024',
    employmentType: 'Full Time',
    workLocation: 'Regional Office',
    shift: 'General',
  },
];

export default function UsersAndRolesPage() {
  const [users, setUsers] = useState<SystemUser[]>(initialUsersList);
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [isCreatedSuccess, setIsCreatedSuccess] = useState(false);

  // Fetch real users from backend
  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) return;
    fetch('/api/auth/users')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          const mapped: SystemUser[] = data.map((u: any) => ({
            id: u.id,
            name: u.name,
            username: u.username || u.email?.split('@')[0],
            email: u.email,
            avatar:
              u.avatar_img ||
              '',
            employeeId: u.employee_id || `EMP00${u.id}`,
            department: u.department || 'Development',
            role: u.role || 'Employee',
            status: u.status || 'Active',
            lastLogin: 'Active recently',
            phone: u.phone || '',
            designation: u.designation || u.role,
            reportingManager: u.reporting_manager || '',
            joiningDate: u.joining_date || '',
            employmentType: u.employment_type || 'Full Time',
            workLocation: u.location || 'Head Office',
            shift: 'General',
            permissions: u.permissions,
          }));
          setUsers(mapped);
        }
      })
      .catch((err) => console.error('Error fetching users:', err));
  }, []);

  const [roles, setRoles] = useState<SystemRole[]>(defaultRolesList);

  // Fetch roles from backend
  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) return;
    fetch('/api/auth/roles')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setRoles(data);
        }
      })
      .catch((err) => console.error('Error fetching roles:', err));
  }, []);

  // RBAC Permission Check: If view-only, page restricts all editing/creation/deletion/exporting
  const teamPerm = useModulePermission('team');
  const rolePerm = useModulePermission('users_roles');
  const canCreateUser = teamPerm.create || rolePerm.create;
  const canEditUser = teamPerm.edit || rolePerm.edit;
  const canDeleteUser = teamPerm.delete || rolePerm.delete;
  const canExportUser = teamPerm.export || rolePerm.export;
  const isViewOnly = (teamPerm.view || rolePerm.view) && !canCreateUser && !canEditUser && !canDeleteUser;

  const handleExportUsersCSV = () => {
    if (!canExportUser) {
      showGlobalToast('Export Restricted', 'Your role does not have permission to export user records.', 'error');
      return;
    }
    const headers = ['ID', 'Name', 'Username', 'Email', 'Role', 'Department', 'Phone', 'Status'];
    const rows = filteredUsers.map((u) => [
      u.id,
      `"${u.name}"`,
      `"${u.username || ''}"`,
      `"${u.email}"`,
      `"${u.role}"`,
      `"${u.department}"`,
      `"${u.phone || ''}"`,
      `"${u.status}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `NetSec_Users_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showGlobalToast('Export Complete', `Exported ${filteredUsers.length} user records to CSV.`, 'success');
  };

  // User Actions: View, Edit, Delete Modals
  const [viewingUser, setViewingUser] = useState<SystemUser | null>(null);
  const [editingUser, setEditingUser] = useState<SystemUser | null>(null);
  const [editUserData, setEditUserData] = useState({
    name: '',
    email: '',
    phone: '',
    employeeId: '',
    department: 'Development',
    designation: '',
    role: 'Employee' as SystemUser['role'],
    status: 'Active' as 'Active' | 'Inactive',
    workLocation: 'Head Office',
    shift: 'General',
    reportingManager: 'Executive Director',
  });
  const [isSavingUser, setIsSavingUser] = useState(false);
  const [userToDelete, setUserToDelete] = useState<SystemUser | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  const handleStartEditUser = (u: SystemUser) => {
    setEditingUser(u);
    setEditUserData({
      name: u.name,
      email: u.email,
      phone: u.phone || '',
      employeeId: u.employeeId,
      department: u.department || 'Development',
      designation: u.designation || u.role || 'Staff',
      role: u.role || 'Employee',
      status: u.status || 'Active',
      workLocation: u.workLocation || 'Head Office',
      shift: u.shift || 'General',
      reportingManager: u.reportingManager || 'Executive Director',
    });
  };

  const handleSaveUserChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || isSavingUser) return;
    setIsSavingUser(true);

    try {
      const res = await fetch(`/api/auth/users/${editingUser.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editUserData.name,
          email: editUserData.email,
          phone: editUserData.phone,
          employee_id: editUserData.employeeId,
          department: editUserData.department,
          designation: editUserData.designation,
          role: editUserData.role,
          status: editUserData.status,
          location: editUserData.workLocation,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to update user (${res.status})`);
      }

      setUsers((prev) =>
        prev.map((item) =>
          item.id === editingUser.id
            ? {
                ...item,
                name: editUserData.name,
                email: editUserData.email,
                phone: editUserData.phone,
                employeeId: editUserData.employeeId,
                department: editUserData.department,
                designation: editUserData.designation,
                role: editUserData.role,
                status: editUserData.status,
                workLocation: editUserData.workLocation,
                shift: editUserData.shift,
                reportingManager: editUserData.reportingManager,
              }
            : item
        )
      );

      showGlobalToast('Update Successful', `User "${editUserData.name}" updated successfully!`, 'success');
      setEditingUser(null);
    } catch (err: any) {
      console.error('Error updating user:', err);
      showGlobalToast('Update Failed', err?.message || 'Failed to update user on server.', 'error');
    } finally {
      setIsSavingUser(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!userToDelete || isDeletingUser) return;
    setIsDeletingUser(true);

    try {
      const res = await fetch(`/api/auth/users/${userToDelete.id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to delete user (${res.status})`);
      }

      setUsers((prev) => prev.filter((item) => item.id !== userToDelete.id));

      showGlobalToast('User Deleted', `User "${userToDelete.name}" (${userToDelete.employeeId}) deleted successfully.`, 'success');
      setUserToDelete(null);
    } catch (err: any) {
      console.error('Error deleting user:', err);
      showGlobalToast('Delete Failed', err?.message || 'Failed to delete user.', 'error');
    } finally {
      setIsDeletingUser(false);
    }
  };

  // Employees directory for auto-filling Basic Information
  const [employeesDirectory, setEmployeesDirectory] = useState<any[]>([
    {
      name: 'Himanshu Chavda',
      email: 'himanshu@netsecinfotech.com',
      phone: '98765 43210',
      employeeId: 'NSI001',
      designation: 'Software Developer',
      department: 'Development',
      location: 'Vadodara, Gujarat',
      gender: 'Male',
      avatarImg: '',
    },
    {
      name: 'Rahul Patel',
      email: 'rahul@netsecinfotech.com',
      phone: '98765 43211',
      employeeId: 'NSI002',
      designation: 'Lead Solution Architect',
      department: 'Development',
      location: 'Vadodara, Gujarat',
      gender: 'Male',
      avatarImg: '',
    },
    {
      name: 'Priya Sharma',
      email: 'priya@netsecinfotech.com',
      phone: '98765 43214',
      employeeId: 'NSI004',
      designation: 'HR Lead',
      department: 'HR',
      location: 'Ahmedabad, Gujarat',
      gender: 'Female',
      avatarImg: '',
    },
    {
      name: 'Karan Shah',
      email: 'karan@netsecinfotech.com',
      phone: '98765 43213',
      employeeId: 'NSI003',
      designation: 'Senior Backend Engineer',
      department: 'Backend Team',
      location: 'Vadodara, Gujarat',
      gender: 'Male',
      avatarImg: '',
    },
    {
      name: 'Amit Trivedi',
      email: 'amit@netsecinfotech.com',
      phone: '98765 43215',
      employeeId: 'NSI005',
      designation: 'Finance Head',
      department: 'Finance',
      location: 'Surat, Gujarat',
      gender: 'Male',
      avatarImg: '',
    },
    {
      name: 'Sneha Joshi',
      email: 'sneha@netsecinfotech.com',
      phone: '98765 43216',
      employeeId: 'NSI006',
      designation: 'Operations Lead',
      department: 'Operations',
      location: 'Vadodara, Gujarat',
      gender: 'Female',
      avatarImg: '',
    },
  ]);

  useEffect(() => {
    fetch('/api/team')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setEmployeesDirectory((prev) => {
            const combined = [...data, ...prev];
            const seen = new Set();
            return combined.filter((item) => {
              const k = (item.email || item.employee_id || item.employeeId || item.name || '').toLowerCase();
              if (seen.has(k)) return false;
              seen.add(k);
              return true;
            });
          });
        }
      })
      .catch((e) => console.log('Team members fetch fallback:', e));
  }, []);

  // Filters & Tabs state
  const [activeTab, setActiveTab] = useState<'all' | 'active' | 'inactive' | 'roles'>('all');

  useEffect(() => {
    const syncFromUrlOrEvent = (e?: Event) => {
      if (e && 'detail' in e) {
        const detail = (e as CustomEvent).detail;
        setActiveTab(detail === 'roles' ? 'roles' : 'all');
        return;
      }
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        setActiveTab(params.get('tab') === 'roles' ? 'roles' : 'all');
      }
    };
    syncFromUrlOrEvent();
    window.addEventListener('netsec-team-tab', syncFromUrlOrEvent);
    window.addEventListener('popstate', syncFromUrlOrEvent);
    return () => {
      window.removeEventListener('netsec-team-tab', syncFromUrlOrEvent);
      window.removeEventListener('popstate', syncFromUrlOrEvent);
    };
  }, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('All Departments');
  const [roleFilter, setRoleFilter] = useState('All Roles');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [currentPage, setCurrentPage] = useState(1);

  // Step 1: Personal & Account state
  const [fullName, setFullName] = useState('');
  const [emailAddress, setEmailAddress] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [department, setDepartment] = useState('Development');
  const [designation, setDesignation] = useState('Software Developer');
  const [profilePhoto, setProfilePhoto] = useState<string>('');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [sendCredentialsViaEmail, setSendCredentialsViaEmail] = useState(true);

  // Photo upload & Drag-and-drop state
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);

  // Step 2: Role & Granular Permissions state
  const [selectedRole, setSelectedRole] = useState<string>('Employee');
  const [isCustomizingPermissions, setIsCustomizingPermissions] = useState(false);
  const [customPerms, setCustomPerms] = useState<Record<string, RolePermissionMatrixItem>>(() => {
    return buildRoleMatrix(['dashboard', 'attendance', 'leave', 'documents', 'tasks', 'calendar'], ['dashboard', 'documents']);
  });
  const [expandedPermGroups, setExpandedPermGroups] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    moduleHierarchy.forEach((g) => {
      init[g.id] = true;
    });
    return init;
  });

  // Unique constraint & field validations
  const cleanPhone = useMemo(() => phoneNumber.replace(/\D/g, ''), [phoneNumber]);
  const isValidEmail = useMemo(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailAddress.trim()), [emailAddress]);

  const isUsernameDuplicate = useMemo(() => {
    if (!username.trim()) return false;
    const uLower = username.trim().toLowerCase();
    return users.some((u) => (u.username || '').toLowerCase() === uLower);
  }, [username, users]);

  const isEmailDuplicate = useMemo(() => {
    if (!emailAddress.trim()) return false;
    const eLower = emailAddress.trim().toLowerCase();
    return users.some((u) => (u.email || '').toLowerCase() === eLower);
  }, [emailAddress, users]);

  const isPhoneDuplicate = useMemo(() => {
    if (cleanPhone.length < 10) return false;
    const last10 = cleanPhone.slice(-10);
    return users.some((u) => {
      const uPhone = (u.phone || '').replace(/\D/g, '');
      return uPhone.length >= 10 && uPhone.slice(-10) === last10;
    });
  }, [cleanPhone, users]);

  // Password matching validation
  const isPasswordMatch = password.trim().length >= 4 && password.trim() === confirmPassword.trim();

  // Completion check: User CANNOT proceed to next page until all details are valid & unique
  const isStep1Valid =
    fullName.trim().length > 0 &&
    isValidEmail &&
    !isEmailDuplicate &&
    cleanPhone.length >= 10 &&
    !isPhoneDuplicate &&
    username.trim().length >= 3 &&
    !isUsernameDuplicate &&
    department.trim().length > 0 &&
    designation.trim().length > 0 &&
    isPasswordMatch;

  const handleEmailChange = (val: string) => {
    setEmailAddress(val);
  };

  const handlePhoneChange = (val: string) => {
    setPhoneNumber(val);
  };

  // Image File Handling with client-side canvas compression (max 800x800, JPEG 0.85)
  const handlePhotoFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      showGlobalToast('Invalid File', 'Please upload a valid image file (JPG, PNG, WebP).', 'error');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showGlobalToast('File Too Large', 'Maximum image size is 15MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const rawDataUrl = e.target?.result as string;
      if (!rawDataUrl) return;

      // Optimize image via canvas to reduce payload footprint
      try {
        const img = new Image();
        img.onload = () => {
          try {
            const maxDim = 800;
            let { width, height } = img;
            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, width, height);
              const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
              setProfilePhoto(compressedDataUrl);
              showGlobalToast('Photo Uploaded', 'User profile photo attached and optimized.', 'success');
              return;
            }
          } catch (canvasErr) {
            console.warn('Canvas optimization fallback:', canvasErr);
          }
          setProfilePhoto(rawDataUrl);
          showGlobalToast('Photo Uploaded', 'User profile photo attached successfully.', 'success');
        };
        img.onerror = () => {
          setProfilePhoto(rawDataUrl);
          showGlobalToast('Photo Uploaded', 'User profile photo attached successfully.', 'success');
        };
        img.src = rawDataUrl;
      } catch (err) {
        setProfilePhoto(rawDataUrl);
        showGlobalToast('Photo Uploaded', 'User profile photo attached successfully.', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleProceedToStep2 = () => {
    if (!fullName.trim()) {
      showGlobalToast('Full Name Required', 'Please enter user full name before proceeding.', 'error');
      return;
    }
    if (!emailAddress.trim() || !isValidEmail) {
      showGlobalToast('Valid Email Required', 'Please enter a valid email address before proceeding.', 'error');
      return;
    }
    if (isEmailDuplicate) {
      showGlobalToast('Duplicate Email', 'This email is already in use by another user. Email ID must be unique.', 'error');
      return;
    }
    if (cleanPhone.length < 10) {
      showGlobalToast('Valid Mobile Required', 'Please enter a valid 10-digit mobile number before proceeding.', 'error');
      return;
    }
    if (isPhoneDuplicate) {
      showGlobalToast('Duplicate Mobile', 'This mobile number is already in use by another user. Mobile No must be unique.', 'error');
      return;
    }
    if (!username.trim() || username.trim().length < 3) {
      showGlobalToast('Username Required', 'Username must be at least 3 characters long.', 'error');
      return;
    }
    if (isUsernameDuplicate) {
      showGlobalToast('Duplicate Username', 'This username is already taken. Each username must be unique.', 'error');
      return;
    }
    if (!password.trim() || password.trim().length < 4) {
      showGlobalToast('Password Required', 'Password must be at least 4 characters long.', 'error');
      return;
    }
    if (password.trim() !== confirmPassword.trim()) {
      showGlobalToast('Password Mismatch', 'Both passwords must be identical. Please verify before continuing.', 'error');
      return;
    }
    setCurrentStep(2);
  };

  const handleStepHeaderClick = (target: number) => {
    if (target > 1 && !isStep1Valid) {
      if (!fullName.trim()) {
        showGlobalToast('Full Name Required', 'Please complete personal details before moving to next page.', 'error');
      } else if (isEmailDuplicate) {
        showGlobalToast('Duplicate Email', 'Email must be unique among all users.', 'error');
      } else if (isPhoneDuplicate) {
        showGlobalToast('Duplicate Mobile', 'Mobile number must be unique among all users.', 'error');
      } else if (isUsernameDuplicate) {
        showGlobalToast('Duplicate Username', 'Username must be unique among all users.', 'error');
      } else if (!isPasswordMatch) {
        showGlobalToast('Password Incomplete', 'Passwords must match and be at least 4 characters.', 'error');
      } else {
        showGlobalToast('Step 1 Incomplete', 'Please fill all required details before proceeding to the next page.', 'error');
      }
      return;
    }
    setCurrentStep(target);
  };

  const [selectedModules, setSelectedModules] = useState<string[]>(availableModules.map((m) => m.id));
  const [createdUserCreds, setCreatedUserCreds] = useState<any>(null);
  const [showCreatedPassword, setShowCreatedPassword] = useState(false);

  // Step 3: Employment Details state
  const [employeeId, setEmployeeId] = useState('EMP007');
  const [reportingManager, setReportingManager] = useState('Himanshu Chavda');
  const [joiningDate, setJoiningDate] = useState('15 Jan 2024');
  const [employmentType, setEmploymentType] = useState('Full Time');
  const [workLocation, setWorkLocation] = useState('Head Office');
  const [shift, setShift] = useState('General');
  const [userStatus, setUserStatus] = useState<'Active' | 'Inactive'>('Active');
  const [workEmail, setWorkEmail] = useState('');
  const [extension, setExtension] = useState('');
  const [notes, setNotes] = useState('');

  const getRoleCardIcon = (name: string, iconType?: string) => {
    if (name === 'Super Admin' || iconType === 'crown') {
      return { Icon: Crown, bg: 'bg-amber-50 text-amber-600 border border-amber-200' };
    }
    if (name === 'Admin' || name === 'Administrator' || iconType === 'settings') {
      return { Icon: Settings, bg: 'bg-purple-50 text-purple-600 border border-purple-200' };
    }
    if (name === 'HR Manager' || iconType === 'users') {
      return { Icon: Users, bg: 'bg-violet-50 text-violet-600 border border-violet-200' };
    }
    if (name === 'Team Lead' || name === 'Department Manager' || iconType === 'user-check') {
      return { Icon: UserCheck, bg: 'bg-teal-50 text-teal-600 border border-teal-200' };
    }
    if (name === 'Finance Manager' || iconType === 'bar-chart') {
      return { Icon: BarChart3, bg: 'bg-amber-50 text-amber-600 border border-amber-200' };
    }
    if (name === 'Client' || iconType === 'briefcase') {
      return { Icon: Briefcase, bg: 'bg-pink-50 text-pink-600 border border-pink-200' };
    }
    if (name === 'Employee' || iconType === 'user') {
      return { Icon: User, bg: 'bg-blue-50 text-blue-600 border border-blue-200' };
    }
    return { Icon: Shield, bg: 'bg-sky-50 text-sky-600 border border-sky-200' };
  };

  const handleRoleSelect = (roleName: any) => {
    setSelectedRole(roleName);
    const found = roles.find((r) => r.name.toLowerCase() === roleName.toLowerCase());
    if (found && found.permissions && Object.keys(found.permissions).length > 0) {
      const cloned = JSON.parse(JSON.stringify(found.permissions));
      setCustomPerms(cloned);
      const activeIds = Object.keys(cloned).filter((k) => cloned[k]?.view);
      setSelectedModules(activeIds);
      return;
    }

    if (roleName === 'Super Admin') {
      const matrix = buildRoleMatrix(['all']);
      setCustomPerms(matrix);
      setSelectedModules(availableModules.map((m) => m.id));
    } else if (roleName === 'Admin' || roleName === 'Administrator') {
      const allowed = [
        'dashboard',
        'dashboard_analytics',
        'services',
        'services_categories',
        'service_visits',
        'service_reports',
        'clients',
        'client_groups',
        'projects',
        'project_board',
        'project_milestones',
        'employees',
        'attendance',
        'leave',
        'documents',
        'policies',
        'users_roles',
        'team_create',
        'tasks',
        'my_tasks',
        'team_view',
        'team_chat',
        'calendar',
        'reports_analytics',
        'settings_company',
        'settings_general',
        'settings_bank',
        'settings_notifications',
        'settings_security',
      ];
      const matrix = buildRoleMatrix(allowed);
      setCustomPerms(matrix);
      setSelectedModules(allowed);
    } else if (roleName === 'HR Manager') {
      const allowed = [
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
        'reports_analytics',
      ];
      const matrix = buildRoleMatrix(allowed);
      setCustomPerms(matrix);
      setSelectedModules(allowed);
    } else if (roleName === 'Team Lead' || roleName === 'Department Manager') {
      const allowed = [
        'dashboard',
        'projects',
        'project_board',
        'employees',
        'attendance',
        'leave',
        'performance',
        'tasks',
        'my_tasks',
        'team_view',
        'team_chat',
        'calendar',
      ];
      const matrix = buildRoleMatrix(allowed);
      setCustomPerms(matrix);
      setSelectedModules(allowed);
    } else if (roleName === 'Finance Manager') {
      const allowed = ['dashboard', 'invoices', 'expenses', 'payments', 'reports_analytics'];
      const matrix = buildRoleMatrix(allowed);
      setCustomPerms(matrix);
      setSelectedModules(allowed);
    } else if (roleName === 'Client') {
      const allowed = ['dashboard', 'projects', 'invoices', 'services', 'documents'];
      const matrix = buildRoleMatrix(allowed, ['dashboard', 'projects', 'invoices', 'services', 'documents']);
      setCustomPerms(matrix);
      setSelectedModules(allowed);
    } else {
      const allowed = ['dashboard', 'attendance', 'leave', 'documents', 'tasks', 'my_tasks', 'calendar'];
      const matrix = buildRoleMatrix(allowed, ['dashboard', 'documents']);
      setCustomPerms(matrix);
      setSelectedModules(allowed);
    }
  };

  const handleTogglePermCell = (moduleId: string, action: keyof RolePermissionMatrixItem) => {
    setCustomPerms((prev) => {
      const cur = prev[moduleId] || { view: false, create: false, edit: false, delete: false, export: false };
      const nextVal = !cur[action];
      let updatedCell = { ...cur, [action]: nextVal };
      if (action === 'view' && !nextVal) {
        updatedCell = { view: false, create: false, edit: false, delete: false, export: false };
      }
      if (action !== 'view' && nextVal) {
        updatedCell.view = true;
      }
      const updated = {
        ...prev,
        [moduleId]: updatedCell,
      };
      setSelectedModules(Object.keys(updated).filter((k) => updated[k]?.view));
      return updated;
    });
  };

  const handleTogglePermRow = (moduleId: string) => {
    setCustomPerms((prev) => {
      const cur = prev[moduleId] || { view: false, create: false, edit: false, delete: false, export: false };
      const allOn = cur.view && cur.create && cur.edit && cur.delete && cur.export;
      const target = !allOn;
      const updatedCell = {
        view: target,
        create: target,
        edit: target,
        delete: target,
        export: target,
      };
      const updated = {
        ...prev,
        [moduleId]: updatedCell,
      };
      setSelectedModules(Object.keys(updated).filter((k) => updated[k]?.view));
      return updated;
    });
  };

  const handleSetAllPermsPreset = (preset: 'view-only' | 'full' | 'clear' | 'default') => {
    if (preset === 'view-only') {
      const matrix: Record<string, RolePermissionMatrixItem> = {};
      availableModules.forEach((m) => {
        matrix[m.id] = { view: true, create: false, edit: false, delete: false, export: false };
      });
      setCustomPerms(matrix);
      setSelectedModules(availableModules.map((m) => m.id));
      showGlobalToast('Preset Applied', 'All modules configured as View-Only.', 'info');
    } else if (preset === 'full') {
      const matrix = buildRoleMatrix(['all']);
      setCustomPerms(matrix);
      setSelectedModules(availableModules.map((m) => m.id));
      showGlobalToast('Preset Applied', 'Full Access granted to all modules.', 'info');
    } else if (preset === 'clear') {
      const matrix: Record<string, RolePermissionMatrixItem> = {};
      availableModules.forEach((m) => {
        matrix[m.id] = { view: false, create: false, edit: false, delete: false, export: false };
      });
      setCustomPerms(matrix);
      setSelectedModules([]);
      showGlobalToast('Cleared', 'All permissions cleared.', 'info');
    } else if (preset === 'default') {
      handleRoleSelect(selectedRole);
      showGlobalToast('Reset', `Reset to default permissions for ${selectedRole}.`, 'info');
    }
  };

  const handleStartAddUser = () => {
    setIsAddingUser(true);
    setCurrentStep(1);
    setIsCreatedSuccess(false);
    setFullName('');
    setEmailAddress('');
    setPhoneNumber('');
    setDob('');
    setUsername('');
    setPassword('');
    setConfirmPassword('');
    setProfilePhoto('');
    setDepartment('Development');
    setDesignation('Software Developer');
    setEmployeeId(`EMP${Date.now().toString().slice(-4)}`);
    setSelectedRole('Employee');
    setIsCustomizingPermissions(false);
    const empRole = roles.find((r) => r.name === 'Employee');
    if (empRole && empRole.permissions && Object.keys(empRole.permissions).length > 0) {
      setCustomPerms(JSON.parse(JSON.stringify(empRole.permissions)));
    } else {
      setCustomPerms(buildRoleMatrix(['dashboard', 'attendance', 'leave', 'documents', 'tasks', 'my_tasks', 'calendar'], ['dashboard', 'documents']));
    }
  };

  const handleCreateUserConfirm = async () => {
    if (!fullName || !emailAddress) {
      showGlobalToast('Required Details', 'Name and Email are required to create a user.', 'warning');
      return;
    }

    const finalUsername = username ? username.trim() : emailAddress.split('@')[0];
    const finalPassword = password ? password.trim() : '';
    const finalEmpId = employeeId ? employeeId.trim() : `EMP${Date.now().toString().slice(-4)}`;

    if (finalPassword && finalPassword.length < 8) {
      showGlobalToast('Weak Password', 'Password must be at least 8 characters long.', 'warning');
      return;
    }

    try {
      const res = await fetch('/api/auth/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fullName.trim(),
          username: finalUsername,
          email: emailAddress.trim(),
          ...(finalPassword ? { password: finalPassword } : {}),
          role: selectedRole,
          employee_id: finalEmpId,
          designation: designation || selectedRole,
          department,
          phone: phoneNumber,
          location: workLocation,
          status: userStatus,
          avatar_img: profilePhoto || null,
          permissions: customPerms,
          reporting_manager: reportingManager,
          joining_date: joiningDate,
          employment_type: employmentType,
        }),
      });

      let data: any = {};
      try {
        data = await res.json();
      } catch {
        // If not JSON
      }

      if (!res.ok) {
        throw new Error(data.error || data.details || `Server error (${res.status})`);
      }

      setCreatedUserCreds({
        name: fullName.trim(),
        username: finalUsername,
        email: emailAddress.trim(),
        password: finalPassword,
        role: selectedRole,
        employeeId: finalEmpId,
        avatarImg: profilePhoto,
        permissionsCount: Object.keys(customPerms).filter((k) => customPerms[k]?.view).length,
      });

      showGlobalToast('User Saved', `User ${fullName} (${finalUsername}) successfully saved to database!`, 'success');

      // Reload fresh users from backend so it shows in the table and can login
      const reloadRes = await fetch('/api/auth/users');
      if (reloadRes.ok) {
        const freshUsers = await reloadRes.json();
        if (Array.isArray(freshUsers)) {
          setUsers(
            freshUsers.map((u: any) => ({
              id: u.id,
              name: u.name,
              username: u.username || u.email?.split('@')[0],
              email: u.email,
              avatar:
                u.avatar_img ||
                '',
              employeeId: u.employee_id || `EMP00${u.id}`,
              department: u.department || 'Development',
              role: u.role || 'Employee',
              status: u.status || 'Active',
              lastLogin: 'Active recently',
              phone: u.phone || '+91 98765 00000',
              designation: u.designation || u.role,
              reportingManager: 'Himanshu Chavda',
              joiningDate: '15 Jan 2024',
              employmentType: 'Full Time',
              workLocation: u.location || 'Head Office',
              shift: 'General',
            }))
          );
        }
      }
      setIsCreatedSuccess(true);
    } catch (err: any) {
      console.error('Error creating user:', err);
      showGlobalToast('Creation Failed', err.message || 'Error saving user to database', 'error');
    }
  };

  const handleFinishViewDetails = () => {
    setIsAddingUser(false);
    setIsCreatedSuccess(false);
    setCurrentStep(1);
    showGlobalToast('Account Ready', `User account for ${fullName} is ready!`, 'success');
  };

  const handleAddAnother = () => {
    setIsCreatedSuccess(false);
    setCurrentStep(1);
    setFullName('');
    setEmailAddress('');
    setUsername('');
    setEmployeeId(`EMP0${users.length + 1}`);
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setDeptFilter('All Departments');
    setRoleFilter('All Roles');
    setStatusFilter('All Status');
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (activeTab === 'active' && u.status !== 'Active') return false;
      if (activeTab === 'inactive' && u.status === 'Active') return false;
      if (deptFilter !== 'All Departments' && u.department !== deptFilter) return false;
      if (roleFilter !== 'All Roles' && u.role !== roleFilter) return false;
      if (statusFilter !== 'All Status' && u.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.employeeId && u.employeeId.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [users, activeTab, deptFilter, roleFilter, statusFilter, searchQuery]);

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedUserIds(filteredUsers.map((u) => u.id));
    } else {
      setSelectedUserIds([]);
    }
  };

  const handleSelectOne = (id: number) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const getRoleBadgeStyle = (role: string) => {
    switch (role) {
      case 'Super Admin':
        return 'bg-purple-50 text-purple-700 border border-purple-200';
      case 'HR Manager':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
      case 'Team Lead':
        return 'bg-blue-50 text-blue-700 border border-blue-200';
      case 'Finance Manager':
        return 'bg-amber-50 text-amber-700 border border-amber-200';
      case 'Zone Manager':
        return 'bg-teal-50 text-teal-700 border border-teal-200';
      case 'Administrator':
        return 'bg-indigo-50 text-indigo-700 border border-indigo-200';
      case 'Employee':
      default:
        return 'bg-slate-100 text-slate-700 border border-slate-200';
    }
  };

  return (
    <>
      <Header
        title={isAddingUser ? 'Add New User' : 'Users & Roles'}
        subtitle={
          isAddingUser
            ? 'Create a new user account and assign role, permissions and access.'
            : 'Manage system users, roles and permissions'
        }
      />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 w-full font-sans">
        {/* ======================================================== */}
        {/* VIEW 1: MAIN USERS & ROLES PAGE (PANEL 1) */}
        {/* ======================================================== */}
        {!isAddingUser && (
          <div className="space-y-6">
            {/* View Only Mode Banner if User has Read-Only permissions */}
            {isViewOnly && (
              <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4 text-amber-700" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-amber-950 leading-tight">View-Only Access Enforced</p>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      Your current role has read-only permission for this module. You can browse user profiles and role configurations, but creating, modifying, or deleting entries is restricted.
                    </p>
                  </div>
                </div>
                <span className="self-start sm:self-auto px-3 py-1 bg-amber-200 text-amber-900 font-extrabold text-[10px] rounded-lg uppercase tracking-wider shrink-0">
                  Read Only
                </span>
              </div>
            )}

            {/* Top Bar with Title and + Add User */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Users &amp; Roles
                </h1>
                <p className="text-sm text-slate-500 mt-0.5">
                  Manage system users, roles and permissions
                </p>
              </div>

              <div className="flex flex-col sm:items-end gap-2">
                {/* Breadcrumb matching Service page */}
                <div className="text-xs text-slate-400 font-medium">
                  Home &gt; <span className="text-slate-600 font-semibold">Users &amp; Roles</span>
                </div>

                {!isViewOnly ? (
                  <button
                    onClick={handleStartAddUser}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-sm shadow-blue-500/20 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add New User</span>
                  </button>
                ) : (
                  <div className="bg-amber-50 border border-amber-200 text-amber-800 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs">
                    <Lock className="w-3.5 h-3.5 text-amber-600" />
                    <span>View Only</span>
                  </div>
                )}
              </div>
            </div>

            {/* Tabs (shown on Users view only) */}
            {activeTab !== 'roles' && (
              <div className="flex items-center gap-8 border-b border-slate-200 text-xs sm:text-sm font-semibold overflow-x-auto no-scrollbar">
                <button
                  onClick={() => setActiveTab('all')}
                  className={`pb-3.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                    activeTab === 'all'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  All Users ({users.length})
                </button>

                <button
                  onClick={() => setActiveTab('active')}
                  className={`pb-3.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                    activeTab === 'active'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Active ({users.filter((u) => u.status === 'Active').length})
                </button>

                <button
                  onClick={() => setActiveTab('inactive')}
                  className={`pb-3.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                    activeTab === 'inactive'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Inactive ({users.filter((u) => u.status !== 'Active').length})
                </button>
              </div>
            )}

            {/* TAB: ROLES & PERMISSIONS VIEW OR USERS VIEW */}
            {activeTab === 'roles' ? (
              <RolesAndPermissionsView roles={roles} setRoles={setRoles} users={users} isReadOnly={isViewOnly} />
            ) : (
              <>
                {/* Filter Strip */}
                <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-2xs">
                  <div className="flex flex-wrap items-center gap-3">
                    {/* Search */}
                    <div className="relative flex-1 min-w-[240px]">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Search by name, email or employee ID..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    {/* Department */}
                    <select
                      value={deptFilter}
                      onChange={(e) => setDeptFilter(e.target.value)}
                      className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="All Departments">All Departments</option>
                      <option value="Development">Development</option>
                      <option value="HR">HR</option>
                      <option value="Backend Team">Backend Team</option>
                      <option value="Finance">Finance</option>
                      <option value="Marketing">Marketing</option>
                      <option value="Operations">Operations</option>
                    </select>

                    {/* Role */}
                    <select
                      value={roleFilter}
                      onChange={(e) => setRoleFilter(e.target.value)}
                      className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="All Roles">All Roles</option>
                      <option value="Super Admin">Super Admin</option>
                      <option value="HR Manager">HR Manager</option>
                      <option value="Team Lead">Team Lead</option>
                      <option value="Finance Manager">Finance Manager</option>
                      <option value="Zone Manager">Zone Manager</option>
                      <option value="Employee">Employee</option>
                    </select>

                    {/* Status */}
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="All Status">All Status</option>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>

                    {/* Export Button */}
                    {canExportUser ? (
                      <button
                        onClick={handleExportUsersCSV}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 px-3 py-2 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                        title="Export users list as CSV"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-500" />
                        <span>Export</span>
                      </button>
                    ) : (
                      <button
                        disabled
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 bg-slate-100 px-3 py-2 border border-slate-200 rounded-xl cursor-not-allowed opacity-60"
                        title="Export restricted: View-only access"
                      >
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                        <span>Export</span>
                      </button>
                    )}

                    {/* Clear */}
                    <button
                      onClick={handleClearFilters}
                      className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-2 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {/* USERS TABLE */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] font-semibold text-slate-400 tracking-wider uppercase">
                        <th className="py-3 px-4 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={
                              filteredUsers.length > 0 &&
                              selectedUserIds.length === filteredUsers.length
                            }
                            onChange={(e) => handleSelectAll(e.target.checked)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-0 cursor-pointer"
                          />
                        </th>
                        <th className="py-3 px-3 w-8 text-slate-400 font-medium">#</th>
                        <th className="py-3 px-4">USER</th>
                        <th className="py-3 px-4">EMPLOYEE ID</th>
                        <th className="py-3 px-4">DEPARTMENT</th>
                        <th className="py-3 px-4">ROLE</th>
                        <th className="py-3 px-4">STATUS</th>
                        <th className="py-3 px-4">LAST LOGIN</th>
                        <th className="py-3 px-4 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                      {filteredUsers.map((u, idx) => (
                        <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                          {/* Checkbox */}
                          <td className="py-3.5 px-4 text-center">
                            <input
                              type="checkbox"
                              checked={selectedUserIds.includes(u.id)}
                              onChange={() => handleSelectOne(u.id)}
                              className="rounded border-slate-300 text-blue-600 focus:ring-0 cursor-pointer"
                            />
                          </td>

                          {/* Index */}
                          <td className="py-3.5 px-3 text-slate-400 font-medium">{idx + 1}</td>

                          {/* User */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <Link
                              href={`/team/users/${u.id}`}
                              className="flex items-center gap-3 group cursor-pointer"
                            >
                              <img
                                src={u.avatar}
                                alt={u.name}
                                className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-100"
                              />
                              <div>
                                <span className="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors block leading-tight">
                                  {u.name}
                                </span>
                                <span className="text-[11px] text-slate-400 font-medium">
                                  {u.email}
                                </span>
                              </div>
                            </Link>
                          </td>

                          {/* Employee ID */}
                          <td className="py-3.5 px-4 font-mono font-medium text-slate-600 whitespace-nowrap">
                            {u.employeeId}
                          </td>

                          {/* Department */}
                          <td className="py-3.5 px-4 text-slate-600 font-medium whitespace-nowrap">
                            {u.department}
                          </td>

                          {/* Role */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${getRoleBadgeStyle(
                                u.role
                              )}`}
                            >
                              {u.role}
                            </span>
                          </td>

                          {/* Status */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {u.status === 'Active' ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-600">
                                Active
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-600">
                                Inactive
                              </span>
                            )}
                          </td>

                          {/* Last Login */}
                          <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                            {u.lastLogin}
                          </td>

                          {/* Action - View, Edit, Delete (Icon Only) */}
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Detail Button (Always allowed for View) */}
                              <Link
                                href={`/team/users/${u.id}`}
                                className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                                title="View Details"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </Link>

                              {/* Edit Button */}
                              {canEditUser ? (
                                <Link
                                  href={`/team/users/${u.id}/edit`}
                                  className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                                  title="Edit User"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </Link>
                              ) : (
                                <span
                                  className="p-1.5 rounded-lg text-slate-300 bg-slate-100 cursor-not-allowed opacity-50"
                                  title="Edit restricted: View-only permission"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </span>
                              )}

                              {/* Delete Button */}
                              {canDeleteUser ? (
                                <button
                                  type="button"
                                  onClick={() => setUserToDelete(u)}
                                  className="p-1.5 rounded-lg text-rose-600 bg-rose-50/80 hover:bg-rose-100 transition-colors cursor-pointer"
                                  title="Delete User"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <span
                                  className="p-1.5 rounded-lg text-slate-300 bg-slate-100 cursor-not-allowed opacity-50"
                                  title="Delete restricted: View-only permission"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Footer */}
                <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
                  <span>Showing 1 to {filteredUsers.length} of 24 users</span>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      {[1, 2, 3, 4].map((pageNum) => (
                        <button
                          key={pageNum}
                          onClick={() => setCurrentPage(pageNum)}
                          className={`w-7 h-7 flex items-center justify-center rounded-lg text-xs font-semibold transition-all ${
                            currentPage === pageNum
                              ? 'bg-[#155EEF] text-white shadow-xs'
                              : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {pageNum}
                        </button>
                      ))}
                      <button
                        onClick={() => setCurrentPage((p) => Math.min(4, p + 1))}
                        className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <select className="border border-slate-200 bg-white rounded-lg px-2 py-1 text-xs text-slate-600 focus:outline-none">
                      <option>10 / page</option>
                      <option>25 / page</option>
                      <option>50 / page</option>
                    </select>
                  </div>
                </div>
              </div>
              </>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* VIEW 2: ADD NEW USER STEP-BY-STEP FLOW (PANELS 2, 3, 4, 5, 6) */}
        {/* ======================================================== */}
        {isAddingUser && (
          <div className="space-y-6">
            {/* Header & Breadcrumb */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-slate-400 mb-1">
                  <button
                    onClick={() => setIsAddingUser(false)}
                    className="hover:text-blue-600 transition-colors"
                  >
                    Users &amp; Roles
                  </button>
                  <span>&gt;</span>
                  <span className="text-blue-600 font-semibold">Add New User</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Add New User
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
                  Create a new user account and assign role, permissions and access.
                </p>
              </div>
            </div>

            {/* STEPPER BAR (4 Steps) */}
            {!isCreatedSuccess && (
              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Step 1 */}
                  <div
                    onClick={() => setCurrentStep(1)}
                    className={`flex items-center gap-3 cursor-pointer ${
                      currentStep === 1
                        ? 'opacity-100'
                        : currentStep > 1
                        ? 'opacity-90'
                        : 'opacity-50'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-all ${
                        currentStep === 1
                          ? 'bg-[#155EEF] text-white shadow-xs'
                          : currentStep > 1
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {currentStep > 1 ? <Check className="w-4 h-4" /> : '1'}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-900 block leading-tight">
                        Basic Information
                      </span>
                      <span className="text-[11px] text-slate-400 block">
                        Personal &amp; account details
                      </span>
                    </div>
                  </div>

                  {/* Step 2 */}
                  <div
                    onClick={() => handleStepHeaderClick(2)}
                    className={`flex items-center gap-3 cursor-pointer ${
                      currentStep === 2
                        ? 'opacity-100'
                        : currentStep > 2
                        ? 'opacity-90'
                        : 'opacity-50'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-all ${
                        currentStep === 2
                          ? 'bg-[#155EEF] text-white shadow-xs'
                          : currentStep > 2
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {currentStep > 2 ? <Check className="w-4 h-4" /> : '2'}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-900 block leading-tight">
                        Role
                      </span>
                      <span className="text-[11px] text-slate-400 block">
                        Select role from Role management
                      </span>
                    </div>
                  </div>

                  {/* Step 3 */}
                  <div
                    onClick={() => handleStepHeaderClick(3)}
                    className={`flex items-center gap-3 cursor-pointer ${
                      currentStep === 3
                        ? 'opacity-100'
                        : currentStep > 3
                        ? 'opacity-90'
                        : 'opacity-50'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-all ${
                        currentStep === 3
                          ? 'bg-[#155EEF] text-white shadow-xs'
                          : currentStep > 3
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {currentStep > 3 ? <Check className="w-4 h-4" /> : '3'}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-900 block leading-tight">
                        Employment Details
                      </span>
                      <span className="text-[11px] text-slate-400 block">
                        Department, designation, etc.
                      </span>
                    </div>
                  </div>

                  {/* Step 4 */}
                  <div
                    onClick={() => handleStepHeaderClick(4)}
                    className={`flex items-center gap-3 cursor-pointer ${
                      currentStep === 4 ? 'opacity-100' : 'opacity-50'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-all ${
                        currentStep === 4
                          ? 'bg-[#155EEF] text-white shadow-xs'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      4
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-900 block leading-tight">
                        Review &amp; Create
                      </span>
                      <span className="text-[11px] text-slate-400 block">Verify information</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ---------------------------------------------------- */}
            {/* STEP 1: BASIC INFORMATION (PANEL 2) */}
            {/* ---------------------------------------------------- */}
            {!isCreatedSuccess && currentStep === 1 && (
              <div className="space-y-6">
                {/* Card 1: Personal Information */}
                <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-5">
                  <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                      <User className="w-4 h-4 text-blue-600" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Personal Information</h3>
                      <p className="text-xs text-slate-400">
                        Enter user&apos;s basic details and contact information
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Inputs Left (8 cols) */}
                    <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Full Name */}
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Full Name <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            placeholder="Enter full name"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                          />
                        </div>
                        {!fullName.trim() && (
                          <p className="text-[10px] text-slate-400 mt-1">Full name is required</p>
                        )}
                      </div>

                      {/* Email Address (Unique) */}
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Email Address <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="email"
                            placeholder="Enter email address (e.g. rahul@netsecinfotech.com)"
                            value={emailAddress}
                            onChange={(e) => handleEmailChange(e.target.value)}
                            className={`w-full pl-10 pr-3 py-2 bg-slate-50 border rounded-xl text-xs font-medium text-slate-700 focus:outline-none ${
                              isEmailDuplicate
                                ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20'
                                : emailAddress.trim() && isValidEmail
                                ? 'border-emerald-400'
                                : 'border-slate-200 focus:border-blue-500'
                            }`}
                          />
                        </div>
                        {isEmailDuplicate ? (
                          <p className="text-[11px] font-bold text-rose-600 mt-1 flex items-center gap-1">
                            <X className="w-3 h-3 text-rose-600" />
                            Email is already registered. Email ID must be unique.
                          </p>
                        ) : emailAddress.trim() && !isValidEmail ? (
                          <p className="text-[10px] text-rose-500 mt-1">Please enter a valid email format</p>
                        ) : emailAddress.trim() && isValidEmail ? (
                          <p className="text-[10px] font-semibold text-emerald-600 mt-1 flex items-center gap-1">
                            <Check className="w-3 h-3 text-emerald-600" /> Unique & valid email
                          </p>
                        ) : (
                          <p className="text-[10px] text-slate-400 mt-1">Must be unique across all users</p>
                        )}
                      </div>

                      {/* Phone / Mobile Number (Unique) */}
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Mobile Number <span className="text-rose-500">*</span>
                        </label>
                        <div className="flex gap-2">
                          <span className="inline-flex items-center px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600">
                            +91
                          </span>
                          <input
                            type="text"
                            placeholder="98765 43210"
                            value={phoneNumber}
                            onChange={(e) => handlePhoneChange(e.target.value)}
                            className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-medium text-slate-700 focus:outline-none ${
                              isPhoneDuplicate
                                ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20'
                                : cleanPhone.length >= 10
                                ? 'border-emerald-400'
                                : 'border-slate-200 focus:border-blue-500'
                            }`}
                          />
                        </div>
                        {isPhoneDuplicate ? (
                          <p className="text-[11px] font-bold text-rose-600 mt-1 flex items-center gap-1">
                            <X className="w-3 h-3 text-rose-600" />
                            Mobile number is already registered. Mobile No must be unique.
                          </p>
                        ) : cleanPhone.length >= 10 ? (
                          <p className="text-[10px] font-semibold text-emerald-600 mt-1 flex items-center gap-1">
                            <Check className="w-3 h-3 text-emerald-600" /> Unique mobile number
                          </p>
                        ) : (
                          <p className="text-[10px] text-slate-400 mt-1">10-digit unique mobile number</p>
                        )}
                      </div>

                      {/* Date of Birth */}
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1">
                          Date of Birth
                        </label>
                        <div className="relative">
                          <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            placeholder="Select date of birth (e.g. 12 Apr 1995)"
                            value={dob}
                            onChange={(e) => setDob(e.target.value)}
                            className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Profile Photo Upload Box (Click or Drag & Drop) */}
                    <div className="lg:col-span-4">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handlePhotoFile(f);
                        }}
                      />
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingPhoto(true);
                        }}
                        onDragLeave={() => setIsDraggingPhoto(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDraggingPhoto(false);
                          const f = e.dataTransfer.files?.[0];
                          if (f) handlePhotoFile(f);
                        }}
                        onClick={() => fileInputRef.current?.click()}
                        className={`flex flex-col items-center justify-center p-5 border-2 border-dashed rounded-2xl transition-all cursor-pointer text-center ${
                          isDraggingPhoto
                            ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-500/20'
                            : profilePhoto
                            ? 'border-blue-300 bg-blue-50/20 hover:bg-blue-50/40'
                            : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50 hover:border-blue-400'
                        }`}
                      >
                        {profilePhoto ? (
                          <div className="relative mb-2 group">
                            <img
                              src={profilePhoto}
                              alt="Avatar"
                              className="w-16 h-16 rounded-full object-cover ring-3 ring-blue-500 shadow-xs"
                            />
                            <div className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-[10px] font-bold">
                              Change
                            </div>
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mb-2">
                            <Upload className="w-5 h-5 text-blue-600" />
                          </div>
                        )}
                        <span className="text-xs font-bold text-slate-800">
                          {profilePhoto ? 'Change Photo' : 'Upload Photo'}
                        </span>
                        <span className="text-[10px] text-slate-400 mt-0.5">
                          Click to browse computer file or drag &amp; drop
                        </span>
                        <span className="text-[10px] text-slate-400">JPG, PNG, WebP (Max 5MB)</span>
                        {profilePhoto && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setProfilePhoto('');
                            }}
                            className="mt-2 text-[10px] font-bold text-rose-600 hover:text-rose-700 hover:underline"
                          >
                            Remove Photo
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Gender, Department, Designation Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                    {/* Gender */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-2">
                        Gender
                      </label>
                      <div className="flex items-center gap-2">
                        {(['Male', 'Female', 'Other'] as const).map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setGender(g)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                              gender === g
                                ? 'bg-blue-50 border-blue-600 text-blue-700'
                                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Department */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Department <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="Development">Development</option>
                        <option value="HR">HR</option>
                        <option value="Backend Team">Backend Team</option>
                        <option value="Finance">Finance</option>
                        <option value="Marketing">Marketing</option>
                        <option value="Operations">Operations</option>
                      </select>
                    </div>

                    {/* Designation */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Designation <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={designation}
                        onChange={(e) => setDesignation(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="Software Developer">Software Developer</option>
                        <option value="Lead Solution Architect">Lead Solution Architect</option>
                        <option value="HR Lead">HR Lead</option>
                        <option value="Senior Backend Engineer">Senior Backend Engineer</option>
                        <option value="Finance Head">Finance Head</option>
                        <option value="Operations Lead">Operations Lead</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Card 2: Account Access (Unique Username) */}
                <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-5">
                  <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                      <Lock className="w-4 h-4 text-blue-600" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Account Access</h3>
                      <p className="text-xs text-slate-400">Set unique username and login credentials</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {/* Username (Must be unique across all users) */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Username <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="e.g. rahul.sharma"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          className={`w-full pl-10 pr-3 py-2 bg-slate-50 border rounded-xl text-xs font-medium text-slate-700 focus:outline-none ${
                            isUsernameDuplicate
                              ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20'
                              : username.trim().length >= 3
                              ? 'border-emerald-400'
                              : 'border-slate-200 focus:border-blue-500'
                          }`}
                        />
                      </div>
                      {isUsernameDuplicate ? (
                        <p className="text-[11px] font-bold text-rose-600 mt-1 flex items-center gap-1">
                          <X className="w-3 h-3 text-rose-600" />
                          Username is already taken. Usernames must be unique.
                        </p>
                      ) : username.trim().length >= 3 ? (
                        <p className="text-[10px] font-semibold text-emerald-600 mt-1 flex items-center gap-1">
                          <Check className="w-3 h-3 text-emerald-600" /> Username is unique &amp; available
                        </p>
                      ) : (
                        <p className="text-[10px] text-slate-400 mt-1">Min 3 characters, must be unique</p>
                      )}
                    </div>

                    {/* Password */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Password <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          placeholder="Create password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className={`w-full pl-10 pr-9 py-2 bg-slate-50 border rounded-xl text-xs font-medium text-slate-700 focus:outline-none ${
                            confirmPassword && !isPasswordMatch
                              ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20'
                              : isPasswordMatch
                              ? 'border-emerald-400 ring-1 ring-emerald-100 bg-emerald-50/20'
                              : 'border-slate-200 focus:border-blue-500'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          {showPassword ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Confirm Password */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Confirm Password <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          placeholder="Confirm password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className={`w-full pl-10 pr-9 py-2 bg-slate-50 border rounded-xl text-xs font-medium text-slate-700 focus:outline-none ${
                            confirmPassword && !isPasswordMatch
                              ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20'
                              : isPasswordMatch
                              ? 'border-emerald-400 ring-1 ring-emerald-100 bg-emerald-50/20'
                              : 'border-slate-200 focus:border-blue-500'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Live Password Match Status Message */}
                    <div className="sm:col-span-3">
                      {confirmPassword.length > 0 && (
                        <div>
                          {isPasswordMatch ? (
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 bg-emerald-50/80 px-3 py-1.5 rounded-xl border border-emerald-200 w-fit">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Passwords match successfully.</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-600 bg-rose-50/80 px-3 py-1.5 rounded-xl border border-rose-200 w-fit">
                              <X className="w-3.5 h-3.5 text-rose-600" />
                              <span>Passwords do not match. Both passwords must be identical to proceed.</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Checkbox: Send credentials via email */}
                  <div className="flex items-start gap-2.5 pt-2">
                    <input
                      type="checkbox"
                      id="sendEmail"
                      checked={sendCredentialsViaEmail}
                      onChange={(e) => setSendCredentialsViaEmail(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-0 cursor-pointer"
                    />
                    <div>
                      <label
                        htmlFor="sendEmail"
                        className="text-xs font-semibold text-slate-800 cursor-pointer block"
                      >
                        Send login credentials to user via email
                      </label>
                      <p className="text-[11px] text-slate-400">
                        User will receive an email with login instructions and temporary password.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Bottom Navigation */}
                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={() => setIsAddingUser(false)}
                    className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
                  >
                    Cancel
                  </button>

                  <div className="flex items-center gap-3">
                    {!isStep1Valid && (
                      <span className="text-[11px] text-amber-700 font-semibold bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200 hidden sm:inline-flex items-center gap-1.5">
                        <Lock className="w-3 h-3 text-amber-600" />
                        Complete all details &amp; ensure Username, Email and Mobile No are unique to continue
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleProceedToStep2}
                      disabled={!isStep1Valid}
                      className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition-all ${
                        isStep1Valid
                          ? 'bg-[#155EEF] hover:bg-blue-700 text-white cursor-pointer'
                          : 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
                      }`}
                      title={
                        !isStep1Valid
                          ? 'Complete all required details before going to the next page'
                          : 'Proceed to Step 2: Role'
                      }
                    >
                      {!isStep1Valid && <Lock className="w-3.5 h-3.5" />}
                      <span>Next: Role</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ---------------------------------------------------- */}
            {/* STEP 2: ROLE SELECTION (PANEL 3) */}
            {/* ---------------------------------------------------- */}
            {!isCreatedSuccess && currentStep === 2 && (
              <div className="space-y-6">
                <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <ShieldCheck className="w-4 h-4 text-blue-600" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Select Role</h3>
                        <p className="text-xs text-slate-400">
                          Select a role from the Role management list. Module and page permissions are applied automatically.
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200/60 self-start sm:self-auto">
                      {roles.length} Roles Available
                    </span>
                  </div>

                  {/* Grid of Dynamic Roles Loaded from Database & State */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
                    {roles.map((role) => {
                      const isSelected = selectedRole === role.name;
                      const { Icon, bg } = getRoleCardIcon(role.name, role.icon_type);
                      const permittedCount =
                        role.name === 'Super Admin'
                          ? availableModules.length
                          : Object.keys(role.permissions || {}).filter((k) => role.permissions[k]?.view).length ||
                            (role.name === 'Admin' ? 20 : role.name === 'HR Manager' ? 10 : 7);

                      return (
                        <div
                          key={role.id || role.name}
                          onClick={() => handleRoleSelect(role.name)}
                          className={`flex items-start gap-3.5 p-4 rounded-2xl border transition-all cursor-pointer ${
                            isSelected
                              ? 'border-blue-600 bg-blue-50/30 ring-2 ring-blue-500/20 shadow-xs'
                              : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                          }`}
                        >
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${bg}`}>
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-slate-900 truncate block leading-tight">
                                {role.name}
                              </span>
                              <div
                                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                  isSelected
                                    ? 'border-blue-600 bg-blue-600 text-white'
                                    : 'border-slate-300'
                                }`}
                              >
                                {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white"></div>}
                              </div>
                            </div>
                            <span className="text-[11px] text-slate-400 block mt-1 line-clamp-2">
                              {role.description || 'Access defined by role'}
                            </span>
                            <div className="mt-2.5 flex items-center gap-2">
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                {permittedCount} pages access
                              </span>
                              <span className="text-[10px] font-semibold text-emerald-600">
                                {role.status || 'Active'}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Active Selection Banner */}
                  <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/60 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                      <span className="text-slate-700">
                        Selected Role: <strong className="text-blue-900 font-bold">{selectedRole}</strong> with <strong className="text-blue-900 font-bold">{selectedModules.length} permitted pages</strong>.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsCustomizingPermissions(!isCustomizingPermissions)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-blue-700 font-bold text-xs hover:bg-blue-50 transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>{isCustomizingPermissions ? 'Hide Customization' : 'Customize Role Permissions'}</span>
                    </button>
                  </div>

                  {/* Role Permissions Customization Section */}
                  {isCustomizingPermissions && (
                    <div className="pt-4 border-t border-slate-100 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                        <div>
                          <div className="flex items-center gap-2">
                            <Sliders className="w-4 h-4 text-blue-600" />
                            <h4 className="text-xs font-bold text-slate-900">Custom Role &amp; Granular Permissions</h4>
                            <span className="text-[10px] font-extrabold uppercase bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                              Custom Mode
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Customize View, Create, Edit, Delete, and Export rights for this user. If only View is granted, user cannot create or delete records.
                          </p>
                        </div>

                        {/* Quick Presets */}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSetAllPermsPreset('view-only')}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold transition-all cursor-pointer"
                          >
                            Set All View-Only
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetAllPermsPreset('full')}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition-all cursor-pointer"
                          >
                            Full Access All
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetAllPermsPreset('default')}
                            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold transition-all cursor-pointer"
                          >
                            Reset to Default
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetAllPermsPreset('clear')}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition-all cursor-pointer"
                          >
                            Clear All
                          </button>
                        </div>
                      </div>

                      {/* Hierarchical Module Permissions Accordion & Table */}
                      <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                        {moduleHierarchy.map((group) => {
                          const isExpanded = expandedPermGroups[group.id] !== false;
                          const GroupIcon = group.icon;
                          const groupSubIds = group.subModules.map((s) => s.id);
                          const groupPermittedCount = groupSubIds.filter((id) => customPerms[id]?.view).length;

                          return (
                            <div
                              key={group.id}
                              className="border border-slate-200/90 rounded-2xl overflow-hidden bg-white shadow-2xs"
                            >
                              {/* Group Header */}
                              <div
                                onClick={() =>
                                  setExpandedPermGroups((prev) => ({
                                    ...prev,
                                    [group.id]: !isExpanded,
                                  }))
                                }
                                className="flex items-center justify-between p-3.5 bg-slate-50/70 hover:bg-slate-100/60 cursor-pointer border-b border-slate-100 transition-colors"
                              >
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                                    <GroupIcon className="w-4 h-4 text-blue-600" />
                                  </div>
                                  <div>
                                    <span className="text-xs font-bold text-slate-900 block leading-tight">
                                      {group.name}
                                    </span>
                                    <span className="text-[11px] text-slate-400 block mt-0.5">
                                      {group.desc}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-3">
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200/60">
                                    {groupPermittedCount}/{group.subModules.length} pages enabled
                                  </span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-4 h-4 text-slate-400" />
                                  ) : (
                                    <ChevronDown className="w-4 h-4 text-slate-400" />
                                  )}
                                </div>
                              </div>

                              {/* Submodules Table */}
                              {isExpanded && (
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left border-collapse">
                                    <thead>
                                      <tr className="bg-slate-50/40 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
                                        <th className="py-2.5 px-4">Page / Feature</th>
                                        <th className="py-2.5 px-3 text-center w-20">View</th>
                                        <th className="py-2.5 px-3 text-center w-20">Create</th>
                                        <th className="py-2.5 px-3 text-center w-20">Edit</th>
                                        <th className="py-2.5 px-3 text-center w-20">Delete</th>
                                        <th className="py-2.5 px-3 text-center w-20">Export</th>
                                        <th className="py-2.5 px-3 text-center w-20">Quick</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 text-xs">
                                      {group.subModules.map((sub) => {
                                        const p = customPerms[sub.id] || {
                                          view: false,
                                          create: false,
                                          edit: false,
                                          delete: false,
                                          export: false,
                                        };
                                        const SubIcon = sub.icon;
                                        const isRowAllOn = p.view && p.create && p.edit && p.delete && p.export;
                                        const isViewOnlySub = p.view && !p.create && !p.edit && !p.delete;

                                        return (
                                          <tr
                                            key={sub.id}
                                            className={`hover:bg-slate-50/50 transition-colors ${
                                              p.view ? 'bg-white' : 'bg-slate-50/20 opacity-70'
                                            }`}
                                          >
                                            <td className="py-2.5 px-4">
                                              <div className="flex items-center gap-2.5">
                                                <SubIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                                <div>
                                                  <span className="font-bold text-slate-800 block text-xs leading-tight">
                                                    {sub.name}
                                                  </span>
                                                  <span className="text-[10px] text-slate-400 block line-clamp-1">
                                                    {sub.desc}
                                                  </span>
                                                </div>
                                                {isViewOnlySub && (
                                                  <span className="ml-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-100 text-amber-800 uppercase tracking-wider">
                                                    View Only
                                                  </span>
                                                )}
                                              </div>
                                            </td>

                                            {/* View */}
                                            <td className="py-2.5 px-3 text-center">
                                              <input
                                                type="checkbox"
                                                checked={!!p.view}
                                                onChange={() => handleTogglePermCell(sub.id, 'view')}
                                                className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-0 cursor-pointer"
                                              />
                                            </td>

                                            {/* Create */}
                                            <td className="py-2.5 px-3 text-center">
                                              <input
                                                type="checkbox"
                                                checked={!!p.create}
                                                disabled={!p.view}
                                                onChange={() => handleTogglePermCell(sub.id, 'create')}
                                                className={`w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-0 ${
                                                  p.view ? 'cursor-pointer' : 'opacity-40 cursor-not-allowed'
                                                }`}
                                              />
                                            </td>

                                            {/* Edit */}
                                            <td className="py-2.5 px-3 text-center">
                                              <input
                                                type="checkbox"
                                                checked={!!p.edit}
                                                disabled={!p.view}
                                                onChange={() => handleTogglePermCell(sub.id, 'edit')}
                                                className={`w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-0 ${
                                                  p.view ? 'cursor-pointer' : 'opacity-40 cursor-not-allowed'
                                                }`}
                                              />
                                            </td>

                                            {/* Delete */}
                                            <td className="py-2.5 px-3 text-center">
                                              <input
                                                type="checkbox"
                                                checked={!!p.delete}
                                                disabled={!p.view}
                                                onChange={() => handleTogglePermCell(sub.id, 'delete')}
                                                className={`w-4 h-4 rounded text-rose-600 border-slate-300 focus:ring-0 ${
                                                  p.view ? 'cursor-pointer' : 'opacity-40 cursor-not-allowed'
                                                }`}
                                              />
                                            </td>

                                            {/* Export */}
                                            <td className="py-2.5 px-3 text-center">
                                              <input
                                                type="checkbox"
                                                checked={!!p.export}
                                                disabled={!p.view}
                                                onChange={() => handleTogglePermCell(sub.id, 'export')}
                                                className={`w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-0 ${
                                                  p.view ? 'cursor-pointer' : 'opacity-40 cursor-not-allowed'
                                                }`}
                                              />
                                            </td>

                                            {/* Quick Row Toggle */}
                                            <td className="py-2.5 px-3 text-center">
                                              <button
                                                type="button"
                                                onClick={() => handleTogglePermRow(sub.id)}
                                                className={`text-[10px] font-bold px-2 py-0.5 rounded transition-all cursor-pointer ${
                                                  isRowAllOn
                                                    ? 'bg-rose-50 text-rose-600 hover:bg-rose-100'
                                                    : 'bg-blue-50 text-blue-600 hover:bg-blue-100'
                                                }`}
                                              >
                                                {isRowAllOn ? 'Clear' : 'All'}
                                              </button>
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom Navigation */}
                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={() => setCurrentStep(1)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                  <button
                    onClick={() => setCurrentStep(3)}
                    className="inline-flex items-center gap-2 bg-[#155EEF] hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
                  >
                    <span>Next: Employment Details</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* ---------------------------------------------------- */}
            {/* STEP 3: EMPLOYMENT DETAILS (PANEL 4) */}
            {/* ---------------------------------------------------- */}
            {!isCreatedSuccess && currentStep === 3 && (
              <div className="space-y-6">
                <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-5">
                  <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                      <Briefcase className="w-4 h-4 text-blue-600" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Employment Information</h3>
                      <p className="text-xs text-slate-400">
                        Add employment and reporting details
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {/* Employee ID */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Employee ID <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={employeeId}
                        onChange={(e) => setEmployeeId(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 font-mono"
                      />
                    </div>

                    {/* Department */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Department <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="Development">Development</option>
                        <option value="HR">HR</option>
                        <option value="Backend Team">Backend Team</option>
                        <option value="Finance">Finance</option>
                        <option value="Marketing">Marketing</option>
                        <option value="Operations">Operations</option>
                      </select>
                    </div>

                    {/* Designation */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Designation <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={designation}
                        onChange={(e) => setDesignation(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="Software Developer">Software Developer</option>
                        <option value="Lead Solution Architect">Lead Solution Architect</option>
                        <option value="HR Lead">HR Lead</option>
                        <option value="Senior Backend Engineer">Senior Backend Engineer</option>
                        <option value="Finance Head">Finance Head</option>
                        <option value="Operations Lead">Operations Lead</option>
                      </select>
                    </div>

                    {/* Reporting Manager */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Reporting Manager
                      </label>
                      <div className="relative">
                        <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          value={reportingManager}
                          onChange={(e) => setReportingManager(e.target.value)}
                          className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                        >
                          <option value="Rahul Patel">Rahul Patel</option>
                          <option value="Himanshu Chavda">Himanshu Chavda</option>
                          <option value="Neha Sharma">Neha Sharma</option>
                          <option value="Karan Shah">Karan Shah</option>
                        </select>
                      </div>
                    </div>

                    {/* Joining Date */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Joining Date <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={joiningDate}
                          onChange={(e) => setJoiningDate(e.target.value)}
                          className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>

                    {/* Employment Type */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Employment Type
                      </label>
                      <select
                        value={employmentType}
                        onChange={(e) => setEmploymentType(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="Full Time">Full Time</option>
                        <option value="Part Time">Part Time</option>
                        <option value="Contract">Contract</option>
                        <option value="Intern">Intern</option>
                      </select>
                    </div>

                    {/* Work Location */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Work Location
                      </label>
                      <div className="relative">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          value={workLocation}
                          onChange={(e) => setWorkLocation(e.target.value)}
                          className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                        >
                          <option value="Head Office">Head Office</option>
                          <option value="Regional Office">Regional Office</option>
                          <option value="Remote">Remote</option>
                          <option value="Hybrid">Hybrid</option>
                        </select>
                      </div>
                    </div>

                    {/* Shift */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Shift
                      </label>
                      <div className="relative">
                        <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          value={shift}
                          onChange={(e) => setShift(e.target.value)}
                          className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                        >
                          <option value="General">General (09:00 - 06:00)</option>
                          <option value="Morning">Morning (08:00 - 05:00)</option>
                          <option value="Evening">Evening (01:00 - 10:00)</option>
                        </select>
                      </div>
                    </div>

                    {/* Status */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-2">
                        Status
                      </label>
                      <div className="flex items-center gap-2">
                        {(['Active', 'Inactive'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setUserStatus(st)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                              userStatus === st
                                ? st === 'Active'
                                  ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                                  : 'bg-rose-50 border-rose-500 text-rose-700'
                                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                st === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'
                              }`}
                            ></span>
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Optional Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Work Email (Optional)
                      </label>
                      <input
                        type="email"
                        placeholder="Enter work email"
                        value={workEmail}
                        onChange={(e) => setWorkEmail(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Extension (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="Enter extension number"
                        value={extension}
                        onChange={(e) => setExtension(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  {/* Notes */}
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Add any additional notes about this user..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 resize-none"
                    />
                  </div>
                </div>

                {/* Bottom Navigation */}
                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={() => setCurrentStep(2)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                  <button
                    onClick={() => setCurrentStep(4)}
                    className="inline-flex items-center gap-2 bg-[#155EEF] hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
                  >
                    <span>Next: Review &amp; Create</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* ---------------------------------------------------- */}
            {/* STEP 4: REVIEW & CREATE (PANEL 5) */}
            {/* ---------------------------------------------------- */}
            {!isCreatedSuccess && currentStep === 4 && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left Column: Personal, Account & Employment Summary (7 cols) */}
                  <div className="lg:col-span-7 space-y-4">
                    {/* Personal Information */}
                    <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <User className="w-4 h-4 text-blue-600" />
                          <h4 className="text-xs font-bold text-slate-900">Personal Information</h4>
                        </div>
                        <button
                          onClick={() => setCurrentStep(1)}
                          className="text-xs font-semibold text-blue-600 hover:underline"
                        >
                          Edit
                        </button>
                      </div>

                      <div className="flex items-center gap-4 py-1">
                        <img
                          src={profilePhoto}
                          alt="Avatar"
                          className="w-12 h-12 rounded-full object-cover ring-2 ring-slate-100"
                        />
                        <div>
                          <span className="font-bold text-slate-900 text-sm block">
                            {fullName}
                          </span>
                          <span className="text-xs text-slate-500 block">{emailAddress}</span>
                          <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1">
                            <span>+91 {phoneNumber}</span>
                            <span>•</span>
                            <span>{gender}</span>
                            <span>•</span>
                            <span>{dob}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Account Access */}
                    <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <Lock className="w-4 h-4 text-blue-600" />
                          <h4 className="text-xs font-bold text-slate-900">Account Access</h4>
                        </div>
                        <button
                          onClick={() => setCurrentStep(1)}
                          className="text-xs font-semibold text-blue-600 hover:underline"
                        >
                          Edit
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <span className="text-slate-400 block text-[11px]">Username</span>
                          <span className="font-semibold text-slate-800">{username}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Send credentials</span>
                          <span className="font-semibold text-slate-800">
                            {sendCredentialsViaEmail ? 'Yes' : 'No'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Password</span>
                          <span className="font-mono text-slate-800 font-semibold tracking-wider">
                            •••••••••••
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Employment Details */}
                    <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <Briefcase className="w-4 h-4 text-blue-600" />
                          <h4 className="text-xs font-bold text-slate-900">Employment Details</h4>
                        </div>
                        <button
                          onClick={() => setCurrentStep(3)}
                          className="text-xs font-semibold text-blue-600 hover:underline"
                        >
                          Edit
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                        <div>
                          <span className="text-slate-400 block text-[11px]">Employee ID</span>
                          <span className="font-mono font-semibold text-slate-800">{employeeId}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Department</span>
                          <span className="font-semibold text-slate-800">{department}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Designation</span>
                          <span className="font-semibold text-slate-800">{designation}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Reporting Manager</span>
                          <span className="font-semibold text-slate-800">{reportingManager}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Joining Date</span>
                          <span className="font-semibold text-slate-800">{joiningDate}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Employment Type</span>
                          <span className="font-semibold text-slate-800">{employmentType}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Work Location</span>
                          <span className="font-semibold text-slate-800">{workLocation}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Shift</span>
                          <span className="font-semibold text-slate-800">{shift}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Status</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            {userStatus}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Additional Information */}
                    <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-blue-600" />
                          <h4 className="text-xs font-bold text-slate-900">Additional Information</h4>
                        </div>
                        <button
                          onClick={() => setCurrentStep(3)}
                          className="text-xs font-semibold text-blue-600 hover:underline"
                        >
                          Edit
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-slate-400 block text-[11px]">Work Email</span>
                          <span className="font-medium text-slate-700">
                            {workEmail || 'Not specified'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Extension</span>
                          <span className="font-medium text-slate-700">
                            {extension || 'Not specified'}
                          </span>
                        </div>
                      </div>
                      {notes && (
                        <div className="pt-2 text-xs">
                          <span className="text-slate-400 block text-[11px]">Notes</span>
                          <p className="text-slate-600 mt-0.5">{notes}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Column: Role Summary (5 cols) */}
                  <div className="lg:col-span-5 bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-blue-600" />
                        <h4 className="text-xs font-bold text-slate-900">Role</h4>
                      </div>
                      <button
                        onClick={() => setCurrentStep(2)}
                        className="text-xs font-semibold text-blue-600 hover:underline"
                      >
                        Edit
                      </button>
                    </div>

                    <div className="p-3.5 rounded-xl bg-purple-50/60 border border-purple-100 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                        <Shield className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-[11px] text-purple-600 font-medium block">
                          Assigned Role
                        </span>
                        <span className="text-xs font-bold text-purple-900 block leading-tight">
                          {selectedRole}
                        </span>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-bold text-slate-800">
                          Module &amp; Screen Permissions ({Object.keys(customPerms).filter((k) => customPerms[k]?.view).length})
                        </span>
                        {isCustomizingPermissions ? (
                          <span className="text-[10px] font-extrabold uppercase bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                            Custom Permissions
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                            Role Default
                          </span>
                        )}
                      </div>

                      <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                        {availableModules.map((m) => {
                          const p = customPerms[m.id] || { view: false, create: false, edit: false, delete: false, export: false };
                          const hasAccess = !!p.view;
                          const isFull = p.view && p.create && p.edit && p.delete && p.export;
                          const isViewOnlySub = p.view && !p.create && !p.edit && !p.delete;

                          const actionsList = [
                            p.view && 'View',
                            p.create && 'Create',
                            p.edit && 'Edit',
                            p.delete && 'Delete',
                            p.export && 'Export',
                          ]
                            .filter(Boolean)
                            .join(', ');

                          return (
                            <div
                              key={m.id}
                              className={`flex items-center justify-between text-xs py-2 px-2.5 rounded-xl border transition-colors ${
                                hasAccess
                                  ? 'bg-slate-50/70 border-slate-200/80 text-slate-800'
                                  : 'opacity-40 border-dashed border-slate-200 text-slate-400'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    hasAccess ? 'bg-blue-600' : 'bg-slate-300'
                                  }`}
                                ></span>
                                <span className="font-semibold truncate">{m.name}</span>
                              </div>

                              <div>
                                {hasAccess ? (
                                  isFull ? (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-800 uppercase tracking-wider">
                                      Full Access
                                    </span>
                                  ) : isViewOnlySub ? (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-amber-100 text-amber-800 uppercase tracking-wider">
                                      View Only
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700">
                                      {actionsList}
                                    </span>
                                  )
                                ) : (
                                  <span className="text-[10px] text-slate-400">No Access</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Navigation */}
                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={() => setCurrentStep(3)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                  <button
                    onClick={handleCreateUserConfirm}
                    className="inline-flex items-center gap-2 bg-[#155EEF] hover:bg-blue-700 text-white px-7 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
                  >
                    <span>Create User</span>
                  </button>
                </div>
              </div>
            )}

            {/* ---------------------------------------------------- */}
            {/* STEP 5: CREATED SUCCESS SCREEN (PANEL 6) */}
            {/* ---------------------------------------------------- */}
            {isCreatedSuccess && (
              <div className="bg-white rounded-3xl p-8 sm:p-12 border border-slate-100 shadow-xl max-w-2xl mx-auto space-y-6 animate-in fade-in zoom-in-95 my-6">
                {/* Celebratory Icon */}
                <div className="text-center space-y-3">
                  <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
                    <span className="absolute -top-1 -left-1 w-2 h-2 rounded-full bg-blue-500 animate-ping"></span>
                    <span className="absolute -top-1 -right-2 w-2.5 h-2.5 rounded-full bg-amber-400"></span>
                    <span className="absolute -bottom-1 -left-2 w-2 h-2 rounded-full bg-purple-500"></span>
                    <span className="absolute -bottom-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                    <div className="w-16 h-16 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
                      <Check className="w-9 h-9 stroke-[3]" />
                    </div>
                  </div>
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                      User Account Created Successfully!
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mt-1">
                      Account saved to PostgreSQL database. The user can now log in immediately with their username or email.
                    </p>
                  </div>
                </div>

                {/* User Credentials & Access Card */}
                {createdUserCreds && (
                  <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-5 space-y-4 text-left">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-200/70">
                      <div className="flex items-center gap-3">
                        {createdUserCreds.avatarImg ? (
                          <img
                            src={createdUserCreds.avatarImg}
                            alt="Avatar"
                            className="w-10 h-10 rounded-xl object-cover ring-2 ring-blue-500 shadow-sm"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center text-sm shadow-sm">
                            {createdUserCreds.name?.charAt(0) || 'U'}
                          </div>
                        )}
                        <div>
                          <h4 className="text-sm font-bold text-slate-900">{createdUserCreds.name}</h4>
                          <span className="text-xs text-slate-500">{createdUserCreds.email}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                          {createdUserCreds.role}
                        </span>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Active
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Username Box */}
                      <div className="bg-white p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Username</span>
                          <span className="text-xs font-mono font-bold text-slate-900">{createdUserCreds.username}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(createdUserCreds.username);
                            showGlobalToast('Copied', 'Username copied to clipboard!', 'success');
                          }}
                          className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                          title="Copy username"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Password Box */}
                      <div className="bg-white p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Password</span>
                          <span className="text-xs font-mono font-bold text-slate-900">
                            {showCreatedPassword ? createdUserCreds.password : '••••••••••••'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setShowCreatedPassword(!showCreatedPassword)}
                            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                            title={showCreatedPassword ? 'Hide password' : 'Show password'}
                          >
                            {showCreatedPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(createdUserCreds.password || '');
                              showGlobalToast('Copied', 'Password copied to clipboard!', 'success');
                            }}
                            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                            title="Copy password"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Employee ID */}
                      <div className="bg-white p-3 rounded-xl border border-slate-200">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Employee ID</span>
                        <span className="text-xs font-mono font-semibold text-slate-800">{createdUserCreds.employeeId}</span>
                      </div>

                      {/* Permitted Pages */}
                      <div className="bg-white p-3 rounded-xl border border-slate-200">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Sidebar Pages Access</span>
                        <span className="text-xs font-bold text-blue-600">{createdUserCreds.permissionsCount || selectedModules.length} Pages Permitted</span>
                      </div>
                    </div>

                    {/* Copy All Credentials Button */}
                    <button
                      type="button"
                      onClick={() => {
                        const credsText = `NetSec InfoTech Login Credentials\nUsername: ${createdUserCreds.username}\nEmail: ${createdUserCreds.email}\nPassword: ${createdUserCreds.password}\nRole: ${createdUserCreds.role}\nLogin URL: http://localhost:3000/login`;
                        navigator.clipboard.writeText(credsText);
                        showGlobalToast('Copied', 'All login credentials copied to clipboard!', 'success');
                      }}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-xl border border-blue-200 transition-all cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                      <span>Copy Full Login Credentials</span>
                    </button>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  <button
                    onClick={handleFinishViewDetails}
                    className="w-full sm:w-auto px-6 py-2.5 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer"
                  >
                    View in Users List
                  </button>
                  <button
                    onClick={handleAddAnother}
                    className="w-full sm:w-auto px-6 py-2.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer"
                  >
                    Add Another User
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== VIEW USER MODAL ==================== */}
        {viewingUser && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 space-y-5 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <User className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">User Details</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingUser(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Profile Card Header */}
              <div className="flex items-center gap-4 p-4 bg-slate-50/70 rounded-2xl border border-slate-100">
                <div className="relative">
                  <img
                    src={viewingUser.avatar}
                    alt={viewingUser.name}
                    className="w-16 h-16 rounded-full object-cover border-2 border-white shadow-md ring-2 ring-slate-100"
                  />
                  <span
                    className={`absolute bottom-0 right-0 w-4 h-4 rounded-full border-2 border-white ring-1 ring-slate-200 ${
                      viewingUser.status === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                  />
                </div>
                <div>
                  <h4 className="text-base font-bold text-slate-900">{viewingUser.name}</h4>
                  <p className="text-xs text-slate-500 font-medium">{viewingUser.email}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${getRoleBadgeStyle(
                        viewingUser.role
                      )}`}
                    >
                      {viewingUser.role}
                    </span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        viewingUser.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      {viewingUser.status}
                    </span>
                  </div>
                </div>
              </div>

              {/* Information Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Employee ID</span>
                  <span className="font-bold text-slate-800 font-mono mt-0.5 block">{viewingUser.employeeId}</span>
                </div>
                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Department</span>
                  <span className="font-bold text-slate-800 mt-0.5 block">{viewingUser.department}</span>
                </div>
                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Designation</span>
                  <span className="font-bold text-slate-800 mt-0.5 block">{viewingUser.designation || viewingUser.role}</span>
                </div>
                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Phone</span>
                  <span className="font-bold text-slate-800 mt-0.5 block">{viewingUser.phone || '+91 98765 00000'}</span>
                </div>
                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Work Location</span>
                  <span className="font-bold text-slate-800 mt-0.5 block">{viewingUser.workLocation || 'Head Office'}</span>
                </div>
                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Shift</span>
                  <span className="font-bold text-slate-800 mt-0.5 block">{viewingUser.shift || 'General'}</span>
                </div>
                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Joining Date</span>
                  <span className="font-bold text-slate-800 mt-0.5 block">{viewingUser.joiningDate || '15 Jan 2024'}</span>
                </div>
                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100 col-span-2">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Last Login</span>
                  <span className="font-bold text-slate-800 mt-0.5 block">{viewingUser.lastLogin}</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setViewingUser(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = viewingUser;
                    setViewingUser(null);
                    handleStartEditUser(target);
                  }}
                  className="px-5 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit User</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== EDIT USER MODAL ==================== */}
        {editingUser && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Edit2 className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">Edit User Details</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveUserChanges} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Full Name */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={editUserData.name}
                      onChange={(e) => setEditUserData({ ...editUserData, name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      required
                    />
                  </div>

                  {/* Email */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Official Email <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="email"
                      value={editUserData.email}
                      onChange={(e) => setEditUserData({ ...editUserData, email: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      required
                    />
                  </div>

                  {/* Phone */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                    <input
                      type="tel"
                      value={editUserData.phone}
                      onChange={(e) => setEditUserData({ ...editUserData, phone: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  {/* Employee ID */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Employee ID</label>
                    <input
                      type="text"
                      value={editUserData.employeeId}
                      onChange={(e) => setEditUserData({ ...editUserData, employeeId: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  {/* Department */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                    <select
                      value={editUserData.department}
                      onChange={(e) => setEditUserData({ ...editUserData, department: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                    >
                      <option value="Development">Development</option>
                      <option value="HR">HR</option>
                      <option value="Backend Team">Backend Team</option>
                      <option value="Finance">Finance</option>
                      <option value="Marketing">Marketing</option>
                      <option value="Operations">Operations</option>
                      <option value="Cybersecurity">Cybersecurity</option>
                      <option value="Infrastructure">Infrastructure</option>
                      <option value="Management">Management</option>
                    </select>
                  </div>

                  {/* Designation */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Designation</label>
                    <input
                      type="text"
                      value={editUserData.designation}
                      onChange={(e) => setEditUserData({ ...editUserData, designation: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  {/* Role */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Role</label>
                    <select
                      value={editUserData.role}
                      onChange={(e) => setEditUserData({ ...editUserData, role: e.target.value as any })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                    >
                      <option value="Super Admin">Super Admin</option>
                      <option value="Administrator">Administrator</option>
                      <option value="HR Manager">HR Manager</option>
                      <option value="Team Lead">Team Lead</option>
                      <option value="Finance Manager">Finance Manager</option>
                      <option value="Employee">Employee</option>
                      <option value="Zone Manager">Zone Manager</option>
                      <option value="Department Manager">Department Manager</option>
                    </select>
                  </div>

                  {/* Work Location */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Work Location</label>
                    <select
                      value={editUserData.workLocation}
                      onChange={(e) => setEditUserData({ ...editUserData, workLocation: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                    >
                      <option value="Head Office">Head Office (Vadodara)</option>
                      <option value="Branch Office">Branch Office (Ahmedabad)</option>
                      <option value="Remote">Remote</option>
                      <option value="Hybrid">Hybrid</option>
                    </select>
                  </div>

                  {/* Status Toggle */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">User Status</label>
                    <div className="flex items-center gap-3">
                      {(['Active', 'Inactive'] as const).map((st) => (
                        <button
                          type="button"
                          key={st}
                          onClick={() => setEditUserData({ ...editUserData, status: st })}
                          className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-2 ${
                            editUserData.status === st
                              ? st === 'Active'
                                ? 'bg-emerald-50 border-emerald-500 text-emerald-700 ring-2 ring-emerald-100'
                                : 'bg-rose-50 border-rose-500 text-rose-700 ring-2 ring-rose-100'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              st === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                          <span>{st}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingUser}
                    className="px-5 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSavingUser ? 'Saving...' : 'Save User Changes'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ==================== DELETE USER CONFIRMATION MODAL ==================== */}
        {userToDelete && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6 stroke-[1.8]" />
              </div>
              <div className="text-center space-y-1">
                <h3 className="text-base font-bold text-slate-900">Delete User Account</h3>
                <p className="text-xs text-slate-500">
                  Are you sure you want to delete <span className="font-bold text-slate-800">{userToDelete.name}</span> ({userToDelete.email})? This action will permanently remove the user account from the system and database.
                </p>
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setUserToDelete(null)}
                  disabled={isDeletingUser}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors shadow-2xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteUser}
                  disabled={isDeletingUser}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white transition-all shadow-md shadow-rose-500/20 flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  {isDeletingUser ? 'Deleting...' : 'Delete User'}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
