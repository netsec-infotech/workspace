export interface OrgTag {
  text: string;
  color: string;
}

export interface OrgEmployeeNode {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  designation: string;
  department: string;
  workType: string;
  joiningDate: string;
  experience?: string;
  status: string;
  role?: string;
  accessLevel?: string;
  tags: OrgTag[];
  avatarImg?: string | null;
  avatarInitials: string;
  avatarBg: string;
  reportingManager: string;
  resolvedManagerId?: string | null;
  resolvedManagerName?: string | null;
  directReportsCount: number;
  totalReportsCount: number;
  directReportIds: string[];
  location: string;
  employmentType?: string;
  isVirtualRoot?: boolean;
  source?: string;
  // Admin-only optional fields
  phone?: string;
  alternatePhone?: string;
  dob?: string;
  gender?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  monthlySalary?: string;
  annualCtc?: string;
  performanceScore?: number | null;
  performanceRating?: string;
}

export interface OrgTreeResponse {
  nodes: OrgEmployeeNode[];
  rootIds: string[];
  meta: {
    totalEmployees: number;
    totalNodes: number;
    activeCount: number;
    inactiveCount: number;
    departmentsCount: number;
    managersCount: number;
    hasVirtualRoot: boolean;
    cycleBrokenLinks: Array<{
      employeeId?: string;
      employeeName?: string;
      detachedFrom?: string | null;
    }>;
    includeInactive: boolean;
    includeSensitive: boolean;
  };
  facets: {
    departments: string[];
    designations: string[];
    managers: Array<{ id: string; name: string; employeeId: string }>;
  };
}

export interface OrgDepartment {
  id: string;
  name: string;
  head: OrgEmployeeNode | null;
  memberCount: number;
  activeCount: number;
  inactiveCount: number;
  designations: Array<{ title: string; count: number }>;
  members: OrgEmployeeNode[];
}

export interface OrgDepartmentsResponse {
  totalDepartments: number;
  totalEmployees: number;
  departments: OrgDepartment[];
}

export interface OrgBirthdayEntry extends OrgEmployeeNode {
  birthMonth: number;
  birthDay: number;
  birthMonthLabel: string;
  displayDate: string;
  daysUntil: number;
  isToday: boolean;
  isThisMonth: boolean;
}

export interface OrgBirthdaysResponse {
  todayCount: number;
  thisMonthCount: number;
  totalCount: number;
  currentMonth: number;
  birthdays: OrgBirthdayEntry[];
}

export interface OrgNewHireEntry extends OrgEmployeeNode {
  joinedTimestamp: number;
  formattedJoiningDate: string;
  daysSinceJoining: number | null;
  isLast30Days: boolean;
  isLast90Days: boolean;
}

export interface OrgNewHiresResponse {
  last30DaysCount: number;
  last90DaysCount: number;
  totalCount: number;
  hires: OrgNewHireEntry[];
}

export interface OrgAnnouncement {
  id: number;
  title: string;
  content: string;
  category: string;
  priority: string;
  is_pinned: boolean;
  created_by_id?: number | null;
  created_by_name?: string | null;
  created_by_role?: string | null;
  expires_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface OrgPolicy {
  id: number;
  title: string;
  category: string;
  version: string;
  content: string;
  status: string;
  effective_date?: string | null;
  requires_acknowledgement?: boolean;
  created_by?: string | null;
  created_at: string;
  acknowledged_by_me?: boolean;
  acknowledgement_count?: number;
}
