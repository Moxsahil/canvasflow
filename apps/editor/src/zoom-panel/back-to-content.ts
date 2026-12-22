import { useCallback, useEffect, useMemo, useState } from 'react';
import { shapeBounds, type Camera, type Shape } from '@canvasflow/canvas-engine';

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * How long every shape must stay off the screen before the way back appears,
 * so a pan or zoom that only passes through empty board does not flash it.
 */
export const BACK_TO_CONTENT_DELAY_MS = 1000;

/** The part of the board the camera shows, in board units. */
export function visibleBoard(camera: Camera, width: number, height: number): Rect {
  return { x: camera.x, y: camera.y, width: width / camera.zoom, height: height / camera.zoom };
}

/**
 * Whether there is content on the board and none of it is on screen. Edges
 * that only touch count as on screen: a shape along the edge is in sight.
 */
export function contentOffScreen(content: readonly Rect[], view: Rect): boolean {
  if (content.length === 0) return false;
  return !content.some(
    (box) =>
      box.x <= view.x + view.width &&
      box.x + box.width >= view.x &&
      box.y <= view.y + view.height &&
      box.y + box.height >= view.y,
  );
}

/**
 * Whether to offer the way back to the board's content: once every shape has
 * been off screen for a moment, and gone the instant one is back in sight or
 * the way back is taken.
 *
 * `held` keeps it away whatever the camera shows — while words are being
 * typed, for one.
 */
export function useBackToContent(
  shapes: readonly Shape[],
  camera: Camera,
  width: number,
  height: number,
  held: boolean,
): { shown: boolean; dismiss: () => void } {
  const content = useMemo(
    () =>
      shapes
        .map((shape) => shapeBounds(shape))
        .filter((box) => [box.x, box.y, box.width, box.height].every(Number.isFinite)),
    [shapes],
  );
  const away =
    !held &&
    width > 0 &&
    height > 0 &&
    contentOffScreen(content, visibleBoard(camera, width, height));

  const [due, setDue] = useState(false);
  // Taken: stays away until the content is in sight again, however long the
  // camera takes to get there.
  const [taken, setTaken] = useState(false);

  useEffect(() => {
    if (!away) {
      setDue(false);
      setTaken(false);
      return;
    }
    const timer = window.setTimeout(() => setDue(true), BACK_TO_CONTENT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [away]);

  const dismiss = useCallback(() => setTaken(true), []);
  return { shown: away && due && !taken, dismiss };
}
