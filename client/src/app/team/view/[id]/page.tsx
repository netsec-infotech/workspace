'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Header from '@/components/Header';
import {
  ArrowLeft,
  Users,
  UserCheck,
  UserX,
  Shield,
  Edit2,
  Trash2,
  Eye,
  Plus,
  Mail,
  Phone,
  Calendar,
  Building,
  CheckCircle2,
  Clock,
  MessageSquare,
  Briefcase,
  Layers,
  Folder,
  Search,
  ExternalLink,
  Tag,
  Sparkles,
  ChevronRight,
  ChevronDown,
  Activity,
  Globe,
  Lock,
  UserPlus,
  Users2,
} from 'lucide-react';

interface TeamMember {
  id: number;
  name: string;
  email: string;
  phone: string;
  designation: string;
  role: string;
  department: string;
  status: 'Active' | 'Inactive';
  initials: string;
  bg: string;
  avatar_img?: string;
}

interface TeamDetail {
  id: string;
  name: string;
  code: string;
  color: string;
  department: string;
  status: 'Active' | 'Inactive';
  description: string;
  lead: {
    name: string;
    title: string;
    email: string;
    phone: string;
    location: string;
    initials: string;
    bg: string;
    avatar_img?: string;
  };
  tags: string[];
  projectAccess: string;
  visibility: string;
  createdDate: string;
  members: TeamMember[];
  projects: {
    id: string;
    name: string;
    client: string;
    progress: number;
    status: 'In Progress' | 'Completed' | 'Review';
    dueDate: string;
  }[];
  recentActivities: {
    id: string;
    user: string;
    action: string;
    time: string;
  }[];
}

const teamsDatabase: Record<string, TeamDetail> = {
  '1': {
    id: '1',
    name: 'Development Team',
    code: 'DEV',
    color: 'blue',
    department: 'Development',
    status: 'Active',
    description:
      'Core software development team responsible for full-stack engineering, cloud architecture, system integrations, and portal maintenance.',
    lead: {
      name: 'Himanshu Chavda',
      title: 'Lead Fullstack Developer & Admin',
      email: 'himanshu@netsecinfotech.com',
      phone: '+91 98765 43210',
      location: 'Vadodara Office, India',
      initials: 'HC',
      bg: 'bg-blue-600',
      avatar_img: '',
    },
    tags: ['Backend', 'Frontend', 'React', 'NodeJS', 'PostgreSQL', 'Cloud'],
    projectAccess: 'All Projects',
    visibility: 'Visible to all relevant departments',
    createdDate: '15 Jan, 2024',
    members: [
      {
        id: 1,
        name: 'Himanshu Chavda',
        email: 'himanshu@netsecinfotech.com',
        phone: '+91 98765 43210',
        designation: 'Project Lead',
        role: 'Admin',
        department: 'Management',
        status: 'Active',
        initials: 'HC',
        bg: 'bg-blue-600',
        avatar_img: '',
      },
      {
        id: 2,
        name: 'Rahul Patel',
        email: 'rahul@netsecinfotech.com',
        phone: '+91 98765 43211',
        designation: 'Senior Frontend Developer',
        role: 'Developer',
        department: 'Development',
        status: 'Active',
        initials: 'RP',
        bg: 'bg-indigo-600',
      },
      {
        id: 4,
        name: 'Meet Joshi',
        email: 'meet@netsecinfotech.com',
        phone: '+91 98765 43212',
        designation: 'Backend Specialist',
        role: 'Developer',
        department: 'Development',
        status: 'Active',
        initials: 'MJ',
        bg: 'bg-emerald-600',
      },
      {
        id: 9,
        name: 'Vishal Kumar',
        email: 'vishal@netsecinfotech.com',
        phone: '+91 98765 43215',
        designation: 'QA & Test Engineer',
        role: 'Tester',
        department: 'Quality Assurance',
        status: 'Active',
        initials: 'VK',
        bg: 'bg-cyan-600',
      },
      {
        id: 11,
        name: 'Aarav Patel',
        email: 'aarav@netsecinfotech.com',
        phone: '+91 98765 43217',
        designation: 'Full Stack Engineer',
        role: 'Developer',
        department: 'Development',
        status: 'Active',
        initials: 'AP',
        bg: 'bg-purple-600',
      },
      {
        id: 12,
        name: 'Dev Patel',
        email: 'dev@netsecinfotech.com',
        phone: '+91 98765 43218',
        designation: 'Junior Developer',
        role: 'Developer',
        department: 'Development',
        status: 'Active',
        initials: 'DP',
        bg: 'bg-blue-500',
      },
    ],
    projects: [
      {
        id: 'PRJ-101',
        name: 'NetSec Security Management Suite',
        client: 'Reliance Industries',
        progress: 85,
        status: 'In Progress',
        dueDate: '25 Oct 2026',
      },
      {
        id: 'PRJ-102',
        name: 'Cloud Infrastructure & SOC Platform',
        client: 'Tata Consultancy Services',
        progress: 60,
        status: 'In Progress',
        dueDate: '15 Nov 2026',
      },
      {
        id: 'PRJ-103',
        name: 'Quotation & Invoice Automation API',
        client: 'Internal NetSec Corp',
        progress: 100,
        status: 'Completed',
        dueDate: '01 Oct 2026',
      },
      {
        id: 'PRJ-104',
        name: 'NextGen Client Portal UI Overhaul',
        client: 'Adani Group',
        progress: 45,
        status: 'In Progress',
        dueDate: '30 Nov 2026',
      },
    ],
    recentActivities: [
      {
        id: 'a1',
        user: 'Himanshu Chavda',
        action: 'Deployed sprint 24 updates to production server',
        time: 'Today, 10:45 AM',
      },
      {
        id: 'a2',
        user: 'Rahul Patel',
        action: 'Completed UI components for interactive Team View cards',
        time: 'Today, 09:30 AM',
      },
      {
        id: 'a3',
        user: 'Meet Joshi',
        action: 'Optimized PostgreSQL database connection pooling',
        time: 'Yesterday, 04:15 PM',
      },
    ],
  },
  '2': {
    id: '2',
    name: 'Design Team',
    code: 'DSN',
    color: 'purple',
    department: 'Design',
    status: 'Active',
    description:
      'UI/UX product design, interactive prototypes, user experience flow, and design system governance.',
    lead: {
      name: 'Karan Shah',
      title: 'Design Lead',
      email: 'karan@netsecinfotech.com',
      phone: '+91 98765 43213',
      location: 'Vadodara Office, India',
      initials: 'KS',
      bg: 'bg-purple-600',
    },
    tags: ['UI/UX', 'Design', 'Graphics', 'Figma', 'Prototyping'],
    projectAccess: 'Assigned Projects Only',
    visibility: 'Visible to all relevant departments',
    createdDate: '10 Feb, 2024',
    members: [
      {
        id: 13,
        name: 'Karan Shah',
        email: 'karan@netsecinfotech.com',
        phone: '+91 98765 43213',
        designation: 'UI/UX Lead',
        role: 'Designer',
        department: 'Design',
        status: 'Active',
        initials: 'KS',
        bg: 'bg-purple-600',
      },
      {
        id: 5,
        name: 'Priya Sharma',
        email: 'priya@netsecinfotech.com',
        phone: '+91 98765 43214',
        designation: 'UX Researcher',
        role: 'Analyst',
        department: 'Design',
        status: 'Active',
        initials: 'PS',
        bg: 'bg-rose-600',
      },
      {
        id: 12,
        name: 'Dev Patel',
        email: 'dev@netsecinfotech.com',
        phone: '+91 98765 43218',
        designation: 'Visual Designer',
        role: 'Designer',
        department: 'Design',
        status: 'Active',
        initials: 'DP',
        bg: 'bg-pink-600',
      },
      {
        id: 10,
        name: 'Sneha Mehta',
        email: 'sneha@netsecinfotech.com',
        phone: '+91 98765 43216',
        designation: 'Content & Brand Strategist',
        role: 'Content',
        department: 'Marketing',
        status: 'Active',
        initials: 'SM',
        bg: 'bg-teal-600',
      },
    ],
    projects: [
      {
        id: 'PRJ-201',
        name: 'Mobile App Wireframing & Design System',
        client: 'Gujarat Power Corp',
        progress: 75,
        status: 'In Progress',
        dueDate: '20 Oct 2026',
      },
      {
        id: 'PRJ-202',
        name: 'Brand Identity & Asset Kit 2026',
        client: 'Internal NetSec Corp',
        progress: 100,
        status: 'Completed',
        dueDate: '05 Sep 2026',
      },
    ],
    recentActivities: [
      {
        id: 'a1',
        user: 'Karan Shah',
        action: 'Published new design tokens for high-contrast dashboards',
        time: 'Today, 11:20 AM',
      },
    ],
  },
  '3': {
    id: '3',
    name: 'Marketing Team',
    code: 'MKT',
    color: 'emerald',
    department: 'Marketing',
    status: 'Active',
    description:
      'Growth initiatives, digital brand presence, content marketing, inbound campaigns, and outreach.',
    lead: {
      name: 'Sneha Mehta',
      title: 'Marketing Lead',
      email: 'sneha@netsecinfotech.com',
      phone: '+91 98765 43216',
      location: 'Vadodara Office, India',
      initials: 'SM',
      bg: 'bg-teal-600',
    },
    tags: ['Content', 'SEO', 'Social Media', 'Growth'],
    projectAccess: 'Assigned Projects Only',
    visibility: 'Visible to all relevant departments',
    createdDate: '01 Mar, 2024',
    members: [
      {
        id: 10,
        name: 'Sneha Mehta',
        email: 'sneha@netsecinfotech.com',
        phone: '+91 98765 43216',
        designation: 'Marketing Lead',
        role: 'Content',
        department: 'Marketing',
        status: 'Active',
        initials: 'SM',
        bg: 'bg-teal-600',
      },
      {
        id: 7,
        name: 'Divyesh Solanki',
        email: 'divyesh@netsecinfotech.com',
        phone: '+91 98765 43219',
        designation: 'Campaign Coordinator',
        role: 'Sales',
        department: 'Sales & Marketing',
        status: 'Active',
        initials: 'DS',
        bg: 'bg-amber-600',
      },
    ],
    projects: [
      {
        id: 'PRJ-301',
        name: 'Q4 Enterprise Inbound Campaign',
        client: 'NetSec Marketing',
        progress: 50,
        status: 'In Progress',
        dueDate: '31 Dec 2026',
      },
    ],
    recentActivities: [
      {
        id: 'a1',
        user: 'Sneha Mehta',
        action: 'Launched Cyber Awareness Webinar Campaign',
        time: '2 days ago',
      },
    ],
  },
  '4': {
    id: '4',
    name: 'Support Team',
    code: 'SUP',
    color: 'sky',
    department: 'Support',
    status: 'Active',
    description:
      'Tier-1 and Tier-2 incident triage, customer escalations, IT service desk, and customer success.',
    lead: {
      name: 'Amit Trivedi',
      title: 'Support Lead',
      email: 'amit@netsecinfotech.com',
      phone: '+91 98765 43220',
      location: 'Vadodara Office, India',
      initials: 'AT',
      bg: 'bg-sky-600',
    },
    tags: ['Support', 'Client Handling', 'Training', 'SLA Tracking'],
    projectAccess: 'All Projects',
    visibility: 'Visible to all relevant departments',
    createdDate: '12 Jan, 2024',
    members: [
      {
        id: 6,
        name: 'Amit Trivedi',
        email: 'amit@netsecinfotech.com',
        phone: '+91 98765 43220',
        designation: 'IT Support Lead',
        role: 'IT Support',
        department: 'IT / Infrastructure',
        status: 'Active',
        initials: 'AT',
        bg: 'bg-sky-600',
      },
      {
        id: 9,
        name: 'Vishal Kumar',
        email: 'vishal@netsecinfotech.com',
        phone: '+91 98765 43215',
        designation: 'Support Engineer',
        role: 'Tester',
        department: 'Quality Assurance',
        status: 'Active',
        initials: 'VK',
        bg: 'bg-cyan-600',
      },
    ],
    projects: [
      {
        id: 'PRJ-401',
        name: '24/7 SLA Response Desk',
        client: 'Enterprise All',
        progress: 95,
        status: 'In Progress',
        dueDate: 'Ongoing',
      },
    ],
    recentActivities: [
      {
        id: 'a1',
        user: 'Amit Trivedi',
        action: 'Resolved high-priority ticket #1042 within 15 minutes',
        time: '3 hours ago',
      },
    ],
  },
  '5': {
    id: '5',
    name: 'Operations Team',
    code: 'OPS',
    color: 'amber',
    department: 'Operations',
    status: 'Active',
    description:
      'Cloud infrastructure maintenance, CI/CD pipeline deployments, uptime tracking, and delivery reliability.',
    lead: {
      name: 'Meet Joshi',
      title: 'Operations Lead',
      email: 'meet@netsecinfotech.com',
      phone: '+91 98765 43212',
      location: 'Vadodara Office, India',
      initials: 'MJ',
      bg: 'bg-amber-600',
    },
    tags: ['Operations', 'Delivery', 'Planning', 'DevOps'],
    projectAccess: 'All Projects',
    visibility: 'Visible to all relevant departments',
    createdDate: '15 Feb, 2024',
    members: [
      {
        id: 4,
        name: 'Meet Joshi',
        email: 'meet@netsecinfotech.com',
        phone: '+91 98765 43212',
        designation: 'Operations Lead',
        role: 'Developer',
        department: 'Development',
        status: 'Active',
        initials: 'MJ',
        bg: 'bg-amber-600',
      },
      {
        id: 1,
        name: 'Himanshu Chavda',
        email: 'himanshu@netsecinfotech.com',
        phone: '+91 98765 43210',
        designation: 'Infrastructure Architect',
        role: 'Admin',
        department: 'Management',
        status: 'Active',
        initials: 'HC',
        bg: 'bg-blue-600',
      },
    ],
    projects: [
      {
        id: 'PRJ-501',
        name: 'AWS Cloud Cost Optimization',
        client: 'NetSec Cloud',
        progress: 80,
        status: 'In Progress',
        dueDate: '31 Oct 2026',
      },
    ],
    recentActivities: [
      {
        id: 'a1',
        user: 'Meet Joshi',
        action: 'Automated database nightly backups to cold storage',
        time: 'Yesterday',
      },
    ],
  },
  '6': {
    id: '6',
    name: 'Sales Team',
    code: 'SAL',
    color: 'rose',
    department: 'Sales',
    status: 'Inactive',
    description:
      'Client acquisition, partnership opportunities, contract lifecycle, and business pipeline scaling.',
    lead: {
      name: 'Divyesh Solanki',
      title: 'Sales Lead',
      email: 'divyesh@netsecinfotech.com',
      phone: '+91 98765 43219',
      location: 'Vadodara Office, India',
      initials: 'DS',
      bg: 'bg-rose-600',
    },
    tags: ['Sales', 'Client Meeting', 'Business'],
    projectAccess: 'Assigned Projects Only',
    visibility: 'Visible to all relevant departments',
    createdDate: '01 Apr, 2024',
    members: [
      {
        id: 7,
        name: 'Divyesh Solanki',
        email: 'divyesh@netsecinfotech.com',
        phone: '+91 98765 43219',
        designation: 'Sales Lead',
        role: 'Sales',
        department: 'Sales & Marketing',
        status: 'Inactive',
        initials: 'DS',
        bg: 'bg-rose-600',
      },
    ],
    projects: [],
    recentActivities: [],
  },
  '7': {
    id: '7',
    name: 'HR Team',
    code: 'HR',
    color: 'pink',
    department: 'Human Resources',
    status: 'Active',
    description:
      'Talent recruitment, internal culture, staff wellness, compliance management, and talent growth.',
    lead: {
      name: 'Neha Parmar',
      title: 'HR Manager',
      email: 'neha@netsecinfotech.com',
      phone: '+91 98765 43222',
      location: 'Vadodara Office, India',
      initials: 'NP',
      bg: 'bg-pink-600',
    },
    tags: ['Recruitment', 'Onboarding', 'Policies'],
    projectAccess: 'None',
    visibility: 'Private / Restricted',
    createdDate: '10 Jan, 2024',
    members: [
      {
        id: 8,
        name: 'Neha Parmar',
        email: 'neha@netsecinfotech.com',
        phone: '+91 98765 43222',
        designation: 'HR Lead',
        role: 'HR',
        department: 'Human Resources',
        status: 'Active',
        initials: 'NP',
        bg: 'bg-pink-600',
      },
    ],
    projects: [],
    recentActivities: [],
  },
  '8': {
    id: '8',
    name: 'Finance Team',
    code: 'FIN',
    color: 'indigo',
    department: 'Finance',
    status: 'Active',
    description:
      'Corporate accounting, financial audits, payroll disbursements, invoicing, and tax governance.',
    lead: {
      name: 'Rohit B.',
      title: 'Finance Lead',
      email: 'rohit@netsecinfotech.com',
      phone: '+91 98765 43223',
      location: 'Vadodara Office, India',
      initials: 'RB',
      bg: 'bg-indigo-600',
    },
    tags: ['Invoicing', 'Payments', 'Accounts'],
    projectAccess: 'All Projects',
    visibility: 'Visible to all relevant departments',
    createdDate: '15 Jan, 2024',
    members: [
      {
        id: 14,
        name: 'Rohit B.',
        email: 'rohit@netsecinfotech.com',
        phone: '+91 98765 43223',
        designation: 'Accountant',
        role: 'Analyst',
        department: 'Finance',
        status: 'Active',
        initials: 'RB',
        bg: 'bg-indigo-600',
      },
    ],
    projects: [],
    recentActivities: [],
  },
  '9': {
    id: '9',
    name: 'Product Team',
    code: 'PRD',
    color: 'blue',
    department: 'Product',
    status: 'Active',
    description:
      'Strategic product roadmap definition, user research feedback loops, and feature prioritization.',
    lead: {
      name: 'Himanshu Chavda',
      title: 'Product Head',
      email: 'himanshu@netsecinfotech.com',
      phone: '+91 98765 43210',
      location: 'Vadodara Office, India',
      initials: 'HC',
      bg: 'bg-blue-600',
    },
    tags: ['Product', 'Roadmap', 'Planning'],
    projectAccess: 'All Projects',
    visibility: 'Visible to all relevant departments',
    createdDate: '20 Jan, 2024',
    members: [
      {
        id: 1,
        name: 'Himanshu Chavda',
        email: 'himanshu@netsecinfotech.com',
        phone: '+91 98765 43210',
        designation: 'Product Lead',
        role: 'Admin',
        department: 'Management',
        status: 'Active',
        initials: 'HC',
        bg: 'bg-blue-600',
      },
      {
        id: 13,
        name: 'Karan Shah',
        email: 'karan@netsecinfotech.com',
        phone: '+91 98765 43213',
        designation: 'Product Designer',
        role: 'Designer',
        department: 'Design',
        status: 'Active',
        initials: 'KS',
        bg: 'bg-purple-600',
      },
    ],
    projects: [],
    recentActivities: [],
  },
};

export default function TeamDetailPage() {
  const params = useParams();
  const router = useRouter();
  const teamId = (params?.id as string) || '1';

  // Load team data or fallback to team 1
  const team = teamsDatabase[teamId] || teamsDatabase['1'];

  const [searchMember, setSearchMember] = useState('');

  const filteredMembers = useMemo(() => {
    if (!searchMember.trim()) return team.members;
    const q = searchMember.toLowerCase();
    return team.members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.designation.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q)
    );
  }, [team.members, searchMember]);

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1720px] w-full mx-auto">
        {/* Breadcrumb & Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <Link
              href="/team/view"
              className="w-10 h-10 flex items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back to Team View"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium mb-0.5">
                <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
                <span>&gt;</span>
                <Link href="/team" className="hover:text-blue-600 transition-colors">Team</Link>
                <span>&gt;</span>
                <Link href="/team/view" className="hover:text-blue-600 transition-colors">Team View</Link>
                <span>&gt;</span>
                <span className="text-slate-700 font-semibold">{team.name}</span>
              </div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
                <span>{team.name}</span>
                <span className="px-2.5 py-0.5 bg-blue-100 text-blue-700 rounded-lg text-xs font-bold font-mono">
                  {team.code}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    team.status === 'Active'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      team.status === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                  />
                  {team.status}
                </span>
              </h1>
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center gap-3">
            <Link
              href="/team/chat"
              className="px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-2xs flex items-center gap-2"
            >
              <MessageSquare className="w-4 h-4 text-blue-600" />
              <span>Team Chat</span>
            </Link>
            <Link
              href={`/team/create?edit=${team.id}`}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-2"
            >
              <Edit2 className="w-4 h-4" />
              <span>Edit Team</span>
            </Link>
          </div>
        </div>

        {/* Sub-Navigation Tabs Bar */}
        <div className="flex items-center gap-2 sm:gap-3 border-b border-slate-200 pb-3 overflow-x-auto">
          <Link
            href="/team"
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium text-slate-600 hover:text-blue-600 hover:bg-slate-100 transition-all shrink-0"
          >
            <Users className="w-4 h-4 text-slate-500" />
            <span>Users &amp; Manage</span>
          </Link>
          <Link
            href="/team/create"
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium text-slate-600 hover:text-blue-600 hover:bg-slate-100 transition-all shrink-0"
          >
            <UserPlus className="w-4 h-4 text-slate-500" />
            <span>Create Team</span>
          </Link>
          <Link
            href="/team/view"
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all border border-blue-600/20 bg-blue-50 text-blue-600 shadow-2xs shrink-0"
          >
            <Users2 className="w-4 h-4 text-blue-600" />
            <span>Team View</span>
          </Link>
          <Link
            href="/team/chat"
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium text-slate-600 hover:text-blue-600 hover:bg-slate-100 transition-all shrink-0"
          >
            <MessageSquare className="w-4 h-4 text-slate-500" />
            <span>Chat</span>
          </Link>
        </div>

        {/* 4 Metric KPI Cards for this Team */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {/* Total Members */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Team Members</p>
              <h3 className="text-3xl font-bold text-slate-900 mt-1 tracking-tight">{team.members.length}</h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Users className="w-6 h-6" />
            </div>
          </div>

          {/* Active Projects */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Active Projects</p>
              <h3 className="text-3xl font-bold text-slate-900 mt-1 tracking-tight">{team.projects.length}</h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Folder className="w-6 h-6" />
            </div>
          </div>

          {/* Department */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Department</p>
              <h3 className="text-lg font-bold text-slate-900 mt-1 truncate">{team.department}</h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Building className="w-6 h-6" />
            </div>
          </div>

          {/* Team Lead */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Team Lead</p>
              <h3 className="text-lg font-bold text-slate-900 mt-1 truncate">{team.lead.name}</h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <UserCheck className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* 2-Column Split Details */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (8 cols): Overview, Members Roster, Assigned Projects */}
          <div className="lg:col-span-8 space-y-6">
            {/* Team Overview Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  <span>Team Overview</span>
                </h2>
                <span className="text-xs text-slate-400 font-mono">Created {team.createdDate}</span>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {team.description}
              </p>

              {/* Tags & Skills */}
              <div>
                <p className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Skills &amp; Technology Stack
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {team.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg text-xs font-medium border border-slate-200/60"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {/* Permissions & Visibility Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-xs">
                <div className="flex items-center gap-3 p-3 bg-slate-50/70 rounded-xl border border-slate-200/80">
                  <Folder className="w-4 h-4 text-blue-600 shrink-0" />
                  <div>
                    <p className="text-[11px] text-slate-400 font-medium">Default Project Access</p>
                    <p className="font-semibold text-slate-800">{team.projectAccess}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 bg-slate-50/70 rounded-xl border border-slate-200/80">
                  <Globe className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>
                    <p className="text-[11px] text-slate-400 font-medium">Visibility</p>
                    <p className="font-semibold text-slate-800">{team.visibility}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Team Members Roster */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-600" />
                    <span>Team Members ({team.members.length})</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Engineers and contributors currently assigned to this squad.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search member..."
                      value={searchMember}
                      onChange={(e) => setSearchMember(e.target.value)}
                      className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <Link
                    href={`/team/create?edit=${team.id}`}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Assign</span>
                  </Link>
                </div>
              </div>

              {/* Members Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/75 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-4">Member</th>
                      <th className="py-3 px-4">Designation</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Contact</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMembers.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            {m.avatar_img ? (
                              <img
                                src={m.avatar_img}
                                alt={m.name}
                                className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 ${m.bg}`}
                              >
                                {m.initials}
                              </div>
                            )}
                            <div>
                              <p className="font-semibold text-slate-900 leading-tight">
                                {m.name}
                              </p>
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                {m.email}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-medium text-slate-700">
                          {m.designation}
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            {m.role}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-slate-500 font-mono text-[11px]">
                          {m.phone}
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              m.status === 'Active'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                m.status === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'
                              }`}
                            />
                            {m.status}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              href={`/team/${m.id}`}
                              className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                              title="View Member Details"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Assigned Projects */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Folder className="w-4 h-4 text-blue-600" />
                  <span>Assigned Projects ({team.projects.length})</span>
                </h3>
                <Link href="/projects" className="text-xs text-blue-600 hover:text-blue-700 font-semibold">
                  All Projects &gt;
                </Link>
              </div>

              {team.projects.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No active projects currently assigned to this team.
                </div>
              ) : (
                <div className="space-y-3">
                  {team.projects.map((proj) => (
                    <div
                      key={proj.id}
                      className="p-4 rounded-xl border border-slate-200 hover:border-blue-200 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                            {proj.id}
                          </span>
                          <h4 className="font-bold text-slate-900 text-xs">{proj.name}</h4>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Client: <span className="font-medium text-slate-700">{proj.client}</span> • Due: {proj.dueDate}
                        </p>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        {/* Progress */}
                        <div className="w-32">
                          <div className="flex justify-between text-[11px] font-medium text-slate-600 mb-1">
                            <span>Progress</span>
                            <span>{proj.progress}%</span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-blue-600 h-1.5 rounded-full transition-all"
                              style={{ width: `${proj.progress}%` }}
                            />
                          </div>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                            proj.status === 'Completed'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {proj.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column (4 cols): Team Lead Card & Activity */}
          <div className="lg:col-span-4 space-y-6">
            {/* Team Lead Profile Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-blue-600" />
                  <span>Team Leadership</span>
                </h3>
                <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Online
                </span>
              </div>

              <div className="flex flex-col items-center text-center">
                {team.lead.avatar_img ? (
                  <img
                    src={team.lead.avatar_img}
                    alt={team.lead.name}
                    className="w-20 h-20 rounded-full object-cover border-2 border-white shadow-md ring-4 ring-blue-50"
                  />
                ) : (
                  <div
                    className={`w-20 h-20 rounded-full flex items-center justify-center text-white font-bold text-2xl shadow-md ring-4 ring-blue-50 ${team.lead.bg}`}
                  >
                    {team.lead.initials}
                  </div>
                )}
                <h4 className="text-base font-bold text-slate-900 mt-3">{team.lead.name}</h4>
                <p className="text-xs text-slate-500 mt-0.5">{team.lead.title}</p>

                <div className="mt-3 flex items-center gap-2">
                  <span className="px-2.5 py-0.5 bg-blue-100 text-blue-700 rounded-full text-[11px] font-semibold">
                    Team Lead
                  </span>
                  <span className="px-2.5 py-0.5 bg-slate-100 text-slate-600 rounded-full text-[11px] font-medium">
                    {team.department}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 text-xs pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between py-1 border-b border-slate-50">
                  <span className="text-slate-400 flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5" />
                    Email
                  </span>
                  <span className="font-medium text-slate-800 truncate max-w-[170px]">
                    {team.lead.email}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-slate-50">
                  <span className="text-slate-400 flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5" />
                    Phone
                  </span>
                  <span className="font-mono text-slate-800 font-medium">
                    {team.lead.phone}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-400 flex items-center gap-2">
                    <Building className="w-3.5 h-3.5" />
                    Location
                  </span>
                  <span className="text-slate-800 font-medium">
                    {team.lead.location}
                  </span>
                </div>
              </div>

              <Link
                href="/team/chat"
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors flex items-center justify-center gap-2"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Message Lead</span>
              </Link>
            </div>

            {/* Recent Team Activity */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-blue-600" />
                  <span>Recent Team Activity</span>
                </h3>
              </div>

              {team.recentActivities.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No recent logged events.</p>
              ) : (
                <div className="space-y-3">
                  {team.recentActivities.map((act) => (
                    <div key={act.id} className="p-3 bg-slate-50/70 rounded-xl border border-slate-100 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">{act.user}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{act.time}</span>
                      </div>
                      <p className="text-slate-600 text-[11px]">{act.action}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
