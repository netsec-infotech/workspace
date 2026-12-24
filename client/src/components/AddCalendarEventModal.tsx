'use client';

import React, { useState } from 'react';
import {
  Calendar as CalendarIcon,
  X,
  Search,
  Users,
  Palmtree,
  Gift,
  GraduationCap,
  MoreHorizontal,
  Clock,
  MapPin,
  Bell,
  Globe,
  Repeat,
  Paperclip,
  Mail,
  Link as LinkIcon,
  Star,
  MessageSquare,
  Plus,
  Check,
} from 'lucide-react';
import { showGlobalToast } from '@/components/Header';

interface AddCalendarEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  onEventCreated?: (event: any) => void;
}

export type EventType = 'Meeting' | 'Leave' | 'Holiday' | 'Birthday' | 'Training' | 'Other';

interface Participant {
  id: string;
  name: string;
  avatar: string;
  role: string;
}

const defaultParticipants: Participant[] = [
  {
    id: '1',
    name: 'Himanshu Chavda',
    avatar: '',
    role: 'Lead Architect',
  },
  {
    id: '2',
    name: 'Neha Sharma',
    avatar: '',
    role: 'HR Lead',
  },
  {
    id: '3',
    name: 'Rahul Patel',
    avatar: '',
    role: 'Team Lead',
  },
];

const availableParticipants: Participant[] = [
  {
    id: '4',
    name: 'Pooja Verma',
    avatar: '',
    role: 'Finance Head',
  },
  {
    id: '5',
    name: 'Amit Mehta',
    avatar: '',
    role: 'Marketing Lead',
  },
  {
    id: '6',
    name: 'Karan Shah',
    avatar: '',
    role: 'Operations',
  },
];

export default function AddCalendarEventModal({
  isOpen,
  onClose,
  onEventCreated,
}: AddCalendarEventModalProps) {
  // Form State matching screenshot media_1791982562283_442f3285.png
  const [eventTitle, setEventTitle] = useState('Team Meeting');
  const [eventType, setEventType] = useState<EventType>('Meeting');
  const [description, setDescription] = useState(
    'Discuss project updates, review progress and plan next sprint.'
  );
  const [startDate, setStartDate] = useState('16 May 2024');
  const [startTime, setStartTime] = useState('10:00 AM');
  const [endDate, setEndDate] = useState('16 May 2024');
  const [endTime, setEndTime] = useState('11:00 AM');
  const [allDay, setAllDay] = useState(false);
  const [location, setLocation] = useState('Conference Room A');

  // Participants
  const [selectedParticipants, setSelectedParticipants] =
    useState<Participant[]>(defaultParticipants);
  const [showAddParticipantDropdown, setShowAddParticipantDropdown] = useState(false);

  // Settings
  const [reminder, setReminder] = useState('15 minutes before');
  const [visibility, setVisibility] = useState('Visible to selected participants');
  const [repeatEvent, setRepeatEvent] = useState('Does not repeat');

  // Additional options toggles
  const [sendInvitations, setSendInvitations] = useState(true);
  const [addToEmployeeCalendar, setAddToEmployeeCalendar] = useState(true);
  const [createMeetingLink, setCreateMeetingLink] = useState(false);
  const [markAsImportant, setMarkAsImportant] = useState(false);
  const [allowComments, setAllowComments] = useState(true);

  if (!isOpen) return null;

  const handleRemoveParticipant = (id: string) => {
    setSelectedParticipants((prev) => prev.filter((p) => p.id !== id));
  };

  const handleAddParticipant = (p: Participant) => {
    if (!selectedParticipants.some((item) => item.id === p.id)) {
      setSelectedParticipants((prev) => [...prev, p]);
    }
    setShowAddParticipantDropdown(false);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim()) {
      showGlobalToast?.('Please enter an event title', 'error');
      return;
    }

    const newEv = {
      id: Date.now().toString(),
      title: eventTitle,
      time: allDay ? 'All Day' : `${startTime} - ${endTime}`,
      dateStr: startDate,
      day: 16,
      month: 4, // May
      year: 2024,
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
          : 'purple',
      location,
      description,
      important: markAsImportant,
      participantsCount: selectedParticipants.length,
    };

    onEventCreated?.(newEv);
    showGlobalToast?.(`Event "${eventTitle}" created successfully!`, 'success');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 lg:p-6 overflow-y-auto animate-in fade-in">
      <div className="bg-white rounded-3xl max-w-5xl w-full shadow-2xl border border-slate-100 overflow-hidden my-auto max-h-[95vh] flex flex-col font-sans">
        {/* MODAL HEADER */}
        <div className="p-5 sm:p-6 pb-4 flex items-center justify-between border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <CalendarIcon className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                Add Event
              </h2>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Create a new event for your team calendar
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* MODAL BODY (TWO COLUMNS) */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* ======================================================== */}
            {/* LEFT COLUMN: SECTION 1 - EVENT INFORMATION (7 cols) */}
            {/* ======================================================== */}
            <div className="lg:col-span-7 space-y-5">
              {/* Header Badge */}
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-full bg-[#155EEF] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                  1
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Event Information</h3>
                  <p className="text-xs text-slate-400">Set the basic details for the event</p>
                </div>
              </div>

              {/* Event Title */}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Event Title <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Enter event title (e.g. Team Meeting, Holiday, Training)"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 transition-all"
                  />
                </div>
              </div>

              {/* Event Type */}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Event Type <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {[
                    { type: 'Meeting', icon: Users, color: 'text-blue-600', activeBg: 'bg-blue-50/80 border-blue-600 text-blue-700' },
                    { type: 'Leave', icon: Palmtree, color: 'text-emerald-600', activeBg: 'bg-emerald-50/80 border-emerald-600 text-emerald-700' },
                    { type: 'Holiday', icon: CalendarIcon, color: 'text-rose-600', activeBg: 'bg-rose-50/80 border-rose-600 text-rose-700' },
                    { type: 'Birthday', icon: Gift, color: 'text-amber-500', activeBg: 'bg-amber-50/80 border-amber-500 text-amber-700' },
                    { type: 'Training', icon: GraduationCap, color: 'text-purple-600', activeBg: 'bg-purple-50/80 border-purple-600 text-purple-700' },
                    { type: 'Other', icon: MoreHorizontal, color: 'text-slate-600', activeBg: 'bg-slate-100 border-slate-500 text-slate-800' },
                  ].map((item) => {
                    const isSelected = eventType === item.type;
                    const IconComp = item.icon;
                    return (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => setEventType(item.type as EventType)}
                        className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                          isSelected
                            ? `${item.activeBg} font-bold ring-2 ring-blue-500/10`
                            : 'bg-slate-50/60 border-slate-200/80 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <IconComp className={`w-4 h-4 mb-1 ${item.color}`} />
                        <span className="text-[11px]">{item.type}</span>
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
                  placeholder="Add event description, agenda or additional details..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 resize-none transition-all"
                />
              </div>

              {/* Date & Time */}
              <div className="space-y-3">
                <label className="text-xs font-semibold text-slate-700 block">Date &amp; Time</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {/* Start Date */}
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block mb-1">
                      Start Date <span className="text-rose-500">*</span>
                    </span>
                    <div className="relative">
                      <CalendarIcon className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="w-full pl-9 pr-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  {/* Start Time */}
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block mb-1">
                      Start Time
                    </span>
                    <div className="relative">
                      <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={startTime}
                        disabled={allDay}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-full pl-9 pr-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {/* End Date */}
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block mb-1">
                      End Date <span className="text-rose-500">*</span>
                    </span>
                    <div className="relative">
                      <CalendarIcon className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="w-full pl-9 pr-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  {/* End Time */}
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 block mb-1">
                      End Time
                    </span>
                    <div className="relative">
                      <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={endTime}
                        disabled={allDay}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="w-full pl-9 pr-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                      />
                    </div>
                  </div>
                </div>

                {/* All Day Checkbox */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="allDayCheck"
                    checked={allDay}
                    onChange={(e) => setAllDay(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-0 cursor-pointer"
                  />
                  <label htmlFor="allDayCheck" className="text-xs text-slate-700 cursor-pointer">
                    <span className="font-semibold">All Day Event</span>{' '}
                    <span className="text-slate-400 text-[11px]">(Mark this if the event is for the full day)</span>
                  </label>
                </div>
              </div>

              {/* Location */}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Location
                </label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Enter location (Office, Meeting Room, Google Meet link, etc.)"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Add Participants */}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Add Participants
                </label>
                <div className="relative mb-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search and select employees, departments or teams..."
                    onFocus={() => setShowAddParticipantDropdown(true)}
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* Participant Dropdown if focused */}
                {showAddParticipantDropdown && (
                  <div className="mb-2 p-2 bg-white rounded-xl border border-slate-200 shadow-md space-y-1">
                    <span className="text-[10px] font-semibold text-slate-400 block px-2">
                      Available Employees
                    </span>
                    {availableParticipants.map((ap) => (
                      <div
                        key={ap.id}
                        onClick={() => handleAddParticipant(ap)}
                        className="flex items-center justify-between p-1.5 hover:bg-slate-50 rounded-lg cursor-pointer text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <img
                            src={ap.avatar}
                            alt={ap.name}
                            className="w-6 h-6 rounded-full object-cover"
                          />
                          <span className="font-semibold text-slate-800">{ap.name}</span>
                          <span className="text-[10px] text-slate-400">({ap.role})</span>
                        </div>
                        <Plus className="w-3.5 h-3.5 text-blue-600" />
                      </div>
                    ))}
                  </div>
                )}

                {/* Participant Pills */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {selectedParticipants.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-medium"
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
                        className="hover:text-rose-600 cursor-pointer ml-0.5"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowAddParticipantDropdown(!showAddParticipantDropdown)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-dashed border-slate-300 text-blue-600 text-xs font-semibold hover:bg-blue-50 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add More</span>
                  </button>
                </div>
              </div>

              {/* Bottom 2-column strip: Reminder, Visibility, Repeat, Attachments */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                {/* Column 1: Reminder & Visibility */}
                <div className="space-y-3">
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

                {/* Column 2: Repeat & Attachments */}
                <div className="space-y-3">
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

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Attachments (Optional)
                    </label>
                    <div className="border border-dashed border-slate-200 rounded-xl p-2.5 bg-slate-50/60 hover:bg-slate-50 transition-colors text-center cursor-pointer">
                      <div className="flex items-center justify-center gap-1.5 text-blue-600 font-semibold text-xs">
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>Drag &amp; drop files here or click to upload</span>
                      </div>
                      <span className="text-[10px] text-slate-400 block mt-0.5">
                        Supports PDF, DOC, PPT, JPG, PNG (Max 10MB)
                      </span>
                    </div>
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
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-[#155EEF] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                    2
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Event Preview</h3>
                    <p className="text-xs text-slate-400">
                      See how your event will appear on the calendar
                    </p>
                  </div>
                </div>

                {/* LIVE PREVIEW CARD */}
                <div className="bg-[#F8FAFC] rounded-2xl p-4.5 border border-blue-100/80 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
                      <Users className="w-5 h-5" />
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">
                      {eventType}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-base font-bold text-slate-900 leading-snug">
                      {eventTitle || 'Untitled Event'}
                    </h4>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-medium">Thu, {startDate}</span>
                      <span>•</span>
                      <Clock className="w-3.5 h-3.5 text-slate-400 ml-1" />
                      <span className="font-medium">
                        {allDay ? 'All Day' : `${startTime} - ${endTime}`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-medium">{location || 'No location set'}</span>
                      <span>•</span>
                      <Users className="w-3.5 h-3.5 text-slate-400 ml-1" />
                      <span className="font-medium">
                        {selectedParticipants.length} participants
                      </span>
                    </div>
                  </div>

                  {description && (
                    <p className="text-xs text-slate-500 leading-relaxed pt-1 border-t border-slate-200/60">
                      {description}
                    </p>
                  )}
                </div>
              </div>

              {/* SECTION 3: ADDITIONAL OPTIONS */}
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-[#155EEF] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                    3
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Additional Options</h3>
                    <p className="text-xs text-slate-400">Set more options for the event</p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {/* Toggle 1: Send Invitations */}
                  <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 bg-white hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-slate-50 text-slate-600 flex items-center justify-center">
                        <Mail className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 block leading-tight">
                          Send Invitations
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Send email invitations to all participants
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSendInvitations(!sendInvitations)}
                      className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                        sendInvitations ? 'bg-[#155EEF]' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                          sendInvitations ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Toggle 2: Add to Employee Calendar */}
                  <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 bg-white hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-slate-50 text-slate-600 flex items-center justify-center">
                        <CalendarIcon className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 block leading-tight">
                          Add to Employee Calendar
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Show this event in selected employees&apos; calendars
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAddToEmployeeCalendar(!addToEmployeeCalendar)}
                      className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                        addToEmployeeCalendar ? 'bg-[#155EEF]' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                          addToEmployeeCalendar ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Toggle 3: Create Teams / Google Meet Link */}
                  <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 bg-white hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-slate-50 text-slate-600 flex items-center justify-center">
                        <LinkIcon className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 block leading-tight">
                          Create Teams / Google Meet Link
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Automatically generate meeting link
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCreateMeetingLink(!createMeetingLink)}
                      className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                        createMeetingLink ? 'bg-[#155EEF]' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                          createMeetingLink ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Toggle 4: Mark as Important */}
                  <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 bg-white hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-slate-50 text-slate-600 flex items-center justify-center">
                        <Star className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 block leading-tight">
                          Mark as Important
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Highlight this event on calendar
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMarkAsImportant(!markAsImportant)}
                      className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                        markAsImportant ? 'bg-[#155EEF]' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                          markAsImportant ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Toggle 5: Allow Comments */}
                  <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 bg-white hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-slate-50 text-slate-600 flex items-center justify-center">
                        <MessageSquare className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 block leading-tight">
                          Allow Comments
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Let participants add comments or notes
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAllowComments(!allowComments)}
                      className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                        allowComments ? 'bg-[#155EEF]' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                          allowComments ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* MODAL FOOTER */}
        <div className="p-4 sm:p-5 bg-white border-t border-slate-100 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCreateSubmit}
            className="inline-flex items-center gap-2 bg-[#155EEF] hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Event</span>
          </button>
        </div>
      </div>
    </div>
  );
}
