'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import { isSuperAdmin } from '@/utils/rbac';
import { useSearchParams, useRouter } from 'next/navigation';
import BankSettingsTab from '@/components/BankSettingsTab';
import {
  Settings,
  Building2,
  Sliders,
  Landmark,
  Bell,
  Shield,
  Users,
  FileText,
  GitBranch,
  Plug,
  Database,
  History,
  Save,
  Upload,
  CheckCircle2,
  Trash2,
  Plus,
  RefreshCw,
  Search,
  MoreVertical,
  Check,
  X,
  Laptop,
  Smartphone,
  ChevronDown,
  Sun,
  Moon,
  Monitor,
  Eye,
  Key,
  Lock,
  Mail,
  MessageSquare,
  AlertTriangle,
  ExternalLink,
  ShieldAlert,
  ArrowRight,
  Info,
  Calendar,
  DollarSign,
  FileCheck,
  Clock,
} from 'lucide-react';

// Main Navigation Tabs
type MainTab =
  | 'company-profile'
  | 'general-settings'
  | 'bank-settings'
  | 'notification-settings'
  | 'security-settings'
  | 'permissions-roles'
  | 'invoice-document'
  | 'workflow-settings';

function SettingsPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tabParam = searchParams?.get('tab');

  const resolveTab = (param?: string | null): MainTab => {
    if (!param) return 'company-profile';
    const clean = param.toLowerCase().trim();
    if (clean === 'bank' || clean === 'bank-settings' || clean === 'bank-accounts') return 'bank-settings';
    if (clean === 'account' || clean === 'account-settings' || clean === 'general' || clean === 'general-settings') return 'general-settings';
    if (clean === 'security' || clean === 'security-settings') return 'security-settings';
    if (clean === 'notification' || clean === 'notification-settings') return 'notification-settings';
    if (clean === 'roles' || clean === 'permissions' || clean === 'permissions-roles') return 'permissions-roles';
    if (clean === 'invoice' || clean === 'invoice-document') return 'invoice-document';
    if (clean === 'workflow' || clean === 'workflow-settings') return 'workflow-settings';
    if (clean === 'company' || clean === 'company-profile') return 'company-profile';
    return 'company-profile';
  };

  const [activeMainTab, setActiveMainTab] = useState<MainTab>(resolveTab(tabParam));
  const [canEditSettings, setCanEditSettings] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    const syncRole = () => {
      const allowed = isSuperAdmin();
      setCanEditSettings(allowed);
      setAuthChecked(true);
      if (!allowed) {
        router.replace('/employee/settings');
      }
    };
    syncRole();
    window.addEventListener('netsec-auth-change', syncRole);
    window.addEventListener('storage', syncRole);
    return () => {
      window.removeEventListener('netsec-auth-change', syncRole);
      window.removeEventListener('storage', syncRole);
    };
  }, [router]);

  useEffect(() => {
    if (tabParam) {
      setActiveMainTab(resolveTab(tabParam));
    }
  }, [tabParam]);

  // Load persistent settings from PostgreSQL ONLY for Super Admin
  useEffect(() => {
    if (!canEditSettings) return;
    async function loadSettings() {
      try {
        const res = await fetch('/api/settings');
        if (res.ok) {
          const data = await res.json();
          if (data.companyProfile) {
            setCompanyProfile((prev) => ({ ...prev, ...data.companyProfile }));
          }
          if (data.generalSettings) {
            setGeneralSettings((prev) => ({ ...prev, ...data.generalSettings }));
          }
          if (data.invoiceConfig) {
            setInvoiceConfig((prev) => ({ ...prev, ...data.invoiceConfig }));
          }
        }
      } catch (err) {
        console.warn('Could not load settings from backend:', err);
      }
    }
    loadSettings();
  }, [canEditSettings]);

  if (!authChecked || !canEditSettings) {
    return (
      <div className="p-10 text-center text-xs text-slate-400">
        Checking access permissions...
      </div>
    );
  }

  // -------------------------------------------------------------
  // TAB 1: COMPANY PROFILE STATE & SUB-TABS
  // -------------------------------------------------------------
  const [companySubTab, setCompanySubTab] = useState<'basic' | 'contact' | 'business' | 'logo'>('basic');
  const [companyProfile, setCompanyProfile] = useState({
    companyName: 'NetSec InfoTech',
    gstin: '24ABCDE1234F1Z5',
    email: 'info@netsecinfotech.com',
    pan: 'ABCDE1234F',
    phone: '+91 98255 43210',
    website: 'https://www.netsecinfotech.com',
    address: 'Suite 808, Cyber Plaza\nTech Corridor, Sector 62, Noida\nUttar Pradesh - 201309',
    industry: 'IT Services & Consulting',
    financialYear: 'April - March',
    tagline: 'Secure Today, Stronger Tomorrow',
    logoUrl: '/logo.png',
  });

  // -------------------------------------------------------------
  // TAB 2: GENERAL SETTINGS STATE
  // -------------------------------------------------------------
  const [generalSettings, setGeneralSettings] = useState({
    appName: 'NetSec InfoTech',
    appUrl: 'https://app.netsecinfotech.com',
    supportEmail: 'support@netsecinfotech.com',
    defaultTimezone: '(GMT+05:30) India Standard Time (IST)',
    defaultLanguage: 'English',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '12 Hour (AM/PM)',
    themeMode: 'Light' as 'Light' | 'Dark' | 'System',
    primaryColor: '#2563EB',
    sidebarStyle: 'Expanded',
    enableCompactMode: false,
    showCompanyTagline: true,
    showSidebarIcons: true,
    enableAnimations: true,
  });

  // -------------------------------------------------------------
  // TAB 3: NOTIFICATION SETTINGS STATE
  // -------------------------------------------------------------
  const [notifSubTab, setNotifSubTab] = useState<'email' | 'in-app' | 'sms' | 'preferences'>('email');
  const [notifications, setNotifications] = useState([
    { id: 1, type: 'New Support Ticket', desc: 'Receive email when a new ticket is created', email: true, inApp: true, sms: false, icon: FileText, color: 'text-blue-600 bg-blue-50' },
    { id: 2, type: 'Ticket Assignment', desc: 'Receive email when a ticket is assigned', email: true, inApp: true, sms: false, icon: Users, color: 'text-purple-600 bg-purple-50' },
    { id: 3, type: 'Ticket Status Update', desc: 'Receive email when a ticket status is changed', email: true, inApp: true, sms: true, icon: RefreshCw, color: 'text-emerald-600 bg-emerald-50' },
    { id: 4, type: 'Client Updates', desc: 'Receive email when a client profile is updated', email: true, inApp: true, sms: false, icon: Users, color: 'text-cyan-600 bg-cyan-50' },
    { id: 5, type: 'Invoice Notifications', desc: 'Receive email when an invoice is created', email: true, inApp: true, sms: true, icon: DollarSign, color: 'text-amber-600 bg-amber-50' },
    { id: 6, type: 'Payment Alerts', desc: 'Receive email when a payment is received', email: true, inApp: true, sms: true, icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-50' },
    { id: 7, type: 'Security Alerts', desc: 'Receive email when a critical event occurs', email: true, inApp: true, sms: true, icon: ShieldAlert, color: 'text-rose-600 bg-rose-50' },
    { id: 8, type: 'System Alerts', desc: 'Receive email when a system issue occurs', email: true, inApp: true, sms: false, icon: AlertTriangle, color: 'text-indigo-600 bg-indigo-50' },
  ]);

  const toggleNotif = (id: number, channel: 'email' | 'inApp' | 'sms') => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, [channel]: !n[channel] } : n))
    );
  };

  // -------------------------------------------------------------
  // TAB 4: SECURITY SETTINGS STATE
  // -------------------------------------------------------------
  const [securitySubTab, setSecuritySubTab] = useState<'overview' | 'contact' | 'business'>('overview');
  const [securityPasswords, setSecurityPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  // -------------------------------------------------------------
  // TAB 5: PERMISSIONS & ROLES STATE + MODAL
  // -------------------------------------------------------------
  const [permSubTab, setPermSubTab] = useState<'roles' | 'permissions' | 'user-management'>('roles');
  const [showAddRoleModal, setShowAddRoleModal] = useState(false);
  const [roles, setRoles] = useState([
    { id: 1, name: 'Super Admin', desc: 'Full access to all features', users: 2, status: 'Active', color: 'bg-purple-100 text-purple-700' },
    { id: 2, name: 'Admin', desc: 'Manage users, settings and operations', users: 5, status: 'Active', color: 'bg-blue-100 text-blue-700' },
    { id: 3, name: 'Manager', desc: 'Manage orders, clients and team', users: 8, status: 'Active', color: 'bg-cyan-100 text-cyan-700' },
    { id: 4, name: 'Support Agent', desc: 'Handle support tickets', users: 12, status: 'Active', color: 'bg-emerald-100 text-emerald-700' },
    { id: 5, name: 'Finance', desc: 'Manage invoices and payments', users: 4, status: 'Active', color: 'bg-amber-100 text-amber-700' },
    { id: 6, name: 'HR', desc: 'Manage employees and recruitment', users: 3, status: 'Active', color: 'bg-pink-100 text-pink-700' },
    { id: 7, name: 'Client', desc: 'Limited access for client portal', users: 10, status: 'Active', color: 'bg-indigo-100 text-indigo-700' },
  ]);

  const [newRoleForm, setNewRoleForm] = useState({
    name: '',
    desc: '',
    permissions: {
      viewDashboard: true,
      viewAnalytics: false,
      exportReports: false,
      viewClients: true,
      createClients: false,
      editClients: false,
      deleteClients: false,
      viewProjects: true,
      createProjects: false,
      editProjects: false,
      deleteProjects: false,
    },
  });

  const handleCreateRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleForm.name) {
      showGlobalToast('Role Name Required', 'Please provide a role name.', 'warning');
      return;
    }
    const created = {
      id: roles.length + 1,
      name: newRoleForm.name,
      desc: newRoleForm.desc || 'Custom assigned workspace permissions',
      users: 0,
      status: 'Active',
      color: 'bg-blue-100 text-blue-700',
    };
    setRoles([...roles, created]);
    setShowAddRoleModal(false);
    setNewRoleForm({
      name: '',
      desc: '',
      permissions: {
        viewDashboard: true,
        viewAnalytics: false,
        exportReports: false,
        viewClients: true,
        createClients: false,
        editClients: false,
        deleteClients: false,
        viewProjects: true,
        createProjects: false,
        editProjects: false,
        deleteProjects: false,
      },
    });
    showGlobalToast('Role Created', `Role "${created.name}" created successfully!`, 'success');
  };

  // -------------------------------------------------------------
  // TAB 6: INVOICE & DOCUMENT SETTINGS STATE
  // -------------------------------------------------------------
  const [invoiceSubTab, setInvoiceSubTab] = useState<'configuration' | 'templates' | 'payment-terms' | 'tax'>('configuration');
  const [invoiceConfig, setInvoiceConfig] = useState({
    prefix: 'NETSEC',
    startingNumber: 1001,
    invoiceFormat: 'NETSEC/{YYYY}/{0000}',
    defaultPaymentTerms: '30 Days',
    dueDays: 30,
    currency: 'INR - Indian Rupee (₹)',
    enableGst: true,
    showGstBreakdown: true,
    defaultNotes: 'Thank you for your business!',
  });

  // -------------------------------------------------------------
  // TAB 7: WORKFLOW SETTINGS STATE
  // -------------------------------------------------------------
  const [workflowSubTab, setWorkflowSubTab] = useState<'ticket' | 'invoice' | 'approval' | 'client'>('ticket');
  const [ticketSteps, setTicketSteps] = useState([
    { step: 1, title: 'Ticket Creation', desc: 'Ticket is created by client or user.', status: 'New', days: '-' },
    { step: 2, title: 'Ticket Assignment', desc: 'Ticket is assigned to support agent.', status: 'Assigned', days: '-' },
    { step: 3, title: 'In Progress', desc: 'Agent starts working on the ticket.', status: 'In Progress', days: '3' },
    { step: 4, title: 'Waiting for Client', desc: 'Waiting for client response.', status: 'Waiting for Client', days: '-' },
    { step: 5, title: 'Resolved', desc: 'Ticket is marked as resolved.', status: 'Resolved', days: '-' },
    { step: 6, title: 'Closed', desc: 'Ticket is automatically closed after 7 days.', status: 'Closed', days: '7' },
  ]);

  // -------------------------------------------------------------
  // TAB 8: INTEGRATIONS STATE
  // -------------------------------------------------------------
  const [integrations, setIntegrations] = useState([
    { id: 'google', name: 'Google Workspace', desc: 'Connect your Google account for Calendar, Gmail, Drive sync', connected: true, icon: 'https://www.gstatic.com/images/branding/product/1x/gsuite_512dp.png' },
    { id: 'm365', name: 'Microsoft 365', desc: 'Sync Outlook, Calendar and OneDrive cloud storage', connected: false, icon: 'https://img.icons8.com/color/48/microsoft-365.png' },
    { id: 'whatsapp', name: 'WhatsApp Business', desc: 'Connect Business API for automated ticket notifications', connected: true, icon: 'https://img.icons8.com/color/48/whatsapp--v1.png' },
    { id: 'razorpay', name: 'Razorpay', desc: 'Connect Razorpay for payments processing & automated reconciliation', connected: false, icon: 'https://img.icons8.com/color/48/razorpay.png' },
    { id: 'slack', name: 'Slack', desc: 'Team communication & incident response alert streams', connected: false, icon: 'https://img.icons8.com/color/48/slack-new.png' },
    { id: 'zoho', name: 'Zoho CRM', desc: 'Connect Zoho CRM to sync leads, accounts and deals', connected: false, icon: 'https://img.icons8.com/color/48/zoho.png' },
    { id: 'aws', name: 'AWS', desc: 'Connect Cloud infrastructure for automated server metrics', connected: true, icon: 'https://img.icons8.com/color/48/amazon-web-services.png' },
    { id: 'sendgrid', name: 'SendGrid', desc: 'Transactional email dispatch system for invoices & alerts', connected: false, icon: 'https://img.icons8.com/color/48/sendgrid.png' },
  ]);

  const toggleIntegration = (id: string) => {
    setIntegrations((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, connected: !item.connected } : item
      )
    );
  };

  // -------------------------------------------------------------
  // TAB 9: BACKUP & DATA MANAGEMENT STATE
  // -------------------------------------------------------------
  const [backupSubTab, setBackupSubTab] = useState<'backup-settings' | 'data-export' | 'storage' | 'retention' | 'restore'>('backup-settings');
  const [automaticBackupEnabled, setAutomaticBackupEnabled] = useState(true);
  const [backupConfig, setBackupConfig] = useState({
    frequency: 'Daily',
    time: '02:00 AM',
    retentionPeriod: '30 Days',
    includeDatabase: true,
    includeFiles: true,
    includeConfig: true,
  });

  const [backupHistory, setBackupHistory] = useState([
    { id: 1, name: 'backup_2024_05_16_0200', type: 'Full Backup', size: '1.24 GB', createdAt: '16 May 2024, 02:00 AM', status: 'Completed' },
    { id: 2, name: 'backup_2024_05_15_0200', type: 'Full Backup', size: '1.21 GB', createdAt: '15 May 2024, 02:00 AM', status: 'Completed' },
    { id: 3, name: 'backup_2024_05_14_0200', type: 'Full Backup', size: '1.18 GB', createdAt: '14 May 2024, 02:00 AM', status: 'Completed' },
    { id: 4, name: 'manual_backup_2024_05_10', type: 'Manual Backup', size: '1.52 GB', createdAt: '10 May 2024, 11:30 AM', status: 'Completed' },
    { id: 5, name: 'backup_2024_05_09_0200', type: 'Full Backup', size: '1.15 GB', createdAt: '09 May 2024, 02:00 AM', status: 'Failed' },
  ]);

  // -------------------------------------------------------------
  // TAB 10: ACTIVITY & AUDIT LOGS STATE
  // -------------------------------------------------------------
  const [activityFilterPeriod, setActivityFilterPeriod] = useState('Last 30 Days');
  const [activitySearchQuery, setActivitySearchQuery] = useState('');
  const [activityTypeFilter, setActivityTypeFilter] = useState('All Activities');
  const [activityUserFilter, setActivityUserFilter] = useState('All Users');
  const [activityModuleFilter, setActivityModuleFilter] = useState('All Modules');

  const [activityLogs, setActivityLogs] = useState([
    {
      id: 1,
      dateTime: '16 May 2024, 11:45 AM',
      user: 'Himanshu Chavda',
      userInitials: 'H',
      userBg: 'bg-purple-600 text-white',
      activityType: 'Created',
      activityColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      module: 'User Management',
      details: 'Created new user "Rohan Mehta"',
      ip: '192.168.1.10',
    },
    {
      id: 2,
      dateTime: '16 May 2024, 10:30 AM',
      user: 'Admin',
      userInitials: 'A',
      userBg: 'bg-indigo-600 text-white',
      activityType: 'Updated',
      activityColor: 'text-blue-700 bg-blue-50 border-blue-200',
      module: 'Settings',
      details: 'Updated company profile',
      ip: '192.168.1.5',
    },
    {
      id: 3,
      dateTime: '16 May 2024, 09:15 AM',
      user: 'Jatin Rohit',
      userInitials: 'J',
      userBg: 'bg-pink-600 text-white',
      activityType: 'Login',
      activityColor: 'text-slate-700 bg-slate-100 border-slate-200',
      module: 'Authentication',
      details: 'User logged in',
      ip: '103.12.45.67',
    },
    {
      id: 4,
      dateTime: '15 May 2024, 06:20 PM',
      user: 'Sneha Patel',
      userInitials: 'S',
      userBg: 'bg-cyan-600 text-white',
      activityType: 'Created',
      activityColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      module: 'Invoice',
      details: 'Created invoice #INV-2024-001',
      ip: '192.168.1.22',
    },
    {
      id: 5,
      dateTime: '15 May 2024, 04:10 PM',
      user: 'Rohan Mehta',
      userInitials: 'R',
      userBg: 'bg-amber-600 text-white',
      activityType: 'Updated',
      activityColor: 'text-blue-700 bg-blue-50 border-blue-200',
      module: 'Client',
      details: 'Updated client: "3B Films Limited"',
      ip: '192.168.1.33',
    },
    {
      id: 6,
      dateTime: '15 May 2024, 02:45 PM',
      user: 'Amit Shah',
      userInitials: 'A',
      userBg: 'bg-orange-600 text-white',
      activityType: 'Deleted',
      activityColor: 'text-rose-700 bg-rose-50 border-rose-200',
      module: 'Ticket',
      details: 'Deleted ticket #TK-2024-123',
      ip: '103.12.45.67',
    },
    {
      id: 7,
      dateTime: '14 May 2024, 11:30 AM',
      user: 'Karan Joshi',
      userInitials: 'K',
      userBg: 'bg-orange-500 text-white',
      activityType: 'Created',
      activityColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      module: 'Quotation',
      details: 'Created quotation #QT-2024-089',
      ip: '192.168.1.44',
    },
    {
      id: 8,
      dateTime: '14 May 2024, 10:05 AM',
      user: 'Neha Shah',
      userInitials: 'N',
      userBg: 'bg-blue-600 text-white',
      activityType: 'Updated',
      activityColor: 'text-blue-700 bg-blue-50 border-blue-200',
      module: 'Project',
      details: 'Updated project: "Website Revamp"',
      ip: '192.168.1.55',
    },
    {
      id: 9,
      dateTime: '14 May 2024, 09:20 AM',
      user: 'Pooja Desai',
      userInitials: 'P',
      userBg: 'bg-blue-500 text-white',
      activityType: 'Login',
      activityColor: 'text-slate-700 bg-slate-100 border-slate-200',
      module: 'Authentication',
      details: 'User logged in',
      ip: '103.12.45.67',
    },
    {
      id: 10,
      dateTime: '13 May 2024, 05:40 PM',
      user: 'Vikas Trivedi',
      userInitials: 'V',
      userBg: 'bg-red-600 text-white',
      activityType: 'Created',
      activityColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      module: 'Payment',
      details: 'Recorded payment of ₹1,03,073',
      ip: '192.168.1.66',
    },
  ]);

  // Generic Save Handler for Sub-pages synced with PostgreSQL Backend
  const handleSaveAll = async (moduleName: string) => {
    if (!canEditSettings) {
      showGlobalToast('Access Denied', 'Only Super Admin can change settings.', 'error');
      return;
    }
    try {
      const payload = {
        companyProfile,
        generalSettings,
        invoiceConfig,
        notifications,
      };

      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Server returned error while updating settings');
      }

      showGlobalToast(
        `${moduleName} Saved`,
        'Configuration successfully updated and synced with database.',
        'success'
      );
    } catch (err: any) {
      console.error('Error saving settings to backend:', err);
      showGlobalToast(
        `${moduleName} Save Failed`,
        err?.message || 'Unable to update settings.',
        'error'
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAFF] flex flex-col font-sans select-none">
      <Header />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 w-full font-sans flex-1">
        {/* Page Title & Subtitle with Gear Icon */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#00194b] text-white flex items-center justify-center shadow-md shadow-blue-900/10 shrink-0">
              <Settings className="w-6 h-6 text-blue-200 animate-spin-slow" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#111B4D] tracking-tight">Settings</h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Manage your workspace configuration and preferences.
              </p>
            </div>
          </div>
        </div>

        {!canEditSettings && (
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
            <Lock className="w-4 h-4 shrink-0 text-amber-600" />
            <span>Read-only mode: Only a Super Admin can modify workspace settings.</span>
          </div>
        )}

        {/* Top Horizontal Navigation Tab Bar (Exact 10 Tabs from image) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-1.5 shadow-2xs overflow-x-auto sidebar-scrollbar">
          <div className="flex items-center gap-1 min-w-max">
            <button
              onClick={() => setActiveMainTab('company-profile')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeMainTab === 'company-profile'
                  ? 'bg-blue-50/80 text-blue-700 border-b-2 border-blue-600 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Company Profile</span>
            </button>

            <button
              onClick={() => setActiveMainTab('general-settings')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeMainTab === 'general-settings'
                  ? 'bg-blue-50/80 text-blue-700 border-b-2 border-blue-600 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>General Settings</span>
            </button>

            <button
              onClick={() => setActiveMainTab('bank-settings')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeMainTab === 'bank-settings'
                  ? 'bg-blue-50/80 text-blue-700 border-b-2 border-blue-600 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Landmark className="w-3.5 h-3.5" />
              <span>Bank Settings</span>
            </button>

            <button
              onClick={() => setActiveMainTab('notification-settings')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeMainTab === 'notification-settings'
                  ? 'bg-blue-50/80 text-blue-700 border-b-2 border-blue-600 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Notification Settings</span>
            </button>

            <button
              onClick={() => setActiveMainTab('security-settings')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeMainTab === 'security-settings'
                  ? 'bg-blue-50/80 text-blue-700 border-b-2 border-blue-600 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Security Settings</span>
            </button>

            <button
              onClick={() => setActiveMainTab('permissions-roles')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeMainTab === 'permissions-roles'
                  ? 'bg-blue-50/80 text-blue-700 border-b-2 border-blue-600 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Permissions & Roles</span>
            </button>

            <button
              onClick={() => setActiveMainTab('invoice-document')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeMainTab === 'invoice-document'
                  ? 'bg-blue-50/80 text-blue-700 border-b-2 border-blue-600 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Invoice & Document Settings</span>
            </button>

            <button
              onClick={() => setActiveMainTab('workflow-settings')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeMainTab === 'workflow-settings'
                  ? 'bg-blue-50/80 text-blue-700 border-b-2 border-blue-600 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>Workflow Settings</span>
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 1. COMPANY PROFILE TAB                                                    */}
        {/* ========================================================================= */}
        {activeMainTab === 'company-profile' && (
          <div className="space-y-6">
            <div className="border-b border-slate-200/80 flex items-center justify-between pb-2">
              <div className="flex items-center gap-6 text-xs font-semibold">
                <button
                  onClick={() => setCompanySubTab('basic')}
                  className={`pb-2.5 transition-all relative ${
                    companySubTab === 'basic' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Basic Information
                  {companySubTab === 'basic' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setCompanySubTab('contact')}
                  className={`pb-2.5 transition-all relative ${
                    companySubTab === 'contact' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Contact Details
                  {companySubTab === 'contact' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setCompanySubTab('business')}
                  className={`pb-2.5 transition-all relative ${
                    companySubTab === 'business' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Business Details
                  {companySubTab === 'business' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setCompanySubTab('logo')}
                  className={`pb-2.5 transition-all relative ${
                    companySubTab === 'logo' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Logo & Branding
                  {companySubTab === 'logo' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
              </div>

              <button
                onClick={() => handleSaveAll('Company Profile')}
                className="px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-all shadow-xs flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Basic Information + Contact Details */}
              <div className="lg:col-span-8 space-y-6">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
                  <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100/70 shrink-0">
                      <Save className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#111B4D]">Company Profile</h3>
                      <p className="text-[11px] text-slate-400">Manage your company's basic information and branding details.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Company Name *</label>
                      <input
                        type="text"
                        value={companyProfile.companyName}
                        onChange={(e) => setCompanyProfile({ ...companyProfile, companyName: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">GSTIN *</label>
                      <input
                        type="text"
                        value={companyProfile.gstin}
                        onChange={(e) => setCompanyProfile({ ...companyProfile, gstin: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address *</label>
                      <input
                        type="email"
                        value={companyProfile.email}
                        onChange={(e) => setCompanyProfile({ ...companyProfile, email: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">PAN *</label>
                      <input
                        type="text"
                        value={companyProfile.pan}
                        onChange={(e) => setCompanyProfile({ ...companyProfile, pan: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium uppercase"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
                  <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100/70 shrink-0">
                      <Save className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#111B4D]">Contact Details</h3>
                      <p className="text-[11px] text-slate-400">How clients and partners can reach you.</p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone Number *</label>
                        <input
                          type="text"
                          value={companyProfile.phone}
                          onChange={(e) => setCompanyProfile({ ...companyProfile, phone: e.target.value })}
                          className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Website</label>
                        <input
                          type="text"
                          value={companyProfile.website}
                          onChange={(e) => setCompanyProfile({ ...companyProfile, website: e.target.value })}
                          className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Address *</label>
                      <textarea
                        rows={3}
                        value={companyProfile.address}
                        onChange={(e) => setCompanyProfile({ ...companyProfile, address: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium resize-none leading-relaxed"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Company Logo + Business Details */}
              <div className="lg:col-span-4 space-y-6">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
                  <div className="flex items-center gap-3 pb-2 border-b border-slate-100">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100/70 shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#111B4D]">Company Logo</h3>
                      <p className="text-[11px] text-slate-400">Upload your company logo. Recommended size: 200 x 200px</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-center py-4 bg-slate-50/60 rounded-xl border border-slate-100">
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-2xl bg-white border border-blue-100 flex items-center justify-center p-2 shadow-2xs">
                        <img src="/logo.png" alt="NetSec" className="w-full h-full object-contain" />
                      </div>
                      <div className="text-left">
                        <h4 className="text-base font-extrabold text-[#111B4D] tracking-tight leading-tight">NetSec InfoTech</h4>
                        <p className="text-[11px] text-slate-400 font-medium mt-0.5">{companyProfile.tagline}</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <label className="flex-1 py-2 px-3 border border-blue-200 bg-blue-50 text-blue-600 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-blue-100 transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Change Logo</span>
                      <input type="file" className="hidden" accept="image/*" onChange={() => showGlobalToast('Logo Updated', 'Company logo updated successfully.', 'success')} />
                    </label>
                    <button
                      onClick={() => showGlobalToast('Logo Removed', 'Reset to system default logo.', 'info')}
                      className="px-3 py-2 border border-rose-200 text-rose-600 bg-rose-50 rounded-xl text-xs font-semibold hover:bg-rose-100 transition-colors flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400">Supported formats: PNG, JPG, JPEG &bull; Max size: 2MB</p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
                  <div className="flex items-center gap-3 pb-2 border-b border-slate-100">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100/70 shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#111B4D]">Business Details</h3>
                      <p className="text-[11px] text-slate-400">Manage business information.</p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Industry</label>
                      <select
                        value={companyProfile.industry}
                        onChange={(e) => setCompanyProfile({ ...companyProfile, industry: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                      >
                        <option value="IT Services & Consulting">IT Services & Consulting</option>
                        <option value="Cybersecurity & Defense">Cybersecurity & Defense</option>
                        <option value="Cloud Infrastructure">Cloud Infrastructure</option>
                        <option value="Software Development">Software Development</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Financial Year</label>
                      <select
                        value={companyProfile.financialYear}
                        onChange={(e) => setCompanyProfile({ ...companyProfile, financialYear: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                      >
                        <option value="April - March">April - March</option>
                        <option value="January - December">January - December</option>
                        <option value="July - June">July - June</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 2. GENERAL SETTINGS TAB                                                   */}
        {/* ========================================================================= */}
        {activeMainTab === 'general-settings' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100/80 shrink-0">
                  <Sliders className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#111B4D] tracking-tight">General Settings</h2>
                  <p className="text-xs text-slate-500 font-medium">Manage your platform view and settings.</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleSaveAll('General Settings')}
                className="px-5 py-2.5 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-sm flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span>Save Changes</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Application Settings (Left 65%) */}
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
                    <Sliders className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#111B4D]">Application Settings</h3>
                    <p className="text-[11px] text-slate-400">View and update system regional and contact settings.</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Application Name</label>
                    <input
                      type="text"
                      value={generalSettings.appName}
                      onChange={(e) => setGeneralSettings({ ...generalSettings, appName: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Application URL</label>
                    <input
                      type="text"
                      value={generalSettings.appUrl}
                      onChange={(e) => setGeneralSettings({ ...generalSettings, appUrl: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Support Email</label>
                    <input
                      type="email"
                      value={generalSettings.supportEmail}
                      onChange={(e) => setGeneralSettings({ ...generalSettings, supportEmail: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Default Timezone</label>
                    <select
                      value={generalSettings.defaultTimezone}
                      onChange={(e) => setGeneralSettings({ ...generalSettings, defaultTimezone: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                    >
                      <option value="(GMT+05:30) India Standard Time (IST)">(GMT+05:30) India Standard Time (IST)</option>
                      <option value="(GMT+00:00) UTC">(GMT+00:00) UTC</option>
                      <option value="(GMT-05:00) Eastern Time (US & Canada)">(GMT-05:00) Eastern Time (US & Canada)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Default Language</label>
                      <select
                        value={generalSettings.defaultLanguage}
                        onChange={(e) => setGeneralSettings({ ...generalSettings, defaultLanguage: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                      >
                        <option value="English">English</option>
                        <option value="Hindi">Hindi</option>
                        <option value="Spanish">Spanish</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Date Format</label>
                      <select
                        value={generalSettings.dateFormat}
                        onChange={(e) => setGeneralSettings({ ...generalSettings, dateFormat: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                      >
                        <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                        <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                        <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Time Format</label>
                    <select
                      value={generalSettings.timeFormat}
                      onChange={(e) => setGeneralSettings({ ...generalSettings, timeFormat: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                    >
                      <option value="12 Hour (AM/PM)">12 Hour (AM/PM)</option>
                      <option value="24 Hour">24 Hour</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Appearance & Toggles (Right 35%) */}
              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
                    <Sun className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#111B4D]">Appearance</h3>
                    <p className="text-[11px] text-slate-400">Theme mode and dashboard look</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">Theme Mode</label>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setGeneralSettings({ ...generalSettings, themeMode: 'Light' })}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border transition-all ${
                          generalSettings.themeMode === 'Light'
                            ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-2xs'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Sun className="w-3.5 h-3.5" />
                        <span>Light</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setGeneralSettings({ ...generalSettings, themeMode: 'Dark' })}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border transition-all ${
                          generalSettings.themeMode === 'Dark'
                            ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-2xs'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Moon className="w-3.5 h-3.5" />
                        <span>Dark</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setGeneralSettings({ ...generalSettings, themeMode: 'System' })}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border transition-all ${
                          generalSettings.themeMode === 'System'
                            ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-2xs'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Monitor className="w-3.5 h-3.5" />
                        <span>System</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Primary Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={generalSettings.primaryColor}
                        onChange={(e) => setGeneralSettings({ ...generalSettings, primaryColor: e.target.value })}
                        className="w-10 h-10 rounded-xl border border-slate-200 cursor-pointer p-0.5 bg-white"
                      />
                      <input
                        type="text"
                        value={generalSettings.primaryColor}
                        onChange={(e) => setGeneralSettings({ ...generalSettings, primaryColor: e.target.value })}
                        className="flex-1 px-3.5 py-2 text-xs font-mono border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Sidebar Style</label>
                    <select
                      value={generalSettings.sidebarStyle}
                      onChange={(e) => setGeneralSettings({ ...generalSettings, sidebarStyle: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                    >
                      <option value="Expanded">Expanded</option>
                      <option value="Collapsed">Collapsed</option>
                    </select>
                  </div>

                  {/* Toggle switches */}
                  <div className="pt-2 space-y-3">
                    <label className="flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer">
                      <span>Enable Compact Mode</span>
                      <input
                        type="checkbox"
                        checked={generalSettings.enableCompactMode}
                        onChange={(e) => setGeneralSettings({ ...generalSettings, enableCompactMode: e.target.checked })}
                        className="w-4.5 h-4.5 text-blue-600 rounded cursor-pointer"
                      />
                    </label>

                    <label className="flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer">
                      <span>Show Company Tagline</span>
                      <input
                        type="checkbox"
                        checked={generalSettings.showCompanyTagline}
                        onChange={(e) => setGeneralSettings({ ...generalSettings, showCompanyTagline: e.target.checked })}
                        className="w-4.5 h-4.5 text-blue-600 rounded cursor-pointer"
                      />
                    </label>

                    <label className="flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer">
                      <span>Show Sidebar Icons</span>
                      <input
                        type="checkbox"
                        checked={generalSettings.showSidebarIcons}
                        onChange={(e) => setGeneralSettings({ ...generalSettings, showSidebarIcons: e.target.checked })}
                        className="w-4.5 h-4.5 text-blue-600 rounded cursor-pointer"
                      />
                    </label>

                    <label className="flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer">
                      <span>Enable Animations</span>
                      <input
                        type="checkbox"
                        checked={generalSettings.enableAnimations}
                        onChange={(e) => setGeneralSettings({ ...generalSettings, enableAnimations: e.target.checked })}
                        className="w-4.5 h-4.5 text-blue-600 rounded cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* BANK SETTINGS TAB (BANK ACCOUNT INFORMATION)                              */}
        {/* ========================================================================= */}
        {activeMainTab === 'bank-settings' && <BankSettingsTab />}

        {/* ========================================================================= */}
        {/* 3. NOTIFICATION SETTINGS TAB                                              */}
        {/* ========================================================================= */}
        {activeMainTab === 'notification-settings' && (
          <div className="space-y-6">
            <div className="border-b border-slate-200/80 flex items-center justify-between pb-2">
              <div className="flex items-center gap-6 text-xs font-semibold">
                <button
                  onClick={() => setNotifSubTab('email')}
                  className={`pb-2.5 transition-all relative ${
                    notifSubTab === 'email' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Email Notifications
                  {notifSubTab === 'email' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setNotifSubTab('in-app')}
                  className={`pb-2.5 transition-all relative ${
                    notifSubTab === 'in-app' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  In-App Notifications
                  {notifSubTab === 'in-app' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setNotifSubTab('sms')}
                  className={`pb-2.5 transition-all relative ${
                    notifSubTab === 'sms' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  SMS Notifications
                  {notifSubTab === 'sms' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setNotifSubTab('preferences')}
                  className={`pb-2.5 transition-all relative ${
                    notifSubTab === 'preferences' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Notification Preferences
                  {notifSubTab === 'preferences' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
              </div>

              <button
                onClick={() => handleSaveAll('Notification Channels')}
                className="px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-all shadow-xs flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </button>
            </div>

            {/* Notification Table matching screenshot 3 */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3.5 px-6">Notification Type</th>
                      <th className="py-3.5 px-6">Description</th>
                      <th className="py-3.5 px-6 text-center">Email</th>
                      <th className="py-3.5 px-6 text-center">In-App</th>
                      <th className="py-3.5 px-6 text-center">SMS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {notifications.map((item) => {
                      const Icon = item.icon;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-4 px-6 font-semibold text-slate-800">
                            <div className="flex items-center gap-3">
                              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${item.color}`}>
                                <Icon className="w-4 h-4" />
                              </div>
                              <span>{item.type}</span>
                            </div>
                          </td>
                          <td className="py-4 px-6 text-slate-500">{item.desc}</td>
                          <td className="py-4 px-6 text-center">
                            <input
                              type="checkbox"
                              checked={item.email}
                              onChange={() => toggleNotif(item.id, 'email')}
                              className="w-4.5 h-4.5 text-blue-600 rounded cursor-pointer"
                            />
                          </td>
                          <td className="py-4 px-6 text-center">
                            <input
                              type="checkbox"
                              checked={item.inApp}
                              onChange={() => toggleNotif(item.id, 'inApp')}
                              className="w-4.5 h-4.5 text-blue-600 rounded cursor-pointer"
                            />
                          </td>
                          <td className="py-4 px-6 text-center">
                            <input
                              type="checkbox"
                              checked={item.sms}
                              onChange={() => toggleNotif(item.id, 'sms')}
                              className="w-4.5 h-4.5 text-blue-600 rounded cursor-pointer"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 4. SECURITY SETTINGS TAB                                                  */}
        {/* ========================================================================= */}
        {activeMainTab === 'security-settings' && (
          <div className="space-y-6">
            <div className="border-b border-slate-200/80 flex items-center justify-between pb-2">
              <div className="flex items-center gap-6 text-xs font-semibold">
                <button
                  onClick={() => setSecuritySubTab('overview')}
                  className={`pb-2.5 transition-all relative ${
                    securitySubTab === 'overview' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Overview & Profile
                  {securitySubTab === 'overview' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setSecuritySubTab('contact')}
                  className={`pb-2.5 transition-all relative ${
                    securitySubTab === 'contact' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Contact Details
                  {securitySubTab === 'contact' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setSecuritySubTab('business')}
                  className={`pb-2.5 transition-all relative ${
                    securitySubTab === 'business' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Business Details
                  {securitySubTab === 'business' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
              </div>

              <button
                onClick={() => handleSaveAll('Security Settings')}
                className="px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-all shadow-xs flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Password & Authentication */}
              <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
                    <Key className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#111B4D]">Password & Authentication</h3>
                    <p className="text-[11px] text-slate-400">Set a new layer of security for your account.</p>
                  </div>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password</label>
                    <input
                      type="password"
                      placeholder="Enter current password"
                      value={securityPasswords.currentPassword}
                      onChange={(e) => setSecurityPasswords({ ...securityPasswords, currentPassword: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
                    <input
                      type="password"
                      placeholder="Enter new password"
                      value={securityPasswords.newPassword}
                      onChange={(e) => setSecurityPasswords({ ...securityPasswords, newPassword: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                    <input
                      type="password"
                      placeholder="Confirm new password"
                      value={securityPasswords.confirmPassword}
                      onChange={(e) => setSecurityPasswords({ ...securityPasswords, confirmPassword: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-slate-500 space-y-1">
                    <p className="font-bold text-slate-700">Password must contain:</p>
                    <p>&bull; At least 8 characters</p>
                    <p>&bull; One uppercase letter</p>
                    <p>&bull; One number</p>
                    <p>&bull; One special character</p>
                  </div>

                  <button
                    onClick={() => showGlobalToast('Password Updated', 'Your account credentials have been updated.', 'success')}
                    className="w-full py-2.5 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-all shadow-xs"
                  >
                    Update Password
                  </button>
                </div>
              </div>

              {/* Middle Column: Two-Factor Authentication (2FA) */}
              <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
                    <Shield className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#111B4D]">Two-Factor Authentication (2FA)</h3>
                    <p className="text-[11px] text-slate-400">Add an extra layer of security to your account.</p>
                  </div>
                </div>

                <div className="space-y-3">
                  {/* Google Authenticator */}
                  <div className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xs">
                        G
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-800">Google Authenticator</p>
                        <p className="text-[10px] text-slate-400">Use OTP codes from Google Authenticator</p>
                      </div>
                    </div>
                    <button
                      onClick={() => showGlobalToast('2FA Active', 'Google Authenticator enabled.', 'success')}
                      className="px-3 py-1 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg text-xs font-semibold transition-colors shrink-0"
                    >
                      Enable
                    </button>
                  </div>

                  {/* Microsoft Authenticator */}
                  <div className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center font-bold text-xs">
                        M
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-800">Microsoft Authenticator</p>
                        <p className="text-[10px] text-slate-400">Use OTP codes from Microsoft Authenticator</p>
                      </div>
                    </div>
                    <button
                      onClick={() => showGlobalToast('2FA Active', 'Microsoft Authenticator enabled.', 'success')}
                      className="px-3 py-1 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg text-xs font-semibold transition-colors shrink-0"
                    >
                      Enable
                    </button>
                  </div>

                  {/* SMS Authentication */}
                  <div className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-xs">
                        <Smartphone className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-800">SMS Authentication</p>
                        <p className="text-[10px] text-slate-400">Receive OTP on your registered mobile</p>
                      </div>
                    </div>
                    <button
                      onClick={() => showGlobalToast('SMS 2FA', 'SMS verification initiated.', 'info')}
                      className="px-3 py-1 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg text-xs font-semibold transition-colors shrink-0"
                    >
                      Enable
                    </button>
                  </div>

                  {/* Email Authentication */}
                  <div className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold text-xs">
                        <Mail className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-800">Email Authentication</p>
                        <p className="text-[10px] text-slate-400">Receive OTP on your registered email</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 bg-emerald-100 text-emerald-700 rounded-full text-[10px] font-bold">
                      Active
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Column: Active Sessions */}
              <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
                    <Laptop className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#111B4D]">Active Sessions</h3>
                    <p className="text-[11px] text-slate-400">Manage devices logged into this account.</p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Laptop className="w-3.5 h-3.5 text-blue-600" />
                        Windows - Chrome
                      </p>
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-full text-[10px] font-bold">
                        Current Session
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400">Noida, India &bull; 192.168.1.10 &bull; Active Now</p>
                  </div>

                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-purple-600" />
                        Android - Chrome
                      </p>
                      <span className="text-[10px] text-slate-400">2 hours ago</span>
                    </div>
                    <p className="text-[10px] text-slate-400">Vadodara, India &bull; 192.168.1.12</p>
                  </div>

                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-cyan-600" />
                        iPhone - Safari
                      </p>
                      <span className="text-[10px] text-slate-400">1 day ago</span>
                    </div>
                    <p className="text-[10px] text-slate-400">Ahmedabad, India &bull; 192.168.1.15</p>
                  </div>

                  <button
                    onClick={() => showGlobalToast('Logged Out', 'Terminated all remote user sessions.', 'warning')}
                    className="w-full py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl text-xs font-semibold transition-all mt-2"
                  >
                    Logout from all devices
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 5. PERMISSIONS & ROLES TAB                                                */}
        {/* ========================================================================= */}
        {activeMainTab === 'permissions-roles' && (
          <div className="space-y-6">
            <div className="border-b border-slate-200/80 flex items-center justify-between pb-2">
              <div className="flex items-center gap-6 text-xs font-semibold">
                <button
                  onClick={() => setPermSubTab('roles')}
                  className={`pb-2.5 transition-all relative ${
                    permSubTab === 'roles' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Roles
                  {permSubTab === 'roles' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setPermSubTab('permissions')}
                  className={`pb-2.5 transition-all relative ${
                    permSubTab === 'permissions' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Permissions
                  {permSubTab === 'permissions' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setPermSubTab('user-management')}
                  className={`pb-2.5 transition-all relative ${
                    permSubTab === 'user-management' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  User Management
                  {permSubTab === 'user-management' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
              </div>

              <button
                onClick={() => setShowAddRoleModal(true)}
                className="px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-all shadow-xs flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Role</span>
              </button>
            </div>

            {/* Roles Table matching screenshot 5 */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#111B4D]">Roles & Permissions</h3>
                  <p className="text-[11px] text-slate-400">Manage roles and their permissions.</p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3.5 px-6">Role Name</th>
                      <th className="py-3.5 px-6">Description</th>
                      <th className="py-3.5 px-6 text-center">Users</th>
                      <th className="py-3.5 px-6 text-center">Status</th>
                      <th className="py-3.5 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {roles.map((role) => (
                      <tr key={role.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-4 px-6 font-semibold text-slate-800">
                          <div className="flex items-center gap-3">
                            <span className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs ${role.color}`}>
                              {role.name.charAt(0)}
                            </span>
                            <span>{role.name}</span>
                          </div>
                        </td>
                        <td className="py-4 px-6 text-slate-500">{role.desc}</td>
                        <td className="py-4 px-6 text-center font-semibold text-slate-700">{role.users}</td>
                        <td className="py-4 px-6 text-center">
                          <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-full text-[10px] font-bold">
                            {role.status}
                          </span>
                        </td>
                        <td className="py-4 px-6 text-right">
                          <button
                            onClick={() => showGlobalToast('Role Options', `Configuring ${role.name}`, 'info')}
                            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 6. INVOICE & DOCUMENT SETTINGS TAB                                        */}
        {/* ========================================================================= */}
        {activeMainTab === 'invoice-document' && (
          <div className="space-y-6">
            <div className="border-b border-slate-200/80 flex items-center justify-between pb-2">
              <div className="flex items-center gap-6 text-xs font-semibold">
                <button
                  onClick={() => setInvoiceSubTab('configuration')}
                  className={`pb-2.5 transition-all relative ${
                    invoiceSubTab === 'configuration' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Invoice Configuration
                  {invoiceSubTab === 'configuration' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setInvoiceSubTab('templates')}
                  className={`pb-2.5 transition-all relative ${
                    invoiceSubTab === 'templates' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Document Templates
                  {invoiceSubTab === 'templates' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setInvoiceSubTab('payment-terms')}
                  className={`pb-2.5 transition-all relative ${
                    invoiceSubTab === 'payment-terms' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Payment Terms
                  {invoiceSubTab === 'payment-terms' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setInvoiceSubTab('tax')}
                  className={`pb-2.5 transition-all relative ${
                    invoiceSubTab === 'tax' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Tax Settings
                  {invoiceSubTab === 'tax' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
              </div>

              <button
                onClick={() => handleSaveAll('Invoice Configuration')}
                className="px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-all shadow-xs flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Invoice Configuration Form */}
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#111B4D]">Invoice Configuration</h3>
                    <p className="text-[11px] text-slate-400">Configure numbering schemes, default terms and tax formulas.</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Invoice Prefix</label>
                      <input
                        type="text"
                        value={invoiceConfig.prefix}
                        onChange={(e) => setInvoiceConfig({ ...invoiceConfig, prefix: e.target.value })}
                        className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Starting Number</label>
                      <input
                        type="number"
                        value={invoiceConfig.startingNumber}
                        onChange={(e) => setInvoiceConfig({ ...invoiceConfig, startingNumber: parseInt(e.target.value, 10) || 1001 })}
                        className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Invoice Format</label>
                    <input
                      type="text"
                      value={invoiceConfig.invoiceFormat}
                      onChange={(e) => setInvoiceConfig({ ...invoiceConfig, invoiceFormat: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Default Payment Terms</label>
                      <select
                        value={invoiceConfig.defaultPaymentTerms}
                        onChange={(e) => setInvoiceConfig({ ...invoiceConfig, defaultPaymentTerms: e.target.value })}
                        className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                      >
                        <option value="Immediate">Immediate / Due on Receipt</option>
                        <option value="15 Days">15 Days</option>
                        <option value="30 Days">30 Days</option>
                        <option value="45 Days">45 Days</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Due Date (Days)</label>
                      <input
                        type="number"
                        value={invoiceConfig.dueDays}
                        onChange={(e) => setInvoiceConfig({ ...invoiceConfig, dueDays: parseInt(e.target.value, 10) || 30 })}
                        className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Currency</label>
                    <select
                      value={invoiceConfig.currency}
                      onChange={(e) => setInvoiceConfig({ ...invoiceConfig, currency: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                    >
                      <option value="INR - Indian Rupee (₹)">INR - Indian Rupee (₹)</option>
                      <option value="USD - US Dollar ($)">USD - US Dollar ($)</option>
                      <option value="EUR - Euro (€)">EUR - Euro (€)</option>
                      <option value="GBP - British Pound (£)">GBP - British Pound (£)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
                      <span>Enable GST Calculation</span>
                      <input
                        type="checkbox"
                        checked={invoiceConfig.enableGst}
                        onChange={(e) => setInvoiceConfig({ ...invoiceConfig, enableGst: e.target.checked })}
                        className="w-4.5 h-4.5 text-blue-600 rounded cursor-pointer"
                      />
                    </label>

                    <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
                      <span>Show GST Breakdown</span>
                      <input
                        type="checkbox"
                        checked={invoiceConfig.showGstBreakdown}
                        onChange={(e) => setInvoiceConfig({ ...invoiceConfig, showGstBreakdown: e.target.checked })}
                        className="w-4.5 h-4.5 text-blue-600 rounded cursor-pointer"
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Default Invoice Notes</label>
                    <textarea
                      rows={2}
                      value={invoiceConfig.defaultNotes}
                      onChange={(e) => setInvoiceConfig({ ...invoiceConfig, defaultNotes: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium resize-none"
                    />
                  </div>
                </div>
              </div>

              {/* Right Column: Invoice Template Preview */}
              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
                      <FileCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#111B4D]">Invoice Template</h3>
                      <p className="text-[11px] text-slate-400">Live preview of generated invoices</p>
                    </div>
                  </div>

                  <button
                    onClick={() => showGlobalToast('Template Selector', 'Standard NetSec Enterprise Theme active.', 'info')}
                    className="px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-xl text-xs font-semibold transition-colors"
                  >
                    Change Template
                  </button>
                </div>

                {/* Styled Invoice Card Preview */}
                <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-4 text-xs">
                  <div className="flex items-start justify-between">
                    <div>
                      <img src="/logo.png" alt="NetSec" className="h-8 w-auto object-contain mb-1" />
                      <p className="text-[10px] text-slate-500 leading-tight">Vadodara, Gujarat</p>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-extrabold text-[#111B4D] tracking-wide">INVOICE</span>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">NETSEC/2026/1001</p>
                      <p className="text-[10px] text-slate-400">Date: 10 Oct 2026</p>
                      <p className="text-[10px] text-slate-400">Due: 10 Nov 2026</p>
                    </div>
                  </div>

                  <div className="border-t border-b border-slate-200 py-2.5">
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="text-slate-400 font-bold border-b border-slate-100">
                          <th className="pb-1">#</th>
                          <th className="pb-1">Description</th>
                          <th className="pb-1 text-center">Qty</th>
                          <th className="pb-1 text-right">Rate</th>
                          <th className="pb-1 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        <tr>
                          <td className="py-1.5">1</td>
                          <td className="py-1.5 font-medium">IT Support Services</td>
                          <td className="py-1.5 text-center">10</td>
                          <td className="py-1.5 text-right">₹5,000</td>
                          <td className="py-1.5 text-right font-semibold">₹50,000</td>
                        </tr>
                        <tr>
                          <td className="py-1.5">2</td>
                          <td className="py-1.5 font-medium">Firewall Configuration</td>
                          <td className="py-1.5 text-center">2</td>
                          <td className="py-1.5 text-right">₹12,000</td>
                          <td className="py-1.5 text-right font-semibold">₹24,000</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="flex justify-end text-xs">
                    <div className="w-48 space-y-1 text-right">
                      <div className="flex justify-between text-slate-500">
                        <span>Subtotal</span>
                        <span>₹74,000</span>
                      </div>
                      <div className="flex justify-between text-slate-500">
                        <span>GST (18%)</span>
                        <span>₹13,320</span>
                      </div>
                      <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-1">
                        <span>Total</span>
                        <span className="text-blue-600">₹87,320</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 7. WORKFLOW SETTINGS TAB                                                  */}
        {/* ========================================================================= */}
        {activeMainTab === 'workflow-settings' && (
          <div className="space-y-6">
            <div className="border-b border-slate-200/80 flex items-center justify-between pb-2">
              <div className="flex items-center gap-6 text-xs font-semibold">
                <button
                  onClick={() => setWorkflowSubTab('ticket')}
                  className={`pb-2.5 transition-all relative ${
                    workflowSubTab === 'ticket' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Ticket Workflow
                  {workflowSubTab === 'ticket' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setWorkflowSubTab('invoice')}
                  className={`pb-2.5 transition-all relative ${
                    workflowSubTab === 'invoice' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Invoice Workflow
                  {workflowSubTab === 'invoice' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setWorkflowSubTab('approval')}
                  className={`pb-2.5 transition-all relative ${
                    workflowSubTab === 'approval' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Approval Workflow
                  {workflowSubTab === 'approval' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
                <button
                  onClick={() => setWorkflowSubTab('client')}
                  className={`pb-2.5 transition-all relative ${
                    workflowSubTab === 'client' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Client Onboarding
                  {workflowSubTab === 'client' && <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-blue-600 rounded-t-full" />}
                </button>
              </div>

              <button
                onClick={() => handleSaveAll('Workflow Settings')}
                className="px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-all shadow-xs flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Workflow</span>
              </button>
            </div>

            {/* Workflow Steps Table matching screenshot 7 */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="p-4 border-b border-slate-100">
                <h3 className="text-sm font-bold text-[#111B4D]">Ticket Lifecycle Stages</h3>
                <p className="text-[11px] text-slate-400">Define automatic transitions and maximum SLA resolution days.</p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3.5 px-6">Step</th>
                      <th className="py-3.5 px-6">Stage Details</th>
                      <th className="py-3.5 px-6">Status Target</th>
                      <th className="py-3.5 px-6 text-center">Max Days</th>
                      <th className="py-3.5 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ticketSteps.map((step) => (
                      <tr key={step.step} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-4 px-6 font-bold text-slate-900">
                          <span className="w-7 h-7 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center text-xs">
                            {step.step}
                          </span>
                        </td>
                        <td className="py-4 px-6">
                          <p className="font-semibold text-slate-800">{step.title}</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">{step.desc}</p>
                        </td>
                        <td className="py-4 px-6">
                          <span className="px-3 py-1 bg-blue-50 border border-blue-100 text-blue-700 rounded-lg text-xs font-semibold">
                            {step.status}
                          </span>
                        </td>
                        <td className="py-4 px-6 text-center font-bold text-slate-700">{step.days}</td>
                        <td className="py-4 px-6 text-right">
                          <button
                            onClick={() => showGlobalToast('Workflow Step', `Editing step: ${step.title}`, 'info')}
                            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ========================================================================= */}
      {/* ADD NEW ROLE MODAL (Matches screenshot 6)                                 */}
      {/* ========================================================================= */}
      {showAddRoleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl p-6 space-y-5 animate-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#111B4D]">Add New Role</h3>
                  <p className="text-xs text-slate-400">Create a new role and set permissions.</p>
                </div>
              </div>
              <button
                onClick={() => setShowAddRoleModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRole} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Role Name *</label>
                  <input
                    type="text"
                    placeholder="Enter role name"
                    value={newRoleForm.name}
                    onChange={(e) => setNewRoleForm({ ...newRoleForm, name: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Description *</label>
                  <input
                    type="text"
                    placeholder="Enter role description"
                    value={newRoleForm.desc}
                    onChange={(e) => setNewRoleForm({ ...newRoleForm, desc: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                  />
                </div>
              </div>

              {/* Permissions Section */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900">Permissions</h4>
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer font-medium">
                    <input type="checkbox" className="w-4 h-4 text-blue-600 rounded" />
                    <span>Select All</span>
                  </label>
                </div>

                {/* Dashboard group */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                  <p className="text-xs font-bold text-slate-800">Dashboard</p>
                  <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newRoleForm.permissions.viewDashboard}
                        onChange={(e) => setNewRoleForm({ ...newRoleForm, permissions: { ...newRoleForm.permissions, viewDashboard: e.target.checked } })}
                        className="w-4 h-4 text-blue-600 rounded"
                      />
                      <span>View Dashboard</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newRoleForm.permissions.viewAnalytics}
                        onChange={(e) => setNewRoleForm({ ...newRoleForm, permissions: { ...newRoleForm.permissions, viewAnalytics: e.target.checked } })}
                        className="w-4 h-4 text-blue-600 rounded"
                      />
                      <span>View Analytics</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newRoleForm.permissions.exportReports}
                        onChange={(e) => setNewRoleForm({ ...newRoleForm, permissions: { ...newRoleForm.permissions, exportReports: e.target.checked } })}
                        className="w-4 h-4 text-blue-600 rounded"
                      />
                      <span>Export Reports</span>
                    </label>
                  </div>
                </div>

                {/* Clients group */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                  <p className="text-xs font-bold text-slate-800">Clients</p>
                  <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newRoleForm.permissions.viewClients}
                        onChange={(e) => setNewRoleForm({ ...newRoleForm, permissions: { ...newRoleForm.permissions, viewClients: e.target.checked } })}
                        className="w-4 h-4 text-blue-600 rounded"
                      />
                      <span>View Clients</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newRoleForm.permissions.createClients}
                        onChange={(e) => setNewRoleForm({ ...newRoleForm, permissions: { ...newRoleForm.permissions, createClients: e.target.checked } })}
                        className="w-4 h-4 text-blue-600 rounded"
                      />
                      <span>Create Clients</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newRoleForm.permissions.editClients}
                        onChange={(e) => setNewRoleForm({ ...newRoleForm, permissions: { ...newRoleForm.permissions, editClients: e.target.checked } })}
                        className="w-4 h-4 text-blue-600 rounded"
                      />
                      <span>Edit Clients</span>
                    </label>
                  </div>
                </div>

                {/* Projects group */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                  <p className="text-xs font-bold text-slate-800">Projects</p>
                  <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newRoleForm.permissions.viewProjects}
                        onChange={(e) => setNewRoleForm({ ...newRoleForm, permissions: { ...newRoleForm.permissions, viewProjects: e.target.checked } })}
                        className="w-4 h-4 text-blue-600 rounded"
                      />
                      <span>View Projects</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newRoleForm.permissions.createProjects}
                        onChange={(e) => setNewRoleForm({ ...newRoleForm, permissions: { ...newRoleForm.permissions, createProjects: e.target.checked } })}
                        className="w-4 h-4 text-blue-600 rounded"
                      />
                      <span>Create Projects</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newRoleForm.permissions.editProjects}
                        onChange={(e) => setNewRoleForm({ ...newRoleForm, permissions: { ...newRoleForm.permissions, editProjects: e.target.checked } })}
                        className="w-4 h-4 text-blue-600 rounded"
                      />
                      <span>Edit Projects</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddRoleModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-all shadow-xs"
                >
                  Create Role
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7FAFF] flex items-center justify-center text-xs text-slate-400">
          Loading Settings...
        </div>
      }
    >
      <SettingsPageContent />
    </Suspense>
  );
}
