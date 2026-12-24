'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Code,
  Network,
  Shield,
  AppWindow,
  ShieldCheck,
  ArrowLeft,
} from 'lucide-react';
import { apiUrl } from '@/lib/api';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resetTokenParam = searchParams.get('resetToken');
  const reasonParam = searchParams.get('reason');

  const [mode, setMode] = useState<'login' | 'forgot' | 'reset'>(resetTokenParam ? 'reset' : 'login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [loginSuccess, setLoginSuccess] = useState(false);
  const [loggedInUser, setLoggedInUser] = useState<any>(null);

  useEffect(() => {
    if (resetTokenParam) setMode('reset');
  }, [resetTokenParam]);

  useEffect(() => {
    if (reasonParam === 'expired') {
      setErrorMessage('Your session has expired or is invalid. Please sign in again.');
    }
  }, [reasonParam]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage('');
    setInfoMessage('');

    const cleanInput = identifier.trim();
    const cleanPass = password;

    if (!cleanInput || !cleanPass) {
      setErrorMessage('Please enter both your email address/username and password.');
      setIsLoading(false);
      return;
    }

    try {
      const response = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanInput,
          username: cleanInput,
          identifier: cleanInput,
          password: cleanPass,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'Invalid credentials');
      }

      const user = data.user;
      setLoggedInUser(user);
      setLoginSuccess(true);

      if (typeof window !== 'undefined') {
        localStorage.setItem('netsec_user', JSON.stringify(user));
        localStorage.setItem('token', data.token);
        window.dispatchEvent(new Event('netsec-auth-change'));
      }

      setTimeout(() => {
        router.push(user.redirect || '/');
      }, 500);
    } catch (err: any) {
      setErrorMessage(err.message || 'Unable to sign in. Please verify your credentials and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage('');
    setInfoMessage('');
    try {
      const res = await fetch(apiUrl('/api/auth/forgot-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Unable to process request');
      setInfoMessage(data.message || 'If an account exists with that email, a reset link has been sent.');
    } catch (err: any) {
      setErrorMessage(err.message || 'Unable to process request.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage('');
    setInfoMessage('');
    try {
      const res = await fetch(apiUrl('/api/auth/reset-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetTokenParam, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Invalid or expired reset link');
      setInfoMessage(data.message || 'Password updated! You can now sign in.');
      setMode('login');
      setPassword('');
    } catch (err: any) {
      setErrorMessage(err.message || 'Unable to reset password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf8ff] text-slate-800 font-sans flex items-center justify-center p-4 sm:p-6 lg:p-10 relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-80 bg-gradient-to-b from-[#ede5ff]/70 via-[#f4edff]/40 to-transparent pointer-events-none" />
      <div className="absolute -top-40 -left-40 w-[600px] h-[600px] bg-[#dfd1ff]/40 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-[600px] h-[600px] bg-[#ede5ff]/60 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-[1360px] w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center relative z-10">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-7 flex flex-col justify-between space-y-6 lg:space-y-8 pr-0 lg:pr-4">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <img
                src="/logo.png"
                alt="NetSec InfoTech"
                className="h-14 sm:h-16 w-auto object-contain"
              />
            </div>

            <div className="space-y-2 pt-2">
              <h1 className="text-2xl sm:text-3xl lg:text-[38px] font-extrabold text-[#0f172a] tracking-tight leading-[1.2]">
                IT Solutions for a <br className="hidden sm:inline" />
                <span className="text-[#1e1b4b]">Safer &amp; Smarter Business</span>
              </h1>
              <p className="text-xs sm:text-sm font-semibold text-slate-500 tracking-wider">
                Software &nbsp;|&nbsp; Network &nbsp;|&nbsp; Cyber Security &nbsp;|&nbsp; IT Support
              </p>
            </div>
          </div>

          {/* Clean code-based brand hero panel (no AI-generated images) */}
          <div className="relative w-full rounded-3xl overflow-hidden shadow-xl border border-indigo-900/10 bg-gradient-to-br from-[#0f172a] via-[#1e1b4b] to-[#312e81] p-8 sm:p-10 text-white">
            <div className="absolute inset-0 opacity-15 bg-[radial-gradient(circle_at_30%_20%,#818cf8,transparent_50%),radial-gradient(circle_at_80%_80%,#38bdf8,transparent_45%)]" />
            <div className="relative z-10 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold tracking-wide text-indigo-100">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                Enterprise ERP &amp; Security Operations Platform
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  { label: 'Projects & Tasks', desc: 'Unified delivery tracking' },
                  { label: 'Finance & GST', desc: 'Invoices, quotes & payments' },
                  { label: 'HRMS & Payroll', desc: 'Attendance, leave & reviews' },
                  { label: 'Client Support', desc: 'Tickets & SLA workflows' },
                  { label: 'Security Ops', desc: 'Alerts & audit trails' },
                  { label: 'Document Vault', desc: 'Authenticated file storage' },
                ].map((item) => (
                  <div key={item.label} className="rounded-2xl bg-white/10 border border-white/10 p-4 backdrop-blur-sm">
                    <p className="text-xs font-bold text-white">{item.label}</p>
                    <p className="text-[11px] text-indigo-200 mt-1">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-3 pt-1">
            {[
              { icon: Code, label: 'Software\nDevelopment' },
              { icon: Network, label: 'Network\nSolutions' },
              { icon: Shield, label: 'Firewall\nSupport' },
              { icon: AppWindow, label: 'Web & App\nMaintenance' },
              { icon: ShieldCheck, label: 'Cyber\nSecurity' },
            ].map(({ icon: Icon, label }) => (
              <div key={label} className="bg-white/90 border border-purple-100/80 rounded-2xl p-2.5 sm:p-3 text-center shadow-xs flex flex-col items-center justify-center gap-1.5">
                <div className="w-8 h-8 rounded-xl bg-purple-50 text-[#5423b8] flex items-center justify-center">
                  <Icon className="w-4 h-4 stroke-[2.5]" />
                </div>
                <span className="text-[11px] font-bold text-slate-800 leading-tight whitespace-pre-line">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="lg:col-span-5 flex justify-center w-full">
          <div className="bg-white rounded-[32px] shadow-2xl shadow-purple-950/10 border border-slate-100 p-7 sm:p-10 max-w-[440px] w-full">
            <div className="flex flex-col items-center text-center">
              <img src="/logo.png" alt="NetSec InfoTech" className="h-14 w-auto object-contain mb-3" />
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                {mode === 'forgot' ? 'Reset Password' : mode === 'reset' ? 'Set New Password' : 'Welcome Back'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {mode === 'forgot'
                  ? 'Enter your registered email to receive a reset link'
                  : mode === 'reset'
                    ? 'Choose a strong password (minimum 8 characters)'
                    : 'Sign in to your account to continue'}
              </p>
            </div>

            {errorMessage && (
              <div className="mt-5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {infoMessage && (
              <div className="mt-5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{infoMessage}</span>
              </div>
            )}

            {loginSuccess ? (
              <div className="mt-6 p-6 rounded-2xl bg-purple-50 border border-purple-200 text-center space-y-2">
                <div className="w-12 h-12 rounded-full bg-purple-100 text-[#5423b8] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Welcome Back, {loggedInUser?.name || 'User'}!</h3>
                <p className="text-xs text-purple-700 font-medium">
                  Signed in as <span className="font-bold">{loggedInUser?.role}</span>. Redirecting...
                </p>
              </div>
            ) : mode === 'forgot' ? (
              <form onSubmit={handleForgotPassword} className="mt-6 space-y-4">
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="Registered Email Address"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#5423b8]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3 bg-[#5423b8] hover:bg-[#461b96] text-white rounded-xl text-sm font-bold disabled:opacity-70"
                >
                  {isLoading ? 'Sending...' : 'Send Reset Link'}
                </button>
                <button
                  type="button"
                  onClick={() => { setMode('login'); setErrorMessage(''); setInfoMessage(''); }}
                  className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
                </button>
              </form>
            ) : mode === 'reset' ? (
              <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New Password (min 8 chars)"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#5423b8]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3 bg-[#5423b8] hover:bg-[#461b96] text-white rounded-xl text-sm font-bold disabled:opacity-70"
                >
                  {isLoading ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Email Address or Username"
                    autoComplete="username"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#5423b8]"
                  />
                </div>

                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    autoComplete="current-password"
                    className="w-full pl-10 pr-10 py-3 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#5423b8]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs pt-0.5">
                  <label className="flex items-center gap-2 text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded text-[#5423b8] border-slate-300"
                    />
                    <span>Remember me</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => { setMode('forgot'); setErrorMessage(''); setInfoMessage(''); }}
                    className="text-[#5423b8] hover:text-purple-800 font-semibold"
                  >
                    Forgot Password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3.5 px-4 bg-[#5423b8] hover:bg-[#461b96] text-white rounded-xl text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {isLoading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <span>Sign In</span>
                  )}
                </button>

                <div className="pt-2 text-center text-xs text-slate-500">
                  Need an account? Contact your organization administrator.
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#faf8ff]" />}>
      <LoginFormContent />
    </Suspense>
  );
}
