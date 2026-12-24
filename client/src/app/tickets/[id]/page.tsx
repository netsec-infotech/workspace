'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import {
  ArrowLeft,
  Edit2,
  Trash2,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Building2,
  LifeBuoy,
  CreditCard,
  Briefcase,
  ShieldAlert,
  Calendar,
  User,
  MapPin,
  FileText,
  Lock,
} from 'lucide-react';

interface TicketDetailsPageProps {
  params: {
    id: string;
  };
}

export default function TicketDetailsPage({ params }: TicketDetailsPageProps) {
  const router = useRouter();
  const ticketId = params.id;

  const [ticket, setTicket] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTicket = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/tickets/${ticketId}`);
        if (res.ok) {
          const data = await res.json();
          setTicket(data);
        }
      } catch (err) {
        console.error('Error fetching ticket details:', err);
      } finally {
        setLoading(false);
      }
    };

    if (ticketId) {
      fetchTicket();
    }
  }, [ticketId]);

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this incident ticket?')) return;
    try {
      const res = await fetch(`/api/tickets/${ticketId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        router.push('/tickets');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'Urgent':
        return 'bg-red-50 text-red-600 border border-red-200/60';
      case 'High':
        return 'bg-orange-50 text-orange-600 border border-orange-200/60';
      case 'Medium':
        return 'bg-amber-50 text-amber-600 border border-amber-200/60';
      case 'Low':
      default:
        return 'bg-slate-50 text-slate-600 border border-slate-200';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Resolved':
        return 'bg-emerald-50 text-emerald-600 border border-emerald-200/60';
      case 'In Progress':
        return 'bg-blue-50 text-blue-600 border border-blue-200/60';
      case 'Open':
      default:
        return 'bg-violet-50 text-violet-600 border border-violet-200/60';
    }
  };

  if (loading) {
    return (
      <>
        <Header showSubheader={false} />
        <div className="flex-1 flex items-center justify-center min-h-[500px]">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent"></div>
        </div>
      </>
    );
  }

  if (!ticket) {
    return (
      <>
        <Header showSubheader={false} />
        <div className="p-8 text-center space-y-4">
          <p className="text-slate-600 font-semibold">Incident ticket not found.</p>
          <Link
            href="/tickets"
            className="inline-block px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold"
          >
            Back to Tickets
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-6 md:p-8 space-y-6 max-w-[1700px] w-full mx-auto">
        {/* Header & Breadcrumbs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/tickets"
              className="w-10 h-10 flex items-center justify-center rounded-2xl border border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back to Tickets"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-600 border border-blue-100">
                  {ticket.ticket_no || `#TCK-${ticket.id}`}
                </span>
                <span className={`px-2 py-0.5 text-[11px] font-semibold rounded-full ${getPriorityBadge(ticket.priority)}`}>
                  {ticket.priority}
                </span>
              </div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
                {ticket.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-center">
            <Link
              href={`/tickets/${ticketId}/edit`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit Ticket</span>
            </Link>
            <button
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {/* 2-Column Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (8 cols) */}
          <div className="lg:col-span-8 space-y-6">
            {/* Card 1: Ticket Overview */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                    1
                  </div>
                  <h3 className="font-bold text-slate-900 text-sm">Ticket Information</h3>
                </div>
                <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full ${getStatusBadge(ticket.status)}`}>
                  {ticket.status}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-xs">
                <div>
                  <span className="text-slate-400 block mb-1">Client Name</span>
                  <p className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-slate-400" />
                    {ticket.client_name}
                  </p>
                </div>

                <div>
                  <span className="text-slate-400 block mb-1">Category</span>
                  <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-slate-400" />
                    {ticket.category || 'Cyber Security'}
                  </p>
                </div>

                <div>
                  <span className="text-slate-400 block mb-1">Target SLA</span>
                  <p className="font-medium text-slate-700 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-slate-400" />
                    4 Hours Standard SLA
                  </p>
                </div>

                <div>
                  <span className="text-slate-400 block mb-1">Environment</span>
                  <p className="font-medium text-slate-700 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-slate-400" />
                    Production Cloud Infrastructure
                  </p>
                </div>
              </div>
            </div>

            {/* Card 2: Incident Technical Log */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                  2
                </div>
                <h3 className="font-bold text-slate-900 text-sm">Incident Description &amp; Findings</h3>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 text-slate-800 text-xs leading-relaxed">
                {ticket.description ||
                  'Production SSL handshake failures identified on reverse proxy edge. Certificate rotation scheduled with client DevOps lead. Monitoring connection metrics to confirm full resolution.'}
              </div>
            </div>
          </div>

          {/* Right Column (4 cols) */}
          <div className="lg:col-span-4 space-y-6">
            {/* Card 1: Assigned Specialist with Profile link */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 text-center space-y-4">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-left">
                Assigned Specialist
              </h3>

              {/* Click photo to open profile */}
              <Link href="/team/1" className="inline-block group" title="Open Admin Profile">
                <img
                  src=""
                  alt={ticket.assigned_to || 'Admin'}
                  className="w-24 h-24 rounded-full object-cover mx-auto border-4 border-slate-50 shadow-md group-hover:ring-4 group-hover:ring-blue-500/20 transition-all"
                />
                <h4 className="font-bold text-slate-900 text-sm mt-3 group-hover:text-blue-600 transition-colors">
                  {ticket.assigned_to || 'Himanshu Chavda'}
                </h4>
                <p className="text-xs text-slate-400">Admin &bull; Project Lead</p>
                <span className="inline-block mt-2 text-xs font-semibold text-blue-600 group-hover:underline">
                  Click to View Profile &rarr;
                </span>
              </Link>
            </div>

            {/* Card 2: Quick Actions */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Quick Actions
              </h3>
              <div className="space-y-2 pt-1 text-xs">
                <Link
                  href={`/tickets/${ticketId}/edit`}
                  className="w-full py-2.5 px-3 rounded-xl bg-blue-50 text-blue-700 font-semibold flex items-center justify-center gap-2 hover:bg-blue-100 transition-colors"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  Edit Ticket Details
                </Link>
                <Link
                  href="/team/1"
                  className="w-full py-2.5 px-3 rounded-xl border border-slate-200 text-slate-700 font-semibold flex items-center justify-center gap-2 hover:bg-slate-50 transition-colors"
                >
                  <User className="w-3.5 h-3.5" />
                  Open Assignee Profile
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
