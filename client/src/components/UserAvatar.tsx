'use client';

import React, { useState } from 'react';

const BG_PALETTE = [
  'bg-blue-600',
  'bg-indigo-600',
  'bg-emerald-600',
  'bg-purple-600',
  'bg-amber-600',
  'bg-rose-600',
  'bg-cyan-600',
  'bg-slate-700',
];

function pickColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return BG_PALETTE[Math.abs(hash) % BG_PALETTE.length];
}

export function getInitials(name?: string | null): string {
  if (!name || !name.trim()) return 'NS';
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2
    ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    : parts[0].slice(0, 2).toUpperCase();
}

export default function UserAvatar({
  name,
  src,
  sizeClass = 'w-9 h-9 text-xs',
  className = '',
}: {
  name?: string | null;
  src?: string | null;
  sizeClass?: string;
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);
  const safeSrc = src && !src.includes('images.unsplash.com') && !imgError ? src : null;

  if (safeSrc) {
    return (
      <img
        src={safeSrc}
        alt={name || 'User'}
        onError={() => setImgError(true)}
        className={`rounded-full object-cover shrink-0 ${sizeClass} ${className}`}
      />
    );
  }

  const label = name || 'User';
  return (
    <div
      className={`rounded-full flex items-center justify-center font-bold text-white shrink-0 ${pickColor(label)} ${sizeClass} ${className}`}
      aria-label={label}
      title={label}
    >
      {getInitials(label)}
    </div>
  );
}
