/**
 * Shapes that come onto a slide one step at a time while it is presented.
 *
 * A shape carries its own entrance (`appear`): how it comes in, and at which
 * step of its slide. Shapes sharing a step come in together, on one press.
 * The slide is the frame the shape stands in, counting out to the frame that
 * stands in no other; a shape on no slide never appears in steps.
 *
 * Steps are numbered within their slide. What counts while presenting is the
 * order of the numbers, not the numbers themselves, so a shape dragged in
 * from another slide with its old number still has a place; the next change
 * made in the panel numbers the slide 1, 2, 3 again.
 */

import { isFrame, type FrameShape, type Shape } from '../shapes/shape.js';
import { frameChain } from './membership.js';

/** How a shape comes in: fading up where it stands, or sliding in from a side. */
export const APPEAR_EFFECTS = ['fade', 'up', 'down', 'left', 'right'] as const;
export type AppearEffect = (typeof APPEAR_EFFECTS)[number];

export interface ShapeAppear {
  readonly effect: AppearEffect;
  /** Its step on its slide, from 1. */
  readonly step: number;
}

/** A stored entrance, or null when what is stored could not be one. */
export function readAppear(value: unknown): ShapeAppear | null {
  if (typeof value !== 'object' || value === null) return null;
  const { effect, step } = value as { effect?: unknown; step?: unknown };
  if (!APPEAR_EFFECTS.includes(effect as AppearEffect)) return null;
  if (typeof step !== 'number' || !Number.isInteger(step) || step < 1 || step > 9999) return null;
  return { effect: effect as AppearEffect, step };
}

/** The entrance as a property to spread onto a shape, absent when there is none. */
export function appearOf(value: unknown): { appear?: ShapeAppear } {
  const appear = readAppear(value);
  return appear ? { appear } : {};
}

/** The slide a shape is on: the outermost frame it stands in, or null. */
export function slideIdOf(shape: Shape, frames: ReadonlyMap<string, FrameShape>): string | null {
  const chain = frameChain(shape, frames);
  return chain.length > 0 ? chain[chain.length - 1]!.id : null;
}

function framesById(shapes: readonly Shape[]): Map<string, FrameShape> {
  const frames = new Map<string, FrameShape>();
  for (const shape of shapes) if (isFrame(shape)) frames.set(shape.id, shape);
  return frames;
}

/** Every shape on the slide, the frames inside it included, the slide itself not. */
export function shapesOnSlide(slideId: string, shapes: readonly Shape[]): Shape[] {
  const frames = framesById(shapes);
  return shapes.filter((shape) => shape.id !== slideId && slideIdOf(shape, frames) === slideId);
}

/** One shape's entrance on its slide, and which of the slide's steps it comes in at. */
export interface SlideEntrance {
  readonly shape: Shape;
  readonly appear: ShapeAppear;
  /** Where its step falls among the slide's, from 1. */
  readonly rank: number;
}

/**
 * The shapes on a slide that come in by steps, first to last; shapes sharing
 * a step keep board order.
 */
export function slideEntrances(slideId: string, shapes: readonly Shape[]): SlideEntrance[] {
  const animated = shapesOnSlide(slideId, shapes).flatMap((shape) => {
    const appear = readAppear(shape.appear);
    return appear ? [{ shape, appear }] : [];
  });
  const steps = [...new Set(animated.map(({ appear }) => appear.step))].sort((a, b) => a - b);
  return animated
    .map((entry, place) => ({ ...entry, place, rank: steps.indexOf(entry.appear.step) + 1 }))
    .sort((a, b) => a.rank - b.rank || a.place - b.place)
    .map(({ shape, appear, rank }) => ({ shape, appear, rank }));
}

/** How many presses a slide's shapes take to all come in. */
export function slideStepCount(slideId: string, shapes: readonly Shape[]): number {
  const entrances = slideEntrances(slideId, shapes);
  return entrances.length > 0 ? entrances[entrances.length - 1]!.rank : 0;
}

/** One shape's new entrance, or null for none. */
export interface AppearUpdate {
  readonly id: string;
  readonly appear: ShapeAppear | null;
}

/**
 * The writes that leave the slide with the entrances in `next` (by shape id;
 * null for none) and every step numbered 1, 2, 3 in order. Only the shapes
 * whose entrance changes are written.
 */
function settle(
  slideId: string,
  shapes: readonly Shape[],
  next: ReadonlyMap<string, ShapeAppear | null>,
): AppearUpdate[] {
  const onSlide = shapesOnSlide(slideId, shapes);
  const wanted = new Map<string, ShapeAppear | null>();
  for (const shape of onSlide) {
    wanted.set(shape.id, next.has(shape.id) ? next.get(shape.id)! : readAppear(shape.appear));
  }
  const steps = [...new Set([...wanted.values()].flatMap((a) => (a ? [a.step] : [])))].sort(
    (a, b) => a - b,
  );
  const updates: AppearUpdate[] = [];
  for (const shape of onSlide) {
    const want = wanted.get(shape.id) ?? null;
    const final = want ? { effect: want.effect, step: steps.indexOf(want.step) + 1 } : null;
    const now = readAppear(shape.appear);
    const same =
      (final === null && now === null) ||
      (final !== null && now !== null && final.effect === now.effect && final.step === now.step);
    if (!same) updates.push({ id: shape.id, appear: final });
  }
  return updates;
}

/**
 * Give `ids` an entrance, or take theirs away with `none`. Shapes already
 * coming in keep their step; any that weren't join the step of one that was
 * among them, or a new step after the slide's last, so a group picked
 * together comes in together.
 */
export function appearEffectUpdates(
  slideId: string,
  shapes: readonly Shape[],
  ids: readonly string[],
  effect: AppearEffect | 'none',
): AppearUpdate[] {
  const onSlide = new Map(shapesOnSlide(slideId, shapes).map((shape) => [shape.id, shape]));
  const picked = ids.filter((id) => onSlide.has(id));
  if (picked.length === 0) return [];
  const next = new Map<string, ShapeAppear | null>();
  if (effect === 'none') {
    for (const id of picked) next.set(id, null);
    return settle(slideId, shapes, next);
  }
  const existing = picked.flatMap((id) => {
    const appear = readAppear(onSlide.get(id)!.appear);
    return appear ? [appear.step] : [];
  });
  const last = Math.max(0, ...[...onSlide.values()].map((s) => readAppear(s.appear)?.step ?? 0));
  const joining = existing.length > 0 ? Math.min(...existing) : last + 1;
  for (const id of picked) {
    const appear = readAppear(onSlide.get(id)!.appear);
    next.set(id, { effect, step: appear?.step ?? joining });
  }
  return settle(slideId, shapes, next);
}

/**
 * Move one shape a step earlier (-1) or later (1): into the step before or
 * after its own, or, when it shares a step at either end, into a step of its
 * own there.
 */
export function appearMoveUpdates(
  slideId: string,
  shapes: readonly Shape[],
  id: string,
  direction: -1 | 1,
): AppearUpdate[] {
  const entrances = slideEntrances(slideId, shapes);
  const entry = entrances.find((candidate) => candidate.shape.id === id);
  if (!entry) return [];
  const count = entrances[entrances.length - 1]!.rank;
  const alone = entrances.filter((candidate) => candidate.rank === entry.rank).length === 1;
  // Ranks as the steps, so half steps can stand between them.
  let rank: number;
  if (direction < 0) {
    if (entry.rank > 1) rank = entry.rank - 1;
    else if (!alone) rank = 0.5;
    else return [];
  } else {
    if (entry.rank < count) rank = entry.rank + 1;
    else if (!alone) rank = count + 1;
    else return [];
  }
  const next = new Map<string, ShapeAppear | null>();
  for (const candidate of entrances) {
    const step = candidate.shape.id === id ? rank : candidate.rank;
    next.set(candidate.shape.id, { effect: candidate.appear.effect, step: step * 2 });
  }
  return settle(slideId, shapes, next);
}
