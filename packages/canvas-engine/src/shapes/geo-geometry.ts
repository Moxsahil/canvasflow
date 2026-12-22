import type { Vec2 } from '../geometry/segment.js';
import type { Rect } from '../math.js';
import type { GeoKind, GeoShape } from './shape.js';

/**
 * What every geo outline is: its corners and the room its words have, worked
 * out from the box it is drawn in.
 *
 * Everything that draws, measures or presses on a geo shape asks here, so the
 * outline drawn, the outline an arrow lands on and the outline a click finds
 * can never disagree. Every outline is a closed polygon, which is what lets the
 * rest — rounded corners, the exact outline, hit testing, the bucket — reuse
 * what a diamond already does with its four corners.
 */

/** The corners of an outline, in a box `width` × `height` with its top-left at 0, 0. */
type LocalPoints = (width: number, height: number) => Vec2[];

/** Where the words go, in the same box. */
type LocalTextArea = (width: number, height: number) => Rect;

/**
 * A regular polygon (or a star, given the ratio of its inner corners to its
 * outer ones) stretched to fill the unit square, so drawn in a box of its own
 * proportions — `GEO_SIZES` — it comes out regular.
 */
function unitRegular(corners: number, startDegrees: number, innerRatio?: number): Vec2[] {
  const steps = innerRatio === undefined ? corners : corners * 2;
  const raw: Vec2[] = [];
  for (let i = 0; i < steps; i++) {
    const radius = innerRatio !== undefined && i % 2 === 1 ? innerRatio : 1;
    const angle = ((startDegrees + (360 / steps) * i) * Math.PI) / 180;
    raw.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
  const xs = raw.map(([x]) => x);
  const ys = raw.map(([, y]) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX;
  const spanY = Math.max(...ys) - minY;
  return raw.map(([x, y]) => [(x - minX) / spanX, (y - minY) / spanY] as Vec2);
}

/** A star's inner corners as a share of its outer ones: the regular five-pointed star's. */
const STAR_INNER_RATIO = 0.381966;

const UNIT_PENTAGON = unitRegular(5, -90);
const UNIT_HEXAGON = unitRegular(6, 0);
const UNIT_OCTAGON = unitRegular(8, 22.5);
const UNIT_STAR = unitRegular(5, -90, STAR_INNER_RATIO);

const scaled =
  (unit: readonly Vec2[]): LocalPoints =>
  (width, height) =>
    unit.map(([x, y]) => [x * width, y * height] as Vec2);

/** A text area given as shares of the box. */
const share =
  (x: number, y: number, width: number, height: number): LocalTextArea =>
  (w, h) => ({ x: x * w, y: y * h, width: width * w, height: height * h });

/**
 * How far the slanted sides of a parallelogram or a trapezoid lean in: a
 * quarter of the width, but never so far that a wide, flat one lies down.
 */
function slant(width: number, height: number): number {
  return Math.min(width / 4, height / 2);
}

/** How deep a chevron's point and notch are. */
function chevronDepth(width: number, height: number): number {
  return Math.min(width / 3, height / 2);
}

/** A block arrow pointing right: how long its head is, and how far its shaft is inset. */
function arrowParts(width: number, height: number): { head: number; inset: number } {
  return { head: Math.min(width / 2, height * 0.6), inset: height / 4 };
}

function arrowRightPoints(width: number, height: number): Vec2[] {
  const { head, inset } = arrowParts(width, height);
  return [
    [0, inset],
    [width - head, inset],
    [width - head, 0],
    [width, height / 2],
    [width - head, height],
    [width - head, height - inset],
    [0, height - inset],
  ];
}

function arrowRightTextArea(width: number, height: number): Rect {
  const { head, inset } = arrowParts(width, height);
  // Into the head as far as it is still as tall as the shaft: half way.
  return { x: 0, y: inset, width: width - head / 2, height: height - inset * 2 };
}

/** An arrow pointing up is one pointing right, laid in a box turned on its side. */
function arrowUpPoints(width: number, height: number): Vec2[] {
  return arrowRightPoints(height, width).map(([x, y]) => [y, height - x] as Vec2);
}

function arrowUpTextArea(width: number, height: number): Rect {
  const r = arrowRightTextArea(height, width);
  return { x: r.y, y: height - (r.x + r.width), width: r.height, height: r.width };
}

const mirrorX = (points: Vec2[], width: number): Vec2[] =>
  points.map(([x, y]) => [width - x, y] as Vec2);
const mirrorY = (points: Vec2[], height: number): Vec2[] =>
  points.map(([x, y]) => [x, height - y] as Vec2);
const mirrorRectX = (r: Rect, width: number): Rect => ({ ...r, x: width - (r.x + r.width) });
const mirrorRectY = (r: Rect, height: number): Rect => ({ ...r, y: height - (r.y + r.height) });

interface GeoDefinition {
  readonly points: LocalPoints;
  readonly textArea: LocalTextArea;
  /** The size it is put down at, at 1:1: its own proportions, regular where it can be. */
  readonly size: readonly [number, number];
}

const GEOMETRY: Record<GeoKind, GeoDefinition> = {
  triangle: {
    points: (w, h) => [
      [w / 2, 0],
      [w, h],
      [0, h],
    ],
    // The largest box that stands in it: half its width, its lower half.
    textArea: share(0.25, 0.5, 0.5, 0.5),
    size: [140, 121],
  },
  'right-triangle': {
    points: (w, h) => [
      [0, 0],
      [w, h],
      [0, h],
    ],
    textArea: share(0, 0.5, 0.5, 0.5),
    size: [120, 120],
  },
  pentagon: {
    points: scaled(UNIT_PENTAGON),
    textArea: share(0.2, 0.26, 0.6, 0.74),
    size: [132, 126],
  },
  hexagon: {
    points: scaled(UNIT_HEXAGON),
    textArea: share(0.2, 0.1, 0.6, 0.8),
    size: [140, 121],
  },
  octagon: {
    points: scaled(UNIT_OCTAGON),
    textArea: share(0.15, 0.15, 0.7, 0.7),
    size: [124, 124],
  },
  star: {
    points: scaled(UNIT_STAR),
    // The band between the two side points, as wide as the inner corners below it.
    textArea: share(0.31, 0.385, 0.38, 0.23),
    size: [132, 126],
  },
  parallelogram: {
    points: (w, h) => {
      const s = slant(w, h);
      return [
        [s, 0],
        [w, 0],
        [w - s, h],
        [0, h],
      ];
    },
    textArea: (w, h) => {
      const s = slant(w, h);
      return { x: s, y: 0, width: w - s * 2, height: h };
    },
    size: [160, 88],
  },
  trapezoid: {
    points: (w, h) => {
      const s = slant(w, h);
      return [
        [s, 0],
        [w - s, 0],
        [w, h],
        [0, h],
      ];
    },
    textArea: (w, h) => {
      const s = slant(w, h);
      return { x: s, y: 0, width: w - s * 2, height: h };
    },
    size: [160, 88],
  },
  cross: {
    points: (w, h) => {
      const t = Math.min(w, h) / 3;
      const a = (w - t) / 2;
      const b = (h - t) / 2;
      return [
        [a, 0],
        [w - a, 0],
        [w - a, b],
        [w, b],
        [w, h - b],
        [w - a, h - b],
        [w - a, h],
        [a, h],
        [a, h - b],
        [0, h - b],
        [0, b],
        [a, b],
      ];
    },
    // Along the bar that runs across, which is the way words run.
    textArea: (w, h) => {
      const t = Math.min(w, h) / 3;
      return { x: 0, y: (h - t) / 2, width: w, height: t };
    },
    size: [120, 120],
  },
  chevron: {
    points: (w, h) => {
      const p = chevronDepth(w, h);
      return [
        [0, 0],
        [w - p, 0],
        [w, h / 2],
        [w - p, h],
        [0, h],
        [p, h / 2],
      ];
    },
    textArea: (w, h) => {
      const p = chevronDepth(w, h);
      return { x: p, y: 0, width: w - p * 2, height: h };
    },
    size: [160, 88],
  },
  'arrow-right': {
    points: arrowRightPoints,
    textArea: arrowRightTextArea,
    size: [160, 88],
  },
  'arrow-left': {
    points: (w, h) => mirrorX(arrowRightPoints(w, h), w),
    textArea: (w, h) => mirrorRectX(arrowRightTextArea(w, h), w),
    size: [160, 88],
  },
  'arrow-up': {
    points: arrowUpPoints,
    textArea: arrowUpTextArea,
    size: [88, 160],
  },
  'arrow-down': {
    points: (w, h) => mirrorY(arrowUpPoints(w, h), h),
    textArea: (w, h) => mirrorRectY(arrowUpTextArea(w, h), h),
    size: [88, 160],
  },
};

/** The size a geo shape is put down at by a tap, at 1:1. */
export function geoDefaultSize(geo: GeoKind): readonly [number, number] {
  return GEOMETRY[geo].size;
}

/** The fields the outline is worked out from. */
type GeoFrame = Pick<GeoShape, 'geo' | 'x' | 'y' | 'width' | 'height' | 'flipX' | 'flipY'>;

/** The box itself, the right way out whichever way it was drawn. */
function boxOf(shape: GeoFrame): Rect {
  return {
    x: Math.min(shape.x, shape.x + shape.width),
    y: Math.min(shape.y, shape.y + shape.height),
    width: Math.abs(shape.width),
    height: Math.abs(shape.height),
  };
}

/**
 * The corners of a geo shape's outline in board coordinates, in order around
 * it, before it is turned. Mirrored as the shape is flipped.
 */
export function geoPoints(shape: GeoFrame): Vec2[] {
  const box = boxOf(shape);
  let points = GEOMETRY[shape.geo].points(box.width, box.height);
  if (shape.flipX === true) points = mirrorX(points, box.width);
  if (shape.flipY === true) points = mirrorY(points, box.height);
  return points.map(([x, y]) => [box.x + x, box.y + y] as Vec2);
}

/**
 * The largest upright box inside a geo shape's outline that its words are
 * set in, in board coordinates and before padding — see `shapeTextArea`.
 */
export function geoTextBox(shape: GeoFrame): Rect {
  const box = boxOf(shape);
  let area = GEOMETRY[shape.geo].textArea(box.width, box.height);
  if (shape.flipX === true) area = mirrorRectX(area, box.width);
  if (shape.flipY === true) area = mirrorRectY(area, box.height);
  return {
    x: box.x + area.x,
    y: box.y + area.y,
    width: Math.max(0, area.width),
    height: Math.max(0, area.height),
  };
}

/**
 * An outline as an SVG path in a square `size` across, inset by `pad` — for
 * an icon drawn from the same corners the board draws.
 */
export function geoIconPath(geo: GeoKind, size = 24, pad = 3): string {
  const [w, h] = GEOMETRY[geo].size;
  const room = size - pad * 2;
  const fit = room / Math.max(w, h);
  const width = w * fit;
  const height = h * fit;
  const points = GEOMETRY[geo].points(width, height);
  const dx = (size - width) / 2;
  const dy = (size - height) / 2;
  const round = (value: number) => Math.round(value * 100) / 100;
  return (
    points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${round(x + dx)} ${round(y + dy)}`).join(' ') +
    ' Z'
  );
}
