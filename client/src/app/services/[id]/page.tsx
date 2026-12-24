'use client';

import React, { useEffect, useState } from 'react';
import Header from '@/components/Header';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Edit,
  Trash2,
  Copy,
  Plus,
  CheckCircle2,
  Folder,
  Flag,
  PauseCircle,
  FileText,
  Star,
  Settings,
  Upload,
  Download,
  Eye,
  Calendar,
  Layers,
  Clock,
  User,
  Shield,
  Cloud,
  Code,
  Smartphone,
  Server,
  Network,
  ShoppingCart,
  Megaphone,
  PenTool,
  Database,
  Bot,
  Check,
  X,
  FileDown,
  Power,
  RotateCcw,
} from 'lucide-react';

interface ServiceItem {
  id: number;
  name: string;
  category: string;
  description: string;
  percentage?: number;
  active_projects?: number;
  color?: string;
  status: string;
  starting_price?: string;
  tags: string[] | string;
  icon_type?: string;
  created_at?: string;
}

export default function ServiceDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;

  const [service, setService] = useState<ServiceItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [showEditModal, setShowEditModal] = useState(false);
  const [statusToggling, setStatusToggling] = useState(false);

  // Edit Form State
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    description: '',
    starting_price: '',
    status: '',
    tags: '',
  });

  // Fetch Service Details
  useEffect(() => {
    if (!id) return;
    fetch(`/api/services/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error('Service not found');
        return res.json();
      })
      .then((data) => {
        setService(data);
        setFormData({
          name: data.name || '',
          category: data.category || '',
          description: data.description || '',
          starting_price: data.starting_price || '₹25,000',
          status: data.status || 'Active',
          tags: Array.isArray(data.tags)
            ? data.tags.join(', ')
            : typeof data.tags === 'string'
            ? data.tags
            : '',
        });
        setLoading(false);
      })
      .catch((err) => {
        console.error('Error fetching service:', err);
        setLoading(false);
      });
  }, [id]);

  // Parse Tags Helper
  const parseTags = (tags?: string[] | string): string[] => {
    if (!tags) return [];
    if (Array.isArray(tags)) return tags;
    if (typeof tags === 'string') {
      try {
        const parsed = JSON.parse(tags);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {
        return tags.split(',').map((t) => t.trim()).filter(Boolean);
      }
    }
    return [];
  };

  // Toggle Active/Inactive Status
  const handleToggleStatus = async () => {
    if (!service) return;
    const nextStatus = service.status === 'Active' ? 'Inactive' : 'Active';
    setStatusToggling(true);
    try {
      const res = await fetch(`/api/services/${service.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        const updated = await res.json();
        setService(updated);
      } else {
        // Fallback to PUT
        const putRes = await fetch(`/api/services/${service.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...service, status: nextStatus }),
        });
        if (putRes.ok) {
          const updated = await putRes.json();
          setService(updated);
        }
      }
    } catch (err) {
      console.error('Error updating status:', err);
    } finally {
      setStatusToggling(false);
    }
  };

  // Duplicate Service Handler
  const handleDuplicate = async () => {
    if (!service) return;
    try {
      const payload = {
        name: `${service.name} (Copy)`,
        category: service.category,
        description: service.description,
        starting_price: service.starting_price,
        status: 'Active',
        tags: parseTags(service.tags),
        icon_type: service.icon_type,
        color: service.color,
      };
      const res = await fetch('/api/services', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const created = await res.json();
        router.push(`/services/${created.id}`);
      }
    } catch (err) {
      console.error('Error duplicating service:', err);
    }
  };

  // Update Service Details
  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!service) return;
    try {
      const tagArray = formData.tags.split(',').map((t) => t.trim()).filter(Boolean);
      const res = await fetch(`/api/services/${service.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          category: formData.category,
          description: formData.description,
          starting_price: formData.starting_price,
          status: formData.status,
          tags: tagArray,
        }),
      });
      if (res.ok) {
        const updated = await res.json();
        setService(updated);
        setShowEditModal(false);
      }
    } catch (err) {
      console.error('Error updating service:', err);
    }
  };

  // Visuals Helper
  const getServiceVisuals = (name: string = '', iconType?: string) => {
    const n = name.toLowerCase();
    const t = (iconType || '').toLowerCase();

    if (n.includes('cloud') || t === 'cloud') {
      return { Icon: Cloud, iconColor: 'text-blue-600', bgColor: 'bg-blue-50 border-blue-100' };
    }
    if (n.includes('security') || n.includes('cyber') || t === 'shield') {
      return { Icon: Shield, iconColor: 'text-purple-600', bgColor: 'bg-purple-50 border-purple-100' };
    }
    if (n.includes('web dev') || n.includes('website') || t === 'code') {
      return { Icon: Code, iconColor: 'text-sky-600', bgColor: 'bg-sky-50 border-sky-100' };
    }
    if (n.includes('mobile') || n.includes('app') || t === 'smartphone') {
      return { Icon: Smartphone, iconColor: 'text-blue-600', bgColor: 'bg-blue-50 border-blue-100' };
    }
    if (n.includes('support') || n.includes('amc') || t === 'wrench') {
      return { Icon: Server, iconColor: 'text-amber-600', bgColor: 'bg-amber-50 border-amber-100' };
    }
    if (n.includes('network') || t === 'network') {
      return { Icon: Network, iconColor: 'text-pink-600', bgColor: 'bg-pink-50 border-pink-100' };
    }
    if (n.includes('commerce') || t === 'shopping-cart') {
      return { Icon: ShoppingCart, iconColor: 'text-yellow-600', bgColor: 'bg-yellow-50 border-yellow-100' };
    }
    if (n.includes('marketing') || t === 'megaphone') {
      return { Icon: Megaphone, iconColor: 'text-rose-600', bgColor: 'bg-rose-50 border-rose-100' };
    }
    if (n.includes('design') || n.includes('ui/ux') || t === 'pen-tool') {
      return { Icon: PenTool, iconColor: 'text-indigo-600', bgColor: 'bg-indigo-50 border-indigo-100' };
    }
    if (n.includes('database') || t === 'database') {
      return { Icon: Database, iconColor: 'text-red-600', bgColor: 'bg-red-50 border-red-100' };
    }
    if (n.includes('ai') || n.includes('automation') || t === 'bot') {
      return { Icon: Bot, iconColor: 'text-emerald-600', bgColor: 'bg-emerald-50 border-emerald-100' };
    }
    return { Icon: Layers, iconColor: 'text-blue-600', bgColor: 'bg-blue-50 border-blue-100' };
  };

  // Pastel Category Badge
  const getCategoryBadgeClass = (category: string = '') => {
    const cat = category.toLowerCase();
    if (cat.includes('cloud')) return 'bg-blue-100 text-blue-700';
    if (cat.includes('security')) return 'bg-purple-100 text-purple-700';
    if (cat.includes('development')) return 'bg-emerald-100 text-emerald-700';
    if (cat.includes('support')) return 'bg-amber-100 text-amber-800';
    if (cat.includes('network')) return 'bg-pink-100 text-pink-700';
    if (cat.includes('commerce')) return 'bg-amber-100 text-amber-900';
    if (cat.includes('marketing')) return 'bg-rose-100 text-rose-700';
    if (cat.includes('design')) return 'bg-indigo-100 text-indigo-700';
    if (cat.includes('database')) return 'bg-red-100 text-red-700';
    return 'bg-slate-100 text-slate-700';
  };

  // Date Formatter
  const formatCreatedDate = (dateVal?: string) => {
    if (!dateVal) return '16 May 2024';
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return dateVal;
      const day = d.getDate().toString().padStart(2, '0');
      const month = d.toLocaleString('en-US', { month: 'short' });
      const year = d.getFullYear();
      return `${day} ${month} ${year}`;
    } catch {
      return dateVal;
    }
  };

  if (loading) {
    return (
      <>
        <Header showSubheader={false} />
        <main className="p-8 max-w-[1600px] mx-auto text-center text-slate-400">
          Loading service details...
        </main>
      </>
    );
  }

  if (!service) {
    return (
      <>
        <Header showSubheader={false} />
        <main className="p-8 max-w-[1600px] mx-auto text-center space-y-4">
          <p className="text-slate-600 font-semibold">Service not found.</p>
          <Link
            href="/services"
            className="inline-flex items-center gap-2 text-sm text-blue-600 hover:underline"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Services
          </Link>
        </main>
      </>
    );
  }

  const visuals = getServiceVisuals(service.name, service.icon_type);
  const Icon = visuals.Icon;
  const tagsList = parseTags(service.tags);

  // Dynamic Key Features List based on service category
  const getKeyFeatures = () => {
    const cat = (service.category || '').toLowerCase();
    if (cat.includes('cloud')) {
      return {
        col1: [
          'Cloud infrastructure setup (AWS, Azure, GCP)',
          'Server management and monitoring',
          'CI/CD pipeline implementation',
          'Containerization with Docker & Kubernetes',
          'Cloud migration and data transfer',
        ],
        col2: [
          'Auto-scaling and load balancing',
          'Backup and disaster recovery',
          'Security hardening & compliance',
          '24/7 monitoring and support',
          'Cost optimization and performance tuning',
        ],
      };
    }
    if (cat.includes('security')) {
      return {
        col1: [
          'Vulnerability Assessment & Penetration Testing (VAPT)',
          '24/7 Security Operations Center (SOC) monitoring',
          'Firewall design, implementation and auditing',
          'Regulatory compliance (ISO 27001, GDPR, HIPAA)',
          'Endpoint detection and response (EDR)',
        ],
        col2: [
          'Threat intelligence and rapid incident mitigation',
          'Zero Trust network architecture consulting',
          'Employee phishing simulation and security training',
          'Data encryption and identity access management',
          'Automated security patch & vulnerability management',
        ],
      };
    }
    if (cat.includes('development') || cat.includes('web')) {
      return {
        col1: [
          'Custom full-stack web and portal development',
          'Next.js, React, Node.js and TypeScript architecture',
          'Modern responsive UI with Tailwind CSS',
          'Scalable RESTful and GraphQL API services',
          'E-commerce & payment gateway integration',
        ],
        col2: [
          'Database architecture with PostgreSQL & MongoDB',
          'SEO optimization & web performance acceleration',
          'Cross-browser and mobile device compatibility',
          'Continuous automated deployment & testing',
          'Long-term maintenance and SLA technical support',
        ],
      };
    }
    return {
      col1: [
        'Dedicated technical scope and enterprise delivery',
        'End-to-end architecture planning and setup',
        'Comprehensive service monitoring & uptime',
        'Detailed documentation and employee training',
        'Scalable performance tuning and configuration',
      ],
      col2: [
        'Multi-tiered backup and disaster recovery',
        'Security compliance and access management',
        '24/7 client ticket desk and phone support',
        'Periodic technical audits and health reports',
        'Ongoing preventive maintenance and upgrades',
      ],
    };
  };

  const features = getKeyFeatures();

  // Related Projects Sample Data
  const relatedProjects = [
    {
      id: 1,
      name: 'E-Commerce Infrastructure',
      client: 'ABC Enterprises',
      status: 'Active',
      startDate: '01 Jun 2024',
      endDate: '30 Aug 2024',
    },
    {
      id: 2,
      name: 'Cloud Migration - Production',
      client: 'XYZ Solutions',
      status: 'Active',
      startDate: '15 May 2024',
      endDate: '30 Jul 2024',
    },
  ];

  // Related Documents Sample Data matching Screenshot
  const relatedDocs = [
    {
      name: 'Service Brochure.pdf',
      size: '2.4 MB',
      color: 'bg-rose-50 text-rose-600 border-rose-100',
    },
    {
      name: 'Technical Specification.pdf',
      size: '1.8 MB',
      color: 'bg-amber-50 text-amber-600 border-amber-100',
    },
    {
      name: 'Case Study.pdf',
      size: '1.2 MB',
      color: 'bg-blue-50 text-blue-600 border-blue-100',
    },
    {
      name: 'SLA Document.pdf',
      size: '1.6 MB',
      color: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    },
  ];

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-6 md:p-8 space-y-5 max-w-[1600px] w-full mx-auto">
        {/* ========================================================= */}
        {/* 1. TOP HEADER & BREADCRUMB                                */}
        {/* ========================================================= */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/services"
              className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors shadow-2xs shrink-0 cursor-pointer"
              title="Back to Services"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>

            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  {service.name}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    service.status === 'Active'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
                      : 'bg-slate-100 text-slate-600 border border-slate-200/60'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {service.status}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {service.description || 'Scalable infrastructure and modern solutions.'}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-2">
            {/* Breadcrumb matching reference image */}
            <div className="text-xs text-slate-400 font-medium">
              <Link href="/" className="hover:text-blue-600">Home</Link> &gt;{' '}
              <Link href="/services" className="hover:text-blue-600">Services</Link> &gt;{' '}
              <span className="text-slate-700 font-semibold">{service.name}</span>
            </div>

            {/* Action Buttons: Edit, Deactivate/Activate, Duplicate */}
            <div className="flex items-center gap-2">
              <Link
                href={`/services/${service.id}/edit`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-blue-600 bg-white border border-blue-200 hover:bg-blue-50/60 transition-colors shadow-2xs cursor-pointer"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Edit Service</span>
              </Link>

              <button
                onClick={handleToggleStatus}
                disabled={statusToggling}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors shadow-2xs cursor-pointer ${
                  service.status === 'Active'
                    ? 'text-rose-600 bg-white border-rose-200 hover:bg-rose-50/60'
                    : 'text-emerald-700 bg-white border-emerald-200 hover:bg-emerald-50/60'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{service.status === 'Active' ? 'Deactivate' : 'Activate'}</span>
              </button>

              <button
                onClick={handleDuplicate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-blue-600 bg-white border border-blue-200 hover:bg-blue-50/60 transition-colors shadow-2xs cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplicate</span>
              </button>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 2. TOP HERO CARD & METADATA CARD (Side-by-Side)           */}
        {/* ========================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Main Overview Card */}
          <div className="lg:col-span-8 bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs flex flex-col justify-between">
            <div className="flex items-start gap-5">
              <div
                className={`w-20 h-20 rounded-2xl flex items-center justify-center shrink-0 border ${visuals.bgColor} ${visuals.iconColor}`}
              >
                <Icon className="w-10 h-10" />
              </div>

              <div className="space-y-2">
                <span
                  className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-semibold ${getCategoryBadgeClass(
                    service.category
                  )}`}
                >
                  {service.category}
                </span>
                <h2 className="text-xl font-bold text-slate-900 leading-tight">
                  {service.name}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                  {service.description ||
                    'Scalable cloud infrastructure and DevOps solutions to help businesses build, deploy, and scale applications with reliability, security, and cost efficiency.'}
                </p>
              </div>
            </div>

            {/* Tags Row */}
            <div className="flex flex-wrap items-center gap-2 pt-5 mt-4 border-t border-slate-100">
              {tagsList.map((tag, idx) => (
                <span
                  key={idx}
                  className="px-3 py-1 bg-blue-50/80 text-blue-700 rounded-lg text-xs font-medium border border-blue-100/70"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Right: Service Properties Card */}
          <div className="lg:col-span-4 bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-4">
            {/* Status */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5 text-xs text-slate-500 font-medium">
                <div className="w-6 h-6 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </div>
                <span>Status</span>
              </div>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded ${
                  service.status === 'Active'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {service.status}
              </span>
            </div>

            {/* Category */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5 text-xs text-slate-500 font-medium">
                <div className="w-6 h-6 rounded-md bg-purple-50 text-purple-600 flex items-center justify-center">
                  <Layers className="w-3.5 h-3.5" />
                </div>
                <span>Category</span>
              </div>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded bg-purple-100 text-purple-700">
                {service.category}
              </span>
            </div>

            {/* Created On */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5 text-xs text-slate-500 font-medium">
                <div className="w-6 h-6 rounded-md bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Calendar className="w-3.5 h-3.5" />
                </div>
                <span>Created On</span>
              </div>
              <span className="text-xs font-semibold text-slate-800">
                {formatCreatedDate(service.created_at)}
              </span>
            </div>

            {/* Last Updated */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5 text-xs text-slate-500 font-medium">
                <div className="w-6 h-6 rounded-md bg-slate-50 text-slate-600 flex items-center justify-center">
                  <Clock className="w-3.5 h-3.5" />
                </div>
                <span>Last Updated</span>
              </div>
              <span className="text-xs font-semibold text-slate-800">20 May 2024</span>
            </div>

            {/* Created By / Service ID */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-xs text-slate-500 font-medium">
                <div className="w-6 h-6 rounded-md bg-blue-50 text-blue-600 flex items-center justify-center">
                  <User className="w-3.5 h-3.5" />
                </div>
                <span>Service ID</span>
              </div>
              <span className="text-xs font-mono font-bold text-slate-800">
                SRV-{service.id.toString().padStart(3, '0')}
              </span>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 3. METRIC CARDS ROW (Projects Stats with Sparklines)      */}
        {/* ========================================================= */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Total Projects */}
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs flex items-center justify-between">
            <div className="space-y-3">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Folder className="w-4.5 h-4.5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Total Projects</p>
                <h3 className="text-2xl font-bold text-slate-900 mt-0.5">15</h3>
              </div>
            </div>
            <div className="self-end pb-1 pr-1">
              <svg className="w-16 h-8 text-blue-500" viewBox="0 0 100 40" fill="none">
                <path
                  d="M 5,34 Q 30,34 50,22 T 95,8"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          {/* Active Projects */}
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs flex items-center justify-between">
            <div className="space-y-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-4.5 h-4.5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Active Projects</p>
                <h3 className="text-2xl font-bold text-slate-900 mt-0.5">12</h3>
              </div>
            </div>
            <div className="self-end pb-1 pr-1">
              <svg className="w-16 h-8 text-emerald-500" viewBox="0 0 100 40" fill="none">
                <path
                  d="M 5,32 Q 35,30 60,18 T 95,6"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          {/* Completed Projects */}
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs flex items-center justify-between">
            <div className="space-y-3">
              <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <Flag className="w-4.5 h-4.5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Completed Projects</p>
                <h3 className="text-2xl font-bold text-slate-900 mt-0.5">3</h3>
              </div>
            </div>
            <div className="self-end pb-1 pr-1">
              <svg className="w-16 h-8 text-purple-500" viewBox="0 0 100 40" fill="none">
                <path
                  d="M 5,28 Q 30,30 55,16 T 95,8"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          {/* Inactive Projects */}
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs flex items-center justify-between">
            <div className="space-y-3">
              <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center">
                <PauseCircle className="w-4.5 h-4.5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Inactive Projects</p>
                <h3 className="text-2xl font-bold text-slate-900 mt-0.5">0</h3>
              </div>
            </div>
            <div className="self-end pb-1 pr-1">
              <svg className="w-16 h-8 text-orange-500" viewBox="0 0 100 40" fill="none">
                <path
                  d="M 5,28 Q 30,18 60,28 T 95,12"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 4. SERVICE DESCRIPTION & KEY FEATURES                     */}
        {/* ========================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Service Description Box */}
          <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Service Description</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed pt-1">
              Our {service.name} services help businesses build, deploy, and scale applications
              with reliable, secure, and cost-effective infrastructure. We provide end-to-end
              solutions including server setup, migration, CI/CD pipeline, monitoring, and ongoing
              support across multiple platforms and industry architectures.
            </p>
          </div>

          {/* Key Features Box */}
          <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <Star className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Key Features</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 pt-1 text-xs text-slate-700">
              <div className="space-y-2.5">
                {features.col1.map((f, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <span className="leading-snug">{f}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-2.5">
                {features.col2.map((f, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <span className="leading-snug">{f}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 5. SERVICE PROCESS (Step-by-Step Approach Stepper)        */}
        {/* ========================================================= */}
        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Service Process</h3>
              <p className="text-xs text-slate-500">
                Our step-by-step approach to deliver the best results.
              </p>
            </div>
          </div>

          {/* Stepper Timeline */}
          <div className="relative pt-4 pb-2">
            {/* Horizontal Line */}
            <div className="hidden sm:block absolute top-7 left-12 right-12 h-0.5 bg-slate-200 -z-0">
              <div className="h-full bg-blue-600 w-1/2" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-6 text-center relative z-10">
              {/* Step 1 */}
              <div className="flex flex-col items-center">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center ring-4 ring-white shadow-xs">
                  1
                </div>
                <h4 className="text-xs font-bold text-slate-900 mt-2.5">
                  Requirement Analysis
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Understand your needs and goals
                </p>
              </div>

              {/* Step 2 */}
              <div className="flex flex-col items-center">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center ring-4 ring-white shadow-xs">
                  2
                </div>
                <h4 className="text-xs font-bold text-slate-900 mt-2.5">Solution Design</h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Plan architecture and resources
                </p>
              </div>

              {/* Step 3 */}
              <div className="flex flex-col items-center">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center ring-4 ring-white shadow-xs">
                  3
                </div>
                <h4 className="text-xs font-bold text-slate-900 mt-2.5">Implementation</h4>
                <p className="text-[11px] text-slate-400 mt-0.5">Setup and configuration</p>
              </div>

              {/* Step 4 */}
              <div className="flex flex-col items-center">
                <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-600 font-bold text-xs flex items-center justify-center ring-4 ring-white">
                  4
                </div>
                <h4 className="text-xs font-bold text-slate-900 mt-2.5">Testing &amp; Review</h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Ensure performance and security
                </p>
              </div>

              {/* Step 5 */}
              <div className="flex flex-col items-center">
                <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-600 font-bold text-xs flex items-center justify-center ring-4 ring-white">
                  5
                </div>
                <h4 className="text-xs font-bold text-slate-900 mt-2.5">Ongoing Support</h4>
                <p className="text-[11px] text-slate-400 mt-0.5">Monitoring and maintenance</p>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 6. RELATED PROJECTS & RELATED DOCUMENTS (Bottom Row)      */}
        {/* ========================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Related Projects (7 Cols) */}
          <div className="lg:col-span-7 bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Folder className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Related Projects</h3>
              </div>
              <Link
                href="/projects"
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                View All
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-400">
                    <th className="py-2.5 px-3 w-8">#</th>
                    <th className="py-2.5 px-3">Project Name</th>
                    <th className="py-2.5 px-3">Client</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Start Date</th>
                    <th className="py-2.5 px-3">End Date</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {relatedProjects.map((p, idx) => (
                    <tr key={p.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-3 text-slate-400 font-medium">{idx + 1}</td>
                      <td className="py-3 px-3 font-semibold text-blue-600 hover:underline cursor-pointer">
                        {p.name}
                      </td>
                      <td className="py-3 px-3 text-slate-700">{p.client}</td>
                      <td className="py-3 px-3">
                        <span className="inline-block px-2 py-0.5 rounded text-[10.5px] font-semibold bg-emerald-100 text-emerald-700">
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                        {p.startDate}
                      </td>
                      <td className="py-3 px-3 text-slate-500 whitespace-nowrap">{p.endDate}</td>
                      <td className="py-3 px-3 text-right">
                        <button className="p-1 rounded-md text-blue-600 hover:bg-blue-50">
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: Related Documents (5 Cols) */}
          <div className="lg:col-span-5 bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Related Documents</h3>
              </div>
              <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-blue-600 border border-blue-200 hover:bg-blue-50/60 transition-colors cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
                <span>Upload Document</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {relatedDocs.map((doc, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 rounded-xl border border-slate-100 hover:border-slate-200 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 ${doc.color}`}
                    >
                      <FileDown className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 leading-tight">
                        {doc.name}
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">{doc.size}</p>
                    </div>
                  </div>

                  <button
                    className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                    title="Download File"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* MODAL: EDIT SERVICE                                       */}
        {/* ========================================================= */}
        {showEditModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">Edit Service</h3>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleUpdate} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Service Name
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                    >
                      <option value="Cloud Solutions">Cloud Solutions</option>
                      <option value="Security">Security</option>
                      <option value="Development">Development</option>
                      <option value="IT Support">IT Support</option>
                      <option value="Networking">Networking</option>
                      <option value="E-Commerce">E-Commerce</option>
                      <option value="Marketing">Marketing</option>
                      <option value="Design">Design</option>
                      <option value="Database">Database</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Status
                    </label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tags (Comma Separated)
                  </label>
                  <input
                    type="text"
                    value={formData.tags}
                    onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 cursor-pointer"
                  >
                    Save Changes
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
