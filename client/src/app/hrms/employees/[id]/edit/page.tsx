'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  User,
  Mail,
  Phone,
  Calendar,
  MapPin,
  Building,
  Briefcase,
  Shield,
  RotateCw,
  Camera,
  Key,
  Download,
  Power,
  Lock,
  MoreVertical,
  Droplets,
  Clock,
  Layers,
  ChevronDown,
  Users,
} from 'lucide-react';
import {
  getEmployeeById,
  saveEmployee,
  deleteEmployee,
  EmployeeRecord,
  INITIAL_EMPLOYEES,
} from '@/utils/employeesStore';

export default function EditEmployeePage() {
  const params = useParams();
  const router = useRouter();
  const empId = (params?.id as string) || '1';

  const [employee, setEmployee] = useState<EmployeeRecord>(INITIAL_EMPLOYEES[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  // Form Fields
  // Section 1: Personal Information
  const [fullName, setFullName] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [dob, setDob] = useState('12 Apr 2000');
  const [gender, setGender] = useState('Male');
  const [bloodGroup, setBloodGroup] = useState('B+');

  // Section 2: Contact Information
  const [workEmail, setWorkEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [currentAddress, setCurrentAddress] = useState('');
  const [city, setCity] = useState('Vadodara');
  const [state, setState] = useState('Gujarat');
  const [country, setCountry] = useState('India');
  const [pincode, setPincode] = useState('390007');

  // Section 3: Employment Details
  const [department, setDepartment] = useState('Management');
  const [designation, setDesignation] = useState('Project Manager');
  const [workType, setWorkType] = useState<'Office' | 'Hybrid' | 'Remote'>('Office');
  const [joiningDate, setJoiningDate] = useState('01 Jan 2024');
  const [reportingManager, setReportingManager] = useState('Rahul Patel');
  const [employmentType, setEmploymentType] = useState('Full Time');
  const [probationPeriod, setProbationPeriod] = useState('3 Months');
  const [confirmationDate, setConfirmationDate] = useState('01 Apr 2024');
  const [experience, setExperience] = useState('1.5 Years');

  // Section 4: Access & Role
  const [role, setRole] = useState('Team Lead');
  const [status, setStatus] = useState<'Active' | 'Inactive' | 'On Leave'>('Active');
  const [accessLevel, setAccessLevel] = useState('Management');

  useEffect(() => {
    const loaded = getEmployeeById(empId);
    if (loaded) {
      setEmployee(loaded);
      setFullName(loaded.name || '');
      setEmployeeId(loaded.employeeId || '');
      setDob(loaded.dob || '12 Apr 2000');
      setGender(loaded.gender || 'Male');
      setBloodGroup(loaded.bloodGroup || 'B+');
      setWorkEmail(loaded.email || '');
      setPhoneNumber(loaded.phone || '');
      setAlternatePhone(loaded.alternatePhone || '+91 91234 56789');
      setCurrentAddress(loaded.address || '102, Shreeji Residency, Near Alkapuri, Vadodara, Gujarat, 390007');
      setCity(loaded.city || 'Vadodara');
      setState(loaded.state || 'Gujarat');
      setCountry(loaded.country || 'India');
      setPincode(loaded.pincode || '390007');
      setDepartment(loaded.department || 'Management');
      setDesignation(loaded.designation || 'Project Manager');
      setWorkType(loaded.workType || 'Office');
      setJoiningDate(loaded.joiningDate || '01 Jan 2024');
      setReportingManager(loaded.reportingManager || 'Rahul Patel');
      setEmploymentType(loaded.employmentType || 'Full Time');
      setProbationPeriod(loaded.probationPeriod || '3 Months');
      setConfirmationDate(loaded.confirmationDate || '01 Apr 2024');
      setExperience(loaded.experience || '1.5 Years');
      setRole(loaded.role || 'Team Lead');
      setStatus(loaded.status || 'Active');
      setAccessLevel(loaded.accessLevel || 'Management');
      if (loaded.avatarImg) {
        setAvatarPreview(loaded.avatarImg);
      }
    }
  }, [empId]);

  const handleRegenerateId = () => {
    const randomNum = Math.floor(100 + Math.random() * 900);
    const newId = `NSI${randomNum}`;
    setEmployeeId(newId);
    showGlobalToast('ID Regenerated', `Generated ID: ${newId}`, 'info');
  };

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
        showGlobalToast('Photo Updated', 'Profile photo uploaded', 'success');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const initials = (fullName || employee.name || 'EM')
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

    const updatedRecord: EmployeeRecord = {
      ...employee,
      name: fullName,
      employeeId,
      dob,
      gender,
      bloodGroup,
      email: workEmail,
      phone: phoneNumber,
      alternatePhone,
      address: currentAddress,
      city,
      state,
      country,
      pincode,
      department,
      designation,
      workType,
      joiningDate,
      reportingManager,
      employmentType,
      probationPeriod,
      confirmationDate,
      experience,
      role,
      status,
      accessLevel,
      avatarImg: avatarPreview || employee.avatarImg,
      avatarInitials: initials,
      location: `${city}, ${state}`,
      tags: [
        { text: role, color: 'bg-purple-50 text-purple-700' },
        { text: department, color: 'bg-blue-50 text-blue-700' },
        { text: employmentType, color: 'bg-slate-100 text-slate-700' },
      ],
    };

    try {
      await saveEmployee(updatedRecord);
      setEmployee(updatedRecord);
      showGlobalToast(
        'Employee Updated',
        `Changes to "${updatedRecord.name}" saved to database successfully!`,
        'success'
      );
      setTimeout(() => {
        setIsSubmitting(false);
        router.push(`/hrms/employees/${updatedRecord.id || updatedRecord.employeeId}`);
      }, 500);
    } catch (err) {
      setIsSubmitting(false);
      showGlobalToast('Error', 'Failed to update employee in database.', 'error');
    }
  };

  const handleDeactivate = async () => {
    const newStatus = status === 'Active' ? 'Inactive' : 'Active';
    setStatus(newStatus as any);
    const updated = { ...employee, status: newStatus as any };
    await saveEmployee(updated);
    setEmployee(updated);
    showGlobalToast('Status Updated', `Employee marked as ${newStatus} in database.`, 'info');
  };

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-4 sm:p-6 lg:p-7 space-y-6 max-w-[1600px] w-full mx-auto">
        {/* Breadcrumb Navigation */}
        <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
          <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
          <span>&gt;</span>
          <Link href="/hrms" className="hover:text-blue-600 transition-colors">HRMS</Link>
          <span>&gt;</span>
          <Link href="/hrms/employees" className="hover:text-blue-600 transition-colors">Employees</Link>
          <span>&gt;</span>
          <span className="text-blue-600 font-semibold">Edit Employee</span>
        </div>

        {/* Top Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Link
              href={`/hrms/employees/${employee.id || empId}`}
              className="w-10 h-10 flex items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Edit Employee</h1>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Update employee information and manage their profile details.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-400 hover:text-slate-600 transition-colors shadow-2xs"
            title="Options"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        </div>

        {/* Form Layout: 2 Columns */}
        <form onSubmit={handleUpdate} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Form Fields (70% on desktop) */}
          <div className="lg:col-span-8 space-y-6">
            {/* 1. PERSONAL INFORMATION */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-7 shadow-2xs space-y-6">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                  1
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Personal Information</h2>
                  <p className="text-xs text-slate-400">Basic details about the employee.</p>
                </div>
              </div>

              {/* Photo & Name / ID */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
                {/* Profile Photo */}
                <div className="sm:col-span-4 flex flex-col items-center sm:items-start">
                  <span className="block text-xs font-semibold text-slate-700 mb-2">Profile Photo</span>
                  <div className="relative group cursor-pointer">
                    {avatarPreview ? (
                      <img
                        src={avatarPreview}
                        alt={fullName}
                        className="w-24 h-24 rounded-full object-cover border-4 border-white shadow-md ring-1 ring-slate-200"
                      />
                    ) : (
                      <div className="w-24 h-24 rounded-full bg-blue-600 text-white flex items-center justify-center text-2xl font-bold border-4 border-white shadow-md">
                        {employee.avatarInitials || 'HC'}
                      </div>
                    )}
                    <label className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-md border-2 border-white cursor-pointer transition-transform hover:scale-110">
                      <Camera className="w-4 h-4" />
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                  </div>
                  <span className="text-[10px] text-slate-400 mt-2">JPG, PNG (Max 2MB)</span>
                </div>

                {/* Name & ID */}
                <div className="sm:col-span-8 space-y-4">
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
                        placeholder="Himanshu Chavda"
                        className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Employee ID <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={employeeId}
                        onChange={(e) => setEmployeeId(e.target.value)}
                        placeholder="NSI001"
                        className="w-full pl-4 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        required
                      />
                      <button
                        type="button"
                        onClick={handleRegenerateId}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-blue-600 hover:bg-slate-200/50 rounded-lg transition-colors cursor-pointer"
                        title="Regenerate ID"
                      >
                        <RotateCw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* DOB, Gender, Blood Group */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Date of Birth <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      placeholder="12 Apr 2000"
                      className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Gender <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Blood Group</label>
                  <div className="relative">
                    <Droplets className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={bloodGroup}
                      onChange={(e) => setBloodGroup(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer"
                    >
                      <option value="A+">A+</option>
                      <option value="A-">A-</option>
                      <option value="B+">B+</option>
                      <option value="B-">B-</option>
                      <option value="O+">O+</option>
                      <option value="O-">O-</option>
                      <option value="AB+">AB+</option>
                      <option value="AB-">AB-</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>
            </div>

            {/* 2. CONTACT INFORMATION */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-7 shadow-2xs space-y-6">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                  2
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Contact Information</h2>
                  <p className="text-xs text-slate-400">Email, phone and address details.</p>
                </div>
              </div>

              {/* Work Email, Phone, Alternate Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                      className="w-full pl-10 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      required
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
                      className="w-full pl-10 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Alternate Phone</label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      value={alternatePhone}
                      onChange={(e) => setAlternatePhone(e.target.value)}
                      className="w-full pl-10 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Current Address */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Current Address <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <textarea
                    rows={2}
                    value={currentAddress}
                    onChange={(e) => setCurrentAddress(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-none"
                    required
                  />
                </div>
              </div>

              {/* City, State, Country, Pincode */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    City <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    State <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 appearance-none cursor-pointer"
                    >
                      <option value="Gujarat">Gujarat</option>
                      <option value="Maharashtra">Maharashtra</option>
                      <option value="Karnataka">Karnataka</option>
                      <option value="Delhi">Delhi</option>
                      <option value="Rajasthan">Rajasthan</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Country</label>
                  <div className="relative">
                    <select
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 appearance-none cursor-pointer"
                    >
                      <option value="India">India</option>
                      <option value="USA">USA</option>
                      <option value="UAE">UAE</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Pincode <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 font-mono"
                    required
                  />
                </div>
              </div>
            </div>

            {/* 3. EMPLOYMENT DETAILS */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-7 shadow-2xs space-y-6">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                  3
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Employment Details</h2>
                  <p className="text-xs text-slate-400">Department, role, work type and joining details.</p>
                </div>
              </div>

              {/* Department, Designation, Work Type, Joining Date */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Department <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full pl-3 pr-7 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 appearance-none cursor-pointer"
                    >
                      <option value="Management">Management</option>
                      <option value="Development">Development</option>
                      <option value="Design">Design</option>
                      <option value="Cybersecurity">Cybersecurity</option>
                      <option value="Business">Business</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Designation <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      className="w-full pl-3 pr-7 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 appearance-none cursor-pointer"
                    >
                      <option value="Project Manager">Project Manager</option>
                      <option value="Senior Developer">Senior Developer</option>
                      <option value="UI/UX Designer">UI/UX Designer</option>
                      <option value="Business Analyst">Business Analyst</option>
                      <option value="Security Engineer">Security Engineer</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Work Type <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={workType}
                      onChange={(e) => setWorkType(e.target.value as any)}
                      className="w-full pl-3 pr-7 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 appearance-none cursor-pointer"
                    >
                      <option value="Office">Office</option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="Remote">Remote</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Joining Date <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={joiningDate}
                      onChange={(e) => setJoiningDate(e.target.value)}
                      className="w-full pl-3 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800"
                    />
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Reporting Manager, Employment Type, Probation, Confirmation */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Reporting Manager <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={reportingManager}
                      onChange={(e) => setReportingManager(e.target.value)}
                      className="w-full pl-3 pr-7 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 appearance-none cursor-pointer"
                    >
                      <option value="Rahul Patel">Rahul Patel</option>
                      <option value="Himanshu Chavda">Himanshu Chavda</option>
                      <option value="Priya Sharma">Priya Sharma</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Employment Type <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={employmentType}
                      onChange={(e) => setEmploymentType(e.target.value)}
                      className="w-full pl-3 pr-7 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 appearance-none cursor-pointer"
                    >
                      <option value="Full Time">Full Time</option>
                      <option value="Contract">Contract</option>
                      <option value="Part Time">Part Time</option>
                      <option value="Internship">Internship</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Probation Period</label>
                  <div className="relative">
                    <select
                      value={probationPeriod}
                      onChange={(e) => setProbationPeriod(e.target.value)}
                      className="w-full pl-3 pr-7 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 appearance-none cursor-pointer"
                    >
                      <option value="3 Months">3 Months</option>
                      <option value="6 Months">6 Months</option>
                      <option value="Completed">Completed</option>
                      <option value="None">None</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Confirmation Date</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={confirmationDate}
                      onChange={(e) => setConfirmationDate(e.target.value)}
                      className="w-full pl-3 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800"
                    />
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>
            </div>

            {/* 4. ACCESS & ROLE */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-7 shadow-2xs space-y-6">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                  4
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Access & Role</h2>
                  <p className="text-xs text-slate-400">System access, role and permissions.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Role <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Shield className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="w-full pl-10 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 appearance-none cursor-pointer"
                    >
                      <option value="Team Lead">Team Lead</option>
                      <option value="Senior Developer">Senior Developer</option>
                      <option value="Project Manager">Project Manager</option>
                      <option value="Tech Lead">Tech Lead</option>
                      <option value="Staff">Staff</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Status <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <span
                      className={`w-2.5 h-2.5 rounded-full absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                        status === 'Active'
                          ? 'bg-emerald-500'
                          : status === 'On Leave'
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                    />
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as any)}
                      className="w-full pl-9 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 appearance-none cursor-pointer"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                      <option value="On Leave">On Leave</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Access Level</label>
                  <div className="relative">
                    <select
                      value={accessLevel}
                      onChange={(e) => setAccessLevel(e.target.value)}
                      className="w-full px-3.5 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 appearance-none cursor-pointer"
                    >
                      <option value="Management">Management</option>
                      <option value="Development">Development</option>
                      <option value="Standard">Standard User</option>
                      <option value="Admin">Administrator</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Preview, Quick Info, Actions (30% on desktop) */}
          <div className="lg:col-span-4 space-y-6 self-start">
            {/* Card 1: Employee Preview */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-blue-600" />
                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Employee Preview</h3>
                  <p className="text-[11px] text-slate-400">This is how the profile will look.</p>
                </div>
              </div>

              <div className="p-4 bg-slate-50/70 border border-slate-100 rounded-2xl flex flex-col items-center text-center">
                <div className="relative">
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt={fullName}
                      className="w-16 h-16 rounded-full object-cover border-2 border-white shadow-md ring-1 ring-slate-200"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-lg border-2 border-white shadow-md">
                      {employee.avatarInitials || 'HC'}
                    </div>
                  )}
                  <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white ring-1 ring-emerald-200" />
                </div>

                <div className="mt-2.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 mb-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {status}
                  </span>
                  <h4 className="text-sm font-bold text-slate-900">{fullName || 'Himanshu Chavda'}</h4>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {designation} <span className="text-slate-300">|</span> <span className="font-mono">{employeeId}</span>
                  </p>
                </div>

                <div className="text-[11px] text-slate-500 space-y-1 mt-2">
                  <div className="flex items-center justify-center gap-1.5 text-blue-600">
                    <Mail className="w-3 h-3 text-slate-400" />
                    <span className="truncate max-w-[200px]">{workEmail}</span>
                  </div>
                  <div className="flex items-center justify-center gap-1.5">
                    <Phone className="w-3 h-3 text-slate-400" />
                    <span>{phoneNumber}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-3 flex-wrap justify-center">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-700">
                    {role}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700">
                    {department}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                    {employmentType}
                  </span>
                </div>
              </div>
            </div>

            {/* Card 2: Quick Information */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3.5">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Building className="w-3.5 h-3.5 text-blue-600" />
                <span>Quick Information</span>
              </h3>

              <div className="divide-y divide-slate-100 text-xs">
                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    <span>Department</span>
                  </span>
                  <span className="font-bold text-slate-800">{department}</span>
                </div>

                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-2">
                    <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                    <span>Designation</span>
                  </span>
                  <span className="font-bold text-slate-800">{designation}</span>
                </div>

                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-2">
                    <Droplets className="w-3.5 h-3.5 text-slate-400" />
                    <span>Work Type</span>
                  </span>
                  <span className="font-bold text-slate-800">{workType}</span>
                </div>

                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>Joining Date</span>
                  </span>
                  <span className="font-bold text-slate-800">{joiningDate}</span>
                </div>

                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-2">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span>Reporting Manager</span>
                  </span>
                  <span className="font-bold text-slate-800">{reportingManager}</span>
                </div>

                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-2">
                    <Layers className="w-3.5 h-3.5 text-slate-400" />
                    <span>Employment Type</span>
                  </span>
                  <span className="font-bold text-slate-800">{employmentType}</span>
                </div>

                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Experience</span>
                  </span>
                  <span className="font-bold text-slate-800">{experience}</span>
                </div>
              </div>
            </div>

            {/* Card 3: Additional Actions */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Additional Actions</h3>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => showGlobalToast('Password Reset', 'Password reset email triggered.', 'info')}
                  className="w-full p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Key className="w-4 h-4 text-blue-600" />
                  <span>Reset Password</span>
                </button>

                <button
                  type="button"
                  onClick={() => showGlobalToast('Email Sent', `Direct mail sent to ${workEmail}`, 'info')}
                  className="w-full p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Mail className="w-4 h-4 text-blue-600" />
                  <span>Send Email</span>
                </button>

                <button
                  type="button"
                  onClick={() => showGlobalToast('Download', 'Profile data exported to PDF.', 'success')}
                  className="w-full p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 text-blue-600" />
                  <span>Download Profile</span>
                </button>

                <button
                  type="button"
                  onClick={handleDeactivate}
                  className="w-full p-2.5 rounded-xl border border-rose-200 bg-rose-50/60 hover:bg-rose-50 text-xs font-bold text-rose-600 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Power className="w-4 h-4 text-rose-600" />
                  <span>{status === 'Active' ? 'Deactivate Employee' : 'Activate Employee'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Action Bar */}
          <div className="lg:col-span-12 relative z-40 sticky bottom-3 bg-white/95 backdrop-blur-sm rounded-2xl border border-slate-200/90 p-4 shadow-lg flex items-center justify-end gap-3">
            <Link
              href={`/hrms/employees/${employee.id || empId}`}
              className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors shadow-2xs"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white transition-all shadow-md shadow-blue-500/20 flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50"
            >
              <Lock className="w-4 h-4" />
              <span>{isSubmitting ? 'Saving Changes...' : 'Update Employee'}</span>
            </button>
          </div>
        </form>
      </main>
    </>
  );
}
