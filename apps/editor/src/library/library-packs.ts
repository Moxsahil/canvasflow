import {
  createArrow,
  createDiamond,
  createEllipse,
  createFrame,
  createGeo,
  createLine,
  createNote,
  createRectangle,
  createText,
  type Arrowhead,
  type ArrowBinding,
  type BaseStyleInput,
  type Edges,
  type GeoKind,
  type Shape,
  NOTE_COLORS,
} from '@canvasflow/canvas-engine';
import { FONT_FAMILIES } from '../properties/palette';
import { ENGLISH, type TranslationKey } from '../i18n/i18n';

/**
 * The packs that come with the editor: a few sets of the things boards are
 * most often built from, drawn in the board's own shapes and fonts.
 *
 * Built here rather than shipped as files, so they cannot drift from the shape
 * model, and are there with no request at all.
 */

export interface PackItem {
  /** Stable, so Recently used can name it: `pack:<pack>:<item>`. */
  readonly id: string;
  /** In English; `nameKey`, where there is one, names it in the language on screen. */
  readonly name: string;
  readonly nameKey?: TranslationKey;
  readonly shapes: readonly Shape[];
}

export interface LibraryPack {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly nameKey?: TranslationKey;
  readonly descriptionKey?: TranslationKey;
  readonly items: readonly PackItem[];
}

const [HAND, NORMAL] = FONT_FAMILIES.map((font) => font.value) as [string, string];

/**
 * Ink for words on a coloured fill. Not the default pen, which turns light on
 * a dark board — a fill keeps its colour in both themes, so the words on it
 * have to keep theirs.
 */
const ON_FILL = '#343a40';
const MUTED = '#868e96';
const BLUE = '#1971c2';
const RED = '#e03131';
const YELLOW = '#ffec99';
const PINK = '#ffc9c9';
const GREEN = '#b2f2bb';
const SKY = '#a5d8ff';

type Style = BaseStyleInput & { edges?: Edges };
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface TextOptions {
  size?: number;
  align?: 'left' | 'center' | 'right';
  color?: string;
  font?: string;
}

/** Draws one item's shapes, numbering them and seeding them so a pack looks the same every time. */
class Item {
  readonly shapes: Shape[] = [];
  private count = 0;

  constructor(
    private readonly prefix: string,
    private readonly style: Style,
    private readonly font: string,
  ) {}

  private next() {
    this.count += 1;
    return { id: `${this.prefix}-${this.count}`, seed: 1000 + this.count * 7919 };
  }

  private add<T extends Shape>(shape: T): string {
    this.shapes.push(shape);
    return shape.id;
  }

  /** Words written inside a shape, in the pack's font unless told otherwise. Centred. */
  private words(words?: string, options: TextOptions = {}) {
    if (words === undefined) return {};
    return {
      label: words,
      fontSize: options.size ?? 20,
      fontFamily: options.font ?? this.font,
      textAlign: options.align ?? 'center',
    } as const;
  }

  rect({ x, y, w, h }: Box, style: Style = {}, words?: string, options?: TextOptions): string {
    return this.add(
      createRectangle({
        ...this.next(),
        x,
        y,
        width: w,
        height: h,
        ...this.style,
        ...style,
        ...this.words(words, options),
      }),
    );
  }

  ellipse({ x, y, w, h }: Box, style: Style = {}, words?: string, options?: TextOptions): string {
    const { edges: _edges, ...rest } = { ...this.style, ...style };
    return this.add(
      createEllipse({
        ...this.next(),
        x,
        y,
        width: w,
        height: h,
        ...rest,
        ...this.words(words, options),
      }),
    );
  }

  diamond({ x, y, w, h }: Box, style: Style = {}, words?: string, options?: TextOptions): string {
    return this.add(
      createDiamond({
        ...this.next(),
        x,
        y,
        width: w,
        height: h,
        ...this.style,
        ...style,
        ...this.words(words, options),
      }),
    );
  }

  /** One of the Shapes tool's outlines — a cylinder, a parallelogram — with words in it. */
  geo(
    geo: GeoKind,
    { x, y, w, h }: Box,
    style: Style = {},
    words?: string,
    options?: TextOptions,
  ): string {
    return this.add(
      createGeo({
        ...this.next(),
        geo,
        x,
        y,
        width: w,
        height: h,
        ...this.style,
        ...style,
        ...this.words(words, options),
      }),
    );
  }

  line(x: number, y: number, points: [number, number][], style: Style = {}): string {
    return this.add(createLine({ ...this.next(), x, y, points, ...this.style, ...style }));
  }

  /** A sticky note, its words fitted to its paper by the note itself. */
  note({ x, y, w, h }: Box, words: string, paper: string): string {
    return this.add(
      createNote({
        ...this.next(),
        x,
        y,
        width: w,
        height: h,
        text: words,
        fontFamily: this.font,
        fontSize: 28,
        fillColor: paper,
        strokeColor: ON_FILL,
      }),
    );
  }

  frame({ x, y, w, h }: Box, name: string): string {
    return this.add(createFrame({ ...this.next(), x, y, width: w, height: h, name }));
  }

  /** Text whose top sits at `y`, placed by its alignment point at `x`. */
  text(x: number, y: number, words: string, options: TextOptions = {}): string {
    const { edges: _edges, fillColor: _fill, ...rest } = this.style;
    return this.add(
      createText({
        ...this.next(),
        ...rest,
        x,
        y,
        text: words,
        fontSize: options.size ?? 20,
        fontFamily: options.font ?? this.font,
        textAlign: options.align ?? 'left',
        ...(options.color && { strokeColor: options.color }),
      }),
    );
  }

  /** Text in the middle of a box, both ways. */
  label(box: Box, words: string, options: TextOptions = {}): string {
    const size = options.size ?? 20;
    const height = words.split('\n').length * size * 1.2;
    return this.text(box.x + box.w / 2, box.y + (box.h - height) / 2, words, {
      ...options,
      size,
      align: 'center',
    });
  }

  /** An arrow between two points, attached at either end to a shape where one is named. */
  arrow(
    from: [number, number],
    to: [number, number],
    options: {
      start?: string;
      end?: string;
      label?: string;
      startArrowhead?: Arrowhead;
      endArrowhead?: Arrowhead;
    } & Style = {},
  ): string {
    const { start, end, label, startArrowhead, endArrowhead, ...style } = options;
    const { edges: _edges, ...rest } = { ...this.style, ...style };
    const bound = (shapeId?: string): ArrowBinding | null =>
      shapeId ? { shapeId, anchor: { x: 0.5, y: 0.5 }, precise: false } : null;
    return this.add(
      createArrow({
        ...this.next(),
        ...rest,
        x: from[0],
        y: from[1],
        points: [
          [0, 0],
          [to[0] - from[0], to[1] - from[1]],
        ],
        startBinding: bound(start),
        endBinding: bound(end),
        ...(label !== undefined && { label }),
        ...(startArrowhead && { startArrowhead }),
        ...(endArrowhead && { endArrowhead }),
      }),
    );
  }
}

function pack(
  id: string,
  nameKey: TranslationKey,
  descriptionKey: TranslationKey,
  style: Style,
  font: string,
  items: [nameKey: TranslationKey, draw: (item: Item) => void][],
): LibraryPack {
  return {
    id,
    name: ENGLISH[nameKey] ?? nameKey,
    description: ENGLISH[descriptionKey] ?? descriptionKey,
    nameKey,
    descriptionKey,
    items: items.map(([itemKey, draw], index) => {
      const item = new Item(`${id}-${index}`, style, font);
      draw(item);
      return {
        id: `pack:${id}:${index}`,
        name: ENGLISH[itemKey] ?? itemKey,
        nameKey: itemKey,
        shapes: item.shapes,
      };
    }),
  };
}

/** A pack as the language on screen names it, and each of its items. */
export function localizePack(pack: LibraryPack, t: (key: TranslationKey) => string): LibraryPack {
  return {
    ...pack,
    name: pack.nameKey ? t(pack.nameKey) : pack.name,
    description: pack.descriptionKey ? t(pack.descriptionKey) : pack.description,
    items: pack.items.map((item) => (item.nameKey ? { ...item, name: t(item.nameKey) } : item)),
  };
}

const flowchart = pack(
  'flowchart',
  'library.pack.flowchart',
  'library.pack.flowchart.description',
  { strokeWidth: 2, roughness: 1 },
  HAND,
  [
    [
      'library.pack.flowchart.startEnd',
      (d) => {
        const box = { x: 0, y: 0, w: 160, h: 64 };
        d.ellipse(box, {}, 'Start');
      },
    ],
    [
      'library.pack.flowchart.process',
      (d) => {
        const box = { x: 0, y: 0, w: 160, h: 64 };
        d.rect(box, { edges: 'round' }, 'Process');
      },
    ],
    [
      'library.pack.flowchart.decision',
      (d) => {
        const box = { x: 0, y: 0, w: 160, h: 110 };
        d.diamond(box, {}, 'Decision?', { size: 18 });
      },
    ],
    [
      'library.pack.flowchart.inputOutput',
      (d) => {
        d.geo('parallelogram', { x: 0, y: 0, w: 180, h: 64 }, {}, 'Input');
      },
    ],
    [
      'library.pack.flowchart.database',
      (d) => {
        d.geo('cylinder', { x: 0, y: 0, w: 120, h: 110 }, {}, 'Database', { size: 18 });
      },
    ],
    [
      'library.pack.flowchart.stepToStep',
      (d) => {
        const a = { x: 0, y: 0, w: 140, h: 60 };
        const b = { x: 220, y: 0, w: 140, h: 60 };
        const first = d.rect(a, { edges: 'round' }, 'Step 1');
        const second = d.rect(b, { edges: 'round' }, 'Step 2');
        d.arrow([140, 30], [220, 30], { start: first, end: second });
      },
    ],
    [
      'library.pack.flowchart.yesNo',
      (d) => {
        const question = { x: 0, y: 0, w: 140, h: 100 };
        const yes = { x: 240, y: 20, w: 120, h: 60 };
        const no = { x: 10, y: 180, w: 120, h: 60 };
        const ask = d.diamond(question, {}, 'Ready?', { size: 18 });
        const go = d.rect(yes, { edges: 'round' }, 'Go');
        const fix = d.rect(no, { edges: 'round' }, 'Fix it');
        d.arrow([140, 50], [240, 50], { start: ask, end: go, label: 'Yes' });
        d.arrow([70, 100], [70, 180], { start: ask, end: fix, label: 'No' });
      },
    ],
    [
      'library.pack.flowchart.labelledArrow',
      (d) => {
        d.arrow([0, 0], [200, 0], { label: 'then' });
      },
    ],
    [
      'library.pack.flowchart.swimlane',
      (d) => {
        d.frame({ x: 0, y: 0, w: 720, h: 200 }, 'Lane');
      },
    ],
  ],
);

const wireframe = pack(
  'wireframe',
  'library.pack.wireframe',
  'library.pack.wireframe.description',
  { strokeWidth: 1, roughness: 0 },
  NORMAL,
  [
    [
      'library.pack.wireframe.button',
      (d) => {
        const box = { x: 0, y: 0, w: 120, h: 40 };
        d.rect(
          box,
          { edges: 'round', fillColor: SKY, fillStyle: 'solid', strokeColor: ON_FILL },
          'Button',
          { size: 16 },
        );
      },
    ],
    [
      'library.pack.wireframe.textField',
      (d) => {
        d.text(0, 0, 'Label', { size: 14 });
        d.rect({ x: 0, y: 22, w: 240, h: 40 }, { edges: 'round' });
        d.text(12, 33, 'Placeholder', { size: 16, color: MUTED });
      },
    ],
    [
      'library.pack.wireframe.searchField',
      (d) => {
        d.rect({ x: 0, y: 0, w: 280, h: 40 }, { edges: 'round' });
        d.ellipse({ x: 12, y: 11, w: 14, h: 14 }, { strokeColor: MUTED, strokeWidth: 2 });
        d.line(
          24,
          23,
          [
            [0, 0],
            [6, 6],
          ],
          { strokeColor: MUTED, strokeWidth: 2 },
        );
        d.text(40, 11, 'Search', { size: 16, color: MUTED });
      },
    ],
    [
      'library.pack.wireframe.dropdown',
      (d) => {
        d.rect({ x: 0, y: 0, w: 200, h: 40 }, { edges: 'round' });
        d.text(12, 11, 'Choose…', { size: 16 });
        d.line(176, 16, [
          [0, 0],
          [6, 6],
          [12, 0],
        ]);
      },
    ],
    [
      'library.pack.wireframe.checkbox',
      (d) => {
        d.rect({ x: 0, y: 1, w: 18, h: 18 }, { edges: 'round' });
        d.line(
          3,
          10,
          [
            [0, 0],
            [4, 5],
            [12, -5],
          ],
          { strokeColor: BLUE, strokeWidth: 2 },
        );
        d.text(28, 0, 'Remember me', { size: 16 });
      },
    ],
    [
      'library.pack.wireframe.radioButtons',
      (d) => {
        d.ellipse({ x: 0, y: 1, w: 18, h: 18 });
        d.ellipse(
          { x: 5, y: 6, w: 8, h: 8 },
          { fillColor: BLUE, fillStyle: 'solid', strokeColor: BLUE },
        );
        d.text(28, 0, 'Option A', { size: 16 });
        d.ellipse({ x: 0, y: 31, w: 18, h: 18 });
        d.text(28, 30, 'Option B', { size: 16 });
      },
    ],
    [
      'library.pack.wireframe.toggle',
      (d) => {
        d.rect(
          { x: 0, y: 0, w: 44, h: 24 },
          { edges: 'round', fillColor: BLUE, fillStyle: 'solid', strokeColor: BLUE },
        );
        d.ellipse(
          { x: 22, y: 2, w: 20, h: 20 },
          { fillColor: '#ffffff', fillStyle: 'solid', strokeColor: '#ffffff' },
        );
        d.text(56, 2, 'Notifications', { size: 16 });
      },
    ],
    [
      'library.pack.wireframe.avatar',
      (d) => {
        const box = { x: 0, y: 0, w: 48, h: 48 };
        d.ellipse(box, { fillColor: GREEN, fillStyle: 'solid', strokeColor: ON_FILL }, 'AB', {
          size: 18,
        });
      },
    ],
    [
      'library.pack.wireframe.image',
      (d) => {
        d.rect({ x: 0, y: 0, w: 200, h: 140 });
        d.line(0, 0, [
          [0, 0],
          [200, 140],
        ]);
        d.line(0, 140, [
          [0, 0],
          [200, -140],
        ]);
      },
    ],
    [
      'library.pack.wireframe.card',
      (d) => {
        d.rect({ x: 0, y: 0, w: 240, h: 230 }, { edges: 'round' });
        d.rect({ x: 12, y: 12, w: 216, h: 110 });
        d.line(12, 12, [
          [0, 0],
          [216, 110],
        ]);
        d.line(12, 122, [
          [0, 0],
          [216, -110],
        ]);
        d.text(12, 136, 'Card title', { size: 18 });
        d.text(12, 166, 'A line or two about\nwhat this card holds.', {
          size: 14,
          color: MUTED,
        });
      },
    ],
    [
      'library.pack.wireframe.navigationBar',
      (d) => {
        d.rect({ x: 0, y: 0, w: 640, h: 56 });
        d.text(16, 16, 'Logo', { size: 20 });
        d.text(340, 19, 'Home', { size: 15 });
        d.text(405, 19, 'Pricing', { size: 15 });
        d.text(480, 19, 'About', { size: 15 });
        const button = { x: 548, y: 10, w: 80, h: 36 };
        d.rect(
          button,
          { edges: 'round', fillColor: SKY, fillStyle: 'solid', strokeColor: ON_FILL },
          'Sign up',
          { size: 15 },
        );
      },
    ],
    [
      'library.pack.wireframe.dialog',
      (d) => {
        d.rect({ x: 0, y: 0, w: 360, h: 196 }, { edges: 'round' });
        d.text(20, 20, 'Delete this board?', { size: 20 });
        d.text(20, 58, 'It goes for everyone it is shared with.', {
          size: 14,
          color: MUTED,
        });
        const cancel = { x: 156, y: 140, w: 88, h: 36 };
        d.rect(cancel, { edges: 'round' }, 'Cancel', { size: 15 });
        const confirm = { x: 256, y: 140, w: 88, h: 36 };
        d.rect(
          confirm,
          { edges: 'round', fillColor: PINK, fillStyle: 'solid', strokeColor: ON_FILL },
          'Delete',
          { size: 15 },
        );
      },
    ],
    [
      'library.pack.wireframe.phoneScreen',
      (d) => {
        d.frame({ x: 0, y: 0, w: 390, h: 844 }, 'Phone');
      },
    ],
    [
      'library.pack.wireframe.desktopScreen',
      (d) => {
        d.frame({ x: 0, y: 0, w: 1280, h: 800 }, 'Desktop');
      },
    ],
  ],
);

const notes = pack(
  'notes',
  'library.pack.notes',
  'library.pack.notes.description',
  { strokeWidth: 2, roughness: 1 },
  HAND,
  [
    ...(
      [
        ['library.pack.notes.yellowSticky', NOTE_COLORS[0]],
        ['library.pack.notes.pinkSticky', NOTE_COLORS[2]],
        ['library.pack.notes.greenSticky', NOTE_COLORS[6]],
        ['library.pack.notes.blueSticky', NOTE_COLORS[4]],
      ] as const
    ).map(([name, paper]): [TranslationKey, (d: Item) => void] => [
      name,
      (d) => {
        d.note({ x: 0, y: 0, w: 200, h: 200 }, 'Idea', paper);
      },
    ]),
    [
      'library.pack.notes.numberedMarker',
      (d) => {
        const box = { x: 0, y: 0, w: 36, h: 36 };
        d.ellipse(box, { fillColor: RED, fillStyle: 'solid', strokeColor: RED });
        d.label(box, '1', { size: 20, color: '#ffffff' });
      },
    ],
    [
      'library.pack.notes.question',
      (d) => {
        const box = { x: 0, y: 0, w: 40, h: 40 };
        d.ellipse(box, { strokeColor: BLUE }, '?', { size: 26 });
      },
    ],
    [
      'library.pack.notes.callout',
      (d) => {
        const box = { x: 60, y: 0, w: 220, h: 80 };
        const note = d.rect(box, { edges: 'round' }, 'Look here');
        d.arrow([110, 80], [20, 150], { start: note });
      },
    ],
    [
      'library.pack.notes.highlight',
      (d) => {
        d.rect(
          { x: 0, y: 0, w: 240, h: 40 },
          { fillColor: YELLOW, fillStyle: 'solid', strokeColor: YELLOW, roughness: 0, opacity: 60 },
        );
      },
    ],
    [
      'library.pack.notes.heading',
      (d) => {
        d.text(0, 0, 'Heading', { size: 40 });
        d.line(0, 56, [
          [0, 0],
          [220, 0],
        ]);
      },
    ],
    [
      'library.pack.notes.checklist',
      (d) => {
        ['First thing', 'Second thing', 'Third thing'].forEach((words, row) => {
          const y = row * 34;
          d.rect({ x: 0, y: y + 2, w: 20, h: 20 });
          if (row === 0) {
            d.line(
              4,
              y + 12,
              [
                [0, 0],
                [5, 6],
                [14, -6],
              ],
              { strokeColor: '#2f9e44' },
            );
          }
          d.text(32, y, words, { size: 22 });
        });
      },
    ],
    [
      'library.pack.notes.prosAndCons',
      (d) => {
        const pros = { x: 0, y: 0, w: 200, h: 180 };
        const cons = { x: 220, y: 0, w: 200, h: 180 };
        d.rect(pros, { fillColor: GREEN, fillStyle: 'solid', strokeColor: GREEN, roughness: 0 });
        d.text(100, 14, 'Pros', { size: 24, align: 'center', color: ON_FILL });
        d.rect(cons, { fillColor: PINK, fillStyle: 'solid', strokeColor: PINK, roughness: 0 });
        d.text(320, 14, 'Cons', { size: 24, align: 'center', color: ON_FILL });
      },
    ],
    [
      'library.pack.notes.divider',
      (d) => {
        d.line(
          0,
          0,
          [
            [0, 0],
            [480, 0],
          ],
          { strokeStyle: 'dashed' },
        );
      },
    ],
  ],
);

export const LIBRARY_PACKS: readonly LibraryPack[] = [flowchart, wireframe, notes];
