'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import Header, { showGlobalToast } from '@/components/Header';
import {
  Users,
  UserCheck,
  UserX,
  Shield,
  Search,
  Plus,
  ArrowLeft,
  ChevronDown,
  LayoutGrid,
  List,
  Edit2,
  Trash2,
  Eye,
  ExternalLink,
  MoreVertical,
  CheckCircle2,
  Layers,
  Sparkles,
  UserPlus,
  Users2,
  MessageSquare,
  X,
  Briefcase,
  Building,
  Tag,
  Check,
} from 'lucide-react';

interface TeamItem {
  id: string;
  name: string;
  code: string;
  color: string;
  department: string;
  status: 'Active' | 'Inactive';
  description: string;
  memberCount: number;
  members: { name: string; avatar?: string; initials: string; bg: string }[];
  tags: string[];
  lead: { name: string; title: string; avatar?: string; initials: string; bg: string };
}

const initialTeams: TeamItem[] = [
  {
    id: '1',
    name: 'Development Team',
    code: 'DEV',
    color: 'blue',
    department: 'Development',
    status: 'Active',
    description: 'Core software development team responsible for full-stack, cloud apps, and system integrations.',
    memberCount: 6,
    members: [
      { name: 'Himanshu Chavda', initials: 'HC', bg: 'bg-blue-600' },
      { name: 'Rahul Patel', initials: 'RP', bg: 'bg-indigo-600' },
      { name: 'Meet Joshi', initials: 'MJ', bg: 'bg-emerald-600' },
      { name: 'Aarav Patel', initials: 'AP', bg: 'bg-purple-600' },
    ],
    tags: ['Backend', 'Frontend', 'React'],
    lead: { name: 'Himanshu Chavda', title: 'Team Lead', initials: 'HC', bg: 'bg-blue-600' },
  },
  {
    id: '2',
    name: 'Design Team',
    code: 'DSN',
    color: 'purple',
    department: 'Design',
    status: 'Active',
    description: 'UI/UX product design, interactive prototypes, user experience flow, and design system governance.',
    memberCount: 4,
    members: [
      { name: 'Karan Shah', initials: 'KS', bg: 'bg-purple-600' },
      { name: 'Pooja Sharma', initials: 'PS', bg: 'bg-rose-600' },
      { name: 'Dev Patel', initials: 'DP', bg: 'bg-pink-600' },
    ],
    tags: ['UI/UX', 'Design', 'Graphics'],
    lead: { name: 'Karan Shah', title: 'Design Lead', initials: 'KS', bg: 'bg-purple-600' },
  },
  {
    id: '3',
    name: 'Marketing Team',
    code: 'MKT',
    color: 'emerald',
    department: 'Marketing',
    status: 'Active',
    description: 'Growth initiatives, digital brand presence, content marketing, inbound campaigns, and outreach.',
    memberCount: 5,
    members: [
      { name: 'Sneha Mehta', initials: 'SM', bg: 'bg-teal-600' },
      { name: 'Anita Desai', initials: 'AD', bg: 'bg-emerald-600' },
      { name: 'Divyesh Solanki', initials: 'DS', bg: 'bg-amber-600' },
    ],
    tags: ['Content', 'SEO', 'Social Media'],
    lead: { name: 'Sneha Mehta', title: 'Marketing Lead', initials: 'SM', bg: 'bg-teal-600' },
  },
  {
    id: '4',
    name: 'Support Team',
    code: 'SUP',
    color: 'sky',
    department: 'Support',
    status: 'Active',
    description: 'Tier-1 and Tier-2 incident triage, customer escalations, IT service desk, and customer success.',
    memberCount: 4,
    members: [
      { name: 'Amit Trivedi', initials: 'AT', bg: 'bg-sky-600' },
      { name: 'Vishal Kumar', initials: 'VK', bg: 'bg-cyan-600' },
      { name: 'Rahul Patel', initials: 'RP', bg: 'bg-indigo-600' },
    ],
    tags: ['Support', 'Client Handling', 'Training'],
    lead: { name: 'Amit Trivedi', title: 'Support Lead', initials: 'AT', bg: 'bg-sky-600' },
  },
  {
    id: '5',
    name: 'Operations Team',
    code: 'OPS',
    color: 'amber',
    department: 'Operations',
    status: 'Active',
    description: 'Cloud infrastructure maintenance, CI/CD pipeline deployments, uptime tracking, and delivery reliability.',
    memberCount: 3,
    members: [
      { name: 'Meet Joshi', initials: 'MJ', bg: 'bg-amber-600' },
      { name: 'Himanshu Chavda', initials: 'HC', bg: 'bg-blue-600' },
    ],
    tags: ['Operations', 'Delivery', 'Planning'],
    lead: { name: 'Meet Joshi', title: 'Operations Lead', initials: 'MJ', bg: 'bg-amber-600' },
  },
  {
    id: '6',
    name: 'Sales Team',
    code: 'SAL',
    color: 'rose',
    department: 'Sales',
    status: 'Inactive',
    description: 'Client acquisition, partnership opportunities, contract lifecycle, and business pipeline scaling.',
    memberCount: 2,
    members: [
      { name: 'Divyesh Solanki', initials: 'DS', bg: 'bg-rose-600' },
      { name: 'Karan Shah', initials: 'KS', bg: 'bg-purple-600' },
    ],
    tags: ['Sales', 'Contracts', 'Outreach'],
    lead: { name: 'Divyesh Solanki', title: 'Sales Director', initials: 'DS', bg: 'bg-rose-600' },
  },
];

export default function TeamViewPage() {
  const [teams, setTeams] = useState<TeamItem[]>(initialTeams);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All Departments');
  const [selectedStatus, setSelectedStatus] = useState('All Status');
  const [sortBy, setSortBy] = useState('Newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Modals on Same Page
  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState<TeamItem | null>(null);

  const [showEditModal, setShowEditModal] = useState(false);
  const [editingTeam, setEditingTeam] = useState<TeamItem | null>(null);
  const [editFormData, setEditFormData] = useState({
    name: '',
    code: '',
    department: 'Development',
    status: 'Active' as 'Active' | 'Inactive',
    description: '',
    leadName: '',
    leadTitle: '',
    tagsString: '',
  });

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createFormData, setCreateFormData] = useState({
    name: '',
    code: '',
    department: 'Development',
    status: 'Active' as 'Active' | 'Inactive',
    description: '',
    leadName: 'Himanshu Chavda',
    leadTitle: 'Team Lead',
    tagsString: 'Cloud, Infrastructure',
  });

  // Filtered and Sorted Teams
  const filteredTeams = useMemo(() => {
    return teams.filter((t) => {
      if (selectedDepartment !== 'All Departments' && t.department !== selectedDepartment) {
        return false;
      }
      if (selectedStatus !== 'All Status' && t.status !== selectedStatus) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = t.name.toLowerCase().includes(q);
        const matchesCode = t.code.toLowerCase().includes(q);
        const matchesDept = t.department.toLowerCase().includes(q);
        const matchesDesc = t.description.toLowerCase().includes(q);
        const matchesLead = t.lead.name.toLowerCase().includes(q);
        return matchesName || matchesCode || matchesDept || matchesDesc || matchesLead;
      }
      return true;
    });
  }, [teams, selectedDepartment, selectedStatus, searchQuery]);

  // Open View Modal on Same Page
  const openViewTeam = (team: TeamItem) => {
    setSelectedTeam(team);
    setShowViewModal(true);
  };

  // Open Edit Modal on Same Page
  const openEditTeam = (team: TeamItem) => {
    setEditingTeam(team);
    setEditFormData({
      name: team.name,
      code: team.code,
      department: team.department,
      status: team.status,
      description: team.description,
      leadName: team.lead.name,
      leadTitle: team.lead.title,
      tagsString: team.tags.join(', '),
    });
    setShowEditModal(true);
  };

  // Save Edit on Same Page
  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeam) return;

    const updatedTeams = teams.map((t) => {
      if (t.id === editingTeam.id) {
        return {
          ...t,
          name: editFormData.name,
          code: editFormData.code,
          department: editFormData.department,
          status: editFormData.status,
          description: editFormData.description,
          tags: editFormData.tagsString.split(',').map((tag) => tag.trim()).filter(Boolean),
          lead: {
            ...t.lead,
            name: editFormData.leadName,
            title: editFormData.leadTitle,
          },
        };
      }
      return t;
    });

    setTeams(updatedTeams);
    setShowEditModal(false);
    setEditingTeam(null);
    showGlobalToast('Team Updated', `Team "${editFormData.name}" updated successfully!`, 'success');
  };

  // Create New Team on Same Page
  const handleCreateTeam = (e: React.FormEvent) => {
    e.preventDefault();
    const newTeam: TeamItem = {
      id: Date.now().toString(),
      name: createFormData.name,
      code: createFormData.code || createFormData.name.substring(0, 3).toUpperCase(),
      color: 'blue',
      department: createFormData.department,
      status: createFormData.status,
      description: createFormData.description,
      memberCount: 3,
      tags: createFormData.tagsString.split(',').map((t) => t.trim()).filter(Boolean),
      lead: {
        name: createFormData.leadName,
        title: createFormData.leadTitle,
        initials: createFormData.leadName
          .split(' ')
          .map((n) => n[0])
          .join('')
          .slice(0, 2)
          .toUpperCase(),
        bg: 'bg-blue-600',
      },
      members: [
        { name: createFormData.leadName, initials: 'TL', bg: 'bg-blue-600' },
        { name: 'Rahul Patel', initials: 'RP', bg: 'bg-indigo-600' },
        { name: 'Meet Joshi', initials: 'MJ', bg: 'bg-emerald-600' },
      ],
    };

    setTeams([newTeam, ...teams]);
    setShowCreateModal(false);
    setCreateFormData({
      name: '',
      code: '',
      department: 'Development',
      status: 'Active',
      description: '',
      leadName: 'Himanshu Chavda',
      leadTitle: 'Team Lead',
      tagsString: 'Cloud, Infrastructure',
    });

    showGlobalToast('Team Created', `Team "${newTeam.name}" created successfully!`, 'success');
  };

  // Delete Team
  const handleDeleteTeam = (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete ${name}?`)) return;
    setTeams(teams.filter((t) => t.id !== id));
    showGlobalToast('Team Removed', `Team "${name}" was removed successfully.`, 'warning');
  };

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-4 sm:p-6 lg:p-7 space-y-5 max-w-[1720px] w-full mx-auto">
        {/* Top Header & Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/team"
              className="w-10 h-10 flex items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Team View</h1>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Explore operational squads, leads, assigned personnel, and responsibilities.
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5 self-start sm:self-auto">
            <Link href="/" className="hover:text-blue-600 transition-colors">
              Home
            </Link>
            <span>&gt;</span>
            <Link href="/team" className="hover:text-blue-600 transition-colors">
              Team
            </Link>
            <span>&gt;</span>
            <span className="text-blue-600 font-semibold">Team View</span>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search teams by name, code, lead, keywords..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            {/* View Mode Toggle with Glass Effect for active button */}
            <div className="flex items-center p-1 bg-slate-100/90 rounded-xl border border-slate-200/80">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === 'grid'
                    ? 'backdrop-blur-md bg-white text-blue-700 shadow-xs border border-white/80 font-bold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Grid View"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === 'list'
                    ? 'backdrop-blur-md bg-white text-blue-700 shadow-xs border border-white/80 font-bold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="List View"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <select
                value={selectedDepartment}
                onChange={(e) => setSelectedDepartment(e.target.value)}
                className="appearance-none bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium px-3 py-1.5 pr-7 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              >
                <option value="All Departments">All Departments</option>
                <option value="Development">Development</option>
                <option value="Design">Design</option>
                <option value="Marketing">Marketing</option>
                <option value="Support">Support</option>
                <option value="Operations">Operations</option>
                <option value="Sales">Sales</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="relative">
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="appearance-none bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium px-3 py-1.5 pr-7 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              >
                <option value="All Status">All Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Main Content: Grid or List View */}
        {viewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTeams.map((team) => (
              <div
                key={team.id}
                onClick={() => openViewTeam(team)}
                className="bg-white rounded-2xl border border-slate-200 shadow-2xs hover:shadow-md hover:border-blue-400 hover:-translate-y-0.5 transition-all p-6 flex flex-col justify-between group cursor-pointer"
              >
                <div>
                  {/* Top Bar with Team Code & Status */}
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2.5">
                      <span className="px-2.5 py-1 bg-blue-100/80 text-blue-700 rounded-lg text-xs font-bold tracking-wider">
                        {team.code}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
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
                    </div>

                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() => openViewTeam(team)}
                        className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                        title="View Team on Same Page"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => openEditTeam(team)}
                        className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                        title="Edit Team on Same Page"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteTeam(team.id, team.name)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                        title="Delete Team"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Team Title & Member Count */}
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-lg font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                      {team.name}
                    </h3>
                    <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                      {team.memberCount} Members
                    </span>
                  </div>

                  {/* Description */}
                  <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-4">
                    {team.description}
                  </p>

                  {/* Tags */}
                  <div className="flex flex-wrap gap-1.5 mb-5">
                    {team.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-0.5 bg-slate-100 text-slate-600 rounded-md text-[11px] font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Card Bottom: Stacked Avatars & Team Lead */}
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-xs ${team.lead.bg}`}
                    >
                      {team.lead.initials}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900 leading-tight">
                        {team.lead.name}
                      </p>
                      <p className="text-[10px] text-slate-400 font-medium">
                        {team.lead.title}
                      </p>
                    </div>
                  </div>

                  {/* Stacked Member Avatars */}
                  <div className="flex items-center -space-x-2">
                    {team.members.slice(0, 3).map((m, i) => (
                      <div
                        key={i}
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold border-2 border-white shadow-2xs ${m.bg}`}
                        title={m.name}
                      >
                        {m.initials}
                      </div>
                    ))}
                    {team.memberCount > 3 && (
                      <div className="w-7 h-7 rounded-full bg-slate-100 border-2 border-white text-slate-600 flex items-center justify-center text-[10px] font-bold shadow-2xs">
                        +{team.memberCount - 3}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* List View */
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/75 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Team</th>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Team Lead</th>
                  <th className="py-3 px-4">Members</th>
                  <th className="py-3 px-4">Tags</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTeams.map((team) => (
                  <tr
                    key={team.id}
                    onClick={() => openViewTeam(team)}
                    className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-4 font-bold text-slate-900 hover:text-blue-600">
                      {team.name}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 bg-blue-100 text-blue-700 font-bold rounded text-[11px]">
                        {team.code}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{team.department}</td>
                    <td className="py-3.5 px-4 font-medium text-slate-800">{team.lead.name}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-700">
                      {team.memberCount} members
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex gap-1">
                        {team.tags.slice(0, 2).map((t) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px]"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          team.status === 'Active'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {team.status}
                      </span>
                    </td>
                    <td
                      className="py-3.5 px-4 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openViewTeam(team)}
                          className="text-blue-600 hover:text-blue-700 font-semibold cursor-pointer"
                        >
                          View
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          onClick={() => openEditTeam(team)}
                          className="text-slate-500 hover:text-slate-700 font-medium cursor-pointer"
                        >
                          Edit
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          onClick={() => handleDeleteTeam(team.id, team.name)}
                          className="text-rose-500 hover:text-rose-700 font-medium cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ========================================================
            MODAL 1: VIEW TEAM MODAL (On Same Page)
        ======================================================== */}
        {showViewModal && selectedTeam && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3">
                  <span className="px-3 py-1 bg-blue-100 text-blue-700 font-extrabold rounded-xl text-xs">
                    {selectedTeam.code}
                  </span>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{selectedTeam.name}</h3>
                    <p className="text-xs text-slate-500">{selectedTeam.department} Department</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowViewModal(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <h4 className="font-bold text-slate-800 mb-1">About This Squad</h4>
                  <p className="text-slate-600 leading-relaxed">{selectedTeam.description}</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                    <span className="text-slate-400 block text-[10px] font-semibold">Team Lead</span>
                    <span className="font-bold text-slate-800 text-sm block mt-0.5">
                      {selectedTeam.lead.name}
                    </span>
                    <span className="text-[11px] text-blue-600 font-medium">
                      {selectedTeam.lead.title}
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                    <span className="text-slate-400 block text-[10px] font-semibold">Status &amp; Size</span>
                    <div className="flex items-center gap-2 mt-1">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          selectedTeam.status === 'Active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {selectedTeam.status}
                      </span>
                      <span className="font-bold text-slate-700">
                        {selectedTeam.memberCount} Members Assigned
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-slate-800 mb-2">Assigned Members</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {selectedTeam.members.map((m, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-2.5 p-2 bg-slate-50 rounded-xl border border-slate-100"
                      >
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold shrink-0 ${m.bg}`}
                        >
                          {m.initials}
                        </div>
                        <span className="font-semibold text-slate-800 truncate">{m.name}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-slate-800 mb-2">Capabilities &amp; Tags</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTeam.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-1 bg-blue-50 text-blue-700 rounded-lg text-[11px] font-semibold border border-blue-100"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowViewModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowViewModal(false);
                    openEditTeam(selectedTeam);
                  }}
                  className="px-5 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 shadow-xs"
                >
                  Edit Team
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            MODAL 2: EDIT TEAM MODAL (On Same Page)
        ======================================================== */}
        {showEditModal && editingTeam && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Edit2 className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    Edit Team: {editingTeam.name}
                  </h3>
                </div>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Team Name</label>
                    <input
                      type="text"
                      value={editFormData.name}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, name: e.target.value })
                      }
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Code</label>
                    <input
                      type="text"
                      value={editFormData.code}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, code: e.target.value })
                      }
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Department</label>
                    <select
                      value={editFormData.department}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, department: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <option value="Development">Development</option>
                      <option value="Design">Design</option>
                      <option value="Marketing">Marketing</option>
                      <option value="Support">Support</option>
                      <option value="Operations">Operations</option>
                      <option value="Sales">Sales</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Status</label>
                    <select
                      value={editFormData.status}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          status: e.target.value as 'Active' | 'Inactive',
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Team Lead</label>
                    <input
                      type="text"
                      value={editFormData.leadName}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, leadName: e.target.value })
                      }
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Lead Title</label>
                    <input
                      type="text"
                      value={editFormData.leadTitle}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, leadTitle: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={editFormData.description}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, description: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    Tags (Comma separated)
                  </label>
                  <input
                    type="text"
                    value={editFormData.tagsString}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, tagsString: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl font-medium hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 shadow-xs"
                  >
                    Save Team Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================
            MODAL 3: CREATE TEAM MODAL (On Same Page)
        ======================================================== */}
        {showCreateModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <UserPlus className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Create New Team</h3>
                    <p className="text-xs text-slate-400">
                      Configure squad parameters directly on this page.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateTeam} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Team Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Cloud Security Unit"
                      value={createFormData.name}
                      onChange={(e) =>
                        setCreateFormData({ ...createFormData, name: e.target.value })
                      }
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Code</label>
                    <input
                      type="text"
                      placeholder="e.g. CSU"
                      value={createFormData.code}
                      onChange={(e) =>
                        setCreateFormData({ ...createFormData, code: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Department</label>
                    <select
                      value={createFormData.department}
                      onChange={(e) =>
                        setCreateFormData({ ...createFormData, department: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <option value="Development">Development</option>
                      <option value="Design">Design</option>
                      <option value="Marketing">Marketing</option>
                      <option value="Support">Support</option>
                      <option value="Operations">Operations</option>
                      <option value="Sales">Sales</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Status</label>
                    <select
                      value={createFormData.status}
                      onChange={(e) =>
                        setCreateFormData({
                          ...createFormData,
                          status: e.target.value as 'Active' | 'Inactive',
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Team Lead</label>
                    <input
                      type="text"
                      value={createFormData.leadName}
                      onChange={(e) =>
                        setCreateFormData({ ...createFormData, leadName: e.target.value })
                      }
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Lead Title</label>
                    <input
                      type="text"
                      value={createFormData.leadTitle}
                      onChange={(e) =>
                        setCreateFormData({ ...createFormData, leadTitle: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Description</label>
                  <textarea
                    rows={2}
                    placeholder="Short description of this team's mission and scope..."
                    value={createFormData.description}
                    onChange={(e) =>
                      setCreateFormData({ ...createFormData, description: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    Tags (Comma separated)
                  </label>
                  <input
                    type="text"
                    value={createFormData.tagsString}
                    onChange={(e) =>
                      setCreateFormData({ ...createFormData, tagsString: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl font-medium hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 shadow-xs"
                  >
                    Create Team
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
