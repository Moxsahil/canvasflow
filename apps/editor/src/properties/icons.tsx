import type { SVGProps } from 'react';

/**
 * Panel control glyphs, drawn as strokes rather than filled paths so line
 * weights read at 16px. Everything inherits `currentColor`, so the active and
 * hover states in CSS drive them without per-icon overrides.
 */
const base: SVGProps<SVGSVGElement> = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

// --- fill style ---

export function HachureIcon() {
  return (
    <svg {...base} strokeWidth={1.5}>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M6 15l9-9M9 18l9-9M6 10l4-4M14 18l4-4" />
    </svg>
  );
}

export function CrossHatchIcon() {
  return (
    <svg {...base} strokeWidth={1.5}>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M6 15l9-9M9 18l9-9M18 15l-9-9M15 18l-9-9" />
    </svg>
  );
}

export function SolidFillIcon() {
  return (
    <svg {...base} strokeWidth={1.5}>
      <rect x="4" y="4" width="16" height="16" rx="2" fill="currentColor" />
    </svg>
  );
}

// --- stroke style ---

export function SolidStrokeIcon() {
  return (
    <svg {...base}>
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

export function DashedStrokeIcon() {
  return (
    <svg {...base} strokeDasharray="5 4">
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

export function DottedStrokeIcon() {
  return (
    <svg {...base} strokeDasharray="1.5 3.5">
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

// --- sloppiness ---

export function ArchitectIcon() {
  return (
    <svg {...base} strokeWidth={1.5}>
      <path d="M4 15c4-4 12-4 16 0" />
    </svg>
  );
}

export function ArtistIcon() {
  return (
    <svg {...base} strokeWidth={1.5}>
      <path d="M4 15c2-3 5-1 7-3s4 1 6-1" />
      <path d="M4 17c3-3 5-1 7-3s5 1 7-2" opacity="0.5" />
    </svg>
  );
}

export function CartoonistIcon() {
  return (
    <svg {...base} strokeWidth={1.5}>
      <path d="M3 14c2-4 5 1 7-2s4 3 6-1 3 2 5-1" />
      <path d="M3 17c3-4 4 1 7-2s4 3 6 0 3 1 5-2" opacity="0.6" />
    </svg>
  );
}

// --- edges ---

export function SharpEdgeIcon() {
  return (
    <svg {...base}>
      <path d="M5 19V8a3 3 0 0 1 3-3h11" />
    </svg>
  );
}

export function RoundEdgeIcon() {
  return (
    <svg {...base}>
      <path d="M5 19v-6a8 8 0 0 1 8-8h6" />
    </svg>
  );
}

// --- pressure ---

export function ConstantWidthIcon() {
  return (
    <svg {...base} strokeWidth={2.5}>
      <path d="M4 12h16" />
    </svg>
  );
}

export function PressureIcon() {
  return (
    <svg {...base} stroke="none" fill="currentColor">
      <path d="M3 12c5-3 13-3 18 0-5 3-13 3-18 0z" />
    </svg>
  );
}

// --- arrow type ---

export function StraightArrowIcon() {
  return (
    <svg {...base}>
      <path d="M4 18L18 6" />
      <path d="M12 5h7v7" />
    </svg>
  );
}

export function CurvedArrowIcon() {
  return (
    <svg {...base}>
      <path d="M4 18C6 8 12 5 19 6" />
      <path d="M13 4l6 2-2 6" />
    </svg>
  );
}

export function ElbowArrowIcon() {
  return (
    <svg {...base}>
      <path d="M4 19v-9h11" />
      <path d="M11 6l5 4-5 4" />
    </svg>
  );
}

// --- arrowheads ---
// Each glyph is a shaft running left-to-right with its marker at the right end,
// so the row reads as "what the end of my arrow will look like".

export function ArrowheadNoneIcon() {
  return (
    <svg {...base}>
      <path d="M4 12h16" />
    </svg>
  );
}

export function ArrowheadArrowIcon() {
  return (
    <svg {...base}>
      <path d="M3 12h16" />
      <path d="M13 7l6 5-6 5" />
    </svg>
  );
}

export function ArrowheadBarIcon() {
  return (
    <svg {...base}>
      <path d="M3 12h15" />
      <path d="M18 6v12" />
    </svg>
  );
}

export function ArrowheadCircleIcon() {
  return (
    <svg {...base}>
      <path d="M3 12h11" />
      <circle cx="17" cy="12" r="3.5" fill="currentColor" />
    </svg>
  );
}

export function ArrowheadCircleOutlineIcon() {
  return (
    <svg {...base}>
      <path d="M3 12h11" />
      <circle cx="17" cy="12" r="3.5" />
    </svg>
  );
}

export function ArrowheadTriangleIcon() {
  return (
    <svg {...base}>
      <path d="M3 12h11" />
      <path d="M13 7.5l7 4.5-7 4.5z" fill="currentColor" />
    </svg>
  );
}

export function ArrowheadTriangleOutlineIcon() {
  return (
    <svg {...base}>
      <path d="M3 12h11" />
      <path d="M13 7.5l7 4.5-7 4.5z" />
    </svg>
  );
}

export function ArrowheadDiamondIcon() {
  return (
    <svg {...base}>
      <path d="M3 12h9" />
      <path d="M16 8l4 4-4 4-4-4z" fill="currentColor" />
    </svg>
  );
}

export function ArrowheadDiamondOutlineIcon() {
  return (
    <svg {...base}>
      <path d="M3 12h9" />
      <path d="M16 8l4 4-4 4-4-4z" />
    </svg>
  );
}

// --- text align ---

export function AlignLeftIcon() {
  return (
    <svg {...base}>
      <path d="M4 7h16M4 12h10M4 17h13" />
    </svg>
  );
}

export function AlignCenterIcon() {
  return (
    <svg {...base}>
      <path d="M4 7h16M7 12h10M6 17h12" />
    </svg>
  );
}

export function AlignRightIcon() {
  return (
    <svg {...base}>
      <path d="M4 7h16M10 12h10M7 17h13" />
    </svg>
  );
}

// --- mind map layout ---

/** A centre with branches leaving it both ways. */
export function MapBothIcon() {
  return (
    <svg {...base}>
      <rect x="9" y="10" width="6" height="4" rx="1" />
      <path d="M15 12c2 0 2-5 5-5M15 12c2 0 2 5 5 5M9 12c-2 0-2-5-5-5M9 12c-2 0-2 5-5 5" />
    </svg>
  );
}

/** A centre with every branch to its right. */
export function MapRightIcon() {
  return (
    <svg {...base}>
      <rect x="3" y="10" width="6" height="4" rx="1" />
      <path d="M9 12c3 0 3-6 7-6h4M9 12h11M9 12c3 0 3 6 7 6h4" />
    </svg>
  );
}

/** A centre with every branch to its left. */
export function MapLeftIcon() {
  return (
    <svg {...base}>
      <rect x="15" y="10" width="6" height="4" rx="1" />
      <path d="M15 12c-3 0-3-6-7-6H4M15 12H4M15 12c-3 0-3 6-7 6H4" />
    </svg>
  );
}

/** A centre with its branches hanging down in a row. */
export function MapDownIcon() {
  return (
    <svg {...base}>
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <path d="M12 7v4M5 15v-2h14v2M12 11v4" />
      <path d="M3.5 17h3M10.5 17h3M17.5 17h3" />
    </svg>
  );
}

// --- mind map lines ---

export function LinesCurvedIcon() {
  return (
    <svg {...base}>
      <path d="M4 18c8 0 8-12 16-12" />
    </svg>
  );
}

export function LinesStraightIcon() {
  return (
    <svg {...base}>
      <path d="M4 18L20 6" />
    </svg>
  );
}

export function LinesElbowIcon() {
  return (
    <svg {...base}>
      <path d="M4 18h8V6h8" />
    </svg>
  );
}

// --- topic outline ---

export function TopicRoundedIcon() {
  return (
    <svg {...base}>
      <rect x="3" y="7" width="18" height="10" rx="3" />
    </svg>
  );
}

export function TopicPillIcon() {
  return (
    <svg {...base}>
      <rect x="3" y="7" width="18" height="10" rx="5" />
    </svg>
  );
}

export function TopicRectangleIcon() {
  return (
    <svg {...base}>
      <rect x="3" y="7" width="18" height="10" />
    </svg>
  );
}

export function TopicUnderlineIcon() {
  return (
    <svg {...base}>
      <path d="M7 9h10" strokeWidth={1.5} />
      <path d="M3 17h18" />
    </svg>
  );
}

export function HeaderNoneIcon() {
  return (
    <svg {...base}>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path d="M4 12h16M12 5v14" />
    </svg>
  );
}

export function ListNoneIcon() {
  return (
    <svg {...base}>
      <path d="M4 6h16M4 12h16M4 18h10" />
    </svg>
  );
}

export function ListBulletIcon() {
  return (
    <svg {...base}>
      <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
    </svg>
  );
}

export function ListNumberIcon() {
  return (
    <svg {...base}>
      <path d="M10 6h10M10 12h10M10 18h10M4 5l1.5-1v5M4 14.5c.4-1.3 2.6-1.1 2.4.3-.1.8-1.4 1.6-2.4 3.2h2.6" />
    </svg>
  );
}

export function ListCheckIcon() {
  return (
    <svg {...base}>
      <path d="M12 7h8M12 17h8M3.5 7l1.8 1.8L8.8 5M4 14.5h4.5V19H4z" />
    </svg>
  );
}

export function HeaderRowIcon() {
  return (
    <svg {...base}>
      <path d="M6 5h12a2 2 0 0 1 2 2v3H4V7a2 2 0 0 1 2-2z" fill="currentColor" />
      <path d="M4 10v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M12 10v9" />
    </svg>
  );
}

export function HeaderBothIcon() {
  return (
    <svg {...base}>
      <path d="M6 5h12a2 2 0 0 1 2 2v3h-9v9H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" fill="currentColor" />
      <path d="M11 19h7a2 2 0 0 0 2-2v-7" />
    </svg>
  );
}
