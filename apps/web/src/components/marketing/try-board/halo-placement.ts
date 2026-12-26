/** A box in board pixels, from the board's top-left corner. */
export interface ScreenRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Kept clear of the board's left and right edges. */
export const EDGE = 8;
/** The selection's outline and corners, and a gap beyond them. */
const BELOW = 20;
/** The same with the turning dot, which stands over the shape. */
const ABOVE = 38;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, Math.max(min, max)));

/**
 * Where the floating style bar sits: over the selection, or under it where
 * there is no room above, or at the top of the board when there is neither.
 * With nothing on screen to follow it stands above the toolbar, and once
 * dragged somewhere it stays there.
 */
export function haloPlacement(
  anchor: ScreenRect | null,
  bar: Size,
  board: Size,
  /** What the board's top and foot are already taken up by. */
  room: { readonly top: number; readonly bottom: number },
  pin: { readonly x: number; readonly y: number } | null,
): { left: number; top: number; opensUp: boolean } {
  const maxLeft = board.width - bar.width - EDGE;
  const foot = board.height - room.bottom - bar.height;
  const at = (x: number, top: number) => ({
    left: clamp(x, EDGE, maxLeft),
    top,
    // Its menus open towards whichever side has more room.
    opensUp: top > board.height - (top + bar.height),
  });

  if (pin) return at(pin.x, clamp(pin.y, EDGE, foot));

  const seen =
    anchor !== null &&
    anchor.x + anchor.width > 0 &&
    anchor.x < board.width &&
    anchor.y + anchor.height > 0 &&
    anchor.y < board.height;
  if (!seen) return at((board.width - bar.width) / 2, foot);

  const x = anchor.x + anchor.width / 2 - bar.width / 2;
  const above = anchor.y - ABOVE - bar.height;
  if (above >= room.top) return at(x, above);
  const below = anchor.y + anchor.height + BELOW;
  if (below <= foot) return at(x, below);
  return at(x, room.top);
}
