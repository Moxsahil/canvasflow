import type { BoardDocument } from '@canvasflow/canvas-engine';

/** This browser's copy of the page's board. Nothing is sent anywhere. */
const KEY = 'canvasflow:try-board';

/** Put the drawing left here last time back on the board. */
export function restoreBoard(board: BoardDocument): void {
  try {
    const stored = window.localStorage.getItem(KEY);
    if (!stored) return;
    const update = Uint8Array.from(atob(stored), (letter) => letter.charCodeAt(0));
    // Under a name of its own, so it is not the first thing Undo takes away.
    board.yDoc.transact(() => board.applyUpdate(update), 'restored');
  } catch {
    // Storage refused, or not something this wrote: an empty board.
  }
}

export function saveBoard(board: BoardDocument): void {
  try {
    if (board.getShapes().length === 0) {
      window.localStorage.removeItem(KEY);
      return;
    }
    let binary = '';
    for (const byte of board.encodeState()) binary += String.fromCharCode(byte);
    window.localStorage.setItem(KEY, btoa(binary));
  } catch {
    // Storage refused or full: the drawing lasts as long as the page is open.
  }
}
