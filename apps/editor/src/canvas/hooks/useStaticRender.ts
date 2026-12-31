import { useEffect, useRef, type RefObject } from 'react';
import {
  renderStaticScene,
  type ImageSource,
  type Shape,
  type ShapeOverride,
} from '@canvasflow/canvas-engine';
import type { Camera } from '../../machine/tool-machine.types';
import { canvasSurface, type CanvasSurface, type Context2D } from './canvas-surface';

interface UseStaticRenderOptions {
  width: number;
  height: number;
  shapes: readonly Shape[];
  camera: Camera;
  devicePixelRatio: number;
  /** Shapes the eraser has marked; drawn faded until the stroke commits. */
  pendingErasureIds?: ReadonlySet<string>;
  /** Frames whose name is open for editing: label suppressed, border highlighted. */
  editingFrameIds?: ReadonlySet<string>;
  editingLabelId?: string;
  /** The topic whose words are open in the text overlay. */
  editingTopicId?: string;
  /** The note whose words are open in its overlay: its paper drawn, its words not. */
  editingNoteId?: string;
  editingCell?: { readonly tableId: string; readonly cell: string };
  /** Decoded image bitmaps. */
  images?: ImageSource;
  /**
   * Bumped whenever a decode finishes. The cache is a stable object, so nothing
   * in the dependency list would otherwise change when an image lands — this is
   * what turns "bytes arrived" into a repaint.
   */
  imageRevision?: number;
  /** Goes up when a font arrives, so words drawn in its stand-in are drawn again. */
  fontRevision?: number;
  /** Slides being presented: frames drawn with neither border nor name. */
  bareFrames?: boolean;
  /** Shapes faded and moved for the moment, coming onto a slide. */
  shapeOverrides?: ReadonlyMap<string, ShapeOverride>;
  /**
   * Which board these shapes are being painted on. Required, not optional with
   * a safe-looking default, because every layer that paints a shape has to be
   * given the same answer — a layer left to assume one paints the default
   * stroke as near-black on a near-black ground, and says nothing about it.
   */
  darkMode: boolean;
}

/** What the canvas's pixels show: which board, as seen through which camera. */
interface Painted {
  readonly canvas: HTMLCanvasElement;
  /** Everything but the camera that the picture depends on, compared by identity. */
  readonly inputs: readonly unknown[];
  /**
   * The camera the pixels were painted through. After a pan this is the
   * camera rounded to whole device pixels, which is where the moved pixels
   * landed: never more than half a device pixel from the exact one, and
   * carried from step to step so it never drifts further. The next change to
   * anything else paints the whole board through the exact camera again.
   */
  readonly camera: Camera;
}

/** The pieces of the picture a pan leaves showing nothing yet, in screen pixels. */
export function exposedStrips(
  shiftX: number,
  shiftY: number,
  width: number,
  height: number,
): { x: number; y: number; width: number; height: number }[] {
  const strips = [];
  if (shiftX > 0) strips.push({ x: 0, y: 0, width: shiftX, height });
  if (shiftX < 0) strips.push({ x: width + shiftX, y: 0, width: -shiftX, height });
  // Rows across the part the columns above did not cover.
  const x = Math.max(0, shiftX);
  const w = width - Math.abs(shiftX);
  if (shiftY > 0) strips.push({ x, y: 0, width: w, height: shiftY });
  if (shiftY < 0) strips.push({ x, y: height + shiftY, width: w, height: -shiftY });
  return strips;
}

/**
 * Mount the canvas-engine's static renderer on a canvas element.
 *
 * Paints the whole board whenever what is drawn, the zoom, the size or the
 * look changes. A pan alone changes none of that, so it moves the pixels
 * already painted across by the distance panned and paints only the strips
 * it brings into view: the cost of a step is the strip, not the board, which
 * is what keeps a pan over pages of handwriting smooth.
 */
export function useStaticRender(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  options: UseStaticRenderOptions,
): void {
  const {
    width,
    height,
    shapes,
    camera,
    devicePixelRatio,
    pendingErasureIds,
    editingFrameIds,
    editingLabelId,
    editingTopicId,
    editingNoteId,
    editingCell,
    images,
    imageRevision,
    fontRevision,
    darkMode,
    bareFrames,
    shapeOverrides,
  } = options;

  const painted = useRef<Painted | null>(null);
  const surface = useRef<CanvasSurface | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width === 0 || height === 0) return;

    const inputs = [
      shapes,
      pendingErasureIds,
      editingFrameIds,
      editingLabelId,
      editingTopicId,
      editingNoteId,
      editingCell,
      images,
      imageRevision,
      fontRevision,
      darkMode,
      bareFrames,
      shapeOverrides,
    ];
    const scene = {
      width,
      height,
      shapes,
      pendingErasureIds,
      editingFrameIds,
      editingLabelId,
      editingTopicId,
      editingNoteId,
      editingCell,
      images,
      darkMode,
      bareFrames,
      shapeOverrides,
      cull: true,
    };

    /** The whole board, through the exact camera. */
    const paintAll = (ctx: Context2D) => {
      renderStaticScene(ctx, canvas, { ...scene, camera });
      painted.current = { canvas, inputs, camera };
    };

    // A canvas set up afresh — a new size or pixel ratio — has nothing on it
    // to move, so it is painted whole.
    const { ctx, fresh } = canvasSurface(surface, canvas, width, height, devicePixelRatio);
    const last = painted.current;
    if (fresh || !last || last.canvas !== canvas) {
      paintAll(ctx);
      return;
    }

    const panOnly =
      last.camera.zoom === camera.zoom &&
      last.inputs.length === inputs.length &&
      last.inputs.every((input, i) => input === inputs[i]);
    if (!panOnly) {
      paintAll(ctx);
      return;
    }

    // How far the pixels move, in whole device pixels so they land on pixels.
    const scale = camera.zoom * devicePixelRatio;
    const shiftX = Math.round((last.camera.x - camera.x) * scale);
    const shiftY = Math.round((last.camera.y - camera.y) * scale);
    if (Math.abs(shiftX) >= canvas.width || Math.abs(shiftY) >= canvas.height) {
      paintAll(ctx);
      return;
    }

    if (shiftX !== 0 || shiftY !== 0) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // Copy, so what the moved picture leaves uncovered is cleared rather
      // than left showing what was there.
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(canvas, shiftX, shiftY);
      ctx.restore();

      const moved: Camera = {
        x: last.camera.x - shiftX / scale,
        y: last.camera.y - shiftY / scale,
        zoom: camera.zoom,
      };
      for (const region of exposedStrips(
        shiftX / devicePixelRatio,
        shiftY / devicePixelRatio,
        width,
        height,
      )) {
        renderStaticScene(ctx, canvas, { ...scene, camera: moved, region });
      }
      painted.current = { ...last, inputs, camera: moved };
    }
  }, [
    canvasRef,
    width,
    height,
    shapes,
    camera,
    devicePixelRatio,
    pendingErasureIds,
    editingFrameIds,
    editingLabelId,
    editingTopicId,
    editingNoteId,
    editingCell,
    images,
    imageRevision,
    fontRevision,
    darkMode,
    bareFrames,
    shapeOverrides,
  ]);
}
