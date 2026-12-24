'use client';

import React, { useState, useEffect, useRef } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  Edit2,
  Camera,
  CheckCircle2,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Building,
  User,
  Shield,
  Settings,
  FileText,
  Upload,
  Trash2,
  Lock,
  ExternalLink,
  Sun,
  Globe,
  MessageCircle,
  X,
  Check,
  ChevronDown,
  ShieldCheck,
  Eye,
  Briefcase,
  Layers,
  MapPinned,
  Laptop,
  CheckCheck,
} from 'lucide-react';

export default function MyProfilePage() {
  const [isEditing, setIsEditing] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [profilePhoto, setProfilePhoto] = useState(
    ''
  );

  // Profile data
  const [personalInfo, setPersonalInfo] = useState({
    fullName: 'NetSec User',
    designation: 'Administrator',
    dateOfBirth: '2000-04-12',
    dateOfBirthDisplay: '12 Apr 2000',
    gender: 'Male',
    nationality: 'Indian',
    languages: ['English', 'Hindi', 'Gujarati'],
    address: 'Vadodara, Gujarat, India',
    city: 'Vadodara',
    state: 'Gujarat',
    country: 'India',
    pincode: '390001',
  });

  const [contactInfo, setContactInfo] = useState({
    email: 'admin@netsecinfotech.com',
    phone: '+91 98765 43210',
    alternatePhone: '+91 98765 43211',
    whatsapp: '+91 98765 43210',
    linkedin: 'linkedin.com/company/netsecinfotech',
    website: 'www.netsecinfotech.com',
  });

  const [companyInfo, setCompanyInfo] = useState({
    companyName: 'NetSec InfoTech',
    department: 'Operations',
    employeeId: 'NSI001',
    joiningDate: '2024-01-15',
    joiningDateDisplay: '15 Jan 2024',
    workLocation: 'Head Office',
    reportingTo: 'Himanshu Chavda',
  });

  const [accountSecurity, setAccountSecurity] = useState({
    accountRole: 'Administrator',
    emailVerification: 'Verified',
    twoFactor: false,
    lastLogin: 'Active recently',
    password: '••••••••••',
    activeSessions: '3 active sessions',
    status: 'Active',
  });

  const [preferences, setPreferences] = useState({
    theme: 'Light',
    language: 'English',
    dateFormat: 'DD MMM YYYY (16 May 2024)',
    timeZone: '(GMT+05:30) Asia/Kolkata',
    currency: 'INR (₹)',
    notifications: 'Email & In-App',
    dashboardView: 'Default',
  });

  const [aboutMe, setAboutMe] = useState(
    'Passionate about cybersecurity, systems operations, and building robust technological solutions.'
  );

  const populateUserData = (u: any) => {
    setCurrentUser(u);
    if (u.avatar_img) {
      setProfilePhoto(u.avatar_img);
    }
    setPersonalInfo((prev) => ({
      ...prev,
      fullName: u.name || prev.fullName,
      designation: u.designation || u.role || prev.designation,
      address: u.location || prev.address,
      gender: u.gender || prev.gender,
      dateOfBirthDisplay: u.dob || u.date_of_birth || prev.dateOfBirthDisplay,
    }));
    setContactInfo((prev) => ({
      ...prev,
      email: u.email || prev.email,
      phone: u.phone || prev.phone,
      alternatePhone: u.alternate_phone || prev.alternatePhone,
      whatsapp: u.phone || prev.whatsapp,
    }));
    setCompanyInfo((prev) => ({
      ...prev,
      department: u.department || prev.department,
      employeeId: u.employee_id || prev.employeeId,
      workLocation: u.location || prev.workLocation,
      joiningDateDisplay: u.joining_date || prev.joiningDateDisplay,
    }));
    setAccountSecurity((prev) => ({
      ...prev,
      accountRole: u.role || prev.accountRole,
      status: u.status || 'Active',
      lastLogin: u.last_login || 'Active recently',
    }));
  };

  // Sync profile directly with PostgreSQL backend & localStorage
  useEffect(() => {
    let isFetching = false;
    let lastFetchAt = 0;

    const loadProfile = async () => {
      try {
        const stored = localStorage.getItem('netsec_user');
        const token = localStorage.getItem('token');
        let localUser: any = stored ? JSON.parse(stored) : null;
        if (localUser) {
          populateUserData(localUser);
        }

        if (!token) return;
        const now = Date.now();
        if (isFetching || now - lastFetchAt < 2000) return;
        isFetching = true;
        lastFetchAt = now;

        // Fetch fresh profile from PostgreSQL backend
        const res = await fetch('/api/auth/me');
        if (res.ok) {
          const liveUser = await res.json();
          if (liveUser && liveUser.id) {
            populateUserData(liveUser);
            localStorage.setItem('netsec_user', JSON.stringify({ ...localUser, ...liveUser }));
          }
        }
      } catch (err) {
        console.error('Error fetching live profile from backend:', err);
      } finally {
        isFetching = false;
      }
    };

    loadProfile();
    window.addEventListener('netsec-auth-change', loadProfile);
    return () => window.removeEventListener('netsec-auth-change', loadProfile);
  }, []);

  // Handle Photo Upload with HTML5 Canvas Compression
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showGlobalToast('Invalid File', 'Please select a valid image file (JPG, PNG, WebP).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const raw = ev.target?.result as string;
      if (!raw) return;

      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 800;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const compressed = canvas.toDataURL('image/jpeg', 0.85);
            setProfilePhoto(compressed);
            showGlobalToast('Photo Attached', 'Profile photo attached and optimized. Click Save Changes to update.', 'success');
            return;
          }
        } catch (canvasErr) {
          console.warn('Canvas optimization fallback:', canvasErr);
        }
        setProfilePhoto(raw);
        showGlobalToast('Photo Attached', 'Profile photo attached. Click Save Changes to update.', 'success');
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLanguage = (lang: string) => {
    setPersonalInfo({
      ...personalInfo,
      languages: personalInfo.languages.filter((l) => l !== lang),
    });
  };

  // Save profile changes directly to PostgreSQL backend
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      if (currentUser?.id) {
        const payload = {
          name: personalInfo.fullName.trim(),
          designation: personalInfo.designation.trim(),
          email: contactInfo.email.trim(),
          phone: contactInfo.phone.trim(),
          location: personalInfo.address.trim(),
          department: companyInfo.department.trim(),
          avatar_img: profilePhoto,
          status: accountSecurity.status || 'Active',
        };

        const res = await fetch(`/api/auth/users/${currentUser.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Failed to save profile changes');
        }

        const data = await res.json();
        const updatedUser = { ...currentUser, ...data.user, ...payload };
        setCurrentUser(updatedUser);
        localStorage.setItem('netsec_user', JSON.stringify(updatedUser));
        window.dispatchEvent(new Event('netsec-auth-change'));
      }

      setIsEditing(false);
      showGlobalToast('Profile Saved', 'Profile details have been updated in PostgreSQL database!', 'success');
    } catch (err: any) {
      console.error('Error saving profile:', err);
      showGlobalToast('Save Failed', err.message || 'Error updating profile', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Header
        title={isEditing ? 'Edit Profile' : 'My Profile'}
        subtitle={
          isEditing
            ? 'Update your personal information, account settings and preferences'
            : 'View and manage your personal information, account settings and preferences'
        }
      />

      <main className="p-4 sm:p-6 lg:p-7 space-y-6 max-w-[1720px] w-full mx-auto flex-1 font-sans text-slate-800">
        {/* ======================= VIEW 1: EDIT PROFILE FORM ======================= */}
        {isEditing ? (
          <form onSubmit={handleSaveProfile} className="space-y-6 pb-12">
            {/* Top Bar with Back Button */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="w-10 h-10 rounded-full bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-all shadow-2xs cursor-pointer"
                title="Back to My Profile"
              >
                <ArrowLeft className="w-4 h-4 text-blue-600" />
              </button>
              <div>
                <h1 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight">Edit Profile</h1>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Update your personal information, account settings and preferences
                </p>
              </div>
            </div>

            {/* Main 2-Column Grid (Left: 5 Edit Cards | Right: Live Profile Preview) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* LEFT COLUMN: Edit Cards (Span 8) */}
              <div className="lg:col-span-8 space-y-6">
                {/* 1. Profile Photo & Basic Info Card */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-5">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <Camera className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Profile Photo</h3>
                      <p className="text-[11px] text-slate-400">Update your profile photo and basic information</p>
                    </div>
                  </div>

                  {/* Photo Change Bar */}
                  <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
                    <div className="relative shrink-0">
                      <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-slate-100 shadow-xs">
                        <img src={profilePhoto} alt="Profile" className="w-full h-full object-cover" />
                      </div>
                      <div className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center border-2 border-white shadow-2xs">
                        <Camera className="w-3 h-3" />
                      </div>
                    </div>

                    <div className="space-y-2 text-center sm:text-left flex-1">
                      {/* Hidden File Input */}
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handlePhotoUpload}
                        accept="image/*"
                        className="hidden"
                      />
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Change Photo
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProfilePhoto('');
                            showGlobalToast('Photo Reset', 'Default placeholder photo set.', 'info');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400">JPG, PNG, WebP up to 5MB. Click to browse files from your computer.</p>
                    </div>
                  </div>

                  {/* Basic Inputs Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                    {/* Full Name */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                        Full Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={personalInfo.fullName}
                        onChange={(e) => setPersonalInfo({ ...personalInfo, fullName: e.target.value })}
                        className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 shadow-2xs text-slate-800 font-medium"
                      />
                    </div>

                    {/* Designation */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                        Designation <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={personalInfo.designation}
                        onChange={(e) => setPersonalInfo({ ...personalInfo, designation: e.target.value })}
                        className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 shadow-2xs text-slate-800 font-medium"
                      />
                    </div>

                    {/* Date of Birth */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                        Date of Birth <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={personalInfo.dateOfBirthDisplay}
                          onChange={(e) => setPersonalInfo({ ...personalInfo, dateOfBirthDisplay: e.target.value })}
                          className="w-full pl-8 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 shadow-2xs text-slate-800 font-medium"
                        />
                        <Calendar className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    {/* Gender */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                        Gender <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <select
                          value={personalInfo.gender}
                          onChange={(e) => setPersonalInfo({ ...personalInfo, gender: e.target.value })}
                          className="w-full appearance-none bg-white border border-slate-200 rounded-xl px-3.5 py-2 pr-8 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    {/* Nationality */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                        Nationality <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <select
                          value={personalInfo.nationality}
                          onChange={(e) => setPersonalInfo({ ...personalInfo, nationality: e.target.value })}
                          className="w-full appearance-none bg-white border border-slate-200 rounded-xl px-3.5 py-2 pr-8 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                        >
                          <option value="Indian">Indian</option>
                          <option value="American">American</option>
                          <option value="British">British</option>
                          <option value="Canadian">Canadian</option>
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    {/* Language Multi Pill */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                        Language <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative flex items-center justify-between bg-white border border-slate-200 rounded-xl px-2 py-1.5 shadow-2xs">
                        <div className="flex flex-wrap items-center gap-1 max-w-[200px]">
                          {personalInfo.languages.map((lang) => (
                            <span
                              key={lang}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-600 text-[10px] font-semibold"
                            >
                              {lang}
                              <button
                                type="button"
                                onClick={() => handleRemoveLanguage(lang)}
                                className="hover:text-blue-800 cursor-pointer"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </span>
                          ))}
                        </div>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0 pointer-events-none" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Contact Information & Address Row */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Contact Information Card */}
                  <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-4">
                    <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <Phone className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Contact Information</h3>
                        <p className="text-[11px] text-slate-400">Update your contact details</p>
                      </div>
                    </div>

                    <div className="space-y-3.5">
                      {/* Email Address */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                          Email Address <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                          <input
                            type="email"
                            required
                            value={contactInfo.email}
                            onChange={(e) => setContactInfo({ ...contactInfo, email: e.target.value })}
                            className="w-full pl-8 pr-16 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 shadow-2xs text-slate-800 font-medium"
                          />
                          <span className="absolute right-2.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-200 pointer-events-none">
                            Primary
                          </span>
                        </div>
                      </div>

                      {/* Phone Number */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                          Phone Number <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                          <input
                            type="text"
                            required
                            value={contactInfo.phone}
                            onChange={(e) => setContactInfo({ ...contactInfo, phone: e.target.value })}
                            className="w-full pl-8 pr-16 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 shadow-2xs text-slate-800 font-medium"
                          />
                          <span className="absolute right-2.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-200 pointer-events-none">
                            Primary
                          </span>
                        </div>
                      </div>

                      {/* Alternate Phone */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700">Alternate Phone</label>
                        <div className="relative">
                          <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={contactInfo.alternatePhone}
                            onChange={(e) => setContactInfo({ ...contactInfo, alternatePhone: e.target.value })}
                            className="w-full pl-8 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 shadow-2xs text-slate-800 font-medium"
                          />
                        </div>
                      </div>

                      {/* WhatsApp Number */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700">WhatsApp Number</label>
                        <div className="relative">
                          <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={contactInfo.whatsapp}
                            onChange={(e) => setContactInfo({ ...contactInfo, whatsapp: e.target.value })}
                            className="w-full pl-8 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 shadow-2xs text-slate-800 font-medium"
                          />
                        </div>
                      </div>

                      {/* LinkedIn */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700">LinkedIn</label>
                        <div className="relative">
                          <span className="text-[10px] font-bold text-blue-600 absolute left-3 top-1/2 -translate-y-1/2">in</span>
                          <input
                            type="text"
                            value={contactInfo.linkedin}
                            onChange={(e) => setContactInfo({ ...contactInfo, linkedin: e.target.value })}
                            className="w-full pl-8 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-blue-600 font-medium focus:outline-none focus:border-blue-500 shadow-2xs"
                          />
                        </div>
                      </div>

                      {/* Website */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700">Website</label>
                        <div className="relative">
                          <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={contactInfo.website}
                            onChange={(e) => setContactInfo({ ...contactInfo, website: e.target.value })}
                            className="w-full pl-8 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-blue-600 font-medium focus:outline-none focus:border-blue-500 shadow-2xs"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Address Information Card */}
                  <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-4">
                    <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <MapPin className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Address Information</h3>
                        <p className="text-[11px] text-slate-400">Update your current location</p>
                      </div>
                    </div>

                    <div className="space-y-3.5">
                      {/* Address Textarea */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                          Address <span className="text-rose-500">*</span>
                        </label>
                        <textarea
                          rows={3}
                          value={personalInfo.address}
                          onChange={(e) => setPersonalInfo({ ...personalInfo, address: e.target.value })}
                          className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 shadow-2xs text-slate-800 resize-none font-medium"
                        />
                      </div>

                      {/* City, State, Country Row */}
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                            City <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={personalInfo.city}
                            onChange={(e) => setPersonalInfo({ ...personalInfo, city: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 shadow-2xs text-slate-800 font-medium"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                            State <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={personalInfo.state}
                            onChange={(e) => setPersonalInfo({ ...personalInfo, state: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 shadow-2xs text-slate-800 font-medium"
                          />
                        </div>
                      </div>

                      {/* Country & Pincode Row */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                            Country <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <select
                              value={personalInfo.country}
                              onChange={(e) => setPersonalInfo({ ...personalInfo, country: e.target.value })}
                              className="w-full appearance-none bg-white border border-slate-200 rounded-xl px-3 py-2 pr-7 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                            >
                              <option value="India">India</option>
                              <option value="USA">USA</option>
                              <option value="UK">UK</option>
                            </select>
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-700">Pincode</label>
                          <input
                            type="text"
                            value={personalInfo.pincode}
                            onChange={(e) => setPersonalInfo({ ...personalInfo, pincode: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 shadow-2xs text-slate-800 font-mono font-medium"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Company Information Card */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-4">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <Building className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Company Information</h3>
                      <p className="text-[11px] text-slate-400">Your organization details</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                        Company Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={companyInfo.companyName}
                        onChange={(e) => setCompanyInfo({ ...companyInfo, companyName: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 shadow-2xs text-slate-800 font-medium"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                        Department <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <select
                          value={companyInfo.department}
                          onChange={(e) => setCompanyInfo({ ...companyInfo, department: e.target.value })}
                          className="w-full appearance-none bg-white border border-slate-200 rounded-xl px-3 py-2 pr-7 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                        >
                          <option value="Management">Management</option>
                          <option value="Engineering">Engineering</option>
                          <option value="Operations">Operations</option>
                          <option value="Finance">Finance</option>
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Employee ID</label>
                      <input
                        type="text"
                        value={companyInfo.employeeId}
                        onChange={(e) => setCompanyInfo({ ...companyInfo, employeeId: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 shadow-2xs text-slate-800 font-mono font-medium"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Joining Date</label>
                      <div className="relative">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={companyInfo.joiningDateDisplay}
                          onChange={(e) => setCompanyInfo({ ...companyInfo, joiningDateDisplay: e.target.value })}
                          className="w-full pl-8 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500 shadow-2xs text-slate-800 font-medium"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Work Location</label>
                      <div className="relative">
                        <select
                          value={companyInfo.workLocation}
                          onChange={(e) => setCompanyInfo({ ...companyInfo, workLocation: e.target.value })}
                          className="w-full appearance-none bg-white border border-slate-200 rounded-xl px-3 py-2 pr-7 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                        >
                          <option value="Remote / Vadodara, Gujarat">Remote / Vadodara, Gujarat</option>
                          <option value="Onsite - Vadodara Office">Onsite - Vadodara Office</option>
                          <option value="Remote Global">Remote Global</option>
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Reporting To</label>
                      <div className="relative">
                        <select
                          value={companyInfo.reportingTo}
                          onChange={(e) => setCompanyInfo({ ...companyInfo, reportingTo: e.target.value })}
                          className="w-full appearance-none bg-white border border-slate-200 rounded-xl px-3 py-2 pr-7 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                        >
                          <option value="">Select manager</option>
                          <option value="Board of Directors">Board of Directors</option>
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4. Account & Security Card */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-4">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Account & Security</h3>
                      <p className="text-[11px] text-slate-400">Manage your account settings</p>
                    </div>
                  </div>

                  <div className="space-y-3.5 text-xs">
                    {/* Account Role */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Account Role</label>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-600 text-xs font-medium">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          <span>Administrator</span>
                        </div>
                        <div className="bg-slate-50 border border-slate-200 rounded-xl"></div>
                      </div>
                    </div>

                    {/* Email Verification */}
                    <div className="flex items-center justify-between py-1">
                      <span className="font-semibold text-slate-700">Email Verification</span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                      </span>
                    </div>

                    {/* Password */}
                    <div className="flex items-center justify-between py-1">
                      <span className="font-semibold text-slate-700">Password</span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-slate-600 tracking-wider">••••••••••</span>
                        <button
                          type="button"
                          onClick={() => showGlobalToast?.('Change password dialog opened', 'info')}
                          className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Change
                        </button>
                      </div>
                    </div>

                    {/* Two Factor Authentication Toggle */}
                    <div className="flex items-center justify-between py-1">
                      <span className="font-semibold text-slate-700">Two Factor Authentication</span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={accountSecurity.twoFactor}
                          onChange={(e) => setAccountSecurity({ ...accountSecurity, twoFactor: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                      </label>
                    </div>

                    {/* Active Sessions */}
                    <div className="flex items-center justify-between py-1">
                      <span className="font-semibold text-slate-700">Active Sessions</span>
                      <div className="flex items-center gap-3">
                        <span className="text-slate-600 font-medium">3 active sessions</span>
                        <button
                          type="button"
                          onClick={() => showGlobalToast?.('Active sessions manager opened', 'info')}
                          className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Manage
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Profile Preview & Preferences Card (Span 4) */}
              <div className="lg:col-span-4 space-y-6">
                {/* 1. Profile Preview Card matching screenshot */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-5">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <Eye className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Profile Preview</h3>
                      <p className="text-[11px] text-slate-400">This is how your profile will appear</p>
                    </div>
                  </div>

                  {/* Centered Avatar and Info */}
                  <div className="text-center space-y-2 flex flex-col items-center">
                    <div className="relative">
                      <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-slate-100 shadow-sm mx-auto">
                        <img src={profilePhoto} alt="Profile" className="w-full h-full object-cover" />
                      </div>
                      <span className="absolute bottom-0 right-1 w-3.5 h-3.5 bg-emerald-500 border-2 border-white rounded-full"></span>
                    </div>

                    <div>
                      <div className="flex items-center justify-center gap-1.5">
                        <h4 className="text-sm font-bold text-slate-900">{personalInfo.fullName}</h4>
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-blue-50 text-blue-600">
                          Admin
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 font-medium">{personalInfo.designation}</p>
                      <p className="text-[11px] text-slate-400 font-medium">NetSec InfoTech</p>
                    </div>

                    <p className="text-xs text-slate-500 leading-relaxed text-center px-2 pt-1">{aboutMe}</p>
                  </div>

                  {/* Contact Links Box */}
                  <div className="space-y-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                    <div className="flex items-center gap-2.5">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{contactInfo.email}</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{contactInfo.phone}</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{personalInfo.address}</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Member since 12 Mar 2023</span>
                    </div>

                    <div className="pt-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-600 text-xs font-semibold border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Account Verified
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. Preferences Card matching screenshot */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-4">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <Settings className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Preferences</h3>
                      <p className="text-[11px] text-slate-400">Set your application preferences</p>
                    </div>
                  </div>

                  <div className="space-y-3.5">
                    {/* Theme */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Theme</label>
                      <div className="relative">
                        <select
                          value={preferences.theme}
                          onChange={(e) => setPreferences({ ...preferences, theme: e.target.value })}
                          className="w-full appearance-none bg-white border border-slate-200 rounded-xl pl-8 pr-7 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                        >
                          <option value="Light">Light</option>
                          <option value="Dark">Dark</option>
                          <option value="System">System</option>
                        </select>
                        <Sun className="w-3.5 h-3.5 text-amber-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    {/* Language */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Language</label>
                      <div className="relative">
                        <select
                          value={preferences.language}
                          onChange={(e) => setPreferences({ ...preferences, language: e.target.value })}
                          className="w-full appearance-none bg-white border border-slate-200 rounded-xl pl-8 pr-7 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                        >
                          <option value="English">English</option>
                          <option value="Hindi">Hindi</option>
                          <option value="Gujarati">Gujarati</option>
                        </select>
                        <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    {/* Date Format */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Date Format</label>
                      <div className="relative">
                        <select
                          value={preferences.dateFormat}
                          onChange={(e) => setPreferences({ ...preferences, dateFormat: e.target.value })}
                          className="w-full appearance-none bg-white border border-slate-200 rounded-xl pl-8 pr-7 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                        >
                          <option value="DD MMM YYYY (16 May 2024)">DD MMM YYYY (16 May 2024)</option>
                          <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                          <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                        </select>
                        <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    {/* Time Zone */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Time Zone</label>
                      <div className="relative">
                        <select
                          value={preferences.timeZone}
                          onChange={(e) => setPreferences({ ...preferences, timeZone: e.target.value })}
                          className="w-full appearance-none bg-white border border-slate-200 rounded-xl pl-8 pr-7 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                        >
                          <option value="(GMT+05:30) Asia/Kolkata">(GMT+05:30) Asia/Kolkata</option>
                          <option value="(GMT+00:00) UTC">(GMT+00:00) UTC</option>
                          <option value="(GMT-05:00) America/New_York">(GMT-05:00) America/New_York</option>
                        </select>
                        <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    {/* Currency */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Currency</label>
                      <div className="relative">
                        <select
                          value={preferences.currency}
                          onChange={(e) => setPreferences({ ...preferences, currency: e.target.value })}
                          className="w-full appearance-none bg-white border border-slate-200 rounded-xl pl-8 pr-7 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                        >
                          <option value="INR (₹)">INR (₹)</option>
                          <option value="USD ($)">USD ($)</option>
                          <option value="EUR (€)">EUR (€)</option>
                        </select>
                        <span className="font-bold text-xs text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">₹</span>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    {/* Notifications */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Notifications</label>
                      <div className="relative">
                        <select
                          value={preferences.notifications}
                          onChange={(e) => setPreferences({ ...preferences, notifications: e.target.value })}
                          className="w-full appearance-none bg-white border border-slate-200 rounded-xl pl-8 pr-7 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                        >
                          <option value="Email & In-App">Email & In-App</option>
                          <option value="Email Only">Email Only</option>
                          <option value="In-App Only">In-App Only</option>
                        </select>
                        <Shield className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    {/* Dashboard View */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">Dashboard View</label>
                      <div className="relative">
                        <select
                          value={preferences.dashboardView}
                          onChange={(e) => setPreferences({ ...preferences, dashboardView: e.target.value })}
                          className="w-full appearance-none bg-white border border-slate-200 rounded-xl pl-8 pr-7 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 shadow-2xs"
                        >
                          <option value="Default">Default</option>
                          <option value="Compact">Compact</option>
                          <option value="Extended">Extended</option>
                        </select>
                        <Layers className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Form Action Bar */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition-all cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#155EEF] hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-blue-500/20 transition-all cursor-pointer disabled:opacity-70"
              >
                {isSaving ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Saving to Database...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Save Changes</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          /* ======================= VIEW 2: PROFILE VIEW DIRECTORY ======================= */
          <>
            {/* TOP HEADER ROW: Back button + Title + Edit Profile Button */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => window.history.back()}
                  className="w-10 h-10 rounded-full bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-all shadow-2xs cursor-pointer"
                  title="Go Back"
                >
                  <ArrowLeft className="w-4 h-4 text-blue-600" />
                </button>
                <div>
                  <h1 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight">My Profile</h1>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    View and manage your personal information, account settings and preferences
                  </p>
                </div>
              </div>

              <div className="inline-flex items-center gap-2 bg-slate-100 border border-slate-200 text-slate-600 px-4 py-2 rounded-xl text-xs font-bold self-start sm:self-auto">
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                Read-Only Profile
              </div>
            </div>

            {/* TOP HERO PROFILE CARD */}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 lg:p-7">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                {/* Left: Avatar + Identity + Bio (Span 8) */}
                <div className="lg:col-span-8 flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left">
                  {/* Profile Avatar with Camera Overlay */}
                  <div className="relative shrink-0">
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden border-2 border-slate-100 shadow-sm">
                      <img src={profilePhoto} alt={personalInfo.fullName} className="w-full h-full object-cover" />
                    </div>
                    <button
                      disabled
                      title="Profile editing is disabled"
                      className="hidden"
                    >
                      <Camera className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Name, Designation, Bio */}
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center justify-center sm:justify-start gap-2.5 flex-wrap">
                      <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{personalInfo.fullName}</h2>
                      <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-purple-50 text-purple-700 border border-purple-200">
                        {accountSecurity.accountRole || 'User'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                        <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                        {accountSecurity.status || 'Active'}
                      </span>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-slate-700">{personalInfo.designation}</p>
                      <p className="text-xs text-slate-400 font-medium">NetSec InfoTech &bull; {companyInfo.department}</p>
                    </div>

                    <p className="text-xs text-slate-500 leading-relaxed pt-1 max-w-2xl">
                      {aboutMe}
                    </p>
                  </div>
                </div>

                {/* Right: Quick Contact & Verification Pill (Span 4) */}
                <div className="lg:col-span-4 space-y-2 border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-8 text-xs">
                  <div className="flex items-center gap-2.5 text-slate-600">
                    <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="truncate">{contactInfo.email}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-slate-600">
                    <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{contactInfo.phone}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-slate-600">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{personalInfo.address}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-slate-600">
                    <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Member since {companyInfo.joiningDateDisplay || '15 Jan 2024'}</span>
                  </div>

                  {/* Account Verified Pill */}
                  <div className="pt-1.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-600 border border-emerald-200/60 rounded-lg text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Account Verified
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 6-CARD GRID: (Personal Info, Contact Info, Profile Photo, Company Info, Account & Security, Preferences) */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              {/* CARD 1: Personal Information */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <User className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">Personal Information</h3>
                    </div>
                    <button
                      onClick={() => setIsEditing(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100/70 rounded-lg transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" />
                      Edit
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Full Name</span>
                      <span className="font-semibold text-slate-800">{personalInfo.fullName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Date of Birth</span>
                      <span className="font-semibold text-slate-800">{personalInfo.dateOfBirthDisplay}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Gender</span>
                      <span className="font-semibold text-slate-800">{personalInfo.gender}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Nationality</span>
                      <span className="font-semibold text-slate-800">{personalInfo.nationality}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Language</span>
                      <span className="font-semibold text-slate-800">{personalInfo.languages.join(', ')}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Address</span>
                      <span className="font-semibold text-slate-800 text-right">{personalInfo.address}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* CARD 2: Contact Information */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <Phone className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">Contact Information</h3>
                    </div>
                    <button
                      onClick={() => setIsEditing(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100/70 rounded-lg transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" />
                      Edit
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Email Address</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-800 truncate max-w-[150px]">{contactInfo.email}</span>
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-200">
                          Primary
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Phone Number</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-800">{contactInfo.phone}</span>
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-200">
                          Primary
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Alternate Phone</span>
                      <span className="font-semibold text-slate-800">{contactInfo.alternatePhone}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">WhatsApp</span>
                      <span className="font-semibold text-slate-800">{contactInfo.whatsapp}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">LinkedIn</span>
                      <a
                        href="https://linkedin.com"
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
                      >
                        <span className="truncate max-w-[130px]">{contactInfo.linkedin}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Website</span>
                      <a
                        href="https://netsecinfotech.com"
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
                      >
                        <span>{contactInfo.website}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* CARD 3: Profile Photo */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2.5 pb-3.5 border-b border-slate-100 mb-4">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                      <Camera className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">Profile Photo</h3>
                  </div>

                  {/* Photo Area with dashed border container */}
                  <div className="border border-dashed border-slate-200 rounded-2xl p-5 text-center flex flex-col items-center">
                    <div className="relative mb-3">
                      <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-slate-100 shadow-xs">
                        <img src={profilePhoto} alt="Profile" className="w-full h-full object-cover" />
                      </div>
                      <div className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center border border-white">
                        <Camera className="w-3 h-3" />
                      </div>
                    </div>

                    <p className="text-xs font-semibold text-slate-700">Upload a new profile photo</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">JPG, PNG up to 5MB</p>
                  </div>

                  {/* Action Buttons */}
                  <div className="grid grid-cols-2 gap-3 mt-4">
                    <button
                      onClick={() => setIsEditing(true)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Change Photo
                    </button>
                    <button
                      onClick={() => {
                        setProfilePhoto('');
                        showGlobalToast?.('Photo reset to default', 'info');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>

              {/* CARD 4: Company Information */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <Building className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">Company Information</h3>
                    </div>
                    <button
                      onClick={() => setIsEditing(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100/70 rounded-lg transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" />
                      Edit
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Company Name</span>
                      <span className="font-semibold text-slate-800">{companyInfo.companyName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Designation</span>
                      <span className="font-semibold text-slate-800">{personalInfo.designation}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Department</span>
                      <span className="font-semibold text-slate-800">{companyInfo.department}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Employee ID</span>
                      <span className="font-semibold text-slate-800 font-mono">{companyInfo.employeeId}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Joining Date</span>
                      <span className="font-semibold text-slate-800">{companyInfo.joiningDateDisplay}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Work Location</span>
                      <span className="font-semibold text-slate-800 text-right">{companyInfo.workLocation}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Reporting To</span>
                      <span className="font-semibold text-slate-800">{companyInfo.reportingTo || '—'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* CARD 5: Account & Security */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">Account & Security</h3>
                    </div>
                    <button
                      onClick={() => setIsEditing(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100/70 rounded-lg transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" />
                      Edit
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Account Role</span>
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-600">
                        {accountSecurity.accountRole}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Email Verification</span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Verified
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Two Factor Authentication</span>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span> Not Enabled
                        </span>
                        <button
                          onClick={() => showGlobalToast?.('Enable 2FA modal', 'info')}
                          className="text-blue-600 font-semibold hover:underline cursor-pointer"
                        >
                          Enable
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Last Login</span>
                      <span className="font-semibold text-slate-800">{accountSecurity.lastLogin}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Password</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-slate-700">{accountSecurity.password}</span>
                        <button
                          onClick={() => showGlobalToast?.('Change password dialog opened', 'info')}
                          className="text-blue-600 font-semibold hover:underline cursor-pointer"
                        >
                          Change
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Active Sessions</span>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-800">{accountSecurity.activeSessions}</span>
                        <button
                          onClick={() => showGlobalToast?.('Active sessions manager opened', 'info')}
                          className="text-blue-600 font-semibold hover:underline cursor-pointer"
                        >
                          Manage
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* CARD 6: Preferences */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <Settings className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">Preferences</h3>
                    </div>
                    <button
                      onClick={() => setIsEditing(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100/70 rounded-lg transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" />
                      Edit
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Theme</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                        <Sun className="w-3.5 h-3.5 text-amber-500" /> {preferences.theme}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Language</span>
                      <span className="font-semibold text-slate-800">{preferences.language}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Date Format</span>
                      <span className="font-semibold text-slate-800">{preferences.dateFormat}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Time Zone</span>
                      <span className="font-semibold text-slate-800">{preferences.timeZone}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Currency</span>
                      <span className="font-semibold text-slate-800">{preferences.currency}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Notifications</span>
                      <span className="font-semibold text-slate-800">{preferences.notifications}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Dashboard View</span>
                      <span className="font-semibold text-slate-800">{preferences.dashboardView}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* BOTTOM FULL-WIDTH CARD: About Me */}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-3">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <FileText className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">About Me</h3>
                </div>
                <button
                  onClick={() => setIsEditing(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100/70 rounded-lg transition-colors cursor-pointer"
                >
                  <Edit2 className="w-3 h-3" />
                  Edit
                </button>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed font-normal pt-1">{aboutMe}</p>
            </div>
          </>
        )}
      </main>
    </>
  );
}
