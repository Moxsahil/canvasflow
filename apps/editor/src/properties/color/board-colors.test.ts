import { createRectangle, type Shape } from '@canvasflow/canvas-engine';
import { describe, expect, it } from 'vitest';
import { boardColors } from './board-colors';

const box = (over: Partial<Shape>) =>
  ({
    ...createRectangle({ id: 'box', x: 0, y: 0, width: 10, height: 10 }),
    fillColor: null,
    ...over,
  }) as Shape;

describe('boardColors', () => {
  it('lists outlines, fills and words, the most used first', () => {
    const shapes = [
      box({ strokeColor: '#111111', fillColor: '#222222' }),
      box({ strokeColor: '#222222', textColor: '#333333' } as Partial<Shape>),
    ];
    expect(boardColors(shapes)).toEqual(['#222222', '#111111', '#333333']);
  });

  it('counts a colour once however it is written, and leaves out none', () => {
    expect(boardColors([box({ strokeColor: '#ABCDEF' }), box({ strokeColor: '#abcdef' })])).toEqual(
      ['#abcdef'],
    );
  });

  it('passes over hidden shapes and pictures', () => {
    const shapes = [
      box({ id: 'hidden', strokeColor: '#111111', hidden: true }),
      box({ strokeColor: '#222222', kind: 'image' } as Partial<Shape>),
    ];
    expect(boardColors(shapes)).toEqual([]);
  });

  it('stops at one row', () => {
    const shapes = Array.from({ length: 12 }, (_, i) => box({ strokeColor: `#0000${i + 10}` }));
    expect(boardColors(shapes)).toHaveLength(8);
  });
});
