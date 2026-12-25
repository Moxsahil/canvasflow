import {
  fitRectToViewport,
  rectsIntersect,
  shapeBounds,
  type Camera,
  type FrameShape,
  type Rect,
  type Shape,
} from '@canvasflow/canvas-engine';

/** A new slide's size when there is no slide yet to match: 16:9. */
export const SLIDE_SIZE = { width: 1600, height: 900 } as const;

/** Room left between one slide and the next, in board units. */
export const SLIDE_GAP = 100;

/** How far to look for a clear spot before taking the last one tried. */
const MAX_STEPS = 200;

/**
 * Where a new slide goes: to the right of the last slide, its size and on its
 * line, so a deck grows as a row. On a board with no slide yet, in the middle
 * of the view.
 *
 * Stepped further right past anything already standing there. A frame laid
 * over a drawing would take in whatever it covers the next time that moved,
 * and a slide that quietly adopted someone's diagram is worse than one a
 * little further along the row.
 */
export function newSlideRect(
  slides: readonly FrameShape[],
  shapes: readonly Shape[],
  viewCentre: { readonly x: number; readonly y: number },
): Rect {
  const last = slides[slides.length - 1];
  const width = last?.width ?? SLIDE_SIZE.width;
  const height = last?.height ?? SLIDE_SIZE.height;
  let rect: Rect = last
    ? { x: last.x + last.width + SLIDE_GAP, y: last.y, width, height }
    : { x: viewCentre.x - width / 2, y: viewCentre.y - height / 2, width, height };

  const taken = shapes.map(shapeBounds);
  for (let step = 0; step < MAX_STEPS; step++) {
    const clearance = {
      x: rect.x - SLIDE_GAP / 2,
      y: rect.y - SLIDE_GAP / 2,
      width: rect.width + SLIDE_GAP,
      height: rect.height + SLIDE_GAP,
    };
    const inTheWay = taken.filter((box) => rectsIntersect(clearance, box));
    if (inTheWay.length === 0) break;
    const past = Math.max(...inTheWay.map((box) => box.x + box.width));
    rect = { ...rect, x: past + SLIDE_GAP };
  }
  return rect;
}

/** Margin kept round a slide shown by the panel, in screen pixels. */
export const SLIDE_VIEW_PADDING = 48;

/**
 * The view that shows a whole slide in the part of the board the slides
 * panel leaves clear: `inset` is what the panel covers along the right edge,
 * or along the bottom on a phone. Never closer than 100%, so a small slide
 * isn't blown up past the size it was drawn at.
 */
export function slideCamera(
  slide: Rect,
  board: { readonly width: number; readonly height: number },
  inset: { readonly right: number; readonly bottom: number },
): Camera {
  const viewport = {
    width: Math.max(1, board.width - inset.right),
    height: Math.max(1, board.height - inset.bottom),
  };
  return fitRectToViewport(slide, viewport, { padding: SLIDE_VIEW_PADDING, maxZoom: 1 });
}
