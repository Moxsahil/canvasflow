import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppearEffect, Shape, ShapeOverride } from '@canvasflow/canvas-engine';
import type { TranslationKey } from '../i18n';

/** How long a shape takes to come in. */
export const ENTRANCE_MS = 450;

/** How far a sliding shape travels on its way in, in screen pixels. */
const ENTRANCE_DISTANCE_PX = 48;

/** A shape still to come: not drawn at all. */
export const HIDDEN: ShapeOverride = { opacity: 0, dx: 0, dy: 0 };

/** Where a shape starts from, as a direction it then travels back along. */
const FROM: Readonly<Record<AppearEffect, readonly [number, number]>> = {
  fade: [0, 0],
  // Slides up into place: starts below.
  up: [0, 1],
  down: [0, -1],
  // Slides left into place: starts to the right.
  left: [1, 0],
  right: [-1, 0],
};

/** Quick off the mark, soft on landing. */
function easeOut(t: number): number {
  return 1 - (1 - t) ** 3;
}

/**
 * How a shape on its way in is drawn, `progress` of the way (0 to 1): fading
 * up, and for a slide, the rest of the way still to travel. `zoom` turns the
 * screen distance into board units.
 */
export function entranceOverride(
  effect: AppearEffect,
  progress: number,
  zoom: number,
): ShapeOverride {
  const t = easeOut(Math.max(0, Math.min(1, progress)));
  const [x, y] = FROM[effect];
  const left = ((1 - t) * ENTRANCE_DISTANCE_PX) / Math.max(zoom, 0.01);
  return { opacity: t, dx: x * left, dy: y * left };
}

/** The effects in the order the panel offers them, none first. */
export const EFFECT_CHOICES: ReadonlyArray<AppearEffect | 'none'> = [
  'none',
  'fade',
  'up',
  'down',
  'left',
  'right',
];

export const EFFECT_KEYS: Readonly<Record<AppearEffect | 'none', TranslationKey>> = {
  none: 'animate.none',
  fade: 'animate.fade',
  up: 'animate.up',
  down: 'animate.down',
  left: 'animate.left',
  right: 'animate.right',
};

const KIND_KEYS: Readonly<Record<Shape['kind'], TranslationKey>> = {
  rectangle: 'tools.rectangle',
  ellipse: 'tools.ellipse',
  diamond: 'tools.diamond',
  geo: 'tools.geo',
  arrow: 'tools.arrow',
  junction: 'tools.arrow',
  line: 'tools.line',
  freehand: 'tools.freehand',
  text: 'tools.text',
  image: 'tools.image',
  embed: 'tools.embed',
  bookmark: 'tools.embed',
  frame: 'tools.frame',
  topic: 'tools.mindMap',
  note: 'tools.note',
  table: 'tools.table',
};

/** What to call a shape in a list: its own words if it has any, else what it is. */
export function shapeLabel(shape: Shape, t: (key: TranslationKey) => string): string {
  const words =
    'text' in shape && typeof shape.text === 'string'
      ? shape.text
      : 'label' in shape && typeof shape.label === 'string'
        ? shape.label
        : shape.kind === 'frame'
          ? shape.name
          : '';
  const line = words.trim().split('\n')[0]!.trim();
  return line || t(KIND_KEYS[shape.kind]);
}

/**
 * Shapes shown coming in on the board while slides are put together, once,
 * as an effect is picked for them: the same entrance a presentation plays.
 */
export function useEntrancePreview(zoom: number, reduceMotion: boolean) {
  const [playing, setPlaying] = useState<{
    ids: readonly string[];
    effect: AppearEffect;
    progress: number;
  } | null>(null);
  const frame = useRef(0);

  const play = useCallback(
    (ids: readonly string[], effect: AppearEffect) => {
      cancelAnimationFrame(frame.current);
      if (reduceMotion || ids.length === 0) {
        setPlaying(null);
        return;
      }
      const began = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - began) / ENTRANCE_MS);
        setPlaying(progress < 1 ? { ids, effect, progress } : null);
        if (progress < 1) frame.current = requestAnimationFrame(step);
      };
      setPlaying({ ids, effect, progress: 0 });
      frame.current = requestAnimationFrame(step);
    },
    [reduceMotion],
  );

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const overrides = useMemo(() => {
    if (!playing) return undefined;
    const override = entranceOverride(playing.effect, playing.progress, zoom);
    return new Map(playing.ids.map((id) => [id, override]));
  }, [playing, zoom]);

  return { overrides, play };
}
