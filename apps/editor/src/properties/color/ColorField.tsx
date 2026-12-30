import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { hsvToHex, type Hsv } from './hsv';

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** How far one arrow press moves: saturation across, value up and down. */
const KEY_STEP = 0.02;
const KEY_MOVES: Record<string, readonly [s: number, v: number]> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, KEY_STEP],
  ArrowDown: [0, -KEY_STEP],
};

interface ColorFieldProps {
  label: string;
  value: Hsv;
  /** `transient` is true while adjusting, so callers can defer undo bookkeeping. */
  onChange: (hsv: Hsv, transient: boolean) => void;
}

/**
 * One hue as a rectangle: saturation runs left to right, value bottom to top.
 * The hue itself is supplied by the caller's slider.
 */
export function ColorField({ label, value, onChange }: ColorFieldProps) {
  const draggingRef = useRef(false);

  const pick = (event: PointerEvent<HTMLDivElement>, transient: boolean) => {
    const rect = event.currentTarget.getBoundingClientRect();
    // Clamped, so dragging past an edge keeps tracking along it.
    onChange(
      {
        h: value.h,
        s: clamp((event.clientX - rect.left) / rect.width),
        v: 1 - clamp((event.clientY - rect.top) / rect.height),
      },
      transient,
    );
  };

  return (
    <div
      className="cf-color-field outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus-highlight-color)"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value.s * 100)}
      aria-valuetext={hsvToHex(value)}
      style={{ '--hue': hsvToHex({ h: value.h, s: 1, v: 1 }) } as CSSProperties}
      onPointerDown={(event) => {
        draggingRef.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        pick(event, true);
      }}
      onPointerMove={(event) => {
        if (draggingRef.current) pick(event, true);
      }}
      onPointerUp={(event) => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        // Final, non-transient change closes the undo group.
        pick(event, false);
      }}
      onPointerCancel={() => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        onChange(value, false);
      }}
      onKeyDown={(event: KeyboardEvent) => {
        const move = KEY_MOVES[event.key];
        if (!move) return;
        // Kept from the board, where the arrows nudge the selection.
        event.preventDefault();
        event.stopPropagation();
        onChange({ h: value.h, s: clamp(value.s + move[0]), v: clamp(value.v + move[1]) }, true);
      }}
      onKeyUp={(event) => {
        if (KEY_MOVES[event.key]) onChange(value, false);
      }}
    >
      <span
        className="cf-color-field__marker"
        aria-hidden="true"
        style={{ left: `${value.s * 100}%`, top: `${(1 - value.v) * 100}%` }}
      />
    </div>
  );
}
