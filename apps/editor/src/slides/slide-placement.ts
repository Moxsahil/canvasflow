import {
  fitRectToViewport,
  isFrame,
  newSlideIndex,
  rectsIntersect,
  shapeBounds,
  type Camera,
  type FrameShape,
  type Rect,
  type Shape,
  type SlideIndexUpdate,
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
  return clearOf(
    last
      ? { x: last.x + last.width + SLIDE_GAP, y: last.y, width, height }
      : { x: viewCentre.x - width / 2, y: viewCentre.y - height / 2, width, height },
    shapes,
  );
}

/** `rect`, moved right along its line until nothing on the board is in or beside it. */
function clearOf(from: Rect, shapes: readonly Shape[]): Rect {
  let rect = from;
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

/**
 * A template's slides, moved to where they go on this board: after its last
 * slide and on its line, or with the first of them in the middle of the view
 * on a board with none. The row stays in one piece, clear of everything there.
 * Comes with the keys any unordered slides on the board need first, so the
 * template's come after them.
 */
export function placeTemplate(
  template: readonly Shape[],
  slides: readonly FrameShape[],
  shapes: readonly Shape[],
  viewCentre: { readonly x: number; readonly y: number },
): { readonly shapes: Shape[]; readonly updates: readonly SlideIndexUpdate[] } {
  const frames = template.filter(isFrame);
  const first = frames[0];
  const end = frames[frames.length - 1];
  if (!first || !end) return { shapes: [], updates: [] };
  const last = slides[slides.length - 1];
  const at = clearOf(
    {
      x: last ? last.x + last.width + SLIDE_GAP : viewCentre.x - first.width / 2,
      y: last ? last.y : viewCentre.y - first.height / 2,
      width: end.x + end.width - first.x,
      height: Math.max(...frames.map((frame) => frame.height)),
    },
    shapes,
  );
  const dx = at.x - first.x;
  const dy = at.y - first.y;

  const { updates } = newSlideIndex(slides);
  const keys = new Map(updates.map(({ id, slideIndex }) => [id, slideIndex]));
  const order = slides.map((slide) => ({
    ...slide,
    slideIndex: keys.get(slide.id) ?? slide.slideIndex,
  }));
  return {
    shapes: template.map((shape) => {
      const moved = { ...shape, x: shape.x + dx, y: shape.y + dy };
      if (!isFrame(moved)) return moved;
      const slide = { ...moved, slideIndex: newSlideIndex(order).slideIndex };
      order.push(slide);
      return slide;
    }),
    updates,
  };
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
