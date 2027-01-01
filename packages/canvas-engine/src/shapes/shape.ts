import type { TextBlock } from './text-block.js';
import type { ShapeAppear } from '../frames/appear.js';
import type { Arrowhead, ArrowType, Edges, FillStyle, Roughness, StrokeStyle } from './style.js';

export interface BaseShape {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly strokeColor: string;
  readonly fillColor: string | null;
  readonly fillStyle: FillStyle;
  readonly strokeWidth: number;
  readonly strokeStyle: StrokeStyle;
  readonly roughness: Roughness;
  /** 0–100. */
  readonly opacity: number;
  readonly seed: number;
  /**
   * How much wider this shape's stroke and taller its text are than the style
   * asked for.
   *
   * Written once, when the shape is made, from the zoom it was made at: a
   * stroke laid down at 25% stores 4 here and is drawn four times as wide, so
   * it reads on screen as the weight it would have had at 1:1. Nothing
   * recomputes it afterwards. The multiplier belongs to the shape from then
   * on, which is what lets a board look the same to someone whose preferences
   * differ from the ones it was drawn under.
   *
   * Held apart from `strokeWidth` and `fontSize` rather than multiplied into
   * them, so those two keep the value the panel offered and the panel can go
   * on showing which of its presets is the selected one.
   *
   * Absent means 1 — what every shape written before this existed says, which
   * is why there is no migration.
   */
  readonly scale?: number;
  readonly lastEditedBy?: string;
  readonly lastEditedAt?: number;
  /**
   * The frame this shape is standing in, if any.
   *
   * A back-reference rather than a child list on the frame, and coordinates
   * stay absolute either way. A frame is a region of the board that owns
   * whatever is standing in it, not a parent whose transform its contents are
   * expressed in — so every path that already exists (drag, resize, hit-test,
   * erase, export, the spatial index) keeps working unchanged on a shape that
   * happens to be in one, and membership is a single field recomputed from
   * geometry when something moves rather than a structure to keep in step.
   *
   * Absent and null both mean "loose on the board". Absent is what every shape
   * written before frames existed says, which is why there is no migration.
   */
  readonly frameId?: string | null;
  /**
   * Where the shape points: a web page or an email address, opened from the
   * badge at its corner or from the box shown while it is selected.
   *
   * On the base rather than on a few kinds, so anything on the board can
   * carry one — a box, an arrow, a scribble or a frame alike. Only ever an
   * address `readLink` accepts; a value that is not one reads as no link.
   *
   * Absent and null both mean no link. Absent is what every shape written
   * before links existed says, which is why there is no migration.
   */
  readonly link?: string | null;
  /**
   * Kept as it is: not selected by a click or a marquee, and refused by the
   * document for any change but being unlocked.
   *
   * Only the shape's own flag. A shape standing in a locked frame, or an
   * arrow attached to a locked shape, is locked too, but that is worked out
   * from this flag on the frame or the shape — see `lockedShapeIds`.
   *
   * Absent and false both mean unlocked. Absent is what every shape written
   * before locking existed says, which is why there is no migration.
   */
  readonly locked?: boolean;
  /**
   * Not drawn, not exported, and not found by a click, a marquee, a snap or
   * an arrow, for anyone on the board — until it is shown again.
   *
   * Only the shape's own flag. A shape standing in a hidden frame is hidden
   * too, but that is worked out from the frame's flag — see `hiddenShapeIds`.
   *
   * Absent and false both mean shown. Absent is what every shape written
   * before hiding existed says, which is why there is no migration.
   */
  readonly hidden?: boolean;
  /**
   * How it comes onto its slide while the slides are presented, and at which
   * step: see `frames/appear.ts`. Absent and null both mean it is there from
   * the start, which is what every shape written before this existed says.
   */
  readonly appear?: ShapeAppear | null;
}

/**
 * Words written inside a box, an ellipse or a diamond: the shape's own text,
 * wrapped to fit inside it and centred in it.
 *
 * Part of the shape rather than a text shape standing on top of it, as an
 * arrow's label is part of the arrow. So the words go wherever the shape goes
 * — moved, resized, copied, locked, hidden, deleted, kept in a library — with
 * nothing to hold the two together and nothing left behind when they part.
 *
 * Set in the same three fields a text shape uses, under the same names, so the
 * panel's text controls write to either alike. The colour is the stroke's,
 * unless the words have one of their own.
 *
 * Every field absent means no text, and the defaults for the rest. Absent is
 * what every shape written before this existed says, which is why there is no
 * migration.
 */
export interface ShapeText {
  readonly label?: string;
  readonly fontSize?: number;
  readonly fontFamily?: string;
  readonly textAlign?: 'left' | 'center' | 'right';
  /**
   * The words' own colour, painted exactly as stored on either board — so
   * dark words can be put on a bright fill on the dark board. Absent, they
   * take the stroke's colour, themed as the stroke is.
   */
  readonly textColor?: string;
}

export interface RectangleShape extends BaseShape, ShapeText {
  readonly kind: 'rectangle';
  readonly width: number;
  readonly height: number;
  readonly edges: Edges;
}

export interface EllipseShape extends BaseShape, ShapeText {
  readonly kind: 'ellipse';
  readonly width: number;
  readonly height: number;
}

export interface DiamondShape extends BaseShape, ShapeText {
  readonly kind: 'diamond';
  readonly width: number;
  readonly height: number;
  readonly edges: Edges;
}

/**
 * The outlines a geo shape can take, in the order they are offered. Each is
 * described once, in `geo-geometry.ts`: its outline, where its words go, and
 * the proportions it is put down in.
 */
export const GEO_KINDS = [
  'triangle',
  'right-triangle',
  'pentagon',
  'hexagon',
  'octagon',
  'star',
  'cross',
  'parallelogram',
  'trapezoid',
  'chevron',
  'arrow-right',
  'arrow-left',
  'arrow-up',
  'arrow-down',
  'cylinder',
  'cube',
  'cloud',
  'heart',
  'speech-bubble',
  'document',
  'pill',
] as const;

export type GeoKind = (typeof GEO_KINDS)[number];

/**
 * A closed shape whose outline is one of `GEO_KINDS`: a triangle, a star, a
 * block arrow, a cylinder, a cloud and the like.
 *
 * One kind for all of them, with the outline named in `geo`, rather than a
 * kind for each: every path a shape goes through — saved, synced, drawn,
 * exported, pressed, attached to, turned, flipped — asks the one geometry
 * module about it, so a new outline is a new entry there and nothing else.
 *
 * Drawn in its box as a rectangle is, and holds words as a rectangle does.
 */
export interface GeoShape extends BaseShape, ShapeText {
  readonly kind: 'geo';
  readonly geo: GeoKind;
  readonly width: number;
  readonly height: number;
  readonly edges: Edges;
  /**
   * Mirrored within its box, left to right or top to bottom — how a flip
   * turns a parallelogram, a block arrow or a speech bubble's tail the other
   * way. Absent means false.
   */
  readonly flipX?: boolean;
  readonly flipY?: boolean;
}

/** The shapes that can have words written inside them. */
export type TextContainerShape = RectangleShape | EllipseShape | DiamondShape | GeoShape;

// --- Linear shapes (defined by points, no closed area) ---

export interface LineShape extends BaseShape {
  readonly kind: 'line';
  readonly points: ReadonlyArray<readonly [number, number]>;
  /** `round` curves through the points instead of joining them straight. */
  readonly edges: Edges;
}

/**
 * One end of an arrow, attached to a shape rather than to a position.
 *
 * The anchor is stored as a fraction of the bound shape's box rather than as a
 * point, which is what lets the attachment survive that shape being resized as
 * well as moved: half way down the left edge stays half way down the left edge.
 */
export interface ArrowBinding {
  readonly shapeId: string;
  /** 0–1 within the bound shape's bounds; (0.5, 0.5) is its centre. */
  readonly anchor: { readonly x: number; readonly y: number };
  /**
   * Whether the end is fixed to the anchor.
   *
   * True — every binding made now — holds the end on the anchor, the spot on
   * the shape it was attached at, wherever the shape goes. False is how every
   * binding was made before: the arrow aims at the middle of the shape and
   * stops at whichever edge it meets on the way in, re-aiming as things move.
   * The editor fixes those where they stand when it comes across them — see
   * `withPinnedBindings`.
   */
  readonly precise: boolean;
}

export interface ArrowShape extends BaseShape {
  readonly kind: 'arrow';
  /**
   * Where the arrow is, relative to its own origin.
   *
   * Kept true even for a bound end: the ends are recomputed and written back
   * whenever a shape one is attached to moves, so everything that reads an
   * arrow's geometry — its bounds, hit testing, export — keeps working from the
   * points alone and needs to know nothing about bindings.
   */
  readonly points: ReadonlyArray<readonly [number, number]>;
  readonly startArrowhead: Arrowhead;
  readonly endArrowhead: Arrowhead;
  readonly arrowType: ArrowType;
  readonly startBinding: ArrowBinding | null;
  readonly endBinding: ArrowBinding | null;
  /**
   * Whether the bends of a line drawn with corners — an elbow arrow, or a
   * straight one with points added — are rounded off. Absent on arrows made
   * before it could be chosen, which are sharp.
   */
  readonly edges?: Edges;
  /**
   * An elbow arrow whose route someone has shaped by dragging one of its
   * runs: its bends are kept as they were placed, and only the runs at the
   * two ends follow the shapes they are attached to. Absent or false, the
   * route is worked out afresh whenever anything it depends on moves.
   */
  readonly routeFixed?: boolean;
  /**
   * Text carried at the arrow's midpoint, empty when it has none.
   *
   * A field rather than a text shape tied to the arrow: there is no second
   * shape to keep beside it through a drag, a delete, an undo or another
   * client's edit, and no way for the two to arrive out of step.
   */
  readonly label: string;
}

export interface FreehandShape extends BaseShape {
  readonly kind: 'freehand';
  /** Many short segments captured from pointer move events. */
  readonly points: ReadonlyArray<readonly [number, number]>;
  readonly edges: Edges;
  /** Taper the stroke toward both ends, as if drawn with varying pressure. */
  readonly simulatePressure: boolean;
}

// --- Text shape ---

export interface TextShape extends BaseShape {
  readonly kind: 'text';
  readonly text: string;
  readonly fontSize: number;
  readonly fontFamily: string;
  readonly textAlign: 'left' | 'center' | 'right';
  /** What the words are set as, when they are a quote, a date or code. */
  readonly block?: TextBlock;
}

// --- Sticky note ---

/**
 * A square of coloured paper with words on it.
 *
 * `width` and `height` are the size somebody gave it. The words are fitted to
 * that size every time the note is read — set smaller until they fit, and only
 * once they are at the smallest size a note sets words in does the note grow
 * taller to hold them — so what is drawn can be taller than `height`, never
 * shorter. Worked out rather than stored, as a topic's box is, so two people
 * typing into notes at once never write sizes over each other. See
 * `noteLayout`.
 *
 * `fillColor` is the paper and `strokeColor` the ink. Both are drawn as they
 * are on either board: the paper is pale in both, so the ink stays dark.
 */
export interface NoteShape extends BaseShape {
  readonly kind: 'note';
  readonly width: number;
  readonly height: number;
  readonly text: string;
  /** The size asked for: the largest the words are set in, never exceeded. */
  readonly fontSize: number;
  readonly fontFamily: string;
  readonly textAlign: 'left' | 'center' | 'right';
  /**
   * The name of whoever put the note down, written along its foot. A name
   * rather than an id, so it reads the same for everyone however long ago
   * they left the board. Absent on a note made with nobody signed in.
   */
  readonly author?: string;
}

// --- Table ---

/** Which cells are the table's header: none, the first row, or the first column as well. */
export type TableHeader = 'none' | 'row' | 'both';

export type TableAxis = 'column' | 'row';

/** One column or one row. */
export interface TableTrack {
  readonly id: string;
  /** Where it stands among the others: a sort key, compared as a string. */
  readonly order: string;
  /** A column's width, or the least a row is tall; zero for as tall as its words. */
  readonly size: number;
}

/**
 * Rows and columns of words, moved and arranged as one shape.
 *
 * How big it is comes from its columns, its rows and what is written in them,
 * so it has no size of its own to disagree with — see `tableLayout`. The words
 * are kept by row and column id rather than by position, so a row somebody
 * adds above never moves what somebody else is typing into another cell.
 *
 * `strokeColor` is the lines and the header's tint. The words are always the
 * board's ink.
 */
export interface TableShape extends BaseShape {
  readonly kind: 'table';
  readonly columns: readonly TableTrack[];
  readonly rows: readonly TableTrack[];
  /** Each cell's words, by `tableCellKey`. A cell with none has no entry. */
  readonly cells: Readonly<Record<string, string>>;
  /** The colours cells are washed with, by `tableCellKey`. Absent with none. */
  readonly colors?: Readonly<Record<string, string>>;
  readonly header: TableHeader;
  readonly fontSize: number;
  readonly fontFamily: string;
  readonly textAlign: 'left' | 'center' | 'right';
}

// --- Image shape ---

/**
 * Whether this image's bytes have reached storage every collaborator can read.
 *
 * Not a loading state — whether a peer has the bitmap decoded is a local
 * question, answered by the image cache. This is the one bit of *durability*
 * that has to cross the wire: a peer receiving a shape whose bytes are still
 * uploading would otherwise fetch a 404 and mark the image permanently broken.
 * The uploading client flips `pending` to `saved` once the upload lands, and
 * that flip is what tells everyone else the bytes are worth asking for.
 */
export type ImageStatus = 'pending' | 'saved' | 'error';

export interface ImageShape extends BaseShape {
  readonly kind: 'image';
  readonly width: number;
  readonly height: number;
  /** Mirror the bitmap within its placed box. Absent means false. */
  readonly flipX?: boolean;
  readonly flipY?: boolean;
  /**
   * Content hash of the original file, and the only reference to the bytes the
   * document carries. Keeping the pixels out of the shape is what stops one
   * photo from pushing a whole board past the snapshot size limit.
   */
  readonly fileId: string;
  readonly mimeType: string;
  readonly status: ImageStatus;
  /**
   * Source pixel dimensions. Denormalized onto the shape so a peer can lay out
   * the placeholder at the right aspect ratio before the bitmap has arrived —
   * and so a resize can stay proportional even if the fetch never succeeds.
   */
  readonly naturalWidth: number;
  readonly naturalHeight: number;
}

// --- Embed shape ---

/**
 * A page from another site — a video, a design, a document — shown in place.
 *
 * Only the address is stored, exactly as `parseEmbedInput` accepted it. What
 * the frame loads is worked out from it on every read by `resolveEmbed`, so a
 * value that did not come from this client loads nothing rather than whatever
 * it says. The board draws a card for it; the page itself is only loaded
 * while someone has it open.
 */
export interface EmbedShape extends BaseShape {
  readonly kind: 'embed';
  readonly width: number;
  readonly height: number;
  readonly url: string;
  /**
   * The page's own title and still — a video's thumbnail — written in once the
   * page has been read, for the card drawn while the page loads and in every
   * export, where the page itself can never be painted. Read back through
   * `readBookmarkText` and `readPreviewImageName`, as a link card's are.
   *
   * Absent on an embed whose page has not been read yet, which is every one
   * made before posters existed — why there is no migration.
   */
  readonly title?: string;
  readonly poster?: string | null;
}

// --- Bookmark shape ---

/**
 * A link card: another site's page shown as its picture, title, a line about
 * it and its site, opened in a tab rather than on the board.
 *
 * The card's words are written in once the page has been read, so everyone
 * sees the same card even if the page changes later. All of it is read back
 * through `readBookmarkUrl`, `readBookmarkText` and `readPreviewImageName`,
 * since anyone on the board can write anything into these fields.
 */
export interface BookmarkShape extends BaseShape {
  readonly kind: 'bookmark';
  readonly width: number;
  readonly height: number;
  readonly url: string;
  /** Empty until the page has been read, and for a page that gave none. */
  readonly title: string;
  readonly description: string;
  readonly siteName: string;
  /** The preview picture's object name, or null for a card without one. */
  readonly image: string | null;
}

// --- Frame shape ---

/**
 * A named region that owns the shapes standing in it.
 *
 * Unlike every other shape here, a frame is defined as much by what it does to
 * its neighbours as by what it draws: it moves and deletes as one object with
 * its members, and it crops them at its edge. What it draws is deliberately
 * plain — a border and a label — because a frame is scaffolding for the work
 * on the board rather than part of it.
 */
export interface FrameShape extends BaseShape {
  readonly kind: 'frame';
  readonly width: number;
  readonly height: number;
  /** Shown above the top-left corner. Blank falls back to a default label. */
  readonly name: string;
  /**
   * Where this frame comes in the board's slides: a sort key, compared as a
   * string, so moving one slide rewrites one frame. Absent on a frame nobody
   * has put in order, which follows the ordered ones in board order.
   */
  readonly slideIndex?: string;
  /**
   * What the presenter means to say over this frame as a slide: speaker
   * notes, seen by whoever presents and never drawn on the board. Absent
   * when there are none.
   */
  readonly notes?: string;
}

// --- Mind map topic ---

/**
 * One idea in a mind map: words in a box, joined by a branch to the topic it
 * grows from.
 *
 * A map is nothing but its topics. Each names its parent, and the topic with
 * none is the centre the rest branch out from; there is no map object to keep
 * in step with them. Only the centre's position is its own. Every other topic
 * is placed by the layout each time the board is read — see
 * `layoutMindMaps` — so the map is tidy for everyone at once, two people
 * adding branches together cannot leave it overlapping, and the `x` and `y`
 * stored on a branch are never read.
 *
 * The box is sized by its words, as a text shape is, so there is no width or
 * height to store either.
 */
/**
 * How a map is laid out: branches either side of the centre, all to one side,
 * or hanging down from it like an organisation chart.
 */
export type MindMapLayout = 'both' | 'right' | 'left' | 'down';

/** How the lines between topics are drawn. */
export type MindMapLines = 'curved' | 'straight' | 'elbow';

/** The outline a topic is drawn in; `underline` is a rule under its words alone. */
export type TopicLook = 'rounded' | 'pill' | 'rectangle' | 'underline';

export interface TopicShape extends BaseShape {
  readonly kind: 'topic';
  readonly text: string;
  readonly fontSize: number;
  readonly fontFamily: string;
  /**
   * The topic this one branches from, or null for the centre of a map.
   *
   * One that names a topic no longer on the board — copied away from its map,
   * or left by a delete that raced an add — is read as the centre of a map of
   * its own, which keeps everything it holds on the board and in reach.
   */
  readonly parentId: string | null;
  /**
   * Which side of the centre the branch grows on. Read only on the centre's
   * own children; everything further out follows the branch it is on.
   */
  readonly side: 'left' | 'right';
  /** Place among its siblings, top to bottom, lowest first. */
  readonly order: number;
  /**
   * Its branches folded away: everything further out is kept, but not drawn
   * or found, and takes no room in the map — see `foldedTopicIds`.
   *
   * Absent and false both mean open. Absent is what every topic written
   * before folding existed says, which is why there is no migration.
   */
  readonly collapsed?: boolean;
  /**
   * The map's layout and its lines. Read on the centre alone — a map has one
   * of each — so changing them anywhere means changing them on the centre.
   *
   * Absent means `both` and `curved`, which is how every map made before
   * either existed was drawn, so there is no migration.
   */
  readonly mapLayout?: MindMapLayout;
  readonly mapLines?: MindMapLines;
  /** This topic's own outline. Absent means `rounded`. */
  readonly topicShape?: TopicLook;
}

// --- Branch point ---

/**
 * The spot where an arrow forks: a dot the arrow runs into and its branches
 * leave from, each of them an arrow attached to it.
 *
 * A shape of its own rather than something inside an arrow, so every way an
 * arrow already holds on to a shape — following it when it moves, letting go
 * when it goes, being routed round to it — holds the branches to the fork
 * too. Moving the dot moves the fork, and everything attached follows.
 *
 * Its box is square, its size set by the stroke of the arrow it was made on,
 * and it is drawn as a filled dot in its stroke colour.
 */
export interface JunctionShape extends BaseShape {
  readonly kind: 'junction';
  readonly width: number;
  readonly height: number;
}

// --- The union ---

export type Shape =
  | RectangleShape
  | EllipseShape
  | DiamondShape
  | GeoShape
  | LineShape
  | ArrowShape
  | FreehandShape
  | TextShape
  | ImageShape
  | EmbedShape
  | BookmarkShape
  | FrameShape
  | TopicShape
  | NoteShape
  | JunctionShape
  | TableShape;

/**
 * A shape's scale, checked at every read rather than trusted.
 *
 * The value arrives from storage, from a board file and from other clients,
 * and everything downstream multiplies by it. A zero, a negative or a NaN here
 * would not draw a wrong stroke — it would erase the shape, or spread NaN
 * through its bounds into the spatial index and take out far more than the one
 * shape. Anything that is not a positive finite number reads as 1.
 */
export function shapeScale(shape: { readonly scale?: number }): number {
  const { scale } = shape;
  return typeof scale === 'number' && Number.isFinite(scale) && scale > 0 ? scale : 1;
}

/**
 * The stroke width to draw, measure and hit-test with.
 *
 * Every reader of `strokeWidth` outside the properties panel wants this
 * instead: the panel is asking which preset the shape was given, and everyone
 * else is asking how wide the line actually is.
 */
export function strokeWidthOf(shape: BaseShape): number {
  return shape.strokeWidth * shapeScale(shape);
}

/** The font size to draw and measure with. `fontSize` is the chosen preset. */
export function fontSizeOf(shape: Pick<TextShape, 'fontSize' | 'scale'>): number {
  return shape.fontSize * shapeScale(shape);
}

/** Type guards — use these in renderer code for exhaustiveness checks. */
export function isRectangle(s: Shape): s is RectangleShape {
  return s.kind === 'rectangle';
}

export function isEllipse(s: Shape): s is EllipseShape {
  return s.kind === 'ellipse';
}

export function isDiamond(s: Shape): s is DiamondShape {
  return s.kind === 'diamond';
}

export function isGeo(s: Shape): s is GeoShape {
  return s.kind === 'geo';
}

/** Whether a value read from storage, a file or another client names an outline this build knows. */
export function isGeoKind(value: unknown): value is GeoKind {
  return typeof value === 'string' && (GEO_KINDS as readonly string[]).includes(value);
}

/** Whether this shape can hold text of its own: a box, an ellipse, a diamond or a geo outline. */
export function isTextContainer(s: Shape): s is TextContainerShape {
  return s.kind === 'rectangle' || s.kind === 'ellipse' || s.kind === 'diamond' || s.kind === 'geo';
}

export function isJunction(s: Shape): s is JunctionShape {
  return s.kind === 'junction';
}

export function isArrow(s: Shape): s is ArrowShape {
  return s.kind === 'arrow';
}

export function isFreehand(s: Shape): s is FreehandShape {
  return s.kind === 'freehand';
}

export function isText(s: Shape): s is TextShape {
  return s.kind === 'text';
}

export function isImage(s: Shape): s is ImageShape {
  return s.kind === 'image';
}

export function isEmbed(s: Shape): s is EmbedShape {
  return s.kind === 'embed';
}

export function isBookmark(s: Shape): s is BookmarkShape {
  return s.kind === 'bookmark';
}

export function isFrame(s: Shape): s is FrameShape {
  return s.kind === 'frame';
}

export function isTopic(s: Shape): s is TopicShape {
  return s.kind === 'topic';
}

export function isNote(s: Shape): s is NoteShape {
  return s.kind === 'note';
}

export function isTable(s: Shape): s is TableShape {
  return s.kind === 'table';
}

export function assertNever(value: never): never {
  throw new Error(`Unhandled shape kind: ${JSON.stringify(value)}`);
}
