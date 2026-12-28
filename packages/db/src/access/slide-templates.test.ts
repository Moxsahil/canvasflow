import { describe, expect, it } from 'vitest';
import {
  parseSlideTemplateInput,
  SLIDE_TEMPLATE_MAX_BYTES,
  SLIDE_TEMPLATE_MAX_SHAPES,
} from './slide-templates.js';

const slide = { id: 's', kind: 'frame', x: 0, y: 0, width: 1600, height: 900 };
const box = { id: 'a', kind: 'rectangle', x: 0, y: 0, width: 10, height: 10, frameId: 's' };

describe('parseSlideTemplateInput', () => {
  it('takes a name and slides, and measures them', () => {
    const shapes = [slide, box, { ...slide, id: 't' }];
    expect(parseSlideTemplateInput({ name: '  My  deck ', shapes })).toEqual({
      ok: true,
      value: {
        name: 'My deck',
        shapes,
        sizeBytes: Buffer.byteLength(JSON.stringify(shapes)),
      },
    });
  });

  it('refuses no name, no slides, and things that are not shapes', () => {
    expect(parseSlideTemplateInput({ name: ' ', shapes: [slide] }).ok).toBe(false);
    for (const shapes of [undefined, 'slides', [], [box], [slide, null], [slide, { x: 1 }]]) {
      expect(parseSlideTemplateInput({ name: 'x', shapes }).ok).toBe(false);
    }
    expect(parseSlideTemplateInput(null).ok).toBe(false);
  });

  it('refuses more than a template may hold', () => {
    const many = Array.from({ length: SLIDE_TEMPLATE_MAX_SHAPES + 1 }, () => slide);
    expect(parseSlideTemplateInput({ name: 'x', shapes: many }).ok).toBe(false);
    const large = { ...box, label: 'x'.repeat(SLIDE_TEMPLATE_MAX_BYTES) };
    expect(parseSlideTemplateInput({ name: 'x', shapes: [slide, large] }).ok).toBe(false);
  });
});
