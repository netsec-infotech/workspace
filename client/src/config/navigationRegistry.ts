'use client';

import type React from 'react';
import {
  LayoutGrid,
  Layers,
  Users,
  FolderKanban,
  CreditCard,
  UserCheck,
  Users2,
  Calendar,
  BarChart3,
  Settings,
  Receipt,
  TrendingDown,
  Clock,
  TrendingUp,
  UserPlus,
  FileText,
  ShieldCheck,
  Shield,
  MessageSquare,
  CheckSquare,
  CheckCircle2,
  Repeat,
  Sliders,
  Building2,
  Headphones,
  Sparkles,
  GitBranch,
  Bell,
} from 'lucide-react';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'assign'
  | 'approve'
  | 'export';

export const ALL_PERMISSION_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'delete',
  'assign',
  'approve',
  'export',
];

export interface RegistrySubItem {
  /** Unique permission identifier/key (must be globally unique across the entire registry) */
  permissionKey: string;
  name: string;
  desc: string;
  href: string;
  icon: React.ElementType;
  /** Only applicable actions are shown in Role & Permissions */
  actions: PermissionAction[];
}

export interface RegistryModule {
  /** Unique module group ID */
  id: string;
  name: string;
  desc: string;
  icon: React.ElementType;
  /** Present only for single-link top-level sidebar items */
  href?: string;
  /** Present only for single-link top-level sidebar items */
  permissionKey?: string;
  /** Applicable actions for single-link top-level items */
  actions?: PermissionAction[];
  /** Sub-sidebar items (each has its own unique permissionKey) */
  subItems?: RegistrySubItem[];
}

const VIEW_ONLY: PermissionAction[] = ['view'];
const VIEW_EXPORT: PermissionAction[] = ['view', 'export'];
const CRUD: PermissionAction[] = ['view', 'create', 'edit', 'delete'];
const CRUD_EXPORT: PermissionAction[] = ['view', 'create', 'edit', 'delete', 'export'];
const CRUD_ASSIGN: PermissionAction[] = ['view', 'create', 'edit', 'delete', 'assign'];
const CRUD_APPROVE: PermissionAction[] = ['view', 'create', 'edit', 'delete', 'approve', 'export'];
const FULL_WORKFLOW: PermissionAction[] = ['view', 'create', 'edit', 'delete', 'assign', 'approve', 'export'];
const SETTINGS_ACTIONS: PermissionAction[] = ['view', 'edit'];

/**
 * SINGLE SOURCE OF TRUTH for:
 * 1. Sidebar & Sub-sidebar navigation
 * 2. Team -> Roles & Permissions module hierarchy
 *
 * Adding a module or sub-item here automatically adds it to both Sidebar and Role & Permissions.
 * Removing one removes it from both. Every permissionKey is strictly unique.
 */
export const NAVIGATION_REGISTRY: RegistryModule[] = [
  {
    id: 'dashboard',
    name: 'Dashboard',
    desc: 'Executive KPIs, activity counters & system overview',
    icon: LayoutGrid,
    href: '/',
    permissionKey: 'dashboard',
    actions: VIEW_EXPORT,
  },
  {
    id: 'services',
    name: 'Services',
    desc: 'IT and cybersecurity service catalog & offerings',
    icon: Layers,
    href: '/services',
    permissionKey: 'services',
    actions: CRUD_EXPORT,
  },
  {
    id: 'clients',
    name: 'Clients',
    desc: 'Enterprise accounts, organization profiles & contacts',
    icon: Building2,
    href: '/clients',
    permissionKey: 'clients',
    actions: CRUD_EXPORT,
  },
  {
    id: 'projects',
    name: 'Projects',
    desc: 'Cybersecurity projects, sprints & deliverables',
    icon: FolderKanban,
    href: '/projects',
    permissionKey: 'projects',
    actions: FULL_WORKFLOW,
  },
  {
    id: 'tasks_module',
    name: 'Tasks',
    desc: 'Unified task management, Kanban board, calendar, timeline & settings',
    icon: CheckSquare,
    subItems: [
      { permissionKey: 'tasks_overview', name: 'Task Overview', desc: 'Executive task overview & metrics', href: '/tasks?view=overview', icon: LayoutGrid, actions: VIEW_EXPORT },
      { permissionKey: 'my_tasks', name: 'My Tasks', desc: 'Personal assigned task queue and progress updates', href: '/tasks?scope=mine&view=list', icon: CheckCircle2, actions: ['view', 'edit'] },
      { permissionKey: 'tasks', name: 'All Tasks', desc: 'View, create, assign, approve and manage all workspace tasks', href: '/tasks?scope=all&view=list', icon: CheckSquare, actions: FULL_WORKFLOW },
      { permissionKey: 'tasks_board', name: 'Board View', desc: 'Kanban board workflow and status transitions', href: '/tasks?view=board', icon: FolderKanban, actions: ['view', 'create', 'edit', 'assign'] },
      { permissionKey: 'tasks_calendar', name: 'Calendar View', desc: 'Task schedule on calendar grid', href: '/tasks?view=calendar', icon: Calendar, actions: VIEW_ONLY },
      { permissionKey: 'tasks_timeline', name: 'Timeline / Gantt', desc: 'Project and task timeline planning', href: '/tasks?view=timeline', icon: Clock, actions: ['view', 'edit'] },
      { permissionKey: 'tasks_workload', name: 'Workload View', desc: 'Team capacity and assignment balancing', href: '/tasks?view=workload', icon: Users2, actions: ['view', 'assign'] },
      { permissionKey: 'tasks_backlog', name: 'Backlog', desc: 'Queued and unscheduled backlog items', href: '/tasks?view=backlog', icon: Layers, actions: CRUD_ASSIGN },
      { permissionKey: 'tasks_recurring', name: 'Recurring Tasks', desc: 'Scheduled repeating operational tasks', href: '/tasks?view=recurring', icon: Repeat, actions: CRUD },
      { permissionKey: 'task_templates', name: 'Task Templates', desc: 'Reusable task checklists and blueprints', href: '/tasks?view=templates', icon: FileText, actions: CRUD },
      { permissionKey: 'task_reports', name: 'Task Reports', desc: 'Completion rates, workload and time analytics', href: '/tasks?view=reports', icon: BarChart3, actions: VIEW_EXPORT },
      { permissionKey: 'task_settings', name: 'Task Settings', desc: 'Statuses, labels, custom fields & workflows', href: '/tasks?view=settings', icon: Sliders, actions: SETTINGS_ACTIONS },
    ],
  },
  {
    id: 'crm_module',
    name: 'CRM & Leads',
    desc: 'Sales pipeline, leads, companies, contacts, AI tools & automations',
    icon: TrendingUp,
    subItems: [
      { permissionKey: 'crm_dashboard', name: 'CRM Dashboard', desc: 'Sales KPIs, pipeline funnel and conversion metrics', href: '/crm', icon: LayoutGrid, actions: VIEW_EXPORT },
      { permissionKey: 'crm_pipeline', name: 'Lead Pipeline', desc: 'Manage deals across sales stages', href: '/crm/pipeline', icon: FolderKanban, actions: ['view', 'create', 'edit', 'assign'] },
      { permissionKey: 'crm_leads', name: 'Lead Database', desc: 'View, edit, assign and export sales leads', href: '/crm/leads', icon: Users, actions: CRUD_EXPORT.concat(['assign']) },
      { permissionKey: 'crm_leads_new', name: 'Add New Lead', desc: 'Create new CRM lead entries', href: '/crm/leads/new', icon: UserPlus, actions: ['view', 'create'] },
      { permissionKey: 'crm_scraper', name: 'AI Lead Scraper', desc: 'Run lead enrichment scraper workflows', href: '/crm/scraper', icon: ShieldCheck, actions: ['view', 'create', 'export'] },
      { permissionKey: 'crm_companies', name: 'Companies', desc: 'Enterprise account directory', href: '/crm/companies', icon: Layers, actions: CRUD_EXPORT },
      { permissionKey: 'crm_contacts', name: 'Contacts', desc: 'Decision-maker contact directory', href: '/crm/contacts', icon: UserCheck, actions: CRUD_EXPORT },
      { permissionKey: 'crm_ai_leads', name: 'AI Lead Engine', desc: 'AI-scored and enriched lead pipeline', href: '/crm/ai-leads', icon: Sparkles, actions: ['view', 'create', 'assign'] },
      { permissionKey: 'crm_assistant', name: 'AI Sales Assistant', desc: 'Natural-language CRM intelligence workspace', href: '/crm/assistant', icon: MessageSquare, actions: VIEW_ONLY },
      { permissionKey: 'crm_meetings', name: 'Meetings', desc: 'Discovery calls and demo scheduling', href: '/crm/meetings', icon: Calendar, actions: CRUD },
      { permissionKey: 'crm_quotations', name: 'CRM Quotations', desc: 'Sales proposals and quotation approvals', href: '/crm/quotations', icon: Receipt, actions: CRUD_APPROVE },
      { permissionKey: 'crm_automations', name: 'Automations', desc: 'Trigger-condition-action automation rules', href: '/crm/automations', icon: GitBranch, actions: CRUD },
      { permissionKey: 'crm_team', name: 'Sales Team & Targets', desc: 'Leaderboard and revenue targets', href: '/crm/team', icon: Users2, actions: ['view', 'edit', 'assign'] },
      { permissionKey: 'crm_reports', name: 'Sales Reports', desc: 'Sales performance and conversion reports', href: '/crm/reports', icon: BarChart3, actions: VIEW_EXPORT },
      { permissionKey: 'crm_settings', name: 'CRM Settings', desc: 'Scoring weights and CRM configuration', href: '/crm/settings', icon: Sliders, actions: SETTINGS_ACTIONS },
    ],
  },
  {
    id: 'omnichannel_module',
    name: 'Omnichannel',
    desc: 'Unified inbox across WhatsApp, Meta, Email & Live Chat',
    icon: MessageSquare,
    subItems: [
      { permissionKey: 'omnichannel_inbox', name: 'Unified Inbox', desc: 'Reply, tag, assign and convert conversations', href: '/omnichannel', icon: Bell, actions: ['view', 'create', 'edit', 'assign'] },
      { permissionKey: 'omnichannel_channels', name: 'Channel Connections', desc: 'Manage connected messaging channels', href: '/omnichannel/channels', icon: Layers, actions: SETTINGS_ACTIONS },
      { permissionKey: 'omnichannel_templates', name: 'Message Templates', desc: 'Create and manage approved reply templates', href: '/omnichannel/templates', icon: FileText, actions: CRUD },
    ],
  },
  {
    id: 'itsm_module',
    name: 'Service Desk',
    desc: 'Ticketing portal, incidents, SLA policies, IT assets & knowledge base',
    icon: Shield,
    subItems: [
      { permissionKey: 'itsm_dashboard', name: 'Ticketing Dashboard', desc: 'Service desk KPIs and ticket volume overview', href: '/itsm', icon: LayoutGrid, actions: VIEW_EXPORT },
      { permissionKey: 'tickets', name: 'All Tickets', desc: 'View, create, edit, assign and resolve tickets', href: '/itsm/tickets', icon: CheckSquare, actions: FULL_WORKFLOW },
      { permissionKey: 'itsm_unassigned', name: 'Unassigned Queue', desc: 'Triage and assign incoming tickets', href: '/itsm/unassigned', icon: Clock, actions: ['view', 'assign'] },
      { permissionKey: 'itsm_incidents', name: 'Incidents', desc: 'High-priority incident tracking and escalation', href: '/itsm/incidents', icon: ShieldCheck, actions: CRUD_ASSIGN },
      { permissionKey: 'itsm_sla', name: 'SLA Management', desc: 'Response and resolution time targets', href: '/itsm/sla', icon: Sliders, actions: CRUD },
      { permissionKey: 'itsm_assets', name: 'IT Assets', desc: 'Servers, firewalls, switches & infrastructure', href: '/itsm/assets', icon: Layers, actions: CRUD_EXPORT },
      { permissionKey: 'itsm_kb', name: 'Knowledge Base', desc: 'Troubleshooting SOPs and runbooks', href: '/itsm/knowledge-base', icon: FileText, actions: CRUD },
      { permissionKey: 'itsm_portal', name: 'Customer Portal', desc: 'Self-service support request portal', href: '/itsm/portal', icon: Headphones, actions: ['view', 'create'] },
      { permissionKey: 'itsm_reports', name: 'Service Reports', desc: 'SLA compliance and support analytics', href: '/itsm/reports', icon: BarChart3, actions: VIEW_EXPORT },
    ],
  },
  {
    id: 'finance_module',
    name: 'Finance',
    desc: 'Invoices, quotations, expenses, payments & financial reports',
    icon: CreditCard,
    subItems: [
      { permissionKey: 'invoices', name: 'Invoice & Quotation', desc: 'Quotes, proformas, credit notes and tax invoices', href: '/invoices', icon: Receipt, actions: CRUD_APPROVE },
      { permissionKey: 'expenses', name: 'Expenses Management', desc: 'Operational costs and reimbursement approvals', href: '/finance/expenses', icon: TrendingDown, actions: CRUD_APPROVE },
      { permissionKey: 'payments', name: 'Payment Records', desc: 'Client settlements, reconciliations and receipts', href: '/payments', icon: CreditCard, actions: CRUD_EXPORT },
      { permissionKey: 'reports', name: 'Finance Reports', desc: 'P&L statements, GST tax reports and summaries', href: '/finance/reports', icon: BarChart3, actions: VIEW_EXPORT },
    ],
  },
  {
    id: 'organization',
    name: 'Organization',
    desc: 'Employee tree, department hierarchy, directory, announcements, policies, birthdays & new hires',
    icon: Building2,
    subItems: [
      { permissionKey: 'org_announcements', name: 'Announcements', desc: 'Company-wide updates and notices', href: '/organization?tab=announcements', icon: Bell, actions: CRUD },
      { permissionKey: 'org_policies', name: 'Policies', desc: 'Company handbook and policy acknowledgements', href: '/organization?tab=policies', icon: ShieldCheck, actions: CRUD },
      { permissionKey: 'org_employee_tree', name: 'Employee Tree', desc: 'Interactive employee reporting hierarchy', href: '/organization?tab=employee-tree', icon: GitBranch, actions: VIEW_ONLY },
      { permissionKey: 'org_department_tree', name: 'Department Tree', desc: 'Expandable organization to department hierarchy', href: '/organization?tab=department-tree', icon: FolderKanban, actions: VIEW_ONLY },
      { permissionKey: 'org_department_directory', name: 'Department Directory', desc: 'Department summary cards and member directory', href: '/organization?tab=department-directory', icon: Building2, actions: VIEW_ONLY },
      { permissionKey: 'org_birthday_folks', name: 'Birthday Folks', desc: 'Upcoming and monthly employee birthdays', href: '/organization?tab=birthday-folks', icon: Calendar, actions: VIEW_ONLY },
      { permissionKey: 'org_new_hires', name: 'New Hires', desc: 'Recently joined employees across departments', href: '/organization?tab=new-hires', icon: UserPlus, actions: VIEW_ONLY },
    ],
  },
  {
    id: 'hrms_module',
    name: 'HRMS',
    desc: 'Human Resource Management, attendance, leaves & payroll',
    icon: UserCheck,
    subItems: [
      { permissionKey: 'hrms', name: 'Overview', desc: 'HRMS statistics and workforce breakdown', href: '/hrms', icon: LayoutGrid, actions: VIEW_ONLY },
      { permissionKey: 'employees', name: 'Employees', desc: 'Staff personnel records, designations and profiles', href: '/hrms/employees', icon: Users, actions: CRUD_EXPORT },
      { permissionKey: 'attendance', name: 'Attendance', desc: 'Daily punches, shifts, overtime & late marks', href: '/hrms/attendance', icon: Clock, actions: CRUD_APPROVE },
      { permissionKey: 'leave', name: 'Leave Management', desc: 'Leave quotas, applications and approvals', href: '/hrms/leave', icon: Calendar, actions: CRUD_APPROVE },
      { permissionKey: 'payroll', name: 'Payroll', desc: 'Monthly salary sheets, deductions and payslips', href: '/hrms/payroll', icon: CreditCard, actions: CRUD_APPROVE },
      { permissionKey: 'performance', name: 'Performance', desc: 'Appraisals, ratings and goal tracking', href: '/hrms/performance', icon: TrendingUp, actions: CRUD_EXPORT },
      { permissionKey: 'recruitment', name: 'Recruitment', desc: 'Open vacancies, applicants and interviews', href: '/hrms/recruitment', icon: UserPlus, actions: CRUD_ASSIGN },
      { permissionKey: 'documents', name: 'Documents', desc: 'Offer letters, certificates, NDAs and HR files', href: '/hrms/documents', icon: FileText, actions: CRUD_EXPORT },
      { permissionKey: 'policies', name: 'Policies', desc: 'Employee handbook and company policies', href: '/hrms/policies', icon: ShieldCheck, actions: CRUD },
    ],
  },
  {
    id: 'team_module',
    name: 'Team',
    desc: 'User management, role permissions, teams & internal chat',
    icon: Users2,
    subItems: [
      { permissionKey: 'team_users', name: 'Users', desc: 'View, create, edit and deactivate user accounts', href: '/team', icon: Users, actions: CRUD_EXPORT },
      { permissionKey: 'users_roles', name: 'Role & Permission', desc: 'Manage roles, permissions, status and deletions', href: '/team?tab=roles', icon: Shield, actions: CRUD },
      { permissionKey: 'team_create', name: 'Create Team', desc: 'Configure engineering squads and team leads', href: '/team/create', icon: UserPlus, actions: ['view', 'create', 'assign'] },
      { permissionKey: 'team_view', name: 'Team View', desc: 'Department hierarchy and org chart', href: '/team/view', icon: Users2, actions: VIEW_ONLY },
      { permissionKey: 'team_chat', name: 'Team Chat', desc: 'Internal messaging channels and conversations', href: '/team/chat', icon: MessageSquare, actions: ['view', 'create', 'edit', 'delete'] },
    ],
  },
  {
    id: 'calendar',
    name: 'Calendar',
    desc: 'Company calendar, team meetings, holidays & events',
    icon: Calendar,
    href: '/calendar',
    permissionKey: 'calendar',
    actions: CRUD,
  },
  {
    id: 'reports_analytics',
    name: 'Reports',
    desc: 'System audits, compliance & exportable analytics',
    icon: BarChart3,
    href: '/reports',
    permissionKey: 'reports_analytics',
    actions: VIEW_EXPORT,
  },
  {
    id: 'settings_module',
    name: 'Settings',
    desc: 'Corporate profile, invoices, tax, notifications & integrations',
    icon: Settings,
    subItems: [
      { permissionKey: 'settings_general', name: 'General Settings', desc: 'Timezone, language, theme and date formats', href: '/settings?tab=general', icon: Settings, actions: SETTINGS_ACTIONS },
      { permissionKey: 'settings_company', name: 'Company Profile', desc: 'Corporate identity, GSTIN, PAN, addresses and logo', href: '/settings?tab=company', icon: ShieldCheck, actions: SETTINGS_ACTIONS },
      { permissionKey: 'settings_invoices', name: 'Invoice Settings', desc: 'Invoice prefix, numbering format and terms', href: '/settings?tab=invoices', icon: FileText, actions: SETTINGS_ACTIONS },
      { permissionKey: 'settings_tax', name: 'Tax Configuration', desc: 'GST rates, HSN/SAC codes and tax rules', href: '/invoices/configure-tax', icon: Sliders, actions: SETTINGS_ACTIONS },
      { permissionKey: 'settings_notifications', name: 'Notification', desc: 'Email, SMS and in-app alert rules', href: '/settings?tab=notifications', icon: Bell, actions: SETTINGS_ACTIONS },
      { permissionKey: 'settings_integrations', name: 'Integrations', desc: 'External APIs, webhooks and connected apps', href: '/settings?tab=integrations', icon: CheckSquare, actions: SETTINGS_ACTIONS },
    ],
  },
];

export interface DerivedPermissionGroup {
  id: string;
  name: string;
  desc: string;
  icon: React.ElementType;
  subModules: Array<{
    id: string;
    name: string;
    desc: string;
    icon: React.ElementType;
    actions: PermissionAction[];
  }>;
}

/**
 * Automatically derives the Role & Permissions hierarchy from NAVIGATION_REGISTRY.
 * Zero separate hardcoded permission lists. Zero duplicates.
 */
export function getPermissionHierarchy(): DerivedPermissionGroup[] {
  const seenKeys = new Set<string>();
  return NAVIGATION_REGISTRY.map((mod) => {
    const subModules: DerivedPermissionGroup['subModules'] = [];
    if (mod.subItems && mod.subItems.length > 0) {
      for (const sub of mod.subItems) {
        if (seenKeys.has(sub.permissionKey)) continue;
        seenKeys.add(sub.permissionKey);
        subModules.push({
          id: sub.permissionKey,
          name: sub.name,
          desc: sub.desc,
          icon: sub.icon,
          actions: sub.actions,
        });
      }
    } else if (mod.permissionKey && !seenKeys.has(mod.permissionKey)) {
      seenKeys.add(mod.permissionKey);
      subModules.push({
        id: mod.permissionKey,
        name: mod.name,
        desc: mod.desc,
        icon: mod.icon,
        actions: mod.actions || CRUD_EXPORT,
      });
    }
    return {
      id: mod.id,
      name: mod.name,
      desc: mod.desc,
      icon: mod.icon,
      subModules,
    };
  }).filter((g) => g.subModules.length > 0);
}
