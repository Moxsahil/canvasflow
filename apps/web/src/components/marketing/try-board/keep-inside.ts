const EDGE = 8;

/** As the `ref` of something floating: shifts it so all of it is on the board it opened over. */
export function keepInside(element: HTMLElement | null): void {
  const board = element?.closest('[data-board]');
  if (!element || !board) return;
  const box = element.getBoundingClientRect();
  const frame = board.getBoundingClientRect();
  const x =
    Math.min(0, frame.right - EDGE - box.right) || Math.max(0, frame.left + EDGE - box.left);
  const y =
    Math.min(0, frame.bottom - EDGE - box.bottom) || Math.max(0, frame.top + EDGE - box.top);
  if (x !== 0 || y !== 0) element.style.translate = `${x}px ${y}px`;
}
