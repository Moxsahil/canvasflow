import {
  DEFAULT_FONT_FAMILY,
  DEFAULT_FONT_SIZE,
  DEFAULT_NOTE_COLOR,
  DEFAULT_STROKE_COLOR,
  isArrow,
  isFreehand,
  isNote,
  isText,
  isTextContainer,
  type Arrowhead,
  type ArrowType,
  type Edges,
  type FillStyle,
  type GeoKind,
  type Roughness,
  type Shape,
  type StrokeStyle,
} from '@canvasflow/canvas-engine';
import type { Tool } from './board-tools';

/** What the next shape is drawn with, and what the style panel sets. */
export interface BoardStyle {
  readonly strokeColor: string;
  readonly fillColor: string | null;
  readonly fillStyle: FillStyle;
  readonly strokeWidth: number;
  readonly strokeStyle: StrokeStyle;
  readonly roughness: Roughness;
  readonly edges: Edges;
  readonly opacity: number;
  readonly fontFamily: string;
  readonly fontSize: number;
  readonly textAlign: 'left' | 'center' | 'right';
  readonly arrowType: ArrowType;
  readonly startArrowhead: Arrowhead;
  readonly endArrowhead: Arrowhead;
  readonly simulatePressure: boolean;
  /** The words inside a shape; null takes the stroke's colour. */
  readonly textColor: string | null;
  /** A note's own paper, size and alignment, apart from every other shape's. */
  readonly noteColor: string;
  readonly noteFontSize: number;
  readonly noteTextAlign: 'left' | 'center' | 'right';
  /** The outline the Shapes tool draws. */
  readonly geo: GeoKind;
}

/** What the editor starts every new board with. */
export const DEFAULT_STYLE: BoardStyle = {
  strokeColor: DEFAULT_STROKE_COLOR,
  fillColor: null,
  fillStyle: 'hachure',
  strokeWidth: 2,
  strokeStyle: 'solid',
  roughness: 0,
  edges: 'round',
  opacity: 100,
  fontFamily: DEFAULT_FONT_FAMILY,
  fontSize: DEFAULT_FONT_SIZE,
  textAlign: 'left',
  arrowType: 'straight',
  startArrowhead: 'none',
  endArrowhead: 'triangle',
  simulatePressure: false,
  textColor: null,
  noteColor: DEFAULT_NOTE_COLOR,
  noteFontSize: 28,
  noteTextAlign: 'center',
  geo: 'triangle',
};

/** A shape's own style, for the panel to show; what its kind lacks comes from `fallback`. */
export function styleOf(shape: Shape, fallback: BoardStyle): BoardStyle {
  const words = isText(shape) || isNote(shape) ? shape : null;
  const box = isTextContainer(shape) ? shape : null;
  const arrow = isArrow(shape) ? shape : null;
  return {
    ...fallback,
    strokeColor: shape.strokeColor,
    fillColor: shape.fillColor,
    fillStyle: shape.fillStyle,
    strokeWidth: shape.strokeWidth,
    strokeStyle: shape.strokeStyle,
    roughness: shape.roughness,
    opacity: shape.opacity,
    edges: ('edges' in shape ? shape.edges : undefined) ?? fallback.edges,
    fontFamily: words?.fontFamily ?? box?.fontFamily ?? fallback.fontFamily,
    fontSize: words?.fontSize ?? box?.fontSize ?? fallback.fontSize,
    textAlign: words?.textAlign ?? (box ? (box.textAlign ?? 'center') : fallback.textAlign),
    arrowType: arrow?.arrowType ?? fallback.arrowType,
    startArrowhead: arrow?.startArrowhead ?? fallback.startArrowhead,
    endArrowhead: arrow?.endArrowhead ?? fallback.endArrowhead,
    simulatePressure: isFreehand(shape) ? shape.simulatePressure : fallback.simulatePressure,
    textColor: box ? (box.textColor ?? null) : fallback.textColor,
  };
}

/** The pending style as the next note takes it. */
export const noteStyle = (style: BoardStyle): BoardStyle => ({
  ...style,
  fillColor: style.noteColor,
  fontSize: style.noteFontSize,
  textAlign: style.noteTextAlign,
});

/** The kind of shape a tool makes, or null for one that makes none to style. */
export function kindOf(tool: Tool): Shape['kind'] | null {
  return tool === 'hand' || tool === 'select' || tool === 'eraser' || tool === 'image'
    ? null
    : tool;
}

type Kind = Shape['kind'];
const FILLED = new Set<Kind>(['rectangle', 'ellipse', 'diamond', 'geo', 'line', 'freehand']);
const EDGED = new Set<Kind>(['rectangle', 'diamond', 'geo', 'line', 'arrow']);

/** Which of the panel's sections apply to these kinds: only those they all share. */
export function sectionsFor(
  kinds: readonly Kind[],
  { filled, worded, cornerless }: { filled: boolean; worded: boolean; cornerless: boolean },
) {
  const every = (test: (kind: Kind) => boolean) => kinds.length > 0 && kinds.every(test);
  const text = every((kind) => kind === 'text');
  const note = every((kind) => kind === 'note');
  const freehand = every((kind) => kind === 'freehand');
  const stroke = !kinds.some((kind) => kind === 'text' || kind === 'note' || kind === 'image');
  const fill = every((kind) => FILLED.has(kind));
  return {
    text,
    note,
    stroke,
    /** Dash and look, which a hand-drawn line is not offered. */
    treatments: stroke && !freehand,
    pressure: freehand,
    fill,
    pattern: fill && filled,
    corners: every((kind) => EDGED.has(kind)) && !cornerless,
    arrow: every((kind) => kind === 'arrow'),
    words: worded,
  };
}

export type Sections = ReturnType<typeof sectionsFor>;

interface ColourPick<T extends string | null = string> {
  readonly value: T;
  readonly label: string;
}

export const STROKE_PICKS: readonly ColourPick[] = [
  { value: '#1e1e1e', label: 'Black' },
  { value: '#e03131', label: 'Red' },
  { value: '#2f9e44', label: 'Green' },
  { value: '#1971c2', label: 'Blue' },
  { value: '#f08c00', label: 'Orange' },
];

export const TEXT_PICKS: readonly ColourPick[] = [
  { value: '#1e1e1e', label: 'Black' },
  { value: '#ffffff', label: 'White' },
  { value: '#e03131', label: 'Red' },
  { value: '#1971c2', label: 'Blue' },
  { value: '#2f9e44', label: 'Green' },
];

export const FILL_PICKS: readonly ColourPick<string | null>[] = [
  { value: null, label: 'Transparent' },
  { value: '#fa5252', label: 'Red' },
  { value: '#40c057', label: 'Green' },
  { value: '#228be6', label: 'Blue' },
  { value: '#fab005', label: 'Yellow' },
];

export const NOTE_PICKS: readonly ColourPick[] = [
  { value: '#ffec99', label: 'Yellow' },
  { value: '#ffd8a8', label: 'Orange' },
  { value: '#fcc2d7', label: 'Pink' },
  { value: '#d0bfff', label: 'Purple' },
  { value: '#a5d8ff', label: 'Blue' },
  { value: '#96f2d7', label: 'Teal' },
  { value: '#b2f2bb', label: 'Green' },
  { value: '#e9ecef', label: 'Gray' },
];

export const FONTS = [
  { value: DEFAULT_FONT_FAMILY, label: 'Hand-drawn' },
  { value: 'Helvetica, Arial, system-ui, sans-serif', label: 'Normal' },
  { value: '"JetBrains Mono", "Fira Code", monospace', label: 'Code' },
] as const;
