interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}
interface Size {
  readonly width: number;
  readonly height: number;
}

/** Between the tooltip and what it names. */
const GAP = 6;
/** Kept clear of the window's edges. */
const EDGE = 8;
/** Anything wider is a row or a card, whose middle can be far from the pointer. */
const WIDE = 160;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, Math.max(min, max)));

/**
 * Where a tooltip goes: under what it names, or over it when there is no room
 * under. A menu's row has its next choice there instead, so its tooltip goes
 * out to the side.
 */
export function tooltipPlacement(
  target: Box,
  tip: Size,
  view: Size,
  /** Where the pointer is across the window, or null when there is none. */
  pointerX: number | null,
  beside = false,
): { left: number; top: number } {
  const maxLeft = view.width - tip.width - EDGE;
  const maxTop = view.height - tip.height - EDGE;

  if (beside) {
    const top = clamp(target.top + (target.height - tip.height) / 2, EDGE, maxTop);
    const right = target.left + target.width + GAP;
    if (right <= maxLeft) return { left: right, top };
    const left = target.left - GAP - tip.width;
    if (left >= EDGE) return { left, top };
  }

  const middle =
    target.width > WIDE && pointerX !== null ? pointerX : target.left + target.width / 2;
  const under = target.top + target.height + GAP;
  const over = target.top - GAP - tip.height;
  return {
    left: clamp(middle - tip.width / 2, EDGE, maxLeft),
    top: under <= maxTop || over < EDGE ? clamp(under, EDGE, maxTop) : over,
  };
}
