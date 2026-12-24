'use client';

import React, { useEffect, useState } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import AddClientView from '@/components/AddClientView';
import ClientDetailsView from '@/components/ClientDetailsView';
import { useModulePermission } from '@/utils/rbac';
import { Search, Plus, Mail, Phone, MapPin, Building, Briefcase, Eye, Edit2, Trash2, Lock, X } from 'lucide-react';

export default function ClientsPage() {
  const defaultClients = [
    {
      id: '1',
      name: 'John Carter',
      company: 'Apex Global Logistics',
      email: 'info@apexlogistics.com',
      phone: '+1 555-0192',
      address: 'New York, NY, USA',
      projects_count: 3,
      status: 'Active',
    },
    {
      id: '2',
      name: 'Sarah Connor',
      company: 'Cyberdyne Systems',
      email: 'sarah@cyberdyne.io',
      phone: '+1 555-0144',
      address: 'Los Angeles, CA, USA',
      projects_count: 2,
      status: 'Active',
    },
    {
      id: '3',
      name: 'Bruce Wayne',
      company: 'Wayne Enterprises',
      email: 'bruce@waynecorp.com',
      phone: '+1 555-0199',
      address: 'Gotham, NJ, USA',
      projects_count: 5,
      status: 'Active',
    },
    {
      id: '4',
      name: 'Elena Rostova',
      company: 'Vanguard Fintech',
      email: 'elena@vanguardfin.com',
      phone: '+44 20 7946 0912',
      address: 'London, UK',
      projects_count: 1,
      status: 'Pending',
    },
  ];

  const [clients, setClients] = useState<any[]>(defaultClients);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isAddingClient, setIsAddingClient] = useState(false);
  const [viewingClient, setViewingClient] = useState<any | null>(null);
  const [editingClient, setEditingClient] = useState<any | null>(null);
  const [clientToDelete, setClientToDelete] = useState<any | null>(null);
  const { canCreate, canEdit, canDelete, isViewOnly } = useModulePermission('clients');
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    address: '',
    status: 'Active',
    projects_count: 1,
  });

  const fetchClients = () => {
    let url = '/api/clients?';
    if (search) url += `search=${encodeURIComponent(search)}&`;
    if (statusFilter !== 'All') url += `status=${encodeURIComponent(statusFilter)}`;

    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setClients(data);
        }
      })
      .catch((err) => {
        console.warn('Backend not responding, using offline mock data:', err);
      });
  };

  useEffect(() => {
    fetchClients();
  }, [statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchClients();
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      if (res.ok) {
        setShowModal(false);
        setFormData({ name: '', company: '', email: '', phone: '', address: '', status: 'Active', projects_count: 1 });
        fetchClients();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenEditClient = (c: any) => {
    if (typeof window !== 'undefined' && c?.id) {
      window.location.href = `/clients/${c.id}/edit`;
      return;
    }
    setEditingClient({
      ...c,
      name: c.name || '',
      company: c.company || '',
      email: c.email || '',
      phone: c.phone || '',
      address: c.address || '',
      status: c.status || 'Active',
      projects_count: c.projects_count || 1,
    });
  };

  const handleSaveEditClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient) return;
    try {
      const res = await fetch(`/api/clients/${editingClient.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingClient),
      });
      if (res.ok) {
        const updated = await res.json();
        setClients((prev) => prev.map((item) => (String(item.id) === String(editingClient.id) ? updated : item)));
      } else {
        setClients((prev) => prev.map((item) => (String(item.id) === String(editingClient.id) ? editingClient : item)));
      }
      showGlobalToast('Client Updated', `Client "${editingClient.company || editingClient.name}" updated successfully.`, 'success');
      setEditingClient(null);
    } catch (err) {
      setClients((prev) => prev.map((item) => (String(item.id) === String(editingClient.id) ? editingClient : item)));
      showGlobalToast('Client Updated', `Client "${editingClient.company || editingClient.name}" updated locally.`, 'success');
      setEditingClient(null);
    }
  };

  const handleConfirmDeleteClient = async () => {
    if (!clientToDelete) return;
    try {
      await fetch(`/api/clients/${clientToDelete.id}`, {
        method: 'DELETE',
      }).catch(() => {});
      setClients((prev) => prev.filter((item) => String(item.id) !== String(clientToDelete.id)));
      showGlobalToast('Client Deleted', `Client "${clientToDelete.company || clientToDelete.name}" removed.`, 'success');
      setClientToDelete(null);
    } catch (err) {
      showGlobalToast('Delete Failed', 'Could not delete client record.', 'error');
    }
  };

  return (
    <>
      <Header
        title={
          viewingClient
            ? (viewingClient.company || 'Client Details')
            : isAddingClient
            ? 'Add Client'
            : 'Clients Directory'
        }
        subtitle={
          viewingClient
            ? 'Client Profile and Enterprise Contract Details'
            : isAddingClient
            ? 'Create a new client profile and manage their information'
            : 'Manage 56+ active enterprise partners and client contracts'
        }
      />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1720px] w-full mx-auto flex-1 font-sans">
        {/* View-Only Banner */}
        {isViewOnly && (
          <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold text-amber-900 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>View-Only Mode: Your role has read-only permission. Adding or modifying clients is restricted.</span>
            </div>
            <span className="self-start sm:self-auto px-2 py-0.5 rounded bg-amber-200 text-amber-900 text-[10px] font-extrabold uppercase">Read Only</span>
          </div>
        )}
        {viewingClient ? (
          <ClientDetailsView
            client={viewingClient}
            onBack={() => setViewingClient(null)}
          />
        ) : isAddingClient ? (
          <AddClientView
            onCancel={() => setIsAddingClient(false)}
            onClientCreated={(newClient) => {
              setClients([newClient, ...clients]);
              setIsAddingClient(false);
            }}
          />
        ) : (
          <>
            {/* Page Title & Breadcrumb Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Clients</h1>
                <p className="text-sm text-slate-500 mt-0.5">
                  Manage active enterprise partners, contacts and client contracts.
                </p>
              </div>
              <div className="text-xs text-slate-400 font-medium">
                Home &gt; <span className="text-slate-600 font-semibold">Clients</span>
              </div>
            </div>

            {/* Top Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              {/* Search & Filter */}
              <div className="flex flex-wrap items-center gap-3">
                <form onSubmit={handleSearchSubmit} className="relative w-64 sm:w-80">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search clients or company..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-blue-500 shadow-2xs"
                  />
                </form>

                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  {['All', 'Active', 'Pending'].map((st) => (
                    <button
                      key={st}
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                        statusFilter === st
                          ? 'bg-white text-blue-600 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {!isViewOnly && canCreate ? (
                <button
                  onClick={() => setIsAddingClient(true)}
                  className="inline-flex items-center gap-2 bg-[#155EEF] hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-sm shadow-blue-500/20 transition-all self-start sm:self-auto cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Client
                </button>
              ) : (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs self-start sm:self-auto">
                  <Lock className="w-3.5 h-3.5 text-amber-600" />
                  <span>View Only</span>
                </div>
              )}
            </div>

        {/* Clients Table Card */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 border-b border-slate-100 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-4">Client / Company</th>
                  <th className="px-6 py-4">Contact Details</th>
                  <th className="px-6 py-4">Location</th>
                  <th className="px-6 py-4">Active Projects</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clients.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-sm shrink-0">
                          {c.company ? c.company.charAt(0) : 'C'}
                        </div>
                        <div>
                          <p className="font-bold text-slate-900">{c.name}</p>
                          <p className="text-xs text-slate-400 font-medium flex items-center gap-1 mt-0.5">
                            <Building className="w-3 h-3" /> {c.company}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <p className="text-xs text-slate-700 flex items-center gap-1.5 font-medium">
                        <Mail className="w-3.5 h-3.5 text-slate-400" /> {c.email}
                      </p>
                      <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-1">
                        <Phone className="w-3.5 h-3.5 text-slate-400" /> {c.phone || 'N/A'}
                      </p>
                    </td>

                    <td className="px-6 py-4 text-xs text-slate-600">
                      <span className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {c.address || 'Global'}
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold">
                        <Briefcase className="w-3 h-3 text-slate-400" />
                        {c.projects_count || 1} Projects
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200/60">
                        {c.status || 'Active'}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Detail / View Button (Icon Only) */}
                        <button
                          type="button"
                          onClick={() => setViewingClient(c)}
                          className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                          title="View Details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        {/* Edit Button (Icon Only) */}
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => handleOpenEditClient(c)}
                            className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                            title="Edit Client"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span
                            className="p-1.5 rounded-lg text-slate-300 bg-slate-100 cursor-not-allowed opacity-50"
                            title="Edit restricted"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </span>
                        )}

                        {/* Delete Button (Icon Only) */}
                        {canDelete ? (
                          <button
                            type="button"
                            onClick={() => setClientToDelete(c)}
                            className="p-1.5 rounded-lg text-rose-600 bg-rose-50/80 hover:bg-rose-100 transition-colors cursor-pointer"
                            title="Delete Client"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span
                            className="p-1.5 rounded-lg text-slate-300 bg-slate-100 cursor-not-allowed opacity-50"
                            title="Delete restricted"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Edit Client Modal */}
        {editingClient && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Edit Client</h3>
                  <p className="text-xs text-slate-500">Update organization contact and status details</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingClient(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEditClient} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Name</label>
                    <input
                      type="text"
                      required
                      value={editingClient.name}
                      onChange={(e) => setEditingClient({ ...editingClient, name: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name</label>
                    <input
                      type="text"
                      required
                      value={editingClient.company}
                      onChange={(e) => setEditingClient({ ...editingClient, company: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                    <input
                      type="email"
                      required
                      value={editingClient.email}
                      onChange={(e) => setEditingClient({ ...editingClient, email: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                    <input
                      type="text"
                      value={editingClient.phone}
                      onChange={(e) => setEditingClient({ ...editingClient, phone: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Location</label>
                    <input
                      type="text"
                      value={editingClient.address}
                      onChange={(e) => setEditingClient({ ...editingClient, address: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                    <select
                      value={editingClient.status}
                      onChange={(e) => setEditingClient({ ...editingClient, status: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    >
                      <option value="Active">Active</option>
                      <option value="Pending">Pending</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setEditingClient(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 rounded-xl shadow-xs cursor-pointer"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Delete Client Confirmation Modal */}
        {clientToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Delete Client</h3>
                  <p className="text-xs text-slate-500">
                    Are you sure you want to delete <strong>{clientToDelete.company || clientToDelete.name}</strong>? This action cannot be undone.
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setClientToDelete(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteClient}
                  className="px-4 py-2 text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 rounded-xl shadow-xs cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Add Client Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95">
              <h3 className="text-lg font-bold text-slate-900 mb-1">Onboard New Client</h3>
              <p className="text-xs text-slate-500 mb-5">
                Register an enterprise organization for NetSec security services
              </p>

              <form onSubmit={handleCreateClient} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. John Doe"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Acme Cyber Corp"
                      value={formData.company}
                      onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                    <input
                      type="email"
                      required
                      placeholder="security@acme.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                    <input
                      type="text"
                      placeholder="+1 555-0199"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Location / Headquarters</label>
                  <input
                    type="text"
                    placeholder="e.g. New York, NY"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                  />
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
                    className="px-4 py-2 text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 rounded-xl shadow-xs"
                  >
                    Create Client
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
          </>
        )}
      </main>
    </>
  );
}
