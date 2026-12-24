import React from 'react';

export function NetSecLogoIcon({ className = "w-20 h-20" }: { className?: string }) {
  return (
    <div className={`relative flex items-center justify-center shrink-0 ${className}`}>
      <img
        src="/logo-icon.png"
        alt="NetSec InfoTech Logo"
        className="w-full h-full object-contain"
      />
    </div>
  );
}

export function NetSecLogoFull({ className = "h-12 w-auto" }: { className?: string }) {
  return (
    <div className={`relative flex items-center shrink-0 ${className}`}>
      <img
        src="/logo.png"
        alt="NetSec InfoTech"
        className="h-full w-auto object-contain"
      />
    </div>
  );
}

export function GlowingShieldCard({ className = "" }: { className?: string }) {
  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      <img
        src="/logo.png"
        alt="NetSec Infotech"
        className="w-20 h-20 relative object-contain"
      />
    </div>
  );
}
