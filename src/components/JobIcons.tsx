import React from 'react';

export type JobIconName = 'smaller' | 'cut' | 'quiet' | 'vertical' | 'join' | 'gif' | 'sound' | 'last' | 'editor';

const ART: Record<JobIconName, React.ReactNode> = {
  smaller: (
    <>
      <rect x="2" y="10" width="60" height="60" rx="14" fill="#b3bdfa" />
      <path d="M25.2 31L41.4 40L25.2 49Z" fill="#ffffff" stroke="#ffffff" strokeWidth="4" strokeLinejoin="round" />
      <path d="M71 40H83M78 34l6 6-6 6" fill="none" stroke="#0e1233" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="92" y="26" width="28" height="28" rx="8" fill="#2b46ff" />
      <path d="M102.6 35.5L110.7 40L102.6 44.5Z" fill="#ffffff" stroke="#ffffff" strokeWidth="2" strokeLinejoin="round" />
    </>
  ),
  cut: (
    <>
      <rect x="4" y="14" width="34" height="52" rx="10" fill="#2b46ff" />
      <rect x="43" y="14" width="34" height="52" rx="10" fill="#b3bdfa" />
      <rect x="82" y="14" width="34" height="52" rx="10" fill="#2b46ff" />
      <path d="M16.4 34L27.2 40L16.4 46Z" fill="#ffffff" stroke="#ffffff" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M55.4 34L66.2 40L55.4 46Z" fill="#ffffff" stroke="#ffffff" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M94.4 34L105.2 40L94.4 46Z" fill="#ffffff" stroke="#ffffff" strokeWidth="2.6" strokeLinejoin="round" />
    </>
  ),
  quiet: (
    <>
      <rect x="6" y="27" width="8" height="26" rx="4" fill="#2b46ff" />
      <rect x="19" y="12" width="8" height="56" rx="4" fill="#2b46ff" />
      <rect x="32" y="21" width="8" height="38" rx="4" fill="#2b46ff" />
      <circle cx="50" cy="40" r="3.5" fill="#0e1233" />
      <circle cx="60" cy="40" r="3.5" fill="#0e1233" />
      <circle cx="70" cy="40" r="3.5" fill="#0e1233" />
      <rect x="80" y="18" width="8" height="44" rx="4" fill="#2b46ff" />
      <rect x="93" y="8" width="8" height="64" rx="4" fill="#2b46ff" />
      <rect x="106" y="26" width="8" height="28" rx="4" fill="#2b46ff" />
    </>
  ),
  vertical: (
    <>
      <rect x="4" y="18" width="112" height="44" rx="12" fill="#b3bdfa" />
      <rect x="38" y="2" width="44" height="76" rx="14" fill="#eef0ff" />
      <rect x="42" y="5" width="36" height="70" rx="11" fill="#2b46ff" />
      <path d="M54.3 32.5L67.8 40L54.3 47.5Z" fill="#ffffff" stroke="#ffffff" strokeWidth="3.3" strokeLinejoin="round" />
    </>
  ),
  join: (
    <>
      <rect x="4" y="14" width="53" height="52" rx="12" fill="#2b46ff" />
      <rect x="63" y="14" width="53" height="52" rx="12" fill="#b3bdfa" />
      <circle cx="60" cy="40" r="19" fill="#eef0ff" />
      <circle cx="60" cy="40" r="15" fill="#0e1233" />
      <path d="M60 33.5V46.5M53.5 40H66.5" fill="none" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  gif: (
    <>
      <rect x="34" y="4" width="76" height="48" rx="12" fill="#b3bdfa" />
      <rect x="22" y="14" width="76" height="48" rx="12" fill="#7c8cff" />
      <rect x="10" y="24" width="76" height="48" rx="12" fill="#2b46ff" />
      <text x="48" y="56" textAnchor="middle" fontFamily="Figtree, sans-serif" fontWeight="900" fontSize="22" fill="#ffffff">GIF</text>
    </>
  ),
  sound: (
    <>
      <rect x="26" y="6" width="68" height="68" rx="20" fill="#2b46ff" />
      <path d="M51 53V29L73 24V48" fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="45.5" cy="53" r="6.5" fill="#ffffff" />
      <circle cx="67.5" cy="48" r="6.5" fill="#ffffff" />
    </>
  ),
  last: (
    <>
      <g transform="translate(29 9) scale(2.600)" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      </g>
    </>
  ),
  editor: (
    <>
      <path d="M30 18H90" fill="none" stroke="#b3bdfa" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="46" cy="18" r="8" fill="#ffffff" />
      <path d="M30 40H90" fill="none" stroke="#b3bdfa" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="76" cy="40" r="8" fill="#ffffff" />
      <path d="M30 62H90" fill="none" stroke="#b3bdfa" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="56" cy="62" r="8" fill="#ffffff" />
    </>
  ),
};

/** Pictures for the start screen tiles. `last` and `editor` are light, for the dark tile. */
export const JobIcon: React.FC<{ name: JobIconName; className?: string }> = ({ name, className }) => (
  <svg viewBox="0 0 120 80" className={className} aria-hidden="true">
    {ART[name]}
  </svg>
);
