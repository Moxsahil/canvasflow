import { describe, expect, it } from 'vitest';
import { createActor, type Actor } from 'xstate';
import type { Shape } from '@canvasflow/canvas-engine';
import type { Tool } from '@/tools/tool';
import { NOTE_SWATCHES } from '@/properties/palette';
import { dealColor, RANDOM_COLORS } from './random-colors';
import { toolMachine } from './tool-machine';
import { DEFAULT_ITEM_STYLE } from './tool-machine.types';

const PRESS = {
  type: 'POINTER_DOWN',
  button: 0,
  shiftKey: false,
  hitShapeId: null,
  hitHandle: null,
  hitVertex: null,
} as const;

function board(randomColors = true) {
  const actor = createActor(toolMachine).start();
  actor.send({ type: 'SET_RANDOM_COLORS', enabled: randomColors });
  return actor;
}

/** Draws a closed box with `tool` and returns what was made, and every colour it was seen in. */
function draw(actor: Actor<typeof toolMachine>, tool: Tool): { shape: Shape; seen: Set<string> } {
  const committed: Shape[] = [];
  const seen = new Set<string>();
  const subscription = actor.on('shape.committed', (event) => committed.push(event.shape));
  actor.send({ type: 'SELECT_TOOL', tool });
  actor.send({ ...PRESS, point: { x: 0, y: 0 } });
  const corners =
    tool === 'sketch'
      ? [
          [200, 0],
          [200, 150],
          [0, 150],
          [0, 0],
        ]
      : [[200, 150]];
  let from = [0, 0];
  for (const to of corners) {
    for (let step = 1; step <= 10; step++) {
      const point = {
        x: from[0]! + ((to[0]! - from[0]!) * step) / 10,
        y: from[1]! + ((to[1]! - from[1]!) * step) / 10,
      };
      actor.send({ type: 'POINTER_MOVE', point, screenDelta: { x: 0, y: 0 } });
      const drawn = actor.getSnapshot().context.newElement;
      if (drawn) seen.add(drawn.strokeColor);
    }
    from = to;
  }
  actor.send({ type: 'POINTER_UP', point: { x: from[0]!, y: from[1]! } });
  subscription.unsubscribe();
  const shape = committed[0];
  if (!shape) throw new Error(`${tool} committed nothing`);
  return { shape, seen };
}

describe('random colours', () => {
  it('gives each new shape a colour unlike the four before it', () => {
    const actor = board();
    const tools: Tool[] = ['rectangle', 'rectangle', 'diamond', 'ellipse', 'geo', 'arrow', 'line'];
    const colors = [...tools, ...tools, ...tools].map(
      (tool) => draw(actor, tool).shape.strokeColor,
    );
    colors.forEach((color, index) => {
      expect(RANDOM_COLORS).toContain(color);
      expect(colors.slice(Math.max(0, index - 4), index)).not.toContain(color);
    });
  });

  it('tints the inside of a shape with its own colour, and leaves arrows unfilled', () => {
    const actor = board();
    const { shape } = draw(actor, 'rectangle');
    expect(shape.fillColor).toBe(`${shape.strokeColor}33`);
    expect(draw(actor, 'arrow').shape.fillColor).toBeNull();
  });

  it('gives a note its paper from the note colours, and leaves its ink alone', () => {
    const { shape } = draw(board(), 'note');
    expect(NOTE_SWATCHES.map((swatch) => swatch.value)).toContain(shape.fillColor);
    expect(shape.strokeColor).toBe(DEFAULT_ITEM_STYLE.strokeColor);
  });

  it('keeps one colour through a whole sketched shape', () => {
    const { shape, seen } = draw(board(), 'sketch');
    expect(shape.kind).toBe('rectangle');
    expect([...seen]).toEqual([shape.strokeColor]);
    expect(RANDOM_COLORS).toContain(shape.strokeColor);
  });

  it('leaves the pen, and the style in the panel, as they were', () => {
    const actor = board();
    draw(actor, 'rectangle');
    expect(draw(actor, 'freehand').shape.strokeColor).toBe(DEFAULT_ITEM_STYLE.strokeColor);
    expect(actor.getSnapshot().context.itemStyle).toEqual(DEFAULT_ITEM_STYLE);
  });

  it('draws in the panel’s colour while off', () => {
    const { shape } = draw(board(false), 'rectangle');
    expect(shape.strokeColor).toBe(DEFAULT_ITEM_STYLE.strokeColor);
    expect(shape.fillColor).toBeNull();
  });

  it('still deals a colour when every one of them is recent', () => {
    expect(dealColor(['a', 'b'], ['a', 'b'], () => 0.99)).toBe('b');
  });
});
