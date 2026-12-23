import { describe, expect, it } from 'vitest';
import {
  createDiamond,
  createFrame,
  createGeo,
  createJunction,
  createRectangle,
  createText,
  type Shape,
} from '@canvasflow/canvas-engine';
import { t } from '../i18n';
import { flowShapeName } from './flow-names';

describe('flowShapeName', () => {
  it('reads the words on a shape, on one line', () => {
    const box = createRectangle({
      id: 'a',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      label: 'Check\n  stock ',
    });
    expect(flowShapeName(box, t)).toBe('Check stock');
    const text = createText({ id: 't', x: 0, y: 0, text: 'Payments' }) as Shape;
    expect(flowShapeName(text, t)).toBe('Payments');
    const frame = {
      ...createFrame({ id: 'f', x: 0, y: 0, width: 10, height: 10 }),
      name: 'Backend',
    };
    expect(flowShapeName(frame as Shape, t)).toBe('Backend');
  });

  it('says what kind of shape one with no words is', () => {
    expect(flowShapeName(createDiamond({ id: 'd', x: 0, y: 0, width: 10, height: 10 }), t)).toBe(
      'Diamond',
    );
    const cylinder = createGeo({ id: 'g', x: 0, y: 0, width: 10, height: 10, geo: 'cylinder' });
    expect(flowShapeName(cylinder, t)).toBe('Cylinder');
  });

  it('reads words that are not a string as none', () => {
    const box = { ...createRectangle({ id: 'a', x: 0, y: 0, width: 10, height: 10 }), label: 7 };
    expect(flowShapeName(box as unknown as Shape, t)).toBe('Rectangle');
  });

  it('calls the dot an arrow forks at a branch point', () => {
    expect(flowShapeName(createJunction({ id: 'j', centre: { x: 0, y: 0 } }), t)).toBe(
      'Branch point',
    );
  });

  it('calls an end attached to nothing the outside', () => {
    expect(flowShapeName(undefined, t)).toBe('Outside');
  });
});
