'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import {
  ArrowLeft,
  Camera,
  Upload,
  Eye,
  EyeOff,
  Check,
  Shield,
  User,
  Mail,
  Phone,
  Briefcase,
  Building,
  MapPin,
  Calendar,
  Lock,
  FileText,
  UserCheck,
  AlertCircle,
  ChevronDown,
} from 'lucide-react';

export default function CreateNewUserPage() {
  const router = useRouter();

  // Basic Information
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState('Development');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [mobileNumber, setMobileNumber] = useState('');

  // Account Information
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('Admin@123');
  const [confirmPassword, setConfirmPassword] = useState('Admin@123');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [sendWelcomeEmail, setSendWelcomeEmail] = useState(true);

  const handleEmailInput = (val: string) => {
    setEmail(val);
  };

  const handleMobileInput = (val: string) => {
    setMobileNumber(val);
  };

  // Work Information
  const [reportingManager, setReportingManager] = useState('Himanshu Chavda');
  const [joiningDate, setJoiningDate] = useState('2026-10-06');
  const [workLocation, setWorkLocation] = useState('Vadodara Office');
  const [employmentType, setEmploymentType] = useState('Full Time');
  const [dob, setDob] = useState('1998-05-15');
  const [gender, setGender] = useState('Male');

  // Contact & Address
  const [altPhone, setAltPhone] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [address, setAddress] = useState('211, Lelleria 1038 near Sevasi Checkpost Gotri-sevas canal road Vadodara 391101');

  // Role
  const [role, setRole] = useState('Employee');
  const [availableRoles, setAvailableRoles] = useState<string[]>([
    'Super Admin',
    'Admin',
    'HR Manager',
    'Team Lead',
    'Developer',
    'Employee',
    'Finance Manager',
    'Client',
  ]);

  React.useEffect(() => {
    fetch('/api/auth/roles')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          const names = data.map((r: any) => r.name);
          setAvailableRoles(Array.from(new Set([...names, ...availableRoles])));
        }
      })
      .catch(() => {});
  }, []);

  const allModules = [
    'Dashboard',
    'Projects',
    'Clients',
    'Tickets',
    'Invoices',
    'Payment Records',
    'Reports',
    'Team Management',
    'Settings',
  ];
  const [permissions, setPermissions] = useState<string[]>([
    'Dashboard',
    'Projects',
    'Clients',
    'Tickets',
  ]);

  // Account Status
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [forcePasswordChange, setForcePasswordChange] = useState(true);
  const [sendNotification, setSendNotification] = useState(true);

  // Additional Notes
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleTogglePermission = (mod: string) => {
    setPermissions((prev) =>
      prev.includes(mod) ? prev.filter((p) => p !== mod) : [...prev, mod]
    );
  };

  const handleSelectAllPermissions = () => {
    if (permissions.length === allModules.length) {
      setPermissions([]);
    } else {
      setPermissions([...allModules]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName || !email) {
      setErrorMessage('Full name and official email address are required.');
      return;
    }

    if (password.trim() !== confirmPassword.trim()) {
      setErrorMessage('Passwords do not match. Both passwords must be identical to create user.');
      return;
    }

    setLoading(true);
    setErrorMessage('');

    try {
      const finalUsername = username ? username.trim() : email.split('@')[0];
      const finalPassword = password ? password.trim() : 'Admin@123';
      const finalEmpId = employeeId ? employeeId.trim() : `EMP-${Math.floor(100 + Math.random() * 900)}`;

      const payload = {
        name: fullName,
        username: finalUsername,
        email,
        password: finalPassword,
        phone: mobileNumber ? `${countryCode} ${mobileNumber}` : '+91 98765 43210',
        designation: designation || 'Software Engineer',
        role,
        department,
        status,
        joined_date: new Date(joiningDate).toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
        employee_id: finalEmpId,
        reporting_manager: reportingManager,
        employment_type: employmentType,
        location: workLocation,
        permissions,
        avatar_img: photoPreview,
        additional_notes: notes,
      };

      const res = await fetch('/api/auth/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error('Failed to create user in database');
      }

      router.push('/team');
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1500px] w-full mx-auto">
        {/* Breadcrumb Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/team"
              className="w-10 h-10 flex items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back to Users & Manage"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium mb-0.5">
                <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
                <span>&gt;</span>
                <Link href="/team" className="hover:text-blue-600 transition-colors">Team</Link>
                <span>&gt;</span>
                <Link href="/team" className="hover:text-blue-600 transition-colors">Users &amp; Manage</Link>
                <span>&gt;</span>
                <span className="text-slate-700 font-semibold">Create New User</span>
              </div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Create New User</h1>
            </div>
          </div>
        </div>

        {errorMessage && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-3 text-rose-700 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (8 cols) */}
            <div className="lg:col-span-8 space-y-6">
              {/* 1. Basic Information */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-5">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                    1. Basic Information
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Enter the fundamental profile details and identifiers for this member.
                  </p>
                </div>

                {/* Profile Photo Uploader */}
                <div className="flex items-center gap-5">
                  <div className="relative">
                    {photoPreview ? (
                      <img
                        src={photoPreview}
                        alt="Preview"
                        className="w-20 h-20 rounded-full object-cover border-2 border-white ring-4 ring-blue-50 shadow-md"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                        <User className="w-9 h-9" />
                      </div>
                    )}
                    <label
                      htmlFor="photo-upload"
                      className="absolute bottom-0 right-0 p-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-md cursor-pointer transition-colors"
                      title="Upload photo"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <input
                        id="photo-upload"
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <div>
                    <label
                      htmlFor="photo-upload"
                      className="inline-block px-3.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer shadow-2xs transition-all"
                    >
                      Choose File
                    </label>
                    <p className="text-[11px] text-slate-400 mt-1">
                      PNG, JPG, or WEBP up to 5MB. 400x400px recommended.
                    </p>
                  </div>
                </div>

                {/* Basic Fields Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Rahul Patel"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Employee ID
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. EMP-013"
                      value={employeeId}
                      onChange={(e) => setEmployeeId(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Designation <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Senior Frontend Developer"
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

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
                        <option value="IT / Infrastructure">IT / Infrastructure</option>
                        <option value="Sales & Marketing">Sales & Marketing</option>
                        <option value="Human Resources">Human Resources</option>
                        <option value="Quality Assurance">Quality Assurance</option>
                        <option value="Business">Business</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Official Email Address <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="email"
                      placeholder="e.g. rahul@netsecinfotech.com"
                      value={email}
                      onChange={(e) => handleEmailInput(e.target.value)}
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Mobile Number <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="px-2.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-700 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 shrink-0"
                      >
                        <option value="+91">+91 (IN)</option>
                        <option value="+1">+1 (US)</option>
                        <option value="+44">+44 (UK)</option>
                        <option value="+971">+971 (UAE)</option>
                      </select>
                      <input
                        type="text"
                        placeholder="98765 43210"
                        value={mobileNumber}
                        onChange={(e) => handleMobileInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Account Information */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                    2. Account Information
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Credentials and login setup for the NetSec Portal.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Username <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. rahul.patel"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        placeholder="••••••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={`w-full px-3.5 py-2.5 pr-10 bg-slate-50/70 border rounded-xl focus:bg-white focus:outline-none ${
                          confirmPassword && password !== confirmPassword
                            ? 'border-rose-400 ring-2 ring-rose-100'
                            : 'border-slate-200 focus:ring-2 focus:ring-blue-500/20'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Confirm Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        placeholder="••••••••••••"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className={`w-full px-3.5 py-2.5 pr-10 bg-slate-50/70 border rounded-xl focus:bg-white focus:outline-none ${
                          confirmPassword && password !== confirmPassword
                            ? 'border-rose-400 ring-2 ring-rose-100'
                            : 'border-slate-200 focus:ring-2 focus:ring-blue-500/20'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Password Match Status */}
                  {confirmPassword.length > 0 && (
                    <div className="sm:col-span-3">
                      {password.trim() === confirmPassword.trim() ? (
                        <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Both passwords match
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold text-rose-600 flex items-center gap-1">
                          ✕ Passwords do not match. You cannot save until both passwords are identical.
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Send Welcome Email Toggle Switch */}
                <div className="flex items-center justify-between p-3.5 bg-slate-50/70 rounded-xl border border-slate-200">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">Send Welcome Email</p>
                    <p className="text-[11px] text-slate-400">
                      Send initial login credentials and setup link to the official email address.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sendWelcomeEmail}
                      onChange={(e) => setSendWelcomeEmail(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600" />
                  </label>
                </div>
              </div>

              {/* 3. Work Information */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                    3. Work Information
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Organizational hierarchy, dates, and employment specifics.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Reporting Manager
                    </label>
                    <div className="relative">
                      <select
                        value={reportingManager}
                        onChange={(e) => setReportingManager(e.target.value)}
                        className="w-full appearance-none px-3.5 py-2.5 pr-8 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                      >
                        <option value="Himanshu Chavda">Himanshu Chavda</option>
                        <option value="Rahul Patel">Rahul Patel</option>
                        <option value="Karan Shah">Karan Shah</option>
                        <option value="Amit Trivedi">Amit Trivedi</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Joining Date
                    </label>
                    <input
                      type="date"
                      value={joiningDate}
                      onChange={(e) => setJoiningDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Work Location
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Vadodara Office"
                      value={workLocation}
                      onChange={(e) => setWorkLocation(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Employment Type
                    </label>
                    <div className="relative">
                      <select
                        value={employmentType}
                        onChange={(e) => setEmploymentType(e.target.value)}
                        className="w-full appearance-none px-3.5 py-2.5 pr-8 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                      >
                        <option value="Full Time">Full Time</option>
                        <option value="Part Time">Part Time</option>
                        <option value="Contract">Contract</option>
                        <option value="Intern">Intern</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Gender
                    </label>
                    <div className="relative">
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="w-full appearance-none px-3.5 py-2.5 pr-8 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                      >
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                        <option value="Prefer not to say">Prefer not to say</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Contact & Address Information */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                    4. Contact &amp; Address Information
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Emergency and physical residence data.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Alternate Mobile
                    </label>
                    <input
                      type="text"
                      placeholder="+91 98765 00000"
                      value={altPhone}
                      onChange={(e) => setAltPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Emergency Contact Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Ramesh Patel (Father)"
                      value={emergencyContactName}
                      onChange={(e) => setEmergencyContactName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Emergency Phone Number
                    </label>
                    <input
                      type="text"
                      placeholder="+91 98765 11111"
                      value={emergencyContactPhone}
                      onChange={(e) => setEmergencyContactPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                <div className="text-xs">
                  <label className="block text-slate-700 font-semibold mb-1">
                    Permanent / Current Address
                  </label>
                  <textarea
                    rows={2}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800"
                  />
                </div>
              </div>
            </div>

            {/* Right Column (4 cols) */}
            <div className="lg:col-span-4 space-y-6">
              {/* 5. Role */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                    5. Role
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Assign system role. Module accessibility is inherited from Role configuration.
                  </p>
                </div>

                <div className="text-xs">
                  <label className="block text-slate-700 font-semibold mb-1.5">
                    Select Role <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="w-full appearance-none px-3.5 py-2.5 pr-8 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                    >
                      {availableRoles.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Module Permissions Toggles */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-xs font-semibold text-slate-800">
                      Module Permissions
                    </span>
                    <button
                      type="button"
                      onClick={handleSelectAllPermissions}
                      className="text-[11px] text-blue-600 hover:text-blue-700 font-semibold"
                    >
                      {permissions.length === allModules.length ? 'Deselect All' : 'Select All'}
                    </button>
                  </div>

                  <div className="space-y-2 border border-slate-100 rounded-xl p-3 bg-slate-50/40">
                    {allModules.map((mod) => {
                      const isChecked = permissions.includes(mod);
                      return (
                        <div
                          key={mod}
                          onClick={() => handleTogglePermission(mod)}
                          className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-100/60 cursor-pointer transition-colors"
                        >
                          <span className="text-xs font-medium text-slate-700">{mod}</span>
                          <div
                            className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                              isChecked
                                ? 'bg-blue-600 border-blue-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 6. Account Status */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                    6. Account Status
                  </h2>
                </div>

                <div className="space-y-2 text-xs">
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      value="Active"
                      checked={status === 'Active'}
                      onChange={() => setStatus('Active')}
                      className="text-blue-600 focus:ring-blue-500"
                    />
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span className="font-semibold text-slate-800">Active</span>
                    <span className="text-slate-400 text-[11px] ml-auto">Can sign in immediately</span>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      value="Inactive"
                      checked={status === 'Inactive'}
                      onChange={() => setStatus('Inactive')}
                      className="text-blue-600 focus:ring-blue-500"
                    />
                    <span className="w-2 h-2 rounded-full bg-slate-400" />
                    <span className="font-semibold text-slate-800">Inactive</span>
                    <span className="text-slate-400 text-[11px] ml-auto">Sign in disabled</span>
                  </label>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={forcePasswordChange}
                      onChange={(e) => setForcePasswordChange(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-slate-600">Force password change on first login</span>
                  </label>

                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sendNotification}
                      onChange={(e) => setSendNotification(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-slate-600">Send notification to user upon creation</span>
                  </label>
                </div>
              </div>

              {/* 7. Additional Notes */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-3">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                    7. Additional Notes
                  </h2>
                </div>

                <textarea
                  rows={3}
                  placeholder="Add any internal HR notes or remarks about this employee..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-xs text-slate-800"
                />
              </div>

              {/* Form Bottom Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <Link
                  href="/team"
                  className="px-5 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold rounded-xl text-xs transition-all shadow-2xs"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold rounded-xl text-xs transition-all shadow-xs flex items-center gap-2"
                >
                  {loading ? 'Creating...' : 'Create User'}
                </button>
              </div>
            </div>
          </div>
        </form>
      </main>
    </>
  );
}
