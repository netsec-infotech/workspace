export interface WidgetCatalogItem {
  id: string;
  title: string;
  type: string;
  module: string;
  roles: string[];
}

export interface DashboardConfig {
  roleKey: string;
  roleLabel: string;
  defaultRange: string;
  orderedIds: string[];
  hiddenIds: string[];
  hasCustomPrefs: boolean;
  permittedWidgets: WidgetCatalogItem[];
  roleConfig: {
    widget_order: string[];
    hidden_widgets: string[];
    default_range: string;
  };
}

export interface DashboardPayload {
  user: {
    id: number;
    name: string;
    email?: string;
    role: string;
    department?: string | null;
    avatar_img?: string | null;
    designation?: string;
  };
  roleKey: string;
  roleLabel: string;
  range: string;
  config: DashboardConfig;
  widgets: {
    myTasks?: {
      total: number;
      todo: number;
      inProgress: number;
      inReview: number;
      rejected: number;
      completed: number;
      overdue: number;
      completionPct: number;
      statusChart: Array<{ name: string; value: number; color: string }>;
      progressBars: Array<{ label: string; done: number; total: number; pct: number }>;
      recent: any[];
      deadlines: any[];
    };
    team?: {
      totalTasks: number;
      completed: number;
      pending: number;
      overdue: number;
      inReviewCount: number;
      pendingReviews: any[];
      workloadChart: Array<{ name: string; active: number; completed: number; total: number }>;
      statusChart: Array<{ name: string; value: number; color: string }>;
    };
    projects?: {
      total: number;
      active: number;
      completed: number;
      delayed: number;
      list: any[];
    };
    hr?: {
      totalEmployees: number;
      activeEmployees: number;
      inactiveEmployees: number;
      departmentsCount: number;
      pendingLeaves: number;
      departmentChart: Array<{ name: string; count: number }>;
      recentHires: any[];
    };
    finance?: {
      totalRevenue: number;
      totalExpenses: number;
      netProfit: number;
      pendingPayments: number;
      outstandingInvoices: number;
      comparisonChart: Array<{ name: string; amount: number }>;
      invoiceStatusChart: Array<{ name: string; value: number; color: string }>;
      recentInvoices: any[];
    };
    sales?: {
      totalLeads: number;
      activeDeals: number;
      converted: number;
      pipelineValue: number;
      statusChart: Array<{ name: string; count: number }>;
      recentLeads: any[];
    };
    announcements?: any[];
    notifications?: any[];
    activities?: Array<{ id: number; actor: string; description: string; time: string }>;
    quickActions?: Array<{ label: string; href: string; icon: string }>;
  };
}
