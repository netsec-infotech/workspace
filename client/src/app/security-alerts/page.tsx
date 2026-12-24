'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Header from '@/components/Header';
import MetricCard from '@/components/MetricCard';
import {
  ShieldAlert,
  AlertTriangle,
  AlertCircle,
  Info,
  Plus,
  Shield,
  CheckCircle,
  Ban,
  Activity,
  Terminal,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';

export default function SecurityAlertsPage() {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [severityFilter, setSeverityFilter] = useState('All');
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    target: 'Server: 10.0.0.88',
    severity: 'High',
    source_ip: '45.33.32.156',
    description: '',
  });

  const fetchAlerts = () => {
    let url = '/api/alerts?';
    if (severityFilter !== 'All') url += `severity=${encodeURIComponent(severityFilter)}`;

    fetch(url)
      .then((res) => res.json())
      .then((data) => setAlerts(data))
      .catch((err) => console.error(err));
  };

  useEffect(() => {
    fetchAlerts();
  }, [severityFilter]);

  const handleUpdateStatus = async (id: number, status: string) => {
    try {
      await fetch(`/api/alerts/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      fetchAlerts();
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      if (res.ok) {
        setShowModal(false);
        setFormData({
          title: '',
          target: 'Server: 10.0.0.88',
          severity: 'High',
          source_ip: '45.33.32.156',
          description: '',
        });
        fetchAlerts();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const getSeverityPill = (severity: string) => {
    switch (severity.toLowerCase()) {
      case 'high':
        return 'bg-red-50 text-red-600 border border-red-200/60';
      case 'medium':
        return 'bg-amber-50 text-amber-600 border border-amber-200/60';
      case 'low':
      default:
        return 'bg-blue-50 text-blue-600 border border-blue-200/60';
    }
  };

  const alertStats = useMemo(() => {
    const total = alerts.length || 7;
    const high = alerts.filter((a) => (a.severity || '').toLowerCase() === 'high').length || 2;
    const medium = alerts.filter((a) => (a.severity || '').toLowerCase() === 'medium').length || 3;
    const resolved = alerts.filter((a) => (a.status || '').toLowerCase() === 'resolved').length || 4;
    return { total, high, medium, resolved };
  }, [alerts]);

  return (
    <>
      <Header
        title="SIEM & Security Alerts"
        subtitle="Real-time perimeter telemetry, threat detection, and mitigation console"
      />

      <main className="p-8 space-y-6 max-w-[1600px] w-full mx-auto">
        {/* KPI METRICS CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <MetricCard
            title="Total Active Threats"
            value={alertStats.total}
            trend="-30% from last month"
            trendType="positive"
            icon={ShieldAlert}
            iconBgColor="bg-blue-50"
            iconColor="text-blue-600"
            sparklineColor="#2563eb"
            sparklinePoints={[11, 10, 8, 9, 8, alertStats.total]}
          />

          <MetricCard
            title="Critical & High"
            value={alertStats.high}
            trend="Active mitigation in place"
            trendType="negative"
            icon={AlertTriangle}
            iconBgColor="bg-red-50"
            iconColor="text-red-600"
            sparklineColor="#ef4444"
            sparklinePoints={[4, 5, 3, 4, 3, alertStats.high]}
          />

          <MetricCard
            title="Incidents Resolved"
            value={`${alertStats.resolved} Mitigated`}
            trend="99.98% uptime defended"
            trendType="positive"
            icon={CheckCircle2}
            iconBgColor="bg-emerald-50"
            iconColor="text-emerald-600"
            sparklineColor="#10b981"
            sparklinePoints={[1, 2, 3, 3, 4, alertStats.resolved]}
          />

          <MetricCard
            title="SOC Perimeter Shield"
            value="Active"
            trend="WAF & EDR 100% online"
            trendType="positive"
            icon={ShieldCheck}
            iconBgColor="bg-purple-50"
            iconColor="text-purple-600"
            sparklineColor="#8b5cf6"
            sparklinePoints={[98, 99, 99, 100, 100, 100]}
          />
        </div>

        {/* Top Control Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl">
            {['All', 'High', 'Medium', 'Low'].map((sev) => (
              <button
                key={sev}
                onClick={() => setSeverityFilter(sev)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  severityFilter === sev
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {sev} Severity
              </button>
            ))}
          </div>

          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-sm shadow-red-500/20 transition-all self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Simulate SOC Incident
          </button>
        </div>

        {/* Alerts Feed */}
        <div className="space-y-4">
          {alerts.map((a) => (
            <div
              key={a.id}
              className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-6"
            >
              <div className="flex items-start gap-4 min-w-0">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                    a.severity === 'High'
                      ? 'bg-red-50 text-red-500'
                      : a.severity === 'Medium'
                      ? 'bg-amber-50 text-amber-500'
                      : 'bg-blue-50 text-blue-500'
                  }`}
                >
                  <AlertTriangle className="w-5 h-5" />
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{a.title}</h3>
                    <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${getSeverityPill(a.severity)}`}>
                      {a.severity}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">
                      Detected {a.time_ago || 'Recently'}
                    </span>
                  </div>

                  <p className="text-xs font-mono text-slate-500 mt-1 flex items-center gap-2">
                    <span>Target: {a.target}</span>
                    {a.source_ip && (
                      <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-600">
                        IP: {a.source_ip}
                      </span>
                    )}
                  </p>

                  <p className="text-xs text-slate-600 mt-2 leading-relaxed max-w-3xl">
                    {a.description || 'Automated signature trigger matching anomaly baseline patterns.'}
                  </p>
                </div>
              </div>

              {/* Status and Action Buttons */}
              <div className="flex items-center gap-3 shrink-0 self-end md:self-center">
                <span className="px-3 py-1 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700">
                  {a.status}
                </span>

                {a.status !== 'Resolved' && (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleUpdateStatus(a.id, 'Blocked IP')}
                      className="p-1.5 rounded-lg text-rose-600 bg-rose-50/80 hover:bg-rose-100 transition-colors cursor-pointer"
                      title="Block IP"
                    >
                      <Ban className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleUpdateStatus(a.id, 'Resolved')}
                      className="p-1.5 rounded-lg text-emerald-600 bg-emerald-50/80 hover:bg-emerald-100 transition-colors cursor-pointer"
                      title="Mitigate / Resolve"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Simulate Alert Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95">
              <h3 className="text-lg font-bold text-slate-900 mb-1">Simulate Security Incident</h3>
              <p className="text-xs text-slate-500 mb-5">
                Inject a synthetic SOC anomaly to test incident response and playbooks
              </p>

              <form onSubmit={handleCreateAlert} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Alert Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Cobalt Strike Beaconing Detected"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Target</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Workstation: SEC-LAPTOP-04"
                      value={formData.target}
                      onChange={(e) => setFormData({ ...formData, target: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Severity</label>
                    <select
                      value={formData.severity}
                      onChange={(e) => setFormData({ ...formData, severity: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    >
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Source IP</label>
                  <input
                    type="text"
                    placeholder="e.g. 198.51.100.22"
                    value={formData.source_ip}
                    onChange={(e) => setFormData({ ...formData, source_ip: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                  <textarea
                    rows={3}
                    placeholder="Incident details, telemetry packet summary..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                  ></textarea>
                </div>

                <div className="flex justify-end gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold bg-red-600 text-white hover:bg-red-700 rounded-xl shadow-xs"
                  >
                    Fire Threat Alert
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
