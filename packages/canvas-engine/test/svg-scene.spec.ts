import { describe, expect, it } from 'vitest';
import { renderSceneToSvgString } from '../src/renderers/svg-scene';
import { EmptySceneError } from '../src/export/export-scene';
import { createRectangle } from '../src/shapes/rectangle';
import { createText } from '../src/shapes/text';
import { createImage } from '../src/shapes/image';
import { createArrow } from '../src/shapes/arrow';
import { createFreehand } from '../src/shapes/freehand';
import { DARK_INK_COLOR, DEFAULT_STROKE_COLOR, strokeColorFor } from '../src/shapes/style';

const rect = (over: Partial<Parameters<typeof createRectangle>[0]> = {}) =>
  createRectangle({ id: 'r1', x: 0, y: 0, width: 100, height: 50, seed: 1, ...over });

describe('renderSceneToSvgString', () => {
  it('produces a standalone svg sized to the content plus padding', () => {
    const svg = renderSceneToSvgString([rect()], { padding: 10 });
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('width="120"');
    expect(svg).toContain('height="70"');
    expect(svg).toContain('viewBox="0 0 120 70"');
  });

  it('grows the declared size with scale but keeps the viewBox in world units', () => {
    // SVG is resolution-independent: 3× means a larger natural size, not more
    // pixels, so the geometry must not change.
    const svg = renderSceneToSvgString([rect()], { padding: 10, scale: 3 });
    expect(svg).toContain('width="360"');
    expect(svg).toContain('height="210"');
    expect(svg).toContain('viewBox="0 0 120 70"');
  });

  it('offsets content by its own bounds, wherever it sits in the world', () => {
    const near = renderSceneToSvgString([rect({ x: 0, y: 0 })], { padding: 10 });
    const far = renderSceneToSvgString([rect({ id: 'r1', x: 5000, y: -3000 })], { padding: 10 });
    expect(near).toContain('transform="translate(10 10)"');
    expect(far).toContain('transform="translate(-4990 3010)"');
    // Same drawing, same declared size — only the translate differs.
    expect(far).toContain('viewBox="0 0 120 70"');
  });

  it('paints a background rect only when asked', () => {
    expect(renderSceneToSvgString([rect()], { backgroundColor: '#fffce8' })).toContain(
      'fill="#fffce8"',
    );
    const transparent = renderSceneToSvgString([rect()]);
    expect(transparent).not.toContain('<rect x="0" y="0"');
  });

  it('draws a rectangle as stroked paths', () => {
    const svg = renderSceneToSvgString([rect({ strokeColor: '#e03131' })]);
    expect(svg).toContain('<path d="');
    expect(svg).toContain('stroke="#e03131"');
    expect(svg).toContain('fill="none"');
  });

  it('carries a hatched fill as its own path', () => {
    const svg = renderSceneToSvgString([rect({ fillColor: '#a5d8ff' })]);
    expect(svg).toContain('#a5d8ff');
  });

  it('expresses opacity as a group attribute', () => {
    const svg = renderSceneToSvgString([rect({ opacity: 50 })]);
    expect(svg).toContain('<g opacity="0.5">');
  });

  it('renders text as <text>, one element per line, escaping markup', () => {
    const svg = renderSceneToSvgString([
      createText({
        id: 't1',
        x: 5,
        y: 5,
        text: 'a < b & "c"\nsecond',
        fontSize: 20,
        textAlign: 'center',
        strokeColor: '#1e1e1e',
      }),
    ]);
    expect(svg).toContain('a &lt; b &amp; &quot;c&quot;');
    expect(svg).toContain('>second<');
    expect(svg).toContain('text-anchor="middle"');
    // Matches the canvas renderer's textBaseline = 'top'.
    expect(svg).toContain('dominant-baseline="text-before-edge"');
    // Second line one line-height down (20 * 1.2).
    expect(svg).toContain('y="29"');
  });

  it('adds arrowhead markers to an arrow', () => {
    const svg = renderSceneToSvgString([
      createArrow({
        id: 'a1',
        x: 0,
        y: 0,
        points: [
          [0, 0],
          [100, 0],
        ],
        endArrowhead: 'triangle',
        startArrowhead: 'circle',
        seed: 1,
      }),
    ]);
    expect(svg).toContain('<circle');
    // The filled triangle marker, stroked as well as filled so it covers the
    // end of the line beneath its tip.
    expect(svg).toMatch(/<path d="M [^"]+ Z" fill="#[0-9a-f]+" stroke="#[0-9a-f]+" stroke-width/);
  });

  describe('a labelled arrow', () => {
    const labelled = (label: string) =>
      createArrow({
        id: 'a1',
        x: 0,
        y: 0,
        points: [
          [0, 0],
          [100, 0],
        ],
        label,
        seed: 1,
      });

    it('writes the label as text, centred on the arrow', () => {
      const svg = renderSceneToSvgString([labelled('north')]);

      expect(svg).toContain('>north</text>');
      expect(svg).toContain('text-anchor="middle"');
    });

    it('clips the line so the label sits in a gap, as it does on the board', () => {
      const svg = renderSceneToSvgString([labelled('north')]);

      expect(svg).toContain('<clipPath id="arrow-label-a1">');
      // Two subpaths under the even-odd rule: everything the arrow paints,
      // and the label's box, which the rule turns into the hole.
      expect(svg).toMatch(/<path clip-rule="evenodd" d="M[^"]+Z M[^"]+Z"\/>/);
      expect(svg).toContain('clip-path="url(#arrow-label-a1)"');
    });

    it('leaves an unlabelled arrow with no clip and no text', () => {
      const svg = renderSceneToSvgString([labelled('')]);

      expect(svg).not.toContain('clipPath');
      expect(svg).not.toContain('<text');
    });

    it('splits a multi-line label into one element per line', () => {
      const svg = renderSceneToSvgString([labelled('north\nby north')]);

      expect(svg).toContain('>north</text>');
      expect(svg).toContain('>by north</text>');
    });
  });

  describe('pencil strokes', () => {
    const wave = (over: Partial<Parameters<typeof createFreehand>[0]> = {}) =>
      createFreehand({
        id: 'f1',
        x: 0,
        y: 0,
        points: [
          [0, 0],
          [10, 10],
          [20, 0],
          [30, 10],
        ],
        strokeWidth: 4,
        seed: 1,
        ...over,
      });

    it('draws the ink as one filled outline, with no joins to show', () => {
      for (const simulatePressure of [false, true]) {
        const svg = renderSceneToSvgString([wave({ simulatePressure })]);
        expect(svg.match(/<path /g)).toHaveLength(1);
        expect(svg).toMatch(/<path d="M[^"]+Z" fill="#/);
        expect(svg).not.toContain('stroke-width=');
      }
    });

    it('tapers the outline only when asked to', () => {
      const constant = renderSceneToSvgString([wave({ simulatePressure: false })]);
      const tapered = renderSceneToSvgString([wave({ simulatePressure: true })]);
      expect(tapered).not.toBe(constant);
    });

    it('draws a dashed stroke as a line through the dashes', () => {
      const svg = renderSceneToSvgString([wave({ strokeStyle: 'dashed' })]);
      expect(svg).toContain('fill="none"');
      expect(svg).toContain('stroke-dasharray="');
    });
  });

  it('marks dashed strokes with a dash array', () => {
    const svg = renderSceneToSvgString([rect({ strokeStyle: 'dashed' })]);
    expect(svg).toContain('stroke-dasharray="');
  });

  it('refuses an empty scene', () => {
    expect(() => renderSceneToSvgString([])).toThrow(EmptySceneError);
  });
});

describe('theme', () => {
  it('paints the default stroke as ink on a dark board, and as itself on a light one', () => {
    const light = renderSceneToSvgString([rect()], {});
    const dark = renderSceneToSvgString([rect()], { darkMode: true });

    expect(light).toContain(DEFAULT_STROKE_COLOR);
    expect(light).not.toContain(DARK_INK_COLOR);
    expect(dark).toContain(DARK_INK_COLOR);
    expect(dark).not.toContain(DEFAULT_STROKE_COLOR);
  });

  it('leaves a chosen colour alone, so a red shape exports red in either theme', () => {
    const chosen = '#e03131';
    for (const darkMode of [false, true]) {
      expect(renderSceneToSvgString([rect({ strokeColor: chosen })], { darkMode })).toContain(
        chosen,
      );
    }
  });
});

describe('strokeColorFor', () => {
  it('swaps only the default, and only in the dark', () => {
    expect(strokeColorFor(DEFAULT_STROKE_COLOR, true)).toBe(DARK_INK_COLOR);
    expect(strokeColorFor(DEFAULT_STROKE_COLOR, false)).toBe(DEFAULT_STROKE_COLOR);
    expect(strokeColorFor('#1971c2', true)).toBe('#1971c2');
    expect(strokeColorFor('#1971c2', false)).toBe('#1971c2');
  });
});

describe('image reflection in SVG exports', () => {
  const bitmap = 'data:image/png;base64,original-pixels';
  const image = createImage({
    id: 'image',
    x: 10,
    y: 20,
    width: 100,
    height: 50,
    fileId: 'bitmap',
    mimeType: 'image/png',
    naturalWidth: 200,
    naturalHeight: 100,
  });
  const options = { imageDataUrls: new Map([['bitmap', bitmap]]) };

  it.each([
    [true, false, '-1 1'],
    [false, true, '1 -1'],
    [true, true, '-1 -1'],
  ] as const)('reflects flipX=%s flipY=%s around the bitmap center only', (flipX, flipY, scale) => {
    const svg = renderSceneToSvgString(
      [
        { ...image, flipX, flipY, opacity: 50 },
        { ...image, id: 'next-image', x: 120 },
      ],
      options,
    );
    const images = svg.match(/<image [^<>]+\/>/g)!;

    expect(images).toHaveLength(2);
    expect(images[0]).toContain('x="10" y="20" width="100" height="50"');
    expect(images[0]).toContain(`transform="translate(60 45) scale(${scale}) translate(-60 -45)"`);
    expect(images[0]).toContain(`href="${bitmap}"`);
    expect(images[0]).toContain('preserveAspectRatio="none"');
    expect(images[1]).not.toContain('transform=');
    expect(svg).toContain('<g opacity="0.5"><image');
  });

  it('does not add a reflection for absent or false flags', () => {
    for (const shape of [image, { ...image, flipX: false, flipY: false }]) {
      const svg = renderSceneToSvgString([shape], options);
      expect(svg.match(/<image [^<>]+\/>/)![0]).not.toContain('transform=');
    }
  });

  it('leaves the unresolved-image placeholder unchanged', () => {
    const plain = renderSceneToSvgString([image]);
    const flipped = renderSceneToSvgString([{ ...image, flipX: true, flipY: true }]);
    expect(flipped).toBe(plain);
  });
});
