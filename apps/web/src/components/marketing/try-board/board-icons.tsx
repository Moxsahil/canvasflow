import type { ComponentType, ReactNode, SVGProps } from 'react';
import { GEO_KINDS, geoIconPath, type BoxOutline, type GeoKind } from '@canvasflow/canvas-engine';

/** The editor's own icons: the toolbar's, then the style panel's. */
export type Icon = ComponentType<SVGProps<SVGSVGElement>>;

function createIcon(children: ReactNode, strokeWidth = 2): Icon {
  return function BoardIcon(props) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        {...props}
      >
        {children}
      </svg>
    );
  };
}

// --- the toolbar ---

export const HandIcon = createIcon(
  <>
    <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12" />
    <path d="M11 5.5v-2a1.5 1.5 0 1 1 3 0v8.5" />
    <path d="M14 5.5a1.5 1.5 0 0 1 3 0V12" />
    <path d="M17 7.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-2a6 6 0 0 1-5-2.7l-2.5-3.8a1.5 1.5 0 0 1 2.5-1.7L8 15.5" />
  </>,
);

export const SelectIcon = createIcon(
  <>
    <path d="M4 3l7.6 17.4 2.4-6.6 6.6-2.4z" />
    <path d="M14 14l5 5" />
  </>,
);

export const RectangleIcon = createIcon(<rect x="3.5" y="5" width="17" height="14" rx="2" />);

export const DiamondIcon = createIcon(<path d="M12 3.5l8.5 8.5-8.5 8.5L3.5 12z" />);

export const EllipseIcon = createIcon(<circle cx="12" cy="12" r="8.5" />);

export const ArrowIcon = createIcon(
  <>
    <path d="M4 12h15" />
    <path d="M13 6l6 6-6 6" />
  </>,
);

export const LineIcon = createIcon(<path d="M4.5 18.5L19.5 5.5" />);

export const FreehandIcon = createIcon(
  <>
    <path d="M4 20l3.5-1 10-10a2.5 2.5 0 0 0-3.5-3.5l-10 10z" />
    <path d="M13.5 6.5l3.5 3.5" />
  </>,
);

export const TextIcon = createIcon(
  <>
    <path d="M5 6V4.5h14V6" />
    <path d="M12 4.5v15" />
    <path d="M9 19.5h6" />
  </>,
);

export const ImageIcon = createIcon(
  <>
    <rect x="3.5" y="5" width="17" height="14" rx="2" />
    <circle cx="8.5" cy="9.5" r="1.5" />
    <path d="M4 17l4.5-4.5 3 3 3.5-3.5L20 17" />
  </>,
);

export const CommentIcon = createIcon(
  <path d="M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v9.5a1.5 1.5 0 0 1-1.5 1.5H9.5L5 20.5V17a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 5 4.5z" />,
);

export const FrameIcon = createIcon(
  <>
    <path d="M8 3v18" />
    <path d="M16 3v18" />
    <path d="M3 8h18" />
    <path d="M3 16h18" />
  </>,
);

export const MindMapIcon = createIcon(
  <>
    <rect x="8.5" y="10" width="7" height="4" rx="1.5" />
    <path d="M15.5 12c1.5 0 1.5-5 3-5" />
    <path d="M15.5 12c1.5 0 1.5 5 3 5" />
    <path d="M8.5 12c-1.5 0-1.5-5-3-5" />
    <path d="M8.5 12c-1.5 0-1.5 5-3 5" />
    <circle cx="20" cy="7" r="1" />
    <circle cx="20" cy="17" r="1" />
    <circle cx="4" cy="7" r="1" />
    <circle cx="4" cy="17" r="1" />
  </>,
);

export const NoteIcon = createIcon(
  <>
    <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8l-6 6H6a2 2 0 0 1-2-2z" />
    <path d="M20 14h-4a2 2 0 0 0-2 2v4" />
    <path d="M8 9h8" />
    <path d="M8 13h4" />
  </>,
);

export const SketchIcon = createIcon(
  <>
    <path d="M4.5 8.5v-2a2 2 0 0 1 2-2h2" />
    <path d="M15.5 4.5h2a2 2 0 0 1 2 2v2" />
    <path d="M19.5 15.5v2a2 2 0 0 1-2 2h-2" />
    <path d="M8.5 19.5h-2a2 2 0 0 1-2-2v-2" />
    <path d="M8 14.5q2-4 4-2t4-3" />
  </>,
);

export const LaserIcon = createIcon(
  <>
    <path d="M4.5 19.5L13 11" />
    <path d="M15.5 8.5l2.5-2.5" />
    <path d="M14 4.5V2" />
    <path d="M18.5 9h2.5" />
    <path d="M17.8 4.7l1.7-1.7" />
    <circle cx="14.2" cy="9.8" r="2.6" />
  </>,
);

export const BucketIcon = createIcon(
  <>
    <path d="M19 11 11 3l-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2c.8.8 2 .8 2.8 0L19 11Z" />
    <path d="M5 2l5 5" />
    <path d="M2 13h15" />
    <path d="M22 20a2 2 0 1 1-4 0c0-1.6 1.7-2.4 2-4 .3 1.6 2 2.4 2 4Z" />
  </>,
);

export const EmbedIcon = createIcon(
  <>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <path d="M3.5 8.5h17" />
    <path d="M10 12l-2.25 2.25L10 16.5" />
    <path d="M14 12l2.25 2.25L14 16.5" />
  </>,
);

export const EraserIcon = createIcon(
  <>
    <path d="M18.5 12.5L11 20H6.5l-2.6-2.6a2 2 0 0 1 0-2.8l8.4-8.4a2 2 0 0 1 2.8 0l4.4 4.4a2 2 0 0 1 0 2.8z" />
    <path d="M7.5 11.5l5 5" />
  </>,
);

export const ChevronUpIcon = createIcon(<path d="M5.5 14.5L12 8l6.5 6.5" />);

export const LockIcon = createIcon(
  <>
    <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
    <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
  </>,
);

export const UnlockIcon = createIcon(
  <>
    <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
    <path d="M8 10.5V7a4 4 0 0 1 7.9-.8" />
  </>,
);

/** Each outline's icon, drawn from the very corners the board draws it with. */
export const GEO_ICONS = Object.fromEntries(
  GEO_KINDS.map((geo) => [geo, createIcon(<path d={geoIconPath(geo, 24, 3.5)} />)]),
) as Record<GeoKind, Icon>;

export const OUTLINE_ICONS: Record<BoxOutline, Icon> = {
  rectangle: RectangleIcon,
  diamond: DiamondIcon,
  ellipse: EllipseIcon,
  ...GEO_ICONS,
};

// --- the style panel ---

export const HachureIcon = createIcon(
  <>
    <rect x="4" y="4" width="16" height="16" rx="2" />
    <path d="M6 15l9-9M9 18l9-9M6 10l4-4M14 18l4-4" />
  </>,
  1.5,
);
export const CrossHatchIcon = createIcon(
  <>
    <rect x="4" y="4" width="16" height="16" rx="2" />
    <path d="M6 15l9-9M9 18l9-9M18 15l-9-9M15 18l-9-9" />
  </>,
  1.5,
);
export const SolidFillIcon = createIcon(
  <rect x="4" y="4" width="16" height="16" rx="2" fill="currentColor" />,
  1.5,
);
export const SolidStrokeIcon = createIcon(<line x1="5" y1="12" x2="19" y2="12" />);
export const DashedStrokeIcon = createIcon(
  <line strokeDasharray="5 4" x1="5" y1="12" x2="19" y2="12" />,
);
export const DottedStrokeIcon = createIcon(
  <line strokeDasharray="1.5 3.5" x1="5" y1="12" x2="19" y2="12" />,
);
export const ArchitectIcon = createIcon(<path d="M4 15c4-4 12-4 16 0" />, 1.5);
export const ArtistIcon = createIcon(
  <>
    <path d="M4 15c2-3 5-1 7-3s4 1 6-1" />
    <path d="M4 17c3-3 5-1 7-3s5 1 7-2" opacity="0.5" />
  </>,
  1.5,
);
export const CartoonistIcon = createIcon(
  <>
    <path d="M3 14c2-4 5 1 7-2s4 3 6-1 3 2 5-1" />
    <path d="M3 17c3-4 4 1 7-2s4 3 6 0 3 1 5-2" opacity="0.6" />
  </>,
  1.5,
);
export const SharpEdgeIcon = createIcon(<path d="M5 19V8a3 3 0 0 1 3-3h11" />);
export const RoundEdgeIcon = createIcon(<path d="M5 19v-6a8 8 0 0 1 8-8h6" />);
export const ConstantWidthIcon = createIcon(<path d="M4 12h16" />, 2.5);
export const PressureIcon = createIcon(
  <path stroke="none" fill="currentColor" d="M3 12c5-3 13-3 18 0-5 3-13 3-18 0z" />,
);
export const StraightArrowIcon = createIcon(
  <>
    <path d="M4 18L18 6" />
    <path d="M12 5h7v7" />
  </>,
);
export const CurvedArrowIcon = createIcon(
  <>
    <path d="M4 18C6 8 12 5 19 6" />
    <path d="M13 4l6 2-2 6" />
  </>,
);
export const ElbowArrowIcon = createIcon(
  <>
    <path d="M4 19v-9h11" />
    <path d="M11 6l5 4-5 4" />
  </>,
);
export const ArrowheadNoneIcon = createIcon(<path d="M4 12h16" />);
export const ArrowheadArrowIcon = createIcon(
  <>
    <path d="M3 12h16" />
    <path d="M13 7l6 5-6 5" />
  </>,
);
export const ArrowheadBarIcon = createIcon(
  <>
    <path d="M3 12h15" />
    <path d="M18 6v12" />
  </>,
);
export const ArrowheadCircleIcon = createIcon(
  <>
    <path d="M3 12h11" />
    <circle cx="17" cy="12" r="3.5" fill="currentColor" />
  </>,
);
export const ArrowheadCircleOutlineIcon = createIcon(
  <>
    <path d="M3 12h11" />
    <circle cx="17" cy="12" r="3.5" />
  </>,
);
export const ArrowheadTriangleIcon = createIcon(
  <>
    <path d="M3 12h11" />
    <path d="M13 7.5l7 4.5-7 4.5z" fill="currentColor" />
  </>,
);
export const ArrowheadTriangleOutlineIcon = createIcon(
  <>
    <path d="M3 12h11" />
    <path d="M13 7.5l7 4.5-7 4.5z" />
  </>,
);
export const ArrowheadDiamondIcon = createIcon(
  <>
    <path d="M3 12h9" />
    <path d="M16 8l4 4-4 4-4-4z" fill="currentColor" />
  </>,
);
export const ArrowheadDiamondOutlineIcon = createIcon(
  <>
    <path d="M3 12h9" />
    <path d="M16 8l4 4-4 4-4-4z" />
  </>,
);
export const AlignLeftIcon = createIcon(<path d="M4 7h16M4 12h10M4 17h13" />);
export const AlignCenterIcon = createIcon(<path d="M4 7h16M7 12h10M6 17h12" />);
export const AlignRightIcon = createIcon(<path d="M4 7h16M10 12h10M7 17h13" />);
