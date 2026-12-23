import * as Y from 'yjs';
import { describe, expect, it } from 'vitest';
import { shapeToYMap, yMapToShape } from '../src/document/yjs-shape.js';
import { buildFlowGraph, stageFlow } from '../src/flow/index.js';
import { hitTest } from '../src/hit-testing/hit-test.js';
import { renderSceneToSvgString } from '../src/renderers/svg-scene.js';
import { sanitizeShape } from '../src/sanitize/sanitize-shape.js';
import {
  canBindTo,
  createArrow,
  createJunction,
  createRectangle,
  forkArrowAt,
  junctionCentre,
  JUNCTION_SIZE,
  resolveArrowTerminals,
  shapeBounds,
  shapeContainsPoint,
  shapeExactOutline,
} from '../src/shapes/index.js';
import type { ArrowShape, JunctionShape, Shape } from '../src/shapes/shape.js';
import { SpatialIndex } from '../src/spatial/spatial-index.js';

const dot = (extra: Partial<Parameters<typeof createJunction>[0]> = {}) =>
  createJunction({ id: 'j', centre: { x: 100, y: 50 }, seed: 1, ...extra });

/** A level arrow from (0, 0) to (200, 0). */
const level = (extra: Partial<ArrowShape> = {}): ArrowShape => ({
  ...createArrow({
    id: 'a',
    x: 0,
    y: 0,
    points: [
      [0, 0],
      [200, 0],
    ],
    seed: 7,
    label: 'yes',
  }),
  ...extra,
});

const ids = { junction: 'j', rest: 'r' };

describe('branch points', () => {
  it('sit centred on the spot they are made at, sized by the stroke', () => {
    const j = dot();
    expect(junctionCentre(j)).toEqual({ x: 100, y: 50 });
    expect(j.width).toBe(JUNCTION_SIZE);
    expect(dot({ strokeWidth: 4 }).width).toBe(16);
    expect(dot({ scale: 2 }).width).toBe(2 * JUNCTION_SIZE);
    expect(j.fillColor).toBeNull();
  });

  it('are round, solid and something an arrow attaches to', () => {
    const j = dot();
    expect(canBindTo(j)).toBe(true);
    expect(shapeBounds(j)).toEqual({ x: 95, y: 45, width: 10, height: 10 });
    expect(shapeContainsPoint(j, 100, 50)).toBe(true);
    // Inside the box, outside the circle.
    expect(shapeContainsPoint(j, 95.5, 45.5)).toBe(false);
    expect(shapeExactOutline(j)!.length).toBeGreaterThan(8);
  });

  it('are found by a press at them', () => {
    const j = dot();
    const index = new SpatialIndex();
    index.rebuild([j]);
    expect(hitTest([j], index, 101, 51, 1)?.id).toBe('j');
  });

  it('keep what they are through storage, and from a file', () => {
    const doc = new Y.Doc();
    doc.getArray<Y.Map<unknown>>('shapes').push([shapeToYMap(dot({ strokeColor: '#e03131' }))]);
    const back = yMapToShape(doc.getArray<Y.Map<unknown>>('shapes').get(0)) as JunctionShape;
    expect(back).toMatchObject({ kind: 'junction', x: 95, y: 45, width: 10, height: 10 });
    expect(back.strokeColor).toBe('#e03131');

    const read = sanitizeShape({ ...dot(), width: 12, height: 20 }, () => 'n') as JunctionShape;
    expect(read).toMatchObject({ kind: 'junction', id: 'n', width: 12, height: 12 });
    expect(junctionCentre(read)).toEqual({ x: 101, y: 55 });
    expect(sanitizeShape({ ...dot(), width: 0 }, () => 'n')).toBeNull();
    expect(sanitizeShape({ ...dot(), width: 'wide' }, () => 'n')).toBeNull();
  });

  it('are drawn as a dot in their colour', () => {
    const svg = renderSceneToSvgString([dot({ strokeColor: '#2f9e44' })]);
    expect(svg).toMatch(/<ellipse[^>]*rx="5"[^>]*fill="#2f9e44"/);
  });
});

describe('forkArrowAt', () => {
  it('cuts an arrow in two at the point on it nearest the press', () => {
    const fork = forkArrowAt(level(), { x: 80, y: 6 }, ids)!;
    expect(junctionCentre(fork.junction)).toEqual({ x: 80, y: 0 });
    expect(fork.trunk.points).toEqual([
      [0, 0],
      [80, 0],
    ]);
    expect(fork.rest.points).toEqual([
      [80, 0],
      [200, 0],
    ]);
  });

  it('keeps the trunk’s start, head and words, and runs it headless into the dot', () => {
    const original = level({ startArrowhead: 'bar', endBinding: null });
    const { trunk, rest } = forkArrowAt(original, { x: 80, y: 0 }, ids)!;
    expect(trunk).toMatchObject({
      id: 'a',
      label: 'yes',
      startArrowhead: 'bar',
      endArrowhead: 'none',
    });
    expect(trunk.endBinding).toEqual({ shapeId: 'j', anchor: { x: 0.5, y: 0.5 }, precise: true });
    expect(rest).toMatchObject({
      id: 'r',
      label: '',
      startArrowhead: 'none',
      endArrowhead: 'arrow',
    });
    expect(rest.startBinding).toEqual({ shapeId: 'j', anchor: { x: 0.5, y: 0.5 }, precise: true });
  });

  it('hands the end’s attachment to the rest', () => {
    const endBinding = { shapeId: 'box', anchor: { x: 0, y: 0.5 }, precise: true };
    const { trunk, rest } = forkArrowAt(level({ endBinding }), { x: 80, y: 0 }, ids)!;
    expect(rest.endBinding).toEqual(endBinding);
    expect(trunk.startBinding).toBeNull();
  });

  it('meets the dot square on an elbow arrow, on the sides its runs come in and go out', () => {
    const elbow = level({
      arrowType: 'elbow',
      points: [
        [0, 0],
        [100, 0],
        [100, 100],
      ],
    });
    const { trunk, rest } = forkArrowAt(elbow, { x: 50, y: 0 }, ids)!;
    // Coming in from the left, going on to the right.
    expect(trunk.endBinding!.anchor).toEqual({ x: 0, y: 0.5 });
    expect(rest.startBinding!.anchor).toEqual({ x: 1, y: 0.5 });
    expect(rest.points).toEqual([
      [50, 0],
      [100, 0],
      [100, 100],
    ]);
  });

  it('refuses a fork at either end', () => {
    expect(forkArrowAt(level(), { x: 1, y: 0 }, ids)).toBeNull();
    expect(forkArrowAt(level(), { x: 199, y: 3 }, ids)).toBeNull();
  });

  it('leaves the trunk ending on the middle of the dot', () => {
    const { junction, trunk } = forkArrowAt(level({ endBinding: null }), { x: 80, y: 0 }, ids)!;
    const byId = new Map<string, Shape>([
      [junction.id, junction],
      [trunk.id, trunk],
    ]);
    expect(resolveArrowTerminals(trunk, byId).end).toEqual({ x: 80, y: 0 });
  });
});

describe('the flow through a fork', () => {
  it('runs from the trunk into the dot and out along every branch', () => {
    const box = (id: string, x: number): Shape =>
      createRectangle({ id, x, y: -20, width: 40, height: 40, seed: 1 });
    const start = { shapeId: 's', anchor: { x: 1, y: 0.5 }, precise: true };
    const { junction, trunk, rest } = forkArrowAt(
      level({
        startBinding: start,
        endBinding: { shapeId: 'b', anchor: { x: 0, y: 0.5 }, precise: true },
      }),
      { x: 80, y: 0 },
      ids,
    )!;
    const branch = createArrow({
      id: 'c-branch',
      x: 80,
      y: 0,
      points: [
        [0, 0],
        [0, 100],
      ],
      startBinding: { shapeId: 'j', anchor: { x: 0.5, y: 0.5 }, precise: true },
      endBinding: { shapeId: 'c', anchor: { x: 0.5, y: 0 }, precise: true },
    });
    const wave = stageFlow(
      buildFlowGraph([box('s', -40), box('b', 200), box('c', 60), junction, trunk, rest, branch]),
      new Set(),
    );
    expect(
      Object.fromEntries(wave.hops.map((hop) => [hop.id, [hop.from, hop.to, hop.stage]])),
    ).toEqual({
      a: ['s', 'j', 0],
      r: ['j', 'b', 1],
      'c-branch': ['j', 'c', 1],
    });
  });

  it('still leaves out a line with no heads that runs into no fork', () => {
    const line = level({ endArrowhead: 'none' });
    expect(buildFlowGraph([line]).hops).toEqual([]);
  });
});
