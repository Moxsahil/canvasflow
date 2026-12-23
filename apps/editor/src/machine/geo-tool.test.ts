import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import { geoDefaultSize, type GeoShape, type Shape } from '@canvasflow/canvas-engine';
import { toolMachine } from './tool-machine';
import { styleSections } from '../properties/style-sections';
import { TOOL_TO_SHAPE_KIND } from '../tools/tool';

function shapesTool(geo?: GeoShape['geo']) {
  const actor = createActor(toolMachine).start();
  const committed: Shape[] = [];
  actor.on('shape.committed', (event) => committed.push(event.shape));
  if (geo) actor.send({ type: 'SET_ITEM_STYLE', style: { geo } });
  actor.send({ type: 'SELECT_TOOL', tool: 'geo' });
  return { actor, committed };
}

function press(actor: ReturnType<typeof shapesTool>['actor'], x: number, y: number) {
  actor.send({
    type: 'POINTER_DOWN',
    point: { x, y },
    button: 0,
    shiftKey: false,
    hitShapeId: null,
    hitHandle: null,
    hitVertex: null,
  });
}

describe('the shapes tool', () => {
  it('draws the outline last picked, dragged out like a box', () => {
    const { actor, committed } = shapesTool('star');
    press(actor, 300, 300);
    actor.send({ type: 'POINTER_MOVE', point: { x: 100, y: 200 }, screenDelta: { x: 0, y: 0 } });
    actor.send({ type: 'POINTER_UP', point: { x: 100, y: 200 } });

    expect(committed).toHaveLength(1);
    expect(committed[0]).toMatchObject({
      kind: 'geo',
      geo: 'star',
      x: 100,
      y: 200,
      width: 200,
      height: 100,
    });
    expect(actor.getSnapshot().context.activeTool).toBe('select');
  });

  it('starts out drawing triangles', () => {
    const { actor, committed } = shapesTool();
    press(actor, 0, 0);
    actor.send({ type: 'POINTER_MOVE', point: { x: 80, y: 80 }, screenDelta: { x: 0, y: 0 } });
    actor.send({ type: 'POINTER_UP', point: { x: 80, y: 80 } });
    expect(committed[0]).toMatchObject({ kind: 'geo', geo: 'triangle' });
  });

  it('puts an outline down at its own proportions when tapped', () => {
    const { actor, committed } = shapesTool('arrow-up');
    actor.send({ type: 'SET_TAP_TO_PLACE', enabled: true });
    press(actor, 200, 100);
    actor.send({ type: 'POINTER_UP', point: { x: 201, y: 101 } });

    const [width, height] = geoDefaultSize('arrow-up');
    const shape = committed[0] as GeoShape;
    expect(shape).toMatchObject({ kind: 'geo', geo: 'arrow-up', width, height });
    expect(shape.x + shape.width / 2).toBe(200);
    expect(shape.y + shape.height / 2).toBe(100);
  });

  it('draws a curved outline the same way', () => {
    const { actor, committed } = shapesTool('cloud');
    press(actor, 0, 0);
    actor.send({ type: 'POINTER_MOVE', point: { x: 180, y: 120 }, screenDelta: { x: 0, y: 0 } });
    actor.send({ type: 'POINTER_UP', point: { x: 180, y: 120 } });
    expect(committed[0]).toMatchObject({ kind: 'geo', geo: 'cloud', width: 180, height: 120 });
  });

  it('leaves the Corners setting out where there are no corners to round', () => {
    const kinds = [TOOL_TO_SHAPE_KIND.geo];
    expect(styleSections(kinds, { fillColor: null }, false, false, true).corners).toBe(false);
    expect(styleSections(kinds, { fillColor: null }, false, false, false).corners).toBe(true);
  });

  it('is offered a fill and corners, as a diamond is', () => {
    const sections = styleSections([TOOL_TO_SHAPE_KIND.geo], { fillColor: '#ffcc00' });
    expect(sections.fill).toBe(true);
    expect(sections.fillPattern).toBe(true);
    expect(sections.corners).toBe(true);
    expect(sections.stroke).toBe(true);
  });
});

describe('styleSections for a branch point', () => {
  it('offers its colour and nothing a dot does not have', () => {
    const sections = styleSections(['junction'], { fillColor: null });
    expect(sections).toMatchObject({
      strokeColour: true,
      stroke: false,
      strokeTreatments: false,
      fill: false,
      corners: false,
      arrow: false,
    });
  });
});
