import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Shape } from '@canvasflow/canvas-engine';
import { DEFAULT_ITEM_STYLE, type ItemStyle } from '../machine/tool-machine.types';
import type { BlockChoices } from '../blocks/BlockRows';
import { PropertiesPanel } from './PropertiesPanel';

const noop = () => {};
const layerActions = {
  onSendToBack: noop,
  onSendBackward: noop,
  onBringForward: noop,
  onBringToFront: noop,
};

function render(
  shapeKinds: Shape['kind'][],
  style: Partial<ItemStyle> = {},
  canReorder = true,
  bucket = false,
): string {
  return renderToString(
    <PropertiesPanel
      style={{ ...DEFAULT_ITEM_STYLE, ...style }}
      shapeKinds={shapeKinds}
      canReorder={canReorder}
      onStyleChange={noop}
      layerActions={layerActions}
      darkMode={false}
      bucket={bucket}
    />,
  );
}

/** The panel's sections, by name, in the order they are drawn. */
function sections(html: string): string[] {
  return [...html.matchAll(/<section aria-label="([^"]+)"/g)].map((match) => match[1]!);
}

/** The opening tag of the control labelled `label`, attribute order aside. */
function tagLabelled(html: string, label: string): string {
  return (
    html
      .split('<')
      .find((part) => part.includes(`aria-label="${label}"`))
      ?.slice(0, 400) ?? ''
  );
}

describe('PropertiesPanel', () => {
  it('gives a rectangle its stroke, fill, shape and layer sections', () => {
    expect(sections(render(['rectangle']))).toEqual(['Stroke', 'Fill', 'Shape', 'Layer']);
  });

  it('gives text its own section, and none of the shape ones', () => {
    const html = render(['text']);
    expect(sections(html)).toEqual(['Text', 'Layer']);
    expect(html).toContain('aria-label="Font size"');
    expect(html).toContain('aria-label="Text colour: ');
  });

  it('gives an arrow its type and both ends, and no fill', () => {
    const html = render(['arrow'], { startArrowhead: 'none', endArrowhead: 'triangle' });
    expect(sections(html)).toEqual(['Stroke', 'Shape', 'Arrow', 'Layer']);
    expect(html).toContain('aria-label="Start arrowhead: None"');
    expect(html).toContain('aria-label="End arrowhead: Triangle"');
  });

  it('gives a hand-drawn stroke pressure instead of dashes and a look', () => {
    const html = render(['freehand']);
    expect(html).toContain('aria-label="Pressure"');
    expect(html).not.toContain('aria-label="Stroke dash"');
    expect(html).not.toContain('aria-label="Look"');
  });

  it('falls back to what a mixed selection shares', () => {
    // A rectangle has a fill; an arrow does not, so the pair shows none.
    expect(sections(render(['rectangle', 'arrow']))).toEqual(['Stroke', 'Shape', 'Layer']);
  });

  it('marks the choice in effect in each segmented control', () => {
    const html = render(['rectangle'], { strokeStyle: 'dashed', edges: 'round' });
    expect(tagLabelled(html, 'Dashed')).toContain('aria-checked="true"');
    expect(tagLabelled(html, 'Solid')).toContain('aria-checked="false"');
    expect(tagLabelled(html, 'Round')).toContain('aria-checked="true"');
  });

  it('shows no fill as None, and hides the pattern until there is a fill to hatch', () => {
    const empty = render(['rectangle'], { fillColor: null });
    expect(empty).toContain('aria-label="Fill colour: none"');
    expect(empty).not.toContain('aria-label="Fill pattern"');

    const filled = render(['rectangle'], { fillColor: '#a5d8ff' });
    expect(filled).toContain('aria-label="Fill pattern"');
  });

  it('writes the stroke weight out, and stops the stepper at either end', () => {
    const thinnest = render(['rectangle'], { strokeWidth: 1 });
    expect(thinnest).toContain('1 px');
    expect(tagLabelled(thinnest, 'Thinner')).toContain('disabled=""');
    expect(tagLabelled(thinnest, 'Thicker')).not.toContain('disabled=""');
  });

  it('offers arranging only when one shape is selected', () => {
    expect(render(['rectangle'], {}, true)).toContain('aria-label="Bring to front"');
    expect(render(['rectangle'], {}, false)).not.toContain('aria-label="Bring to front"');
  });

  it('gives the bucket only the fill it pours and its opacity', () => {
    const html = render([], { fillColor: '#b2f2bb' }, false, true);
    expect(sections(html)).toEqual(['Fill', 'Layer']);
    expect(html).toContain('aria-label="Fill colour: #b2f2bb"');
    expect(html).toContain('aria-label="Fill pattern"');
    expect(html).not.toContain('Stroke colour');
  });
});

describe('words written in shapes', () => {
  it('adds a Text section, after the shape’s own, for shapes that have words', () => {
    const html = renderToString(
      <PropertiesPanel
        style={DEFAULT_ITEM_STYLE}
        shapeKinds={['rectangle']}
        canReorder
        onStyleChange={noop}
        layerActions={layerActions}
        darkMode={false}
        hasText
      />,
    );
    const drawn = sections(html);
    expect(drawn).toContain('Text');
    expect(drawn).toContain('Stroke');
    expect(drawn.indexOf('Text')).toBeGreaterThan(drawn.indexOf('Stroke'));
    expect(sections(render(['rectangle']))).not.toContain('Text');
  });
});

describe('turning a shape into another', () => {
  const panel = (outline: 'cloud' | null, onReshape?: () => void) =>
    renderToString(
      <PropertiesPanel
        style={DEFAULT_ITEM_STYLE}
        shapeKinds={['geo']}
        canReorder
        onStyleChange={noop}
        layerActions={layerActions}
        darkMode={false}
        shapeOutline={outline}
        onReshape={onReshape}
      />,
    );

  it('offers the selection’s outline in the Shape section, named and drawn', () => {
    const html = panel('cloud', noop);
    expect(html).toContain('aria-label="Shape type: Cloud"');
    expect(html.indexOf('aria-label="Shape type: Cloud"')).toBeGreaterThan(
      html.indexOf('aria-label="Shape"'),
    );
  });

  it('offers nothing to turn when there is no selection to turn', () => {
    expect(panel(null, noop)).not.toContain('Shape type');
    expect(panel('cloud')).not.toContain('Shape type');
  });
});

describe('PropertiesPanel for a quote, a date and code', () => {
  const panel = (value: BlockChoices['value'], onPickDay?: () => void) =>
    renderToString(
      <PropertiesPanel
        style={DEFAULT_ITEM_STYLE}
        shapeKinds={['text']}
        canReorder
        onStyleChange={noop}
        layerActions={layerActions}
        darkMode={false}
        block={{ value, onChange: noop, onPickDay }}
      />,
    );

  it('gives code its language and line numbers, and no font or colour to change', () => {
    const html = panel({ type: 'code', language: 'python', numbers: true });
    expect(sections(html)).toEqual(['Code block', 'Layer']);
    expect(html).toContain('Python');
    expect(html).toContain('Hide line numbers');
    expect(html).toContain('aria-label="Font size"');
    expect(html).not.toContain('aria-label="Text colour: ');
    expect(html).not.toContain('Text align');
  });

  it('gives a date its day only when there is one date to change', () => {
    const date = { type: 'date', day: '2026-12-17', format: 'iso' } as const;
    expect(sections(panel(date, noop))).toEqual(['Date', 'Layer']);
    expect(panel(date, noop)).toContain('Dec 17, 2026');
    expect(panel(date)).not.toContain('Dec 17, 2026');
  });

  it('gives a quote what text has, less the alignment', () => {
    const html = panel({ type: 'quote' });
    expect(sections(html)).toEqual(['Quote', 'Layer']);
    expect(html).toContain('aria-label="Text colour: ');
    expect(html).not.toContain('Text align');
  });
});
