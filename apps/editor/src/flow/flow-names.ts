import { shapeTextOf, type Shape } from '@canvasflow/canvas-engine';
import type { TranslationKey } from '../i18n';
import { GEO_NAMES } from '../tools/geo-shapes';

/**
 * What the list of steps calls a shape: the words on it, on one line, or else
 * what kind of shape it is.
 */

/** The words a shape carries, whatever field it keeps them in; empty for none. */
function wordsOn(shape: Shape): string {
  let words: unknown;
  switch (shape.kind) {
    case 'rectangle':
    case 'ellipse':
    case 'diamond':
    case 'geo':
      words = shapeTextOf(shape);
      break;
    case 'text':
    case 'note':
    case 'topic':
      words = shape.text;
      break;
    case 'frame':
      words = shape.name;
      break;
    case 'bookmark':
    case 'embed':
      words = shape.title;
      break;
    default:
      words = '';
  }
  // Read as a string only if it is one: a board's fields come from anywhere.
  return typeof words === 'string' ? words.replace(/\s+/g, ' ').trim() : '';
}

/** The kind of shape, said in words, for one with none of its own. */
function kindKey(shape: Shape): TranslationKey {
  switch (shape.kind) {
    case 'rectangle':
      return 'tools.rectangle';
    case 'ellipse':
      return 'tools.ellipse';
    case 'diamond':
      return 'tools.diamond';
    case 'geo':
      return GEO_NAMES[shape.geo] ?? 'shapes.geo';
    case 'text':
      return 'tools.text';
    case 'image':
      return 'tools.image';
    case 'frame':
      return 'tools.frame';
    case 'note':
      return 'tools.note';
    case 'embed':
      return 'tools.embed';
    case 'table':
      return 'tools.table';
    case 'topic':
      return 'tools.mindMap';
    case 'junction':
      return 'shapes.junction';
    default:
      return 'shapes.geo';
  }
}

/**
 * A shape's name in the list of steps. An end attached to no shape is the
 * outside of the drawing: where something comes in from, or goes out to.
 */
export function flowShapeName(
  shape: Shape | undefined,
  t: (key: TranslationKey) => string,
): string {
  if (!shape) return t('flow.outside');
  return wordsOn(shape) || t(kindKey(shape));
}
