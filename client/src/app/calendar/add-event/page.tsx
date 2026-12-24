'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import {
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Users,
  Palmtree,
  Gift,
  GraduationCap,
  MoreHorizontal,
  Bell,
  Globe,
  Repeat,
  Paperclip,
  Mail,
  Link as LinkIcon,
  Star,
  MessageSquare,
  Plus,
  ArrowLeft,
  X,
  Search,
  Check,
  ChevronRight,
  UploadCloud,
  FileText,
} from 'lucide-react';

export type EventType = 'Meeting' | 'Leave' | 'Holiday' | 'Birthday' | 'Training' | 'Other';

interface Participant {
  id: string;
  name: string;
  avatar: string;
  role: string;
  dept: string;
}

const defaultParticipants: Participant[] = [
  {
    id: '1',
    name: 'Himanshu Chavda',
    avatar: '',
    role: 'Lead Architect',
    dept: 'Engineering',
  },
  {
    id: '2',
    name: 'Neha Sharma',
    avatar: '',
    role: 'HR Lead',
    dept: 'HR',
  },
  {
    id: '3',
    name: 'Rahul Patel',
    avatar: '',
    role: 'Team Lead',
    dept: 'Backend',
  },
];

const availableParticipants: Participant[] = [
  {
    id: '4',
    name: 'Pooja Verma',
    avatar: '',
    role: 'Finance Head',
    dept: 'Accounts',
  },
  {
    id: '5',
    name: 'Amit Mehta',
    avatar: '',
    role: 'Marketing Lead',
    dept: 'Marketing',
  },
  {
    id: '6',
    name: 'Karan Shah',
    avatar: '',
    role: 'Operations Lead',
    dept: 'Ops',
  },
  {
    id: '7',
    name: 'Sneha Rao',
    avatar: '',
    role: 'UI/UX Designer',
    dept: 'Design',
  },
];

export default function AddEventPage() {
  const router = useRouter();

  // Basic Details
  const [eventTitle, setEventTitle] = useState('Team Sprint Sync & Roadmap');
  const [eventType, setEventType] = useState<EventType>('Meeting');
  const [description, setDescription] = useState(
    'Discuss Q4 product updates, review sprint velocity, unblock dependencies and plan the upcoming sprint goals.'
  );

  // Date & Time
  const [startDate, setStartDate] = useState('2026-10-29');
  const [startTime, setStartTime] = useState('10:00 AM');
  const [endDate, setEndDate] = useState('2026-10-29');
  const [endTime, setEndTime] = useState('11:30 AM');
  const [allDay, setAllDay] = useState(false);
  const [location, setLocation] = useState('Conference Room A / Google Meet');

  // Participants
  const [selectedParticipants, setSelectedParticipants] = useState<Participant[]>(defaultParticipants);
  const [searchParticipantQuery, setSearchParticipantQuery] = useState('');
  const [showAddParticipantDropdown, setShowAddParticipantDropdown] = useState(false);

  // Settings
  const [reminder, setReminder] = useState('15 minutes before');
  const [visibility, setVisibility] = useState('Visible to selected participants');
  const [repeatEvent, setRepeatEvent] = useState('Does not repeat');

  // Additional options toggles
  const [sendInvitations, setSendInvitations] = useState(true);
  const [addToEmployeeCalendar, setAddToEmployeeCalendar] = useState(true);
  const [createMeetingLink, setCreateMeetingLink] = useState(true);
  const [markAsImportant, setMarkAsImportant] = useState(false);
  const [allowComments, setAllowComments] = useState(true);

  // Files
  const [attachments, setAttachments] = useState<string[]>([
    'Sprint_Agenda_Q4.pdf',
    'Roadmap_Deck.pptx',
  ]);

  const handleRemoveParticipant = (id: string) => {
    setSelectedParticipants((prev) => prev.filter((p) => p.id !== id));
  };

  const handleAddParticipant = (p: Participant) => {
    if (!selectedParticipants.some((item) => item.id === p.id)) {
      setSelectedParticipants((prev) => [...prev, p]);
    }
    setShowAddParticipantDropdown(false);
    setSearchParticipantQuery('');
  };

  const filteredAvailable = availableParticipants.filter(
    (ap) =>
      !selectedParticipants.some((sp) => sp.id === ap.id) &&
      (ap.name.toLowerCase().includes(searchParticipantQuery.toLowerCase()) ||
        ap.role.toLowerCase().includes(searchParticipantQuery.toLowerCase()) ||
        ap.dept.toLowerCase().includes(searchParticipantQuery.toLowerCase()))
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const fileName = e.target.files[0].name;
      setAttachments((prev) => [...prev, fileName]);
      showGlobalToast?.(`Attached: ${fileName}`, 'info');
    }
  };

  const handleRemoveAttachment = (name: string) => {
    setAttachments((prev) => prev.filter((f) => f !== name));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!eventTitle.trim()) {
      showGlobalToast?.('Please enter an event title', 'error');
      return;
    }

    // Parse date for calendar integration
    const dateObj = new Date(startDate || '2026-10-29');
    const day = isNaN(dateObj.getDate()) ? 29 : dateObj.getDate();
    const month = isNaN(dateObj.getMonth()) ? 9 : dateObj.getMonth();
    const year = isNaN(dateObj.getFullYear()) ? 2026 : dateObj.getFullYear();

    const newCalendarEvent = {
      id: Date.now().toString(),
      title: eventTitle.trim(),
      time: allDay ? 'All Day' : `${startTime} - ${endTime}`,
      dateStr: startDate,
      day: day,
      month: month,
      year: year,
      type: eventType.toLowerCase(),
      color:
        eventType === 'Meeting'
          ? 'blue'
          : eventType === 'Leave'
          ? 'green'
          : eventType === 'Holiday'
          ? 'red'
          : eventType === 'Birthday'
          ? 'orange'
          : eventType === 'Training'
          ? 'purple'
          : 'blue',
      location: location || 'Head Office',
      description: description,
      allDay: allDay,
      important: markAsImportant,
      participantsCount: selectedParticipants.length,
      reminder,
      visibility,
      repeatEvent,
      sendInvitations,
      addToEmployeeCalendar,
      createMeetingLink,
      allowComments,
      attachments,
    };

    // Store in localStorage for instant sync with Calendar page
    try {
      const existing = localStorage.getItem('netsec_calendar_events');
      const eventsList = existing ? JSON.parse(existing) : [];
      eventsList.unshift(newCalendarEvent);
      localStorage.setItem('netsec_calendar_events', JSON.stringify(eventsList));
    } catch (err) {
      console.error('Failed to save to localStorage:', err);
    }

    showGlobalToast?.(`Event "${eventTitle}" created successfully!`, 'success');
    router.push('/calendar');
  };

  const handleReset = () => {
    setEventTitle('');
    setDescription('');
    setLocation('');
    setSelectedParticipants(defaultParticipants);
    setMarkAsImportant(false);
  };

  return (
    <>
      <Header
        title="Add Event"
        subtitle="Create a new event for your team calendar"
      />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1720px] w-full mx-auto font-sans">
        {/* TOP BAR / BREADCRUMB */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/calendar"
              className="w-10 h-10 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-colors shadow-2xs"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
                <Link href="/" className="hover:text-blue-600 transition-colors">
                  Home
                </Link>
                <ChevronRight className="w-3 h-3" />
                <Link href="/calendar" className="hover:text-blue-600 transition-colors">
                  Calendar
                </Link>
                <ChevronRight className="w-3 h-3" />
                <span className="text-slate-900 font-semibold">Add Event</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
                Add Event
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 font-medium">
                Create a new event, meeting, or milestone for your team calendar
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-center">
            <Link
              href="/calendar"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold shadow-2xs transition-all cursor-pointer"
            >
              <CalendarIcon className="w-4 h-4 text-slate-500" />
              <span>View Calendar</span>
            </Link>
          </div>
        </div>

        {/* MAIN FORM CARD */}
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-8 space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* ======================================================== */}
            {/* LEFT COLUMN: SECTION 1 - EVENT INFORMATION (7 cols) */}
            {/* ======================================================== */}
            <div className="lg:col-span-7 space-y-6">
              {/* Header Badge */}
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-full bg-[#155EEF] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                  1
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Event Information</h3>
                  <p className="text-xs text-slate-500">Set the title, category, timings and participants</p>
                </div>
              </div>

              {/* Event Title */}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Event Title <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <FileText className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    placeholder="Enter event title (e.g. Sprint Planning, Company Town Hall, Training)"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50/70 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 transition-all"
                  />
                </div>
              </div>

              {/* Event Type Grid */}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Event Type <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {[
                    {
                      type: 'Meeting',
                      icon: Users,
                      color: 'text-blue-600',
                      bg: 'bg-blue-50/70',
                      active: 'bg-blue-50 border-blue-600 text-blue-700 ring-2 ring-blue-500/15',
                    },
                    {
                      type: 'Leave',
                      icon: Palmtree,
                      color: 'text-emerald-600',
                      bg: 'bg-emerald-50/70',
                      active: 'bg-emerald-50 border-emerald-600 text-emerald-700 ring-2 ring-emerald-500/15',
                    },
                    {
                      type: 'Holiday',
                      icon: CalendarIcon,
                      color: 'text-rose-600',
                      bg: 'bg-rose-50/70',
                      active: 'bg-rose-50 border-rose-600 text-rose-700 ring-2 ring-rose-500/15',
                    },
                    {
                      type: 'Birthday',
                      icon: Gift,
                      color: 'text-amber-500',
                      bg: 'bg-amber-50/70',
                      active: 'bg-amber-50 border-amber-500 text-amber-700 ring-2 ring-amber-500/15',
                    },
                    {
                      type: 'Training',
                      icon: GraduationCap,
                      color: 'text-purple-600',
                      bg: 'bg-purple-50/70',
                      active: 'bg-purple-50 border-purple-600 text-purple-700 ring-2 ring-purple-500/15',
                    },
                    {
                      type: 'Other',
                      icon: MoreHorizontal,
                      color: 'text-slate-600',
                      bg: 'bg-slate-50/70',
                      active: 'bg-slate-100 border-slate-500 text-slate-800 ring-2 ring-slate-500/15',
                    },
                  ].map((item) => {
                    const isSelected = eventType === item.type;
                    const IconComp = item.icon;
                    return (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => setEventType(item.type as EventType)}
                        className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all cursor-pointer ${
                          isSelected
                            ? `${item.active} font-bold shadow-xs`
                            : 'bg-slate-50/60 border-slate-200/90 text-slate-600 hover:bg-slate-100/80 hover:border-slate-300'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center mb-1.5 ${
                            isSelected ? 'bg-white shadow-xs' : 'bg-white/80'
                          }`}
                        >
                          <IconComp className={`w-4 h-4 ${item.color}`} />
                        </div>
                        <span className="text-xs font-semibold">{item.type}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Description
                </label>
                <textarea
                  rows={3}
                  placeholder="Add event description, agenda or meeting discussion notes..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3.5 bg-slate-50/70 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 resize-none transition-all"
                />
              </div>

              {/* Date & Time Grid */}
              <div className="space-y-3 bg-slate-50/50 rounded-2xl p-4 border border-slate-100">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 block">Date &amp; Time Schedule</label>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allDay}
                      onChange={(e) => setAllDay(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-0 cursor-pointer w-3.5 h-3.5"
                    />
                    <span className="text-xs font-semibold text-slate-700">All Day Event</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {/* Start Date */}
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                      Start Date <span className="text-rose-500">*</span>
                    </span>
                    <div className="relative">
                      <CalendarIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="w-full pl-9 pr-2.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  {/* Start Time */}
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                      Start Time
                    </span>
                    <div className="relative">
                      <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={startTime}
                        disabled={allDay}
                        onChange={(e) => setStartTime(e.target.value)}
                        placeholder="10:00 AM"
                        className="w-full pl-9 pr-2.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 disabled:opacity-50 disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  {/* End Date */}
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                      End Date <span className="text-rose-500">*</span>
                    </span>
                    <div className="relative">
                      <CalendarIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="date"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="w-full pl-9 pr-2.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  {/* End Time */}
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                      End Time
                    </span>
                    <div className="relative">
                      <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={endTime}
                        disabled={allDay}
                        onChange={(e) => setEndTime(e.target.value)}
                        placeholder="11:30 AM"
                        className="w-full pl-9 pr-2.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 disabled:opacity-50 disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Location */}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Location / Meeting Link
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Enter location (Office, Board Room, Google Meet link, etc.)"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50/70 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Add Participants */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 block">
                    Add Participants ({selectedParticipants.length})
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAddParticipantDropdown(!showAddParticipantDropdown)}
                    className="text-xs text-blue-600 font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{showAddParticipantDropdown ? 'Close List' : 'Browse Members'}</span>
                  </button>
                </div>

                <div className="relative mb-2.5">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search employees by name, role or department..."
                    value={searchParticipantQuery}
                    onChange={(e) => {
                      setSearchParticipantQuery(e.target.value);
                      if (!showAddParticipantDropdown) setShowAddParticipantDropdown(true);
                    }}
                    onFocus={() => setShowAddParticipantDropdown(true)}
                    className="w-full pl-9 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* Available Dropdown */}
                {showAddParticipantDropdown && (
                  <div className="mb-3 p-2 bg-white rounded-xl border border-slate-200 shadow-md space-y-1 max-h-48 overflow-y-auto">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block px-2 py-0.5">
                      Available Employees
                    </span>
                    {filteredAvailable.length === 0 ? (
                      <p className="text-xs text-slate-400 p-2 text-center">
                        No additional participants found.
                      </p>
                    ) : (
                      filteredAvailable.map((ap) => (
                        <div
                          key={ap.id}
                          onClick={() => handleAddParticipant(ap)}
                          className="flex items-center justify-between p-2 hover:bg-slate-50 rounded-lg cursor-pointer text-xs transition-colors"
                        >
                          <div className="flex items-center gap-2.5">
                            <img
                              src={ap.avatar}
                              alt={ap.name}
                              className="w-7 h-7 rounded-full object-cover"
                            />
                            <div>
                              <span className="font-semibold text-slate-800 block leading-tight">
                                {ap.name}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {ap.role} • {ap.dept}
                              </span>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-1 rounded-md">
                            <Plus className="w-3 h-3" />
                            Add
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Selected Participant Pills */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {selectedParticipants.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full bg-slate-100 border border-slate-200/70 text-slate-700 text-xs font-medium"
                    >
                      <img
                        src={p.avatar}
                        alt={p.name}
                        className="w-5 h-5 rounded-full object-cover"
                      />
                      <span>{p.name}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveParticipant(p.id)}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer ml-0.5 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowAddParticipantDropdown(!showAddParticipantDropdown)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-dashed border-slate-300 text-blue-600 text-xs font-semibold hover:bg-blue-50 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Member</span>
                  </button>
                </div>
              </div>

              {/* Bottom Strip: Reminder, Visibility, Repeat, Attachments */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                <div className="space-y-3">
                  {/* Reminder */}
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Reminder
                    </label>
                    <div className="relative">
                      <Bell className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <select
                        value={reminder}
                        onChange={(e) => setReminder(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="15 minutes before">15 minutes before</option>
                        <option value="30 minutes before">30 minutes before</option>
                        <option value="1 hour before">1 hour before</option>
                        <option value="1 day before">1 day before</option>
                      </select>
                    </div>
                  </div>

                  {/* Visibility */}
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Visibility
                    </label>
                    <div className="relative">
                      <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <select
                        value={visibility}
                        onChange={(e) => setVisibility(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="Visible to selected participants">
                          Visible to selected participants
                        </option>
                        <option value="Public (All Company)">Public (All Company)</option>
                        <option value="Private">Private</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  {/* Repeat Event */}
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Repeat Event
                    </label>
                    <div className="relative">
                      <Repeat className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <select
                        value={repeatEvent}
                        onChange={(e) => setRepeatEvent(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="Does not repeat">Does not repeat</option>
                        <option value="Daily">Daily</option>
                        <option value="Weekly">Weekly</option>
                        <option value="Monthly">Monthly</option>
                      </select>
                    </div>
                  </div>

                  {/* Attachments */}
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Attachments
                    </label>
                    <label className="block border border-dashed border-slate-300 hover:border-blue-400 rounded-xl p-2.5 bg-slate-50/70 hover:bg-blue-50/30 transition-all text-center cursor-pointer">
                      <input
                        type="file"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                      <div className="flex items-center justify-center gap-1.5 text-blue-600 font-semibold text-xs">
                        <UploadCloud className="w-3.5 h-3.5" />
                        <span>Upload or drag files</span>
                      </div>
                      <span className="text-[10px] text-slate-400 block mt-0.5">
                        PDF, DOCX, PPTX, PNG (Max 10MB)
                      </span>
                    </label>

                    {attachments.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {attachments.map((file) => (
                          <span
                            key={file}
                            className="inline-flex items-center gap-1 text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200"
                          >
                            <Paperclip className="w-2.5 h-2.5 text-slate-400" />
                            <span className="truncate max-w-[120px]">{file}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveAttachment(file)}
                              className="text-slate-400 hover:text-rose-500"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* ======================================================== */}
            {/* RIGHT COLUMN: SECTION 2 - PREVIEW & SECTION 3 - OPTIONS (5 cols) */}
            {/* ======================================================== */}
            <div className="lg:col-span-5 space-y-6">
              {/* SECTION 2: EVENT PREVIEW */}
              <div className="space-y-3">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-full bg-[#155EEF] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                    2
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Live Event Preview</h3>
                    <p className="text-xs text-slate-500">
                      Live preview of how your event will display on the calendar
                    </p>
                  </div>
                </div>

                {/* PREVIEW CARD */}
                <div className="bg-gradient-to-b from-blue-50/50 to-slate-50/50 rounded-2xl p-5 border border-blue-200/80 shadow-xs space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
                      {eventType === 'Meeting' && <Users className="w-5 h-5" />}
                      {eventType === 'Leave' && <Palmtree className="w-5 h-5" />}
                      {eventType === 'Holiday' && <CalendarIcon className="w-5 h-5" />}
                      {eventType === 'Birthday' && <Gift className="w-5 h-5" />}
                      {eventType === 'Training' && <GraduationCap className="w-5 h-5" />}
                      {eventType === 'Other' && <MoreHorizontal className="w-5 h-5" />}
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold ${
                        eventType === 'Meeting'
                          ? 'bg-blue-100 text-blue-700'
                          : eventType === 'Leave'
                          ? 'bg-emerald-100 text-emerald-700'
                          : eventType === 'Holiday'
                          ? 'bg-rose-100 text-rose-700'
                          : eventType === 'Birthday'
                          ? 'bg-amber-100 text-amber-700'
                          : eventType === 'Training'
                          ? 'bg-purple-100 text-purple-700'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {eventType}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-lg font-bold text-slate-900 leading-snug">
                      {eventTitle || 'Untitled Event'}
                    </h4>
                    {markAsImportant && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md mt-1 border border-amber-200">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        Important Event
                      </span>
                    )}
                  </div>

                  <div className="space-y-2 text-xs text-slate-600 bg-white rounded-xl p-3.5 border border-slate-200/80">
                    <div className="flex items-center gap-2">
                      <CalendarIcon className="w-4 h-4 text-blue-600 shrink-0" />
                      <span className="font-semibold text-slate-800">{startDate}</span>
                      <span>•</span>
                      <Clock className="w-4 h-4 text-blue-600 shrink-0 ml-1" />
                      <span className="font-medium text-slate-700">
                        {allDay ? 'All Day' : `${startTime} - ${endTime}`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="font-medium text-slate-700 truncate">
                        {location || 'No location set'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                      <div className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-medium text-slate-600">
                          {selectedParticipants.length} Participants
                        </span>
                      </div>
                      <div className="flex -space-x-1.5">
                        {selectedParticipants.slice(0, 4).map((p) => (
                          <img
                            key={p.id}
                            src={p.avatar}
                            alt={p.name}
                            className="w-6 h-6 rounded-full border-2 border-white object-cover"
                          />
                        ))}
                        {selectedParticipants.length > 4 && (
                          <span className="w-6 h-6 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold flex items-center justify-center border-2 border-white">
                            +{selectedParticipants.length - 4}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {description && (
                    <p className="text-xs text-slate-600 leading-relaxed bg-white rounded-xl p-3 border border-slate-200/80">
                      {description}
                    </p>
                  )}

                  <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-1">
                    <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200">
                      🔔 {reminder}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200">
                      🌐 {visibility}
                    </span>
                  </div>
                </div>
              </div>

              {/* SECTION 3: ADDITIONAL OPTIONS */}
              <div className="space-y-3">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-full bg-[#155EEF] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                    3
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Additional Options</h3>
                    <p className="text-xs text-slate-500">Configure notifications, links and privacy</p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {/* Toggle 1: Send Invitations */}
                  <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <Mail className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 block leading-tight">
                          Send Invitations
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Send email invitations to all participants
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSendInvitations(!sendInvitations)}
                      className={`w-10 h-6 flex items-center rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                        sendInvitations ? 'bg-[#155EEF]' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform ${
                          sendInvitations ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Toggle 2: Add to Employee Calendar */}
                  <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                        <CalendarIcon className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 block leading-tight">
                          Add to Employee Calendar
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Sync event into attendees&apos; personal calendars
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAddToEmployeeCalendar(!addToEmployeeCalendar)}
                      className={`w-10 h-6 flex items-center rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                        addToEmployeeCalendar ? 'bg-[#155EEF]' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform ${
                          addToEmployeeCalendar ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Toggle 3: Create Meeting Link */}
                  <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                        <LinkIcon className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 block leading-tight">
                          Create Video Meeting Link
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Automatically generate Google Meet / Teams link
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCreateMeetingLink(!createMeetingLink)}
                      className={`w-10 h-6 flex items-center rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                        createMeetingLink ? 'bg-[#155EEF]' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform ${
                          createMeetingLink ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Toggle 4: Mark as Important */}
                  <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                        <Star className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 block leading-tight">
                          Mark as Important
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Highlight this event prominently on the calendar
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMarkAsImportant(!markAsImportant)}
                      className={`w-10 h-6 flex items-center rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                        markAsImportant ? 'bg-[#155EEF]' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform ${
                          markAsImportant ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Toggle 5: Allow Comments */}
                  <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 block leading-tight">
                          Allow Comments
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Let participants write notes or reply to this event
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAllowComments(!allowComments)}
                      className={`w-10 h-6 flex items-center rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                        allowComments ? 'bg-[#155EEF]' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform ${
                          allowComments ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* FORM FOOTER ACTIONS */}
          <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
            <button
              type="button"
              onClick={handleReset}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer self-start sm:self-auto"
            >
              Reset Form
            </button>

            <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
              <Link
                href="/calendar"
                className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-all cursor-pointer text-center"
              >
                Cancel
              </Link>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 bg-[#155EEF] hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold shadow-md shadow-blue-600/20 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Event</span>
              </button>
            </div>
          </div>
        </form>
      </main>
    </>
  );
}
