'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  Search,
  Plus,
  Users,
  Hash,
  Paperclip,
  Smile,
  AtSign,
  Send,
  Download,
  Phone,
  Video,
  MoreVertical,
  FileText,
  X,
  CheckCheck,
  Building,
  Calendar,
  User,
  Trash2,
} from 'lucide-react';
import { apiFetch, apiJson, downloadWithAuth } from '@/lib/api';

const EMOJIS = ['👍', '✅', '🚀', '🔥', '👏', '❤️', '😂', '🙏', '📌', '⚠️'];
const ICON_COLORS = ['#7157DB', '#F97316', '#10B981', '#2563EB', '#2E1A47', '#DC2626'];

function fmtTime(val?: string) {
  if (!val) return '';
  const d = new Date(val);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function initials(name?: string) {
  return String(name || 'NS').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
}

export default function TeamChatPage() {
  const [channels, setChannels] = useState<any[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<number | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [sharedFiles, setSharedFiles] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [filter, setFilter] = useState<'all' | 'group' | 'direct'>('all');
  const [search, setSearch] = useState('');
  const [msgText, setMsgText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showMentions, setShowMentions] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [newTag, setNewTag] = useState('');
  const [showTagInput, setShowTagInput] = useState(false);

  const [newChatForm, setNewChatForm] = useState({
    name: '',
    channel_type: 'group',
    department: 'Engineering',
    description: '',
    icon_color: '#7157DB',
    member_ids: [] as number[],
  });

  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('netsec_user');
      if (stored) setCurrentUser(JSON.parse(stored));
    } catch {}
    apiJson('/api/team').then((res) => setMembers(Array.isArray(res) ? res : [])).catch(() => {});
  }, []);

  const loadChannels = useCallback(async () => {
    try {
      const data = await apiJson('/api/chat/channels');
      const list = Array.isArray(data) ? data : [];
      setChannels(list);
      if (!activeChannelId && list.length > 0) setActiveChannelId(list[0].id);
    } catch (err: any) {
      showGlobalToast('Chat Error', err.message || 'Failed to load channels', 'error');
    }
  }, [activeChannelId]);

  const loadMessages = useCallback(async (cid: number) => {
    try {
      const [msgs, fls] = await Promise.all([
        apiJson(`/api/chat/channels/${cid}/messages`),
        apiJson(`/api/chat/channels/${cid}/files`),
      ]);
      setMessages(Array.isArray(msgs) ? msgs : []);
      setSharedFiles(Array.isArray(fls) ? fls : []);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    } catch {}
  }, []);

  useEffect(() => { loadChannels(); }, [loadChannels]);
  useEffect(() => { if (activeChannelId) loadMessages(activeChannelId); }, [activeChannelId, loadMessages]);

  // Light polling every 12s for live collaboration
  useEffect(() => {
    if (!activeChannelId) return;
    const t = setInterval(() => loadMessages(activeChannelId), 12000);
    return () => clearInterval(t);
  }, [activeChannelId, loadMessages]);

  const activeChannel = channels.find((c) => c.id === activeChannelId) || null;

  const filteredChannels = channels.filter((c) => {
    if (filter === 'group' && c.channel_type === 'direct') return false;
    if (filter === 'direct' && c.channel_type !== 'direct') return false;
    if (search.trim() && !`${c.name} ${c.department} ${c.last_message || ''}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeChannelId || !msgText.trim()) return;
    const body = msgText.trim();
    setMsgText('');
    setShowEmoji(false);
    setShowMentions(false);
    try {
      await apiJson(`/api/chat/channels/${activeChannelId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      });
      loadMessages(activeChannelId);
      loadChannels();
    } catch (err: any) {
      showGlobalToast('Send Failed', err.message, 'error');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeChannelId) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('module', 'chat');
      fd.append('entity_id', String(activeChannelId));
      fd.append('category', 'Team Chat Attachment');
      const up = await apiFetch('/api/files', { method: 'POST', body: fd });
      if (!up.ok) throw new Error('Upload failed');
      const savedFile = await up.json();
      await apiJson(`/api/chat/channels/${activeChannelId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          body: msgText.trim() || `Shared file: ${savedFile.name}`,
          file_id: savedFile.id,
          file_name: savedFile.name,
          file_size: savedFile.size,
          file_mime: savedFile.mimeType,
        }),
      });
      setMsgText('');
      loadMessages(activeChannelId);
      loadChannels();
      showGlobalToast('File Shared', savedFile.name, 'success');
    } catch (err: any) {
      showGlobalToast('Upload Error', err.message, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChatForm.name.trim()) return;
    try {
      const created = await apiJson('/api/chat/channels', {
        method: 'POST',
        body: JSON.stringify(newChatForm),
      });
      setShowNewChat(false);
      setNewChatForm({ name: '', channel_type: 'group', department: 'Engineering', description: '', icon_color: '#7157DB', member_ids: [] });
      await loadChannels();
      setActiveChannelId(created.id);
      showGlobalToast('Channel Created', `${created.name} is ready`, 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message, 'error');
    }
  };

  const handleAddTag = async () => {
    if (!activeChannel || !newTag.trim()) return;
    const tags = Array.isArray(activeChannel.tags) ? activeChannel.tags : [];
    if (tags.includes(newTag.trim())) return setNewTag('');
    await apiJson(`/api/chat/channels/${activeChannel.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ tags: [...tags, newTag.trim()] }),
    });
    setNewTag('');
    setShowTagInput(false);
    loadChannels();
  };

  return (
    <>
      <Header title="Team Chat" subtitle="Communicate and collaborate with your team members and teams." />
      <main className="p-4 sm:p-5 w-full mx-auto space-y-4">
        {/* Page Heading */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/team" className="w-8 h-8 rounded-full border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-50">
              <ArrowLeft className="w-4 h-4 text-slate-600" />
            </Link>
            <div>
              <h1 className="text-lg font-bold text-[#101526] leading-tight">Team Chat</h1>
              <p className="text-[11px] text-slate-500">Communicate and collaborate with your team members and teams.</p>
            </div>
          </div>
          <span className="text-[11px] text-slate-400 hidden sm:inline">Home &gt; Team &gt; <strong className="text-[#2563EB]">Chat</strong></span>
        </div>

        {/* 3-COLUMN CHAT SHELL — matching attached screenshot */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-205px)] min-h-[580px]">
          {/* LEFT: Channel List */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200/80 flex flex-col overflow-hidden shadow-2xs">
            <div className="p-3 border-b border-slate-100 space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chats..." className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#2563EB]" />
                </div>
                <button onClick={() => setShowNewChat(true)} className="px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1 shrink-0">
                  <Plus className="w-3.5 h-3.5" /> New Chat
                </button>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'group', label: 'Teams' },
                  { id: 'direct', label: 'Direct' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFilter(f.id as any)}
                    className={`px-3 py-1 rounded-full transition-colors ${filter === f.id ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-50 p-2 space-y-1">
              {filteredChannels.map((c) => {
                const active = c.id === activeChannelId;
                return (
                  <button
                    key={c.id}
                    onClick={() => setActiveChannelId(c.id)}
                    className={`w-full text-left p-2.5 rounded-xl flex items-center gap-2.5 transition-colors ${active ? 'bg-blue-50 border border-blue-200/70' : 'hover:bg-slate-50 border border-transparent'}`}
                  >
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-xs shrink-0" style={{ backgroundColor: c.icon_color || '#7157DB' }}>
                      {c.channel_type === 'direct' ? initials(c.name) : <Users className="w-4 h-4" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-[#101526] truncate">{c.name}</span>
                        <span className="text-[10px] text-slate-400 shrink-0">{fmtTime(c.last_message_at)}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {c.last_sender ? `${c.last_sender.split(' ')[0]}: ` : ''}{c.last_message || 'No messages yet'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CENTER: Active Chat */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 flex flex-col overflow-hidden shadow-2xs">
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold" style={{ backgroundColor: activeChannel?.icon_color || '#2563EB' }}>
                  {activeChannel?.channel_type === 'direct' ? initials(activeChannel?.name) : <Hash className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#101526]">{activeChannel?.name || 'Select a Channel'}</h3>
                  <p className="text-[10px] text-slate-400">
                    {(Array.isArray(activeChannel?.member_ids) ? activeChannel.member_ids.length : 1)} members · {activeChannel?.code || 'GRP'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 text-slate-400">
                <button title="Audio call (soon)" className="p-2 rounded-lg hover:bg-slate-100"><Phone className="w-4 h-4" /></button>
                <button title="Video call (soon)" className="p-2 rounded-lg hover:bg-slate-100"><Video className="w-4 h-4" /></button>
                {activeChannel && (
                  <button
                    title="Delete channel"
                    onClick={async () => {
                      if (!confirm(`Delete channel "${activeChannel.name}"?`)) return;
                      await apiJson(`/api/chat/channels/${activeChannel.id}`, { method: 'DELETE' });
                      setActiveChannelId(null);
                      loadChannels();
                    }}
                    className="p-2 rounded-lg hover:bg-rose-50 hover:text-[#DC2626]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#F8FAFC]">
              {messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">No messages yet. Say hello!</div>
              ) : (
                messages.map((m) => {
                  const isMe = currentUser && Number(m.sender_id) === Number(currentUser.id);
                  const isImg = m.file_mime && String(m.file_mime).startsWith('image/');
                  return (
                    <div key={m.id} className={`flex items-start gap-2.5 ${isMe ? 'justify-end' : 'justify-start'}`}>
                      {!isMe && (
                        <div className="w-8 h-8 rounded-full bg-[#2563EB] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                          {initials(m.sender_name)}
                        </div>
                      )}
                      <div className={`max-w-[75%] space-y-1 ${isMe ? 'items-end flex flex-col' : ''}`}>
                        {!isMe && (
                          <div className="text-[11px] font-semibold text-slate-700">
                            {m.sender_name} <span className="text-[10px] font-normal text-slate-400 ml-1">{fmtTime(m.created_at)}</span>
                          </div>
                        )}
                        <div className={`rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-2xs ${isMe ? 'bg-[#2563EB] text-white rounded-br-sm' : 'bg-white text-slate-800 border border-slate-100 rounded-bl-sm'}`}>
                          <p className="whitespace-pre-wrap">{m.body}</p>
                          {m.file_id && (
                            <div className={`mt-2 p-2.5 rounded-xl flex items-center justify-between gap-3 ${isMe ? 'bg-white/15' : 'bg-slate-50 border border-slate-200/70'}`}>
                              <div className="flex items-center gap-2 min-w-0">
                                <FileText className="w-4 h-4 shrink-0" />
                                <div className="min-w-0">
                                  <p className="font-semibold text-[11px] truncate">{m.file_name || 'Attachment'}</p>
                                  <p className="text-[10px] opacity-75">{m.file_size || (isImg ? 'Image' : 'File')}</p>
                                </div>
                              </div>
                              <button onClick={() => downloadWithAuth(`/api/files/${m.file_id}/download`, m.file_name || 'file')} className="p-1.5 rounded-lg hover:bg-black/10">
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                        {isMe && (
                          <span className="text-[10px] text-slate-400 flex items-center gap-1">{fmtTime(m.created_at)} <CheckCheck className="w-3 h-3 text-[#2563EB]" /></span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            {/* Composer */}
            <div className="p-3 border-t border-slate-100 bg-white relative">
              {showEmoji && (
                <div className="absolute bottom-16 right-16 bg-white border border-slate-200 rounded-xl shadow-lg p-2 flex gap-1.5 z-20">
                  {EMOJIS.map((em) => (
                    <button key={em} type="button" onClick={() => { setMsgText((p) => p + em); setShowEmoji(false); }} className="text-base hover:scale-110 p-1">{em}</button>
                  ))}
                </div>
              )}
              {showMentions && (
                <div className="absolute bottom-16 right-12 bg-white border border-slate-200 rounded-xl shadow-lg p-2 w-56 max-h-48 overflow-y-auto z-20 space-y-1">
                  {members.map((mem) => (
                    <button key={mem.id} type="button" onClick={() => { setMsgText((p) => `${p}@${mem.name} `); setShowMentions(false); }} className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-xs font-medium text-slate-700">
                      @{mem.name}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={handleSend} className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-2xl px-3 py-1.5">
                <label className="cursor-pointer p-1.5 text-slate-500 hover:text-[#2563EB]" title="Attach file or image">
                  <Paperclip className="w-4 h-4" />
                  <input type="file" onChange={handleFileUpload} className="hidden" disabled={uploading || !activeChannelId} />
                </label>
                <input
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder={uploading ? 'Uploading attachment...' : 'Type a message...'}
                  className="flex-1 bg-transparent text-xs py-1.5 focus:outline-none text-slate-800"
                />
                <button type="button" onClick={() => { setShowEmoji(!showEmoji); setShowMentions(false); }} className="p-1.5 text-slate-500 hover:text-amber-500"><Smile className="w-4 h-4" /></button>
                <button type="button" onClick={() => { setShowMentions(!showMentions); setShowEmoji(false); }} className="p-1.5 text-slate-500 hover:text-[#7157DB]"><AtSign className="w-4 h-4" /></button>
                <button type="submit" disabled={!activeChannelId || !msgText.trim()} className="w-8 h-8 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white flex items-center justify-center disabled:opacity-40">
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>

          {/* RIGHT: Chat Details */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col gap-4 overflow-y-auto shadow-2xs text-xs">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> Chat Details</h4>
            {activeChannel ? (
              <>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold" style={{ backgroundColor: activeChannel.icon_color || '#7157DB' }}>
                      {initials(activeChannel.name)}
                    </div>
                    <div>
                      <p className="font-bold text-[#101526]">{activeChannel.name}</p>
                      <span className="text-[10px] font-mono bg-blue-50 text-[#2563EB] px-1.5 py-0.5 rounded">{activeChannel.code || 'GRP'}</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">{activeChannel.description || 'Internal team collaboration channel.'}</p>
                </div>

                <div className="space-y-2">
                  <div className="font-bold text-[#101526]">{members.length} Team Members</div>
                  <div className="flex flex-wrap gap-1.5">
                    {members.slice(0, 6).map((m) => (
                      <span key={m.id} title={m.name} className="w-7 h-7 rounded-full bg-[#2E1A47] text-white text-[10px] font-bold flex items-center justify-center">
                        {initials(m.name)}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 text-[11px]">
                  <div className="flex items-center gap-2 text-slate-600"><Building className="w-3.5 h-3.5 text-slate-400" /> Dept: <strong>{activeChannel.department || 'General'}</strong></div>
                  <div className="flex items-center gap-2 text-slate-600"><Calendar className="w-3.5 h-3.5 text-slate-400" /> Created: <strong>{activeChannel.created_at ? new Date(activeChannel.created_at).toLocaleDateString() : '—'}</strong></div>
                  <div className="flex items-center gap-2 text-slate-600"><User className="w-3.5 h-3.5 text-slate-400" /> By: <strong>{activeChannel.created_by_name || 'NetSec Admin'}</strong></div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#101526]">Tags</span>
                    <button onClick={() => setShowTagInput(!showTagInput)} className="text-[10px] font-bold text-[#2563EB]">+ Add Tag</button>
                  </div>
                  {showTagInput && (
                    <div className="flex gap-1">
                      <input value={newTag} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleAddTag()} placeholder="Tag..." className="flex-1 px-2 py-1 text-[11px] rounded border border-slate-200" />
                      <button onClick={handleAddTag} className="px-2 py-1 rounded bg-[#2563EB] text-white text-[10px] font-bold">Add</button>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {(Array.isArray(activeChannel.tags) ? activeChannel.tags : []).map((t: string) => (
                      <span key={t} className="px-2 py-0.5 rounded-full bg-blue-50 text-[#2563EB] text-[10px] font-semibold">{t}</span>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <span className="font-bold text-[#101526]">Shared Files ({sharedFiles.length})</span>
                  {sharedFiles.length === 0 ? (
                    <p className="text-[11px] text-slate-400">No files shared yet.</p>
                  ) : (
                    sharedFiles.map((f) => (
                      <button key={f.id} onClick={() => downloadWithAuth(`/api/files/${f.file_id}/download`, f.file_name || 'file')} className="w-full text-left p-2 rounded-xl bg-slate-50 hover:bg-slate-100 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-[11px] text-[#101526] truncate">{f.file_name}</p>
                          <p className="text-[10px] text-slate-400">{f.file_size || 'File'} · {f.sender_name}</p>
                        </div>
                        <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>
                    ))
                  )}
                </div>
              </>
            ) : (
              <p className="text-slate-400">Select a channel to view details.</p>
            )}
          </div>
        </div>
      </main>

      {/* New Chat / Group Modal */}
      {showNewChat && (
        <div className="fixed inset-0 z-[120] bg-[#101526]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreateChannel} className="bg-white rounded-2xl w-full max-w-md p-6 space-y-3.5 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-[#101526]">Create New Team Chat / Group</h3>
              <button type="button" onClick={() => setShowNewChat(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <input required value={newChatForm.name} onChange={(e) => setNewChatForm({ ...newChatForm, name: e.target.value })} placeholder="Channel or Team Name *" className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
            <div className="grid grid-cols-2 gap-3">
              <select value={newChatForm.channel_type} onChange={(e) => setNewChatForm({ ...newChatForm, channel_type: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                <option value="group">Team Group</option>
                <option value="direct">Direct Message</option>
              </select>
              <input value={newChatForm.department} onChange={(e) => setNewChatForm({ ...newChatForm, department: e.target.value })} placeholder="Department" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
            </div>
            <textarea rows={2} value={newChatForm.description} onChange={(e) => setNewChatForm({ ...newChatForm, description: e.target.value })} placeholder="Group purpose / description..." className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
            <div>
              <span className="font-semibold text-slate-600 block mb-1">Color</span>
              <div className="flex gap-2">
                {ICON_COLORS.map((c) => (
                  <button type="button" key={c} onClick={() => setNewChatForm({ ...newChatForm, icon_color: c })} className={`w-6 h-6 rounded-full ${newChatForm.icon_color === c ? 'ring-2 ring-offset-2 ring-slate-800' : ''}`} style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
            <div>
              <span className="font-semibold text-slate-600 block mb-1">Select Team Members</span>
              <div className="max-h-32 overflow-y-auto space-y-1 border border-slate-200 rounded-xl p-2 bg-slate-50">
                {members.map((m) => {
                  const checked = newChatForm.member_ids.includes(m.id);
                  return (
                    <label key={m.id} className="flex items-center gap-2 cursor-pointer text-[11px]">
                      <input type="checkbox" checked={checked} onChange={() => setNewChatForm({ ...newChatForm, member_ids: checked ? newChatForm.member_ids.filter((x) => x !== m.id) : [...newChatForm.member_ids, m.id] })} />
                      <span>{m.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewChat(false)} className="px-4 py-2 border border-slate-200 rounded-xl font-semibold">Cancel</button>
              <button type="submit" className="px-5 py-2 bg-[#2563EB] text-white rounded-xl font-bold">Create Chat</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
