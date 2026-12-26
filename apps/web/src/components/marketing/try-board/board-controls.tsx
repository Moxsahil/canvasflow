'use client';

import type { ReactNode } from 'react';
import { BOX_OUTLINES, type Arrowhead, type BoxOutline } from '@canvasflow/canvas-engine';
import { ArrowDownToLine, ArrowUpToLine, Minus, MoveDown, MoveUp, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { keepKeys } from './board-colour-picker';
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  ArchitectIcon,
  ArrowheadArrowIcon,
  ArrowheadBarIcon,
  ArrowheadCircleIcon,
  ArrowheadCircleOutlineIcon,
  ArrowheadDiamondIcon,
  ArrowheadDiamondOutlineIcon,
  ArrowheadNoneIcon,
  ArrowheadTriangleIcon,
  ArrowheadTriangleOutlineIcon,
  ArtistIcon,
  CartoonistIcon,
  ConstantWidthIcon,
  CrossHatchIcon,
  CurvedArrowIcon,
  DashedStrokeIcon,
  DottedStrokeIcon,
  ElbowArrowIcon,
  HachureIcon,
  OUTLINE_ICONS,
  PressureIcon,
  SolidFillIcon,
  SolidStrokeIcon,
  StraightArrowIcon,
  type Icon,
} from './board-icons';
import { FOCUS, MUTED, WELL, WELL_HOVER } from './board-look';
import { GEO_LABELS } from './board-tools';

export type Arrange = 'front' | 'forward' | 'backward' | 'back';

/** The control column's width, so every control's edges line up. */
export const CONTROL = 'w-30 shrink-0';

export interface Option<T> {
  readonly value: T;
  readonly label: string;
  readonly icon: ReactNode;
}
const option = <T,>(value: T, label: string, Glyph: Icon): Option<T> => ({
  value,
  label,
  icon: <Glyph />,
});

export const DASHES = [
  option('solid' as const, 'Solid', SolidStrokeIcon),
  option('dashed' as const, 'Dashed', DashedStrokeIcon),
  option('dotted' as const, 'Dotted', DottedStrokeIcon),
];
export const PRESSURES = [
  option(false, 'Constant width', ConstantWidthIcon),
  option(true, 'Tapered', PressureIcon),
];
export const PATTERNS = [
  option('hachure' as const, 'Hatched', HachureIcon),
  option('cross-hatch' as const, 'Cross-hatched', CrossHatchIcon),
  option('solid' as const, 'Solid', SolidFillIcon),
];
export const LOOKS = [
  option(0 as const, 'Architect', ArchitectIcon),
  option(1 as const, 'Artist', ArtistIcon),
  option(2 as const, 'Cartoonist', CartoonistIcon),
];
export const ARROW_TYPES = [
  option('straight' as const, 'Straight', StraightArrowIcon),
  option('curved' as const, 'Curved', CurvedArrowIcon),
  option('elbow' as const, 'Elbow', ElbowArrowIcon),
];
export const ALIGNS = [
  option('left' as const, 'Left', AlignLeftIcon),
  option('center' as const, 'Center', AlignCenterIcon),
  option('right' as const, 'Right', AlignRightIcon),
];
export const SIZES = [
  { value: 16, label: 'Small', icon: 'S' },
  { value: 20, label: 'Medium', icon: 'M' },
  { value: 28, label: 'Large', icon: 'L' },
  { value: 36, label: 'Extra large', icon: 'XL' },
];
export const HEADS: readonly Option<Arrowhead>[] = [
  option('none', 'None', ArrowheadNoneIcon),
  option('arrow', 'Arrow', ArrowheadArrowIcon),
  option('bar', 'Bar', ArrowheadBarIcon),
  option('circle', 'Circle', ArrowheadCircleIcon),
  option('circle_outline', 'Circle outline', ArrowheadCircleOutlineIcon),
  option('triangle', 'Triangle', ArrowheadTriangleIcon),
  option('triangle_outline', 'Triangle outline', ArrowheadTriangleOutlineIcon),
  option('diamond', 'Diamond', ArrowheadDiamondIcon),
  option('diamond_outline', 'Diamond outline', ArrowheadDiamondOutlineIcon),
];
export const OUTLINES: readonly Option<BoxOutline>[] = BOX_OUTLINES.map((outline) =>
  option(
    outline,
    outline === 'rectangle'
      ? 'Rectangle'
      : outline === 'diamond'
        ? 'Diamond'
        : outline === 'ellipse'
          ? 'Ellipse'
          : GEO_LABELS[outline],
    OUTLINE_ICONS[outline],
  ),
);
export const LAYERS = [
  { to: 'front', label: 'Bring to front', Glyph: ArrowUpToLine },
  { to: 'forward', label: 'Bring forward', Glyph: MoveUp },
  { to: 'backward', label: 'Send backward', Glyph: MoveDown },
  { to: 'back', label: 'Send to back', Glyph: ArrowDownToLine },
] as const;

/** A property: its name on the left, its one control on the right. */
export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-7 items-center justify-between gap-3 px-2">
      <span className={MUTED}>{label}</span>
      {children}
    </div>
  );
}

/** A set of choices in one well, with a thumb that slides to the one in effect. */
export function Segments<T extends string | number | boolean>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
}) {
  const index = options.findIndex((each) => each.value === value);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={(event) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        event.stopPropagation();
        const next = (index + step + options.length) % options.length;
        onChange(options[next]!.value);
        event.currentTarget.querySelectorAll('button')[next]?.focus();
      }}
      className={cn('relative grid h-6.5 rounded-md p-0.5', CONTROL, WELL)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {index >= 0 && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0.5 left-0.5 rounded-sm bg-neutral-700 shadow-[0_0_0_1px_#525252] transition-transform duration-200 ease-[cubic-bezier(0.3,0.7,0.2,1)] motion-reduce:transition-none"
          style={{
            width: `calc((100% - 4px) / ${options.length})`,
            transform: `translateX(${index * 100}%)`,
          }}
        />
      )}
      {options.map((each, i) => (
        <button
          key={each.label}
          type="button"
          role="radio"
          aria-checked={i === index}
          aria-label={each.label}
          title={each.label}
          tabIndex={i === Math.max(index, 0) ? 0 : -1}
          onClick={() => onChange(each.value)}
          className={cn(
            'relative z-10 grid cursor-pointer place-items-center rounded-sm font-medium [&_svg]:size-4',
            FOCUS,
            i === index ? 'text-neutral-50' : 'text-neutral-400 hover:text-neutral-50',
          )}
        >
          {each.icon}
        </button>
      ))}
    </div>
  );
}

/** The stroke's weight, 1 to 10. */
export function Stepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const button = cn(
    'grid size-6 cursor-pointer place-items-center rounded-[5px] disabled:pointer-events-none disabled:opacity-30 [&_svg]:size-3',
    WELL_HOVER,
    FOCUS,
  );
  return (
    <div
      role="group"
      aria-label="Stroke weight"
      className={cn('inline-flex h-6 items-center justify-between rounded-[5px]', CONTROL, WELL)}
    >
      <button
        type="button"
        aria-label="Thinner"
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        className={button}
      >
        <Minus aria-hidden="true" />
      </button>
      <span aria-live="polite" className="font-medium tabular-nums">
        {value} px
      </span>
      <button
        type="button"
        aria-label="Thicker"
        disabled={value >= 10}
        onClick={() => onChange(value + 1)}
        className={button}
      >
        <Plus aria-hidden="true" />
      </button>
    </div>
  );
}

export function Opacity({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div className={cn('flex items-center gap-2', CONTROL)}>
      <input
        type="range"
        min={0}
        max={100}
        step={10}
        value={value}
        aria-label="Opacity"
        onChange={(event) => onChange(Number(event.target.value))}
        onKeyDown={keepKeys}
        className={cn(
          'h-1 min-w-0 flex-1 cursor-pointer appearance-none rounded-sm [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-[#135dfc] [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#135dfc] [&::-webkit-slider-thumb]:shadow-[0_0_0_3px_#111113]',
          FOCUS,
        )}
        style={{
          background: `linear-gradient(to right, #135dfc ${value}%, rgb(250 250 250 / 0.1) ${value}%)`,
        }}
      />
      <span className="w-8 text-right font-medium tabular-nums">{value}%</span>
    </div>
  );
}

export function Grid<T extends string>({
  columns,
  value,
  options,
  mirrored,
  onPick,
}: {
  columns: number;
  value: T | null;
  options: readonly Option<T>[];
  /** For the start of an arrow, whose heads point the other way. */
  mirrored?: boolean;
  onPick: (value: T) => void;
}) {
  return (
    <div
      className="grid gap-1 p-1"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {options.map((each) => (
        <button
          key={each.value}
          type="button"
          aria-label={each.label}
          aria-pressed={each.value === value}
          title={each.label}
          onClick={() => onPick(each.value)}
          className={cn(
            'grid h-8 cursor-pointer place-items-center rounded-[5px] [&_svg]:size-5',
            WELL_HOVER,
            FOCUS,
            each.value === value && 'bg-neutral-50/10',
            mirrored && each.value !== 'none' && '[&_svg]:-scale-x-100',
          )}
        >
          {each.icon}
        </button>
      ))}
    </div>
  );
}
