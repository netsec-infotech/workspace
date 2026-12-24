'use client';

import React, { useState, useEffect } from 'react';
import Header from '@/components/Header';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Info,
  Tag,
  Sliders,
  Eye,
  Star,
  Layers,
  Plus,
  Trash2,
  Upload,
  Image as ImageIcon,
  Check,
  X,
  Bold,
  Italic,
  Underline,
  List as ListIcon,
  ListOrdered,
  Link2,
  Cloud,
  Shield,
  Code,
  Smartphone,
  Server,
  Network,
  ShoppingCart,
  Megaphone,
  PenTool,
  Database,
  Bot,
  Globe,
  Lock,
  Cpu,
  Terminal,
  GripVertical,
  Save,
  CheckSquare2,
} from 'lucide-react';

interface ServiceItem {
  id: number;
  name: string;
  category: string;
  description: string;
  detailed_description?: string;
  features?: string[] | string;
  platforms?: string[] | string;
  is_featured?: boolean;
  display_order?: number;
  status: string;
  starting_price?: string;
  tags: string[] | string;
  icon_type?: string;
  color?: string;
  created_at?: string;
}

export default function EditServicePage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;

  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Basic Information
  const [serviceName, setServiceName] = useState('Cloud & DevOps');
  const [category, setCategory] = useState('Cloud Solutions');
  const [shortDescription, setShortDescription] = useState(
    'Scalable cloud infrastructure and DevOps solutions.'
  );
  const [detailedDescription, setDetailedDescription] = useState(
    'Our Cloud & DevOps services help businesses build, deploy, and scale applications with reliable, secure, and cost-effective infrastructure. We provide end-to-end cloud solutions including server setup, migration, CI/CD pipeline, monitoring, and ongoing support.'
  );

  // Category & Tags
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([
    'AWS',
    'Azure',
    'Cloud Migration',
    'DevOps',
    'CI/CD',
  ]);

  // Service Details
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [isFeatured, setIsFeatured] = useState(true);
  const [displayOrder, setDisplayOrder] = useState(1);
  const [selectedIcon, setSelectedIcon] = useState('cloud');
  const [showIconPicker, setShowIconPicker] = useState(false);

  // Key Features
  const [features, setFeatures] = useState<string[]>([
    'Cloud infrastructure setup (AWS, Azure, GCP)',
    'Server management and monitoring',
    'CI/CD pipeline implementation',
    'Containerization with Docker & Kubernetes',
    'Scalability and high availability',
    'Backup and disaster recovery',
  ]);

  // Supported Platforms
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([
    'AWS',
    'Microsoft Azure',
    'Google Cloud',
    'Docker',
    'Kubernetes',
  ]);

  // Available Icons for Icon Picker
  const availableIcons = [
    { id: 'cloud', name: 'Cloud', Icon: Cloud },
    { id: 'shield', name: 'Shield / Security', Icon: Shield },
    { id: 'code', name: 'Code / Web', Icon: Code },
    { id: 'smartphone', name: 'Mobile / App', Icon: Smartphone },
    { id: 'server', name: 'Server / AMC', Icon: Server },
    { id: 'network', name: 'Network', Icon: Network },
    { id: 'shopping-cart', name: 'E-Commerce', Icon: ShoppingCart },
    { id: 'megaphone', name: 'Marketing', Icon: Megaphone },
    { id: 'pen-tool', name: 'UI/UX Design', Icon: PenTool },
    { id: 'database', name: 'Database', Icon: Database },
    { id: 'bot', name: 'AI & Automation', Icon: Bot },
    { id: 'globe', name: 'Globe / Web', Icon: Globe },
    { id: 'lock', name: 'Security Lock', Icon: Lock },
    { id: 'cpu', name: 'Hardware / CPU', Icon: Cpu },
    { id: 'terminal', name: 'DevOps / Terminal', Icon: Terminal },
  ];

  // Helper for current selected icon
  const getSelectedIconComponent = () => {
    const matched = availableIcons.find((item) => item.id === selectedIcon);
    return matched ? matched.Icon : Cloud;
  };

  const SelectedIconComponent = getSelectedIconComponent();

  // Helper to parse arrays/JSON
  const parseList = (val?: string[] | string): string[] => {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {
        return val.split(',').map((t) => t.trim()).filter(Boolean);
      }
    }
    return [];
  };

  // Fetch Service Data on mount
  useEffect(() => {
    if (!id) return;
    fetch(`/api/services/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error('Service not found');
        return res.json();
      })
      .then((data: ServiceItem) => {
        setServiceName(data.name || 'Cloud & DevOps');
        setCategory(data.category || 'Cloud Solutions');
        setShortDescription(
          data.description || 'Scalable cloud infrastructure and DevOps solutions.'
        );
        if (data.detailed_description) {
          setDetailedDescription(data.detailed_description);
        }
        if (data.tags) {
          const parsedTags = parseList(data.tags);
          if (parsedTags.length > 0) setTags(parsedTags);
        }
        if (data.status) {
          setStatus(data.status === 'Inactive' ? 'Inactive' : 'Active');
        }
        if (data.is_featured !== undefined) {
          setIsFeatured(Boolean(data.is_featured));
        }
        if (data.display_order !== undefined) {
          setDisplayOrder(Number(data.display_order));
        }
        if (data.icon_type) {
          setSelectedIcon(data.icon_type);
        }
        if (data.features) {
          const parsedFeatures = parseList(data.features);
          if (parsedFeatures.length > 0) setFeatures(parsedFeatures);
        }
        if (data.platforms) {
          const parsedPlatforms = parseList(data.platforms);
          if (parsedPlatforms.length > 0) setSelectedPlatforms(parsedPlatforms);
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to fetch service for edit:', err);
        setLoading(false);
      });
  }, [id]);

  // Add Tag
  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const val = tagInput.trim().replace(/^,|,$/g, '');
      if (val && !tags.includes(val)) {
        setTags([...tags, val]);
        setTagInput('');
      }
    }
  };

  // Remove Tag
  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  // Features Helpers
  const handleFeatureChange = (index: number, val: string) => {
    const updated = [...features];
    updated[index] = val;
    setFeatures(updated);
  };

  const handleRemoveFeature = (index: number) => {
    setFeatures(features.filter((_, i) => i !== index));
  };

  const handleAddFeature = () => {
    setFeatures([...features, '']);
  };

  // Platforms Toggle Helper
  const togglePlatform = (plat: string) => {
    if (selectedPlatforms.includes(plat)) {
      setSelectedPlatforms(selectedPlatforms.filter((p) => p !== plat));
    } else {
      setSelectedPlatforms([...selectedPlatforms, plat]);
    }
  };

  // Pastel Category Badge Helper
  const getCategoryBadgeClass = (cat: string) => {
    const c = (cat || '').toLowerCase();
    if (c.includes('cloud')) return 'bg-purple-100 text-purple-700';
    if (c.includes('security')) return 'bg-purple-100 text-purple-700';
    if (c.includes('development')) return 'bg-emerald-100 text-emerald-700';
    if (c.includes('support')) return 'bg-amber-100 text-amber-800';
    if (c.includes('network')) return 'bg-pink-100 text-pink-700';
    if (c.includes('commerce')) return 'bg-amber-100 text-amber-900';
    if (c.includes('marketing')) return 'bg-rose-100 text-rose-700';
    if (c.includes('design')) return 'bg-indigo-100 text-indigo-700';
    if (c.includes('database')) return 'bg-red-100 text-red-700';
    return 'bg-purple-100 text-purple-700';
  };

  // Update Service Form Submit
  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceName.trim()) {
      alert('Please enter a service name.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name: serviceName,
        category: category || 'Cloud Solutions',
        description: shortDescription,
        detailed_description: detailedDescription,
        tags: tags,
        status: status,
        is_featured: isFeatured,
        display_order: Number(displayOrder) || 0,
        icon_type: selectedIcon,
        features: features.filter((f) => f.trim().length > 0),
        platforms: selectedPlatforms,
      };

      const res = await fetch(`/api/services/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        router.push(`/services/${id}`);
      } else {
        alert('Failed to update service. Please try again.');
      }
    } catch (err) {
      console.error('Error updating service:', err);
      alert('Network error. Please try again.');
    } finally {
      setIsSubmitting(false);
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

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-6 md:p-8 space-y-6 max-w-[1600px] w-full mx-auto">
        {/* ========================================================= */}
        {/* 1. TOP HEADER & BREADCRUMB                                */}
        {/* ========================================================= */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href={id ? `/services/${id}` : '/services'}
              className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors shadow-2xs shrink-0 cursor-pointer"
              title="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>

            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                Edit Service
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Update the details of your service offering.
              </p>
            </div>
          </div>

          {/* Breadcrumb matching reference image */}
          <div className="text-xs text-slate-400 font-medium">
            <Link href="/" className="hover:text-blue-600">Home</Link> &gt;{' '}
            <Link href="/services" className="hover:text-blue-600">Services</Link> &gt;{' '}
            <span className="text-slate-700 font-semibold">Edit Service</span>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 2. MAIN TWO-COLUMN FORM LAYOUT                            */}
        {/* ========================================================= */}
        <form onSubmit={handleSaveService}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* ========================================================= */}
            {/* LEFT COLUMN: BASIC INFO, CATEGORY & TAGS, DETAILS         */}
            {/* ========================================================= */}
            <div className="lg:col-span-7 space-y-6">
              {/* CARD 1: Basic Information */}
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-4">
                <div className="flex items-center gap-2.5 pb-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Info className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Basic Information</h3>
                    <p className="text-xs text-slate-500">
                      Update the basic details about your service.
                    </p>
                  </div>
                </div>

                {/* Service Name & Category Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Service Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Cloud & DevOps"
                      value={serviceName}
                      onChange={(e) => setServiceName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500 transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Category <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500 transition-all cursor-pointer"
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
                  </div>
                </div>

                {/* Short Description */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Short Description <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="A short description about the service (shown in list)"
                    value={shortDescription}
                    onChange={(e) => setShortDescription(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500 transition-all"
                  />
                  <div className="text-right text-[11px] text-slate-400 mt-1">
                    {shortDescription.length}/120
                  </div>
                </div>

                {/* Detailed Description with Formatting Toolbar */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Detailed Description
                  </label>

                  <div className="border border-slate-200 rounded-xl overflow-hidden focus-within:border-blue-500 transition-all">
                    {/* Rich text formatting toolbar */}
                    <div className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 border-b border-slate-200 text-slate-600">
                      <select className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none pr-2 cursor-pointer">
                        <option>Normal</option>
                        <option>Heading 1</option>
                        <option>Heading 2</option>
                      </select>
                      <div className="w-px h-4 bg-slate-300 mx-1" />
                      <button
                        type="button"
                        className="p-1 hover:bg-slate-200/60 rounded text-slate-600 cursor-pointer"
                        title="Bold"
                      >
                        <Bold className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        className="p-1 hover:bg-slate-200/60 rounded text-slate-600 cursor-pointer"
                        title="Italic"
                      >
                        <Italic className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        className="p-1 hover:bg-slate-200/60 rounded text-slate-600 cursor-pointer"
                        title="Underline"
                      >
                        <Underline className="w-3.5 h-3.5" />
                      </button>
                      <div className="w-px h-4 bg-slate-300 mx-1" />
                      <button
                        type="button"
                        className="p-1 hover:bg-slate-200/60 rounded text-slate-600 cursor-pointer"
                        title="Bullet List"
                      >
                        <ListIcon className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        className="p-1 hover:bg-slate-200/60 rounded text-slate-600 cursor-pointer"
                        title="Numbered List"
                      >
                        <ListOrdered className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        className="p-1 hover:bg-slate-200/60 rounded text-slate-600 cursor-pointer"
                        title="Insert Link"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <textarea
                      rows={4}
                      maxLength={2000}
                      placeholder="Enter detailed description about the service, features, benefits and use cases..."
                      value={detailedDescription}
                      onChange={(e) => setDetailedDescription(e.target.value)}
                      className="w-full p-3.5 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none resize-y"
                    />
                  </div>
                  <div className="text-right text-[11px] text-slate-400 mt-1">
                    {detailedDescription.length}/2000
                  </div>
                </div>
              </div>

              {/* CARD 2: Category & Tags */}
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-4">
                <div className="flex items-center gap-2.5 pb-2">
                  <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                    <Tag className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Category &amp; Tags</h3>
                    <p className="text-xs text-slate-500">
                      Organize your service with category and relevant tags.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Category <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500 transition-all cursor-pointer"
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
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Tags
                    </label>
                    <input
                      type="text"
                      placeholder="Type a tag and press Enter"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={handleAddTag}
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-all"
                    />

                    {/* Tag Chips with Remove 'X' */}
                    <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg text-xs font-medium border border-slate-200/60"
                        >
                          {tag}
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(tag)}
                            className="text-slate-400 hover:text-rose-500 ml-0.5 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* CARD 3: Service Details */}
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-5">
                <div className="flex items-center gap-2.5 pb-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Sliders className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Service Details</h3>
                    <p className="text-xs text-slate-500">
                      Set service status, platform, and other details.
                    </p>
                  </div>
                </div>

                {/* Status Toggle, Featured Toggle, Display Order */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  {/* Status Toggle */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">
                      Status
                    </label>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setStatus(status === 'Active' ? 'Inactive' : 'Active')
                        }
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          status === 'Active' ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                            status === 'Active' ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span
                        className={`text-xs font-semibold ${
                          status === 'Active' ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {status}
                      </span>
                    </div>
                  </div>

                  {/* Featured Service */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">
                      Featured Service
                    </label>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIsFeatured(!isFeatured)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          isFeatured ? 'bg-blue-600' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                            isFeatured ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-xs text-slate-600">
                        {isFeatured ? 'Yes (Show on website)' : 'No (Hidden)'}
                      </span>
                    </div>
                  </div>

                  {/* Display Order */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Display Order
                    </label>
                    <input
                      type="number"
                      value={displayOrder}
                      onChange={(e) => setDisplayOrder(parseInt(e.target.value) || 0)}
                      className="w-20 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
                    />
                    <span className="text-[10.5px] text-slate-400 block mt-1">
                      Lower numbers appear first
                    </span>
                  </div>
                </div>

                {/* Service Icon & Banner Image */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-3 border-t border-slate-100">
                  {/* Service Icon */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">
                      Service Icon
                    </label>
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                        <SelectedIconComponent className="w-7 h-7" />
                      </div>
                      <div>
                        <button
                          type="button"
                          onClick={() => setShowIconPicker(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-blue-600 border border-blue-200 hover:bg-blue-50/60 transition-colors cursor-pointer"
                        >
                          <Cloud className="w-3.5 h-3.5" />
                          <span>Change Icon</span>
                        </button>
                        <p className="text-[10.5px] text-slate-400 mt-1">
                          Recommended size: 64x64px
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Banner Image (Optional) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">
                      Banner Image (Optional)
                    </label>
                    <div className="border-2 border-dashed border-slate-200 rounded-2xl p-3.5 flex items-center justify-between hover:bg-slate-50/50 transition-colors cursor-pointer">
                      <div className="flex items-center gap-2.5">
                        <Upload className="w-4 h-4 text-slate-400" />
                        <div>
                          <p className="text-xs font-medium text-slate-700">
                            Drag &amp; drop an image or click to upload
                          </p>
                          <p className="text-[10px] text-slate-400">
                            Recommended size: 1200x400px (JPG, PNG)
                          </p>
                        </div>
                      </div>
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <ImageIcon className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ========================================================= */}
            {/* RIGHT COLUMN: PREVIEW, KEY FEATURES, PLATFORMS, SUBMIT    */}
            {/* ========================================================= */}
            <div className="lg:col-span-5 space-y-6">
              {/* CARD 1: Service Preview */}
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-4">
                <div className="flex items-center gap-2.5 pb-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Service Preview</h3>
                    <p className="text-xs text-slate-500">
                      This is how your service will appear in the services list.
                    </p>
                  </div>
                </div>

                {/* Preview Box Matching Exact Card */}
                <div className="bg-slate-50/60 rounded-2xl p-4 border border-slate-100 flex items-start gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                    <SelectedIconComponent className="w-7 h-7" />
                  </div>

                  <div className="space-y-1.5 flex-1 min-w-0">
                    <h4 className="font-bold text-slate-900 text-sm leading-tight truncate">
                      {serviceName || 'Cloud & DevOps'}
                    </h4>
                    <p className="text-[11.5px] text-slate-500 leading-snug line-clamp-2">
                      {shortDescription ||
                        'Scalable cloud infrastructure and DevOps solutions.'}
                    </p>

                    <div>
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded text-[10.5px] font-semibold ${getCategoryBadgeClass(
                          category
                        )}`}
                      >
                        {category || 'Cloud Solutions'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {tags.slice(0, 4).map((tag, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-[10.5px] font-medium border border-blue-100"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* CARD 2: Key Features */}
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-4">
                <div className="flex items-center gap-2.5 pb-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Star className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Key Features</h3>
                    <p className="text-xs text-slate-500">
                      Add main features or highlights of this service.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {features.map((feature, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <div className="text-slate-300 hover:text-slate-400 cursor-grab">
                        <GripVertical className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        value={feature}
                        onChange={(e) => handleFeatureChange(idx, e.target.value)}
                        placeholder="Feature description..."
                        className="flex-1 px-3 py-2 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveFeature(idx)}
                        className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                        title="Delete Feature"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={handleAddFeature}
                    className="w-full py-2.5 border border-dashed border-slate-300 hover:border-blue-400 text-blue-600 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-blue-50/40 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Feature</span>
                  </button>
                </div>
              </div>

              {/* CARD 3: Supported Platforms */}
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-4">
                <div className="flex items-center gap-2.5 pb-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Supported Platforms
                    </h3>
                    <p className="text-xs text-slate-500">
                      Select platforms or technologies used in this service.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {/* AWS */}
                  <div
                    onClick={() => togglePlatform('AWS')}
                    className={`relative p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      selectedPlatforms.includes('AWS')
                        ? 'border-blue-500 bg-blue-50/40 text-slate-900 shadow-2xs'
                        : 'border-slate-200 hover:border-slate-300 text-slate-600'
                    }`}
                  >
                    {selectedPlatforms.includes('AWS') && (
                      <div className="absolute top-2 right-2 w-4 h-4 rounded bg-blue-600 text-white flex items-center justify-center">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}
                    <div className="font-black text-xs tracking-wider text-amber-600">
                      aws
                    </div>
                    <span className="text-[11px] font-semibold">AWS</span>
                  </div>

                  {/* Microsoft Azure */}
                  <div
                    onClick={() => togglePlatform('Microsoft Azure')}
                    className={`relative p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      selectedPlatforms.includes('Microsoft Azure')
                        ? 'border-blue-500 bg-blue-50/40 text-slate-900 shadow-2xs'
                        : 'border-slate-200 hover:border-slate-300 text-slate-600'
                    }`}
                  >
                    {selectedPlatforms.includes('Microsoft Azure') && (
                      <div className="absolute top-2 right-2 w-4 h-4 rounded bg-blue-600 text-white flex items-center justify-center">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}
                    <div className="w-5 h-5 text-blue-500 flex items-center justify-center">
                      <Cloud className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-semibold text-center leading-tight">
                      Microsoft Azure
                    </span>
                  </div>

                  {/* Google Cloud */}
                  <div
                    onClick={() => togglePlatform('Google Cloud')}
                    className={`relative p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      selectedPlatforms.includes('Google Cloud')
                        ? 'border-blue-500 bg-blue-50/40 text-slate-900 shadow-2xs'
                        : 'border-slate-200 hover:border-slate-300 text-slate-600'
                    }`}
                  >
                    {selectedPlatforms.includes('Google Cloud') && (
                      <div className="absolute top-2 right-2 w-4 h-4 rounded bg-blue-600 text-white flex items-center justify-center">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}
                    <div className="w-5 h-5 text-red-500 flex items-center justify-center">
                      <Cloud className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-semibold text-center leading-tight">
                      Google Cloud
                    </span>
                  </div>

                  {/* Docker */}
                  <div
                    onClick={() => togglePlatform('Docker')}
                    className={`relative p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      selectedPlatforms.includes('Docker')
                        ? 'border-blue-500 bg-blue-50/40 text-slate-900 shadow-2xs'
                        : 'border-slate-200 hover:border-slate-300 text-slate-600'
                    }`}
                  >
                    {selectedPlatforms.includes('Docker') && (
                      <div className="absolute top-2 right-2 w-4 h-4 rounded bg-blue-600 text-white flex items-center justify-center">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}
                    <div className="w-5 h-5 text-sky-500 flex items-center justify-center">
                      <Server className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-semibold">Docker</span>
                  </div>

                  {/* Kubernetes */}
                  <div
                    onClick={() => togglePlatform('Kubernetes')}
                    className={`relative p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      selectedPlatforms.includes('Kubernetes')
                        ? 'border-blue-500 bg-blue-50/40 text-slate-900 shadow-2xs'
                        : 'border-slate-200 hover:border-slate-300 text-slate-600'
                    }`}
                  >
                    {selectedPlatforms.includes('Kubernetes') && (
                      <div className="absolute top-2 right-2 w-4 h-4 rounded bg-blue-600 text-white flex items-center justify-center">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}
                    <div className="w-5 h-5 text-blue-600 flex items-center justify-center">
                      <Network className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-semibold">Kubernetes</span>
                  </div>

                  {/* Add Platform */}
                  <div
                    onClick={() => {
                      const customName = prompt('Enter platform name:');
                      if (customName && !selectedPlatforms.includes(customName)) {
                        setSelectedPlatforms([...selectedPlatforms, customName]);
                      }
                    }}
                    className="p-3 rounded-xl border border-dashed border-slate-300 hover:border-blue-400 text-blue-600 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer hover:bg-blue-50/30"
                  >
                    <Plus className="w-4 h-4" />
                    <span className="text-[11px] font-semibold">Add Platform</span>
                  </div>
                </div>
              </div>

              {/* ACTION BUTTONS (Cancel & Save Changes) */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => router.push(id ? `/services/${id}` : '/services')}
                  className="px-5 py-2.5 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm shadow-blue-500/20 transition-all cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSubmitting ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </div>
          </div>
        </form>

        {/* ========================================================= */}
        {/* ICON PICKER MODAL                                         */}
        {/* ========================================================= */}
        {showIconPicker && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">Select Service Icon</h3>
                <button
                  onClick={() => setShowIconPicker(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 max-h-80 overflow-y-auto p-1">
                {availableIcons.map(({ id: iconId, name, Icon }) => (
                  <button
                    key={iconId}
                    type="button"
                    onClick={() => {
                      setSelectedIcon(iconId);
                      setShowIconPicker(false);
                    }}
                    className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-2 transition-all cursor-pointer ${
                      selectedIcon === iconId
                        ? 'border-blue-600 bg-blue-50/50 text-blue-600 font-bold'
                        : 'border-slate-100 hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <Icon className="w-6 h-6" />
                    <span className="text-[10px] text-center leading-tight">{name}</span>
                  </button>
                ))}
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowIconPicker(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
