import * as Y from 'yjs';
import { describe, expect, it } from 'vitest';
import { shapeToYMap, yMapToShape } from '../src/document/yjs-shape.js';
import { hitTest } from '../src/hit-testing/hit-test.js';
import { renderSceneToSvgString } from '../src/renderers/svg-scene.js';
import { sanitizeShape } from '../src/sanitize/sanitize-shape.js';
import { canBindTo } from '../src/shapes/arrow-binding.js';
import { flipShape } from '../src/shapes/flip.js';
import { createGeo } from '../src/shapes/geo.js';
import { geoDefaultSize, geoIconPath, geoPoints, geoTextBox } from '../src/shapes/geo-geometry.js';
import { shapeContainsPoint, shapeExactOutline } from '../src/shapes/outline.js';
import { isRotatable } from '../src/shapes/rotation.js';
import { fitShapeToText, shapeTextArea } from '../src/shapes/shape-text.js';
import {
  GEO_KINDS,
  isTextContainer,
  type GeoKind,
  type GeoShape,
  type Shape,
} from '../src/shapes/shape.js';
import { SpatialIndex } from '../src/spatial/spatial-index.js';

function geo(kind: GeoKind, extra: Partial<Parameters<typeof createGeo>[0]> = {}): GeoShape {
  return createGeo({
    id: kind,
    geo: kind,
    x: 100,
    y: 50,
    width: 160,
    height: 88,
    seed: 1,
    ...extra,
  });
}

function at(shapes: Shape[], x: number, y: number): string | null {
  const index = new SpatialIndex();
  index.rebuild(shapes);
  return hitTest(shapes, index, x, y)?.id ?? null;
}

const SIZES: ReadonlyArray<readonly [number, number]> = [
  [160, 88],
  [88, 160],
  [120, 120],
  [400, 40],
  [30, 300],
];

describe('geo outlines', () => {
  for (const kind of GEO_KINDS) {
    it(`draws a ${kind} inside its box, touching every side`, () => {
      for (const [width, height] of SIZES) {
        const shape = geo(kind, { width, height });
        const points = geoPoints(shape);
        const xs = points.map(([x]) => x);
        const ys = points.map(([, y]) => y);
        expect(Math.min(...xs)).toBeCloseTo(100);
        expect(Math.max(...xs)).toBeCloseTo(100 + width);
        expect(Math.min(...ys)).toBeCloseTo(50);
        expect(Math.max(...ys)).toBeCloseTo(50 + height);
      }
    });

    it(`keeps a ${kind}'s words inside its outline`, () => {
      for (const [width, height] of SIZES) {
        const shape = geo(kind, { width, height });
        for (const flips of [{}, { flipX: true }, { flipY: true }]) {
          const flipped = { ...shape, ...flips };
          const room = geoTextBox(flipped);
          expect(room.width).toBeGreaterThan(0);
          expect(room.height).toBeGreaterThan(0);
          // Pulled in a hair, so a corner lying exactly on an edge counts.
          const e = 0.01;
          const corners = [
            [room.x + e, room.y + e],
            [room.x + room.width - e, room.y + e],
            [room.x + room.width - e, room.y + room.height - e],
            [room.x + e, room.y + room.height - e],
          ] as const;
          for (const [x, y] of corners) {
            expect(shapeContainsPoint(flipped, x, y), `${kind} ${width}×${height} ${x},${y}`).toBe(
              true,
            );
          }
        }
      }
    });

    it(`gives a ${kind} an icon drawn from its own corners`, () => {
      expect(geoIconPath(kind)).toMatch(/^M[\d.]+ [\d.]+( L[\d.]+ [\d.]+)+ Z$/);
    });
  }

  it('puts regular outlines down at their own proportions', () => {
    const [w, h] = geoDefaultSize('hexagon');
    const points = geoPoints(geo('hexagon', { x: 0, y: 0, width: w, height: h }));
    const sides = points.map((p, i) => {
      const q = points[(i + 1) % points.length]!;
      return Math.hypot(q[0] - p[0], q[1] - p[1]);
    });
    for (const side of sides) expect(side).toBeCloseTo(sides[0]!, 0);
  });

  it('mirrors an outline in its box when flipped', () => {
    const right = geoPoints(geo('arrow-right'));
    const left = geoPoints(geo('arrow-left'));
    const mirrored = geoPoints(geo('arrow-right', { flipX: true }));
    expect(mirrored).toEqual(left);
    expect(mirrored).not.toEqual(right);
  });

  it('reads a box drawn inside out the right way round', () => {
    const backwards = geo('triangle', { x: 260, y: 138, width: -160, height: -88 });
    expect(geoPoints(backwards)).toEqual(geoPoints(geo('triangle')));
  });

  it('rounds its corners on the outline arrows land on', () => {
    const sharp = shapeExactOutline(geo('star'))!;
    const round = shapeExactOutline(geo('star', { edges: 'round' }))!;
    expect(sharp).toHaveLength(10);
    expect(round.length).toBeGreaterThan(10);
  });
});

describe('geo shapes on the board', () => {
  it('is a box that turns, holds words and takes arrows', () => {
    const shape = geo('pentagon');
    expect(isRotatable(shape)).toBe(true);
    expect(isTextContainer(shape)).toBe(true);
    expect(canBindTo(shape)).toBe(true);
  });

  it('is found on its outline, and not in the corners of its box', () => {
    const triangle = geo('triangle');
    // The top-left corner of the box is outside a triangle.
    expect(at([triangle], 104, 54)).toBeNull();
    // On its left side, half way up.
    expect(at([triangle], 140, 94)).toBe('triangle');
  });

  it('is solid through its middle once filled', () => {
    const hollow = geo('octagon', { x: 0, y: 0, width: 200, height: 200 });
    const filled = { ...hollow, id: 'filled', fillColor: '#ffcc00' };
    const under = geo('octagon', { id: 'under', x: 90, y: 90, width: 20, height: 20 });
    expect(at([under, filled], 80, 100)).toBe('filled');
    // An empty one lets the small one under its middle be pressed.
    expect(at([under, hollow], 100, 100)).toBe('under');
  });

  it('turns the other way when flipped across', () => {
    const shape = geo('parallelogram');
    const flipped = flipShape(shape, 'horizontal', { x: 180, y: 94 }) as GeoShape;
    expect(flipped.flipX).toBe(true);
    const back = flipShape(flipped, 'horizontal', { x: 180, y: 94 }) as GeoShape;
    expect(back.flipX).toBe(false);
    expect(geoPoints(back)).toEqual(geoPoints(shape));
  });

  it('sets its words in its own room for them: a triangle’s lower half', () => {
    const area = shapeTextArea(
      geo('triangle', { label: 'Hi', x: 0, y: 0, width: 200, height: 200 }),
    );
    expect(area.y).toBeGreaterThanOrEqual(100);
    expect(area.x).toBeGreaterThanOrEqual(50);
    expect(area.x + area.width).toBeLessThanOrEqual(150);
  });

  it('grows to hold words that do not fit, and only grows', () => {
    const small = geo('hexagon', {
      x: 0,
      y: 0,
      width: 40,
      height: 30,
      label: 'A few words that need a good deal more room than this',
    });
    const fitted = fitShapeToText(small);
    expect(fitted.width).toBeGreaterThanOrEqual(40);
    expect(fitted.height).toBeGreaterThan(30);
    expect(fitShapeToText(fitted)).toBe(fitted);

    const roomy = geo('hexagon', { width: 800, height: 600, label: 'Hi' });
    expect(fitShapeToText(roomy)).toBe(roomy);
  });

  it('exports as a path with its words', () => {
    const star = geo('star', { label: 'Go', fillColor: '#ffcc00', width: 300, height: 286 });
    const svg = renderSceneToSvgString([star], { padding: 10 });
    expect(svg).toContain('<path');
    expect(svg).toContain('>Go</text>');
  });
});

describe('geo shapes through the document', () => {
  function roundTrip(shape: Shape): Shape | null {
    const doc = new Y.Doc();
    const list = doc.getArray<Y.Map<unknown>>('shapes');
    list.push([shapeToYMap(shape)]);
    return yMapToShape(list.get(0));
  }

  it('carries its outline, corners, mirroring and words there and back', () => {
    const shape = geo('arrow-up', {
      edges: 'round',
      flipY: true,
      label: 'Up',
      fontSize: 28,
    });
    expect(roundTrip(shape)).toEqual(shape);
  });

  it('writes no mirroring key for a shape that is not mirrored', () => {
    const doc = new Y.Doc();
    const list = doc.getArray<Y.Map<unknown>>('shapes');
    list.push([shapeToYMap(geo('cross'))]);
    const map = list.get(0);
    expect(map.has('flipX')).toBe(false);
    expect(map.has('flipY')).toBe(false);
    expect(map.get('geo')).toBe('cross');
  });

  it('leaves alone an outline it does not know, rather than drawing it wrong', () => {
    const doc = new Y.Doc();
    const list = doc.getArray<Y.Map<unknown>>('shapes');
    const map = shapeToYMap(geo('cross'));
    list.push([map]);
    list.get(0).set('geo', 'blob');
    expect(yMapToShape(list.get(0))).toBeNull();
  });
});

describe('geo shapes from files', () => {
  const raw = (extra: Record<string, unknown> = {}) => ({
    ...geo('trapezoid', { label: 'Base', flipY: true }),
    ...extra,
  });

  it('keeps a geo shape, its outline and its mirroring', () => {
    const shape = sanitizeShape(raw(), () => 'new') as GeoShape;
    expect(shape.kind).toBe('geo');
    expect(shape.id).toBe('new');
    expect(shape.geo).toBe('trapezoid');
    expect(shape.flipY).toBe(true);
    expect(shape.label).toBe('Base');
  });

  it('drops one whose outline is unknown or whose size is missing', () => {
    expect(sanitizeShape(raw({ geo: 'blob' }), () => 'n')).toBeNull();
    expect(sanitizeShape(raw({ geo: undefined }), () => 'n')).toBeNull();
    expect(sanitizeShape(raw({ width: 'wide' }), () => 'n')).toBeNull();
  });
});
