'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { hexToHsv, hsvToHex, hsvToRgb, parseHex, rgbToHex, type Hsv } from './board-hsv';
import { FOCUS, SMALL_LABEL, WELL } from './board-look';

const SIZE = 168;
/** Width of the fade at the rim, so the disc's edge isn't jagged. */
const FEATHER = 1.5;
const START: Hsv = { h: 0, s: 0, v: 0.12 };

/** The sliders' own keys stay with them, or the board would move the shape instead. */
export const keepKeys = (event: { key: string; stopPropagation: () => void }) => {
  if (/^(Arrow|Home$|End$|Page)/.test(event.key)) event.stopPropagation();
};

/** A colour as the panel shows it: the colour itself, or a checkerboard for none. */
export function Swatch({ paint, className }: { paint: string | null; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('block shrink-0 shadow-[inset_0_0_0_1px_rgb(128_128_128/0.35)]', className)}
      style={
        paint === null
          ? { background: 'repeating-conic-gradient(#111113 0 25%, #35353a 0 50%) 0 0 / 6px 6px' }
          : { backgroundColor: paint }
      }
    />
  );
}

/** The quick picks, then the wheel, brightness and code for anything else. */
export function ColourPicker({
  value,
  picks,
  paint,
  extra,
  onChange,
  onPicked,
}: {
  value: string | null;
  picks: readonly { readonly value: string | null; readonly label: string }[];
  /** How the board paints a colour, when that differs from the stored one. */
  paint: (colour: string) => string;
  /** Another control that belongs with the colour, under the quick picks. */
  extra?: ReactNode;
  /** `going` while a drag is still choosing. */
  onChange: (colour: string | null, going: boolean) => void;
  /** A quick pick is a whole choice, so it closes the picker. */
  onPicked: () => void;
}) {
  const [hsv, setHsv] = useState<Hsv>(() => (value && hexToHsv(value)) || START);
  const [code, setCode] = useState(value ?? '');

  const apply = (next: Hsv, going: boolean) => {
    setHsv(next);
    const hex = hsvToHex(next);
    setCode(hex);
    onChange(hex, going);
  };
  const applyCode = () => {
    const rgb = parseHex(code);
    if (!rgb) {
      setCode(value ?? '');
      return;
    }
    const hex = rgbToHex(rgb);
    if (hex === value) return;
    setHsv(hexToHsv(hex)!);
    onChange(hex, false);
  };

  return (
    <div className="flex flex-col gap-2 pb-2">
      <div
        className="grid gap-2 px-2 pt-1"
        style={{ gridTemplateColumns: `repeat(${picks.length}, minmax(0, 1fr))` }}
      >
        {picks.map((pick) => (
          <button
            key={pick.label}
            type="button"
            aria-label={pick.label}
            aria-pressed={pick.value === value}
            title={pick.label}
            onClick={() => {
              onChange(pick.value, false);
              onPicked();
            }}
            className={cn(
              'h-6 cursor-pointer rounded-[5px]',
              FOCUS,
              pick.value === value && 'shadow-[0_0_0_2px_#111113,0_0_0_3.5px_#fafafa]',
            )}
          >
            <Swatch
              paint={pick.value === null ? null : paint(pick.value)}
              className="size-full rounded-[5px]"
            />
          </button>
        ))}
      </div>
      {extra}
      <div className="mx-2 my-1 h-px bg-neutral-700" />
      <div className="flex flex-col gap-3 px-2">
        <Wheel value={hsv} onChange={apply} />
        <label className="flex flex-col gap-1.5">
          <span className={cn(SMALL_LABEL, 'p-0')}>Brightness</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(hsv.v * 100)}
            onChange={(event) => apply({ ...hsv, v: Number(event.target.value) / 100 }, true)}
            onPointerUp={() => onChange(hsvToHex(hsv), false)}
            onKeyDown={keepKeys}
            onKeyUp={() => onChange(hsvToHex(hsv), false)}
            className={cn(
              'h-3 w-full cursor-pointer appearance-none rounded-full border border-[rgb(128_128_128/0.35)] [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-transparent [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_rgb(0_0_0/0.4)]',
              FOCUS,
            )}
            style={{
              backgroundImage: `linear-gradient(to right, #000, ${hsvToHex({ ...hsv, v: 1 })})`,
            }}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={cn(SMALL_LABEL, 'p-0')}>Hex code</span>
          <span
            className={cn(
              'flex items-center gap-1 rounded-[5px] px-2 py-1.5 font-mono text-xs',
              WELL,
            )}
          >
            <span aria-hidden="true" className="text-neutral-400">
              #
            </span>
            <input
              value={code.replace(/^#/, '')}
              spellCheck={false}
              onChange={(event) => setCode(event.target.value)}
              onBlur={applyCode}
              onKeyDown={(event) => {
                // Letters typed here are the code's, not the board's tools.
                event.stopPropagation();
                if (event.key === 'Enter') applyCode();
              }}
              className="w-full border-0 bg-transparent p-0 font-mono uppercase outline-none"
            />
          </span>
        </label>
      </div>
    </div>
  );
}

/** Hue around, saturation out from the middle, shaded by the brightness. */
function Wheel({ value, onChange }: { value: Hsv; onChange: (hsv: Hsv, going: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext('2d');
    if (!element || !ctx) return;
    const ratio = window.devicePixelRatio || 1;
    const px = Math.round(SIZE * ratio);
    element.width = px;
    element.height = px;
    const image = ctx.createImageData(px, px);
    const radius = px / 2;
    for (let y = 0; y < px; y++) {
      for (let x = 0; x < px; x++) {
        const dx = x - radius + 0.5;
        const dy = y - radius + 0.5;
        const out = Math.hypot(dx, dy);
        if (out > radius) continue;
        const { r, g, b } = hsvToRgb({
          h: hueAt(dx, dy),
          s: Math.min(out / radius, 1),
          v: value.v,
        });
        const alpha = Math.min(255, Math.round(((radius - out) / (FEATHER * ratio)) * 255));
        image.data.set([r, g, b, alpha], (y * px + x) * 4);
      }
    }
    ctx.putImageData(image, 0, 0);
  }, [value.v]);

  const pick = useCallback(
    (event: { clientX: number; clientY: number }, going: boolean) => {
      const box = canvas.current!.getBoundingClientRect();
      const dx = event.clientX - box.left - box.width / 2;
      const dy = event.clientY - box.top - box.height / 2;
      const s = Math.min(Math.hypot(dx, dy) / (box.width / 2), 1);
      onChange({ h: hueAt(dx, dy), s, v: value.v }, going);
    },
    [onChange, value.v],
  );

  const angle = ((value.h - 90) * Math.PI) / 180;
  const out = (value.s * SIZE) / 2;
  return (
    <div className="relative self-center leading-[0]">
      <canvas
        ref={canvas}
        className="block cursor-crosshair touch-none rounded-full"
        style={{ width: SIZE, height: SIZE }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          pick(event, true);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) pick(event, true);
        }}
        onPointerUp={(event) => pick(event, false)}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -mt-1.5 -ml-1.5 size-3 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.4)]"
        style={{ left: SIZE / 2 + Math.cos(angle) * out, top: SIZE / 2 + Math.sin(angle) * out }}
      />
    </div>
  );
}

/** Red at the top, running clockwise. */
const hueAt = (dx: number, dy: number) => ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360;
