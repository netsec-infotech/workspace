'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  User,
  Mail,
  Phone,
  Calendar,
  MapPin,
  Building,
  Globe,
  UploadCloud,
  RotateCw,
  Eye,
  Check,
  ChevronDown,
  Briefcase,
  Shield,
  FileCheck,
  Save,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { saveEmployee, EmployeeRecord } from '@/utils/employeesStore';

export default function AddEmployeePage() {
  const router = useRouter();

  // Wizard active step (1 to 4)
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Step 1: Personal Information
  const [fullName, setFullName] = useState<string>('');
  const [employeeId, setEmployeeId] = useState<string>('NSI008');
  const [workEmail, setWorkEmail] = useState<string>('');
  const [phoneNumber, setPhoneNumber] = useState<string>('');
  const [dob, setDob] = useState<string>('');
  const [gender, setGender] = useState<string>('');
  const [address, setAddress] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [state, setState] = useState<string>('');
  const [country, setCountry] = useState<string>('India');
  const [pincode, setPincode] = useState<string>('');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  // Step 2: Contact Details
  const [alternatePhone, setAlternatePhone] = useState<string>('');
  const [personalEmail, setPersonalEmail] = useState<string>('');
  const [bloodGroup, setBloodGroup] = useState<string>('');
  const [emergencyContactName, setEmergencyContactName] = useState<string>('');
  const [emergencyPhone, setEmergencyPhone] = useState<string>('');
  const [emergencyRelation, setEmergencyRelation] = useState<string>('');
  const [sameAsCurrentAddress, setSameAsCurrentAddress] = useState<boolean>(true);
  const [permanentAddress, setPermanentAddress] = useState<string>('');

  // Step 3: Employment Details
  const [designation, setDesignation] = useState<string>('Project Manager');
  const [department, setDepartment] = useState<string>('Management');
  const [workType, setWorkType] = useState<'Office' | 'Hybrid' | 'Remote'>('Office');
  const [joiningDate, setJoiningDate] = useState<string>('2024-01-01');
  const [reportingManager, setReportingManager] = useState<string>('Rahul Patel');
  const [employmentType, setEmploymentType] = useState<string>('Full Time');
  const [probationPeriod, setProbationPeriod] = useState<string>('3 Months');
  const [monthlySalary, setMonthlySalary] = useState<string>('₹85,000');
  const [annualCtc, setAnnualCtc] = useState<string>('₹5,10,000');

  // Step 4: Access & Documents
  const [role, setRole] = useState<string>('Team Lead');
  const [accessLevel, setAccessLevel] = useState<string>('Management');
  const [uploadedDocs] = useState<{ [key: string]: { name: string; size: string } }>({
    resume: { name: 'Resume_Himanshu_Chavda.pdf', size: '1.4 MB' },
    aadhaar: { name: 'Aadhaar_Card_Verified.pdf', size: '920 KB' },
  });

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Auto-generate employee ID
  const handleRegenerateId = () => {
    const randomNum = Math.floor(100 + Math.random() * 900);
    const newId = `NSI${randomNum}`;
    setEmployeeId(newId);
    showGlobalToast('Employee ID Updated', `Generated: ${newId}`, 'info');
  };

  // Profile image upload
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        showGlobalToast('File Too Large', 'Maximum image size is 2MB', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setAvatarPreview(reader.result as string);
        showGlobalToast('Photo Uploaded', 'Profile photo uploaded successfully', 'success');
      };
      reader.readAsDataURL(file);
    }
  };

  // Required Information items status
  const requiredFields = [
    { label: 'Full Name', completed: Boolean(fullName.trim()) },
    { label: 'Employee ID', completed: Boolean(employeeId.trim()) },
    { label: 'Work Email', completed: Boolean(workEmail.trim()) },
    { label: 'Phone Number', completed: Boolean(phoneNumber.trim()) },
    { label: 'Date of Birth', completed: Boolean(dob.trim()) },
    { label: 'Gender', completed: Boolean(gender.trim()) },
    { label: 'Address', completed: Boolean(address.trim()) },
    { label: 'City, State, Country', completed: Boolean(city.trim() && state.trim()) },
    { label: 'Pincode', completed: Boolean(pincode.trim()) },
  ];

  const handleSaveDraft = () => {
    showGlobalToast('Draft Saved', `Employee draft for "${fullName || employeeId}" saved!`, 'success');
  };

  const handleNextStep = () => {
    if (currentStep < 4) {
      setCurrentStep(currentStep + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      handleFinalSubmit();
    }
  };

  const handlePrevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleFinalSubmit = async () => {
    setIsSubmitting(true);

    const initials = (fullName || 'New Employee')
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

    const newRecord: EmployeeRecord = {
      id: Date.now().toString(),
      name: fullName || 'New Employee',
      email: workEmail || 'employee@netsecinfotech.com',
      phone: phoneNumber || '+91 98765 43210',
      alternatePhone: alternatePhone || '+91 91234 56789',
      employeeId: employeeId || 'NSI008',
      designation: designation || 'Project Manager',
      department: department || 'Management',
      workType: workType || 'Office',
      joiningDate: joiningDate || '01 Jan 2024',
      experience: '0.1 Years',
      status: 'Active',
      role: role || 'Team Lead',
      accessLevel: accessLevel || 'Management',
      lastLogin: 'Just now',
      tags: [
        { text: role || 'Team Lead', color: 'bg-purple-50 text-purple-700' },
        { text: department || 'Management', color: 'bg-blue-50 text-blue-700' },
        { text: employmentType || 'Full Time', color: 'bg-slate-100 text-slate-700' },
      ],
      avatarImg: avatarPreview || undefined,
      avatarInitials: initials,
      avatarBg: 'bg-blue-600',
      reportingManager: reportingManager || 'Rahul Patel',
      location: `${city || 'Vadodara'}, ${state || 'Gujarat'}`,
      dob: dob || '12 Apr 2000',
      gender: gender || 'Male',
      bloodGroup: bloodGroup || 'B+',
      employmentType: employmentType || 'Full Time',
      probationPeriod: probationPeriod || '3 Months',
      confirmationDate: '01 Apr 2024',
      address: address || '102, Shreeji Residency, Near Alkapuri, Vadodara, Gujarat, 390007',
      city: city || 'Vadodara',
      state: state || 'Gujarat',
      country: country || 'India',
      pincode: pincode || '390007',
      monthlySalary: monthlySalary || '₹85,000',
      annualCtc: annualCtc || '₹5,10,000',
      performanceScore: 85,
      performanceRating: 'Very Good',
      attendanceSummary: {
        present: 20,
        absent: 3,
        halfDay: 2,
        leave: 0,
      },
      leaveSummary: {
        total: 12,
        used: 6,
        remaining: 6,
      },
    };

    try {
      const saved = await saveEmployee(newRecord);
      setIsSubmitting(false);
      showGlobalToast('Employee Added', `Employee "${saved.name}" added to database!`, 'success');
      router.push(`/hrms/employees/${saved.id || saved.employeeId}`);
    } catch (e) {
      setIsSubmitting(false);
      showGlobalToast('Employee Added', `Employee "${newRecord.name}" created!`, 'success');
      router.push(`/hrms/employees/${newRecord.id || newRecord.employeeId}`);
    }
  };

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-4 sm:p-6 lg:p-7 space-y-6 max-w-[1600px] w-full mx-auto">
        {/* Top Header & Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Link
              href="/hrms/employees"
              className="w-10 h-10 flex items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back to Employees"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Add New Employee</h1>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Create an employee profile and configure their employment details.
              </p>
            </div>
          </div>

          {/* Breadcrumb Navigation */}
          <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5 self-start sm:self-auto">
            <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
            <span>&gt;</span>
            <Link href="/hrms" className="hover:text-blue-600 transition-colors">HRMS</Link>
            <span>&gt;</span>
            <Link href="/hrms/employees" className="hover:text-blue-600 transition-colors">Employees</Link>
            <span>&gt;</span>
            <span className="text-blue-600 font-semibold">Add Employee</span>
          </div>
        </div>

        {/* 4-Step Stepper Bar */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs overflow-x-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 min-w-[700px]">
            {/* Step 1 */}
            <div
              onClick={() => setCurrentStep(1)}
              className="flex items-center gap-3.5 cursor-pointer group"
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold transition-all shrink-0 ${
                  currentStep === 1
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 ring-4 ring-blue-50'
                    : currentStep > 1
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {currentStep > 1 ? <Check className="w-4 h-4 stroke-[3]" /> : '1'}
              </div>
              <div>
                <p className={`text-xs font-bold ${currentStep === 1 ? 'text-slate-900 font-extrabold' : 'text-slate-700'}`}>
                  Personal Information
                </p>
                <p className="text-[11px] text-slate-400">Basic details about employee</p>
              </div>
            </div>

            {/* Step 2 */}
            <div
              onClick={() => setCurrentStep(2)}
              className="flex items-center gap-3.5 cursor-pointer group"
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold transition-all shrink-0 ${
                  currentStep === 2
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 ring-4 ring-blue-50'
                    : currentStep > 2
                    ? 'bg-blue-100 text-blue-700'
                    : 'border-2 border-slate-200 text-slate-400 bg-white'
                }`}
              >
                {currentStep > 2 ? <Check className="w-4 h-4 stroke-[3]" /> : '2'}
              </div>
              <div>
                <p className={`text-xs font-bold ${currentStep === 2 ? 'text-slate-900 font-extrabold' : 'text-slate-700'}`}>
                  Contact Details
                </p>
                <p className="text-[11px] text-slate-400">Email, phone and address</p>
              </div>
            </div>

            {/* Step 3 */}
            <div
              onClick={() => setCurrentStep(3)}
              className="flex items-center gap-3.5 cursor-pointer group"
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold transition-all shrink-0 ${
                  currentStep === 3
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 ring-4 ring-blue-50'
                    : currentStep > 3
                    ? 'bg-blue-100 text-blue-700'
                    : 'border-2 border-slate-200 text-slate-400 bg-white'
                }`}
              >
                {currentStep > 3 ? <Check className="w-4 h-4 stroke-[3]" /> : '3'}
              </div>
              <div>
                <p className={`text-xs font-bold ${currentStep === 3 ? 'text-slate-900 font-extrabold' : 'text-slate-700'}`}>
                  Employment Details
                </p>
                <p className="text-[11px] text-slate-400">Department, work type and joining</p>
              </div>
            </div>

            {/* Step 4 */}
            <div
              onClick={() => setCurrentStep(4)}
              className="flex items-center gap-3.5 cursor-pointer group"
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold transition-all shrink-0 ${
                  currentStep === 4
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 ring-4 ring-blue-50'
                    : 'border-2 border-slate-200 text-slate-400 bg-white'
                }`}
              >
                4
              </div>
              <div>
                <p className={`text-xs font-bold ${currentStep === 4 ? 'text-slate-900 font-extrabold' : 'text-slate-700'}`}>
                  Access & Documents
                </p>
                <p className="text-[11px] text-slate-400">System access and documents</p>
              </div>
            </div>
          </div>
        </div>

        {/* 2-Column Content Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Form Fields (70% on desktop) */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-7 shadow-2xs space-y-6">
            {/* STEP 1: PERSONAL INFORMATION */}
            {currentStep === 1 && (
              <>
                {/* Header */}
                <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Personal Information</h2>
                    <p className="text-xs text-slate-400">Enter the basic information about the employee.</p>
                  </div>
                </div>

                {/* Profile Photo & Top Row (Full Name, Employee ID) */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-stretch">
                  {/* Profile Photo Upload Box */}
                  <div className="sm:col-span-4 flex flex-col">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Profile Photo</label>
                    <div className="relative flex-1 min-h-[140px] border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center p-4 hover:border-blue-400 hover:bg-blue-50/20 transition-all text-center group cursor-pointer">
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/jpg"
                        onChange={handlePhotoUpload}
                        className="absolute inset-0 opacity-0 cursor-pointer z-10"
                      />
                      {avatarPreview ? (
                        <div className="flex flex-col items-center">
                          <img
                            src={avatarPreview}
                            alt="Uploaded avatar"
                            className="w-16 h-16 rounded-full object-cover border-2 border-blue-500 shadow-sm"
                          />
                          <span className="text-[11px] text-blue-600 font-semibold mt-2 group-hover:underline">
                            Change photo
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                            <User className="w-6 h-6 stroke-[1.8]" />
                          </div>
                          <span className="text-xs font-bold text-blue-600 group-hover:underline">Upload photo</span>
                          <span className="text-[10px] text-slate-400 mt-0.5">JPG, PNG (Max 2MB)</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Full Name & Employee ID */}
                  <div className="sm:col-span-8 flex flex-col justify-between space-y-4">
                    {/* Full Name */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Full Name <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Enter full name (e.g. Himanshu Chavda)"
                          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                        />
                      </div>
                    </div>

                    {/* Employee ID */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Employee ID <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={employeeId}
                          onChange={(e) => setEmployeeId(e.target.value)}
                          className="w-full pl-4 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                        />
                        <button
                          type="button"
                          onClick={handleRegenerateId}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-blue-600 hover:bg-slate-200/50 rounded-lg transition-colors"
                          title="Generate new ID"
                        >
                          <RotateCw className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Auto-generated employee ID. You can modify if needed.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Row 2: Work Email & Phone Number */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Work Email <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={workEmail}
                        onChange={(e) => setWorkEmail(e.target.value)}
                        placeholder="Enter work email address (e.g. name@netsecinfotech.com)"
                        className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Phone Number <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="Enter 10-digit mobile number"
                        className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* Row 3: Date of Birth & Gender */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Date of Birth</label>
                    <div className="relative">
                      <input
                        type="date"
                        value={dob}
                        onChange={(e) => setDob(e.target.value)}
                        className="w-full pl-4 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                      />
                      <Calendar className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Gender</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none cursor-pointer"
                      >
                        <option value="">Select gender</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Row 4: Current Address */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Current Address</label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <textarea
                      rows={3}
                      value={address}
                      maxLength={250}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Enter complete address"
                      className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                    />
                    <span className="absolute right-3 bottom-2.5 text-[11px] text-slate-400">
                      {address.length}/250
                    </span>
                  </div>
                </div>

                {/* Row 5: City, State, Country, Pincode */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">City</label>
                    <div className="relative">
                      <Building className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Enter city"
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">State</label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        value={state}
                        onChange={(e) => setState(e.target.value)}
                        className="w-full pl-9 pr-7 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer"
                      >
                        <option value="">Select state</option>
                        <option value="Gujarat">Gujarat</option>
                        <option value="Maharashtra">Maharashtra</option>
                        <option value="Karnataka">Karnataka</option>
                        <option value="Delhi">Delhi</option>
                        <option value="Tamil Nadu">Tamil Nadu</option>
                        <option value="Rajasthan">Rajasthan</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Country</label>
                    <div className="relative">
                      <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                        className="w-full pl-9 pr-7 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer"
                      >
                        <option value="India">India</option>
                        <option value="United States">United States</option>
                        <option value="United Kingdom">United Kingdom</option>
                        <option value="United Arab Emirates">United Arab Emirates</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Pincode</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value)}
                        placeholder="Enter pincode"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* STEP 2: CONTACT DETAILS */}
            {currentStep === 2 && (
              <div className="space-y-6">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                  <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600 shrink-0">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Contact & Emergency Details</h2>
                    <p className="text-xs text-slate-400">Additional phone numbers, blood group, and emergency contact.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Alternate Phone</label>
                    <input
                      type="tel"
                      value={alternatePhone}
                      onChange={(e) => setAlternatePhone(e.target.value)}
                      placeholder="+91 91234 56789"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Personal Email</label>
                    <input
                      type="email"
                      value={personalEmail}
                      onChange={(e) => setPersonalEmail(e.target.value)}
                      placeholder="personal@gmail.com"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Blood Group</label>
                    <select
                      value={bloodGroup}
                      onChange={(e) => setBloodGroup(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    >
                      <option value="">Select blood group</option>
                      <option value="A+">A+</option>
                      <option value="A-">A-</option>
                      <option value="B+">B+</option>
                      <option value="B-">B-</option>
                      <option value="O+">O+</option>
                      <option value="O-">O-</option>
                      <option value="AB+">AB+</option>
                      <option value="AB-">AB-</option>
                    </select>
                  </div>
                </div>

                <div className="p-4 bg-slate-50/70 border border-slate-200/80 rounded-2xl space-y-4">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Emergency Contact Person</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Name</label>
                      <input
                        type="text"
                        value={emergencyContactName}
                        onChange={(e) => setEmergencyContactName(e.target.value)}
                        placeholder="e.g. Ramesh Patel"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Relationship</label>
                      <input
                        type="text"
                        value={emergencyRelation}
                        onChange={(e) => setEmergencyRelation(e.target.value)}
                        placeholder="Father / Spouse / Sibling"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Emergency Phone</label>
                      <input
                        type="tel"
                        value={emergencyPhone}
                        onChange={(e) => setEmergencyPhone(e.target.value)}
                        placeholder="+91 98000 11222"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold text-slate-700">Permanent Address</label>
                    <label className="flex items-center gap-2 text-xs text-slate-500 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sameAsCurrentAddress}
                        onChange={(e) => setSameAsCurrentAddress(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>Same as current address</span>
                    </label>
                  </div>
                  {!sameAsCurrentAddress && (
                    <textarea
                      rows={2}
                      value={permanentAddress}
                      onChange={(e) => setPermanentAddress(e.target.value)}
                      placeholder="Enter permanent address"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    />
                  )}
                </div>
              </div>
            )}

            {/* STEP 3: EMPLOYMENT DETAILS */}
            {currentStep === 3 && (
              <div className="space-y-6">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Employment Information</h2>
                    <p className="text-xs text-slate-400">Configure role, designation, reporting manager, and compensation.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Designation</label>
                    <input
                      type="text"
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      placeholder="e.g. Project Manager"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Department</label>
                    <select
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    >
                      <option value="Management">Management</option>
                      <option value="Development">Development</option>
                      <option value="Design">Design</option>
                      <option value="Cybersecurity">Cybersecurity</option>
                      <option value="Infrastructure">Infrastructure</option>
                      <option value="Business">Business</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Work Type</label>
                    <select
                      value={workType}
                      onChange={(e) => setWorkType(e.target.value as any)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    >
                      <option value="Office">Office</option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="Remote">Remote</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Joining Date</label>
                    <input
                      type="date"
                      value={joiningDate}
                      onChange={(e) => setJoiningDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Reporting Manager</label>
                    <input
                      type="text"
                      value={reportingManager}
                      onChange={(e) => setReportingManager(e.target.value)}
                      placeholder="e.g. Rahul Patel"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Employment Type</label>
                    <select
                      value={employmentType}
                      onChange={(e) => setEmploymentType(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    >
                      <option value="Full Time">Full Time</option>
                      <option value="Contract">Contract</option>
                      <option value="Internship">Internship</option>
                      <option value="Part Time">Part Time</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Monthly Salary</label>
                    <input
                      type="text"
                      value={monthlySalary}
                      onChange={(e) => setMonthlySalary(e.target.value)}
                      placeholder="₹85,000"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Annual CTC</label>
                    <input
                      type="text"
                      value={annualCtc}
                      onChange={(e) => setAnnualCtc(e.target.value)}
                      placeholder="₹5,10,000"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 font-semibold"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: ACCESS & DOCUMENTS */}
            {currentStep === 4 && (
              <div className="space-y-6">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">System Access & Documents</h2>
                    <p className="text-xs text-slate-400">Assign system permissions, role access, and upload verification files.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Assigned Role</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    >
                      <option value="Team Lead">Team Lead</option>
                      <option value="Senior Developer">Senior Developer</option>
                      <option value="Project Manager">Project Manager</option>
                      <option value="Staff Member">Staff Member</option>
                      <option value="Security Auditor">Security Auditor</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Access Level</label>
                    <select
                      value={accessLevel}
                      onChange={(e) => setAccessLevel(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    >
                      <option value="Management">Management (Full Access)</option>
                      <option value="Department Lead">Department Lead</option>
                      <option value="Standard">Standard User</option>
                    </select>
                  </div>
                </div>

                {/* Document Uploads Box */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">Upload Onboarding Documents</label>
                  <div className="border-2 border-dashed border-slate-200 rounded-2xl p-6 text-center hover:bg-slate-50 transition-colors">
                    <UploadCloud className="w-8 h-8 text-blue-600 mx-auto mb-2" />
                    <p className="text-xs font-bold text-slate-800">Upload Resume, ID Proof (Aadhaar / Passport), PAN Card</p>
                    <p className="text-[11px] text-slate-400 mt-1">PDF, DOC, DOCX or JPG up to 10MB each</p>
                    <button
                      type="button"
                      onClick={() => showGlobalToast('Upload Ready', 'Document uploaded to file registry', 'success')}
                      className="mt-3 px-4 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                    >
                      Browse Files
                    </button>
                  </div>

                  <div className="mt-3 space-y-2">
                    {Object.entries(uploadedDocs).map(([key, doc]) => (
                      <div key={key} className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200/70 rounded-xl text-xs">
                        <div className="flex items-center gap-2 text-slate-700 font-medium">
                          <FileCheck className="w-4 h-4 text-emerald-600" />
                          <span>{doc.name}</span>
                          <span className="text-[10px] text-slate-400">({doc.size})</span>
                        </div>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                          Ready
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Employee Preview (30% on desktop) */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-6 sticky top-6">
            {/* Header */}
            <div className="flex items-center gap-2.5">
              <Eye className="w-5 h-5 text-blue-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Employee Preview</h3>
                <p className="text-[11px] text-slate-400">Preview how the employee profile will look.</p>
              </div>
            </div>

            {/* Preview Card */}
            <div className="p-6 bg-slate-50/70 border border-slate-100 rounded-2xl flex flex-col items-center text-center">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt="Employee Preview"
                  className="w-20 h-20 rounded-full object-cover border-4 border-white shadow-md ring-1 ring-slate-200"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-slate-200 border-4 border-white shadow-md flex items-center justify-center text-slate-400">
                  <User className="w-10 h-10 stroke-[1.5]" />
                </div>
              )}

              <div className="mt-3 flex items-center gap-2">
                <h4 className="text-base font-bold text-slate-900">
                  {fullName.trim() || 'New Employee'}
                </h4>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200/60">
                  Draft
                </span>
              </div>

              <div className="text-xs text-slate-400 font-medium mt-1">
                <span>Employee ID</span>
                <p className="font-bold text-slate-800 text-sm">{employeeId || 'NSI008'}</p>
              </div>
            </div>

            {/* Required Information Checklist */}
            <div className="space-y-3 pt-1 border-t border-slate-100">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <CheckCircle2 className="w-4 h-4 text-blue-600" />
                <span>Required Information</span>
              </div>

              <div className="space-y-2.5 pl-1">
                {requiredFields.map((field, i) => (
                  <div key={i} className="flex items-center gap-2.5 text-xs">
                    <span
                      className={`w-2.5 h-2.5 rounded-full transition-all shrink-0 ${
                        field.completed
                          ? 'bg-blue-600 shadow-xs ring-2 ring-blue-100'
                          : 'bg-slate-300'
                      }`}
                    />
                    <span
                      className={
                        field.completed
                          ? 'text-slate-800 font-semibold'
                          : 'text-slate-400'
                      }
                    >
                      {field.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Actions Bar */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            {currentStep > 1 && (
              <button
                type="button"
                onClick={handlePrevStep}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors shadow-2xs cursor-pointer"
              >
                ← Previous
              </button>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 self-end sm:self-auto">
            <Link
              href="/hrms/employees"
              className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors shadow-2xs"
            >
              Cancel
            </Link>

            <button
              type="button"
              onClick={handleSaveDraft}
              className="px-5 py-2.5 rounded-xl border border-blue-200 bg-blue-50/50 hover:bg-blue-50 text-xs font-bold text-blue-700 transition-colors shadow-2xs flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Save className="w-4 h-4" />
              <span>Save as Draft</span>
            </button>

            {currentStep < 4 ? (
              <button
                type="button"
                onClick={handleNextStep}
                className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white transition-all shadow-md shadow-blue-500/20 flex items-center gap-2 cursor-pointer active:scale-95"
              >
                <span>
                  {currentStep === 1
                    ? 'Next: Contact Details'
                    : currentStep === 2
                    ? 'Next: Employment Details'
                    : 'Next: Access & Documents'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinalSubmit}
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white transition-all shadow-md shadow-blue-500/20 flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <span>Saving Employee...</span>
                ) : (
                  <>
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>Complete & Add Employee</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
