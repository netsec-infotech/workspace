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
      joiningDateDisplay: u.joining_date ? String(u.joining_date).slice(0, 10) : prev.joiningDateDisplay,
      reportingTo: u.reporting_manager || prev.reportingTo,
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

        // Fetch fresh read-only profile from PostgreSQL backend
        const res = await fetch('/api/auth/profile');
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
        title="My Profile"
        subtitle="View-only personal information, account details and preferences"
      />

      <main className="p-4 sm:p-6 lg:p-7 space-y-6 max-w-[1720px] w-full mx-auto flex-1 font-sans text-slate-800">
          {/* ======================= PROFILE VIEW (READ-ONLY) ======================= */}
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
                    View your personal information, company details and account summary (read-only)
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

                    <p className="text-xs font-semibold text-slate-700">Profile photo (read-only)</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Managed by administrator</p>
                  </div>

                  {/* Read-only notice */}
                  <div className="mt-4 px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-xl text-[11px] font-medium text-slate-500 text-center">
                    Photo updates are managed by your administrator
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

                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Active Sessions</span>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-800">{accountSecurity.activeSessions}</span>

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

              </div>

              <p className="text-xs text-slate-600 leading-relaxed font-normal pt-1">{aboutMe}</p>
            </div>
        </>
      </main>
    </>
  );
}
