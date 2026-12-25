'use client';

import React, { useRef, useEffect } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Link2,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Code,
} from 'lucide-react';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: string;
}

export default function RichTextEditor({
  value,
  onChange,
  placeholder = 'Write task description, deliverables, acceptance criteria...',
  minHeight = '144px',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastExternalValue = useRef<string>(value);

  useEffect(() => {
    if (!editorRef.current) return;
    if (value !== lastExternalValue.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value || '';
    }
    lastExternalValue.current = value;
  }, [value]);

  const exec = (command: string, arg?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, arg);
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      lastExternalValue.current = html;
      onChange(html);
    }
  };

  const handleLink = () => {
    const url = window.prompt('Enter URL (https://...)');
    if (!url) return;
    const safeUrl = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    exec('createLink', safeUrl);
  };

  const handleCode = () => {
    editorRef.current?.focus();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const selectedText = sel.toString();
    if (selectedText) {
      exec(
        'insertHTML',
        `<code class="px-1.5 py-0.5 rounded bg-slate-100 text-[#7157DB] font-mono text-[11px]">${selectedText
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')}</code>`
      );
    } else {
      exec(
        'insertHTML',
        `<pre class="p-2.5 my-1 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto"><code>code</code></pre>`
      );
    }
  };

  const btnClass =
    'p-1.5 rounded-lg text-slate-600 hover:text-[#7157DB] hover:bg-purple-50 transition-colors';

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden focus-within:border-[#7157DB] focus-within:ring-2 focus-within:ring-[#7157DB]/15 transition-all">
      <div className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 bg-slate-50 border-b border-slate-200/80">
        <button type="button" title="Bold" onClick={() => exec('bold')} className={btnClass}>
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Italic" onClick={() => exec('italic')} className={btnClass}>
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Underline" onClick={() => exec('underline')} className={btnClass}>
          <Underline className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-4 bg-slate-200 mx-1" />
        <button type="button" title="Bullet List" onClick={() => exec('insertUnorderedList')} className={btnClass}>
          <List className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Numbered List" onClick={() => exec('insertOrderedList')} className={btnClass}>
          <ListOrdered className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-4 bg-slate-200 mx-1" />
        <button type="button" title="Align Left" onClick={() => exec('justifyLeft')} className={btnClass}>
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Align Center" onClick={() => exec('justifyCenter')} className={btnClass}>
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Align Right" onClick={() => exec('justifyRight')} className={btnClass}>
          <AlignRight className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-4 bg-slate-200 mx-1" />
        <button type="button" title="Insert Link" onClick={handleLink} className={btnClass}>
          <Link2 className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Code Formatting" onClick={handleCode} className={btnClass}>
          <Code className="w-3.5 h-3.5" />
        </button>
      </div>

      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={() => {
          if (!editorRef.current) return;
          const html = editorRef.current.innerHTML;
          lastExternalValue.current = html;
          onChange(html);
        }}
        style={{ minHeight }}
        className="px-3.5 py-2.5 text-xs text-slate-800 leading-relaxed focus:outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:text-[#7157DB] [&_a]:underline"
      />
    </div>
  );
}
