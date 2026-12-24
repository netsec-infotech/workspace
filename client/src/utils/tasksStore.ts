'use client';

export interface Assignee {
  id: string;
  name: string;
  avatar: string;
  role?: string;
  department?: string;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  project: string;
  priority: 'High' | 'Medium' | 'Low' | 'Urgent';
  dueDate: string;
  dueTime?: string;
  startDate?: string;
  startTime?: string;
  status: 'In Progress' | 'Completed' | 'Overdue' | 'Pending' | 'Not Started' | 'On Hold';
  progress: number;
  department?: string;
  taskType?: string;
  assignees: Assignee[];
  tags: string[];
  attachments?: string[];
  notifyAssignee?: boolean;
}

export const TEAM_MEMBERS: Assignee[] = [
  {
    id: 'mem-1',
    name: 'Neha Sharma',
    avatar: '',
    role: 'Senior Security Analyst',
    department: 'Cybersecurity',
  },
  {
    id: 'mem-2',
    name: 'Rahul Patel',
    avatar: '',
    role: 'Full Stack Developer',
    department: 'Engineering',
  },
  {
    id: 'mem-3',
    name: 'Priya Patel',
    avatar: '',
    role: 'Security Engineer',
    department: 'Cybersecurity',
  },
  {
    id: 'mem-4',
    name: 'Amit Joshi',
    avatar: '',
    role: 'Cloud Architect',
    department: 'Infrastructure',
  },
  {
    id: 'mem-5',
    name: 'Sneha Shah',
    avatar: '',
    role: 'UI/UX Designer',
    department: 'Design / UI',
  },
  {
    id: 'mem-6',
    name: 'Himanshu Chavda',
    avatar: '',
    role: 'Lead Administrator',
    department: 'Management',
  },
];

export const INITIAL_TASKS: TaskItem[] = [
  {
    id: 'task-1',
    title: 'Dashboard UI review',
    description: 'Review and provide feedback on new dashboard components and layout responsiveness.',
    project: 'Internal Portal',
    priority: 'High',
    dueDate: 'Oct 29, 2026',
    dueTime: '06:00 PM',
    startDate: '16 May 2024',
    startTime: '10:00 AM',
    status: 'In Progress',
    progress: 60,
    department: 'Design / UI',
    taskType: 'UI/UX Design',
    assignees: [TEAM_MEMBERS[0], TEAM_MEMBERS[1]],
    tags: ['UI/UX', 'Development'],
    attachments: ['Dashboard_wireframe_v2.fig', 'UI_Specs.pdf'],
    notifyAssignee: true,
  },
  {
    id: 'task-2',
    title: 'API integration',
    description: 'Integrate payment gateway API with webhook validation and audit logging.',
    project: 'Client Portal',
    priority: 'Medium',
    dueDate: 'Oct 31, 2026',
    dueTime: '05:00 PM',
    startDate: '17 May 2024',
    startTime: '09:30 AM',
    status: 'In Progress',
    progress: 70,
    department: 'Engineering',
    taskType: 'Development',
    assignees: [TEAM_MEMBERS[1]],
    tags: ['API', 'Development'],
    attachments: ['Payment_Gateway_API_v1.json'],
    notifyAssignee: true,
  },
  {
    id: 'task-3',
    title: 'Fix login issue',
    description: 'Resolve the login error on production authentication cluster and session timeouts.',
    project: 'E-commerce',
    priority: 'High',
    dueDate: 'Oct 28, 2026',
    dueTime: '02:00 PM',
    startDate: '15 May 2024',
    startTime: '08:00 AM',
    status: 'Overdue',
    progress: 90,
    department: 'Cybersecurity',
    taskType: 'Bug Fix',
    assignees: [TEAM_MEMBERS[3]],
    tags: ['Security', 'Production'],
    attachments: ['Auth_Server_Error_Logs.log'],
    notifyAssignee: true,
  },
  {
    id: 'task-4',
    title: 'Create report module',
    description: 'Develop employee report section with tabular exports and date filters.',
    project: 'HRMS',
    priority: 'Medium',
    dueDate: 'Nov 02, 2026',
    dueTime: '06:00 PM',
    startDate: '18 May 2024',
    startTime: '11:00 AM',
    status: 'In Progress',
    progress: 30,
    department: 'Engineering',
    taskType: 'Development',
    assignees: [TEAM_MEMBERS[2]],
    tags: ['HRMS', 'Reporting'],
    notifyAssignee: false,
  },
  {
    id: 'task-5',
    title: 'Update server documentation',
    description: 'Update server configuration docs, runbooks, and disaster recovery procedures.',
    project: 'Infrastructure',
    priority: 'Low',
    dueDate: 'Nov 05, 2026',
    dueTime: '04:00 PM',
    startDate: '19 May 2024',
    startTime: '02:00 PM',
    status: 'Completed',
    progress: 100,
    department: 'Infrastructure',
    taskType: 'Documentation',
    assignees: [TEAM_MEMBERS[3]],
    tags: ['Docs', 'Infra'],
    notifyAssignee: true,
  },
  {
    id: 'task-6',
    title: 'Client meeting preparation',
    description: 'Prepare presentation and documents for upcoming cybersecurity client kickoff.',
    project: 'Client Project',
    priority: 'High',
    dueDate: 'Oct 27, 2026',
    dueTime: '11:00 AM',
    startDate: '14 May 2024',
    startTime: '09:00 AM',
    status: 'Completed',
    progress: 100,
    department: 'Management',
    taskType: 'Security Review',
    assignees: [TEAM_MEMBERS[5], TEAM_MEMBERS[0]],
    tags: ['Client', 'Kickoff'],
    notifyAssignee: true,
  },
  {
    id: 'task-7',
    title: 'SEO optimization',
    description: 'Optimize website SEO, meta tags, and OpenGraph tags for search engines.',
    project: 'Marketing',
    priority: 'Low',
    dueDate: 'Nov 10, 2026',
    dueTime: '06:00 PM',
    startDate: '20 May 2024',
    startTime: '10:00 AM',
    status: 'In Progress',
    progress: 40,
    department: 'Marketing',
    taskType: 'Development',
    assignees: [TEAM_MEMBERS[4]],
    tags: ['SEO', 'Marketing'],
    notifyAssignee: false,
  },
  {
    id: 'task-8',
    title: 'Monthly backup',
    description: 'Take full backup of production server, DB snapshots, and verify restore point.',
    project: 'Infrastructure',
    priority: 'Medium',
    dueDate: 'Nov 12, 2026',
    dueTime: '11:59 PM',
    startDate: '21 May 2024',
    startTime: '11:00 PM',
    status: 'On Hold',
    progress: 20,
    department: 'Infrastructure',
    taskType: 'Maintenance',
    assignees: [TEAM_MEMBERS[3]],
    tags: ['Backup', 'DevOps'],
    notifyAssignee: true,
  },
  {
    id: 'task-9',
    title: 'Cloud security audit',
    description: 'Review IAM policies, least privilege roles, and VPC peering configurations.',
    project: 'Infrastructure',
    priority: 'High',
    dueDate: 'Nov 15, 2026',
    dueTime: '05:00 PM',
    startDate: '22 May 2024',
    startTime: '10:00 AM',
    status: 'In Progress',
    progress: 55,
    department: 'Cybersecurity',
    taskType: 'Security Review',
    assignees: [TEAM_MEMBERS[0]],
    tags: ['Security', 'Cloud'],
    notifyAssignee: true,
  },
  {
    id: 'task-10',
    title: 'Quarterly pen-test report',
    description: 'Finalize remediation report and risk matrix for executive leadership review.',
    project: 'Internal Portal',
    priority: 'High',
    dueDate: 'Oct 25, 2026',
    dueTime: '04:30 PM',
    startDate: '12 May 2024',
    startTime: '09:00 AM',
    status: 'Completed',
    progress: 100,
    department: 'Cybersecurity',
    taskType: 'Security Review',
    assignees: [TEAM_MEMBERS[5]],
    tags: ['Audit', 'Security'],
    notifyAssignee: true,
  },
  {
    id: 'task-11',
    title: 'Customer onboarding docs',
    description: 'Draft step-by-step onboarding guide and configuration templates for new clients.',
    project: 'Client Project',
    priority: 'Medium',
    dueDate: 'Oct 26, 2026',
    dueTime: '03:00 PM',
    startDate: '13 May 2024',
    startTime: '01:00 PM',
    status: 'Completed',
    progress: 100,
    department: 'Management',
    taskType: 'Documentation',
    assignees: [TEAM_MEMBERS[2]],
    tags: ['Docs', 'Client'],
    notifyAssignee: false,
  },
  {
    id: 'task-12',
    title: 'SSL certificate renewal',
    description: 'Deploy renewed TLS 1.3 certificates to reverse proxies and CDN nodes.',
    project: 'Infrastructure',
    priority: 'High',
    dueDate: 'Oct 24, 2026',
    dueTime: '06:00 PM',
    startDate: '11 May 2024',
    startTime: '10:00 AM',
    status: 'Overdue',
    progress: 85,
    department: 'Infrastructure',
    taskType: 'Maintenance',
    assignees: [TEAM_MEMBERS[3]],
    tags: ['SSL', 'Infra'],
    notifyAssignee: true,
  },
];

const STORAGE_KEY = 'netsec_team_tasks';

export function getStoredTasks(): TaskItem[] {
  if (typeof window === 'undefined') return INITIAL_TASKS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_TASKS));
      return INITIAL_TASKS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_TASKS));
      return INITIAL_TASKS;
    }
    return parsed;
  } catch (e) {
    console.error('Error reading tasks from storage:', e);
    return INITIAL_TASKS;
  }
}

export function saveTasks(tasks: TaskItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (e) {
    console.error('Error saving tasks to storage:', e);
  }
}

export function addTask(newTask: Omit<TaskItem, 'id'>): TaskItem {
  const tasks = getStoredTasks();
  const created: TaskItem = {
    ...newTask,
    id: `task-${Date.now()}`,
  };
  const updated = [created, ...tasks];
  saveTasks(updated);
  return created;
}
