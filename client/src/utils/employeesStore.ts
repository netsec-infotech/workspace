'use client';

export interface EmployeeRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  alternatePhone?: string;
  employeeId: string;
  designation: string;
  department: string;
  workType: 'Office' | 'Hybrid' | 'Remote';
  joiningDate: string;
  experience?: string;
  status: 'Active' | 'Inactive' | 'On Leave';
  role?: string;
  accessLevel?: string;
  lastLogin?: string;
  tags: { text: string; color: string }[];
  avatarImg?: string;
  avatarInitials: string;
  avatarBg: string;
  reportingManager: string;
  location: string;
  dob?: string;
  gender?: string;
  bloodGroup?: string;
  employmentType?: string;
  probationPeriod?: string;
  confirmationDate?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  pincode?: string;
  monthlySalary?: string;
  annualCtc?: string;
  performanceScore?: number;
  performanceRating?: string;
  attendanceSummary?: {
    present: number;
    absent: number;
    halfDay: number;
    leave: number;
  };
  leaveSummary?: {
    total: number;
    used: number;
    remaining: number;
  };
}

export const INITIAL_EMPLOYEES: EmployeeRecord[] = [
  {
    id: '1',
    name: 'Himanshu Chavda',
    email: 'himanshu@netsecinfotech.com',
    phone: '+91 98765 43210',
    alternatePhone: '+91 91234 56789',
    employeeId: 'NSI001',
    designation: 'Project Manager',
    department: 'Management',
    workType: 'Office',
    joiningDate: '01 Jan 2024',
    experience: '1.5 Years',
    status: 'Active',
    role: 'Team Lead',
    accessLevel: 'Management',
    lastLogin: '15 Oct 2026, 10:30 AM',
    tags: [
      { text: 'Team Lead', color: 'bg-purple-50 text-purple-700' },
      { text: 'Management', color: 'bg-blue-50 text-blue-700' },
      { text: 'Full Time', color: 'bg-slate-100 text-slate-700' },
    ],
    avatarImg: '',
    avatarInitials: 'HC',
    avatarBg: 'bg-blue-600',
    reportingManager: 'Rahul Patel',
    location: 'Vadodara, Gujarat',
    dob: '12 Apr 2000',
    gender: 'Male',
    bloodGroup: 'B+',
    employmentType: 'Full Time',
    probationPeriod: '3 Months',
    confirmationDate: '01 Apr 2024',
    address: '102, Shreeji Residency, Near Alkapuri, Vadodara, Gujarat, 390007',
    city: 'Vadodara',
    state: 'Gujarat',
    country: 'India',
    pincode: '390007',
    monthlySalary: '₹85,000',
    annualCtc: '₹5,10,000',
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
  },
  {
    id: '2',
    name: 'Rahul Patel',
    email: 'rahul@netsecinfotech.com',
    phone: '+91 98765 43211',
    alternatePhone: '+91 91234 56790',
    employeeId: 'NSI002',
    designation: 'Senior Developer',
    department: 'Development',
    workType: 'Hybrid',
    joiningDate: '15 Mar 2024',
    experience: '2.0 Years',
    status: 'Active',
    role: 'Tech Lead',
    accessLevel: 'Development',
    lastLogin: '18 Oct 2026, 09:15 AM',
    tags: [
      { text: 'Frontend', color: 'bg-emerald-50 text-emerald-700' },
      { text: 'React', color: 'bg-blue-50 text-blue-700' },
      { text: 'Full Time', color: 'bg-slate-100 text-slate-700' },
    ],
    avatarInitials: 'RP',
    avatarBg: 'bg-blue-600',
    reportingManager: 'Himanshu Chavda',
    location: 'Vadodara, Gujarat',
    dob: '18 Aug 1997',
    gender: 'Male',
    bloodGroup: 'O+',
    employmentType: 'Full Time',
    probationPeriod: 'Completed',
    confirmationDate: '15 Jun 2024',
    address: '402, Royal Palms, Gotri Road, Vadodara, Gujarat, 390021',
    city: 'Vadodara',
    state: 'Gujarat',
    country: 'India',
    pincode: '390021',
    monthlySalary: '₹95,000',
    annualCtc: '₹11,40,000',
    performanceScore: 92,
    performanceRating: 'Outstanding',
    attendanceSummary: {
      present: 22,
      absent: 1,
      halfDay: 1,
      leave: 1,
    },
    leaveSummary: {
      total: 12,
      used: 4,
      remaining: 8,
    },
  },
  {
    id: '3',
    name: 'Karan Shah',
    email: 'karan@netsecinfotech.com',
    phone: '+91 98765 43213',
    alternatePhone: '+91 91234 56791',
    employeeId: 'NSI003',
    designation: 'UI/UX Designer',
    department: 'Design',
    workType: 'Office',
    joiningDate: '10 Apr 2024',
    experience: '1.2 Years',
    status: 'Active',
    role: 'Product Designer',
    accessLevel: 'Design',
    lastLogin: '16 Oct 2026, 11:20 AM',
    tags: [
      { text: 'UI/UX', color: 'bg-amber-50 text-amber-700' },
      { text: 'Design', color: 'bg-pink-50 text-pink-700' },
    ],
    avatarInitials: 'KS',
    avatarBg: 'bg-purple-600',
    reportingManager: 'Himanshu Chavda',
    location: 'Vadodara, Gujarat',
    dob: '05 Dec 1999',
    gender: 'Male',
    bloodGroup: 'A+',
    employmentType: 'Full Time',
    probationPeriod: 'Completed',
    confirmationDate: '10 Jul 2024',
    address: 'B-12, Green City, Manjalpur, Vadodara, Gujarat, 390011',
    city: 'Vadodara',
    state: 'Gujarat',
    country: 'India',
    pincode: '390011',
    monthlySalary: '₹60,000',
    annualCtc: '₹7,20,000',
    performanceScore: 88,
    performanceRating: 'Very Good',
    attendanceSummary: {
      present: 21,
      absent: 2,
      halfDay: 1,
      leave: 1,
    },
    leaveSummary: {
      total: 12,
      used: 5,
      remaining: 7,
    },
  },
  {
    id: '4',
    name: 'Priya Sharma',
    email: 'priya@netsecinfotech.com',
    phone: '+91 98765 43214',
    alternatePhone: '+91 91234 56792',
    employeeId: 'NSI004',
    designation: 'Business Analyst',
    department: 'Business',
    workType: 'Hybrid',
    joiningDate: '05 May 2024',
    experience: '1.0 Year',
    status: 'Active',
    role: 'Lead BA',
    accessLevel: 'Business',
    lastLogin: '17 Oct 2026, 02:45 PM',
    tags: [
      { text: 'BA', color: 'bg-cyan-50 text-cyan-700' },
      { text: 'Analysis', color: 'bg-emerald-50 text-emerald-700' },
    ],
    avatarImg: '',
    avatarInitials: 'PS',
    avatarBg: 'bg-pink-600',
    reportingManager: 'Himanshu Chavda',
    location: 'Ahmedabad, Gujarat',
    dob: '22 Jan 1998',
    gender: 'Female',
    bloodGroup: 'B+',
    employmentType: 'Full Time',
    probationPeriod: 'Completed',
    confirmationDate: '05 Aug 2024',
    address: '702, Skyline Tower, SG Highway, Ahmedabad, Gujarat, 380054',
    city: 'Ahmedabad',
    state: 'Gujarat',
    country: 'India',
    pincode: '380054',
    monthlySalary: '₹70,000',
    annualCtc: '₹8,40,000',
    performanceScore: 90,
    performanceRating: 'Outstanding',
    attendanceSummary: {
      present: 23,
      absent: 1,
      halfDay: 0,
      leave: 1,
    },
    leaveSummary: {
      total: 12,
      used: 3,
      remaining: 9,
    },
  },
];

const STORAGE_KEY = 'netsec_employees_data';
const API_URL = '/api/employees';

let isFetchingEmployees = false;
let lastEmployeesFetchAt = 0;

function readCachedEmployees(): EmployeeRecord[] {
  if (typeof window === 'undefined') return INITIAL_EMPLOYEES;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return INITIAL_EMPLOYEES;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_EMPLOYEES;
  } catch (e) {
    console.error('Error reading employees from localStorage', e);
    return INITIAL_EMPLOYEES;
  }
}

export function getStoredEmployees(): EmployeeRecord[] {
  // Pure synchronous read — NEVER triggers a network fetch (prevents infinite 429 recursion)
  return readCachedEmployees();
}

export function saveStoredEmployees(employees: EmployeeRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(employees));
    window.dispatchEvent(new Event('netsec-employees-updated'));
  } catch (e) {
    console.error('Error saving employees to localStorage', e);
  }
}

export async function fetchEmployeesFromApi(force = false): Promise<EmployeeRecord[]> {
  if (typeof window === 'undefined') return INITIAL_EMPLOYEES;
  const token = localStorage.getItem('token');
  if (!token) {
    return readCachedEmployees();
  }

  const now = Date.now();
  if (!force && (isFetchingEmployees || now - lastEmployeesFetchAt < 3000)) {
    return readCachedEmployees();
  }

  isFetchingEmployees = true;
  lastEmployeesFetchAt = now;
  try {
    const res = await fetch(API_URL, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        window.dispatchEvent(new Event('netsec-employees-updated'));
        return data;
      }
    }
  } catch (e) {
    // Backend offline fallback
  } finally {
    isFetchingEmployees = false;
  }
  return readCachedEmployees();
}

export function getEmployeeById(idOrEmpId: string): EmployeeRecord | undefined {
  const employees = getStoredEmployees();
  return (
    employees.find((e) => e.id === idOrEmpId || e.employeeId.toLowerCase() === idOrEmpId.toLowerCase()) ||
    INITIAL_EMPLOYEES.find((e) => e.id === idOrEmpId || e.employeeId.toLowerCase() === idOrEmpId.toLowerCase()) ||
    employees[0]
  );
}

export async function saveEmployee(employee: EmployeeRecord): Promise<EmployeeRecord> {
  const list = getStoredEmployees();
  const existingIdx = list.findIndex(
    (e) => e.id === employee.id || e.employeeId.toLowerCase() === employee.employeeId.toLowerCase()
  );

  let updatedList = [...list];
  const isExisting = existingIdx >= 0;

  if (isExisting) {
    updatedList[existingIdx] = employee;
  } else {
    updatedList.unshift(employee);
  }
  saveStoredEmployees(updatedList);

  // Sync with PostgreSQL backend
  try {
    if (isExisting) {
      const targetId = employee.id || employee.employeeId;
      const res = await fetch(`${API_URL}/${targetId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(employee),
      });
      if (res.ok) {
        const saved = await res.json();
        const refreshedList = getStoredEmployees().map((e) => (e.id === saved.id ? saved : e));
        saveStoredEmployees(refreshedList);
        return saved;
      }
    } else {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(employee),
      });
      if (res.ok) {
        const created = await res.json();
        const refreshedList = [created, ...getStoredEmployees().filter((e) => e.id !== created.id)];
        saveStoredEmployees(refreshedList);
        return created;
      }
    }
  } catch (err) {
    console.warn('Backend sync failed, saved locally:', err);
  }

  return employee;
}

export async function deleteEmployee(idOrEmpId: string): Promise<boolean> {
  const list = getStoredEmployees();
  const filtered = list.filter(
    (e) => e.id !== idOrEmpId && e.employeeId.toLowerCase() !== idOrEmpId.toLowerCase()
  );
  saveStoredEmployees(filtered);

  // Sync delete with PostgreSQL backend
  try {
    const res = await fetch(`${API_URL}/${idOrEmpId}`, {
      method: 'DELETE',
    });
    return res.ok;
  } catch (err) {
    console.warn('Backend delete sync failed, deleted locally:', err);
    return true;
  }
}
