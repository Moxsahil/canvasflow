import type { CSSProperties } from 'react';

/** The editor's dark theme, as classes: the bar its tools sit on, and its menus and panels. */

export const BAR =
  'flex items-center gap-1 rounded-[14px] border border-[#29292b] bg-[#111113] px-1.5 py-1';

/**
 * The editor's own greys, cooler and darker than Tailwind's, for everything
 * inside the board: its floating surfaces, their borders and their quiet words.
 */
export const GREYS = {
  '--color-neutral-50': '#fafafa',
  '--color-neutral-400': '#9f9fa9',
  '--color-neutral-600': '#333338',
  '--color-neutral-700': '#29292b',
  '--color-neutral-800': '#111113',
} as CSSProperties;

export const FOCUS =
  'outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#4d84fd]';

/** A square button on a bar. Its size is the bar's, set as `--button`. */
export const BAR_BUTTON = `relative flex size-(--button,1.75rem) shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#fafafa] transition-colors duration-100 hover:bg-[#202022] disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4 ${FOCUS}`;

/** One that is in hand, or on. */
export const BUTTON_ON = 'bg-[#135dfc] text-white hover:bg-[#135dfc]';

export const SHEET = 'rounded-xl border border-neutral-700 bg-neutral-800 text-neutral-50';
export const MUTED = 'text-neutral-400';
export const SMALL_LABEL = `m-0 w-full truncate px-2 pt-1 text-[11px] font-normal ${MUTED}`;
export const WELL = 'bg-neutral-50/5';
export const WELL_HOVER = 'hover:bg-neutral-50/10';
