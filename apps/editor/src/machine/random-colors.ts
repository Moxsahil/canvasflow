import type { Tool } from '@/tools/tool';
import { NOTE_SWATCHES } from '@/properties/palette';
import type { ItemStyle } from './tool-machine.types';

/**
 * The colours dealt to new shapes while random colours are on. All of them
 * mid-tones: a shape keeps its colour whichever theme the board is seen in,
 * so each has to read on a light ground and a dark one.
 */
export const RANDOM_COLORS = [
  '#e03131',
  '#e8590c',
  '#f08c00',
  '#66a80f',
  '#2f9e44',
  '#0ca678',
  '#1c7ed6',
  '#4c6ef5',
  '#7950f2',
  '#d6336c',
] as const;

const NOTE_PAPERS = NOTE_SWATCHES.map((swatch) => swatch.value);

/** A fifth of full strength, written as the last two digits of a hex colour. */
const TINT_ALPHA = '33';

/** How many shapes have to be drawn before a colour may come round again. */
const REMEMBERED = 4;

/**
 * The tools that deal a colour. Not the pen or text: handwriting that changed
 * colour with every stroke would be no use to anyone. Not a frame either,
 * which takes no style at all.
 */
const RANDOM_COLOR_TOOLS: ReadonlySet<Tool> = new Set<Tool>([
  'rectangle',
  'ellipse',
  'diamond',
  'geo',
  'line',
  'arrow',
  'note',
  'sketch',
]);

export const takesRandomColor = (tool: Tool): boolean => RANDOM_COLOR_TOOLS.has(tool);

/** A colour picked at random from those not among the last few dealt. */
export function dealColor(
  colors: readonly string[],
  recent: readonly string[],
  random: () => number = Math.random,
): string {
  const fresh = colors.filter((color) => !recent.includes(color));
  const from = fresh.length > 0 ? fresh : colors;
  return from[Math.floor(random() * from.length)]!;
}

/**
 * `style` with colours of its own for one new shape, and the colours dealt
 * lately with this one added.
 *
 * Only what is drawn next changes: the style in the panel is left as it is, so
 * turning random colours off goes back to it.
 */
export function withRandomColor(
  style: ItemStyle,
  tool: Tool,
  recent: readonly string[],
  random?: () => number,
): { style: ItemStyle; recent: string[] } {
  const color = dealColor(tool === 'note' ? NOTE_PAPERS : RANDOM_COLORS, recent, random);
  return { style: colored(style, tool, color), recent: [...recent, color].slice(-REMEMBERED) };
}

function colored(style: ItemStyle, tool: Tool, color: string): ItemStyle {
  if (tool === 'note') return { ...style, noteColor: color };
  // Nothing to fill, unless it is drawn closed — and then the fill in the
  // panel is the one that was asked for.
  if (tool === 'line' || tool === 'arrow') return { ...style, strokeColor: color };
  return {
    ...style,
    strokeColor: color,
    fillColor: `${color}${TINT_ALPHA}`,
    // The pattern is a choice once there is a fill in the panel; without one
    // it is only the default, and a flat tint is quieter behind words.
    fillStyle: style.fillColor === null ? 'solid' : style.fillStyle,
  };
}
