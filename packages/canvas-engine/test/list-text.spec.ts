import { describe, expect, it } from 'vitest';
import { renderSceneToSvgString } from '../src/renderers/svg-scene.js';
import { findTextMatches, matchRects, searchableText } from '../src/search/find-text.js';
import { shapeBounds } from '../src/shapes/bounds.js';
import { listBoxes } from '../src/shapes/list-boxes.js';
import {
  hasList,
  listKindOf,
  listLayout,
  parseList,
  withBoxToggled,
  withListKind,
  writeList,
} from '../src/shapes/list-text.js';
import { createNote, noteLayout } from '../src/shapes/note.js';
import { createRectangle } from '../src/shapes/rectangle.js';
import { fitShapeToText, shapeTextLayout } from '../src/shapes/shape-text.js';
import { createText } from '../src/shapes/text.js';

const font = { fontSize: 20, fontFamily: 'Helvetica' };
const kinds = (text: string) => parseList(text).map((item) => item.kind);

describe('reading a list', () => {
  it('reads each line’s marker, how far in it is and whether it is ticked', () => {
    const text = 'Plan\n• one\n    ◦ two\n☐ three\n☑ four';
    expect(parseList(text)).toMatchObject([
      { kind: null, depth: 0, text: 'Plan', start: 0 },
      { kind: 'bullet', depth: 0, text: 'one', start: 7 },
      { kind: 'bullet', depth: 1, text: 'two', start: 17 },
      { kind: 'check', depth: 0, checked: false, text: 'three' },
      { kind: 'check', depth: 0, checked: true, text: 'four' },
    ]);
    expect(writeList(parseList(text))).toBe(text);
  });

  it('takes a number only where it carries on, so a numbered heading stays words', () => {
    expect(kinds('3. Results')).toEqual([null]);
    expect(kinds('1. one\n2. two\n4. four')).toEqual(['number', 'number', null]);
    expect(kinds('1. one\n    a. in\n    b. in\n2. two')).toEqual(Array(4).fill('number'));
    expect(kinds('Version 1. 2')).toEqual([null]);
    expect(hasList('- dash\n* star')).toBe(false);
  });

  it('numbers afresh when written, past the end of the alphabet too', () => {
    const items = Array.from({ length: 28 }, (_, i) => ({
      kind: 'number' as const,
      depth: 1,
      checked: false,
      text: `${i}`,
    }));
    const lines = writeList(items).split('\n');
    expect([lines[0], lines[25], lines[27]]).toEqual(['    a. 0', '    z. 25', '    ab. 27']);
    expect(kinds(writeList(items))).toEqual(Array(28).fill('number'));
  });
});

describe('changing a list', () => {
  it('turns words into any kind of list and back', () => {
    const words = 'Ana\n\nSam';
    for (const kind of ['bullet', 'number', 'check'] as const) {
      const list = withListKind(words, kind);
      expect(listKindOf(list)).toBe(kind);
      expect(withListKind(list, 'none')).toBe(words);
    }
    expect(withListKind(words, 'bullet')).toBe('• Ana\n\n• Sam');
    expect(listKindOf('• a\nb')).toBeNull();
    expect(listKindOf('a\nb')).toBe('none');
  });

  it('ticks one box and leaves the rest', () => {
    expect(withBoxToggled('☐ a\n☑ b', 0)).toBe('☑ a\n☑ b');
    expect(withBoxToggled('☐ a\n☑ b', 1)).toBe('☐ a\n☐ b');
    expect(withBoxToggled('• a', 0)).toBe('• a');
  });
});

describe('laying a list out', () => {
  it('leaves words with no list to be laid out as they were', () => {
    expect(listLayout('one\ntwo', font)).toBeNull();
    expect(listLayout('3. Results', font)).toBeNull();
  });

  it('sets what wraps in under the words, with one marker for the item', () => {
    const list = listLayout('• a line long enough to wrap', { ...font, maxWidth: 120 })!;
    expect(list.lines.length).toBeGreaterThan(1);
    expect(new Set(list.lines.map((line) => line.x)).size).toBe(1);
    expect(list.lines[0]!.x).toBeGreaterThan(0);
    expect(list.lines.map((line) => line.marker !== null)).toEqual(
      list.lines.map((_, i) => i === 0),
    );
    expect(list.width).toBeLessThanOrEqual(120);
  });

  it('keeps the words of a level in line, however wide their numbers', () => {
    const ten = withListKind(Array(10).fill('x').join('\n'), 'number');
    const list = listLayout(ten, font)!;
    expect(list.lines[0]!.x).toBe(list.lines[9]!.x);
  });

  it('is set from one left edge and placed whole by the alignment', () => {
    const text = '• a\n• much longer';
    for (const textAlign of ['left', 'center', 'right'] as const) {
      const shape = createText({ id: 't', x: 100, y: 0, text, textAlign, ...font });
      const { x, width } = shapeBounds(shape);
      const at = { left: x, center: x + width / 2, right: x + width }[textAlign];
      expect(at).toBeCloseTo(100);
    }
  });
});

describe('a list in a shape', () => {
  it('grows the shape to hold it, markers and all', () => {
    const box = createRectangle({ id: 'r', x: 0, y: 0, width: 40, height: 20 });
    const label = '☐ Unbreakable\n☐ b\n☐ c';
    const grown = fitShapeToText({ ...box, label });
    const layout = shapeTextLayout(grown)!;
    expect(layout.lines).toEqual(['Unbreakable', 'b', 'c']);
    expect(layout.list!.width).toBeLessThanOrEqual(layout.area.width);
    expect(layout.height).toBeLessThanOrEqual(layout.area.height + 0.01);
  });

  it('shrinks to fit a note as its other words do', () => {
    const text = Array(14).fill('• item').join('\n');
    const note = createNote({ id: 'n', x: 0, y: 0, text });
    expect(noteLayout(note).fontSize).toBeLessThan(note.fontSize);
    expect(noteLayout(note).lines).toHaveLength(14);
  });

  it('gives each box its place, turned with the shape', () => {
    const text = createText({ id: 't', x: 0, y: 0, text: '• a\n☐ b\n☑ c', ...font });
    const [first, second] = listBoxes(text);
    expect(first).toMatchObject({ line: 1, checked: false, text: 'b' });
    expect(second).toMatchObject({ line: 2, checked: true });
    expect(second!.centre.y - first!.centre.y).toBeCloseTo(24);

    const turned = listBoxes({ ...text, rotation: Math.PI });
    const { width, height } = shapeBounds(text);
    expect(turned[0]!.centre.x).toBeCloseTo(width - first!.centre.x);
    expect(turned[0]!.centre.y).toBeCloseTo(height - first!.centre.y);
  });

  it('finds words where they are drawn', () => {
    const text = createText({ id: 't', x: 0, y: 0, text: '• alpha\n• beta', ...font });
    const [match] = findTextMatches([text], 'beta').matches;
    const [rect] = matchRects(searchableText(text)!, match!.index, match!.length);
    expect(rect!.y).toBeCloseTo(24);
    expect(rect!.x).toBeCloseTo(1.35 * 20);
  });

  it('is exported with its markers drawn and its words escaped', () => {
    const text = createText({ id: 't', x: 0, y: 0, text: '☑ <b>\n☐ c\n• d', ...font });
    const svg = renderSceneToSvgString([text], {});
    expect(svg).toContain('&lt;b&gt;');
    expect(svg).toContain('<polyline');
    expect(svg).toContain('<circle');
    expect(svg).not.toMatch(/[☐☑•]/);
  });
});
