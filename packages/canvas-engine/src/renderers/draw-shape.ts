import { drawTextBlock } from './draw-text-block.js';
import type { BlockShape } from '../shapes/text-block.js';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import type { ArrowShape, Shape, TextContainerShape, TextShape } from '../shapes/shape.js';
import { assertNever, fontSizeOf } from '../shapes/shape.js';
import { arrowInkBounds } from '../shapes/arrow.js';
import { arrowLabelLayout, type ArrowLabelLayout } from '../shapes/arrow-label.js';
import { shapeTextColor, shapeTextLayout } from '../shapes/shape-text.js';
import { textListLayout } from '../shapes/text.js';
import { strokeColorFor } from '../shapes/style.js';
import { shapeBox } from '../shapes/bounds.js';
import { rectCentre, shapeAngle } from '../shapes/rotation.js';
import { drawBookmarkShape } from './draw-bookmark.js';
import { drawEmbedShape } from './draw-embed.js';
import { drawImageShape, type ImageSource } from './draw-image.js';
import { drawFrameBody } from './draw-frame.js';
import { drawTopicShape } from './draw-topic.js';
import { drawList } from './draw-list.js';
import { drawNoteShape } from './draw-note.js';
import { drawTableShape } from './draw-table.js';
import {
  generateRectangleDrawable,
  outlineCap,
  generateEllipseDrawable,
  generateDiamondDrawable,
  generateGeoDrawable,
  generateGeoDetailDrawables,
  generateLineDrawable,
  generateArrowDrawable,
  generateFreehandFillDrawable,
  drawShape,
  drawArrowheads,
  drawArrowBendJoins,
  drawFreehandDot,
  drawText,
  freehandDotPoints,
} from '../utils/rough.js';
import { drawFreehandInk } from '../utils/freehand-ink.js';

export const ERASE_PENDING_OPACITY = 20;

/**
 * Clip the arrow's ink to everything outside its label.
 *
 * Even-odd over two rectangles — everything the arrow can paint, and the
 * label's own box, which the rule turns into a hole. The line is generated as
 * one jittered path, so breaking it any other way would mean splitting a path
 * we did not draw.
 */
function clipOutsideLabel(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: ArrowShape,
  box: ArrowLabelLayout['box'],
): void {
  const outer = arrowInkBounds(shape);

  ctx.beginPath();
  ctx.rect(outer.x, outer.y, outer.width, outer.height);
  ctx.rect(box.x, box.y, box.width, box.height);
  ctx.clip('evenodd');
}

/**
 * The shape as the current board should paint it.
 *
 * Returns the shape itself unless the theme actually changes a colour, so the
 * common case allocates nothing: this runs for every shape of every frame.
 */
function withThemedStroke<T extends Shape>(shape: T, darkMode: boolean): T {
  // A note's ink is on its paper rather than on the board, and the paper is
  // pale on either board.
  if (shape.kind === 'note') return shape;
  const strokeColor = strokeColorFor(shape.strokeColor, darkMode);
  return strokeColor === shape.strokeColor ? shape : { ...shape, strokeColor };
}

/**
 * Everything a shape might need beyond its own fields.
 *
 * Every field is optional, so a caller with no images to paint and no theme to
 * honour renders exactly as it did before and does not have to learn about
 * either.
 */
export interface SceneShapeContext {
  /** Decoded bitmaps. Absent means every image paints as a placeholder. */
  readonly images?: ImageSource;
  /**
   * Which board this shape is being painted on. Only the default stroke reads
   * it, to paint as ink rather than as near-black on a near-black ground.
   */
  readonly darkMode?: boolean;
  /**
   * Current zoom. Only frames read it, to hold their border and label at a
   * constant weight on screen; every other shape is drawn in world units.
   */
  readonly zoom?: number;
  /** Frames whose name is open for editing, drawn in the selection colour. */
  readonly editingFrameIds?: ReadonlySet<string>;
  /**
   * The arrow or shape whose words are open in the text overlay, if one is.
   *
   * The glyphs are left to the overlay that owns the caret: drawing them here
   * as well would double them, a pixel out of step. An arrow still has its gap
   * cut to what is being typed — and cut at all, even before the first
   * character — so the caret has somewhere to stand.
   *
   * One id rather than a set: there is a single text overlay.
   */
  readonly editingLabelId?: string;
  /**
   * The topic whose words are open in the text overlay, if one is. Its box is
   * drawn, sized to what is being typed, and its words left to the overlay.
   */
  readonly editingTopicId?: string;
  /** The note whose words are open in the text overlay, if one is — as for a topic. */
  readonly editingNoteId?: string;
  /** The table cell whose words are open for typing, if one is, by `tableCellKey`. */
  readonly editingCell?: { readonly tableId: string; readonly cell: string };
  /**
   * Still being drawn: a pencil stroke's ink ends where the line so far has
   * reached rather than at the pen, so nothing it shows is moved by the next
   * sample. Only the layer for shapes in progress sets it.
   */
  readonly inProgress?: boolean;
  /** Frames drawn as slides are presented: no border, no name. */
  readonly bareFrames?: boolean;
}

/**
 * A shape's own words, over it, in their colour — unless they are open
 * for typing, when the overlay draws them.
 */
function drawShapeText(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: TextContainerShape,
  context: SceneShapeContext,
): void {
  if (shape.id === context.editingLabelId) return;
  const layout = shapeTextLayout(shape);
  if (!layout) return;
  if (layout.list) {
    drawList(ctx, layout.list, {
      left: layout.listLeft,
      top: layout.textTop,
      lineHeight: layout.fontSize * 1.2,
      fontSize: layout.fontSize,
      fontFamily: layout.fontFamily,
      color: shapeTextColor(shape),
    });
    return;
  }
  drawText(ctx, {
    x: layout.x,
    y: layout.textTop,
    text: layout.lines.join('\n'),
    fontSize: layout.fontSize,
    fontFamily: layout.fontFamily,
    textAlign: layout.textAlign,
    strokeColor: shapeTextColor(shape),
  });
}

function drawTextShape(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  shape: TextShape,
): void {
  const placed = textListLayout(shape);
  if (placed) {
    const { list, ...place } = placed;
    drawList(ctx, list, { ...place, fontFamily: shape.fontFamily, color: shape.strokeColor });
  } else {
    drawText(ctx, { ...shape, fontSize: fontSizeOf(shape) });
  }
}

/**
 * Paint one shape. Shared by the static and new-element renderers so a shape
 * in progress looks exactly like the same shape once committed.
 *
 * Opacity multiplies into whatever alpha the caller already set, rather than
 * overwriting it, and is restored afterwards so shapes can't leak state.
 * A shape awaiting erasure is multiplied down again, so it always reads as
 * fainter than it was — never accidentally brighter.
 */
export function drawSceneShape(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  rc: RoughCanvas,
  shape: Shape,
  pendingErasure = false,
  context: SceneShapeContext = {},
): void {
  const previousAlpha = ctx.globalAlpha;
  ctx.globalAlpha =
    previousAlpha * (shape.opacity / 100) * (pendingErasure ? ERASE_PENDING_OPACITY / 100 : 1);

  const painted = withThemedStroke(shape, context.darkMode ?? false);

  // A turned shape is drawn upright, on a board turned about its middle.
  const angle = shapeAngle(painted);
  if (angle !== 0) {
    const centre = rectCentre(shapeBox(painted));
    ctx.save();
    ctx.translate(centre.x, centre.y);
    ctx.rotate(angle);
    ctx.translate(-centre.x, -centre.y);
  }

  switch (painted.kind) {
    case 'rectangle':
      ctx.lineCap = outlineCap(painted) ?? 'butt';
      drawShape(rc, generateRectangleDrawable(rc, painted));
      ctx.lineCap = 'butt';
      drawShapeText(ctx, painted, context);
      break;
    case 'ellipse':
      drawShape(rc, generateEllipseDrawable(rc, painted));
      drawShapeText(ctx, painted, context);
      break;
    case 'diamond':
      ctx.lineCap = outlineCap(painted) ?? 'butt';
      drawShape(rc, generateDiamondDrawable(rc, painted));
      ctx.lineCap = 'butt';
      drawShapeText(ctx, painted, context);
      break;
    case 'geo':
      ctx.lineCap = outlineCap(painted) ?? 'butt';
      drawShape(rc, generateGeoDrawable(rc, painted));
      ctx.lineCap = 'butt';
      for (const detail of generateGeoDetailDrawables(rc, painted)) drawShape(rc, detail);
      drawShapeText(ctx, painted, context);
      break;
    case 'line':
      drawShape(rc, generateLineDrawable(rc, painted));
      break;
    case 'arrow': {
      const beingTyped = painted.id === context.editingLabelId;
      const label = arrowLabelLayout(painted, { caret: beingTyped });
      if (label) {
        ctx.save();
        clipOutsideLabel(ctx, painted, label.box);
      }
      drawShape(rc, generateArrowDrawable(rc, painted));
      drawArrowBendJoins(ctx, painted);
      drawArrowheads(ctx, painted);
      if (label) {
        ctx.restore();
        // While the overlay holds the caret it draws the words too; all this
        // layer owes them is the gap to sit in.
        if (!beingTyped) {
          drawText(ctx, {
            x: label.anchor.x,
            y: label.textTop,
            text: label.lines.join('\n'),
            fontSize: label.fontSize,
            fontFamily: label.fontFamily,
            textAlign: 'center',
            strokeColor: painted.strokeColor,
          });
        }
      }
      break;
    }
    case 'freehand': {
      const dot = freehandDotPoints(painted);
      if (dot) {
        drawFreehandDot(ctx, painted, dot);
        break;
      }
      const fill = generateFreehandFillDrawable(rc, painted);
      if (fill) drawShape(rc, fill);
      drawFreehandInk(ctx, painted, !context.inProgress);
      break;
    }
    case 'text':
      if (painted.block) drawTextBlock(ctx, painted as BlockShape, context.darkMode ?? false);
      else drawTextShape(ctx, painted);
      break;
    case 'image':
      drawImageShape(ctx, painted, context.images);
      break;
    case 'embed':
      drawEmbedShape(ctx, painted, context.darkMode ?? false, context.images);
      break;
    case 'bookmark':
      drawBookmarkShape(ctx, painted, context.images, context.darkMode ?? false);
      break;
    // Body only. The label is chrome sized in screen pixels, so it needs the
    // zoom the scene renderer has and this function does not.
    case 'frame':
      drawFrameBody(ctx, painted, {
        zoom: context.zoom ?? 1,
        highlight: context.editingFrameIds?.has(painted.id),
        bare: context.bareFrames,
      });
      break;
    case 'topic':
      drawTopicShape(
        ctx,
        painted,
        context.darkMode ?? false,
        painted.id !== context.editingTopicId,
      );
      break;
    case 'note':
      drawNoteShape(ctx, painted, painted.id !== context.editingNoteId, context.darkMode ?? false);
      break;
    case 'table':
      drawTableShape(
        ctx,
        painted,
        context.darkMode ?? false,
        context.editingCell?.tableId === painted.id ? context.editingCell.cell : undefined,
      );
      break;
    // A clean dot, never sketched: it is where lines meet, not a drawing.
    case 'junction':
      ctx.fillStyle = painted.strokeColor;
      ctx.beginPath();
      ctx.ellipse(
        painted.x + painted.width / 2,
        painted.y + painted.height / 2,
        painted.width / 2,
        painted.height / 2,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      break;
    default:
      assertNever(painted);
  }

  if (angle !== 0) ctx.restore();
  ctx.globalAlpha = previousAlpha;
}
