import { useEffect, useRef } from 'react';
import {
  advanceFlowClock,
  clearCanvas,
  hopPoint,
  landingGlows,
  packetProgress,
  pointAlongFlowPath,
  setupCanvas,
  shapeBounds,
  shapeExactOutline,
  type FlowPath,
  type FlowWave,
  type Shape,
} from '@canvasflow/canvas-engine';
import { useDevicePixelRatio } from '../canvas/hooks/useDevicePixelRatio';
import { useT } from '../i18n';
import type { Camera } from '../machine/tool-machine.types';
import { packetColor, type FlowArrow } from './flow-arrows';

interface FlowLayerProps {
  wave: FlowWave;
  arrows: ReadonlyMap<string, FlowArrow>;
  shapesById: ReadonlyMap<string, Shape>;
  clockRef: React.MutableRefObject<number>;
  playing: boolean;
  speed: number;
  /** The arrow under the pointer, lit to show a click would break or repair it. */
  hoveredArrowId: string | null;
  camera: Camera;
  width: number;
  height: number;
  darkMode: boolean;
  /** What a packet with no colour of its own to take is drawn in. */
  accent: string;
  /** The board's ground, which rings each packet so it stands off the line under it. */
  ground: string;
}

/** What a broken arrow is marked in: the theme's danger red, light and dark. */
const DANGER_LIGHT = '#e03131';
const DANGER_DARK = '#f87171';

/** A packet's radius on screen at 100%, and the least and most it is drawn at. */
const PACKET_RADIUS = 5.5;
const PACKET_MIN_RADIUS = 3.5;
const PACKET_MAX_RADIUS = 8;
/** The halo round a packet, as a multiple of its radius. */
const HALO = 2;
/** How wide the ring round a shape a packet lands on is drawn, on screen. */
const GLOW_WIDTH = 5;
/** How wide a broken arrow's mark is drawn over it, on screen. */
const BREAK_WIDTH = 3;
/** The half-size of the cross at the point a broken arrow loses its packet, on screen. */
const BREAK_CROSS = 6;

/**
 * The canvas a flow is drawn on: packets running along the arrows, a glow on
 * each shape as one lands, and broken arrows marked where they break.
 *
 * Its own canvas and its own frame loop, as the laser's is: it changes on
 * every frame while the board does not, and going through React would redraw
 * the whole board sixty times a second. Paused, it draws once whenever what it
 * shows changes and otherwise costs nothing.
 */
export function FlowLayer({
  wave,
  arrows,
  shapesById,
  clockRef,
  playing,
  speed,
  hoveredArrowId,
  camera,
  width,
  height,
  darkMode,
  accent,
  ground,
}: FlowLayerProps) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const devicePixelRatio = useDevicePixelRatio();
  const scheduleRef = useRef<() => void>(() => {});

  // Read through a ref, so a pan or a zoom doesn't restart the loop.
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width === 0 || height === 0) return;
    const ctx = setupCanvas(canvas, {
      width,
      height,
      devicePixelRatio,
    }) as CanvasRenderingContext2D;
    let frame: number | null = null;
    let last: number | null = null;
    const danger = darkMode ? DANGER_DARK : DANGER_LIGHT;

    const render = (now: number) => {
      frame = null;
      if (playing && last !== null) {
        clockRef.current = advanceFlowClock(clockRef.current, now - last, speed);
      }
      last = now;

      const view = cameraRef.current;
      clearCanvas(ctx, width, height);
      ctx.save();
      ctx.translate(-view.x * view.zoom, -view.y * view.zoom);
      ctx.scale(view.zoom, view.zoom);
      const onePixel = 1 / view.zoom;
      const clock = clockRef.current;

      // The arrow under the pointer, lit along its length.
      const hovered = hoveredArrowId ? arrows.get(hoveredArrowId) : undefined;
      if (hovered) {
        ctx.globalAlpha = 0.25;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 10 * onePixel;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        tracePath(ctx, hovered.path);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // A ring round each shape a packet is landing on, fading as it goes.
      for (const [shapeId, glow] of landingGlows(wave, clock)) {
        const shape = shapesById.get(shapeId);
        if (!shape) continue;
        const colour = packetColor(shape, undefined, accent, darkMode);
        traceOutline(ctx, shape);
        ctx.fillStyle = colour;
        ctx.globalAlpha = 0.12 * glow;
        ctx.fill();
        ctx.strokeStyle = colour;
        ctx.globalAlpha = 0.6 * glow;
        ctx.lineWidth = GLOW_WIDTH * onePixel;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Broken arrows: dashed over in red, crossed where their packet is lost.
      const marked = new Set<string>();
      for (const hop of wave.hops) {
        if (!hop.broken || marked.has(hop.arrowId)) continue;
        marked.add(hop.arrowId);
        const arrow = arrows.get(hop.arrowId);
        if (!arrow) continue;
        ctx.strokeStyle = danger;
        ctx.lineWidth = BREAK_WIDTH * onePixel;
        ctx.lineCap = 'round';
        ctx.setLineDash([6 * onePixel, 5 * onePixel]);
        tracePath(ctx, arrow.path);
        ctx.stroke();
        ctx.setLineDash([]);
        const [x, y] = pointAlongFlowPath(arrow.path, 0.5);
        const size = BREAK_CROSS * onePixel;
        ctx.beginPath();
        ctx.moveTo(x - size, y - size);
        ctx.lineTo(x + size, y + size);
        ctx.moveTo(x + size, y - size);
        ctx.lineTo(x - size, y + size);
        ctx.stroke();
      }

      // The packets, each with a soft halo and ringed in the board's ground.
      const radius =
        Math.min(PACKET_MAX_RADIUS, Math.max(PACKET_MIN_RADIUS, PACKET_RADIUS * view.zoom)) *
        onePixel;
      for (const hop of wave.hops) {
        const progress = packetProgress(wave, hop, clock);
        if (progress === null) continue;
        const arrow = arrows.get(hop.arrowId);
        if (!arrow) continue;
        const [x, y] = hopPoint(arrow.path, hop, progress);
        const colour = hop.broken
          ? danger
          : packetColor(
              hop.toShapeId ? shapesById.get(hop.toShapeId) : undefined,
              arrow.shape,
              accent,
              darkMode,
            );
        ctx.fillStyle = colour;
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        ctx.arc(x, y, radius * HALO, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ground;
        ctx.lineWidth = 1.8 * onePixel;
        ctx.stroke();
      }
      ctx.restore();

      if (playing) frame = requestAnimationFrame(render);
    };

    const schedule = () => {
      if (frame === null) frame = requestAnimationFrame(render);
    };
    scheduleRef.current = schedule;
    schedule();

    return () => {
      scheduleRef.current = () => {};
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [
    wave,
    arrows,
    shapesById,
    clockRef,
    playing,
    speed,
    hoveredArrowId,
    width,
    height,
    devicePixelRatio,
    darkMode,
    accent,
    ground,
  ]);

  // Paused, the picture still has to follow the board as it moves.
  useEffect(() => {
    scheduleRef.current();
  }, [camera]);

  return (
    <canvas
      ref={canvasRef}
      className="cf-flow-layer"
      aria-label={t('flow.layer')}
      role="img"
      data-testid="flow-layer"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 'var(--zIndex-wysiwyg)',
      }}
    />
  );
}

function tracePath(ctx: CanvasRenderingContext2D, path: FlowPath): void {
  ctx.beginPath();
  path.points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
}

/** A shape's outline as it is drawn, or its box for a kind without one. */
function traceOutline(ctx: CanvasRenderingContext2D, shape: Shape): void {
  ctx.beginPath();
  const outline = shapeExactOutline(shape);
  if (outline && outline.length > 2) {
    outline.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    return;
  }
  const box = shapeBounds(shape);
  ctx.rect(box.x, box.y, box.width, box.height);
}
