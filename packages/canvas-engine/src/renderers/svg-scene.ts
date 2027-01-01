import { textBlockToSvg } from './draw-text-block.js';
import type { BlockShape } from '../shapes/text-block.js';
import type { Drawable } from 'roughjs/bin/core';
import type { RoughGenerator } from 'roughjs/bin/generator';
import {
  assertNever,
  fontSizeOf,
  isBookmark,
  isEmbed,
  isFrame,
  strokeWidthOf,
  type ArrowShape,
  type FrameShape,
  type ImageShape,
  type Shape,
  type TextContainerShape,
  type TextShape,
} from '../shapes/shape.js';
import type { Rect } from '../math.js';
import { arrowInkBounds } from '../shapes/arrow.js';
import { arrowLabelLayout, type ArrowLabelLayout } from '../shapes/arrow-label.js';
import { textListLayout } from '../shapes/text.js';
import { listToSvg } from './draw-list.js';
import { shapeTextColor, shapeTextLayout } from '../shapes/shape-text.js';
import { FRAME_LABEL_FONT_SIZE, FRAME_LABEL_GAP, frameLabel } from '../shapes/frame.js';
import { readBookmarkUrl } from '../shapes/bookmark.js';
import { resolveEmbed } from '../shapes/embed.js';
import { readLink } from '../shapes/link.js';
import { visibleShapes } from '../shapes/visibility.js';
import { shapeBox } from '../shapes/bounds.js';
import { rectCentre, shapeAngle } from '../shapes/rotation.js';
import { strokeColorFor } from '../shapes/style.js';
import { FRAME_BORDER_WIDTH } from './draw-frame.js';
import { bookmarkToSvg } from './draw-bookmark.js';
import { noteToSvg } from './draw-note.js';
import { tableToSvg } from './draw-table.js';
import { mindMapBranchesToSvg, mindMapFoldBadgesToSvg, topicToSvg } from './draw-topic.js';
import { embedToSvg } from './draw-embed.js';
import { frameChain } from '../frames/membership.js';
import { FRAME_LABEL_FONT_FAMILY } from '../frames/frame-geometry.js';
import {
  arrowheadMarks,
  arrowBendJoins,
  createRoughGenerator,
  freehandDotPoints,
  generateArrowDrawable,
  generateDiamondDrawable,
  generateGeoDrawable,
  generateGeoDetailDrawables,
  generateEllipseDrawable,
  generateFreehandFillDrawable,
  generateLineDrawable,
  generateRectangleDrawable,
  outlineCap,
  strokeDashArray,
} from '../utils/rough.js';
import { freehandInkToSvg } from '../utils/freehand-ink.js';
import { exportRegion, type ExportSceneOptions } from '../export/export-scene.js';

/**
 * Element id for one frame's clip path.
 *
 * Prefixed because these ids share a namespace with the whole page once the
 * SVG is inlined into a document, and a bare shape id is short enough to
 * collide with something already there.
 */
function frameClipId(frameId: string): string {
  return `cf-frame-clip-${frameId}`;
}

/** Prepended when writing a file, so older software parses the SVG. */
export const SVG_DOCUMENT_PREAMBLE = '<?xml version="1.0" encoding="UTF-8"?>\n';

/**
 * Render shapes as an SVG document, as a string.
 *
 * Built from rough's `toPaths` rather than its DOM-based SVG API, which keeps
 * the whole renderer free of `document` — it runs in a worker or a test with no
 * DOM at all, and there is no second geometry implementation to keep in step:
 * every shape comes from the same drawable generators the canvas renderer uses,
 * so an exported SVG and an exported PNG are the same drawing.
 *
 * Scale behaves differently here than on canvas, and correctly so: the viewBox
 * stays in world units and only the declared width/height grow, because SVG is
 * resolution-independent — a 3× SVG is the same vectors at a larger natural
 * size, not more pixels.
 */
export function renderSceneToSvgString(
  allShapes: readonly Shape[],
  options: ExportSceneOptions = {},
): string {
  const { scale = 1, backgroundColor } = options;
  // A hidden shape stays out of the file as it stays off the board.
  const shapes = visibleShapes(allShapes);

  const region = exportRegion(shapes, options);
  const viewWidth = region.width;
  const viewHeight = region.height;
  const generator = createRoughGenerator();

  const frames = new Map(shapes.filter(isFrame).map((frame) => [frame.id, frame]));

  // One clip path per frame, referenced by each of its members. The canvas
  // renderer crops members at the frame's edge, and an export that didn't
  // would show content the board never did.
  const defs =
    frames.size === 0
      ? ''
      : `<defs>\n${[...frames.values()]
          .map(
            (frame) =>
              `<clipPath id="${frameClipId(frame.id)}"><rect x="${num(frame.x)}" y="${num(
                frame.y,
              )}" width="${num(frame.width)}" height="${num(frame.height)}"/></clipPath>`,
          )
          .join('\n')}\n</defs>\n`;

  const body = shapes
    .map((shape) => {
      const drawn = shapeToSvg(
        generator,
        // The same swap the canvas makes, so a dark SVG and a dark PNG of one
        // board come out as the same picture.
        // A note keeps its ink, which is on its paper rather than on the board.
        shape.kind === 'note'
          ? shape
          : { ...shape, strokeColor: strokeColorFor(shape.strokeColor, options.darkMode ?? false) },
        options.imageDataUrls,
        options.darkMode ?? false,
      );
      // A linked shape stays a link in the file, the one format that can carry
      // one. Inside the frame clips, so only the part the board shows is live.
      // An embed or a link card with no link of its own links to the page it
      // stands for, which is what a card in a file can still offer.
      const link =
        readLink(shape.link) ??
        (isEmbed(shape) && resolveEmbed(shape.url) ? shape.url : null) ??
        (isBookmark(shape) ? readBookmarkUrl(shape.url) : null);
      const svg =
        link === null
          ? drawn
          : `<a href="${escapeXml(link)}" target="_blank" rel="noopener noreferrer">${drawn}</a>`;
      if (!shape.frameId) return svg;

      // One group per frame in the chain, nested. A clip path does not
      // intersect with another the way successive canvas clips do, so the
      // composition has to be expressed in the tree: outermost frame first,
      // so the shape ends up inside all of them.
      return frameChain(shape, frames)
        .reverse()
        .reduce(
          (inner, frame) => `<g clip-path="url(#${frameClipId(frame.id)})">${inner}</g>`,
          svg,
        );
    })
    .join('\n');

  // Under every shape, as on the board.
  const branches = mindMapBranchesToSvg(shapes, options.darkMode ?? false);
  const branchesBlock = branches ? `${branches}\n` : '';
  const badges = mindMapFoldBadgesToSvg(allShapes, options.darkMode ?? false);
  const badgesBlock = badges ? `\n${badges}` : '';

  const background = backgroundColor
    ? `<rect x="0" y="0" width="${num(viewWidth)}" height="${num(viewHeight)}" fill="${escapeXml(
        backgroundColor,
      )}"/>\n`
    : '';

  // The translate places the region's top-left at the origin — the same
  // synthesised camera the canvas export uses.
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${num(viewWidth * scale)}" ` +
    `height="${num(viewHeight * scale)}" viewBox="0 0 ${num(viewWidth)} ${num(viewHeight)}">\n` +
    // Outside the translate, and correct there: a clip path resolves in the
    // user space of whatever references it, which is a group inside that
    // translate, so its rect is read in the same world coordinates the shapes
    // are written in.
    defs +
    background +
    `<g transform="translate(${num(-region.x)} ${num(-region.y)})">\n` +
    branchesBlock +
    body +
    badgesBlock +
    `\n</g>\n</svg>`
  );
}

/** Trims float noise out of the markup without moving anything visibly. */
function num(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Rough emits fill paths and stroke paths; each needs the other switched off. */
function drawableToSvg(
  generator: RoughGenerator,
  drawable: Drawable,
  cap: CanvasLineCap | null = null,
): string {
  const dash = drawable.options.strokeLineDash;
  const dashAttr = dash && dash.length > 0 ? ` stroke-dasharray="${dash.map(num).join(' ')}"` : '';
  const capAttr = cap ? ` stroke-linecap="${cap}"` : '';

  return generator
    .toPaths(drawable)
    .map((path) => {
      const isFill = Boolean(path.fill) && path.fill !== 'none';
      const fill = isFill ? escapeXml(path.fill!) : 'none';
      const stroke = path.stroke && path.stroke !== 'none' ? escapeXml(path.stroke) : 'none';
      const width = path.strokeWidth ? ` stroke-width="${num(path.strokeWidth)}"` : '';
      // Dashes belong to outlines only — a hatch fill is already discrete.
      return `<path d="${path.d}" fill="${fill}" stroke="${stroke}"${width}${capAttr}${
        isFill ? '' : dashAttr
      }/>`;
    })
    .join('');
}

function pointsToPath(points: ReadonlyArray<readonly [number, number]>, close: boolean): string {
  const [first, ...rest] = points;
  if (!first) return '';
  const segments = rest.map(([x, y]) => `L ${num(x)} ${num(y)}`).join(' ');
  return `M ${num(first[0])} ${num(first[1])} ${segments}${close ? ' Z' : ''}`;
}

/** A rectangle as a closed subpath, for composing an even-odd clip. */
function rectPath(r: Rect): string {
  return `M${num(r.x)} ${num(r.y)}H${num(r.x + r.width)}V${num(r.y + r.height)}H${num(r.x)}Z`;
}

function arrowLabelToSvg(shape: ArrowShape, label: ArrowLabelLayout): string {
  const lineHeight = label.fontSize * 1.2;

  return label.lines
    .map(
      (line, index) =>
        `<text x="${num(label.anchor.x)}" y="${num(label.textTop + index * lineHeight)}" ` +
        `font-family="${escapeXml(label.fontFamily)}" font-size="${num(label.fontSize)}px" ` +
        `fill="${escapeXml(shape.strokeColor)}" text-anchor="middle" ` +
        `dominant-baseline="text-before-edge" style="white-space: pre;">${escapeXml(line)}</text>`,
    )
    .join('');
}

/** A shape's own words, laid out exactly as the canvas lays them out. */
function shapeTextToSvg(shape: TextContainerShape): string {
  const layout = shapeTextLayout(shape);
  if (!layout) return '';
  if (layout.list) {
    return listToSvg(layout.list, {
      left: layout.listLeft,
      top: layout.textTop,
      lineHeight: layout.fontSize * 1.2,
      fontSize: layout.fontSize,
      fontFamily: layout.fontFamily,
      color: shapeTextColor(shape),
    });
  }
  const lineHeight = layout.fontSize * 1.2;
  const anchor =
    layout.textAlign === 'center' ? 'middle' : layout.textAlign === 'right' ? 'end' : 'start';

  return layout.lines
    .map(
      (line, index) =>
        `<text x="${num(layout.x)}" y="${num(layout.textTop + index * lineHeight)}" ` +
        `font-family="${escapeXml(layout.fontFamily)}" font-size="${num(layout.fontSize)}px" ` +
        `fill="${escapeXml(shapeTextColor(shape))}" text-anchor="${anchor}" ` +
        `dominant-baseline="text-before-edge" style="white-space: pre;">${escapeXml(line)}</text>`,
    )
    .join('');
}

function textToSvg(shape: TextShape): string {
  const placed = textListLayout(shape);
  if (placed) {
    const { list, ...place } = placed;
    return listToSvg(list, { ...place, fontFamily: shape.fontFamily, color: shape.strokeColor });
  }
  const lines = shape.text.split('\n');
  const fontSize = fontSizeOf(shape);
  const lineHeight = fontSize * 1.2;
  const anchor =
    shape.textAlign === 'center' ? 'middle' : shape.textAlign === 'right' ? 'end' : 'start';

  return lines
    .map((line, index) => {
      const y = shape.y + index * lineHeight;
      return (
        `<text x="${num(shape.x)}" y="${num(y)}" font-family="${escapeXml(shape.fontFamily)}" ` +
        `font-size="${num(fontSize)}px" fill="${escapeXml(shape.strokeColor)}" ` +
        `text-anchor="${anchor}" dominant-baseline="text-before-edge" ` +
        `style="white-space: pre;">${escapeXml(line)}</text>`
      );
    })
    .join('');
}

/**
 * An image as an `<image>` element carrying its own bytes.
 *
 * The payload has to be inlined: an SVG that points at our API would render as
 * a broken box for anyone who opens the file without a session, which is most
 * of the point of exporting one. A file whose bytes the caller could not
 * resolve becomes an empty outline rather than nothing at all, so the export
 * still shows where the image sat.
 */
function imageToSvg(shape: ImageShape, dataUrl: string | undefined): string {
  const box =
    `x="${num(shape.x)}" y="${num(shape.y)}" ` +
    `width="${num(shape.width)}" height="${num(shape.height)}"`;

  if (!dataUrl) {
    return `<rect ${box} fill="none" stroke="#c6c6cf" stroke-width="1"/>`;
  }

  // preserveAspectRatio="none" so the export matches the canvas, which stretches
  // the bitmap to whatever box the user dragged it to.
  let transform = '';
  if (shape.flipX === true || shape.flipY === true) {
    const cx = shape.x + shape.width / 2;
    const cy = shape.y + shape.height / 2;
    transform =
      ` transform="translate(${num(cx)} ${num(cy)}) ` +
      `scale(${shape.flipX === true ? -1 : 1} ${shape.flipY === true ? -1 : 1}) ` +
      `translate(${num(-cx)} ${num(-cy)})"`;
  }
  return `<image ${box}${transform} preserveAspectRatio="none" href="${escapeXml(dataUrl)}"/>`;
}

/**
 * A frame's border and name.
 *
 * The label is placed in world units at the size the canvas renderer gives it
 * at 1:1, which is the only scale an export has — there is no camera here to
 * hold it at a constant size against.
 */
function frameToSvg(shape: FrameShape): string {
  const dash = strokeDashArray(shape.strokeStyle, shape.strokeWidth);
  const dashAttr = dash ? ` stroke-dasharray="${dash.map(num).join(' ')}"` : '';

  const body =
    `<rect x="${num(shape.x)}" y="${num(shape.y)}" width="${num(shape.width)}" ` +
    `height="${num(shape.height)}" fill="${
      shape.fillColor ? escapeXml(shape.fillColor) : 'none'
    }" stroke="${escapeXml(shape.strokeColor)}" ` +
    // The same weight the canvas gives it at 1:1, which is the only scale an
    // export has — a frame's border is chrome and does not thicken with the
    // shape's own stroke width.
    `stroke-width="${num(FRAME_BORDER_WIDTH)}"${dashAttr}/>`;

  const label =
    `<text x="${num(shape.x)}" y="${num(shape.y - FRAME_LABEL_GAP)}" ` +
    `font-family="${escapeXml(FRAME_LABEL_FONT_FAMILY)}" ` +
    `font-size="${num(FRAME_LABEL_FONT_SIZE)}" fill="${escapeXml(shape.strokeColor)}">` +
    `${escapeXml(frameLabel(shape))}</text>`;

  return body + label;
}

function shapeToSvg(
  generator: RoughGenerator,
  shape: Shape,
  imageDataUrls: ReadonlyMap<string, string> | undefined,
  darkMode: boolean,
): string {
  const source = { generator };
  let content = '';

  switch (shape.kind) {
    case 'rectangle':
      content = drawableToSvg(
        generator,
        generateRectangleDrawable(source, shape),
        outlineCap(shape),
      );
      content += shapeTextToSvg(shape);
      break;
    case 'ellipse':
      content = drawableToSvg(generator, generateEllipseDrawable(source, shape));
      content += shapeTextToSvg(shape);
      break;
    case 'diamond':
      content = drawableToSvg(generator, generateDiamondDrawable(source, shape), outlineCap(shape));
      content += shapeTextToSvg(shape);
      break;
    case 'geo':
      content = drawableToSvg(generator, generateGeoDrawable(source, shape), outlineCap(shape));
      for (const detail of generateGeoDetailDrawables(source, shape)) {
        content += drawableToSvg(generator, detail);
      }
      content += shapeTextToSvg(shape);
      break;
    case 'line':
      content = drawableToSvg(generator, generateLineDrawable(source, shape));
      break;
    case 'arrow': {
      content = drawableToSvg(generator, generateArrowDrawable(source, shape));
      // The corners of the line filled, as the canvas fills them.
      for (const join of arrowBendJoins(shape)) {
        const half = join.size / 2;
        content +=
          join.kind === 'square'
            ? `<rect x="${num(join.x - half)}" y="${num(join.y - half)}" width="${num(join.size)}" ` +
              `height="${num(join.size)}" fill="${escapeXml(shape.strokeColor)}"/>`
            : `<circle cx="${num(join.x)}" cy="${num(join.y)}" r="${num(half)}" ` +
              `fill="${escapeXml(shape.strokeColor)}"/>`;
      }
      for (const mark of arrowheadMarks(shape)) {
        // Solid markers even on a dashed arrow, matching the canvas renderer.
        const common = `stroke="${escapeXml(shape.strokeColor)}" stroke-width="${num(
          strokeWidthOf(shape),
        )}" stroke-linejoin="round" stroke-linecap="round"`;
        if (mark.kind === 'circle') {
          content +=
            `<circle cx="${num(mark.cx)}" cy="${num(mark.cy)}" r="${num(mark.radius)}" ` +
            (mark.filled
              ? `fill="${escapeXml(shape.strokeColor)}" stroke="none"/>`
              : `fill="none" ${common}/>`);
          continue;
        }
        const d = pointsToPath(mark.points, mark.kind === 'closed');
        // A solid head is stroked as well as filled, as the canvas draws it, so
        // it covers the end of the line under its tip.
        content +=
          mark.kind === 'closed' && mark.filled
            ? `<path d="${d}" fill="${escapeXml(shape.strokeColor)}" ${common}/>`
            : `<path d="${d}" fill="none" ${common}/>`;
      }

      const label = arrowLabelLayout(shape);
      if (label) {
        // The clip path is emitted beside its only user rather than in the
        // document's `<defs>`, where the frame clips live: those are shared by
        // every member of a frame, this one is referenced once and reads
        // better next to the group it cuts.
        const clipId = `arrow-label-${shape.id}`;
        content =
          `<clipPath id="${escapeXml(clipId)}">` +
          `<path clip-rule="evenodd" d="${rectPath(arrowInkBounds(shape))} ${rectPath(
            label.box,
          )}"/></clipPath>` +
          `<g clip-path="url(#${escapeXml(clipId)})">${content}</g>` +
          arrowLabelToSvg(shape, label);
      }
      break;
    }
    case 'freehand': {
      // Round ink the width of the line, as the board draws it.
      const dot = freehandDotPoints(shape);
      if (dot) {
        const radius = num(strokeWidthOf(shape) / 2);
        content += `<g fill="${escapeXml(shape.strokeColor)}">`;
        for (const [x, y] of dot) {
          content += `<circle cx="${num(x)}" cy="${num(y)}" r="${radius}"/>`;
        }
        content += '</g>';
        break;
      }
      const fill = generateFreehandFillDrawable(source, shape);
      if (fill) content += drawableToSvg(generator, fill);

      content += freehandInkToSvg(shape, escapeXml(shape.strokeColor));
      break;
    }
    case 'text':
      content = shape.block
        ? textBlockToSvg(shape as BlockShape, num, escapeXml, darkMode)
        : textToSvg(shape);
      break;
    case 'image':
      content = imageToSvg(shape, imageDataUrls?.get(shape.fileId));
      break;
    case 'embed':
      content = embedToSvg(shape, darkMode, imageDataUrls);
      break;
    case 'bookmark':
      content = bookmarkToSvg(shape, imageDataUrls, darkMode);
      break;
    case 'frame':
      content = frameToSvg(shape);
      break;
    case 'topic':
      content = topicToSvg(shape, darkMode);
      break;
    case 'note':
      content = noteToSvg(shape, darkMode);
      break;
    case 'table':
      content = tableToSvg(shape, darkMode);
      break;
    case 'junction':
      content = `<ellipse cx="${num(shape.x + shape.width / 2)}" cy="${num(shape.y + shape.height / 2)}" rx="${num(shape.width / 2)}" ry="${num(shape.height / 2)}" fill="${escapeXml(shape.strokeColor)}"/>`;
      break;
    default:
      assertNever(shape);
  }

  // Opacity as a group attribute is the SVG equivalent of the canvas
  // renderer's globalAlpha: it applies to the composed shape, so a hatched
  // fill and its outline don't show through each other.
  // Turned about its middle, as the canvas turns it; SVG turns in degrees.
  const angle = shapeAngle(shape);
  let attributes = '';
  if (angle !== 0) {
    const centre = rectCentre(shapeBox(shape));
    attributes += ` transform="rotate(${num((angle * 180) / Math.PI)} ${num(centre.x)} ${num(centre.y)})"`;
  }
  if (shape.opacity < 100) attributes += ` opacity="${num(shape.opacity / 100)}"`;
  return `<g${attributes}>${content}</g>`;
}
