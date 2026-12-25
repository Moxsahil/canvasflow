/**
 * One button in the bar at the top right (comments, search, play, Ask AI):
 * the bottom dock's tool button, as a plain button. Lit like a chosen tool
 * while what it opens or starts is on; a menu it opens only tints it.
 *
 * It paints no hover of its own: the bar's one highlight glides to whichever
 * button the pointer is on, as in the menus.
 */
export const TOP_ACTION_BUTTON = [
  'relative flex size-(--default-button-size) shrink-0 items-center justify-center',
  'rounded-(--border-radius-md) text-(--icon-fill-color) transition-colors',
  'data-[state=open]:bg-(--button-hover-bg)',
  'aria-pressed:bg-(--color-surface-primary-container) aria-pressed:text-(--color-on-primary-container)',
  'focus-visible:shadow-[0_0_0_2px_var(--focus-highlight-color)] focus-visible:outline-none',
  '[&_svg]:size-(--default-icon-size)',
].join(' ');
