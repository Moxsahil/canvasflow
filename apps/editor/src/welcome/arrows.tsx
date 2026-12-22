/**
 * The welcome's guide lines: a dashed curve from a label to the control it
 * names, ending in a small open head. Dashed, so they read as a pointer laid
 * over the board rather than something drawn on it.
 */

const LINE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const DASH = '3 4';

/** From the label, up and to the left, to the sidebar's rows. */
export function MenuArrow() {
  return (
    <svg viewBox="0 0 52 60" width="52" height="60" aria-hidden="true">
      <path {...LINE} strokeDasharray={DASH} d="M48 52 C40 30, 30 10, 6 9" />
      <path {...LINE} d="M11.7 4.7 L5 9 L11.4 13.8" />
    </svg>
  );
}

/** From the label, round and down to the toolbar under it. */
export function ToolbarArrow() {
  return (
    <svg viewBox="0 0 40 46" width="40" height="46" aria-hidden="true">
      <path {...LINE} strokeDasharray={DASH} d="M3 13 C20 13, 30 21, 30 40" />
      <path {...LINE} d="M25 34.5 L30 40.5 L35 34.5" />
    </svg>
  );
}

/** From the label, down and to the left, to the account button. */
export function HelpArrow() {
  return (
    <svg viewBox="0 0 52 48" width="52" height="48" aria-hidden="true">
      <path {...LINE} strokeDasharray={DASH} d="M48 12 C30 12, 18 25, 7 43" />
      <path {...LINE} d="M5.4 35.5 L6.5 43.5 L13.6 40" />
    </svg>
  );
}

/** From the label, round and up to the buttons over it, top right. */
export function TopArrow() {
  return (
    <svg viewBox="0 0 40 46" width="40" height="46" aria-hidden="true">
      <path {...LINE} strokeDasharray={DASH} d="M3 33 C20 33, 30 25, 30 6" />
      <path {...LINE} d="M25 11.5 L30 5.5 L35 11.5" />
    </svg>
  );
}
