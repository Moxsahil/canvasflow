import {
  checklist,
  deck,
  GREEN,
  numbered,
  ORANGE,
  PINK,
  RED,
  table,
  TEAL,
  titleSlide,
  VIOLET,
  YELLOW_NOTE,
} from './template-parts';
import { tinted, type TemplateSlide, type Tint } from './template-slides';

/** A drawn face, its mouth curving up, level or down. */
function face(slide: TemplateSlide, x: number, y: number, size: number, mood: number, tint: Tint) {
  slide.ellipse({ x, y, w: size, h: size }, '', { ...tinted(tint), strokeWidth: 4 });
  const ink = { strokeColor: '#343a40', strokeWidth: 4 };
  for (const eye of [0.34, 0.66]) {
    slide.line(x + size * eye, y + size * 0.32, [0, size * 0.12], ink);
  }
  const dip = size * 0.12 * mood;
  const mouth: [number, number][] = [
    [size * 0.1, dip],
    [size * 0.3, dip],
    [size * 0.4, 0],
  ];
  slide.line(x + size * 0.3, y + size * (0.68 - 0.04 * mood), mouth, ink);
}

const WHO_AND_WHEN = [
  { x: 124, head: 'What', cell: 'Something to do' },
  { x: 880, head: 'Who', cell: 'A name' },
  { x: 1220, head: 'By when', cell: 'A date' },
];

export const RETROSPECTIVE = deck('retro', [
  [
    'Title',
    'Say that this is about how the work went, not about who did what.',
    (s) => {
      titleSlide(s, ['Retrospective', 'What you are looking back on', 'Date'], PINK);
      face(s, 1100, 190, 170, 1, GREEN);
      face(s, 1290, 340, 170, 0, ORANGE);
      face(s, 1080, 510, 170, -1, RED);
    },
  ],
  [
    'How it felt',
    'Everyone puts a dot on the line. Ask one or two people to say more.',
    (s) => {
      s.heading('How did it feel?', PINK.line);
      s.text(112, 246, 'Put a dot on the line where it was for you', { size: 40 });
      s.line(200, 560, [1200, 0], { strokeWidth: 5 });
      ([-1, 0, 1] as const).forEach((mood, i) => {
        const x = 200 + i * 600;
        s.line(x, 535, [0, 50], { strokeWidth: 5 });
        face(s, x - 65, 370, 130, mood, [RED, ORANGE, GREEN][i]!);
        s.text(x, 610, ['Hard', 'Fine', 'Great'][i]!, { size: 42, align: 'center' });
      });
    },
  ],
  [
    'Looking back',
    'Give five quiet minutes to write notes, then read them out a column at a time.',
    (s) => {
      s.heading('Looking back', PINK.line);
      const columns: [string, string, Tint][] = [
        ['Went well', 'Something to keep', GREEN],
        ['Did not go well', 'Something to change', RED],
        ['Not sure', 'Something to ask', ORANGE],
      ];
      columns.forEach(([head, text, tint], i) => {
        const x = 112 + i * 478;
        s.box({ x, y: 240, w: 420, h: 90 }, head, { ...tinted(tint), size: 42 });
        s.box({ x, y: 350, w: 420, h: 440 }, '', { strokeColor: tint.line, strokeStyle: 'dashed' });
        s.note({ x: x + 30, y: 380, w: 210, h: 190 }, text, tint.pale, { size: 32 });
      });
    },
  ],
  [
    'What to talk about',
    'Everyone has two votes. Take the topics with the most votes first.',
    (s) => {
      s.heading('What to talk about', PINK.line);
      numbered(s, ['First topic', 'Second topic', 'Third topic'], PINK);
      s.note(
        { x: 1000, y: 280, w: 440, h: 400 },
        'Two votes each: put a dot by a topic',
        YELLOW_NOTE,
        {
          size: 44,
        },
      );
    },
  ],
  [
    'Why it happened',
    'Keep asking why until you reach something you can change.',
    (s) => {
      s.heading('Why did it happen?', PINK.line);
      let before = s.box({ x: 112, y: 250, w: 440, h: 140 }, 'What happened', {
        ...tinted(PINK),
        size: 42,
      });
      ['Why?', 'And why was that?', 'What we can change'].forEach((text, i) => {
        const x = 112 + (i + 1) * 312;
        const y = 250 + (i + 1) * 150;
        const step = i + 1;
        const box = s.box({ x, y, w: 440, h: 110 }, text, {
          ...(i === 2 && tinted(GREEN)),
          size: 38,
          step,
        });
        const from: [number, number] = [x - 60, y - (i === 0 ? 10 : 40)];
        s.arrow(from, [x, y + 55], before, box, { step });
        before = box;
      });
    },
  ],
  [
    'Actions',
    'Two or three is enough. Leave with a name and a date on each.',
    (s) => {
      s.heading('What we will do', PINK.line);
      table(s, WHO_AND_WHEN, PINK);
    },
  ],
]);

export const ROADMAP = deck('roadmap', [
  [
    'Title',
    'Say how far ahead this looks, and how sure you are of it.',
    (s) => {
      titleSlide(s, ['Product roadmap', 'Product name, and the months it covers', 'Date'], VIOLET);
      const road: [number, number][] = [
        [130, -130],
        [250, -70],
        [350, -260],
      ];
      s.line(1070, 690, road, { strokeColor: VIOLET.line, strokeWidth: 6, strokeStyle: 'dashed' });
      for (const [dx, dy] of [[0, 0], ...road.slice(0, 2)] as [number, number][]) {
        s.ellipse({ x: 1048 + dx, y: 668 + dy, w: 44, h: 44 }, '', tinted(VIOLET));
      }
      s.line(1420, 430, [0, -210], { strokeWidth: 5 });
      const flag: [number, number][] = [
        [-120, 45],
        [0, 90],
        [0, 0],
      ];
      s.line(1420, 222, flag, {
        strokeColor: VIOLET.line,
        fillColor: VIOLET.pale,
        fillStyle: 'solid',
      });
    },
  ],
  [
    'Where we are going',
    'Describe both from the point of view of someone using the product.',
    (s) => {
      s.heading('Where we are going', VIOLET.line);
      s.box({ x: 112, y: 300, w: 480, h: 280 }, 'Where it is today', { size: 44 });
      s.geo(
        'arrow-right',
        { x: 650, y: 360, w: 300, h: 160 },
        {
          ...tinted(VIOLET),
          label: 'How',
          size: 40,
          step: 1,
        },
      );
      s.box({ x: 1008, y: 300, w: 480, h: 280 }, 'Where it should be', {
        ...tinted(VIOLET),
        strokeWidth: 5,
        size: 44,
        step: 2,
      });
      s.text(800, 680, 'How we will know we got there', { size: 40, align: 'center', step: 3 });
    },
  ],
  [
    'Now, next, later',
    'The further right, the less certain. Say so.',
    (s) => {
      s.heading('Now, next, later', VIOLET.line);
      ['Now', 'Next', 'Later'].forEach((head, i) => {
        const x = 112 + i * 478;
        const step = i + 1;
        s.box({ x, y: 240, w: 420, h: 90 }, head, { ...tinted(VIOLET), size: 46, step });
        for (let row = 0; row < 3 - i; row++) {
          s.box({ x, y: 370 + row * 145, w: 420, h: 115 }, 'Something to build', {
            ...(i === 2 && { strokeStyle: 'dashed' as const }),
            size: 36,
            step,
          });
        }
      });
    },
  ],
  [
    'Schedule',
    'Drag the ends of a bar to move its dates.',
    (s) => {
      s.heading('Month by month', VIOLET.line);
      ['Month 1', 'Month 2', 'Month 3', 'Month 4'].forEach((month, i) => {
        const x = 112 + i * 344;
        s.text(x + 172, 240, month, { size: 38, align: 'center' });
        if (i > 0) s.line(x, 240, [0, 550], { strokeWidth: 2, strokeStyle: 'dashed' });
      });
      s.line(112, 306, [1376, 0], { strokeWidth: 4 });
      const bars: [number, number, Tint][] = [
        [112, 560, VIOLET],
        [400, 620, TEAL],
        [800, 688, ORANGE],
      ];
      bars.forEach(([x, w, tint], i) =>
        s.box({ x, y: 350 + i * 150, w, h: 100 }, 'Something to build', {
          ...tinted(tint),
          size: 38,
          step: i + 1,
        }),
      );
    },
  ],
  [
    'How we choose',
    'Place a few real ideas on this together, so the choice is easy to follow.',
    (s) => {
      s.heading('How we choose', VIOLET.line);
      const squares: [string, number, number, Tint | null][] = [
        ['Do first', 330, 230, GREEN],
        ['Plan it', 860, 230, VIOLET],
        ['If there is time', 330, 485, null],
        ['Not now', 860, 485, null],
      ];
      squares.forEach(([text, x, y, tint], i) =>
        s.box({ x, y, w: 500, h: 225 }, text, {
          ...(tint && tinted(tint)),
          size: 44,
          step: i + 1,
        }),
      );
      s.text(290, 325, 'Helps\na lot', { size: 36, align: 'right' });
      s.text(290, 580, 'Helps\na little', { size: 36, align: 'right' });
      s.text(580, 740, 'Little work', { size: 36, align: 'center' });
      s.text(1110, 740, 'A lot of work', { size: 36, align: 'center' });
    },
  ],
  [
    'What we need',
    'Say what you are leaving out before someone asks.',
    (s) => {
      s.heading('Before we start', VIOLET.line);
      checklist(s, ['A decision we need', 'Someone we need', 'Something to find out'], VIOLET);
      s.note({ x: 1000, y: 280, w: 440, h: 400 }, 'What we are not doing, and why', YELLOW_NOTE, {
        size: 44,
        step: 4,
      });
    },
  ],
]);

export const DESIGN_REVIEW = deck('design', [
  [
    'Title',
    'Say what kind of feedback would help you most today.',
    (s) => {
      titleSlide(s, ['Design review', 'The system, in one sentence', 'Your name, date'], TEAL);
      const app = s.box({ x: 1150, y: 200, w: 240, h: 130 }, '', tinted(TEAL));
      const store = s.geo('cylinder', { x: 1040, y: 540, w: 180, h: 200 }, tinted(TEAL));
      const other = s.box({ x: 1310, y: 570, w: 180, h: 140 }, '', {
        strokeColor: TEAL.line,
        strokeStyle: 'dashed',
      });
      s.arrow([1230, 330], [1150, 540], app, store, { strokeColor: TEAL.line });
      s.arrow([1310, 330], [1390, 570], app, other, { strokeColor: TEAL.line });
    },
  ],
  [
    'What it is for',
    'Agree on this slide before you go on. Most arguments about a design start here.',
    (s) => {
      s.heading('What it is for', TEAL.line);
      s.text(112, 240, 'It has to', { size: 46 });
      s.text(850, 240, 'It does not have to', { size: 46 });
      s.line(790, 240, [0, 520], { strokeWidth: 3 });
      [0, 1, 2].forEach((i) => {
        const y = 350 + i * 135;
        s.box({ x: 112, y, w: 56, h: 56 }, '', tinted(GREEN));
        s.text(196, y + 4, 'Something it must do', { size: 38 });
        s.box({ x: 850, y, w: 56, h: 56 }, '', tinted(RED));
        s.text(934, y + 4, 'Something left out', { size: 38 });
      });
    },
  ],
  [
    'The design',
    'Follow one request from the left to the right before you explain any one part.',
    (s) => {
      s.heading('The design', TEAL.line);
      const at = { size: 38 };
      const person = s.geo('pill', { x: 112, y: 340, w: 260, h: 130 }, { ...at, label: 'App' });
      const service = s.box({ x: 540, y: 310, w: 380, h: 190 }, 'Service', {
        ...tinted(TEAL),
        strokeWidth: 5,
        size: 46,
        step: 1,
      });
      s.arrow([372, 405], [540, 405], person, service, { step: 1 });
      const store = s.geo(
        'cylinder',
        { x: 1150, y: 240, w: 300, h: 220 },
        {
          ...at,
          label: 'Database',
          step: 2,
        },
      );
      s.arrow([920, 385], [1150, 350], service, store, { step: 2 });
      const queue = s.box({ x: 570, y: 640, w: 320, h: 120 }, 'Queue', { ...at, step: 3 });
      s.arrow([730, 500], [730, 640], service, queue, { step: 3 });
      const worker = s.box({ x: 1150, y: 640, w: 300, h: 120 }, 'Worker', { ...at, step: 4 });
      s.arrow([890, 700], [1150, 700], queue, worker, { step: 4 });
      s.arrow([1300, 640], [1300, 460], worker, store, { step: 4 });
    },
  ],
  [
    'One request',
    'Say what happens when each of these is slow, or fails.',
    (s) => {
      s.heading('One request, step by step', TEAL.line);
      const lanes = [300, 800, 1300];
      ['App', 'Service', 'Database'].forEach((name, i) => {
        const x = lanes[i]!;
        s.box({ x: x - 150, y: 230, w: 300, h: 90 }, name, { ...tinted(TEAL), size: 40 });
        s.line(x, 330, [0, 470], { strokeWidth: 2, strokeStyle: 'dashed' });
      });
      const calls: [string, number, number, number][] = [
        ['Asks for something', 0, 1, 440],
        ['Looks it up', 1, 2, 540],
        ['What it found', 2, 1, 640],
        ['The answer', 1, 0, 740],
      ];
      calls.forEach(([text, from, to, y], i) => {
        const [a, b] = [lanes[from]!, lanes[to]!];
        const step = i + 1;
        const back = to < from;
        const gap = back ? -10 : 10;
        s.arrow([a + gap, y], [b - gap, y], null, null, {
          ...(back && { strokeStyle: 'dashed' as const }),
          step,
        });
        s.text((a + b) / 2, y - 54, text, { size: 34, align: 'center', step });
      });
    },
  ],
  [
    'Choices',
    'Give the other way a fair hearing. Say what would change your mind.',
    (s) => {
      s.heading('A choice we made', TEAL.line);
      const ways: [string, Tint | null, string[]][] = [
        ['What we chose', TEAL, ['Why it fits', 'What it costs us']],
        ['The other way', null, ['What is good about it', 'Why we left it']],
      ];
      ways.forEach(([head, tint, reasons], i) => {
        const x = 112 + i * 708;
        const step = i + 1;
        s.box({ x, y: 250, w: 668, h: 120 }, head, { ...(tint && tinted(tint)), size: 46, step });
        reasons.forEach((reason, row) =>
          s.box({ x, y: 410 + row * 180, w: 668, h: 150 }, reason, {
            strokeStyle: 'dashed',
            size: 38,
            step,
          }),
        );
      });
    },
  ],
  [
    'Risks',
    'Start with the one that worries you most.',
    (s) => {
      s.heading('What could go wrong', RED.line);
      table(
        s,
        [
          { x: 124, head: 'If this happens', cell: 'Something that fails' },
          { x: 820, head: 'We do this', cell: 'How we notice, and what we do' },
        ],
        RED,
      );
    },
  ],
  [
    'Questions',
    'Write the answers on the notes as they come, so nobody has to take minutes.',
    (s) => {
      s.heading('Still to decide', TEAL.line);
      [YELLOW_NOTE, TEAL.pale, ORANGE.pale].forEach((colour, i) =>
        s.note({ x: 112 + i * 478, y: 290, w: 420, h: 400 }, 'A question for the room', colour, {
          size: 44,
          step: i + 1,
        }),
      );
    },
  ],
]);

export const WORKSHOP = deck('workshop', [
  [
    'Title',
    'Have this up while people arrive, with a way to open the board.',
    (s) => {
      titleSlide(s, ['Workshop name', 'What we will have by the end', 'Your name, date'], ORANGE);
      // A table seen from above, with people round it.
      s.ellipse({ x: 1130, y: 330, w: 260, h: 260 }, '', {
        ...tinted(ORANGE),
        strokeWidth: 5,
      });
      for (let seat = 0; seat < 6; seat++) {
        const angle = (seat / 6) * Math.PI * 2;
        const x = 1260 + Math.cos(angle) * 190 - 36;
        const y = 460 + Math.sin(angle) * 190 - 36;
        s.ellipse({ x, y, w: 72, h: 72 }, '', { strokeColor: ORANGE.line, strokeWidth: 4 });
      }
    },
  ],
  [
    'The plan',
    'Leave some time spare. Something always takes longer.',
    (s) => {
      s.heading('The plan', ORANGE.line);
      ['Warm up', 'Come up with ideas', 'Sort them', 'Choose'].forEach((text, i) => {
        const y = 250 + i * 135;
        const step = i + 1;
        s.box({ x: 112, y, w: 260, h: 95 }, 'Time', { ...tinted(ORANGE), size: 36, step });
        s.text(420, y + 22, text, { size: 42, step });
      });
      s.note({ x: 1040, y: 270, w: 420, h: 380 }, 'One person talks at a time', YELLOW_NOTE, {
        size: 44,
        step: 5,
      });
    },
  ],
  [
    'Warm up',
    'Go first yourself, and keep it short.',
    (s) => {
      s.heading('Warm up', ORANGE.line);
      s.geo(
        'speech-bubble',
        { x: 250, y: 260, w: 1100, h: 400 },
        {
          ...tinted(ORANGE),
          strokeWidth: 5,
          label: 'An easy question everyone can answer',
          size: 54,
        },
      );
      s.text(800, 730, 'One sentence each', { size: 40, align: 'center' });
    },
  ],
  [
    'Ideas',
    'Quiet writing first, one idea to a note. Talking comes after.',
    (s) => {
      s.heading('How might we…', ORANGE.line);
      s.text(112, 236, 'Write the question here', { size: 44 });
      const colours = [YELLOW_NOTE, ORANGE.pale, GREEN.pale, TEAL.pale];
      for (let i = 0; i < 8; i++) {
        const box = { x: 112 + (i % 4) * 354, y: 330 + Math.floor(i / 4) * 240, w: 314, h: 210 };
        s.note(box, i === 0 ? 'One idea on each note' : '', colours[i % 4]!, { size: 36 });
      }
    },
  ],
  [
    'Sort them',
    'Drag the notes from the slide before into a group, then name the group.',
    (s) => {
      s.heading('What goes together?', ORANGE.line);
      [ORANGE, GREEN, TEAL].forEach((tint, i) => {
        const x = 112 + i * 478;
        s.box({ x, y: 330, w: 420, h: 450 }, '', { strokeColor: tint.line, strokeStyle: 'dashed' });
        s.box({ x: x + 40, y: 280, w: 340, h: 100 }, 'Name the group', {
          ...tinted(tint),
          size: 38,
        });
      });
    },
  ],
  [
    'Choose',
    'Count the dots out loud, then check that people are happy with the result.',
    (s) => {
      s.heading('Choose', ORANGE.line);
      numbered(s, ['First idea', 'Second idea', 'Third idea'], ORANGE);
      s.text(1230, 270, 'Your dots', { size: 42, align: 'center' });
      for (let i = 0; i < 9; i++) {
        const box = { x: 1070 + (i % 3) * 120, y: 370 + Math.floor(i / 3) * 120, w: 80, h: 80 };
        s.ellipse(box, '', tinted([ORANGE, GREEN, TEAL][i % 3]!));
      }
    },
  ],
  [
    'What happens next',
    'Say when people will hear from you.',
    (s) => {
      s.heading('What happens next', ORANGE.line);
      table(s, WHO_AND_WHEN, ORANGE);
    },
  ],
]);
