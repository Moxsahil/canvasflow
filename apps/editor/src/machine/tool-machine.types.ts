import type { Tool } from '@/tools/tool';
import {
  DEFAULT_FONT_FAMILY,
  DEFAULT_FONT_SIZE,
  DEFAULT_NOTE_COLOR,
  DEFAULT_STROKE_COLOR,
  type Arrowhead,
  type ArrowType,
  type Edges,
  type FillStyle,
  type GeoKind,
  type MindMapLayout,
  type MindMapLines,
  type TopicLook,
  type Roughness,
  type Shape,
  type StrokeStyle,
} from '@canvasflow/canvas-engine';

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Camera {
  /** World - space translation (in canvas coordinates)*/
  readonly x: number;
  readonly y: number;
  /** 1.0 = 100%, 0.1% = 10% (max out), 5.0 = 500% (max in). */
  readonly zoom: number;
}

export const IDENTITY_CAMERA: Camera = { x: 0, y: 0, zoom: 1 };
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 5;

/**
 * The `scale` to stamp on the next shape drawn.
 *
 * The reciprocal of the zoom is the whole of the feature: a stroke drawn at
 * 25% is stored four times as wide, and four times as wide seen through a
 * quarter-scale camera is the weight it would have had at 1:1. So what gets
 * drawn always matches what was on screen when it was drawn, at any zoom.
 *
 * Read once, when the shape is made. It is deliberately not consulted again —
 * a shape keeps the size it was born at, and turning the preference off leaves
 * everything already on the board exactly as it is.
 */
export function newShapeScale(camera: Camera, dynamicSize: boolean): number {
  return dynamicSize ? 1 / camera.zoom : 1;
}

export type HandleIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/**
 * A point of a line or arrow that a gesture has hold of.
 *
 * The shape it came from is not carried here: the Editor holds the shape as it
 * was when the drag began, so that every frame is computed from one fixed
 * starting point rather than from the shape it wrote on the frame before.
 */
export interface VertexGrab {
  /** Which stored point moves. */
  readonly index: number;
  /**
   * True when the drag began on a handle between two points, and so has to add
   * the point at `index` before it can move it.
   */
  readonly inserts: boolean;
  /**
   * True when the drag began on the middle of a run of an elbow arrow, and
   * slides that run, from point `index` to the next, sideways.
   */
  readonly segment?: boolean;
}

/**
 * Style applied to the next shape drawn. The properties panel edits this when
 * nothing is selected, so a tool "remembers" the look you last chose.
 *
 * It carries the union of every kind's styleable fields; the panel shows only
 * the ones that apply to what's being edited, and the shape factories ignore
 * whatever doesn't belong to them.
 */
export interface ItemStyle {
  readonly strokeColor: string;
  readonly fillColor: string | null;
  readonly fillStyle: FillStyle;
  readonly strokeWidth: number;
  readonly strokeStyle: StrokeStyle;
  readonly roughness: Roughness;
  readonly edges: Edges;
  /** 0–100. */
  readonly opacity: number;
  // text
  readonly fontFamily: string;
  readonly fontSize: number;
  readonly textAlign: 'left' | 'center' | 'right';
  // arrow
  readonly arrowType: ArrowType;
  readonly startArrowhead: Arrowhead;
  readonly endArrowhead: Arrowhead;
  // freehand
  readonly simulatePressure: boolean;
  // mind map: the map's layout and lines, read off its centre, and a topic's
  // own outline
  readonly mapLayout: MindMapLayout;
  readonly mapLines: MindMapLines;
  readonly topicShape: TopicLook;
  // sticky note: its paper, and the size and alignment of its words, kept
  // apart from the fill, size and alignment every other shape shares — a
  // note always has paper, and its words sit larger and centred
  readonly noteColor: string;
  readonly noteFontSize: number;
  readonly noteTextAlign: 'left' | 'center' | 'right';
  // a shape's own words: their colour, or null to take the stroke's
  readonly textColor: string | null;
  // the outline the shapes tool draws: the one last picked from its grid
  readonly geo: GeoKind;
}

/** strokeColor matches the first swatch in the panel, so it opens with a selection. */
export const DEFAULT_ITEM_STYLE: ItemStyle = {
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
  mapLayout: 'both',
  mapLines: 'curved',
  topicShape: 'rounded',
  noteColor: DEFAULT_NOTE_COLOR,
  // The large step of the panel's sizes: a note is read from further off
  // than a label, and its words shrink to fit anyway.
  noteFontSize: 28,
  noteTextAlign: 'center',
  textColor: null,
  geo: 'triangle',
};

export interface ToolMachineContext {
  /** Currently active tool. */
  activeTool: Tool;
  /** Where the current pointer-down started (canvas coords). */
  pointerDownAt: Point | null;
  /** The shape being drawn right now (null when not drawing). */
  newElement: Shape | null;
  /** Freehand accumulates points as the pointer moves. */
  freehandPoints: Array<readonly [number, number]>;
  /**
   * The stroke the sketch tool is tracing, in world coordinates.
   *
   * World rather than relative to where the gesture began, because these are
   * read as a shape rather than drawn: the reading answers in the same space it
   * was asked in, so the shape lands where the stroke was without a translation
   * step in between.
   */
  sketchPoints: Array<readonly [number, number]>;
  /** Position where text tool was clicked (null when not editing text). */
  textEditingAt: Point | null;
  /** Id of the existing text shape being edited, or null when creating new text. */
  editingTextShapeId: string | null;
  /** The camera transform for the viewport. */
  camera: Camera;
  /** True while user is holding Space to pan. */
  isSpacePressed: boolean;

  /**
   * Whether a tool stays active after it makes a shape.
   *
   * Mirrored from the `toolLock` preference rather than read from it, so the
   * transition that acts on it stays a pure function of the machine's own
   * context — the same reason `itemStyle` lives here.
   */
  toolLocked: boolean;

  /**
   * Whether a new shape is sized against the screen instead of the board.
   *
   * Mirrored from the `dynamicSize` preference for the same reason as
   * `toolLocked`: the creation actions read it together with `camera`, and
   * both belong to the machine's own context so those actions stay pure.
   */
  dynamicSize: boolean;

  /**
   * Whether every new shape is dealt a colour of its own instead of taking the
   * one in `itemStyle`. Mirrored from the `randomColors` preference.
   */
  randomColors: boolean;

  /** The colours dealt lately, oldest first, so the next is not one of them. */
  recentColors: string[];

  /**
   * The style the stroke being sketched is drawn in, settled when it starts:
   * the shape is made afresh on every move, and must not change colour as it
   * is. Null when nothing is being sketched.
   */
  sketchStyle: ItemStyle | null;

  /**
   * Whether a press with a shape tool that never became a drag puts down a
   * shape of the usual size, centred on the press. On for a phone, where a
   * drag the length of a shape is a lot to ask of a thumb; off elsewhere,
   * where a stray click should make nothing.
   */
  tapToPlace: boolean;

  selectedIds: string[];

  marquee: { x: number; y: number; width: number; height: number } | null;

  dragOriginShapes: Record<string, Shape>;

  resizeHandle: HandleIndex | null;
  resizeOriginShape: Shape | null;

  /** The point of a line or arrow being dragged, or null. */
  vertexGrab: VertexGrab | null;

  /** Style used for shapes drawn from here on. */
  itemStyle: ItemStyle;

  /**
   * Shapes the eraser has swept over but not yet deleted. They render faded
   * until the stroke ends, so the gesture stays reversible while in progress.
   */
  erasePending: string[];
}

export type ToolMachineEvent =
  | { type: 'SELECT_TOOL'; tool: Tool }
  | {
      type: 'POINTER_DOWN';
      point: Point;
      button: number;
      shiftKey: boolean;
      hitShapeId: string | null;
      hitHandle: HandleIndex | null;
      /** Set instead of `hitHandle` when the press landed on a point handle. */
      hitVertex: VertexGrab | null;
      /** The press landed on the dot that turns the one selected shape. */
      hitRotate?: boolean;
    }
  | { type: 'POINTER_MOVE'; point: Point; screenDelta: Point }
  | { type: 'POINTER_UP'; point: Point }
  | { type: 'ESCAPE' }
  /**
   * `shapeId` is the text shape the Editor just created, so the machine can
   * hold it selected on the way back to select. Absent when the commit edited
   * an existing shape, or emptied one out of existence.
   */
  | { type: 'COMMIT_TEXT'; text: string; shapeId?: string }
  | { type: 'CANCEL_TEXT' }
  | { type: 'EDIT_TEXT_SHAPE'; shapeId: string; position: Point; existingText: string }
  /**
   * Open an empty text box at a point on the board, for the double press that
   * asks for one. `EDIT_TEXT_SHAPE` reopens text that already exists; this
   * makes text where there is none, wherever the gesture landed.
   */
  | { type: 'START_TEXT_AT'; point: Point }
  | { type: 'SPACE_DOWN' }
  | { type: 'SPACE_UP' }
  | { type: 'PAN_BY'; dx: number; dy: number }
  | { type: 'ZOOM_BY'; delta: number; anchor: Point }
  | { type: 'SET_CAMERA'; camera: Camera }
  | { type: 'DELETE_SELECTED' }
  | { type: 'SELECT_ALL'; shapeIds: string[] }
  | { type: 'DESELECT' }
  | { type: 'SET_ITEM_STYLE'; style: Partial<ItemStyle> }
  | { type: 'SET_TOOL_LOCK'; locked: boolean }
  | { type: 'SET_DYNAMIC_SIZE'; enabled: boolean }
  | { type: 'SET_RANDOM_COLORS'; enabled: boolean }
  | { type: 'SET_TAP_TO_PLACE'; enabled: boolean }
  | { type: 'ERASE_MARK'; ids: readonly string[]; restore: boolean }
  | { type: 'INTERNAL_UPDATE_SHAPES'; shapes: Shape[] };

export interface ShapeCommitted {
  shape: Shape;
}

export interface ShapesUpdated {
  shapes: Shape[];
}

export interface ShapesDeleted {
  ids: string[];
}
