import {
  createArrow,
  createEllipse,
  createFrame,
  createGeo,
  createLine,
  createNote,
  createRectangle,
  createText,
  DEFAULT_STROKE_COLOR,
  type AppearEffect,
  type ArrowBinding,
  type BaseStyleInput,
  type FrameShape,
  type GeoKind,
  type Shape,
} from '@canvasflow/canvas-engine';
import { SLIDE_GAP, SLIDE_SIZE } from './slide-placement';

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A shape's look, its words' size, and the step it comes in at while presented. */
interface Options extends BaseStyleInput {
  readonly size?: number;
  readonly textColor?: string;
  readonly step?: number;
  readonly effect?: AppearEffect;
}

/** A deck's colour: for lines, and the paler one its shapes are filled with. */
export interface Tint {
  readonly line: string;
  readonly pale: string;
}

/**
 * A filled shape, whose words are dark on the pale colour whichever theme the
 * board is in. Words left to the shape's own colour would be too dim on a dark
 * board.
 */
export function tinted({ line, pale }: Tint) {
  return {
    strokeColor: line,
    fillColor: pale,
    fillStyle: 'solid',
    textColor: DEFAULT_STROKE_COLOR,
  } as const;
}

/**
 * Draws one slide of a template, in the slide's own coordinates: 0, 0 is its
 * top left corner and `SLIDE_SIZE` its bottom right. Shapes are numbered and
 * seeded, so a template looks the same every time it is shown. Ink is left at
 * the board's own, which turns light on a dark board.
 */
export class TemplateSlide {
  readonly shapes: Shape[] = [];
  private readonly frame: FrameShape;

  constructor(
    private readonly prefix: string,
    index: number,
    name: string,
    notes: string,
  ) {
    this.frame = createFrame({
      id: `${prefix}-frame`,
      seed: 1,
      x: index * (SLIDE_SIZE.width + SLIDE_GAP),
      y: 0,
      ...SLIDE_SIZE,
      name,
      notes,
    });
    this.shapes.push(this.frame);
  }

  private next() {
    const count = this.shapes.length;
    return { id: `${this.prefix}-${count}`, seed: 1000 + count * 7919 };
  }

  private add(shape: Shape, { step, effect = 'fade' }: Options): string {
    this.shapes.push({
      ...shape,
      frameId: this.frame.id,
      ...(step !== undefined && { appear: { effect, step } }),
    });
    return shape.id;
  }

  private at(x: number, y: number) {
    return { x: this.frame.x + x, y: this.frame.y + y };
  }

  text(
    x: number,
    y: number,
    text: string,
    options: Options & { align?: 'left' | 'center' | 'right' } = {},
  ): string {
    const { size = 36, align = 'left', step: _step, effect: _effect, ...style } = options;
    return this.add(
      createText({
        ...this.next(),
        ...style,
        ...this.at(x, y),
        text,
        fontSize: size,
        textAlign: align,
      }),
      options,
    );
  }

  /** A slide's heading, with a hand-drawn line under it in the deck's colour. */
  heading(text: string, colour: string): void {
    this.text(110, 104, text, { size: 64 });
    this.line(112, 194, [150, 0], { strokeColor: colour, strokeWidth: 6 });
  }

  box({ x, y, w, h }: Box, label = '', options: Options = {}): string {
    const { size = 34, step: _step, effect: _effect, ...style } = options;
    return this.add(
      createRectangle({
        ...this.next(),
        strokeWidth: 3,
        ...style,
        ...this.at(x, y),
        width: w,
        height: h,
        edges: 'round',
        ...words(label, size),
      }),
      options,
    );
  }

  ellipse({ x, y, w, h }: Box, label = '', options: Options = {}): string {
    const { size = 34, step: _step, effect: _effect, ...style } = options;
    return this.add(
      createEllipse({
        ...this.next(),
        strokeWidth: 3,
        ...style,
        ...this.at(x, y),
        width: w,
        height: h,
        ...words(label, size),
      }),
      options,
    );
  }

  geo(geo: GeoKind, { x, y, w, h }: Box, options: Options = {}): string {
    const { size: _size, step: _step, effect: _effect, ...style } = options;
    return this.add(
      createGeo({
        ...this.next(),
        strokeWidth: 3,
        ...style,
        geo,
        ...this.at(x, y),
        width: w,
        height: h,
        edges: 'round',
      }),
      options,
    );
  }

  note({ x, y, w, h }: Box, text: string, colour: string, options: Options = {}): string {
    return this.add(
      createNote({
        ...this.next(),
        ...this.at(x, y),
        width: w,
        height: h,
        text,
        fontSize: options.size ?? 36,
        fillColor: colour,
      }),
      options,
    );
  }

  /** A line from a point, through each of the offsets from it. */
  line(x: number, y: number, to: [number, number] | [number, number][], options: Options = {}) {
    const { size: _size, step: _step, effect: _effect, ...style } = options;
    const points = (typeof to[0] === 'number' ? [to] : to) as [number, number][];
    return this.add(
      createLine({
        ...this.next(),
        strokeWidth: 3,
        ...style,
        ...this.at(x, y),
        points: [[0, 0], ...points],
      }),
      options,
    );
  }

  /** An arrow between two of the slide's shapes, which it stays joined to. */
  arrow(
    from: [number, number],
    to: [number, number],
    start: string,
    end: string,
    options: Options = {},
  ): string {
    const { size: _size, step: _step, effect: _effect, ...style } = options;
    const joined = (shapeId: string): ArrowBinding => ({
      shapeId,
      anchor: { x: 0.5, y: 0.5 },
      precise: false,
    });
    return this.add(
      createArrow({
        ...this.next(),
        strokeWidth: 3,
        ...style,
        ...this.at(...from),
        points: [
          [0, 0],
          [to[0] - from[0], to[1] - from[1]],
        ],
        startBinding: joined(start),
        endBinding: joined(end),
      }),
      options,
    );
  }
}

function words(label: string, size: number) {
  return label === '' ? {} : { label, fontSize: size, textAlign: 'center' as const };
}
