import { describe, expect, it } from 'vitest';
import { BoardDocument } from '../src/document/document.js';
import { createArrow } from '../src/shapes/arrow.js';
import { withEndsOnOutline } from '../src/shapes/arrow-binding.js';
import { createEllipse } from '../src/shapes/ellipse.js';
import { createGeo } from '../src/shapes/geo.js';
import { createRectangle } from '../src/shapes/rectangle.js';
import { BOX_OUTLINES, boxOutlineOf, isBoxOutline, reshapeBox } from '../src/shapes/reshape.js';
import { GEO_KINDS, type ArrowShape, type GeoShape, type Shape } from '../src/shapes/shape.js';

const box = () =>
  createRectangle({
    id: 'box',
    x: 10,
    y: 20,
    width: 160,
    height: 90,
    edges: 'sharp',
    strokeColor: '#e03131',
    fillColor: '#ffec99',
    strokeWidth: 4,
    roughness: 2,
    label: 'Users',
    fontSize: 28,
    seed: 7,
  });

describe('reshapeBox', () => {
  it('offers the three boxes, then every geo outline', () => {
    expect(BOX_OUTLINES.slice(0, 3)).toEqual(['rectangle', 'diamond', 'ellipse']);
    expect(BOX_OUTLINES.slice(3)).toEqual([...GEO_KINDS]);
    expect(isBoxOutline('cloud')).toBe(true);
    expect(isBoxOutline('note')).toBe(false);
  });

  it('turns a box into a cloud and keeps everything but its outline', () => {
    const cloud = reshapeBox(
      { ...box(), frameId: 'f', link: 'https://example.com' },
      'cloud',
      'round',
    );
    expect(cloud).toMatchObject({
      kind: 'geo',
      geo: 'cloud',
      id: 'box',
      x: 10,
      y: 20,
      width: 160,
      height: 90,
      edges: 'sharp',
      strokeColor: '#e03131',
      fillColor: '#ffec99',
      strokeWidth: 4,
      roughness: 2,
      label: 'Users',
      fontSize: 28,
      seed: 7,
      frameId: 'f',
      link: 'https://example.com',
    });
    expect(boxOutlineOf(cloud)).toBe('cloud');
  });

  it('gives an ellipse the corners the panel would draw with', () => {
    const ellipse = createEllipse({ id: 'e', x: 0, y: 0, width: 50, height: 50 });
    expect(reshapeBox(ellipse, 'diamond', 'round')).toMatchObject({
      kind: 'diamond',
      edges: 'round',
    });
  });

  it('leaves no outline of the old kind behind', () => {
    const arrow = createGeo({ id: 'g', geo: 'arrow-right', x: 0, y: 0, width: 80, height: 40 });
    const ellipse = reshapeBox({ ...arrow, flipX: true }, 'ellipse', 'round');
    expect(ellipse.kind).toBe('ellipse');
    expect(ellipse).not.toHaveProperty('geo');
    expect(ellipse).not.toHaveProperty('edges');
    expect(ellipse).not.toHaveProperty('flipX');
  });

  it('keeps a geo outline mirrored when it becomes another', () => {
    const arrow = createGeo({ id: 'g', geo: 'arrow-right', x: 0, y: 0, width: 80, height: 40 });
    const chevron = reshapeBox({ ...arrow, flipX: true }, 'chevron', 'round') as GeoShape;
    expect(chevron).toMatchObject({ geo: 'chevron', flipX: true });
  });

  it('returns the shape itself when it already is that outline', () => {
    const shape = box();
    expect(reshapeBox(shape, 'rectangle', 'round')).toBe(shape);
  });
});

describe('replaceShape', () => {
  function board(...shapes: Shape[]) {
    const doc = new BoardDocument();
    for (const shape of shapes) doc.addShape(shape);
    doc.breakUndoGroup();
    return doc;
  }

  it('swaps the kind in place, on the same layer', () => {
    const under = createRectangle({ id: 'under', x: 0, y: 0, width: 10, height: 10 });
    const over = createRectangle({ id: 'over', x: 0, y: 0, width: 10, height: 10 });
    const doc = board(under, box(), over);
    doc.replaceShape(reshapeBox(box(), 'heart', 'round'));
    const shapes = doc.getShapes();
    expect(shapes.map((s) => s.id)).toEqual(['under', 'box', 'over']);
    expect(shapes[1]).toMatchObject({ kind: 'geo', geo: 'heart', label: 'Users' });
  });

  it('is one step to undo', () => {
    const doc = board(box());
    doc.replaceShape(reshapeBox(box(), 'cylinder', 'round'));
    doc.undo();
    expect(doc.getShapes()[0]).toMatchObject({ kind: 'rectangle', id: 'box' });
  });

  it('leaves a locked shape as it is', () => {
    const doc = board({ ...box(), locked: true });
    doc.replaceShape(reshapeBox(box(), 'cloud', 'round'));
    expect(doc.getShapes()[0]!.kind).toBe('rectangle');
  });
});

describe('withEndsOnOutline', () => {
  const arrowTo = (anchor: { x: number; y: number }): ArrowShape =>
    createArrow({
      id: 'a',
      x: 400,
      y: 400,
      points: [
        [0, 0],
        [10, 10],
      ],
      endBinding: { shapeId: 'box', anchor, precise: true },
    });

  it('moves an end held at a box’s corner onto the ellipse it became', () => {
    const ellipse = reshapeBox(box(), 'ellipse', 'round');
    const moved = withEndsOnOutline(
      arrowTo({ x: 1, y: 1 }),
      new Set(['box']),
      new Map([['box', ellipse]]),
    )!;
    const { x, y } = moved.endBinding!.anchor;
    // On the ellipse, near its lower right: (x−½)²/¼ + (y−½)²/¼ = 1.
    expect(((x - 0.5) / 0.5) ** 2 + ((y - 0.5) / 0.5) ** 2).toBeCloseTo(1, 1);
    expect(x).toBeGreaterThan(0.6);
    expect(y).toBeGreaterThan(0.6);
  });

  it('leaves an end already on the new outline where it is', () => {
    const ellipse = reshapeBox(box(), 'ellipse', 'round');
    expect(
      withEndsOnOutline(arrowTo({ x: 1, y: 0.5 }), new Set(['box']), new Map([['box', ellipse]])),
    ).toBeNull();
  });
});
