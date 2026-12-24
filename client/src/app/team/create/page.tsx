'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  Users,
  Search,
  Plus,
  Trash2,
  Tag,
  Check,
  ChevronDown,
  Layers,
  Sparkles,
  Info,
  Palette,
  Shield,
  Eye,
  Briefcase,
  HelpCircle,
  UserPlus,
  Users2,
  MessageSquare,
} from 'lucide-react';

interface AssignedMember {
  id: number;
  name: string;
  email: string;
  designation: string;
  department: string;
  tags: string[];
  initials: string;
  bg: string;
}

const initialAssigned: AssignedMember[] = [
  {
    id: 1,
    name: 'Himanshu Chavda',
    email: 'himanshu@netsecinfotech.com',
    designation: 'Project Lead',
    department: 'Management',
    tags: ['Lead', 'Fullstack'],
    initials: 'HC',
    bg: 'bg-blue-600',
  },
  {
    id: 2,
    name: 'Rahul Patel',
    email: 'rahul@netsecinfotech.com',
    designation: 'Senior Developer',
    department: 'Development',
    tags: ['React', 'NodeJS'],
    initials: 'RP',
    bg: 'bg-indigo-600',
  },
  {
    id: 3,
    name: 'Meet Joshi',
    email: 'meet@netsecinfotech.com',
    designation: 'Backend Specialist',
    department: 'Development',
    tags: ['Database', 'PostgreSQL'],
    initials: 'MJ',
    bg: 'bg-emerald-600',
  },
  {
    id: 4,
    name: 'Karan Shah',
    email: 'karan@netsecinfotech.com',
    designation: 'UI/UX Designer',
    department: 'Design',
    tags: ['Figma', 'UI/UX'],
    initials: 'KS',
    bg: 'bg-purple-600',
  },
];

const teamColors = [
  { name: 'Blue', value: 'blue', hex: '#2563eb', bgClass: 'bg-blue-600', ringClass: 'ring-blue-600' },
  { name: 'Purple', value: 'purple', hex: '#7c3aed', bgClass: 'bg-purple-600', ringClass: 'ring-purple-600' },
  { name: 'Emerald', value: 'emerald', hex: '#059669', bgClass: 'bg-emerald-600', ringClass: 'ring-emerald-600' },
  { name: 'Amber', value: 'amber', hex: '#d97706', bgClass: 'bg-amber-600', ringClass: 'ring-amber-600' },
  { name: 'Rose', value: 'rose', hex: '#e11d48', bgClass: 'bg-rose-600', ringClass: 'ring-rose-600' },
  { name: 'Slate', value: 'slate', hex: '#475569', bgClass: 'bg-slate-600', ringClass: 'ring-slate-600' },
];

export default function CreateTeamPage() {
  const router = useRouter();

  // Form State
  const [teamName, setTeamName] = useState('Development Team');
  const [teamCode, setTeamCode] = useState('DEV');
  const [description, setDescription] = useState(
    'Core software development team responsible for full-stack and cloud apps.'
  );
  const [department, setDepartment] = useState('Development');
  const [teamLead, setTeamLead] = useState('Himanshu Chavda');
  const [selectedColor, setSelectedColor] = useState('blue');

  // Members Management
  const [members, setMembers] = useState<AssignedMember[]>(initialAssigned);
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>([1, 2, 3, 4]);

  // Additional Settings
  const [projectAccess, setProjectAccess] = useState('All Projects');
  const [visibility, setVisibility] = useState('Visible to all relevant departments');
  const [teamNotes, setTeamNotes] = useState('');

  const [loading, setLoading] = useState(false);

  const handleRemoveMember = (id: number) => {
    setMembers((prev) => prev.filter((m) => m.id !== id));
    setSelectedMemberIds((prev) => prev.filter((mid) => mid !== id));
  };

  const handleAddMemberPrompt = () => {
    const name = prompt('Enter team member full name:');
    if (!name) return;
    const newM: AssignedMember = {
      id: Date.now(),
      name,
      email: `${name.toLowerCase().replace(/\s+/g, '.')}@netsecinfotech.com`,
      designation: 'Software Engineer',
      department,
      tags: ['New Member'],
      initials: name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase(),
      bg: 'bg-blue-600',
    };
    setMembers([...members, newM]);
  };

  const handleAddTag = (memberId: number) => {
    const tag = prompt('Enter new tag for member (e.g. Docker, DevOps):');
    if (!tag) return;
    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, tags: [...m.tags, tag] } : m))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    showGlobalToast('Team Created', `Team "${teamName}" created successfully!`, 'success');
    setTimeout(() => {
      setLoading(false);
      router.push('/team/view');
    }, 600);
  };

  const currentColorObj = teamColors.find((c) => c.value === selectedColor) || teamColors[0];

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-4 sm:p-6 lg:p-7 space-y-5 max-w-[1600px] w-full mx-auto">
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
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Create Team</h1>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Set up a new operational unit, allocate members, and establish governance.
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5 self-start sm:self-auto">
            <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
            <span>&gt;</span>
            <Link href="/team" className="hover:text-blue-600 transition-colors">Team</Link>
            <span>&gt;</span>
            <span className="text-blue-600 font-semibold">Create Team</span>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (8 cols) */}
            <div className="lg:col-span-8 space-y-6">
              {/* 1. Team Information */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-5">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                    1. Team Information
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Define the core identity, department ownership, and leadership for this squad.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Team Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Development Team"
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Team Code
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. DEV"
                      value={teamCode}
                      onChange={(e) => setTeamCode(e.target.value.toUpperCase())}
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-mono font-bold"
                    />
                  </div>
                </div>

                {/* Description with character counter */}
                <div className="text-xs">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-slate-700 font-semibold">
                      Description <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {description.length} / 500
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 leading-relaxed text-slate-800"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Department <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="w-full appearance-none px-3.5 py-2.5 pr-8 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                      >
                        <option value="Development">Development</option>
                        <option value="Design">Design</option>
                        <option value="Management">Management</option>
                        <option value="Marketing">Marketing</option>
                        <option value="Support">Support</option>
                        <option value="Operations">Operations</option>
                        <option value="Sales">Sales</option>
                        <option value="Human Resources">Human Resources</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Team Lead <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={teamLead}
                        onChange={(e) => setTeamLead(e.target.value)}
                        className="w-full appearance-none px-3.5 py-2.5 pr-8 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                      >
                        <option value="Himanshu Chavda">Himanshu Chavda (Lead Developer)</option>
                        <option value="Rahul Patel">Rahul Patel (Senior Developer)</option>
                        <option value="Karan Shah">Karan Shah (Design Lead)</option>
                        <option value="Amit Trivedi">Amit Trivedi (Support Lead)</option>
                        <option value="Sneha Mehta">Sneha Mehta (Marketing Lead)</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Team Color & Icon */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs text-slate-700 font-semibold mb-2">
                      Team Color
                    </label>
                    <div className="flex items-center gap-3">
                      {teamColors.map((color) => {
                        const isSelected = selectedColor === color.value;
                        return (
                          <button
                            type="button"
                            key={color.value}
                            onClick={() => setSelectedColor(color.value)}
                            className={`w-7 h-7 rounded-full ${color.bgClass} transition-all flex items-center justify-center ${
                              isSelected ? 'ring-4 ring-offset-2 ring-blue-500 scale-110 shadow-sm' : 'hover:scale-105'
                            }`}
                            title={color.name}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-700 font-semibold mb-2">
                      Team Icon
                    </label>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                        <Users className="w-5 h-5" />
                      </div>
                      <button
                        type="button"
                        onClick={() => alert('Icon picker: Users icon selected.')}
                        className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl shadow-2xs"
                      >
                        Change Icon
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Add Team Members */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                      2. Add Team Members
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Assign members and specify contextual team tags.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddMemberPrompt}
                    className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 w-fit"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add Members</span>
                  </button>
                </div>

                {/* Table of Members */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/75 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        <th className="py-2.5 px-3 w-8">
                          <input
                            type="checkbox"
                            checked={selectedMemberIds.length === members.length}
                            onChange={(e) =>
                              setSelectedMemberIds(
                                e.target.checked ? members.map((m) => m.id) : []
                              )
                            }
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                        </th>
                        <th className="py-2.5 px-3">Name</th>
                        <th className="py-2.5 px-3">Designation</th>
                        <th className="py-2.5 px-3">Department</th>
                        <th className="py-2.5 px-3">Tags</th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {members.map((member) => (
                        <tr key={member.id} className="hover:bg-slate-50/60">
                          <td className="py-3 px-3">
                            <input
                              type="checkbox"
                              checked={selectedMemberIds.includes(member.id)}
                              onChange={() =>
                                setSelectedMemberIds((prev) =>
                                  prev.includes(member.id)
                                    ? prev.filter((i) => i !== member.id)
                                    : [...prev, member.id]
                                )
                              }
                              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-7 h-7 rounded-full flex items-center justify-center text-white text-[11px] font-bold ${member.bg}`}
                              >
                                {member.initials}
                              </div>
                              <div>
                                <p className="font-semibold text-slate-900 leading-tight">
                                  {member.name}
                                </p>
                                <p className="text-[10px] text-slate-400 mt-0.5">
                                  {member.email}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-slate-700 font-medium">
                            {member.designation}
                          </td>
                          <td className="py-3 px-3 text-slate-500">
                            {member.department}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-wrap items-center gap-1">
                              {member.tags.map((tg) => (
                                <span
                                  key={tg}
                                  className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-medium"
                                >
                                  {tg}
                                </span>
                              ))}
                              <button
                                type="button"
                                onClick={() => handleAddTag(member.id)}
                                className="px-1.5 py-0.5 border border-dashed border-slate-300 hover:border-blue-400 hover:text-blue-600 text-slate-400 rounded text-[10px] font-medium"
                              >
                                + Add Tag
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(member.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Remove"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Right Column (4 cols) */}
            <div className="lg:col-span-4 space-y-6">
              {/* Live Team Preview Card */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                    <span>Team Preview</span>
                  </h3>
                  <span className="text-[11px] text-slate-400">Live Card View</span>
                </div>

                {/* Preview Box */}
                <div className="border border-slate-200 rounded-2xl p-5 bg-white shadow-xs space-y-4 hover:border-blue-200 transition-all">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 bg-blue-100 text-blue-700 rounded-lg text-xs font-bold">
                      {teamCode || 'TEAM'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Active
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-slate-900 text-base">
                        {teamName || 'New Team'}
                      </h4>
                      <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                        {members.length} Members
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">
                      {description || 'Team description will appear here...'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px]">
                      Backend
                    </span>
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px]">
                      Frontend
                    </span>
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px]">
                      React
                    </span>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px] font-bold">
                        HC
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-900 leading-tight">
                          {teamLead}
                        </p>
                        <p className="text-[10px] text-slate-400">Team Lead</p>
                      </div>
                    </div>

                    <div className="flex items-center -space-x-1.5">
                      {members.slice(0, 3).map((m, i) => (
                        <div
                          key={i}
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-white text-[9px] font-bold border border-white ${m.bg}`}
                        >
                          {m.initials}
                        </div>
                      ))}
                      {members.length > 3 && (
                        <div className="w-6 h-6 rounded-full bg-slate-100 border border-white text-slate-600 flex items-center justify-center text-[9px] font-bold">
                          +{members.length - 3}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Additional Settings */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-4 text-xs">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                    3. Additional Settings
                  </h3>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Default Project Access
                  </label>
                  <div className="relative">
                    <select
                      value={projectAccess}
                      onChange={(e) => setProjectAccess(e.target.value)}
                      className="w-full appearance-none px-3.5 py-2.5 pr-8 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                    >
                      <option value="All Projects">All Projects</option>
                      <option value="Assigned Projects Only">Assigned Projects Only</option>
                      <option value="None">None</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Visibility
                  </label>
                  <div className="relative">
                    <select
                      value={visibility}
                      onChange={(e) => setVisibility(e.target.value)}
                      className="w-full appearance-none px-3.5 py-2.5 pr-8 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                    >
                      <option value="Visible to all relevant departments">
                        Visible to all relevant departments
                      </option>
                      <option value="Public to company">Public to company</option>
                      <option value="Private / Restricted">Private / Restricted</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Team Notes
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Enter any internal directives or guidelines..."
                    value={teamNotes}
                    onChange={(e) => setTeamNotes(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800"
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <Link
                    href="/team/view"
                    className="px-4 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold rounded-xl transition-all shadow-2xs"
                  >
                    Cancel
                  </Link>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition-all shadow-xs"
                  >
                    {loading ? 'Creating...' : 'Create Team'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      </main>
    </>
  );
}
