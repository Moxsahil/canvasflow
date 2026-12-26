import type { GeoKind } from '@canvasflow/canvas-engine';
import {
  ArrowIcon,
  BucketIcon,
  CommentIcon,
  DiamondIcon,
  EllipseIcon,
  EmbedIcon,
  EraserIcon,
  FrameIcon,
  FreehandIcon,
  GEO_ICONS,
  HandIcon,
  ImageIcon,
  LaserIcon,
  LineIcon,
  MindMapIcon,
  NoteIcon,
  RectangleIcon,
  SelectIcon,
  SketchIcon,
  TextIcon,
  type Icon,
} from './board-icons';

export type Tool =
  | 'hand'
  | 'select'
  | 'rectangle'
  | 'diamond'
  | 'ellipse'
  | 'geo'
  | 'arrow'
  | 'line'
  | 'freehand'
  | 'text'
  | 'image'
  | 'eraser'
  | 'note';

export interface ToolMeta {
  readonly id: Tool;
  readonly label: string;
  /** The letter that picks it, and the digit, as in the editor. */
  readonly key: string;
  readonly digit?: string;
  readonly icon: Icon;
}

/** The tools on the page's board, in the editor's order and with its keys. */
export const TOOLS: readonly ToolMeta[] = [
  { id: 'hand', label: 'Hand', key: 'H', icon: HandIcon },
  { id: 'select', label: 'Select', key: 'V', digit: '1', icon: SelectIcon },
  { id: 'rectangle', label: 'Rectangle', key: 'R', digit: '2', icon: RectangleIcon },
  { id: 'diamond', label: 'Diamond', key: 'D', digit: '3', icon: DiamondIcon },
  { id: 'ellipse', label: 'Ellipse', key: 'C', digit: '4', icon: EllipseIcon },
  { id: 'geo', label: 'Shapes', key: 'G', icon: GEO_ICONS.triangle },
  { id: 'arrow', label: 'Arrow', key: 'A', digit: '5', icon: ArrowIcon },
  { id: 'line', label: 'Line', key: 'L', digit: '6', icon: LineIcon },
  { id: 'freehand', label: 'Freehand', key: 'P', digit: '7', icon: FreehandIcon },
  { id: 'text', label: 'Text', key: 'T', digit: '8', icon: TextIcon },
  { id: 'image', label: 'Image', key: 'I', digit: '9', icon: ImageIcon },
  { id: 'eraser', label: 'Eraser', key: 'E', digit: '0', icon: EraserIcon },
  { id: 'note', label: 'Sticky note', key: 'S', icon: NoteIcon },
];

/** Kept behind the chevron at the end of the row, as in the editor. */
export const BEHIND_CHEVRON: ReadonlySet<Tool> = new Set<Tool>(['note']);

/** The rest of the editor's list, which need a real board: each opens the editor. */
export const EDITOR_ONLY: readonly { readonly label: string; readonly icon: Icon }[] = [
  { label: 'Comment', icon: CommentIcon },
  { label: 'Frame', icon: FrameIcon },
  { label: 'Mind map', icon: MindMapIcon },
  { label: 'Sketch to shape', icon: SketchIcon },
  { label: 'Laser pointer', icon: LaserIcon },
  { label: 'Bucket fill', icon: BucketIcon },
  { label: 'Embed', icon: EmbedIcon },
];

/** On a narrow board, tools that share one slot: the first stands for the rest. */
export const FAMILIES: readonly (readonly Tool[])[] = [
  ['rectangle', 'diamond', 'ellipse', 'geo'],
  ['arrow', 'line'],
];

export const familyOf = (tool: Tool): readonly Tool[] | undefined =>
  FAMILIES.find((family) => family.includes(tool));

/** The order tools earn a place in a narrow row. The hand is last: two fingers move the board. */
const NARROW_ORDER: readonly Tool[] = [
  'select',
  'freehand',
  'eraser',
  'rectangle',
  'arrow',
  'text',
  'note',
  'image',
  'hand',
];

/** The tools a row this wide holds, one slot kept for the chevron. */
export function narrowRow(width: number): { row: readonly Tool[]; rest: readonly Tool[] } {
  // 40px buttons 4px apart, inside the bar's own 14px of frame.
  const slots = Math.max(4, Math.floor((width - 14 + 4) / 44) - 1);
  return { row: NARROW_ORDER.slice(0, slots), rest: NARROW_ORDER.slice(slots) };
}

export const toolMeta = (id: Tool): ToolMeta => TOOLS.find((tool) => tool.id === id)!;

/** The lock keeps these in hand after a shape is made; the others stay anyway, or make none. */
export const LOCKABLE: ReadonlySet<Tool> = new Set<Tool>([
  'rectangle',
  'diamond',
  'ellipse',
  'geo',
  'arrow',
  'line',
  'text',
  'note',
]);

export const GEO_LABELS: Readonly<Record<GeoKind, string>> = {
  triangle: 'Triangle',
  'right-triangle': 'Right triangle',
  pentagon: 'Pentagon',
  hexagon: 'Hexagon',
  octagon: 'Octagon',
  star: 'Star',
  cross: 'Cross',
  parallelogram: 'Parallelogram',
  trapezoid: 'Trapezoid',
  chevron: 'Chevron',
  'arrow-right': 'Right arrow',
  'arrow-left': 'Left arrow',
  'arrow-up': 'Up arrow',
  'arrow-down': 'Down arrow',
  cylinder: 'Cylinder',
  cube: 'Cube',
  cloud: 'Cloud',
  heart: 'Heart',
  'speech-bubble': 'Speech bubble',
  document: 'Document',
  pill: 'Pill',
};
