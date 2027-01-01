import type { FC, SVGProps } from 'react';
import type { TranslationKey } from '../i18n';
import {
  HandIcon,
  InsertIcon,
  SelectIcon,
  RectangleIcon,
  EllipseIcon,
  DiamondIcon,
  ShapesIcon,
  LineIcon,
  ArrowIcon,
  FreehandIcon,
  TextIcon,
  ImageIcon,
  EmbedIcon,
  CommentIcon,
  FrameIcon,
  MindMapIcon,
  NoteIcon,
  LaserIcon,
  SketchIcon,
  EraserIcon,
  TableIcon,
  BucketIcon,
} from '../assets/icons';

export type Tool =
  | 'hand'
  | 'select'
  | 'rectangle'
  // | 'circle'
  | 'ellipse'
  | 'diamond'
  | 'geo'
  | 'line'
  | 'arrow'
  | 'freehand'
  | 'sketch'
  | 'text'
  | 'image'
  | 'table'
  | 'insert'
  | 'embed'
  | 'frame'
  | 'mindmap'
  | 'note'
  | 'laser'
  | 'comment'
  | 'bucket'
  | 'eraser';

export const TOOL_TO_SHAPE_KIND = {
  rectangle: 'rectangle',
  // circle: 'circle',
  ellipse: 'ellipse',
  diamond: 'diamond',
  // Whichever outline was last picked from its grid: they all take the same
  // style controls, so the kind answers for every one of them.
  geo: 'geo',
  line: 'line',
  arrow: 'arrow',
  freehand: 'freehand',
  // The sketch tool draws whichever of five kinds it reads, so no one kind is
  // the truth here. It answers with the rectangle because this drives which
  // style controls the properties panel offers, and a rectangle's are the
  // union of what the other four accept bar arrowheads — stroke, fill and
  // corners all carry over to whatever the stroke turns out to be.
  sketch: 'rectangle',
  text: 'text',
  image: 'image',
  frame: 'frame',
  // A topic's look is its branch colour and its fill, which the panel offers
  // whatever kind it is asked about, so the mind map answers with its own.
  mindmap: 'topic',
  note: 'note',
  // The laser is absent on purpose: it paints a trail that fades, not a shape,
  // so there is no kind for it to map to. Nor is there one for the comment
  // tool, which leaves a pin on the board and no shape in it, or for the
  // embed tool, whose shape has no style for the panel to set. The table tool
  // puts its table down at once and is never the tool in hand. The bucket
  // makes a shape, but the panel offers it only a fill, so it is asked for by
  // name rather than through a kind.
} as const satisfies Record<
  Exclude<
    Tool,
    'hand' | 'select' | 'eraser' | 'laser' | 'comment' | 'embed' | 'bucket' | 'table' | 'insert'
  >,
  string
>;

export interface ToolMeta {
  readonly id: Tool;
  readonly labelKey: TranslationKey;
  readonly icon: FC<SVGProps<SVGSVGElement>>;
  /** Letter shortcut. */
  readonly shortcut: string;
  /** Digit shortcut. Unpainted — it reaches the user through the button's
   * `aria-keyshortcuts` and the shortcuts modal. Hand has none. */
  readonly numericKey: string | null;
  /**
   * Lives behind the toolbar's overflow control rather than in the row itself.
   *
   * The row is a fixed piece of screen furniture and every tool added to it
   * makes the board smaller. What earns a place in it is being reached for
   * while drawing; a tool you pick deliberately, once, for a particular job
   * can afford the extra click. New tools should default to here, and only
   * move out when the row is genuinely where they belong.
   */
  readonly overflow?: boolean;
}

/**
 * The single source of truth for tools: drives toolbar rendering and keyboard
 * dispatch alike, so a tool can't appear in one and be missing from the other.
 * Array order is the toolbar order.
 */
export const TOOLS: readonly ToolMeta[] = [
  { id: 'hand', labelKey: 'tools.hand', icon: HandIcon, shortcut: 'H', numericKey: null },
  { id: 'select', labelKey: 'tools.select', icon: SelectIcon, shortcut: 'V', numericKey: '1' },
  {
    id: 'rectangle',
    labelKey: 'tools.rectangle',
    icon: RectangleIcon,
    shortcut: 'R',
    numericKey: '2',
  },
  { id: 'diamond', labelKey: 'tools.diamond', icon: DiamondIcon, shortcut: 'D', numericKey: '3' },
  { id: 'ellipse', labelKey: 'tools.ellipse', icon: EllipseIcon, shortcut: 'C', numericKey: '4' },
  // In the row rather than the overflow: a triangle or a block arrow is
  // reached for while drawing, like the three boxes beside it. Every digit is
  // taken, so it has a letter only.
  { id: 'geo', labelKey: 'tools.geo', icon: ShapesIcon, shortcut: 'G', numericKey: null },
  { id: 'arrow', labelKey: 'tools.arrow', icon: ArrowIcon, shortcut: 'A', numericKey: '5' },
  { id: 'line', labelKey: 'tools.line', icon: LineIcon, shortcut: 'L', numericKey: '6' },
  {
    id: 'freehand',
    labelKey: 'tools.freehand',
    icon: FreehandIcon,
    shortcut: 'P',
    numericKey: '7',
  },
  { id: 'text', labelKey: 'tools.text', icon: TextIcon, shortcut: 'T', numericKey: '8' },
  { id: 'image', labelKey: 'tools.image', icon: ImageIcon, shortcut: 'I', numericKey: '9' },
  { id: 'table', labelKey: 'tools.table', icon: TableIcon, shortcut: 'J', numericKey: null },
  // These live in the overflow, and none takes a digit: a comment is left on
  // a board rather than drawn on it, you lay out frames before the work,
  // point with the laser while presenting it, reach for the sketch tool for a
  // run of shapes rather than for one, embed a page once for the board rather
  // than while drawing on it, and colour in with the bucket once the outlines
  // are down. None is something you flick to mid-drawing, which is what the
  // row is for.
  {
    id: 'comment',
    labelKey: 'tools.comment',
    icon: CommentIcon,
    shortcut: 'M',
    numericKey: null,
    overflow: true,
  },
  {
    id: 'frame',
    labelKey: 'tools.frame',
    icon: FrameIcon,
    shortcut: 'F',
    numericKey: null,
    overflow: true,
  },
  {
    id: 'mindmap',
    labelKey: 'tools.mindMap',
    icon: MindMapIcon,
    shortcut: 'N',
    numericKey: null,
    overflow: true,
  },
  {
    id: 'note',
    labelKey: 'tools.note',
    icon: NoteIcon,
    shortcut: 'S',
    numericKey: null,
    overflow: true,
  },
  {
    id: 'sketch',
    labelKey: 'tools.sketch',
    icon: SketchIcon,
    shortcut: 'X',
    numericKey: null,
    overflow: true,
  },
  {
    id: 'laser',
    labelKey: 'tools.laser',
    icon: LaserIcon,
    shortcut: 'K',
    numericKey: null,
    overflow: true,
  },
  {
    id: 'bucket',
    labelKey: 'tools.bucket',
    icon: BucketIcon,
    shortcut: 'B',
    numericKey: null,
    overflow: true,
  },
  {
    id: 'embed',
    labelKey: 'tools.embed',
    icon: EmbedIcon,
    shortcut: 'W',
    numericKey: null,
    overflow: true,
  },
  { id: 'eraser', labelKey: 'tools.eraser', icon: EraserIcon, shortcut: 'E', numericKey: '0' },
  // A menu of things to put down rather than a tool of its own, so it ends the
  // row. Its key is the one that opens such a menu wherever words are written.
  { id: 'insert', labelKey: 'tools.insert', icon: InsertIcon, shortcut: '/', numericKey: null },
];

/**
 * Tools that open a picker — of files, a table's size or what to insert — the moment they
 * are chosen, rather than waiting for a drag on the canvas. Selecting one is
 * already the whole gesture, so the toolbar never makes it the tool in hand.
 */
export function isPickerTool(tool: Tool): boolean {
  return tool === 'image' || tool === 'table' || tool === 'insert';
}

/**
 * Tools the lock has nothing to say about, and which therefore never hand you
 * back to select.
 *
 * Three kinds of exemption. Select, hand and comment make no shape at all. The
 * eraser and the laser are already modes — they run until you leave them, so
 * there is nothing for a lock to hold. The image tool opens a picker rather
 * than drawing, and the table tool a size grid, and neither ever becomes the
 * active tool at all; the embed tool
 * places one box and then waits on its link, which a second box would cut off.
 *
 * Freehand and sketch are the interesting ones: both make a shape like any
 * other tool, but both are reached for to draw a run rather than one thing. A
 * pencil that dropped you into select after every stroke would be unusable,
 * and sketching shapes one after another is the whole point of that tool. So
 * the two stay put whether the lock is on or off. The bucket is the same:
 * colouring in is one area after another, so it stays in hand too.
 */
const NON_LOCKABLE_TOOLS: ReadonlySet<Tool> = new Set<Tool>([
  'select',
  'hand',
  'eraser',
  'laser',
  'comment',
  'image',
  'table',
  'insert',
  'embed',
  'freehand',
  'sketch',
  'bucket',
]);

/** Whether the tool lock decides what happens after this tool makes a shape. */
export function isLockableTool(tool: Tool): boolean {
  return !NON_LOCKABLE_TOOLS.has(tool);
}

/**
 * The tools a viewer still gets. Selecting and panning read the board without
 * touching it, so withholding them would only make a read-only board harder to
 * look at.
 *
 * The laser qualifies for exactly the same reason — its trail is presence, not
 * document — and it is the one tool a viewer most needs during a live review,
 * where the whole point is asking about a part of the board out loud.
 */
export const VIEW_ONLY_TOOLS: ReadonlySet<Tool> = new Set<Tool>(['select', 'hand', 'laser']);

/**
 * The one tool view mode keeps. Looking at a board is panning it, and the
 * select tool would only outline shapes that cannot then be moved — so every
 * press on the canvas is the hand, whatever key was pressed last.
 */
export const VIEW_MODE_TOOL: Tool = 'hand';
