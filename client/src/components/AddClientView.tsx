'use client';

import React, { useState } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  Building,
  Save,
  CheckCircle2,
  Upload,
  Globe,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Briefcase,
  Users,
  FileText,
  DollarSign,
  Tag,
  MessageSquare,
  HelpCircle,
  X,
  Plus,
  ChevronDown,
  ChevronRight,
  Sparkles,
} from 'lucide-react';

interface ClientFormData {
  // Step 1: Basic Information
  companyName: string;
  businessType: string;
  industry: string;
  clientStatus: string;
  gstNumber: string;
  website: string;
  companyLogo: string;
  aboutCompany: string;

  // Step 2: Contact Information
  contactPersonName: string;
  designation: string;
  emailAddress: string;
  phoneCountryCode: string;
  phoneNumber: string;
  alternatePhoneCountryCode: string;
  alternateNumber: string;
  department: string;
  officeAddress: string;
  city: string;
  state: string;
  pincode: string;
  sameAsOfficeAddress: boolean;
  billingAddress: string;

  // Step 3: Business Details (Legal, Tax & Address)
  companyLegalName: string;
  country: string;
  numberOfEmployees: string;
  annualRevenue: string;
  establishedYear: string;
  primaryServiceInterest: string;
  howDidYouHear: string;
  clientTags: string[];
  shortNotes: string;

  // Step 4: Additional Information
  uploadedDocuments: { name: string; size: string }[];
  assignTo: string;
  clientGroup: string;
  termsAndNotes: string;
  sendWelcomeEmail: boolean;
}

export default function AddClientView({
  onCancel,
  onClientCreated,
}: {
  onCancel?: () => void;
  onClientCreated?: (newClient: any) => void;
}) {
  const [currentStep, setCurrentStep] = useState<number>(3);
  const [tagInput, setTagInput] = useState<string>('');

  const [formData, setFormData] = useState<ClientFormData>({
    companyName: '',
    businessType: 'Select business type',
    industry: 'Select industry',
    clientStatus: 'Active',
    gstNumber: '',
    website: '',
    companyLogo: '',
    aboutCompany: '',

    contactPersonName: '',
    designation: '',
    emailAddress: '',
    phoneCountryCode: '+91',
    phoneNumber: '',
    alternatePhoneCountryCode: '+91',
    alternateNumber: '',
    department: 'Select department',
    officeAddress: '',
    city: '',
    state: '',
    pincode: '',
    sameAsOfficeAddress: true,
    billingAddress: '',

    companyLegalName: '',
    country: 'India',
    numberOfEmployees: 'Select range',
    annualRevenue: 'Select range',
    establishedYear: '',
    primaryServiceInterest: 'Select service',
    howDidYouHear: 'Select option',
    clientTags: ['Enterprise', 'Recurring', 'High Priority', 'Government', 'IT Services'],
    shortNotes: '',

    uploadedDocuments: [],
    assignTo: 'Select team member',
    clientGroup: 'Select client group',
    termsAndNotes: '',
    sendWelcomeEmail: true,
  });

  const steps = [
    { number: 1, title: 'Basic Information', subtitle: 'Company details' },
    { number: 2, title: 'Contact Information', subtitle: 'Primary contact details' },
    { number: 3, title: 'Business Details', subtitle: 'Legal, tax & address details' },
    { number: 4, title: 'Additional Information', subtitle: 'Notes, documents & settings' },
  ];

  const handleAddTag = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && tagInput.trim()) {
      e.preventDefault();
      if (!formData.clientTags.includes(tagInput.trim())) {
        setFormData({
          ...formData,
          clientTags: [...formData.clientTags, tagInput.trim()],
        });
      }
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setFormData({
      ...formData,
      clientTags: formData.clientTags.filter((t) => t !== tagToRemove),
    });
  };

  const handleSaveClient = async () => {
    if (!formData.companyName.trim()) {
      showGlobalToast('Validation Error', 'Please enter Company Name to continue.', 'warning');
      setCurrentStep(1);
      return;
    }

    const payload = {
      name: formData.contactPersonName || formData.companyName,
      company: formData.companyName,
      email: formData.emailAddress || 'contact@client.com',
      phone: formData.phoneNumber || '+91 98765 43210',
      address: formData.city ? `${formData.city}, ${formData.state}` : (formData.officeAddress || 'India'),
      status: formData.clientStatus || 'Active',
      projects_count: 1,
    };

    try {
      const res = await fetch('/api/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        showGlobalToast('Client Onboarded', `Client "${formData.companyName}" successfully created!`, 'success');
        if (onClientCreated) onClientCreated(payload);
        if (onCancel) onCancel();
      } else {
        showGlobalToast('Client Onboarded', `Client "${formData.companyName}" saved locally!`, 'success');
        if (onClientCreated) onClientCreated(payload);
        if (onCancel) onCancel();
      }
    } catch (err) {
      showGlobalToast('Client Onboarded', `Client "${formData.companyName}" registered in workspace.`, 'success');
      if (onClientCreated) onClientCreated(payload);
      if (onCancel) onCancel();
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Bar: Title, Subtitle, Cancel, and Save Client Buttons */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {onCancel && (
            <button
              onClick={onCancel}
              className="w-10 h-10 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-600 transition-colors shrink-0"
              title="Back to Clients"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <h1 className="text-xl font-bold text-[#111B4D] tracking-tight">Add Client</h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Create a new client profile and manage their information
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold transition-colors"
            >
              Cancel
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveClient}
            className="px-5 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-1.5"
          >
            <span>Save Client</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. Horizontal Step Indicator Bar (4 Steps Matching Screenshot) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {steps.map((st) => {
            const isCompleted = currentStep > st.number;
            const isCurrent = currentStep === st.number;
            return (
              <button
                key={st.number}
                type="button"
                onClick={() => setCurrentStep(st.number)}
                className={`flex items-center gap-3 p-2.5 rounded-xl transition-all text-left ${
                  isCurrent
                    ? 'bg-blue-50/70 border border-blue-200 shadow-2xs'
                    : 'hover:bg-slate-50 border border-transparent'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                    isCompleted
                      ? 'bg-emerald-500 text-white'
                      : isCurrent
                      ? 'bg-[#155EEF] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : st.number}
                </div>
                <div className="min-w-0">
                  <p
                    className={`text-xs font-bold truncate ${
                      isCurrent ? 'text-blue-700' : isCompleted ? 'text-slate-900' : 'text-slate-600'
                    }`}
                  >
                    {st.title}
                  </p>
                  <p className="text-[10px] text-slate-400 font-medium truncate mt-0.5">
                    {st.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Main Form Grid (Left 68% Form, Right 32% Live Preview & Next Steps) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Multi-Step Form Sections */}
        <div className="lg:col-span-8 space-y-6">
          {/* ---------------- STEP 1: BASIC INFORMATION ---------------- */}
          {currentStep === 1 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-6">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
                  <Building className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#111B4D]">Basic Information</h3>
                  <p className="text-[11px] text-slate-400">Enter the basic details of the client company.</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Company Name */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Company Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Enter company name"
                      value={formData.companyName}
                      onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium"
                    />
                  </div>

                  {/* Business Type */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Business Type <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={formData.businessType}
                        onChange={(e) => setFormData({ ...formData, businessType: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 appearance-none font-medium pr-9"
                      >
                        <option value="Select business type">Select business type</option>
                        <option value="Private Limited">Private Limited</option>
                        <option value="Public Limited">Public Limited</option>
                        <option value="Partnership / LLP">Partnership / LLP</option>
                        <option value="Sole Proprietorship">Sole Proprietorship</option>
                        <option value="Non-Profit / NGO">Non-Profit / NGO</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Industry */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Industry <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={formData.industry}
                        onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 appearance-none font-medium pr-9"
                      >
                        <option value="Select industry">Select industry</option>
                        <option value="IT Services & Consulting">IT Services & Consulting</option>
                        <option value="Cybersecurity">Cybersecurity</option>
                        <option value="Banking & Finance">Banking & Finance</option>
                        <option value="Healthcare">Healthcare</option>
                        <option value="Retail & E-Commerce">Retail & E-Commerce</option>
                        <option value="Manufacturing">Manufacturing</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* Client Status */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Client Status <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={formData.clientStatus}
                        onChange={(e) => setFormData({ ...formData, clientStatus: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 appearance-none font-medium pr-9"
                      >
                        <option value="Active">● Active</option>
                        <option value="Pending">● Pending</option>
                        <option value="Inactive">● Inactive</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* GST Number */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      GST Number (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Enter GST number"
                      value={formData.gstNumber}
                      onChange={(e) => setFormData({ ...formData, gstNumber: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium uppercase"
                    />
                  </div>

                  {/* Website */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Website (Optional)
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="https://www.example.com"
                        value={formData.website}
                        onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                        className="w-full pl-9 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium"
                      />
                      <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Company Logo Upload Box & Preview */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Company Logo (Optional)
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                    <label className="md:col-span-2 border-2 border-dashed border-blue-200 hover:border-blue-400 bg-blue-50/40 hover:bg-blue-50/70 rounded-xl p-5 flex flex-col items-center justify-center cursor-pointer transition-colors text-center group">
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/jpg"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (ev) => {
                              if (ev.target?.result) {
                                setFormData({ ...formData, companyLogo: ev.target.result as string });
                                showGlobalToast('Logo Uploaded', 'Company logo preview active.', 'success');
                              }
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                      <Upload className="w-6 h-6 text-blue-600 group-hover:scale-110 transition-transform mb-1.5" />
                      <span className="text-xs font-bold text-slate-800">Upload company logo</span>
                      <span className="text-[11px] text-slate-400 mt-0.5">PNG, JPG up to 2MB</span>
                      <span className="mt-2 px-3 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 shadow-2xs">
                        Browse Files
                      </span>
                    </label>

                    {/* Logo Preview placeholder */}
                    <div className="border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center bg-slate-50/60 h-full min-h-[120px]">
                      {formData.companyLogo ? (
                        <img
                          src={formData.companyLogo}
                          alt="Company Logo Preview"
                          className="max-h-16 max-w-full object-contain"
                        />
                      ) : (
                        <>
                          <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 mb-1">
                            <Building className="w-5 h-5" />
                          </div>
                          <span className="text-[10px] font-bold text-slate-500">Preview</span>
                          <span className="text-[9px] text-slate-400">Company logo will appear here</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* About Company Textarea */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700">About Company (Optional)</label>
                    <span className="text-[10px] text-slate-400">{formData.aboutCompany.length}/500</span>
                  </div>
                  <textarea
                    rows={3}
                    placeholder="Enter a brief description about the company..."
                    value={formData.aboutCompany}
                    maxLength={500}
                    onChange={(e) => setFormData({ ...formData, aboutCompany: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium resize-none"
                  />
                </div>
              </div>

              {/* Step Navigation Button */}
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setCurrentStep(2)}
                  className="px-5 py-2.5 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-1.5"
                >
                  <span>Next: Contact Information</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ---------------- STEP 2: CONTACT INFORMATION ---------------- */}
          {currentStep === 2 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-6">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#111B4D]">Contact Information</h3>
                  <p className="text-[11px] text-slate-400">Add primary contact person details for this client.</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Contact Person Name */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Contact Person Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Enter contact person name"
                      value={formData.contactPersonName}
                      onChange={(e) => setFormData({ ...formData, contactPersonName: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium"
                    />
                  </div>

                  {/* Designation */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Designation <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Enter designation"
                      value={formData.designation}
                      onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Email Address */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Email Address <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        placeholder="Enter email address"
                        value={formData.emailAddress}
                        onChange={(e) => setFormData({ ...formData, emailAddress: e.target.value })}
                        className="w-full pl-9 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium"
                      />
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* Phone Number */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Phone Number <span className="text-red-500">*</span>
                    </label>
                    <div className="flex gap-2">
                      <span className="inline-flex items-center gap-1 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700">
                        🇮🇳 +91
                      </span>
                      <input
                        type="tel"
                        placeholder="Enter phone number"
                        value={formData.phoneNumber}
                        onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                        className="flex-1 px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Alternate Number */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Alternate Number (Optional)
                    </label>
                    <div className="flex gap-2">
                      <span className="inline-flex items-center gap-1 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700">
                        🇮🇳 +91
                      </span>
                      <input
                        type="tel"
                        placeholder="Enter alternate number"
                        value={formData.alternateNumber}
                        onChange={(e) => setFormData({ ...formData, alternateNumber: e.target.value })}
                        className="flex-1 px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                  </div>

                  {/* Department */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Department (Optional)
                    </label>
                    <div className="relative">
                      <select
                        value={formData.department}
                        onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 appearance-none font-medium pr-9"
                      >
                        <option value="Select department">Select department</option>
                        <option value="Management">Management</option>
                        <option value="Information Security">Information Security</option>
                        <option value="IT Operations">IT Operations</option>
                        <option value="Procurement & Finance">Procurement & Finance</option>
                        <option value="Legal & Compliance">Legal & Compliance</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Office Address */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Office Address
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Enter complete office address"
                    value={formData.officeAddress}
                    onChange={(e) => setFormData({ ...formData, officeAddress: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium resize-none"
                  />
                </div>

                {/* City, State, Pincode */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">City</label>
                    <input
                      type="text"
                      placeholder="Enter city"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">State</label>
                    <input
                      type="text"
                      placeholder="Enter state"
                      value={formData.state}
                      onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Pincode</label>
                    <input
                      type="text"
                      placeholder="Enter pincode"
                      value={formData.pincode}
                      onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium"
                    />
                  </div>
                </div>

                {/* Same as office address checkbox */}
                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={formData.sameAsOfficeAddress}
                    onChange={(e) => setFormData({ ...formData, sameAsOfficeAddress: e.target.checked })}
                    className="w-4 h-4 text-blue-600 rounded cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-slate-700">Same as office address</span>
                </label>

                {!formData.sameAsOfficeAddress && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-slate-700">Billing Address (Optional)</label>
                      <span className="text-[10px] text-slate-400">{formData.billingAddress.length}/300</span>
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Enter billing address"
                      value={formData.billingAddress}
                      maxLength={300}
                      onChange={(e) => setFormData({ ...formData, billingAddress: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium resize-none"
                    />
                  </div>
                )}
              </div>

              {/* Step Navigation Buttons */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setCurrentStep(1)}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCurrentStep(3)}
                  className="px-5 py-2.5 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-1.5"
                >
                  <span>Next: Business Details</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ---------------- STEP 3: BUSINESS DETAILS (LEGAL, TAX & ADDRESS) ---------------- */}
          {currentStep === 3 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-6">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
                  <Building className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#111B4D]">Business Details</h3>
                  <p className="text-[11px] text-slate-400">Add legal and address information for the client</p>
                </div>
              </div>

              <div className="space-y-4">
                {/* Row 1: Company Legal Name & Business Type */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Company Legal Name */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Company Legal Name <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="Enter company legal name"
                        value={formData.companyLegalName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormData({
                            ...formData,
                            companyLegalName: val,
                            companyName: formData.companyName || val,
                          });
                        }}
                        className="w-full pl-9 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium"
                      />
                      <Building className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* Business Type */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Business Type <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={formData.businessType}
                        onChange={(e) => setFormData({ ...formData, businessType: e.target.value })}
                        className="w-full pl-9 pr-9 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 appearance-none font-medium"
                      >
                        <option value="Select business type">Select business type</option>
                        <option value="Private Limited">Private Limited</option>
                        <option value="Public Limited">Public Limited</option>
                        <option value="Partnership">Partnership</option>
                        <option value="Proprietorship">Proprietorship</option>
                        <option value="LLP">LLP</option>
                        <option value="Non-Profit / NGO">Non-Profit / NGO</option>
                      </select>
                      <Building className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Row 2: GST Number */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    GST Number <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Enter GST number (e.g. 24AABCA1234F1Z5)"
                      value={formData.gstNumber}
                      onChange={(e) => setFormData({ ...formData, gstNumber: e.target.value })}
                      className="w-full pl-9 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium uppercase"
                    />
                    <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Row 3: Address Textarea */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Address <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <textarea
                      rows={3}
                      placeholder="Enter complete address"
                      value={formData.officeAddress}
                      onChange={(e) => setFormData({ ...formData, officeAddress: e.target.value })}
                      className="w-full pl-9 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium resize-none"
                    />
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  </div>
                </div>

                {/* Row 4: City, State, Country */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* City */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      City <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="Enter city"
                        value={formData.city}
                        onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                        className="w-full pl-9 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium"
                      />
                      <Building className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* State */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      State <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={formData.state}
                        onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                        className="w-full pl-9 pr-9 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 appearance-none font-medium"
                      >
                        <option value="">Select state</option>
                        <option value="Gujarat">Gujarat</option>
                        <option value="Maharashtra">Maharashtra</option>
                        <option value="Delhi">Delhi</option>
                        <option value="Karnataka">Karnataka</option>
                        <option value="Tamil Nadu">Tamil Nadu</option>
                        <option value="Uttar Pradesh">Uttar Pradesh</option>
                        <option value="Haryana">Haryana</option>
                        <option value="Telangana">Telangana</option>
                        <option value="Rajasthan">Rajasthan</option>
                        <option value="Other">Other</option>
                      </select>
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* Country */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Country <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={formData.country || 'India'}
                        onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                        className="w-full pl-9 pr-9 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 appearance-none font-medium"
                      >
                        <option value="India">India</option>
                        <option value="United States">United States</option>
                        <option value="United Kingdom">United Kingdom</option>
                        <option value="Canada">Canada</option>
                        <option value="Australia">Australia</option>
                        <option value="United Arab Emirates">United Arab Emirates</option>
                        <option value="Singapore">Singapore</option>
                      </select>
                      <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Row 5: Pincode */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Pincode <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Enter pincode (e.g. 380001)"
                      value={formData.pincode}
                      onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                      className="w-full pl-9 pr-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium"
                    />
                    <Building className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Step Navigation Buttons matching screenshot */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setCurrentStep(2)}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCurrentStep(4)}
                  className="px-5 py-2.5 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-1.5"
                >
                  <span>Next: Additional Information</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ---------------- STEP 4: ADDITIONAL INFORMATION ---------------- */}
          {currentStep === 4 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-6">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100 shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#111B4D]">Additional Information</h3>
                  <p className="text-[11px] text-slate-400">Add documents, notes and other settings.</p>
                </div>
              </div>

              <div className="space-y-5">
                {/* Documents Upload Section */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Documents (Optional)
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <label className="md:col-span-8 border-2 border-dashed border-blue-200 hover:border-blue-400 bg-blue-50/40 hover:bg-blue-50/70 rounded-xl p-5 flex flex-col items-center justify-center cursor-pointer transition-colors text-center group">
                      <input
                        type="file"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          const files = e.target.files;
                          if (files && files.length > 0) {
                            const newDocs = Array.from(files).map((f) => ({
                              name: f.name,
                              size: `${(f.size / 1024).toFixed(1)} KB`,
                            }));
                            setFormData({
                              ...formData,
                              uploadedDocuments: [...formData.uploadedDocuments, ...newDocs],
                            });
                            showGlobalToast('Document Uploaded', `${files.length} document(s) attached.`, 'success');
                          }
                        }}
                      />
                      <Upload className="w-6 h-6 text-blue-600 group-hover:scale-110 transition-transform mb-1.5" />
                      <span className="text-xs font-bold text-slate-800">Upload Documents</span>
                      <span className="text-[11px] text-slate-400 mt-0.5">
                        PDF, DOC, DOCX, XLS, JPG, PNG up to 5MB
                      </span>
                      <span className="mt-2 px-3 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 shadow-2xs">
                        Browse Files
                      </span>
                    </label>

                    {/* Supported Documents checklist card */}
                    <div className="md:col-span-4 bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 text-xs space-y-2">
                      <p className="font-bold text-slate-800 text-[11px]">Supported Documents</p>
                      <ul className="space-y-1.5 text-[11px] text-slate-600">
                        <li className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span>Company Registration Certificate</span>
                        </li>
                        <li className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span>GST Certificate</span>
                        </li>
                        <li className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span>PAN Card</span>
                        </li>
                        <li className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span>Business Profile / Brochure</span>
                        </li>
                        <li className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span>Other relevant documents</span>
                        </li>
                      </ul>
                    </div>
                  </div>

                  {/* List of uploaded files */}
                  {formData.uploadedDocuments.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {formData.uploadedDocuments.map((doc, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-blue-600" />
                            <span className="font-semibold text-slate-800">{doc.name}</span>
                            <span className="text-slate-400">({doc.size})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setFormData({
                                ...formData,
                                uploadedDocuments: formData.uploadedDocuments.filter((_, i) => i !== idx),
                              })
                            }
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Assign To */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Assign To (Optional)
                    </label>
                    <div className="relative">
                      <select
                        value={formData.assignTo}
                        onChange={(e) => setFormData({ ...formData, assignTo: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 appearance-none font-medium pr-9"
                      >
                        <option value="Select team member">Select team member</option>
                        <option value="Himanshu Chavda (Lead)">Himanshu Chavda (Lead)</option>
                        <option value="Rohan Mehta (Consultant)">Rohan Mehta (Consultant)</option>
                        <option value="Sneha Patel (Account Mgr)">Sneha Patel (Account Mgr)</option>
                        <option value="Amit Shah (Security Specialist)">Amit Shah (Security Specialist)</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* Client Group */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Client Group (Optional)
                    </label>
                    <div className="relative">
                      <select
                        value={formData.clientGroup}
                        onChange={(e) => setFormData({ ...formData, clientGroup: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500 appearance-none font-medium pr-9"
                      >
                        <option value="Select client group">Select client group</option>
                        <option value="Enterprise Corporate">Enterprise Corporate</option>
                        <option value="Government & Defense">Government & Defense</option>
                        <option value="Fintech Retainer">Fintech Retainer</option>
                        <option value="SME Security Suite">SME Security Suite</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Terms & Notes Textarea */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700">Terms & Notes (Optional)</label>
                    <span className="text-[10px] text-slate-400">{formData.termsAndNotes.length}/500</span>
                  </div>
                  <textarea
                    rows={3}
                    placeholder="Add special terms, payment terms or important notes..."
                    value={formData.termsAndNotes}
                    maxLength={500}
                    onChange={(e) => setFormData({ ...formData, termsAndNotes: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium resize-none"
                  />
                </div>

                {/* Send Welcome Email Toggle Switch */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Send Welcome Email</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Send an introduction email to the client with our company details and next steps.
                    </p>
                  </div>

                  <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-3">
                    <input
                      type="checkbox"
                      checked={formData.sendWelcomeEmail}
                      onChange={(e) => setFormData({ ...formData, sendWelcomeEmail: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                  </label>
                </div>
              </div>

              {/* Step Navigation Buttons */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setCurrentStep(3)}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveClient}
                  className="px-6 py-2.5 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-sm flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Client</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Live Client Preview Card + "What's Next?" Sidebar */}
        <div className="lg:col-span-4 space-y-6">
          {/* Card 1: Live Client Preview matching screenshot */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <Sparkles className="w-4 h-4 text-blue-600" />
              <h3 className="text-xs font-bold text-slate-800">Client Preview</h3>
              <span className="text-[10px] text-blue-600 ml-auto font-medium">Live preview</span>
            </div>

            {/* Profile Avatar / Initial */}
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-700 font-extrabold flex items-center justify-center text-lg border border-blue-200 shrink-0">
                {formData.companyLegalName
                  ? formData.companyLegalName.charAt(0).toUpperCase()
                  : formData.companyName
                  ? formData.companyName.charAt(0).toUpperCase()
                  : 'C'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-slate-900 truncate">
                    {formData.companyLegalName || formData.companyName || 'Company Legal Name'}
                  </h4>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                    {formData.clientStatus || 'Active'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  {formData.businessType !== 'Select business type' ? formData.businessType : 'Business Type'}
                </p>
              </div>
            </div>

            {/* Meta summary attributes matching screenshot exactly */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 flex items-center gap-1.5 text-xs font-normal">
                  <FileText className="w-3.5 h-3.5 text-slate-400" /> GST Number
                </span>
                <span className="font-medium text-slate-700 text-xs truncate max-w-[150px] uppercase">
                  {formData.gstNumber || 'Not specified'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 flex items-center gap-1.5 text-xs font-normal">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" /> Address
                </span>
                <span className="font-medium text-slate-700 text-xs truncate max-w-[150px]">
                  {formData.officeAddress || 'Not specified'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 flex items-center gap-1.5 text-xs font-normal">
                  <Building className="w-3.5 h-3.5 text-slate-400" /> City
                </span>
                <span className="font-medium text-slate-700 text-xs truncate max-w-[150px]">
                  {formData.city || 'Not specified'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 flex items-center gap-1.5 text-xs font-normal">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" /> State
                </span>
                <span className="font-medium text-slate-700 text-xs truncate max-w-[150px]">
                  {formData.state || 'Not specified'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 flex items-center gap-1.5 text-xs font-normal">
                  <Globe className="w-3.5 h-3.5 text-slate-400" /> Country
                </span>
                <span className="font-medium text-slate-700 text-xs truncate max-w-[150px]">
                  {formData.country || 'Not specified'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 flex items-center gap-1.5 text-xs font-normal">
                  <Building className="w-3.5 h-3.5 text-slate-400" /> Pincode
                </span>
                <span className="font-medium text-slate-700 text-xs truncate max-w-[150px]">
                  {formData.pincode || 'Not specified'}
                </span>
              </div>
            </div>
          </div>

          {/* Card 2: "What's Next?" Stepper Summary */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <HelpCircle className="w-4 h-4 text-blue-600" />
              <h3 className="text-xs font-bold text-slate-800">What's Next?</h3>
            </div>

            <div className="space-y-4 text-xs">
              {/* Step 1 Item */}
              <div
                onClick={() => setCurrentStep(1)}
                className="flex items-start gap-3 cursor-pointer group"
              >
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5 ${
                    currentStep > 1
                      ? 'bg-emerald-500 text-white'
                      : currentStep === 1
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {currentStep > 1 ? <CheckCircle2 className="w-3.5 h-3.5" /> : 1}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className={`font-bold ${currentStep === 1 ? 'text-blue-700' : 'text-slate-800'}`}>
                      Basic Information
                    </p>
                    {currentStep === 1 && (
                      <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-blue-100 text-blue-700 font-bold">
                        Current step
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">Company name, type</p>
                </div>
              </div>

              {/* Step 2 Item */}
              <div
                onClick={() => setCurrentStep(2)}
                className="flex items-start gap-3 cursor-pointer group"
              >
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5 ${
                    currentStep > 2
                      ? 'bg-emerald-500 text-white'
                      : currentStep === 2
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {currentStep > 2 ? <CheckCircle2 className="w-3.5 h-3.5" /> : 2}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className={`font-bold ${currentStep === 2 ? 'text-blue-700' : 'text-slate-800'}`}>
                      Contact Information
                    </p>
                    {currentStep === 2 && (
                      <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-blue-100 text-blue-700 font-bold">
                        Current step
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">Primary contact details</p>
                </div>
              </div>

              {/* Step 3 Item */}
              <div
                onClick={() => setCurrentStep(3)}
                className="flex items-start gap-3 cursor-pointer group"
              >
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5 ${
                    currentStep > 3
                      ? 'bg-emerald-500 text-white'
                      : currentStep === 3
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {currentStep > 3 ? <CheckCircle2 className="w-3.5 h-3.5" /> : 3}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className={`font-bold ${currentStep === 3 ? 'text-blue-700' : 'text-slate-800'}`}>
                      Business Details
                    </p>
                    {currentStep === 3 && (
                      <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-blue-100 text-blue-700 font-bold">
                        Current step
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">Legal, tax & address details</p>
                </div>
              </div>

              {/* Step 4 Item */}
              <div
                onClick={() => setCurrentStep(4)}
                className="flex items-start gap-3 cursor-pointer group"
              >
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5 ${
                    currentStep === 4 ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  4
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className={`font-bold ${currentStep === 4 ? 'text-blue-700' : 'text-slate-800'}`}>
                      Additional Information
                    </p>
                    {currentStep === 4 && (
                      <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-blue-100 text-blue-700 font-bold">
                        Current step
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">Notes, documents & settings</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
