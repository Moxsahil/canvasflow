import type { Shape } from '@canvasflow/canvas-engine';
import type { ItemStyle } from '../machine/tool-machine.types';

/**
 * Shape kinds a fill colour means something for. Lines and freehand strokes
 * qualify because they can enclose an area — a filled line closes into a
 * polygon, and a freehand stroke fills once it loops back on itself.
 */
const FILLABLE_KINDS: ReadonlySet<Shape['kind']> = new Set([
  'rectangle',
  'ellipse',
  'diamond',
  'geo',
  'line',
  'freehand',
  'topic',
]);

/**
 * Shape kinds whose corners or joints can be rounded off. An arrow's are its
 * bends, which a curved arrow has none of — it still offers the choice, which
 * waits for it to be made elbow or straight again.
 */
const EDGED_KINDS: ReadonlySet<Shape['kind']> = new Set([
  'rectangle',
  'diamond',
  'geo',
  'line',
  'arrow',
]);

/** Which groups of style controls apply to what is being edited. */
export interface StyleSections {
  /**
   * The bucket's settings rather than a shape's: it makes nothing but a fill,
   * so it gets the fill's colour and pattern and the opacity, and its colour
   * has no transparent — a transparent pour would leave no mark.
   */
  bucket: boolean;
  /** The stroke's colour — everything but the bucket has one. */
  strokeColour: boolean;
  /** Text has a section of its own in place of the stroke. */
  textOnly: boolean;
  /**
   * Font, size and alignment for words written inside shapes — alongside the
   * stroke and fill, which the shapes still have. Their colour is the stroke's.
   */
  shapeText: boolean;
  /** Stroke weight. */
  stroke: boolean;
  /** Dash and look — the treatments a hand-drawn line isn't offered. */
  strokeTreatments: boolean;
  pressure: boolean;
  fill: boolean;
  /** The fill's hatch pattern, once there is a fill to hatch. */
  fillPattern: boolean;
  corners: boolean;
  arrow: boolean;
  /** A mind map's layout, its lines and its topics' outline. */
  mindMap: boolean;
  /**
   * A sticky note's paper and words: its paper colour from the notes' own
   * swatches, which has no transparent, and the words' colour, face, size and
   * alignment, as text has. Nothing about an outline — a note has none.
   */
  note: boolean;
  /**
   * A table: its lines' colour under a name of its own, and its words' face,
   * size and alignment. Nothing else about an outline — its lines are ruled.
   */
  table: boolean;
}

/**
 * Every section shows only when it applies to every kind being edited, so a
 * mixed selection falls back to the properties its shapes share. Shared by
 * the docked panel and the floating bar, so the two can never disagree about
 * what a shape can be given.
 */
export function styleSections(
  shapeKinds: readonly Shape['kind'][],
  style: Pick<ItemStyle, 'fillColor'>,
  bucket = false,
  /** Every shape being edited has words written inside it. */
  hasText = false,
  /**
   * Every shape being edited is an outline with no straight corners — a
   * cloud, a cylinder — so rounding them would change nothing.
   */
  cornerless = false,
): StyleSections {
  if (bucket) {
    return {
      bucket,
      strokeColour: false,
      textOnly: false,
      shapeText: false,
      stroke: false,
      strokeTreatments: false,
      pressure: false,
      fill: true,
      fillPattern: true,
      corners: false,
      arrow: false,
      mindMap: false,
      note: false,
      table: false,
    };
  }

  const every = (predicate: (kind: Shape['kind']) => boolean) =>
    shapeKinds.length > 0 && shapeKinds.every(predicate);

  const textOnly = every((k) => k === 'text');
  const note = every((k) => k === 'note');
  const fill = every((k) => FILLABLE_KINDS.has(k));
  // Text is sized by fontSize and drawn without Rough; an image paints its own
  // pixels, and an embed and a link card are cards around someone else's
  // page; none of them is outlined, and none has a stroke to configure.
  // A topic is drawn as a clean box sized by its words, so its look is its
  // colours alone: no weight, dash or roughness, and a fill without a pattern.
  // A note is clean paper with words on it, and has no outline to weigh. A
  // branch point is a dot in its colour, its size its arrow's.
  const stroke =
    !textOnly &&
    !every(
      (k) =>
        k === 'image' ||
        k === 'embed' ||
        k === 'bookmark' ||
        k === 'topic' ||
        k === 'note' ||
        k === 'junction' ||
        k === 'table',
    );
  const anyTopic = shapeKinds.includes('topic');
  const freehandOnly = every((k) => k === 'freehand');

  return {
    bucket,
    strokeColour: true,
    textOnly,
    shapeText: hasText && !textOnly,
    stroke,
    /**
     * Roughness and corner treatment genuinely miss a hand-drawn line — a
     * tapered stroke is painted segment by segment rather than generated, so
     * neither reaches it. A dash pattern would apply, but a line that was drawn
     * rather than described carries its own character, and cutting it into
     * dashes reads as fighting the stroke instead of styling it.
     */
    strokeTreatments: stroke && !freehandOnly && !anyTopic && !shapeKinds.includes('table'),
    pressure: freehandOnly,
    fill,
    fillPattern: fill && style.fillColor !== null && !anyTopic,
    corners: every((k) => EDGED_KINDS.has(k)) && !cornerless,
    arrow: every((k) => k === 'arrow'),
    mindMap: every((k) => k === 'topic'),
    note,
    table: every((k) => k === 'table'),
  };
}
