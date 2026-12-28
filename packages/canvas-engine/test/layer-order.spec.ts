import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { BoardDocument } from '../src/document/document';
import { createFrame } from '../src/shapes/frame';
import { createRectangle } from '../src/shapes/rectangle';

const rect = (id: string) => createRectangle({ id, x: 0, y: 0, width: 10, height: 10 });
const ids = (doc: BoardDocument) => doc.getShapes().map((shape) => shape.id);
const keys = (doc: BoardDocument) =>
  doc.getShapes().map((shape) => (shape as unknown as { zIndex: string }).zIndex);

const docs: BoardDocument[] = [];
function board(count: number) {
  const doc = new BoardDocument();
  docs.push(doc);
  for (let i = 0; i < count; i++) doc.addShape(rect(`s${i}`));
  return doc;
}
afterEach(() => docs.splice(0).forEach((doc) => doc.destroy()));

/** A board as clients before the fix left it: these shapes sharing one key. */
function sharing(doc: BoardDocument, shared: readonly string[], key: string) {
  const shapes = doc.yDoc.getArray<Y.Map<unknown>>('shapes');
  for (const yMap of shapes) if (shared.includes(yMap.get('id') as string)) yMap.set('zIndex', key);
}

describe('layer order', () => {
  it('draws shapes in the order they were added, however many there are', () => {
    const doc = board(120);

    expect(ids(doc)).toEqual(Array.from({ length: 120 }, (_, i) => `s${i}`));
    expect(new Set(keys(doc)).size).toBe(120);
  });

  it('brings a shape to the front of a board past thirty-six shapes', () => {
    const doc = board(60);
    doc.bringToFront('s5');

    expect(ids(doc).at(-1)).toBe('s5');
  });

  it('keeps shapes that already share a key in the order they were added', () => {
    const doc = board(5);
    sharing(doc, ['s1', 's2', 's3'], 'a1');

    expect(ids(doc)).toEqual(['s0', 's1', 's2', 's3', 's4']);
  });

  it('steps a shape forward and back through others that share its key', () => {
    const doc = board(5);
    sharing(doc, ['s1', 's2', 's3'], 'a1');

    doc.arrangeShapes(['s1'], 'forward');
    expect(ids(doc)).toEqual(['s0', 's2', 's1', 's3', 's4']);
    doc.arrangeShapes(['s3'], 'backward');
    expect(ids(doc)).toEqual(['s0', 's2', 's3', 's1', 's4']);
    // The shared key is gone, and the order everyone else sees is the same.
    expect(new Set(keys(doc)).size).toBe(5);
  });

  it('puts a new shape on top of a board that holds shared keys', () => {
    const doc = board(4);
    sharing(doc, ['s2', 's3'], 'a9');
    doc.addShape(rect('new'));

    expect(ids(doc).at(-1)).toBe('new');
  });

  it('adds a shape just below or just above another', () => {
    const doc = board(3);
    doc.addShapeBeside(rect('under'), { placement: 'below', shapeId: 's1' });
    doc.addShapeBeside(rect('over'), { placement: 'above', shapeId: 's1' });
    doc.addShapeBeside(rect('bottom'), { placement: 'below', shapeId: 's0' });
    doc.addShapeBeside(rect('top'), { placement: 'above', shapeId: 's2' });

    expect(ids(doc)).toEqual(['bottom', 's0', 'under', 's1', 'over', 's2', 'top']);
  });

  it('adds beside a shape that shares its key with others', () => {
    const doc = board(4);
    sharing(doc, ['s1', 's2'], 'a1');
    doc.addShapeBeside(rect('under'), { placement: 'below', shapeId: 's2' });

    expect(ids(doc)).toEqual(['s0', 's1', 'under', 's2', 's3']);
  });

  it('adds on top when the shape to go beside is gone', () => {
    const doc = board(2);
    doc.addShapeBeside(rect('new'), { placement: 'below', shapeId: 'missing' });

    expect(ids(doc).at(-1)).toBe('new');
  });
});

describe('arranging shapes', () => {
  const order = (doc: BoardDocument) => ids(doc).join(' ');

  it('sends several shapes to the front or the back, in the order they were in', () => {
    const doc = board(5);
    doc.arrangeShapes(['s3', 's1'], 'front');
    expect(order(doc)).toBe('s0 s2 s4 s1 s3');
    doc.arrangeShapes(['s3', 's4'], 'back');
    expect(order(doc)).toBe('s4 s3 s0 s2 s1');
  });

  it('steps several shapes past the next one over or under them', () => {
    const doc = board(5);
    doc.arrangeShapes(['s0', 's1'], 'forward');
    expect(order(doc)).toBe('s2 s0 s1 s3 s4');
    doc.arrangeShapes(['s1', 's4'], 'backward');
    expect(order(doc)).toBe('s2 s0 s1 s4 s3');
  });

  it('steps past shapes that lie elsewhere on the board, or are hidden', () => {
    const doc = board(1);
    for (let i = 0; i < 20; i++) doc.addShape({ ...rect(`far${i}`), x: 500 + i * 50 });
    doc.addShape({ ...rect('unseen'), hidden: true });
    doc.addShape({ ...rect('over'), x: 5 });

    doc.arrangeShapes(['s0'], 'forward');
    expect(ids(doc).slice(-2)).toEqual(['over', 's0']);
    doc.arrangeShapes(['s0'], 'backward');
    expect(ids(doc).slice(-2)).toEqual(['s0', 'over']);
  });

  it('writes nothing when nothing would change', () => {
    const doc = board(3);
    let writes = 0;
    doc.yDoc.on('update', () => (writes += 1));
    doc.arrangeShapes(['s2'], 'front');
    doc.arrangeShapes(['s2'], 'forward');
    doc.arrangeShapes(['s0', 's1'], 'back');
    doc.arrangeShapes(['s0'], 'backward');
    doc.arrangeShapes([], 'front');
    expect(writes).toBe(0);
  });

  it('leaves a locked shape where it is', () => {
    const doc = board(3);
    doc.updateShape('s0', { locked: true });
    doc.arrangeShapes(['s0'], 'front');
    expect(order(doc)).toBe('s0 s1 s2');
  });

  it('takes what stands in a frame along with it, and keeps it above the frame', () => {
    const doc = board(1);
    doc.addShape(createFrame({ id: 'frame', x: 0, y: 0, width: 100, height: 100 }));
    doc.addShape({ ...rect('in1'), frameId: 'frame' });
    doc.addShape({ ...rect('in2'), frameId: 'frame' });
    doc.addShape(rect('top'));

    doc.arrangeShapes(['in2'], 'back');
    expect(order(doc)).toBe('s0 frame in2 in1 top');
    doc.arrangeShapes(['frame'], 'front');
    expect(order(doc)).toBe('s0 top frame in2 in1');
    doc.arrangeShapes(['frame'], 'back');
    expect(order(doc)).toBe('frame in2 in1 s0 top');
  });

  it('is one undo step', () => {
    const doc = board(4);
    doc.breakUndoGroup();
    doc.arrangeShapes(['s0', 's1'], 'front');
    doc.undo();
    expect(order(doc)).toBe('s0 s1 s2 s3');
  });
});
