import { describe, expect, it } from 'vitest';
import { SpatialIndex, createText, createRectangle, type Shape } from '@canvasflow/canvas-engine';
import { boxesInReach, boxesOn } from './ListTicks';

const BOARD = { width: 800, height: 600 };
const CAMERA = { x: 0, y: 0, zoom: 1 };

const list = createText({ id: 'list', x: 100, y: 100, text: '☐ milk\n☑ eggs\nand bread' });

function reach(shapes: Shape[], camera = CAMERA) {
  const index = new SpatialIndex();
  index.rebuild(shapes);
  return boxesInReach(boxesOn(shapes, null), shapes, index, camera, BOARD).map((box) => box.line);
}

describe('the checkboxes on the board', () => {
  it('finds every box with its words, but none in the shape open for typing', () => {
    expect(boxesOn([list], null).map((box) => [box.line, box.checked, box.text])).toEqual([
      [0, false, 'milk'],
      [1, true, 'eggs'],
    ]);
    expect(boxesOn([list], 'list')).toEqual([]);
  });

  it('offers those on screen and big enough to press', () => {
    expect(reach([list])).toEqual([0, 1]);
    expect(reach([list], { x: 2000, y: 0, zoom: 1 })).toEqual([]);
    expect(reach([list], { x: 0, y: 0, zoom: 0.2 })).toEqual([]);
  });

  it('leaves a box with a filled shape over it to that shape', () => {
    const cover = createRectangle({
      id: 'cover',
      x: 80,
      y: 80,
      width: 200,
      height: 200,
      fillColor: '#ffc9c9',
    });
    expect(reach([list, cover])).toEqual([]);
    expect(reach([cover, list])).toEqual([0, 1]);
  });
});
