/**
 * The board's slides: its frames, in the order they are presented.
 *
 * A slide is a frame that stands in no other frame — a frame inside a frame is
 * part of that slide's drawing, not a slide of its own. The order lives on the
 * frames themselves, as a sort key (`slideIndex`) compared as a string, the
 * way layer order lives in `zIndex`: moving one slide between two others gives
 * that one frame a key between theirs and touches nothing else, so two people
 * reordering at once never undo each other's moves.
 *
 * A frame nobody has put in order has no key and follows the ordered ones, in
 * board order. The first time the order is changed, every slide is given a
 * key, so from then on the order says what it is rather than leaning on how
 * the frames happen to be stacked.
 */

import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';
import { isFrame, type FrameShape, type Shape } from '../shapes/shape.js';

/** What a sort key may look like: the fractional-indexing alphabet, bounded. */
const SLIDE_INDEX = /^[0-9A-Za-z]{1,64}$/;

/** A stored slide key, or nothing when what is stored could not be one. */
export function readSlideIndex(value: unknown): string | undefined {
  return typeof value === 'string' && SLIDE_INDEX.test(value) ? value : undefined;
}

/** The key as a property to spread onto a frame, absent when there is none. */
export function slideIndexOf(value: unknown): { slideIndex?: string } {
  const slideIndex = readSlideIndex(value);
  return slideIndex === undefined ? {} : { slideIndex };
}

/** The longest speaker notes a slide keeps; past it, the rest is cut off. */
export const SLIDE_NOTES_MAX = 10_000;

/**
 * A slide's speaker notes as stored, or nothing when there are none: only
 * text is notes, and text that is all blank is none, so clearing the notes
 * leaves the frame as if it never had any.
 */
export function readSlideNotes(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value.length > SLIDE_NOTES_MAX ? value.slice(0, SLIDE_NOTES_MAX) : value;
}

/** The notes as a property to spread onto a frame, absent when there are none. */
export function slideNotesOf(value: unknown): { notes?: string } {
  const notes = readSlideNotes(value);
  return notes === undefined ? {} : { notes };
}

/**
 * Every slide on the board, first to last.
 *
 * Keyed frames by key; two frames sharing one (a slide and its copy) and
 * frames with none keep board order among themselves, so a copy comes right
 * after the slide it was copied from.
 */
export function slidesInOrder(shapes: readonly Shape[]): FrameShape[] {
  const frames = shapes.filter(isFrame);
  const ids = new Set(frames.map((frame) => frame.id));
  // A frame pointing at a frame that is gone stands in nothing.
  return frames
    .map((frame, place) => ({ frame, place }))
    .filter(({ frame }) => frame.frameId == null || !ids.has(frame.frameId))
    .sort((a, b) => {
      const keyA = a.frame.slideIndex;
      const keyB = b.frame.slideIndex;
      if (keyA !== undefined && keyB !== undefined && keyA !== keyB) return keyA < keyB ? -1 : 1;
      if (keyA !== undefined && keyB === undefined) return -1;
      if (keyA === undefined && keyB !== undefined) return 1;
      return a.place - b.place;
    })
    .map(({ frame }) => frame);
}

/** One frame's new place among the slides. */
export interface SlideIndexUpdate {
  readonly id: string;
  readonly slideIndex: string;
}

/**
 * Keys for every slide in the order given, written only where they change.
 * What a move falls back to when the neighbours' keys can't take one between
 * them: a slide with no key yet, two sharing one, or a key from elsewhere that
 * the alphabet allows but the ordering can't split.
 */
function keysFor(order: readonly FrameShape[]): SlideIndexUpdate[] {
  const keys = generateNKeysBetween(null, null, order.length);
  return order.flatMap((frame, i) =>
    frame.slideIndex === keys[i] ? [] : [{ id: frame.id, slideIndex: keys[i]! }],
  );
}

/**
 * The writes that move the slide `id` to position `to` (counted in the order
 * as it is, from 0). Nothing when it is already there or isn't a slide.
 */
export function slideMoveUpdates(
  slides: readonly FrameShape[],
  id: string,
  to: number,
): SlideIndexUpdate[] {
  const from = slides.findIndex((slide) => slide.id === id);
  if (from < 0) return [];
  const order = slides.filter((slide) => slide.id !== id);
  const at = Math.max(0, Math.min(order.length, Math.round(to)));
  order.splice(at, 0, slides[from]!);
  if (order.every((slide, i) => slide === slides[i])) return [];

  const before = order[at - 1];
  const after = order[at + 1];
  const keyed = (slide: FrameShape | undefined) =>
    slide === undefined || slide.slideIndex !== undefined;
  if (keyed(before) && keyed(after)) {
    try {
      const slideIndex = generateKeyBetween(before?.slideIndex ?? null, after?.slideIndex ?? null);
      return [{ id, slideIndex }];
    } catch {
      // Neighbours sharing a key, or keys the ordering can't split.
    }
  }
  return keysFor(order);
}

/**
 * Where a new slide goes: after the last one. Comes with the keys any
 * unordered slides need first, so the new one is last by key and not only by
 * being the newest frame on the board.
 */
export function newSlideIndex(slides: readonly FrameShape[]): {
  readonly slideIndex: string;
  readonly updates: readonly SlideIndexUpdate[];
} {
  const last = slides[slides.length - 1];
  if (slides.every((slide) => slide.slideIndex !== undefined)) {
    try {
      return { slideIndex: generateKeyBetween(last?.slideIndex ?? null, null), updates: [] };
    } catch {
      // A key the ordering can't extend: put every slide in order first.
    }
  }
  const keys = generateNKeysBetween(null, null, slides.length + 1);
  return {
    slideIndex: keys[slides.length]!,
    updates: slides.flatMap((frame, i) =>
      frame.slideIndex === keys[i] ? [] : [{ id: frame.id, slideIndex: keys[i]! }],
    ),
  };
}
