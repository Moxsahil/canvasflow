import type { Shape } from '@canvasflow/canvas-engine';
import type { TranslationKey } from '../i18n';
import { TemplateSlide, tinted, type Tint } from './template-slides';

/**
 * Decks to start a presentation from.
 *
 * What a template writes is a prompt for the words that go there, never made-up
 * facts or figures, so a slide left as it came says plainly that it is
 * unfinished. The words are in English, as the library packs' are: they become
 * the board's own content the moment they are placed.
 */
export interface SlideTemplate {
  readonly id: string;
  readonly nameKey: TranslationKey;
  readonly descriptionKey: TranslationKey;
  /** Its slides in a row from 0, 0, each frame followed by what stands in it. */
  readonly shapes: () => readonly Shape[];
}

const BLUE: Tint = { line: '#1971c2', pale: '#a5d8ff' };
const GREEN: Tint = { line: '#2f9e44', pale: '#b2f2bb' };
const ORANGE: Tint = { line: '#f08c00', pale: '#ffd8a8' };
const RED: Tint = { line: '#e03131', pale: '#ffc9c9' };

const YELLOW_NOTE = '#ffec99';

type Draw = (slide: TemplateSlide) => void;

/** Drawn the first time it is asked for, and kept. */
function deck(id: string, slides: [name: string, notes: string, draw: Draw][]) {
  let drawn: readonly Shape[] | null = null;
  return () => {
    drawn ??= slides.flatMap(([name, notes, draw], index) => {
      const slide = new TemplateSlide(`${id}-${index + 1}`, index, name, notes);
      draw(slide);
      return slide.shapes;
    });
    return drawn;
  };
}

/** Three things with an empty box beside each, one press apart. */
function checklist(slide: TemplateSlide, items: string[], tint: Tint, ticked = false) {
  items.forEach((item, i) => {
    const y = 270 + i * 150;
    const step = i + 1;
    slide.box({ x: 112, y, w: 64, h: 64 }, '', { strokeColor: tint.line, step });
    if (ticked) {
      const tick: [number, number][] = [
        [14, 18],
        [42, -24],
      ];
      slide.line(124, y + 32, tick, { strokeColor: tint.line, strokeWidth: 6, step });
    }
    slide.text(214, y + 8, item, { size: 40, step });
  });
}

/** Three things, numbered in circles, one press apart. */
function numbered(slide: TemplateSlide, items: string[], tint: Tint, x = 112) {
  items.forEach((item, i) => {
    const y = 270 + i * 165;
    const step = i + 1;
    slide.ellipse({ x, y, w: 100, h: 100 }, String(i + 1), { ...tinted(tint), size: 40, step });
    slide.text(x + 140, y + 26, item, { size: 40, step });
  });
}

export const SLIDE_TEMPLATES: readonly SlideTemplate[] = [
  {
    id: 'pitch',
    nameKey: 'slides.templates.pitch',
    descriptionKey: 'slides.templates.pitch.description',
    shapes: deck('pitch', [
      [
        'Title',
        'Say who you are and, in one sentence, what this project is.',
        (s) => {
          s.text(110, 300, 'Project name', { size: 104 });
          s.line(114, 446, [420, 0], { strokeColor: BLUE.line, strokeWidth: 8 });
          s.text(112, 486, 'What it does, and who it is for', { size: 44 });
          s.text(112, 760, 'Your name, date', { size: 34 });
          const fill = { strokeColor: BLUE.line, fillColor: BLUE.pale, strokeWidth: 4 };
          s.geo('cloud', { x: 1060, y: 190, w: 380, h: 240 }, fill);
          s.geo('arrow-down', { x: 1200, y: 460, w: 100, h: 120 }, { strokeColor: BLUE.line });
          s.geo('cube', { x: 1150, y: 610, w: 200, h: 180 }, { ...fill, fillStyle: 'cross-hatch' });
        },
      ],
      [
        'The problem',
        'Tell one real story of someone who has this problem before you show the notes.',
        (s) => {
          s.heading('The problem', BLUE.line);
          s.text(112, 246, 'Who has it, and when it gets in their way', { size: 40 });
          const notes: [string, string][] = [
            ['What people do today', YELLOW_NOTE],
            ['Why that is hard', ORANGE.pale],
            ['What it costs them', BLUE.pale],
          ];
          notes.forEach(([text, colour], i) =>
            s.note({ x: 112 + i * 478, y: 370, w: 420, h: 380 }, text, colour, {
              size: 44,
              step: i + 1,
            }),
          );
        },
      ],
      [
        'Our idea',
        'Say the idea in one breath, then give the three reasons one at a time.',
        (s) => {
          s.heading('Our idea', BLUE.line);
          const idea = s.box({ x: 350, y: 240, w: 900, h: 170 }, 'The idea in one sentence', {
            ...tinted(BLUE),
            strokeWidth: 5,
            size: 50,
          });
          ['What is new', 'Why now', 'Why us'].forEach((reason, i) => {
            const x = 112 + i * 488;
            const step = i + 1;
            const box = s.box({ x, y: 570, w: 400, h: 200 }, reason, { size: 40, step });
            s.arrow([800, 410], [x + 200, 570], idea, box, { step });
          });
        },
      ],
      [
        'How it works',
        'Walk through it as one person using it, a step at a time.',
        (s) => {
          s.heading('How it works', BLUE.line);
          let before: string | null = null;
          ['They start', 'They do this', 'They get that'].forEach((text, i) => {
            const x = 112 + i * 508;
            const step = i + 1;
            const box = s.box({ x, y: 330, w: 360, h: 190 }, text, {
              ...tinted(BLUE),
              size: 42,
              step,
            });
            s.text(x + 180, 570, 'Add a short\nexplanation', { align: 'center', step });
            if (before) s.arrow([x - 148, 425], [x, 425], before, box, { step });
            before = box;
          });
        },
      ],
      [
        'Timeline',
        'Point out the one date that matters most.',
        (s) => {
          s.heading('Timeline', BLUE.line);
          s.line(140, 470, [1320, 0], { strokeWidth: 4 });
          ['Kick-off', 'First version', 'Try it out', 'Launch'].forEach((text, i) => {
            const x = 230 + i * 380;
            const step = i + 1;
            s.ellipse({ x: x - 28, y: 442, w: 56, h: 56 }, '', {
              strokeColor: BLUE.line,
              fillColor: BLUE.line,
              fillStyle: 'solid',
              step,
            });
            s.text(x, 350, 'Date', { size: 34, align: 'center', step });
            s.text(x, 540, text, { size: 42, align: 'center', step });
          });
        },
      ],
      [
        'Next steps',
        'End on the one thing you need from the people in the room.',
        (s) => {
          s.heading('Next steps', BLUE.line);
          checklist(s, ['First thing to do', 'Second thing to do', 'Third thing to do'], BLUE);
          s.note({ x: 1000, y: 280, w: 440, h: 400 }, 'What we need from you', YELLOW_NOTE, {
            size: 48,
            step: 4,
          });
        },
      ],
    ]),
  },
  {
    id: 'weekly',
    nameKey: 'slides.templates.weekly',
    descriptionKey: 'slides.templates.weekly.description',
    shapes: deck('weekly', [
      [
        'Title',
        'Give the week in one sentence before the detail.',
        (s) => {
          s.text(110, 300, 'Weekly update', { size: 104 });
          s.line(114, 446, [420, 0], { strokeColor: GREEN.line, strokeWidth: 8 });
          s.text(112, 486, 'Team name', { size: 44 });
          s.text(112, 760, 'Week of', { size: 34 });
          // A week as five days, the last one ticked.
          for (let day = 0; day < 5; day++) {
            const last = day === 4;
            s.box({ x: 1060 + day * 82, y: 370, w: 66, h: 150 }, '', {
              strokeColor: GREEN.line,
              ...(!last && { fillColor: GREEN.pale }),
            });
          }
          const tick: [number, number][] = [
            [14, 20],
            [40, -30],
          ];
          s.line(1400, 446, tick, { strokeColor: GREEN.line, strokeWidth: 6 });
        },
      ],
      [
        'Done',
        'Name the people behind each one.',
        (s) => {
          s.heading('Done', GREEN.line);
          checklist(
            s,
            ['First thing finished', 'Second thing finished', 'Third thing finished'],
            GREEN,
            true,
          );
          s.note({ x: 1000, y: 280, w: 440, h: 400 }, 'Win of the week', GREEN.pale, {
            size: 48,
            step: 4,
          });
        },
      ],
      [
        'In progress',
        'Drag the end of each bar to where the work really is.',
        (s) => {
          s.heading('In progress', GREEN.line);
          [0.75, 0.5, 0.25].forEach((share, i) => {
            const y = 270 + i * 185;
            s.text(112, y, 'What it is, and who has it', { size: 40 });
            s.box({ x: 112, y: y + 66, w: 1376, h: 50 });
            s.box({ x: 112, y: y + 66, w: 1376 * share, h: 50 }, '', {
              strokeColor: GREEN.line,
              fillColor: GREEN.line,
            });
          });
        },
      ],
      [
        'Blocked',
        'Ask for the help out loud, and leave with a name against each one.',
        (s) => {
          s.heading('Blocked', RED.line);
          s.text(412, 230, 'What is stuck', { size: 40, align: 'center' });
          s.text(1188, 230, 'Who can help', { size: 40, align: 'center' });
          [0, 1].forEach((i) => {
            const y = 320 + i * 230;
            const step = i + 1;
            const stuck = s.box({ x: 112, y, w: 600, h: 170 }, 'What we are waiting for', {
              ...tinted(RED),
              size: 40,
              step,
            });
            const help = s.box({ x: 888, y, w: 600, h: 170 }, 'A name', { size: 40, step });
            s.arrow([712, y + 85], [888, y + 85], stuck, help, { step });
          });
        },
      ],
      [
        'Next week',
        'Keep it to three. Say what is not going to happen, too.',
        (s) => {
          s.heading('Next week', GREEN.line);
          numbered(s, ['Most important thing', 'Second thing', 'Third thing'], GREEN);
        },
      ],
    ]),
  },
  {
    id: 'lesson',
    nameKey: 'slides.templates.lesson',
    descriptionKey: 'slides.templates.lesson.description',
    shapes: deck('lesson', [
      [
        'Title',
        'Start with a question the lesson will answer.',
        (s) => {
          s.text(110, 300, 'Lesson title', { size: 104 });
          s.line(114, 446, [420, 0], { strokeColor: ORANGE.line, strokeWidth: 8 });
          s.text(112, 486, 'Subject and class', { size: 44 });
          s.text(112, 760, 'Your name', { size: 34 });
          const fill = { strokeColor: ORANGE.line, fillColor: ORANGE.pale, strokeWidth: 4 };
          s.geo('triangle', { x: 1060, y: 230, w: 250, h: 220 }, fill);
          s.ellipse({ x: 1270, y: 400, w: 200, h: 200 }, '', { strokeColor: ORANGE.line });
          s.geo('cube', { x: 1080, y: 530, w: 190, h: 190 }, { ...fill, fillStyle: 'cross-hatch' });
        },
      ],
      [
        'Goals',
        'Come back to this slide at the end and check each one off.',
        (s) => {
          s.heading('By the end, you can', ORANGE.line);
          numbered(s, ['Explain something', 'Do something', 'Spot a common mistake'], ORANGE);
        },
      ],
      [
        'Main idea',
        'Show the middle first. Ask the class for each part before it appears.',
        (s) => {
          s.heading('The main idea', ORANGE.line);
          const idea = s.ellipse({ x: 570, y: 360, w: 460, h: 260 }, 'Main idea', {
            ...tinted(ORANGE),
            strokeWidth: 5,
            size: 50,
          });
          const parts: [string, number, number, [number, number], [number, number]][] = [
            ['First part', 112, 260, [610, 420], [452, 370]],
            ['Second part', 1148, 260, [990, 420], [1148, 370]],
            ['Third part', 112, 600, [610, 560], [452, 640]],
            ['Fourth part', 1148, 600, [990, 560], [1148, 640]],
          ];
          parts.forEach(([text, x, y, from, to], i) => {
            const step = i + 1;
            const box = s.box({ x, y, w: 340, h: 150 }, text, { size: 40, step });
            s.arrow(from, to, idea, box, { step });
          });
        },
      ],
      [
        'Example',
        'Work it through out loud. Say why, not only what.',
        (s) => {
          s.heading('An example', ORANGE.line);
          s.box({ x: 112, y: 270, w: 560, h: 430 }, 'Write the problem here', {
            ...tinted(ORANGE),
            size: 44,
          });
          numbered(s, ['Start with this', 'Then do this', 'Check the answer'], ORANGE, 790);
        },
      ],
      [
        'Your turn',
        'Give them time to try before showing the hint.',
        (s) => {
          s.heading('Your turn', ORANGE.line);
          s.box({ x: 112, y: 270, w: 880, h: 430 }, 'Write the exercise here', {
            ...tinted(ORANGE),
            strokeWidth: 5,
            size: 50,
          });
          s.note({ x: 1090, y: 270, w: 400, h: 380 }, 'A hint, if they are stuck', YELLOW_NOTE, {
            size: 44,
            step: 1,
          });
        },
      ],
      [
        'Recap',
        'Let the class fill these in, on the board, together.',
        (s) => {
          s.heading('What to remember', ORANGE.line);
          const notes: [string, string][] = [
            ['One thing you learned', GREEN.pale],
            ['One thing to practice', YELLOW_NOTE],
            ['One question you still have', BLUE.pale],
          ];
          notes.forEach(([text, colour], i) =>
            s.note({ x: 112 + i * 478, y: 290, w: 420, h: 420 }, text, colour, {
              size: 44,
              step: i + 1,
            }),
          );
        },
      ],
    ]),
  },
];
