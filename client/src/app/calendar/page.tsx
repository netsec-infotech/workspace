'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Header from '@/components/Header';
import AddCalendarEventModal from '@/components/AddCalendarEventModal';
import {
  ArrowLeft,
  Plus,
  Calendar as CalendarIcon,
  Users,
  CheckCircle2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  FileText,
  Edit2,
  Trash2,
  X,
  Check,
} from 'lucide-react';

interface CalendarEvent {
  id: string;
  title: string;
  time: string;
  dateStr: string; // e.g. '2026-10-15'
  day: number;
  month: number; // 9 = Oct (0-indexed)
  year: number;
  type: 'meeting' | 'deadline' | 'holiday' | 'event';
  color: string; // 'purple' | 'green' | 'blue' | 'orange' | 'red'
  allDay?: boolean;
  important?: boolean;
  location?: string;
  description?: string;
}

const initialEvents: CalendarEvent[] = [
  {
    id: '1',
    title: 'Team Meeting',
    time: '10:00 AM',
    dateStr: '2026-10-01',
    day: 1,
    month: 9,
    year: 2026,
    type: 'meeting',
    color: 'purple',
    description: 'Weekly team sprint check-in',
    location: 'Conference Room A',
  },
  {
    id: '2',
    title: 'Project Review',
    time: '11:30 AM',
    dateStr: '2026-10-03',
    day: 3,
    month: 9,
    year: 2026,
    type: 'deadline',
    color: 'green',
    description: 'Final milestone review for Evegah SaaS',
    location: 'Online Google Meet',
  },
  {
    id: '3',
    title: 'Client Call',
    time: '02:00 PM',
    dateStr: '2026-10-06',
    day: 6,
    month: 9,
    year: 2026,
    type: 'meeting',
    color: 'red',
    description: 'Quarterly review with PINA Engineering',
    location: 'Client HQ Vadodara',
  },
  {
    id: '4',
    title: 'API Integration...',
    time: '10:30 AM',
    dateStr: '2026-10-07',
    day: 7,
    month: 9,
    year: 2026,
    type: 'event',
    color: 'blue',
    description: 'Payment gateway API handshake verification',
    location: 'Dev Lab',
  },
  {
    id: '5',
    title: 'Design Discussion',
    time: '04:00 PM',
    dateStr: '2026-10-10',
    day: 10,
    month: 9,
    year: 2026,
    type: 'meeting',
    color: 'orange',
    description: 'Figma UI mockup review with Karan and Sneha',
    location: 'Design Studio',
  },
  {
    id: '6',
    title: 'Sprint Planning',
    time: '11:00 AM',
    dateStr: '2026-10-12',
    day: 12,
    month: 9,
    year: 2026,
    type: 'meeting',
    color: 'purple',
    description: 'Q4 Product Roadmap task distribution',
    location: 'Board Room',
  },
  {
    id: '7',
    title: 'Navchandi Yagna',
    time: 'All Day',
    dateStr: '2026-10-15',
    day: 15,
    month: 9,
    year: 2026,
    type: 'holiday',
    color: 'blue',
    allDay: true,
    important: true,
    location: 'Vadodara, Gujarat',
    description: 'Navchandi Yagna - From Rohit Vaghela',
  },
  {
    id: '8',
    title: 'Security Review',
    time: '03:00 PM - 04:00 PM',
    dateStr: '2026-10-17',
    day: 17,
    month: 9,
    year: 2026,
    type: 'event',
    color: 'blue',
    description: 'Server patch compliance audit with Priya',
    location: 'SOC Operations Desk',
  },
  {
    id: '9',
    title: 'Invoice Followup',
    time: '12:30 PM - 01:00 PM',
    dateStr: '2026-10-20',
    day: 20,
    month: 9,
    year: 2026,
    type: 'deadline',
    color: 'green',
    description: 'Monthly tax invoices settlement verification',
    location: 'Accounts Dept',
  },
  {
    id: '10',
    title: 'Client Presentation',
    time: '02:00 PM - 03:00 PM',
    dateStr: '2026-10-22',
    day: 22,
    month: 9,
    year: 2026,
    type: 'meeting',
    color: 'purple',
    description: 'NetSec Architecture presentation for Quantum FinTech',
    location: 'Main Auditorium',
  },
  {
    id: '11',
    title: 'Product Demo',
    time: '11:00 AM - 12:00 PM',
    dateStr: '2026-10-26',
    day: 26,
    month: 9,
    year: 2026,
    type: 'meeting',
    color: 'orange',
    description: 'Enterprise Client live feature walkthrough',
    location: 'Demo Theatre',
  },
  {
    id: '12',
    title: 'Quarterly Report',
    time: '04:00 PM',
    dateStr: '2026-10-29',
    day: 29,
    month: 9,
    year: 2026,
    type: 'deadline',
    color: 'red',
    description: 'Executive committee Q3 deliverables report',
    location: 'Executive Suite',
  },
];

export default function CalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[]>(initialEvents);
  const [selectedDay, setSelectedDay] = useState<number>(15);
  const [activeView, setActiveView] = useState<'Month' | 'Week' | 'Day' | 'List'>('Month');
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('netsec_calendar_events');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setEvents((prev) => {
            const ids = new Set(prev.map((e) => e.id));
            const newItems = parsed.filter((item: any) => !ids.has(item.id));
            return [...newItems, ...prev];
          });
        }
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  // New Event Form
  const [newEvent, setNewEvent] = useState({
    title: '',
    time: '10:00 AM',
    day: 15,
    type: 'meeting',
    location: 'Vadodara, Gujarat',
    description: '',
  });

  const selectedEvent = events.find((e) => e.day === selectedDay) || events[6];

  // Stats calculation
  const totalEvents = events.length;
  const meetingsCount = events.filter((e) => e.type === 'meeting').length;
  const deadlinesCount = events.filter((e) => e.type === 'deadline').length;
  const holidaysCount = events.filter((e) => e.type === 'holiday').length;

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEvent.title.trim()) return;

    const item: CalendarEvent = {
      id: Date.now().toString(),
      title: newEvent.title,
      time: newEvent.time,
      dateStr: `2026-10-${String(newEvent.day).padStart(2, '0')}`,
      day: Number(newEvent.day),
      month: 9,
      year: 2026,
      type: newEvent.type as any,
      color: newEvent.type === 'meeting' ? 'purple' : newEvent.type === 'deadline' ? 'green' : 'blue',
      location: newEvent.location,
      description: newEvent.description,
    };

    setEvents((prev) => [...prev, item]);
    setSelectedDay(Number(newEvent.day));
    setShowAddModal(false);
    setNewEvent({
      title: '',
      time: '10:00 AM',
      day: 15,
      type: 'meeting',
      location: 'Vadodara, Gujarat',
      description: '',
    });
  };

  const handleDeleteSelected = () => {
    if (!selectedEvent) return;
    if (confirm(`Delete event "${selectedEvent.title}"?`)) {
      setEvents((prev) => prev.filter((e) => e.id !== selectedEvent.id));
    }
  };

  // Color mapper helper for badges
  const getBadgeStyle = (color: string) => {
    switch (color) {
      case 'purple':
        return 'bg-purple-50 text-purple-700 border-purple-100 dot-purple';
      case 'green':
        return 'bg-emerald-50 text-emerald-700 border-emerald-100 dot-emerald';
      case 'blue':
        return 'bg-blue-50 text-blue-700 border-blue-100 dot-blue';
      case 'orange':
        return 'bg-amber-50 text-amber-700 border-amber-100 dot-amber';
      case 'red':
        return 'bg-rose-50 text-rose-700 border-rose-100 dot-rose';
      default:
        return 'bg-blue-50 text-blue-700 border-blue-100';
    }
  };

  const getDotColor = (color: string) => {
    switch (color) {
      case 'purple':
        return 'bg-purple-600';
      case 'green':
        return 'bg-emerald-600';
      case 'blue':
        return 'bg-blue-600';
      case 'orange':
        return 'bg-amber-500';
      case 'red':
        return 'bg-rose-600';
      default:
        return 'bg-blue-600';
    }
  };

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-6 md:p-8 space-y-6 max-w-[1700px] w-full mx-auto">
        {/* Top Header & Breadcrumbs matching screenshot */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="w-10 h-10 flex items-center justify-center rounded-2xl border border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Calendar</h1>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                View and manage meetings, tasks, deadlines and important events.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 self-start sm:self-center">
            <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
              <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
              <span>&gt;</span>
              <span className="text-slate-900 font-semibold">Calendar</span>
            </div>

            <Link
              href="/calendar/add-event"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-md shadow-blue-600/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Event</span>
            </Link>
          </div>
        </div>

        {/* 4 Metric Cards matching screenshot */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Total Events */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <CalendarIcon className="w-6 h-6 stroke-[1.8]" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-slate-900 leading-tight">{totalEvents}</h3>
              <p className="text-xs text-slate-400 font-medium mt-0.5">Total Events</p>
            </div>
          </div>

          {/* Meetings */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Users className="w-6 h-6 stroke-[1.8]" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-slate-900 leading-tight">{meetingsCount}</h3>
              <p className="text-xs text-slate-400 font-medium mt-0.5">Meetings</p>
            </div>
          </div>

          {/* Deadlines */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6 stroke-[1.8]" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-slate-900 leading-tight">{deadlinesCount}</h3>
              <p className="text-xs text-slate-400 font-medium mt-0.5">Deadlines</p>
            </div>
          </div>

          {/* Holidays */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <CalendarDays className="w-6 h-6 stroke-[1.8]" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-slate-900 leading-tight">{holidaysCount}</h3>
              <p className="text-xs text-slate-400 font-medium mt-0.5">Holidays</p>
            </div>
          </div>
        </div>

        {/* 2-Column Main Layout: Monthly Grid on Left, Widgets on Right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* ================= LEFT (8 COLS): CALENDAR GRID ================= */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            {/* Calendar Toolbar */}
            <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 transition-colors shadow-2xs"
                  title="Previous Month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 transition-colors shadow-2xs"
                  title="Next Month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <h2 className="text-lg font-bold text-slate-900 tracking-tight ml-1">
                  October 2026
                </h2>
              </div>

              {/* View Switcher: Month, Week, Day, List */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                {(['Month', 'Week', 'Day', 'List'] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => setActiveView(v)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      activeView === v
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            {/* Days of Week Header */}
            <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/50 text-center py-2.5 text-xs font-semibold text-slate-500">
              <span>Sun</span>
              <span>Mon</span>
              <span>Tue</span>
              <span>Wed</span>
              <span>Thu</span>
              <span>Fri</span>
              <span>Sat</span>
            </div>

            {/* 5-Week Grid (Sun to Sat) */}
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 text-xs">
              {/* Row 1: 27, 28, 29, 30 Sep, 1, 2, 3, 4 Oct */}
              {/* 27 Sep */}
              <div className="min-h-[105px] p-2 bg-slate-50/30 text-slate-300 font-medium">27</div>
              {/* 28 Sep */}
              <div className="min-h-[105px] p-2 bg-slate-50/30 text-slate-300 font-medium">28</div>
              {/* 30 Sep */}
              <div className="min-h-[105px] p-2 bg-slate-50/30 text-slate-300 font-medium">30</div>
              {/* Oct 1 */}
              <div
                onClick={() => setSelectedDay(1)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 1 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">1</span>
                <div className="mt-1 p-1 rounded-lg bg-purple-50 text-purple-700 text-[10.5px] font-semibold flex items-center gap-1.5 border border-purple-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-600 shrink-0" />
                  <span className="truncate">Team Meeting 10:00 AM</span>
                </div>
              </div>
              {/* Oct 2 */}
              <div
                onClick={() => setSelectedDay(2)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 2 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">2</span>
              </div>
              {/* Oct 3 */}
              <div
                onClick={() => setSelectedDay(3)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 3 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">3</span>
                <div className="mt-1 p-1 rounded-lg bg-emerald-50 text-emerald-700 text-[10.5px] font-semibold flex items-center gap-1.5 border border-emerald-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
                  <span className="truncate">Project Review 11:30 AM</span>
                </div>
              </div>
              {/* Oct 4 */}
              <div
                onClick={() => setSelectedDay(4)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 4 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">4</span>
              </div>

              {/* Row 2: 5 to 11 */}
              <div
                onClick={() => setSelectedDay(5)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 5 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">5</span>
              </div>
              {/* Oct 6 */}
              <div
                onClick={() => setSelectedDay(6)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 6 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">6</span>
                <div className="mt-1 p-1 rounded-lg bg-rose-50 text-rose-700 text-[10.5px] font-semibold flex items-center gap-1.5 border border-rose-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600 shrink-0" />
                  <span className="truncate">Client Call 02:00 PM</span>
                </div>
              </div>
              {/* Oct 7 */}
              <div
                onClick={() => setSelectedDay(7)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 7 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">7</span>
                <div className="mt-1 p-1 rounded-lg bg-blue-50 text-blue-700 text-[10.5px] font-semibold flex items-center gap-1.5 border border-blue-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                  <span className="truncate">API Integration... 10:30 AM</span>
                </div>
              </div>
              {/* Oct 8 */}
              <div
                onClick={() => setSelectedDay(8)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 8 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">8</span>
              </div>
              {/* Oct 9 */}
              <div
                onClick={() => setSelectedDay(9)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 9 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">9</span>
              </div>
              {/* Oct 10 */}
              <div
                onClick={() => setSelectedDay(10)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 10 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">10</span>
                <div className="mt-1 p-1 rounded-lg bg-amber-50 text-amber-700 text-[10.5px] font-semibold flex items-center gap-1.5 border border-amber-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  <span className="truncate">Design Discussion 04:00 PM</span>
                </div>
              </div>
              {/* Oct 11 */}
              <div
                onClick={() => setSelectedDay(11)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 11 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">11</span>
              </div>

              {/* Row 3: 12 to 18 */}
              {/* Oct 12 */}
              <div
                onClick={() => setSelectedDay(12)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 12 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">12</span>
                <div className="mt-1 p-1 rounded-lg bg-purple-50 text-purple-700 text-[10.5px] font-semibold flex items-center gap-1.5 border border-purple-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-600 shrink-0" />
                  <span className="truncate">Sprint Planning 11:00 AM</span>
                </div>
              </div>
              {/* Oct 13 */}
              <div
                onClick={() => setSelectedDay(13)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 13 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">13</span>
              </div>
              {/* Oct 14 */}
              <div
                onClick={() => setSelectedDay(14)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 14 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">14</span>
              </div>
              {/* Oct 15 (Selected Active Day with Blue Circle matching screenshot) */}
              <div
                onClick={() => setSelectedDay(15)}
                className="min-h-[105px] p-2 bg-blue-50/60 cursor-pointer transition-colors"
              >
                <div className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs shadow-xs">
                  15
                </div>
                <div className="mt-1 p-1 rounded-lg bg-white text-blue-700 text-[10.5px] font-semibold flex items-center gap-1.5 border border-blue-200 shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                  <span className="truncate">Navchandi Yagna All Day</span>
                </div>
              </div>
              {/* Oct 16 */}
              <div
                onClick={() => setSelectedDay(16)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 16 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">16</span>
              </div>
              {/* Oct 17 */}
              <div
                onClick={() => setSelectedDay(17)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 17 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">17</span>
                <div className="mt-1 p-1 rounded-lg bg-blue-50 text-blue-700 text-[10.5px] font-semibold flex items-center gap-1.5 border border-blue-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                  <span className="truncate">Security Review 03:00 PM</span>
                </div>
              </div>
              {/* Oct 18 */}
              <div
                onClick={() => setSelectedDay(18)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 18 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">18</span>
              </div>

              {/* Row 4: 19 to 25 */}
              <div
                onClick={() => setSelectedDay(19)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 19 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">19</span>
              </div>
              {/* Oct 20 */}
              <div
                onClick={() => setSelectedDay(20)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 20 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">20</span>
                <div className="mt-1 p-1 rounded-lg bg-emerald-50 text-emerald-700 text-[10.5px] font-semibold flex items-center gap-1.5 border border-emerald-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
                  <span className="truncate">Invoice Followup 12:30 PM</span>
                </div>
              </div>
              {/* Oct 21 */}
              <div
                onClick={() => setSelectedDay(21)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 21 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">21</span>
              </div>
              {/* Oct 22 */}
              <div
                onClick={() => setSelectedDay(22)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 22 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">22</span>
                <div className="mt-1 p-1 rounded-lg bg-purple-50 text-purple-700 text-[10.5px] font-semibold flex items-center gap-1.5 border border-purple-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-600 shrink-0" />
                  <span className="truncate">Client Presentation 02:00 PM</span>
                </div>
              </div>
              {/* Oct 23 */}
              <div
                onClick={() => setSelectedDay(23)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 23 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">23</span>
              </div>
              {/* Oct 24 */}
              <div
                onClick={() => setSelectedDay(24)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 24 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">24</span>
              </div>
              {/* Oct 25 */}
              <div
                onClick={() => setSelectedDay(25)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 25 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">25</span>
              </div>

              {/* Row 5: 26 to 31 */}
              {/* Oct 26 */}
              <div
                onClick={() => setSelectedDay(26)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 26 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">26</span>
                <div className="mt-1 p-1 rounded-lg bg-amber-50 text-amber-700 text-[10.5px] font-semibold flex items-center gap-1.5 border border-amber-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  <span className="truncate">Product Demo 11:00 AM</span>
                </div>
              </div>
              {/* Oct 27 */}
              <div
                onClick={() => setSelectedDay(27)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 27 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">27</span>
              </div>
              {/* Oct 28 */}
              <div
                onClick={() => setSelectedDay(28)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 28 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">28</span>
              </div>
              {/* Oct 29 */}
              <div
                onClick={() => setSelectedDay(29)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 29 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">29</span>
                <div className="mt-1 p-1 rounded-lg bg-rose-50 text-rose-700 text-[10.5px] font-semibold flex items-center gap-1.5 border border-rose-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600 shrink-0" />
                  <span className="truncate">Quarterly Report 04:00 PM</span>
                </div>
              </div>
              {/* Oct 30 */}
              <div
                onClick={() => setSelectedDay(30)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 30 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">30</span>
              </div>
              {/* Oct 31 */}
              <div
                onClick={() => setSelectedDay(31)}
                className={`min-h-[105px] p-2 cursor-pointer transition-colors ${
                  selectedDay === 31 ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <span className="font-semibold text-slate-800">31</span>
              </div>
              {/* Nov 1 */}
              <div className="min-h-[105px] p-2 bg-slate-50/30 text-slate-300 font-medium">1</div>
            </div>
          </div>

          {/* ================= RIGHT (4 COLS): WIDGETS ================= */}
          <div className="lg:col-span-4 space-y-6">
            {/* 1. Mini Calendar Widget matching screenshot */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <button className="text-slate-400 hover:text-slate-600 p-1">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <h3 className="font-bold text-slate-900 text-sm">October 2026</h3>
                <button className="text-slate-400 hover:text-slate-600 p-1">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Days header */}
              <div className="grid grid-cols-7 text-center text-[11px] font-medium text-slate-400">
                <span>Su</span>
                <span>Mo</span>
                <span>Tu</span>
                <span>We</span>
                <span>Th</span>
                <span>Fr</span>
                <span>Sa</span>
              </div>

              {/* Mini Calendar Grid */}
              <div className="grid grid-cols-7 text-center text-xs gap-y-2">
                <span className="text-slate-300">&bull;</span>
                <span className="text-slate-300">&bull;</span>
                <span className="text-slate-300">&bull;</span>
                <span className="text-slate-300">&bull;</span>
                <span className="text-slate-700">1</span>
                <span className="text-slate-700">2</span>
                <span className="text-slate-700">3</span>

                <span className="text-slate-700">4</span>
                <span className="text-slate-700">5</span>
                <span className="text-slate-700">6</span>
                <span className="text-slate-700">7</span>
                <span className="text-slate-700">8</span>
                <span className="text-slate-700">9</span>
                <span className="text-slate-700">10</span>

                <span className="text-slate-700">11</span>
                <span className="text-slate-700">12</span>
                <span className="text-slate-700">13</span>
                <span className="text-slate-700">14</span>
                {/* Selected Day 15 in Solid Blue Circle */}
                <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center mx-auto shadow-xs cursor-pointer">
                  15
                </span>
                <span className="text-slate-700">16</span>
                <span className="text-slate-700">17</span>

                <span className="text-slate-700">18</span>
                <span className="text-slate-700">19</span>
                <span className="text-slate-700">20</span>
                <span className="text-slate-700">21</span>
                <span className="text-slate-700">22</span>
                <span className="text-slate-700">23</span>
                <span className="text-slate-700">24</span>

                <span className="text-slate-700">25</span>
                <span className="text-slate-700">26</span>
                <span className="text-slate-700">27</span>
                <span className="text-slate-700">28</span>
                <span className="text-slate-700">29</span>
                <span className="text-slate-700">30</span>
                <span className="text-slate-700">31</span>
              </div>
            </div>

            {/* 2. Upcoming Events Card */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarIcon className="w-4 h-4 text-blue-600" />
                  <h3 className="font-bold text-slate-900 text-sm">Upcoming Events</h3>
                </div>
                <button
                  onClick={() => setActiveView('List')}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  View All
                </button>
              </div>

              {/* Event items list */}
              <div className="space-y-2 text-xs">
                {events.slice(6, 11).map((ev) => (
                  <div
                    key={ev.id}
                    onClick={() => setSelectedDay(ev.day)}
                    className="p-2 rounded-xl hover:bg-slate-50 flex items-center justify-between cursor-pointer transition-colors group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${getDotColor(ev.color)}`} />
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate group-hover:text-blue-600 transition-colors">
                          {ev.title}
                        </p>
                        <p className="text-[11px] text-slate-400 font-medium">
                          {ev.time}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 text-slate-400 text-[11px]">
                      <span>{ev.day} Oct 2026</span>
                      <span>&gt;</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Event Details Card matching screenshot */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-3.5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                    <CalendarIcon className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-slate-900 text-sm">Event Details</h3>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setShowAddModal(true)}
                    className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                    title="Edit Event"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={handleDeleteSelected}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                    title="Delete Event"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Event Information */}
              <div className="space-y-3 text-xs">
                <div>
                  <h4 className="font-bold text-slate-900 text-base leading-snug">
                    {selectedEvent.title}
                  </h4>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-600 border border-blue-200/60">
                      {selectedEvent.allDay ? 'All Day' : selectedEvent.time}
                    </span>
                    {selectedEvent.important && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/60">
                        Important
                      </span>
                    )}
                  </div>
                </div>

                {/* Date */}
                <div className="flex items-start gap-2.5 text-slate-600 pt-1">
                  <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <span className="font-medium">
                    {selectedEvent.day} October 2026 (Thursday)
                  </span>
                </div>

                {/* Location */}
                <div className="flex items-start gap-2.5 text-slate-600">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <span className="font-medium">
                    {selectedEvent.location || 'Vadodara, Gujarat'}
                  </span>
                </div>

                {/* Description */}
                <div className="flex items-start gap-2.5 text-slate-600">
                  <FileText className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <span className="font-medium">
                    {selectedEvent.description || 'Navchandi Yagna - From Rohit Vaghela'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Add Event Modal matching media_1791982562283_442f3285.png */}
        <AddCalendarEventModal
          isOpen={showAddModal}
          onClose={() => setShowAddModal(false)}
          onEventCreated={(ev) => {
            setEvents((prev) => [ev, ...prev]);
            if (ev.day) setSelectedDay(ev.day);
          }}
        />
      </main>
    </>
  );
}
