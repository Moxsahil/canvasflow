import {
  SELECTION_PAD,
  fitShapeToText,
  hasPointHandles,
  isTextContainer,
  minNoteSize,
  normalizeAngle,
  noteBounds,
  rectCentre,
  rotateHandlePosition,
  rotatePoint,
  shapeAngle,
  shapeBox,
  toShapeFrame,
  type Shape,
} from '@canvasflow/canvas-engine';
import type { Point } from './board-shapes';

/** Clockwise from the top-left corner: 0 to 7, corners even and sides odd. */
type Handle = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** Where each handle stands on the box, as a fraction across and down. */
const AT: Record<Handle, readonly [number, number]> = {
  0: [0, 0],
  1: [0.5, 0],
  2: [1, 0],
  3: [1, 0.5],
  4: [1, 1],
  5: [0.5, 1],
  6: [0, 1],
  7: [0, 0.5],
};

/** What a press on the selected shape takes hold of. */
export type Grip =
  | { readonly kind: 'resize'; readonly handle: Handle }
  | { readonly kind: 'rotate' };

/**
 * The corner, side or turning dot under a point, or null. A side is taken hold
 * of along its whole length, and everything turns with the shape.
 */
export function gripAt(shape: Shape, point: Point, zoom: number, coarse: boolean): Grip | null {
  if (hasPointHandles(shape)) return null;
  const hit = coarse ? 24 : 8;

  const dot = rotateHandlePosition(shape, zoom);
  if (dot && Math.hypot(point.x - dot.x, point.y - dot.y) <= Math.max(hit / 2, 8) / zoom) {
    return { kind: 'rotate' };
  }
  // A stroke has no box of its own to stretch.
  if (shape.kind === 'freehand') return null;

  const { x, y } = toShapeFrame(shape, point);
  const box = shapeBox(shape);
  const pad = SELECTION_PAD / zoom;
  const left = box.x - pad;
  const top = box.y - pad;
  const width = box.width + pad * 2;
  const height = box.height + pad * 2;
  const half = hit / 2 / zoom;
  for (const handle of [0, 2, 4, 6] as const) {
    const [fx, fy] = AT[handle];
    if (Math.abs(x - left - fx * width) <= half && Math.abs(y - top - fy * height) <= half) {
      return { kind: 'resize', handle };
    }
  }
  // Kept to a quarter of the shorter side, so a small shape has a middle left
  // to move it by.
  const band = Math.min(Math.max(half, 7 / zoom), Math.min(width, height) / 4);
  const across = x >= left && x <= left + width;
  const down = y >= top && y <= top + height;
  if (across && Math.abs(y - top) <= band) return { kind: 'resize', handle: 1 };
  if (down && Math.abs(x - left - width) <= band) return { kind: 'resize', handle: 3 };
  if (across && Math.abs(y - top - height) <= band) return { kind: 'resize', handle: 5 };
  if (down && Math.abs(x - left) <= band) return { kind: 'resize', handle: 7 };
  return null;
}

const ROTATE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'><g fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M5.5 13.5A7 7 0 0 1 18.5 13.5' stroke='white' stroke-width='4'/><path d='M5.5 13.5A7 7 0 0 1 18.5 13.5' stroke='black' stroke-width='1.6'/></g><path d='M2.5 12.5h6l-3 5z M15.5 12.5h6l-3 5z' fill='black' stroke='white' stroke-width='1.2' stroke-linejoin='round'/></svg>",
)}") 12 12, grab`;

/** The pointer over a grip, pointing the way it pulls however the shape is turned. */
export function cursorFor(grip: Grip, shape: Shape): string {
  if (grip.kind === 'rotate') return ROTATE_CURSOR;
  // Eighths of a turn from the top-left corner, whose arrow leans down-right.
  const turn = Math.round(shapeAngle(shape) / (Math.PI / 4));
  const arrows = ['nwse-resize', 'ns-resize', 'nesw-resize', 'ew-resize'] as const;
  return arrows[(grip.handle + turn) % 4]!;
}

/** The shape turned to face the pointer: square on when near it, by 15° steps with Shift. */
export function rotated(shape: Shape, point: Point, stepped: boolean): Shape {
  const centre = rectCentre(shapeBox(shape));
  // The dot stands straight above the middle, a quarter turn from where an
  // angle is measured.
  const pointed = Math.atan2(point.y - centre.y, point.x - centre.x) + Math.PI / 2;
  const step = stepped ? Math.PI / 12 : Math.PI / 2;
  const nearest = Math.round(pointed / step) * step;
  const pulled = stepped || Math.abs(pointed - nearest) <= Math.PI / 60;
  return { ...shape, rotation: normalizeAngle(pulled ? nearest : pointed) };
}

/**
 * The shape with a corner or side dragged by `dx`, `dy`. The point opposite
 * stays where it is on the board, however the shape is turned, and words that
 * need more room than they are left are given it.
 */
export function resized(original: Shape, handle: Handle, dx: number, dy: number): Shape {
  const angle = shapeAngle(original);
  const drag = rotatePoint({ x: dx, y: dy }, { x: 0, y: 0 }, -angle);
  const upright = resizedUpright(original, handle, drag.x, drag.y);
  const next = isTextContainer(upright) ? fitShapeToText(upright) : upright;
  if (angle === 0) return next;

  const before = shapeBox(original);
  const [fx, fy] = AT[handle];
  const anchor = {
    x: before.x + (1 - fx) * before.width,
    y: before.y + (1 - fy) * before.height,
  };
  const was = rotatePoint(anchor, rectCentre(before), angle);
  const now = rotatePoint(anchor, rectCentre(shapeBox(next)), angle);
  return { ...next, x: next.x + was.x - now.x, y: next.y + was.y - now.y };
}

function resizedUpright(original: Shape, handle: Handle, dx: number, dy: number): Shape {
  const [fx, fy] = AT[handle];

  if (original.kind === 'text') {
    // Text is as big as its letters, so every handle scales those.
    const box = shapeBox(original);
    if (box.width <= 0 || box.height <= 0) return original;
    const pullX = Math.abs(box.width * (2 * fx - 1) + dx) / box.width;
    const pullY = Math.abs(box.height * (2 * fy - 1) + dy) / box.height;
    const wanted = Math.max(fx === 0.5 ? 0 : pullX, fy === 0.5 ? 0 : pullY);
    const fontSize = Math.min(200, Math.max(8, original.fontSize * wanted));
    const scale = fontSize / original.fontSize;
    // Where its own x stands in the box depends on how it is aligned.
    const anchorX = box.x + (1 - fx) * box.width;
    const anchorY = box.y + (1 - fy) * box.height;
    return {
      ...original,
      fontSize,
      x: anchorX + (original.x - anchorX) * scale,
      y: anchorY + (original.y - anchorY) * scale,
    };
  }

  if (!('width' in original)) return original;
  // A note is resized from the size its words have grown it to.
  const from =
    original.kind === 'note'
      ? { ...original, height: noteBounds(original).height }
      : { x: original.x, y: original.y, width: original.width, height: original.height };
  const smallest = original.kind === 'note' ? minNoteSize(original) : 1;

  const anchorX = fx === 0 ? from.x + from.width : from.x;
  const anchorY = fy === 0 ? from.y + from.height : from.y;
  const dirX = fx === 0 ? -1 : 1;
  const dirY = fy === 0 ? -1 : 1;
  // Measured from the edge that stays. Below zero the box has been pulled
  // through itself, and comes out the other side.
  let width = fx === 0.5 ? from.width : from.width + dirX * dx;
  let height = fy === 0.5 ? from.height : from.height + dirY * dy;

  if (original.kind === 'image' && fx !== 0.5 && fy !== 0.5) {
    // A corner keeps a picture's proportions; a side is free to squash it.
    const ratio = original.naturalHeight / original.naturalWidth || 1;
    if (Math.abs(Math.abs(width) - from.width) >= Math.abs(Math.abs(height) - from.height)) {
      height = signOf(height) * Math.abs(width) * ratio;
    } else {
      width = (signOf(width) * Math.abs(height)) / ratio;
    }
  }
  if (original.kind === 'note') {
    // Paper stops at its smallest rather than turning inside out.
    width = Math.max(smallest, width);
    height = Math.max(smallest, height);
  }
  if (Math.abs(width) < smallest) width = signOf(width) * smallest;
  if (Math.abs(height) < smallest) height = signOf(height) * smallest;

  return {
    ...original,
    x: Math.min(anchorX, anchorX + dirX * width),
    y: Math.min(anchorY, anchorY + dirY * height),
    width: Math.abs(width),
    height: Math.abs(height),
  } as Shape;
}

/** +1 for zero, so a box pulled down to nothing opens again the way it was. */
const signOf = (value: number) => (value < 0 ? -1 : 1);
