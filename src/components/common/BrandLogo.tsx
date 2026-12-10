import React from 'react';

export const BrandLogo: React.FC<{ size?: number; showWordmark?: boolean }> = ({
  size = 34,
  showWordmark = true,
}) => (
  <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="14" fill="#1B5E20" />
      <path
        d="M17 44C17 27 30 15 47 15C47 32 35 45 19 45"
        fill="#43A047"
        stroke="#FAF6EC"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18 47C25 39 33 31 42 22"
        stroke="#FAF6EC"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="46" cy="46" r="4.5" fill="#F9A825" />
    </svg>
    {showWordmark && (
      <span className="font-display text-lg font-bold tracking-tight text-[#1B5E20]">
        VanaMitra
      </span>
    )}
  </span>
);
