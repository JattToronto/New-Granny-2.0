import type { ItemType } from '../game/types';

export function ItemSvgIcon({ type, className = 'w-7 h-7' }: { type: ItemType; className?: string }) {
  switch (type) {
    case 'master_fuse':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="2" y="8" width="4" height="8" rx="1" fill="#c59a45" stroke="#18120c" strokeWidth="1.5" />
          <rect x="18" y="8" width="4" height="8" rx="1" fill="#c59a45" stroke="#18120c" strokeWidth="1.5" />
          <rect x="6" y="7" width="12" height="10" rx="1.5" fill="#46331b" stroke="#e5b869" strokeWidth="1.5" />
          <path d="M8 12h2.5l1.5-2.5 1.5 5 1.5-2.5H16" stroke="#ffdf8e" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'bolt_cutters':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M5 19l6-7M19 19l-6-7" stroke="#9d2f35" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M10.5 11.5L8.5 5l3.5 3.5L15.5 5l-2 6.5" fill="#777e88" stroke="#14161a" strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="12" cy="11.5" r="1.7" fill="#c59a45" stroke="#14161a" strokeWidth="1" />
        </svg>
      );
    case 'cipher_note':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M5 3h11l3 3v15H5V3z" fill="#d8c6a0" stroke="#241c13" strokeWidth="1.5" />
          <path d="M8 9h8M8 13h6M8 17h4" stroke="#473726" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="15.5" cy="16.5" r="2.2" fill="#8f242b" />
        </svg>
      );
    case 'padlock_key':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="7.5" cy="12" r="4" fill="#c59a45" stroke="#1a140c" strokeWidth="1.5" />
          <circle cx="7.5" cy="12" r="1.4" fill="#1a140c" />
          <path d="M11.5 12h9.5m-3 0v3m2.5-3v2.4" stroke="#e4bc69" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'tranq_crossbow':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M4 16l15-10" stroke="#7d5536" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M10 4c4.5 1.5 8.5 5.5 10 10" stroke="#9aa3ad" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M10 4l2.5 7.5L20 14" stroke="#c59a45" strokeWidth="1.2" />
          <path d="M15 8l4.5-3" stroke="#62d9e6" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'tranq_dart':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M4 19l4-4" stroke="#9d2f35" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M8 15l7-7" stroke="#58c7d4" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M15 8l5-4-1 5-4-1z" fill="#d9b262" stroke="#18130c" strokeWidth="1" />
        </svg>
      );
    case 'shock_pistol':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M4 9h14v4H10l-2 6H5l1.5-6H4V9z" fill="#49505a" stroke="#121418" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M18 10h3M18 12h3" stroke="#e6b84c" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M11 6l-1.5 3h3L11 12" stroke="#f7d56b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'arc_cell':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="7" y="6" width="10" height="14" rx="2" fill="#cfa03e" stroke="#1c150c" strokeWidth="1.5" />
          <rect x="9.5" y="3.5" width="5" height="2.5" rx="0.8" fill="#6b727d" stroke="#1c150c" strokeWidth="1.2" />
          <path d="M12.5 9.5L10 13.5h2.2L11.5 17l2.8-4.2H12l.5-3.3z" fill="#fff3c4" />
        </svg>
      );
  }
}

export function SanityEyeIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M2.5 12C5 7.5 8.5 5.5 12 5.5s7 2 9.5 6.5c-2.5 4.5-6 6.5-9.5 6.5s-7-2-9.5-6.5z"
        fill="#1a1721"
        stroke="#c9bda8"
        strokeWidth="1.6"
      />
      <circle cx="12" cy="12" r="3.4" fill="#8f63c7" stroke="#e7e1d5" strokeWidth="1.2" />
      <circle cx="12" cy="12" r="1.4" fill="#0d0b12" />
    </svg>
  );
}

export function LockStatusIcon({
  kind,
  solved,
  className = 'w-4 h-4',
}: {
  kind: 'fuse' | 'chains' | 'padlock';
  solved: boolean;
  className?: string;
}) {
  const stroke = solved ? '#8ec992' : '#c8a773';
  const fill = solved ? '#243c29' : '#261e18';

  if (kind === 'fuse') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <path
          d="M13 2L5 13h6l-1 9 9-11h-6l0-9z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'chains') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <rect x="4" y="8" width="9" height="8" rx="4" fill={fill} stroke={stroke} strokeWidth="1.7" />
        <rect x="11" y="8" width="9" height="8" rx="4" fill={fill} stroke={stroke} strokeWidth="1.7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path d="M8 10V7.5a4 4 0 018 0V10" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
      <rect x="5" y="10" width="14" height="10" rx="2" fill={fill} stroke={stroke} strokeWidth="1.7" />
      <circle cx="12" cy="15" r="1.4" fill={stroke} />
    </svg>
  );
}
