import { DEFAULT_STROKE_COLOR, type Shape } from '@canvasflow/canvas-engine';
import type { TranslationKey } from '../i18n';
import { BLUE, ORANGE, titleSlide, type Draw } from './template-parts';
import { TemplateSlide, tinted, type SlideFrame } from './template-slides';

/**
 * Single slides laid out ready to fill in, from the panel's Add slide button.
 *
 * Their words are prompts, as the decks' are. Mostly in the board's own ink,
 * so one can go into a deck of any colour. Nothing on them is timed and they
 * have no speaker notes: those belong to a talk, not to a layout.
 */
export interface SlideLayout {
  readonly id: string;
  readonly nameKey: TranslationKey;
  /** The slide at 0, 0 at a given size, its frame first and then what stands in it. */
  readonly shapes: (size: SlideFrame) => readonly Shape[];
}

function layout(id: string, nameKey: TranslationKey, name: string, draw: Draw): SlideLayout {
  return {
    id,
    nameKey,
    shapes: ({ width, height }) => {
      const slide = new TemplateSlide(`layout-${id}`, name, '', { width, height });
      draw(slide);
      return slide.shapes;
    },
  };
}

export const SLIDE_LAYOUTS: readonly SlideLayout[] = [
  layout('title', 'slides.layouts.title', 'Title', (s) => {
    titleSlide(s, ['Title of the talk', 'One line about it', 'Your name, date'], {
      ...BLUE,
      line: DEFAULT_STROKE_COLOR,
    });
  }),
  layout('columns', 'slides.layouts.columns', 'Two columns', (s) => {
    s.heading('Heading', DEFAULT_STROKE_COLOR);
    ['On this side', 'On the other side'].forEach((head, i) => {
      const x = 112 + i * 738;
      s.text(x, 260, head, { size: 48 });
      ['First point', 'Second point', 'Third point'].forEach((point, row) => {
        const y = 390 + row * 120;
        s.ellipse({ x, y: y + 16, w: 20, h: 20 }, '', {
          fillColor: DEFAULT_STROKE_COLOR,
          fillStyle: 'solid',
        });
        s.text(x + 48, y, point, { size: 40 });
      });
    });
    s.line(790, 260, [0, 500]);
  }),
  layout('comparison', 'slides.layouts.comparison', 'Comparison', (s) => {
    s.heading('This or that', DEFAULT_STROKE_COLOR);
    [BLUE, ORANGE].forEach((tint, i) => {
      s.box({ x: 520 + i * 498, y: 230, w: 470, h: 110 }, i === 0 ? 'This' : 'That', {
        ...tinted(tint),
        size: 46,
      });
    });
    [0, 1, 2].forEach((row) => {
      const y = 400 + row * 135;
      s.text(112, y, 'What matters', { size: 40 });
      s.text(755, y, 'How it does', { size: 38, align: 'center' });
      s.text(1253, y, 'How it does', { size: 38, align: 'center' });
      s.line(112, y + 86, [1376, 0], { strokeWidth: 2 });
    });
  }),
  layout('timeline', 'slides.layouts.timeline', 'Timeline', (s) => {
    s.heading('Timeline', DEFAULT_STROKE_COLOR);
    s.line(140, 470, [1320, 0], { strokeWidth: 4 });
    ['First', 'Then', 'After that', 'At the end'].forEach((text, i) => {
      const x = 230 + i * 380;
      s.ellipse({ x: x - 28, y: 442, w: 56, h: 56 }, '', tinted(BLUE));
      s.text(x, 350, 'Date', { size: 34, align: 'center' });
      s.text(x, 540, text, { size: 42, align: 'center' });
    });
  }),
  layout('quote', 'slides.layouts.quote', 'Quote', (s) => {
    s.text(130, 150, '“', { size: 260, strokeColor: BLUE.line });
    s.text(800, 340, 'Words worth\nremembering', { size: 100, align: 'center' });
    s.line(700, 650, [200, 0], { strokeWidth: 5 });
    s.text(800, 690, 'Who said it', { size: 42, align: 'center' });
  }),
];
