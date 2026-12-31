import { hiddenShapeIds, isTable, type Shape } from '@canvasflow/canvas-engine';

/** One row of the picker. */
export const BOARD_COLOR_LIMIT = 8;

/** Kinds that show no colour of their own: a picture, or a card around a page. */
const COLOURLESS_KINDS: ReadonlySet<Shape['kind']> = new Set([
  'image',
  'embed',
  'bookmark',
  'frame',
]);

/**
 * The colours the board is drawn in — outlines, fills and words alike — the
 * most used first. Hidden shapes don't count, since nobody can see where their
 * colours came from.
 */
export function boardColors(shapes: readonly Shape[], limit = BOARD_COLOR_LIMIT): string[] {
  const hidden = hiddenShapeIds(shapes);
  const uses = new Map<string, number>();

  for (const shape of shapes) {
    if (hidden.has(shape.id) || COLOURLESS_KINDS.has(shape.kind)) continue;
    // A shape counts once for a colour, however many of its parts wear it.
    const worn = new Set<string>();
    const textColor = 'textColor' in shape ? shape.textColor : undefined;
    const cellColors = isTable(shape) ? Object.values(shape.colors ?? {}) : [];
    for (const colour of [shape.strokeColor, shape.fillColor, textColor, ...cellColors]) {
      if (colour && /^#[0-9a-f]{6}$/i.test(colour)) worn.add(colour.toLowerCase());
    }
    for (const colour of worn) uses.set(colour, (uses.get(colour) ?? 0) + 1);
  }

  // The sort is stable, so colours used equally keep the board's own order.
  return [...uses]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([colour]) => colour);
}
