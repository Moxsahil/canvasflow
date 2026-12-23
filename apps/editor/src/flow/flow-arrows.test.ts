import { afterAll, describe, expect, it } from 'vitest';
import {
  buildFlowGraph,
  createArrow,
  createRectangle,
  DARK_INK_COLOR,
  DEFAULT_STROKE_COLOR,
  type ArrowShape,
  type Shape,
} from '@canvasflow/canvas-engine';
import { flowArrowAt, flowArrows, packetColor } from './flow-arrows';

const ACCENT = '#4d84fd';

// An arrow's words are measured on a canvas, which this environment does not
// have: a stand-in that makes every character half as wide as the font is
// tall. Put up before the suites below are gathered, since they measure then.
const realOffscreenCanvas = globalThis.OffscreenCanvas;
globalThis.OffscreenCanvas = class {
  getContext() {
    return {
      font: '10px sans-serif',
      measureText(this: { font: string }, text: string) {
        return { width: text.length * parseFloat(this.font) * 0.5 };
      },
    };
  }
} as never;
afterAll(() => {
  globalThis.OffscreenCanvas = realOffscreenCanvas;
});

const box = (id: string, x: number, strokeColor = DEFAULT_STROKE_COLOR): Shape =>
  createRectangle({ id, x, y: 0, width: 100, height: 50, seed: 1, strokeColor });

/** A level arrow from (x1, 25) to (x2, 25), bound at the ends named. */
function arrow(
  id: string,
  x1: number,
  x2: number,
  from: string | null,
  to: string | null,
  extra: Partial<ArrowShape> = {},
): ArrowShape {
  return {
    ...createArrow({
      id,
      x: x1,
      y: 25,
      points: [
        [0, 0],
        [x2 - x1, 0],
      ],
      seed: 1,
      startBinding: from ? { shapeId: from, anchor: { x: 1, y: 0.5 }, precise: true } : null,
      endBinding: to ? { shapeId: to, anchor: { x: 0, y: 0.5 }, precise: true } : null,
    }),
    ...extra,
  };
}

function arrowsOf(shapes: Shape[]) {
  return flowArrows(buildFlowGraph(shapes), new Map(shapes.map((shape) => [shape.id, shape])));
}

describe('flowArrows', () => {
  it('measures each arrow in the flow once, two-headed ones included', () => {
    const arrows = arrowsOf([
      box('a', 0),
      box('b', 300),
      arrow('ab', 100, 300, 'a', 'b', { startArrowhead: 'arrow' }),
      arrow('line', 100, 300, 'a', 'b', { endArrowhead: 'none' }),
    ]);
    expect([...arrows.keys()]).toEqual(['ab']);
    expect(arrows.get('ab')!.path.length).toBe(200);
    expect(arrows.get('ab')!.labelBox).toBeNull();
  });

  it('keeps the box an arrow’s words sit in', () => {
    const arrows = arrowsOf([
      box('a', 0),
      box('b', 300),
      arrow('ab', 100, 300, 'a', 'b', { label: 'Orders' }),
    ]);
    const labelBox = arrows.get('ab')!.labelBox!;
    expect(labelBox.x).toBeLessThan(200);
    expect(labelBox.x + labelBox.width).toBeGreaterThan(200);
  });
});

describe('flowArrowAt', () => {
  const arrows = arrowsOf([
    box('a', 0),
    box('b', 300),
    box('c', 600),
    arrow('ab', 100, 300, 'a', 'b'),
    arrow('bc', 400, 600, 'b', 'c', { label: 'Pay' }),
  ]);

  it('finds the arrow a press lands on, within reach of its line', () => {
    expect(flowArrowAt(arrows, { x: 150, y: 25 }, 10)).toBe('ab');
    expect(flowArrowAt(arrows, { x: 150, y: 33 }, 10)).toBe('ab');
    expect(flowArrowAt(arrows, { x: 150, y: 40 }, 10)).toBeNull();
    expect(flowArrowAt(arrows, { x: 150, y: 40 }, 20)).toBe('ab');
  });

  it('counts a press on an arrow’s words as a press on the arrow', () => {
    expect(flowArrowAt(arrows, { x: 500, y: 30 }, 1)).toBe('bc');
  });

  it('takes the nearer of two arrows in reach', () => {
    const close = arrowsOf([
      arrow('upper', 0, 200, null, null),
      arrow('lower', 0, 200, null, null, { y: 37 }),
    ]);
    expect(flowArrowAt(close, { x: 100, y: 29 }, 20)).toBe('upper');
    expect(flowArrowAt(close, { x: 100, y: 34 }, 20)).toBe('lower');
  });

  it('finds nothing away from every arrow', () => {
    expect(flowArrowAt(arrows, { x: 50, y: 200 }, 10)).toBeNull();
  });
});

describe('packetColor', () => {
  const red = box('red', 0, '#e03131');
  const plain = box('plain', 0);
  const greenArrow = arrow('g', 0, 100, null, null, { strokeColor: '#2f9e44' });
  const plainArrow = arrow('p', 0, 100, null, null);

  it('takes the colour of the shape the packet is heading for', () => {
    expect(packetColor(red, greenArrow, ACCENT, false)).toBe('#e03131');
  });

  it('falls back on the arrow’s colour, then the accent, for the default ink', () => {
    expect(packetColor(plain, greenArrow, ACCENT, false)).toBe('#2f9e44');
    expect(packetColor(plain, plainArrow, ACCENT, false)).toBe(ACCENT);
    expect(packetColor(undefined, plainArrow, ACCENT, true)).toBe(ACCENT);
  });

  it('never paints the default ink, on either board', () => {
    expect(packetColor(plain, plainArrow, ACCENT, true)).not.toBe(DARK_INK_COLOR);
    expect(packetColor(plain, plainArrow, ACCENT, false)).not.toBe(DEFAULT_STROKE_COLOR);
  });
});
