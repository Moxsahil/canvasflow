import { useEffect, useRef } from 'react';
import {
  advanceFlowClock,
  clearCanvas,
  hopPaces,
  hopPoint,
  landingGlows,
  pacedDistance,
  packetProgress,
  pointAlongFlowPath,
  reversedFlowPath,
  setupCanvas,
  shapeBounds,
  shapeExactOutline,
  shapeScale,
  waveStageAt,
  type FlowPath,
  type FlowWave,
  type HopPace,
  type Shape,
} from '@canvasflow/canvas-engine';
import { useDevicePixelRatio } from '../canvas/hooks/useDevicePixelRatio';
import { useT } from '../i18n';
import type { Camera } from '../machine/tool-machine.types';
import { packetColor, type FlowArrow } from './flow-arrows';
import type { FlowClock, FlowTarget } from './useFlowMode';
import type { LoadStore } from './useLoadTest';

interface FlowLayerProps {
  /** Each round's wave. */
  waveFor: (round: number) => FlowWave;
  arrows: ReadonlyMap<string, FlowArrow>;
  shapesById: ReadonlyMap<string, Shape>;
  clockRef: React.MutableRefObject<FlowClock>;
  playing: boolean;
  speed: number;
  /** What is under the pointer, lit to show a click would act on it. */
  hovered: FlowTarget | null;
  /** Told the round and the step the flow is on whenever it draws. */
  onStage: (round: number, stage: number) => void;
  /** Goes up when a paused flow has to be drawn again. */
  redraw: number;
  /** A load test running with the flow, whose boxes are ringed by how they are coping. */
  load?: LoadStore | null;
  camera: Camera;
  width: number;
  height: number;
  darkMode: boolean;
  /** What a packet with no colour of its own to take is drawn in. */
  accent: string;
  /** The board's ground, which rings each packet so it stands off the line under it. */
  ground: string;
}

/** The ring round a box that is busy, and one that is down, in a load test. */
const BUSY_LIGHT = '#e8590c';
const BUSY_DARK = '#ffa94d';
const DOWN = '#868e96';
/** How wide a box's ring is drawn, on screen. */
const HEALTH_WIDTH = 4;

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
/** How close two packets may be drawn, in world units, before they are one: set off together, not yet parted. */
const ONE_PACKET = 0.75;
/**
 * How much of an arrow a decision turned away from is faded into the ground:
 * enough to read as off the route, not so much that it seems gone.
 */
const FADE = 0.65;
/** How far back from an arrow's end its head reaches, to be faded with it, at scale 1. */
const HEAD_LENGTH = 26;

/**
 * The canvas a flow is drawn on: packets running along the arrows, a glow on
 * each shape as one lands, broken arrows marked where they break, and the
 * arrows a decision turned away from faded. Round after round, each with the
 * route its decisions' answers make.
 *
 * Its own canvas and its own frame loop, as the laser's is: it changes on
 * every frame while the board does not, and going through React would redraw
 * the whole board sixty times a second. Paused, it draws once whenever what it
 * shows changes and otherwise costs nothing.
 */
export function FlowLayer({
  waveFor,
  arrows,
  shapesById,
  clockRef,
  playing,
  speed,
  hovered,
  onStage,
  redraw,
  load,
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

    // What a round's wave asks of the drawing, worked out once a wave: the
    // arrows off its route — none of whose ways is taken — and each packet's
    // pace, so those setting off together travel as one until their arrows part.
    const backPaths = new Map<string, FlowPath>();
    const looks = new Map<FlowWave, { offRoute: string[]; paces: Map<string, HopPace> }>();
    const lookOf = (wave: FlowWave) => {
      let look = looks.get(wave);
      if (look) return look;
      const taken = new Set(wave.hops.filter((hop) => hop.taken).map((hop) => hop.arrowId));
      const offRoute = [...new Set(wave.hops.map((hop) => hop.arrowId))].filter(
        (arrowId) => !taken.has(arrowId),
      );
      const paces = hopPaces(wave, (hop) => {
        const path = arrows.get(hop.arrowId)?.path;
        if (!path || !hop.reversed) return path;
        let back = backPaths.get(hop.arrowId);
        if (!back) {
          back = reversedFlowPath(path);
          backPaths.set(hop.arrowId, back);
        }
        return back;
      });
      look = { offRoute, paces };
      looks.set(wave, look);
      return look;
    };

    const render = (now: number) => {
      frame = null;
      const time = clockRef.current;
      if (playing && last !== null) {
        time.phase = advanceFlowClock(time.phase, now - last, speed);
        // Past the end of a round's wave and its rest, the next round begins.
        for (let ended = waveFor(time.round); time.phase >= ended.period; ) {
          time.phase -= ended.period;
          time.round += 1;
          ended = waveFor(time.round);
        }
      }
      last = now;
      const wave = waveFor(time.round);
      const { offRoute, paces } = lookOf(wave);

      const view = cameraRef.current;
      clearCanvas(ctx, width, height);
      ctx.save();
      ctx.translate(-view.x * view.zoom, -view.y * view.zoom);
      ctx.scale(view.zoom, view.zoom);
      const onePixel = 1 / view.zoom;
      const clock = time.phase;
      onStage(time.round, waveStageAt(wave, clock));

      // Arrows off the route, faded into the ground: line, head and words.
      for (const arrowId of offRoute) {
        const arrow = arrows.get(arrowId);
        if (arrow) fadeArrow(ctx, arrow, ground, onePixel);
      }

      // What is under the pointer, lit: an arrow along its length, a
      // decision round its outline.
      ctx.globalAlpha = 0.25;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 10 * onePixel;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (hovered?.kind === 'arrow') {
        const arrow = arrows.get(hovered.id);
        if (arrow) {
          tracePath(ctx, arrow.path);
          ctx.stroke();
        }
      } else if (hovered?.kind === 'decision' || hovered?.kind === 'box') {
        const shape = shapesById.get(hovered.id);
        if (shape) {
          traceOutline(ctx, shape);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // In a load test, each box ringed by how it is coping: amber when busy,
      // red and beating when overloaded, grey when down. One coping fine is
      // left as it is drawn.
      const loadFrame = load?.get();
      if (loadFrame) {
        const beat = 0.55 + 0.35 * Math.sin(now / 160);
        for (const node of loadFrame.model.nodes.values()) {
          if (!node.shapeId || node.role !== 'component') continue;
          const health = loadFrame.state.nodes.get(node.key)?.health;
          if (!health || health === 'ok') continue;
          const shape = shapesById.get(node.shapeId);
          if (!shape) continue;
          ctx.strokeStyle =
            health === 'busy'
              ? darkMode
                ? BUSY_DARK
                : BUSY_LIGHT
              : health === 'down'
                ? DOWN
                : danger;
          ctx.globalAlpha = health === 'overloaded' ? beat : 0.85;
          ctx.lineWidth = HEALTH_WIDTH * onePixel;
          ctx.lineJoin = 'round';
          traceOutline(ctx, shape);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      // A ring round each shape a packet is landing on, fading as it goes.
      for (const [shapeId, glow] of landingGlows(wave, clock)) {
        const shape = shapesById.get(shapeId);
        // A branch point is where a line forks, not somewhere a request
        // arrives: the packet goes straight on through it.
        if (!shape || shape.kind === 'junction') continue;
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
      const drawn: Array<readonly [number, number]> = [];
      for (const hop of wave.hops) {
        const progress = packetProgress(wave, hop, clock);
        if (progress === null) continue;
        const arrow = arrows.get(hop.arrowId);
        if (!arrow) continue;
        const pace = paces.get(hop.id);
        const along =
          pace && pace.length > 0 ? pacedDistance(pace, progress) / pace.length : progress;
        const [x, y] = hopPoint(arrow.path, hop, along);
        // Still on the stretch it shares with another: the two are one packet.
        if (drawn.some(([dx, dy]) => Math.hypot(dx - x, dy - y) <= ONE_PACKET)) continue;
        drawn.push([x, y]);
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
    waveFor,
    arrows,
    shapesById,
    clockRef,
    playing,
    speed,
    hovered,
    onStage,
    redraw,
    load,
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

/**
 * Lay the ground over an arrow, to fade it: along its line, over each end that
 * has a head, and over the box its words sit in.
 */
function fadeArrow(
  ctx: CanvasRenderingContext2D,
  { shape, path, labelBox }: FlowArrow,
  ground: string,
  onePixel: number,
): void {
  const scale = shapeScale(shape);
  ctx.globalAlpha = FADE;
  ctx.strokeStyle = ground;
  ctx.fillStyle = ground;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = shape.strokeWidth * scale + 6 * onePixel;
  tracePath(ctx, path);
  ctx.stroke();
  // The heads, as a wide stroke over the last stretch at either end that has one.
  const head = path.length > 0 ? Math.min(0.5, (HEAD_LENGTH * scale) / path.length) : 0;
  ctx.lineWidth = HEAD_LENGTH * scale;
  ctx.lineCap = 'butt';
  if (shape.endArrowhead !== 'none') {
    ctx.beginPath();
    const [x0, y0] = pointAlongFlowPath(path, 1 - head);
    const [x1, y1] = pointAlongFlowPath(path, 1);
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  if (shape.startArrowhead !== 'none') {
    ctx.beginPath();
    const [x0, y0] = pointAlongFlowPath(path, head);
    const [x1, y1] = pointAlongFlowPath(path, 0);
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  if (labelBox) ctx.fillRect(labelBox.x, labelBox.y, labelBox.width, labelBox.height);
  ctx.globalAlpha = 1;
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
