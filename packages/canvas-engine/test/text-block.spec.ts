import * as Y from 'yjs';
import { describe, expect, it } from 'vitest';
import { shapeToYMap, yMapToShape } from '../src/document/yjs-shape.js';
import { renderSceneToSvgString } from '../src/renderers/svg-scene.js';
import { renderStaticScene } from '../src/renderers/static.js';
import { sanitizeShape } from '../src/sanitize/sanitize-shape.js';
import { findTextMatches, matchRects, searchableText } from '../src/search/find-text.js';
import { shapeBounds } from '../src/shapes/bounds.js';
import { canHoldList, listBoxes } from '../src/shapes/list-boxes.js';
import { CODE_LANGUAGES, codeTokens, type CodeLanguage } from '../src/shapes/code-tokens.js';
import {
  isBlock,
  isDay,
  readTextBlock,
  textBlockLayout,
  type BlockShape,
  type TextBlock,
} from '../src/shapes/text-block.js';
import { createText, textBoundsEstimate } from '../src/shapes/text.js';

const CODE: TextBlock = { type: 'code', language: 'javascript', numbers: true };

function block(value: TextBlock, text = 'one\ntwo', scale = 1): BlockShape {
  return createText({ id: 'b', x: 100, y: 50, text, scale, block: value }) as BlockShape;
}

/** What each word of a code is coloured, by the word. */
function colours(code: string, language: CodeLanguage): Record<string, string> {
  return Object.fromEntries(
    codeTokens(code, language).flatMap((line) => line.map((it) => [it.text.trim(), it.color])),
  );
}

describe('code colouring', () => {
  it('keeps every letter where it was, in every language, however broken the code', () => {
    const code = [
      'const a = "one"; // two',
      '/* three',
      ' four */ fn(`x ${y}`) {[(1.5)]}',
      '<p class="a',
      'b">é😀，"not closed',
      "#x '''  <!-- ",
      '',
    ].join('\n');
    for (const language of Object.keys(CODE_LANGUAGES) as CodeLanguage[]) {
      const lines = code.split('\n');
      const tokens = codeTokens(code, language);
      expect(tokens).toHaveLength(lines.length);
      tokens.forEach((line, i) => {
        let end = 0;
        let left = lines[i]!;
        for (const { text, start } of line) {
          expect(start).toBeGreaterThanOrEqual(end);
          expect(lines[i]!.slice(start, start + text.length)).toBe(text);
          end = start + text.length;
          left = left.slice(0, start) + ' '.repeat(text.length) + left.slice(end);
        }
        // Nothing but spaces goes undrawn.
        expect(left.trim()).toBe('');
      });
    }
  });

  it('tells words, strings, numbers, calls and comments apart', () => {
    const js = colours('return total(items, 2, "a") // sum', 'javascript');
    expect(js.return).toBe('#c586c0');
    expect(js.total).toBe('#dcdcaa');
    expect(js.items).toBe('#9cdcfe');
    expect(js['2']).toBe('#b5cea8');
    expect(js['"a"']).toBe('#ce9178');
    expect(js['// sum']).toBe('#6a9955');
    expect(colours('SELECT id FROM t -- x', 'sql').SELECT).toBe('#569cd6');
    expect(colours('{"a": "b"}', 'json')).toMatchObject({ '"a"': '#9cdcfe', '"b"': '#ce9178' });
    expect(colours('<a href="x">hi</a>', 'html')).toMatchObject({
      a: '#569cd6',
      href: '#9cdcfe',
      '"x"': '#ce9178',
      hi: '#d4d4d4',
    });
    expect(colours('.box { color: red; }', 'css')).toMatchObject({
      '.box': '#d7ba7d',
      color: '#9cdcfe',
      red: '#ce9178',
    });
  });

  it('carries a comment and a long string over lines', () => {
    const [, second] = codeTokens('/* a\nb */ c', 'java');
    expect(second![0]).toMatchObject({ text: 'b */', color: '#6a9955' });
    expect(codeTokens('"""\nx\n"""', 'python')[1]![0]!.color).toBe('#ce9178');
  });
});

describe('blocks', () => {
  it('reads only what a block can be', () => {
    expect(readTextBlock({ type: 'quote', more: 1 })).toEqual({ type: 'quote' });
    expect(readTextBlock({ type: 'date', day: '2027-01-05', format: 'x' })).toEqual({
      type: 'date',
      day: '2027-01-05',
      format: 'short',
    });
    expect(readTextBlock({ type: 'date', day: '2027-02-30' })).toBeNull();
    expect(readTextBlock({ type: 'code', language: 'constructor' })).toEqual({
      type: 'code',
      language: 'text',
      numbers: true,
    });
    expect(readTextBlock('quote')).toBeNull();
    expect(isDay('2028-02-29')).toBe(true);
  });

  it('is kept by the document and by the clipboard', () => {
    const shape = block(CODE);
    const map = shapeToYMap(shape);
    new Y.Doc().getArray('shapes').push([map]);
    expect(yMapToShape(map)).toMatchObject({ text: 'one\ntwo', block: CODE });
    expect(sanitizeShape(JSON.parse(JSON.stringify(shape)), () => 'n')).toMatchObject({
      block: CODE,
    });
    expect(isBlock(shape, 'code')).toBe(true);
    expect(isBlock(shape, 'quote')).toBe(false);
  });

  it('is as big as its words and what is round them, at any scale', () => {
    for (const value of [
      { type: 'quote' },
      { type: 'date', day: '2027-01-05', format: 'short' },
      CODE,
    ] as const) {
      const one = shapeBounds(block(value));
      const two = shapeBounds(block(value, 'one\ntwo', 2));
      expect(one).toMatchObject({ x: 100, y: 50 });
      expect(two.height).toBeCloseTo(one.height * 2, 1);
      const layout = textBlockLayout(block(value));
      expect(layout.textX).toBeGreaterThan(100);
      expect(layout.textY + layout.lineHeight * 2).toBeLessThanOrEqual(50 + one.height);
    }
  });

  it('gives up the room for line numbers when they are off', () => {
    const on = textBlockLayout(block(CODE));
    const off = textBlockLayout(block({ ...CODE, numbers: false } as TextBlock));
    expect(off.textX).toBeLessThan(on.textX);
    expect(off.numbersRight).toBeNull();
  });

  it('is found where its words are drawn', () => {
    const shape = block(CODE, 'let a\nlet needle');
    const { matches } = findTextMatches([shape], 'needle');
    expect(matches).toHaveLength(1);
    const layout = textBlockLayout(shape);
    const [rect] = matchRects(searchableText(shape)!, matches[0]!.index, matches[0]!.length);
    expect(rect!.x).toBeGreaterThan(layout.textX);
    expect(rect!.y).toBeCloseTo(layout.textY + layout.lineHeight, 0);
  });

  it('is drawn, and exported with every letter escaped', () => {
    const shape = block({ ...CODE, language: 'html' } as TextBlock, '<b>"&"</b>');
    const svg = renderSceneToSvgString([shape], {});
    const text = JSON.stringify(svg);
    expect(text).toContain('index.html');
    expect(text).toContain('&amp;');
    expect(text).not.toContain('<b>');
    const canvas = new OffscreenCanvas(400, 200);
    const ctx = canvas.getContext('2d')!;
    renderStaticScene(ctx, canvas, {
      shapes: [shape],
      camera: { x: 0, y: 0, zoom: 1 },
      width: 400,
      height: 200,
      dpr: 1,
    } as never);
    // The dark page, on a light board.
    expect([...ctx.getImageData(300, 100, 1, 1).data]).toEqual([31, 31, 31, 255]);
  });
});

describe('lists in a block', () => {
  const words = '- [x] done\n☑ ticked\n1. first';

  it('are only words in a quote and in code, and still lists in plain text', () => {
    const plain = createText({ id: 't', x: 0, y: 0, text: words });
    expect(canHoldList(plain)).toBe(true);
    expect(listBoxes(plain)).toHaveLength(1);
    for (const block of [
      { type: 'quote' },
      { type: 'code', language: 'javascript', numbers: true },
    ] as const) {
      const shape = createText({ id: 'b', x: 0, y: 0, text: words, block });
      expect(canHoldList(shape)).toBe(false);
      expect(listBoxes(shape)).toEqual([]);
      expect(textBoundsEstimate(shape)).toEqual(textBlockLayout(shape as BlockShape).box);
    }
  });
});
