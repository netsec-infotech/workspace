'use client';

import React, { useState, useEffect } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import {
  Sun,
  Moon,
  Monitor,
  Bell,
  Globe,
  LayoutDashboard,
  Shield,
  Save,
  KeyRound,
  Laptop,
} from 'lucide-react';
import { apiJson } from '@/lib/api';

interface UserPreferences {
  appearance_mode: 'light' | 'dark' | 'system';
  notify_task_assigned: boolean;
  notify_task_deadline: boolean;
  notify_task_review: boolean;
  notify_task_approval: boolean;
  notify_general: boolean;
  language: string;
  timezone: string;
  date_format: string;
  default_dashboard: string;
  default_task_view: string;
  sidebar_collapsed: boolean;
}

const DEFAULT_PREFS: UserPreferences = {
  appearance_mode: 'light',
  notify_task_assigned: true,
  notify_task_deadline: true,
  notify_task_review: true,
  notify_task_approval: true,
  notify_general: true,
  language: 'English',
  timezone: 'Asia/Kolkata',
  date_format: 'DD/MM/YYYY',
  default_dashboard: '/',
  default_task_view: 'list',
  sidebar_collapsed: false,
};

function applyThemeLocally(mode: 'light' | 'dark' | 'system') {
  if (typeof window === 'undefined') return;
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const shouldDark = mode === 'dark' || (mode === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', shouldDark);
  localStorage.setItem('netsec_theme', shouldDark ? 'dark' : 'light');
  localStorage.setItem('netsec_theme_mode', mode);
}

export default function PersonalSettingsPage() {
  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);

  useEffect(() => {
    apiJson<UserPreferences>('/api/settings/preferences')
      .then((data) => {
        if (data) {
          setPrefs({ ...DEFAULT_PREFS, ...data });
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const updatePref = <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => {
    setPrefs((prev) => ({ ...prev, [key]: value }));
    if (key === 'appearance_mode') {
      applyThemeLocally(value as 'light' | 'dark' | 'system');
    }
  };

  const handleSavePrefs = async () => {
    setSaving(true);
    try {
      const res = await apiJson<{ preferences: UserPreferences }>('/api/settings/preferences', {
        method: 'PUT',
        body: JSON.stringify(prefs),
      });
      if (res?.preferences) {
        setPrefs({ ...DEFAULT_PREFS, ...res.preferences });
        applyThemeLocally(res.preferences.appearance_mode);
      }
      showGlobalToast('Saved', 'Your personal preferences have been saved.', 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to save preferences', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      return showGlobalToast('Validation', 'Please fill in current and new password.', 'warning');
    }
    if (newPassword.length < 8) {
      return showGlobalToast('Validation', 'New password must be at least 8 characters.', 'warning');
    }
    if (newPassword !== confirmPassword) {
      return showGlobalToast('Validation', 'New password and confirmation do not match.', 'warning');
    }
    setChangingPwd(true);
    try {
      await apiJson('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showGlobalToast('Password Updated', 'Your password was changed successfully.', 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to update password', 'error');
    } finally {
      setChangingPwd(false);
    }
  };

  const toggleRow = (key: keyof UserPreferences, title: string, desc: string) => (
    <label
      key={key}
      className="flex items-center justify-between gap-4 p-3 rounded-xl border border-slate-200/80 bg-slate-50/60 hover:bg-white cursor-pointer transition-colors"
    >
      <div>
        <div className="text-xs font-semibold text-[#101526]">{title}</div>
        <div className="text-[11px] text-slate-500">{desc}</div>
      </div>
      <input
        type="checkbox"
        checked={Boolean(prefs[key])}
        onChange={(e) => updatePref(key, e.target.checked as any)}
        className="w-4 h-4 accent-[#7157DB] rounded cursor-pointer shrink-0"
      />
    </label>
  );

  return (
    <>
      <Header
        title="Personal Settings"
        subtitle="Manage your individual workspace preferences and security"
      />

      <main className="p-4 sm:p-6 lg:p-8 w-full space-y-5 text-xs pb-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#101526]">My Settings</h1>
            <p className="text-xs text-slate-500">
              These preferences apply only to your account and do not affect other users or organization settings.
            </p>
          </div>
          <button
            type="button"
            disabled={saving || loading}
            onClick={handleSavePrefs}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7157DB] hover:bg-[#5E44C7] text-white text-xs font-bold shadow-sm disabled:opacity-50 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-slate-400">
            Loading your preferences...
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* 1. Appearance */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2">
                <Sun className="w-4 h-4 text-[#7157DB]" />
                <h2 className="text-sm font-bold text-[#101526]">Appearance</h2>
              </div>
              <div className="p-5 grid grid-cols-3 gap-3">
                {[
                  { id: 'light', label: 'Light Mode', icon: Sun },
                  { id: 'dark', label: 'Dark Mode', icon: Moon },
                  { id: 'system', label: 'System Default', icon: Monitor },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = prefs.appearance_mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updatePref('appearance_mode', opt.id as any)}
                      className={`p-3.5 rounded-xl border text-center space-y-1.5 transition-all ${
                        active
                          ? 'border-[#7157DB] bg-purple-50 text-[#7157DB] shadow-2xs'
                          : 'border-slate-200 bg-slate-50/60 text-slate-600 hover:bg-white'
                      }`}
                    >
                      <Icon className="w-5 h-5 mx-auto" />
                      <div className="text-[11px] font-bold">{opt.label}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 2. Language & Region */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#16A58A]" />
                <h2 className="text-sm font-bold text-[#101526]">Language &amp; Region</h2>
              </div>
              <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Language</label>
                  <select
                    value={prefs.language}
                    onChange={(e) => updatePref('language', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none"
                  >
                    <option value="English">English</option>
                    <option value="Hindi">Hindi</option>
                    <option value="Gujarati">Gujarati</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Time Zone</label>
                  <select
                    value={prefs.timezone}
                    onChange={(e) => updatePref('timezone', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none"
                  >
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="UTC">UTC</option>
                    <option value="America/New_York">America/New_York (EST)</option>
                    <option value="Europe/London">Europe/London (GMT)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date Format</label>
                  <select
                    value={prefs.date_format}
                    onChange={(e) => updatePref('date_format', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none"
                  >
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                    <option value="DD MMM YYYY">DD MMM YYYY</option>
                  </select>
                </div>
              </div>
            </section>

            {/* 3. Notifications */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#E9A23B]" />
                <h2 className="text-sm font-bold text-[#101526]">Notifications</h2>
              </div>
              <div className="p-5 space-y-2.5">
                {toggleRow('notify_task_assigned', 'Task Assignment Notifications', 'Notify when a new task or subtask is assigned to you')}
                {toggleRow('notify_task_deadline', 'Task Deadline Reminders', 'Remind before your assigned tasks are due')}
                {toggleRow('notify_task_review', 'Task Review Notifications', 'Alert when changes are requested or feedback is added')}
                {toggleRow('notify_task_approval', 'Approval Notifications', 'Alert when your submitted task is approved')}
                {toggleRow('notify_general', 'General Notifications', 'Workspace announcements and direct mentions')}
              </div>
            </section>

            {/* 4. Workspace Preferences */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2">
                <LayoutDashboard className="w-4 h-4 text-[#7157DB]" />
                <h2 className="text-sm font-bold text-[#101526]">Workspace Preferences</h2>
              </div>
              <div className="p-5 space-y-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Default Dashboard</label>
                  <select
                    value={prefs.default_dashboard}
                    onChange={(e) => updatePref('default_dashboard', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none"
                  >
                    <option value="/">Main Dashboard</option>
                    <option value="/tasks?scope=mine&view=list">My Tasks</option>
                    <option value="/calendar">Calendar</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Default Task View</label>
                  <select
                    value={prefs.default_task_view}
                    onChange={(e) => updatePref('default_task_view', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none"
                  >
                    <option value="list">List View</option>
                    <option value="board">Board View</option>
                    <option value="calendar">Calendar View</option>
                  </select>
                </div>
                {toggleRow('sidebar_collapsed', 'Compact Sidebar Preference', 'Prefer a collapsed sidebar layout on desktop')}
              </div>
            </section>

            {/* 5. Security */}
            <section className="xl:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#DC4545]" />
                <h2 className="text-sm font-bold text-[#101526]">Security</h2>
              </div>
              <div className="p-5 grid grid-cols-1 lg:grid-cols-3 gap-5">
                <form onSubmit={handleChangePassword} className="lg:col-span-2 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#101526]">
                    <KeyRound className="w-3.5 h-3.5 text-[#7157DB]" /> Change Password
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Current password"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none"
                    />
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (8+ chars)"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none"
                    />
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm new password"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={changingPwd}
                    className="px-4 py-2 rounded-xl bg-[#2E1A47] hover:bg-[#3f2561] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {changingPwd ? 'Updating...' : 'Update Password'}
                  </button>
                </form>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#101526]">
                    <Laptop className="w-3.5 h-3.5 text-[#16A58A]" /> Active Sessions
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Current browser session is active and authenticated via secure JWT token.
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Multi-device session revocation is not yet supported in this authentication build.
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>
    </>
  );
}
