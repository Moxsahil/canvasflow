import {
  frameIndex,
  framesIn,
  isArrow,
  slideIdOf,
  type ArrowBinding,
  type FrameShape,
  type Shape,
} from '@canvasflow/canvas-engine';
import { env } from '@/lib/env';
import { libraryShapesFor, readLibraryShapes } from '../library/library-items';
import { SLIDE_GAP } from './slide-placement';

/** The gateway's limits on a template, checked first so the reason can be said here. */
export const TEMPLATE_NAME_MAX = 80;
const TEMPLATE_MAX_SHAPES = 5000;
const TEMPLATE_MAX_BYTES = 1.5 * 1024 * 1024;

export interface SavedSlides {
  /** The slides in a row from 0, 0, each frame followed by what stands in it. */
  readonly shapes: Shape[];
  /** Images on the slides, which a template cannot hold yet. */
  readonly imagesLeftOut: number;
}

/**
 * What saving these slides as a template keeps: each slide, its notes and
 * what comes in on it, wherever on the board it stands, laid out in one row in
 * the order they are shown.
 *
 * What a library item leaves behind stays behind here too: images, whose
 * bytes belong to this board, what is hidden, and the locks. An arrow from one
 * slide to another is let go at the far end, since the slides have moved apart.
 */
export function templateFromSlides(
  slides: readonly FrameShape[],
  board: readonly Shape[],
): SavedSlides {
  const { shapes: kept, imagesLeftOut } = libraryShapesFor(
    slides.map(({ id }) => id),
    board,
  );
  const frames = frameIndex(framesIn(kept));
  const bySlide = new Map<string, Shape[]>(slides.map(({ id }) => [id, []]));
  const slideOf = new Map<string, string>();
  for (const shape of kept) {
    const slideId = bySlide.has(shape.id) ? shape.id : slideIdOf(shape, frames);
    if (!slideId || !bySlide.has(slideId)) continue;
    slideOf.set(shape.id, slideId);
    if (shape.id !== slideId) bySlide.get(slideId)!.push(shape);
  }

  let left = 0;
  const shapes = slides.flatMap((slide) => {
    const frame = frames.get(slide.id);
    if (!frame) return [];
    const { slideIndex: _order, ...unordered } = frame;
    const dx = left - frame.x;
    left += frame.width + SLIDE_GAP;
    const near = (binding: ArrowBinding | null) =>
      binding && slideOf.get(binding.shapeId) === slide.id ? binding : null;
    return [unordered as FrameShape, ...bySlide.get(slide.id)!].map((shape): Shape => {
      const moved = { ...shape, x: shape.x + dx, y: shape.y - frame.y };
      return isArrow(moved)
        ? { ...moved, startBinding: near(moved.startBinding), endBinding: near(moved.endBinding) }
        : moved;
    });
  });
  return { shapes, imagesLeftOut };
}

/** Whether a template this big would be refused. */
export function tooLargeForTemplate(shapes: readonly Shape[]): boolean {
  return (
    shapes.length > TEMPLATE_MAX_SHAPES ||
    new TextEncoder().encode(JSON.stringify(shapes)).length > TEMPLATE_MAX_BYTES
  );
}

export interface SavedTemplate {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
}

/** The gateway said no, with `status` for why; 0 when it could not be reached. */
export class SavedTemplateError extends Error {
  constructor(readonly status: number) {
    super(`Slide templates: ${status}`);
  }
}

async function request<T>(token: string, path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${env.VITE_API_URL}/slide-templates${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        Authorization: `Bearer ${token}`,
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  } catch {
    throw new SavedTemplateError(0);
  }
  if (!res.ok) throw new SavedTemplateError(res.status);
  return res.status === 204 ? (undefined as T) : ((await res.json()) as { data: T }).data;
}

export const fetchSavedTemplates = (token: string) => request<SavedTemplate[]>(token, '');

let nextId = 0;
/** A template's shapes, rebuilt through the sanitizer a board file goes through. */
export async function fetchTemplateShapes(token: string, id: string): Promise<readonly Shape[]> {
  const { shapes } = await request<{ shapes: unknown[] }>(token, `/${encodeURIComponent(id)}`);
  return readLibraryShapes(shapes, () => `template-${(nextId += 1)}`).shapes;
}

export const saveTemplate = (token: string, name: string, shapes: readonly Shape[]) =>
  request<SavedTemplate>(token, '', 'POST', { name, shapes });

export const renameTemplate = (token: string, id: string, name: string) =>
  request<SavedTemplate>(token, `/${encodeURIComponent(id)}`, 'PATCH', { name });

export async function deleteTemplate(token: string, id: string): Promise<void> {
  try {
    await request<void>(token, `/${encodeURIComponent(id)}`, 'DELETE');
  } catch (err) {
    // Already gone is what was asked for.
    if (!(err instanceof SavedTemplateError && err.status === 404)) throw err;
  }
}
