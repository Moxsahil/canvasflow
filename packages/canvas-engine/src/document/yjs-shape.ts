import { JUNCTION_SIZE } from '../shapes/junction.js';
import * as Y from 'yjs';
import { readLink } from '../shapes/link.js';
import { readTextBlock } from '../shapes/text-block.js';
import { readSlideNotes, slideIndexOf, slideNotesOf } from '../frames/slides.js';
import { appearOf, readAppear } from '../frames/appear.js';
import { readMapLayout, readMapLines, readTopicLook } from '../shapes/topic.js';
import { DEFAULT_NOTE_FONT_SIZE, DEFAULT_NOTE_SIZE } from '../shapes/note.js';
import {
  DEFAULT_TABLE_FONT_SIZE,
  readTableAlign,
  readTableEntries,
  readTableHeader,
  tableEntries,
} from '../shapes/table.js';
import { shapeTextFields } from '../shapes/shape-text.js';
import { DEFAULT_FONT_FAMILY, currentFontFamily } from '../shapes/text.js';
import { isGeoKind, type ArrowBinding, type Shape, type ShapeText } from '../shapes/shape.js';
import { DEFAULT_STROKE_COLOR } from '../shapes/style.js';
import type {
  Arrowhead,
  ArrowType,
  Edges,
  FillStyle,
  Roughness,
  StrokeStyle,
} from '../shapes/style.js';

/**
 * Convert a Shape (plain object) into a Y.Map for insertion into a Y.Doc.
 * Copies every property. The Y.Map inside the Y.Doc becomes the canonical
 * representation once inserted.
 */
export function shapeToYMap(shape: Shape): Y.Map<unknown> {
  const map = new Y.Map<unknown>();

  // Common BaseShape fields
  map.set('id', shape.id);
  map.set('kind', shape.kind);
  map.set('x', shape.x);
  map.set('y', shape.y);
  map.set('rotation', shape.rotation);
  map.set('strokeColor', shape.strokeColor);
  map.set('fillColor', shape.fillColor);
  map.set('fillStyle', shape.fillStyle);
  map.set('strokeWidth', shape.strokeWidth);
  map.set('strokeStyle', shape.strokeStyle);
  map.set('roughness', shape.roughness);
  map.set('opacity', shape.opacity);
  map.set('seed', shape.seed);

  // Fractional-indexing zIndex — added by document layer, not shape factories
  const zIndex = (shape as Shape & { zIndex?: string }).zIndex;
  if (zIndex !== undefined) {
    map.set('zIndex', zIndex);
  }

  if (shape.lastEditedBy !== undefined) {
    map.set('lastEditedBy', shape.lastEditedBy);
  }
  if (shape.lastEditedAt !== undefined) {
    map.set('lastEditedAt', shape.lastEditedAt);
  }
  // Written only when set, so a shape loose on the board carries no key for it
  // — and so a board made before frames existed is untouched by reading it.
  if (shape.frameId != null) {
    map.set('frameId', shape.frameId);
  }
  // Same reasoning: a shape drawn at 1:1 stores nothing here, so it is written
  // exactly as it was before scale existed.
  if (shape.scale !== undefined && shape.scale !== 1) {
    map.set('scale', shape.scale);
  }
  // Checked on the way in as well as on the way out. A pasted copy arrives
  // here without passing the sanitizer, and an address this client would
  // refuse to open has no business being replicated to everyone else.
  const link = readLink(shape.link);
  if (link !== null) {
    map.set('link', link);
  }
  // Written only when locked, so a shape that never was carries no key.
  if (shape.locked === true) {
    map.set('locked', true);
  }
  // Likewise hidden.
  if (shape.hidden === true) {
    map.set('hidden', true);
  }
  // And an entrance onto its slide, written only when it has one.
  const appear = readAppear(shape.appear);
  if (appear) {
    map.set('appear', { effect: appear.effect, step: appear.step });
  }

  // Shape-kind-specific fields
  switch (shape.kind) {
    case 'rectangle':
    case 'diamond':
      map.set('width', shape.width);
      map.set('height', shape.height);
      map.set('edges', shape.edges);
      writeShapeText(map, shape);
      break;
    case 'ellipse':
      map.set('width', shape.width);
      map.set('height', shape.height);
      writeShapeText(map, shape);
      break;
    case 'junction':
      map.set('width', shape.width);
      map.set('height', shape.height);
      break;
    case 'geo':
      map.set('geo', shape.geo);
      map.set('width', shape.width);
      map.set('height', shape.height);
      map.set('edges', shape.edges);
      if (shape.flipX === true) map.set('flipX', true);
      if (shape.flipY === true) map.set('flipY', true);
      writeShapeText(map, shape);
      break;
    case 'line':
      map.set('points', shape.points);
      map.set('edges', shape.edges);
      break;
    case 'freehand':
      map.set('points', shape.points);
      map.set('edges', shape.edges);
      map.set('simulatePressure', shape.simulatePressure);
      break;
    case 'arrow':
      map.set('points', shape.points);
      map.set('startArrowhead', shape.startArrowhead);
      map.set('endArrowhead', shape.endArrowhead);
      map.set('arrowType', shape.arrowType);
      if (shape.edges) map.set('edges', shape.edges);
      if (shape.routeFixed) map.set('routeFixed', true);
      // Written only when there is one, so an unattached arrow carries no key
      // for it and a board made before arrows could attach is untouched.
      if (shape.startBinding) {
        map.set('startBinding', shape.startBinding);
      }
      if (shape.endBinding) {
        map.set('endBinding', shape.endBinding);
      }
      // Same reasoning again: an unlabelled arrow carries no key for it, so a
      // board made before arrows could be labelled is written back unchanged.
      if (shape.label !== '') {
        map.set('label', shape.label);
      }
      break;
    case 'text':
      map.set('text', shape.text);
      map.set('fontSize', shape.fontSize);
      map.set('fontFamily', shape.fontFamily);
      map.set('textAlign', shape.textAlign);
      if (shape.block) map.set('block', shape.block);
      break;
    // Only the content hash goes in — never the bytes. A shared board is sized
    // by how many shapes it holds, and putting pixels here would make it sized
    // by how many megapixels it holds, which the snapshot limit will not carry.
    case 'image':
      map.set('width', shape.width);
      map.set('height', shape.height);
      map.set('fileId', shape.fileId);
      map.set('mimeType', shape.mimeType);
      map.set('status', shape.status);
      map.set('naturalWidth', shape.naturalWidth);
      map.set('naturalHeight', shape.naturalHeight);
      // Preserve explicit false so a second flip can clear a stored true.
      if (shape.flipX !== undefined) map.set('flipX', shape.flipX);
      if (shape.flipY !== undefined) map.set('flipY', shape.flipY);
      break;
    case 'embed':
      map.set('width', shape.width);
      map.set('height', shape.height);
      map.set('url', shape.url);
      // Written only once the page has been read, so an embed made before
      // posters existed is written back unchanged.
      if (shape.title !== undefined) map.set('title', shape.title);
      if (shape.poster !== undefined) map.set('poster', shape.poster);
      break;
    case 'bookmark':
      map.set('width', shape.width);
      map.set('height', shape.height);
      map.set('url', shape.url);
      map.set('title', shape.title);
      map.set('description', shape.description);
      map.set('siteName', shape.siteName);
      // Written only when there is one, as a card waiting on its page has none.
      if (shape.image !== null) map.set('image', shape.image);
      break;
    case 'frame': {
      map.set('width', shape.width);
      map.set('height', shape.height);
      map.set('name', shape.name);
      // Written only once the frame has a place among the slides.
      if (shape.slideIndex !== undefined) map.set('slideIndex', shape.slideIndex);
      // And its speaker notes only once it has some.
      const notes = readSlideNotes(shape.notes);
      if (notes !== undefined) map.set('notes', notes);
      break;
    }
    case 'topic':
      map.set('text', shape.text);
      map.set('fontSize', shape.fontSize);
      map.set('fontFamily', shape.fontFamily);
      map.set('parentId', shape.parentId);
      map.set('side', shape.side);
      map.set('order', shape.order);
      // Written only when folded, as a lock is only when locked.
      if (shape.collapsed === true) map.set('collapsed', true);
      // Written only when set, so a topic drawn the default way carries no
      // key for them.
      if (shape.mapLayout) map.set('mapLayout', shape.mapLayout);
      if (shape.mapLines) map.set('mapLines', shape.mapLines);
      if (shape.topicShape) map.set('topicShape', shape.topicShape);
      break;
    case 'note':
      map.set('width', shape.width);
      map.set('height', shape.height);
      map.set('text', shape.text);
      map.set('fontSize', shape.fontSize);
      map.set('fontFamily', shape.fontFamily);
      map.set('textAlign', shape.textAlign);
      if (shape.author) map.set('author', shape.author);
      break;
    case 'table':
      map.set('header', shape.header);
      map.set('fontSize', shape.fontSize);
      map.set('fontFamily', shape.fontFamily);
      map.set('textAlign', shape.textAlign);
      for (const [key, value] of tableEntries(shape)) map.set(key, value);
      break;
  }

  return map;
}

/**
 * A shape's own words and their style. Each key is written only when it says
 * something, so a shape with no words is written exactly as it was before
 * shapes could hold them.
 */
function writeShapeText(map: Y.Map<unknown>, shape: ShapeText): void {
  const fields = shapeTextFields(shape);
  if (fields.label !== undefined) map.set('label', fields.label);
  if (fields.fontSize !== undefined) map.set('fontSize', fields.fontSize);
  if (fields.fontFamily !== undefined) map.set('fontFamily', fields.fontFamily);
  if (fields.textAlign !== undefined) map.set('textAlign', fields.textAlign);
  if (fields.textColor !== undefined) map.set('textColor', fields.textColor);
}

/** A stored font stack as it is drawn today, or nothing where none is stored. */
function readFontFamily(value: unknown): string | undefined {
  return typeof value === 'string' ? currentFontFamily(value) : undefined;
}

/**
 * A shape's own words and their style, as stored, each checked: the words
 * through the same coercion a text shape's are, the rest dropped back to the
 * defaults where they are not what they should be.
 */
function readShapeText(map: Y.Map<unknown>): ShapeText {
  const label = map.get('label');
  return shapeTextFields({
    label: label === undefined ? undefined : readTextValue(label),
    fontSize: map.get('fontSize') as number | undefined,
    fontFamily: readFontFamily(map.get('fontFamily')),
    textAlign: map.get('textAlign') as 'left' | 'center' | 'right' | undefined,
    textColor: map.get('textColor') as string | undefined,
  });
}

/**
 * Coerce a stored `text` value to a string.
 *
 * A board was found in the wild holding `Y.Text` instances here rather than
 * plain strings. Because `??` only catches null/undefined, those flowed through
 * as objects and the first `.split()` downstream threw — taking the whole board
 * down with a white screen. Deserialization is the one place every external
 * value enters, so it is the right place to guarantee the type.
 */
function readTextValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return '';
  // Y.Text and friends stringify to their content.
  return String(value);
}

/**
 * Coerce a stored scale to one it is safe to multiply by, or to nothing.
 *
 * Everything downstream multiplies a stroke width or a font size by this, so a
 * zero or a negative would collapse the shape and a NaN would spread through
 * its bounds into the spatial index — the same blast radius as a broken arrow
 * binding, and dropped here for the same reason. Nothing stored means 1, which
 * is what every shape drawn before this existed says.
 */
function readScale(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return undefined;
  return value === 1 ? undefined : value;
}

/**
 * Coerce a stored image status to one the renderer knows.
 *
 * An unknown value means the writer had a vocabulary this client doesn't, and
 * `pending` is the safe reading: it shows the placeholder and leaves the bytes
 * to be fetched, rather than declaring an image broken on a guess.
 */
function readImageStatus(value: unknown): 'pending' | 'saved' | 'error' {
  return value === 'saved' || value === 'error' || value === 'pending' ? value : 'pending';
}

/**
 * Coerce a stored arrow binding to one the renderer can use, or to nothing.
 *
 * Every field is checked rather than trusted. A binding arrives from whatever
 * wrote it — another client, an older version, a file someone edited — and one
 * with a missing anchor would put an arrow at NaN, which spreads through the
 * bounds to the spatial index and takes out far more than the arrow. An
 * attachment this client cannot read is dropped, leaving an ordinary arrow
 * drawn where its points say, which is always a safe reading.
 */
function readArrowBinding(value: unknown): ArrowBinding | null {
  if (typeof value !== 'object' || value === null) return null;

  const { shapeId, anchor, precise } = value as Record<string, unknown>;
  if (typeof shapeId !== 'string' || shapeId === '') return null;
  if (typeof anchor !== 'object' || anchor === null) return null;

  const { x, y } = anchor as Record<string, unknown>;
  if (typeof x !== 'number' || !Number.isFinite(x)) return null;
  if (typeof y !== 'number' || !Number.isFinite(y)) return null;

  return { shapeId, anchor: { x, y }, precise: precise === true };
}

/**
 * Convert a Y.Map back into a plain Shape object.
 * Reads every field and reconstructs the discriminated union properly.
 */
export function yMapToShape(map: Y.Map<unknown>): Shape | null {
  const kind = map.get('kind');
  if (typeof kind !== 'string') return null;

  const lastEditedByRaw = map.get('lastEditedBy');
  const lastEditedAtRaw = map.get('lastEditedAt');
  const frameIdRaw = map.get('frameId');
  const scale = readScale(map.get('scale'));
  // Any client can write this key, and the server stores it unread. An
  // address that fails here is shown as no link rather than opened.
  const link = readLink(map.get('link'));

  // Every `??` here is the upgrade path for boards persisted before the field
  // existed; the defaults match the shape factories.
  const base = {
    id: map.get('id') as string,
    x: map.get('x') as number,
    y: map.get('y') as number,
    rotation: (map.get('rotation') as number) ?? 0,
    strokeColor: (map.get('strokeColor') as string) ?? DEFAULT_STROKE_COLOR,
    fillColor: (map.get('fillColor') as string | null) ?? null,
    fillStyle: (map.get('fillStyle') as FillStyle) ?? 'hachure',
    strokeWidth: (map.get('strokeWidth') as number) ?? 2,
    strokeStyle: (map.get('strokeStyle') as StrokeStyle) ?? 'solid',
    roughness: (map.get('roughness') as Roughness) ?? 1,
    opacity: (map.get('opacity') as number) ?? 100,
    seed: (map.get('seed') as number) ?? 0,
    ...(scale !== undefined && { scale }),
    ...(typeof lastEditedByRaw === 'string' && { lastEditedBy: lastEditedByRaw }),
    ...(typeof lastEditedAtRaw === 'number' && { lastEditedAt: lastEditedAtRaw }),
    // A frame that has since been deleted leaves its members pointing at
    // nothing. That resolves to no frame everywhere it is read, so the stale
    // id is harmless and gets rewritten the next time the shape moves.
    ...(typeof frameIdRaw === 'string' && { frameId: frameIdRaw }),
    ...(link !== null && { link }),
    // Only `true` locks. Anything else another client wrote reads as unlocked,
    // which leaves the shape editable rather than stuck.
    ...(map.get('locked') === true && { locked: true }),
    // Only `true` hides, so nothing another client wrote can make a shape
    // vanish by accident.
    ...(map.get('hidden') === true && { hidden: true }),
    // Read through the same check as everything else another client wrote:
    // an entrance this build can't play is no entrance.
    ...appearOf(map.get('appear')),
  };

  const edges = (map.get('edges') as Edges) ?? 'sharp';

  const zIndex = map.get('zIndex');
  const withZ = (shape: Shape): Shape =>
    zIndex !== undefined ? ({ ...shape, zIndex } as Shape & { zIndex: string }) : shape;

  switch (kind) {
    case 'rectangle':
      return withZ({
        ...base,
        kind: 'rectangle',
        width: map.get('width') as number,
        height: map.get('height') as number,
        edges,
        ...readShapeText(map),
      } as Shape);
    case 'junction': {
      // Checked rather than cast: a dot of no size, or of NaN, cannot be seen,
      // grabbed or attached to.
      const size = (value: unknown) =>
        typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : JUNCTION_SIZE;
      return withZ({
        ...base,
        kind: 'junction',
        width: size(map.get('width')),
        height: size(map.get('height')),
      } as Shape);
    }
    case 'ellipse':
      return withZ({
        ...base,
        kind: 'ellipse',
        width: map.get('width') as number,
        height: map.get('height') as number,
        ...readShapeText(map),
      } as Shape);
    case 'diamond':
      return withZ({
        ...base,
        kind: 'diamond',
        width: map.get('width') as number,
        height: map.get('height') as number,
        edges,
        ...readShapeText(map),
      } as Shape);
    case 'geo': {
      // An outline this build does not know — one added since — is left
      // alone, as an unknown kind is: not drawn, and not written over.
      const geo = map.get('geo');
      if (!isGeoKind(geo)) return null;
      return withZ({
        ...base,
        kind: 'geo',
        geo,
        width: map.get('width') as number,
        height: map.get('height') as number,
        edges,
        // Only `true` mirrors; a flip turned back is written as false.
        ...(map.get('flipX') === true && { flipX: true }),
        ...(map.get('flipY') === true && { flipY: true }),
        ...readShapeText(map),
      } as Shape);
    }
    case 'line':
      return withZ({
        ...base,
        kind: 'line',
        points: map.get('points') as ReadonlyArray<readonly [number, number]>,
        edges,
      } as Shape);
    case 'arrow':
      return withZ({
        ...base,
        kind: 'arrow',
        points: map.get('points') as ReadonlyArray<readonly [number, number]>,
        startArrowhead: (map.get('startArrowhead') as Arrowhead) ?? 'none',
        endArrowhead: (map.get('endArrowhead') as Arrowhead) ?? 'arrow',
        arrowType: (map.get('arrowType') as ArrowType) ?? 'straight',
        // Arrows from before their corners could be rounded are sharp.
        edges: (map.get('edges') as Edges) ?? 'sharp',
        ...(map.get('routeFixed') === true ? { routeFixed: true } : {}),
        startBinding: readArrowBinding(map.get('startBinding')),
        endBinding: readArrowBinding(map.get('endBinding')),
        label: readTextValue(map.get('label')),
      } as Shape);
    case 'freehand':
      return withZ({
        ...base,
        kind: 'freehand',
        points: map.get('points') as ReadonlyArray<readonly [number, number]>,
        // Strokes drawn before this field existed were rendered untapered.
        edges: (map.get('edges') as Edges) ?? 'round',
        simulatePressure: (map.get('simulatePressure') as boolean) ?? false,
      } as Shape);
    case 'text': {
      const block = readTextBlock(map.get('block'));
      return withZ({
        ...base,
        ...(block && { block }),
        kind: 'text',
        text: readTextValue(map.get('text')),
        fontSize: (map.get('fontSize') as number) ?? 20,
        fontFamily: readFontFamily(map.get('fontFamily')) ?? 'system-ui',
        textAlign: (map.get('textAlign') as 'left' | 'center' | 'right') ?? 'left',
      } as Shape);
    }
    case 'image': {
      const fileId = map.get('fileId');
      // Without a file id there is nothing to fetch and nothing to draw — only
      // a grey box that can never resolve. Dropping it here keeps a truncated
      // write from becoming a permanent artifact on someone's board.
      if (typeof fileId !== 'string' || fileId === '') return null;

      const width = (map.get('width') as number) ?? 0;
      const height = (map.get('height') as number) ?? 0;
      const flipX = map.get('flipX');
      const flipY = map.get('flipY');

      return withZ({
        ...base,
        kind: 'image',
        width,
        height,
        fileId,
        mimeType: (map.get('mimeType') as string) ?? 'image/png',
        status: readImageStatus(map.get('status')),
        // Falling back to the placed size keeps the aspect ratio self-consistent
        // for anything written before these were recorded.
        naturalWidth: (map.get('naturalWidth') as number) ?? width,
        naturalHeight: (map.get('naturalHeight') as number) ?? height,
        // Only booleans are meaningful; old or malformed values read unflipped.
        ...(typeof flipX === 'boolean' && { flipX: flipX === true }),
        ...(typeof flipY === 'boolean' && { flipY: flipY === true }),
      } as Shape);
    }
    case 'embed': {
      // Kept whatever the address says, so a card that embeds nothing can
      // still be seen and deleted. What it loads is decided at every read by
      // `resolveEmbed`, never by this value.
      const url = map.get('url');
      if (typeof url !== 'string') return null;
      const title = map.get('title');
      const poster = map.get('poster');
      return withZ({
        ...base,
        kind: 'embed',
        width: (map.get('width') as number) ?? 0,
        height: (map.get('height') as number) ?? 0,
        url,
        ...(title !== undefined && { title: readTextValue(title) }),
        ...(poster !== undefined && { poster: typeof poster === 'string' ? poster : null }),
      } as Shape);
    }
    case 'bookmark': {
      // Kept whatever its fields say, as an embed is: what a card shows and
      // opens is decided as it is drawn, by the readers in shapes/bookmark.
      const url = map.get('url');
      if (typeof url !== 'string') return null;
      const image = map.get('image');
      return withZ({
        ...base,
        kind: 'bookmark',
        width: (map.get('width') as number) ?? 0,
        height: (map.get('height') as number) ?? 0,
        url,
        title: readTextValue(map.get('title')),
        description: readTextValue(map.get('description')),
        siteName: readTextValue(map.get('siteName')),
        image: typeof image === 'string' ? image : null,
      } as Shape);
    }
    case 'frame':
      return withZ({
        ...base,
        kind: 'frame',
        width: (map.get('width') as number) ?? 0,
        height: (map.get('height') as number) ?? 0,
        // Coerced like every other stored string: a frame is a container, and
        // a non-string here would take the board down at the first draw.
        name: readTextValue(map.get('name')),
        ...slideIndexOf(map.get('slideIndex')),
        // Cleared notes are stored as an empty string and read as none.
        ...slideNotesOf(map.get('notes')),
      } as Shape);
    case 'topic': {
      const parentId = map.get('parentId');
      const order = map.get('order');
      return withZ({
        ...base,
        kind: 'topic',
        text: readTextValue(map.get('text')),
        fontSize: (map.get('fontSize') as number) ?? 20,
        fontFamily: readFontFamily(map.get('fontFamily')) ?? 'system-ui',
        // Anything but a usable id reads as the centre of a map, which keeps
        // the topic on the board rather than hanging it off nothing.
        parentId: typeof parentId === 'string' && parentId !== '' ? parentId : null,
        side: map.get('side') === 'left' ? 'left' : 'right',
        order: typeof order === 'number' && Number.isFinite(order) ? order : 0,
        // Only `true` folds, so nothing another client wrote can hide a branch.
        ...(map.get('collapsed') === true && { collapsed: true }),
        // Anything this client does not know reads as the default.
        ...(map.get('mapLayout') !== undefined && {
          mapLayout: readMapLayout(map.get('mapLayout')),
        }),
        ...(map.get('mapLines') !== undefined && { mapLines: readMapLines(map.get('mapLines')) }),
        ...(map.get('topicShape') !== undefined && {
          topicShape: readTopicLook(map.get('topicShape')),
        }),
      } as Shape);
    }
    case 'note': {
      // Checked rather than cast, unlike the older boxes: everything about a
      // note is worked out from these when it is read, and a NaN here would
      // spread through its layout into the spatial index.
      const positive = (value: unknown, fallback: number) =>
        typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
      const fontFamily = map.get('fontFamily');
      const textAlign = map.get('textAlign');
      const author = map.get('author');
      return withZ({
        ...base,
        kind: 'note',
        width: positive(map.get('width'), DEFAULT_NOTE_SIZE),
        height: positive(map.get('height'), DEFAULT_NOTE_SIZE),
        text: readTextValue(map.get('text')),
        fontSize: positive(map.get('fontSize'), DEFAULT_NOTE_FONT_SIZE),
        fontFamily: readFontFamily(fontFamily) ?? DEFAULT_FONT_FAMILY,
        textAlign: textAlign === 'left' || textAlign === 'right' ? textAlign : 'center',
        ...(typeof author === 'string' && author !== '' && { author }),
      } as Shape);
    }
    case 'table': {
      const content = readTableEntries(map.entries());
      if (!content) return null;
      const fontSize = map.get('fontSize');
      return withZ({
        ...base,
        kind: 'table',
        ...content,
        header: readTableHeader(map.get('header')),
        fontSize:
          typeof fontSize === 'number' && Number.isFinite(fontSize) && fontSize > 0
            ? fontSize
            : DEFAULT_TABLE_FONT_SIZE,
        fontFamily: readFontFamily(map.get('fontFamily')) ?? DEFAULT_FONT_FAMILY,
        textAlign: readTableAlign(map.get('textAlign')),
      } as Shape);
    }
    default:
      return null;
  }
}
