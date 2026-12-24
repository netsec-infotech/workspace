'use client';

import React, { useEffect, useRef, useState } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import { FileText, Download, Upload, Trash2, Search } from 'lucide-react';
import { apiFetch, downloadWithAuth } from '@/lib/api';

interface FileItem {
  id: number;
  name: string;
  category: string;
  size: string;
  uploadedBy: string;
  uploadedAt: string;
  downloadUrl: string;
}

export default function FilesPage() {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('General');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadFiles = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = search ? `?search=${encodeURIComponent(search)}` : '';
      const res = await apiFetch(`/api/files${qs}`);
      if (!res.ok) throw new Error('Failed to load files');
      const data = await res.json();
      setFiles(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(e.message || 'Unable to load files');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFiles();
  }, [search]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('category', category);
      formData.append('module', 'files');

      const res = await apiFetch('/api/files', { method: 'POST', body: formData });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      showGlobalToast('Uploaded', `${file.name} uploaded successfully`, 'success');
      await loadFiles();
    } catch (err: any) {
      showGlobalToast('Upload Error', err.message || 'Failed to upload file', 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (f: FileItem) => {
    try {
      const res = await apiFetch(`/api/files/${f.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      showGlobalToast('Deleted', `${f.name} removed`, 'success');
      setFiles((prev) => prev.filter((item) => item.id !== f.id));
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Could not delete file', 'error');
    }
  };

  return (
    <>
      <Header
        title="Documents & Files Vault"
        subtitle="Authenticated, database-tracked document storage"
      />
      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] w-full mx-auto">
        <div className="flex flex-col sm:flex-row justify-between gap-4">
          <div className="relative max-w-md w-full">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documents..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center gap-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
            >
              <option value="General">General</option>
              <option value="Contracts">Contracts</option>
              <option value="Compliance">Compliance</option>
              <option value="Invoices">Invoices</option>
              <option value="HR">HR</option>
            </select>
            <input ref={fileInputRef} type="file" onChange={handleUpload} className="hidden" />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm disabled:opacity-60"
            >
              <Upload className="w-4 h-4" />
              {uploading ? 'Uploading...' : 'Upload Document'}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-500 font-semibold">
                  <th className="px-6 py-4">File Name</th>
                  <th className="px-6 py-4">Category</th>
                  <th className="px-6 py-4">Size</th>
                  <th className="px-6 py-4">Uploaded By</th>
                  <th className="px-6 py-4">Date</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={6} className="px-6 py-8 text-center text-slate-400">Loading documents...</td></tr>
                ) : files.length === 0 ? (
                  <tr><td colSpan={6} className="px-6 py-8 text-center text-slate-400">No documents uploaded yet.</td></tr>
                ) : (
                  files.map((f) => (
                    <tr key={f.id} className="hover:bg-slate-50/60">
                      <td className="px-6 py-4 font-semibold text-slate-900 flex items-center gap-2.5">
                        <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>{f.name}</span>
                      </td>
                      <td className="px-6 py-4 text-slate-600">{f.category}</td>
                      <td className="px-6 py-4 text-slate-600">{f.size}</td>
                      <td className="px-6 py-4 text-slate-600">{f.uploadedBy}</td>
                      <td className="px-6 py-4 text-slate-500">{f.uploadedAt}</td>
                      <td className="px-6 py-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => downloadWithAuth(f.downloadUrl, f.name)}
                          className="p-2 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-600"
                          title="Download File"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(f)}
                          className="p-2 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600"
                          title="Delete File"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </>
  );
}
