import React from 'react';

interface BrandMarkProps {
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ className = 'w-10 h-11' }) => (
  <svg
    viewBox="0 0 48 56"
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="yg-bm-shield" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#5B9BFF" />
        <stop offset="0.55" stopColor="#2F6BFF" />
        <stop offset="1" stopColor="#1535A8" />
      </linearGradient>
      <linearGradient id="yg-bm-swoosh" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" stopColor="#FF6A1A" />
        <stop offset="1" stopColor="#FFC27A" />
      </linearGradient>
    </defs>
    <path d="M24 2 44 9v17c0 14-9 23-20 28C13 49 4 40 4 26V9z" fill="url(#yg-bm-shield)" />
    <path
      d="M24 6.2 40.2 11.8V26c0 11.4-7.4 18.8-16.2 23.4C15.2 44.8 7.8 37.4 7.8 26V11.8z"
      fill="none"
      stroke="#fff"
      strokeOpacity="0.3"
      strokeWidth="1.1"
    />
    <circle cx="24" cy="26.5" r="9.6" fill="#fff" />
    <path d="M24 21.3l4.4 3.2-1.7 5.2h-5.4l-1.7-5.2z" fill="#0A1330" />
    <path
      d="M24 21.3v-3.6M28.4 24.5l3.5-1.1M26.7 29.7l2.2 3M21.3 29.7l-2.2 3M19.6 24.5l-3.5-1.1"
      fill="none"
      stroke="#0A1330"
      strokeWidth="1.15"
      strokeLinecap="round"
    />
    <path
      d="M8.5 35.5c7.5 10 24 9.5 32-6.5"
      fill="none"
      stroke="url(#yg-bm-swoosh)"
      strokeWidth="3.3"
      strokeLinecap="round"
    />
  </svg>
);

export const EqualizerBars: React.FC<{ color?: string }> = ({ color = '#FF7A1A' }) => (
  <span className="inline-flex items-end gap-[2.5px] h-4" aria-hidden="true">
    <span className="eq-bar" style={{ background: color }} />
    <span className="eq-bar" style={{ background: color }} />
    <span className="eq-bar" style={{ background: color }} />
  </span>
);
