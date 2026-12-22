import type { Vec2 } from '../geometry/segment.js';
import type { Rect } from '../math.js';
import { polygonCornerCut } from './corners.js';
import {
  ellipseArc,
  hasStraightCorners,
  mapPath,
  pathData,
  pathExtent,
  polygonPath,
  polylinePath,
  roundStraightCorners,
  samplePath,
  type GeoPath,
  type PathPiece,
} from './geo-paths.js';
import type { GeoKind, GeoShape } from './shape.js';

/**
 * What every geo outline is: its corners or curves, the lines drawn inside
 * it, and the room its words have, worked out from the box it is drawn in.
 *
 * Everything that draws, measures or presses on a geo shape asks here, so the
 * outline drawn, the outline an arrow lands on and the outline a click finds
 * can never disagree.
 *
 * Most outlines are polygons, which is what lets the rest — rounded corners,
 * the exact outline, hit testing, the bucket — reuse what a diamond already
 * does with its four corners. The ones with curves in them — a cylinder, a
 * cloud — are drawn along their curves and measured along close-set points on
 * them; see `geo-paths.ts`.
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

/** A closed outline, or the lines inside one, in a box `width` × `height` at 0, 0. */
type LocalPath = (width: number, height: number) => GeoPath;

interface GeoDefinition {
  /** The corners, for an outline of straight sides. */
  readonly points?: LocalPoints;
  /** The outline as straight runs and curves, for one with curves in it. */
  readonly curve?: LocalPath;
  /**
   * Lines drawn inside the outline and not part of it, which is what makes a
   * cylinder or a cube read as solid: the near edge of its lid, its edges.
   */
  readonly details?: (width: number, height: number) => GeoPath[];
  readonly textArea: LocalTextArea;
  /** The size it is put down at, at 1:1: its own proportions, regular where it can be. */
  readonly size: readonly [number, number];
}

// --- Outlines with curves ---

/**
 * How deep a cylinder's lid is: an ellipse as wide as the cylinder, never so
 * deep that a short one is all lid.
 */
function lidDepth(width: number, height: number): number {
  return Math.min(height * 0.12, width * 0.25);
}

function cylinderOutline(w: number, h: number): GeoPath {
  const ry = lidDepth(w, h);
  return {
    start: [0, ry],
    pieces: [
      // Over the top of the lid, left to right.
      ...ellipseArc(w / 2, ry, w / 2, ry, Math.PI, Math.PI * 2),
      { kind: 'line', to: [w, h - ry] },
      // Round the bottom, right to left.
      ...ellipseArc(w / 2, h - ry, w / 2, ry, 0, Math.PI),
      { kind: 'line', to: [0, ry] },
    ],
  };
}

/** The near half of a cylinder's lid, which the outline leaves out. */
function cylinderLid(w: number, h: number): GeoPath {
  const ry = lidDepth(w, h);
  return { start: [w, ry], pieces: ellipseArc(w / 2, ry, w / 2, ry, 0, Math.PI) };
}

/** How far a cube's top and side recede: a quarter of its shorter side. */
function cubeDepth(width: number, height: number): number {
  return Math.min(width, height) / 4;
}

/** How high a document's wavy foot rises and falls. */
function waveDepth(width: number, height: number): number {
  return Math.min(height * 0.1, width * 0.1);
}

/**
 * A sheet with a wavy foot. The foot is one S-shaped cubic, its controls
 * placed so it dips exactly to the bottom of the box on the left and rises the
 * same height on the right: an S of this kind strays 0.2887 of its controls'
 * offset either side of its ends.
 */
function documentOutline(w: number, h: number): GeoPath {
  const a = waveDepth(w, h);
  const middle = h - a;
  const pull = a / 0.288675;
  return {
    start: [0, 0],
    pieces: [
      { kind: 'line', to: [w, 0] },
      { kind: 'line', to: [w, middle] },
      {
        kind: 'cubic',
        c1: [(w * 2) / 3, middle - pull],
        c2: [w / 3, middle + pull],
        to: [0, middle],
      },
      { kind: 'line', to: [0, 0] },
    ],
  };
}

/** A box with its short ends round, whichever way it is drawn. */
function pillOutline(w: number, h: number): GeoPath {
  const r = Math.min(w, h) / 2;
  if (w >= h) {
    return {
      start: [r, 0],
      pieces: [
        { kind: 'line', to: [w - r, 0] },
        ...ellipseArc(w - r, r, r, r, -Math.PI / 2, Math.PI / 2),
        { kind: 'line', to: [r, h] },
        ...ellipseArc(r, r, r, r, Math.PI / 2, (Math.PI * 3) / 2),
      ],
    };
  }
  return {
    start: [w, r],
    pieces: [
      { kind: 'line', to: [w, h - r] },
      ...ellipseArc(r, h - r, r, r, 0, Math.PI),
      { kind: 'line', to: [0, r] },
      ...ellipseArc(r, r, r, r, Math.PI, Math.PI * 2),
    ],
  };
}

/**
 * Inside a pill: the box between its round ends where they are still 70% of
 * its thickness apart, which reaches a little way into each end.
 */
function pillTextArea(w: number, h: number): Rect {
  const r = Math.min(w, h) / 2;
  const reach = r * 0.29;
  const band = r * 0.3;
  return w >= h
    ? { x: reach, y: band, width: w - reach * 2, height: h - band * 2 }
    : { x: band, y: reach, width: w - band * 2, height: h - reach * 2 };
}

/** A design stretched to fill the unit square, so it fills whatever box it is drawn in. */
function toUnitSquare(design: GeoPath): { path: GeoPath; fit: (r: Rect) => Rect } {
  const { minX, minY, maxX, maxY } = pathExtent(design);
  const sx = maxX - minX;
  const sy = maxY - minY;
  return {
    path: mapPath(design, ([x, y]) => [(x - minX) / sx, (y - minY) / sy]),
    fit: (r) => ({
      x: (r.x - minX) / sx,
      y: (r.y - minY) / sy,
      width: r.width / sx,
      height: r.height / sy,
    }),
  };
}

/**
 * The circles a cloud's bumps are arcs of — x, y, radius, in a design 1.6
 * wide by 1 tall — clockwise from the left. Each overlaps the next, and the
 * outline runs round the outside of each from where it meets the one before
 * to where it meets the one after.
 */
const CLOUD_CIRCLES: ReadonlyArray<readonly [number, number, number]> = [
  [0.3, 0.62, 0.26],
  [0.55, 0.36, 0.28],
  [0.98, 0.3, 0.32],
  [1.32, 0.58, 0.26],
  [1.05, 0.78, 0.22],
  [0.65, 0.8, 0.22],
];

/** Where the cloud's words go, in the same design: the middle every bump overlaps. */
const CLOUD_WORDS: Rect = { x: 0.35, y: 0.4, width: 0.9, height: 0.42 };

function cloudDesign(): GeoPath {
  const n = CLOUD_CIRCLES.length;
  const cx = CLOUD_CIRCLES.reduce((sum, [x]) => sum + x, 0) / n;
  const cy = CLOUD_CIRCLES.reduce((sum, [, y]) => sum + y, 0) / n;
  // Where each circle meets the next: of the two crossings, the outer one.
  const meets: Vec2[] = CLOUD_CIRCLES.map(([x0, y0, r0], i) => {
    const [x1, y1, r1] = CLOUD_CIRCLES[(i + 1) % n]!;
    const d = Math.hypot(x1 - x0, y1 - y0);
    const a = (r0 * r0 - r1 * r1 + d * d) / (2 * d);
    const half = Math.sqrt(Math.max(0, r0 * r0 - a * a));
    const mx = x0 + (a * (x1 - x0)) / d;
    const my = y0 + (a * (y1 - y0)) / d;
    const ox = (-(y1 - y0) / d) * half;
    const oy = ((x1 - x0) / d) * half;
    const one: Vec2 = [mx + ox, my + oy];
    const other: Vec2 = [mx - ox, my - oy];
    const far = (p: Vec2) => Math.hypot(p[0] - cx, p[1] - cy);
    return far(one) >= far(other) ? one : other;
  });
  const pieces: PathPiece[] = [];
  CLOUD_CIRCLES.forEach(([x, y, r], i) => {
    const from = meets[(i - 1 + n) % n]!;
    const to = meets[i]!;
    const a0 = Math.atan2(from[1] - y, from[0] - x);
    const a1 = Math.atan2(to[1] - y, to[0] - x);
    // Clockwise round the outside of this bump.
    const sweep = (((a1 - a0) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    pieces.push(...ellipseArc(x, y, r, r, a0, a0 + sweep));
  });
  return { start: meets[n - 1]!, pieces };
}

const CLOUD = (() => {
  const { path, fit } = toUnitSquare(cloudDesign());
  return { path, words: fit(CLOUD_WORDS) };
})();

/** A heart in the unit square: two lobes meeting in a dip at the top, and a point at the foot. */
const UNIT_HEART: GeoPath = {
  start: [0.5, 1],
  pieces: [
    { kind: 'cubic', c1: [0.15, 0.72], c2: [0, 0.5], to: [0, 0.3] },
    { kind: 'cubic', c1: [0, 0.12], c2: [0.14, 0], to: [0.28, 0] },
    { kind: 'cubic', c1: [0.4, 0], c2: [0.47, 0.08], to: [0.5, 0.18] },
    { kind: 'cubic', c1: [0.53, 0.08], c2: [0.6, 0], to: [0.72, 0] },
    { kind: 'cubic', c1: [0.86, 0], c2: [1, 0.12], to: [1, 0.3] },
    { kind: 'cubic', c1: [1, 0.5], c2: [0.85, 0.72], to: [0.5, 1] },
  ],
};

const stretched =
  (unit: GeoPath): LocalPath =>
  (w, h) =>
    mapPath(unit, ([x, y]) => [x * w, y * h]);

/** How tall a speech bubble's tail is, below its body. */
function tailHeight(width: number, height: number): number {
  return Math.min(height * 0.25, width * 0.3);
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
  cylinder: {
    curve: cylinderOutline,
    details: (w, h) => [cylinderLid(w, h)],
    // The body, below the lid and above where the foot curves away.
    textArea: (w, h) => {
      const ry = lidDepth(w, h);
      return { x: 0, y: ry * 2, width: w, height: h - ry * 3 };
    },
    size: [120, 150],
  },
  cube: {
    // The outline of the whole: front face, top and side together.
    points: (w, h) => {
      const d = cubeDepth(w, h);
      return [
        [0, d],
        [d, 0],
        [w, 0],
        [w, h - d],
        [w - d, h],
        [0, h],
      ];
    },
    // The front face's top and right edges, and the edge where top meets side.
    details: (w, h) => {
      const d = cubeDepth(w, h);
      return [
        polylinePath([
          [0, d],
          [w - d, d],
          [w - d, h],
        ]),
        polylinePath([
          [w - d, d],
          [w, 0],
        ]),
      ];
    },
    textArea: (w, h) => {
      const d = cubeDepth(w, h);
      return { x: 0, y: d, width: w - d, height: h - d };
    },
    size: [130, 130],
  },
  cloud: {
    curve: stretched(CLOUD.path),
    textArea: share(CLOUD.words.x, CLOUD.words.y, CLOUD.words.width, CLOUD.words.height),
    size: [180, 120],
  },
  heart: {
    curve: stretched(UNIT_HEART),
    textArea: share(0.18, 0.22, 0.64, 0.38),
    size: [130, 120],
  },
  'speech-bubble': {
    points: (w, h) => {
      const b = h - tailHeight(w, h);
      return [
        [0, 0],
        [w, 0],
        [w, b],
        [w * 0.45, b],
        [w * 0.2, h],
        [w * 0.25, b],
        [0, b],
      ];
    },
    textArea: (w, h) => ({ x: 0, y: 0, width: w, height: h - tailHeight(w, h) }),
    size: [160, 120],
  },
  document: {
    curve: documentOutline,
    textArea: (w, h) => ({ x: 0, y: 0, width: w, height: h - waveDepth(w, h) * 2 }),
    size: [160, 110],
  },
  pill: {
    curve: pillOutline,
    textArea: pillTextArea,
    size: [180, 72],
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
 * The local outline's points put on the board: mirrored in the box as the
 * shape is flipped, and moved to where the box is.
 */
function placer(shape: GeoFrame): { box: Rect; place: (point: Vec2) => Vec2 } {
  const box = boxOf(shape);
  const flipX = shape.flipX === true;
  const flipY = shape.flipY === true;
  return {
    box,
    place: ([x, y]) => [box.x + (flipX ? box.width - x : x), box.y + (flipY ? box.height - y : y)],
  };
}

/** The outline in the shape's box, as a path, before it is mirrored and moved. */
function localOutline(definition: GeoDefinition, width: number, height: number): GeoPath {
  return definition.curve
    ? definition.curve(width, height)
    : polygonPath(definition.points!(width, height));
}

/** Whether an outline has curves in it, and so is drawn along a path rather than as a polygon. */
export function geoIsCurved(geo: GeoKind): boolean {
  return GEOMETRY[geo].curve !== undefined;
}

/**
 * Whether an outline has a corner the Corners setting would round: two straight
 * sides meeting. A cloud, a heart, a cylinder and a pill have none.
 */
export function geoHasCorners(geo: GeoKind): boolean {
  const definition = GEOMETRY[geo];
  if (!definition.curve) return true;
  const [w, h] = definition.size;
  return hasStraightCorners(definition.curve(w, h));
}

/**
 * The corners of a geo shape's outline in board coordinates, in order around
 * it, before it is turned. Mirrored as the shape is flipped. For an outline
 * with curves, close-set points along it.
 */
export function geoPoints(shape: GeoFrame): Vec2[] {
  const definition = GEOMETRY[shape.geo];
  const { box, place } = placer(shape);
  if (definition.curve) return samplePath(definition.curve(box.width, box.height), true).map(place);
  return definition.points!(box.width, box.height).map(place);
}

/** A curved outline as it is drawn: in place, with its straight corners rounded if asked. */
function placedCurve(shape: GeoFrame, round: boolean): GeoPath | null {
  const definition = GEOMETRY[shape.geo];
  if (!definition.curve) return null;
  const { box, place } = placer(shape);
  const outline = mapPath(definition.curve(box.width, box.height), place);
  return round ? roundStraightCorners(outline) : outline;
}

/**
 * The SVG path a curved outline is drawn along, or null for one of straight
 * sides, which is drawn as a polygon.
 */
export function geoCurvePath(shape: GeoFrame, round: boolean): string | null {
  const outline = placedCurve(shape, round);
  return outline && pathData(outline, true);
}

/**
 * A curved outline exactly as it is drawn, as close-set points, for what has
 * to land on it: an arrow's end. Null for an outline of straight sides.
 */
export function geoCurveOutline(shape: GeoFrame, round: boolean): Vec2[] | null {
  const outline = placedCurve(shape, round);
  return outline && samplePath(outline, true);
}

/**
 * Where a polygon's rounded corner is drawn through, half way round its
 * curve — for a line inside the shape that runs into that corner, which would
 * otherwise poke past the curve.
 */
function roundedCornerMiddle(points: readonly Vec2[], index: number): Vec2 {
  const n = points.length;
  const corner = points[index]!;
  const prev = points[(index - 1 + n) % n]!;
  const next = points[(index + 1) % n]!;
  const prevLength = Math.hypot(prev[0] - corner[0], prev[1] - corner[1]) || 1;
  const nextLength = Math.hypot(next[0] - corner[0], next[1] - corner[1]) || 1;
  const cut = polygonCornerCut(prevLength, nextLength);
  const a: Vec2 = [
    corner[0] + ((prev[0] - corner[0]) / prevLength) * cut,
    corner[1] + ((prev[1] - corner[1]) / prevLength) * cut,
  ];
  const b: Vec2 = [
    corner[0] + ((next[0] - corner[0]) / nextLength) * cut,
    corner[1] + ((next[1] - corner[1]) / nextLength) * cut,
  ];
  return [0.25 * a[0] + 0.5 * corner[0] + 0.25 * b[0], 0.25 * a[1] + 0.5 * corner[1] + 0.25 * b[1]];
}

/**
 * The lines drawn inside a geo shape, as SVG paths in place: a cylinder's lid,
 * a cube's edges. None for most outlines.
 *
 * With rounded corners, a line that runs into a corner of the outline stops on
 * the corner's curve rather than at the corner it has rounded away.
 */
export function geoDetailPaths(shape: GeoFrame, round: boolean): string[] {
  const definition = GEOMETRY[shape.geo];
  if (!definition.details) return [];
  const { box, place } = placer(shape);
  const corners = definition.points?.(box.width, box.height) ?? null;
  const onCorner = (point: Vec2): Vec2 => {
    if (!round || !corners) return point;
    const index = corners.findIndex(
      ([x, y]) => Math.abs(x - point[0]) < 1e-9 && Math.abs(y - point[1]) < 1e-9,
    );
    return index === -1 ? point : roundedCornerMiddle(corners, index);
  };
  return definition.details(box.width, box.height).map((detail) => {
    const last = detail.pieces.length - 1;
    const ends: GeoPath = {
      start: onCorner(detail.start),
      pieces: detail.pieces.map((piece, i) =>
        i === last && piece.kind === 'line' ? { kind: 'line', to: onCorner(piece.to) } : piece,
      ),
    };
    return pathData(mapPath(ends, place), false);
  });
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
 * An outline as an SVG path in a square `size` across, inset by `pad`, with
 * the lines inside it — for an icon drawn from the same outline the board
 * draws.
 */
export function geoIconPath(geo: GeoKind, size = 24, pad = 3): string {
  const definition = GEOMETRY[geo];
  const [w, h] = definition.size;
  const room = size - pad * 2;
  const fit = room / Math.max(w, h);
  const width = w * fit;
  const height = h * fit;
  const dx = (size - width) / 2;
  const dy = (size - height) / 2;
  const move = ([x, y]: Vec2): Vec2 => [x + dx, y + dy];
  const round = (value: number) => Math.round(value * 100) / 100;
  const outline = pathData(mapPath(localOutline(definition, width, height), move), true, round);
  const details = (definition.details?.(width, height) ?? []).map((detail) =>
    pathData(mapPath(detail, move), false, round),
  );
  return [outline, ...details].join(' ');
}
