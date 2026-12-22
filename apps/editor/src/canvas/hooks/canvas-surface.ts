import type { MutableRefObject } from 'react';
import { setupCanvas } from '@canvasflow/canvas-engine';

export type Context2D = ReturnType<typeof setupCanvas>;

/** A canvas as it was last set up, with the context drawn through. */
export interface CanvasSurface {
  readonly canvas: HTMLCanvasElement;
  readonly width: number;
  readonly height: number;
  readonly devicePixelRatio: number;
  readonly ctx: Context2D;
}

/**
 * The canvas's drawing context, ready to paint a frame: scaled to the pixel
 * ratio, nothing else carried over from the last frame.
 *
 * Setting a canvas's size throws its pixels away and makes it a new surface —
 * on a tablet's screen, a new texture several megabytes across — so that is
 * done only when the size or pixel ratio changes, not for every frame of a
 * pan. Otherwise the same context is handed back with its state put back to
 * how setting it up leaves it.
 */
export function canvasSurface(
  kept: MutableRefObject<CanvasSurface | null>,
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  devicePixelRatio: number,
): { ctx: Context2D; fresh: boolean } {
  const last = kept.current;
  if (
    last &&
    last.canvas === canvas &&
    last.width === width &&
    last.height === height &&
    last.devicePixelRatio === devicePixelRatio
  ) {
    const { ctx } = last;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    return { ctx, fresh: false };
  }
  const ctx = setupCanvas(canvas, { width, height, devicePixelRatio });
  kept.current = { canvas, width, height, devicePixelRatio, ctx };
  return { ctx, fresh: true };
}
