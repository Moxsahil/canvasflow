import { useState } from 'react';
import type { Tool } from '../tools/tool';

export interface WelcomeState {
  /** The board's content is in: its cached copy replayed, or the server's arrived. */
  ready: boolean;
  /** The board has held a shape or a comment at some point since it was opened. */
  hadContent: boolean;
  activeTool: Tool;
  /** Focus or view mode: everything but the canvas is put away. */
  chromeHidden: boolean;
  /** A viewer, who has nothing to start drawing with. */
  readOnly: boolean;
  /** A text box is open for typing, before its first letter makes it a shape. */
  editingText: boolean;
}

/**
 * Whether the welcome over the board shows: an empty board, with the
 * selection tool in hand, and the chrome it points at on screen.
 *
 * It goes for good once anything is drawn, even if that is then deleted or
 * the board reset — only a board opened empty starts with it again. Picking
 * another tool puts it away for as long as that tool is in hand.
 */
export function shouldShowWelcome(state: WelcomeState): boolean {
  return (
    state.ready &&
    !state.hadContent &&
    state.activeTool === 'select' &&
    !state.chromeHidden &&
    !state.readOnly &&
    !state.editingText
  );
}

export interface PanningHintState {
  phone: boolean;
  chromeHidden: boolean;
  activeTool: Tool;
  selectedCount: number;
}

/**
 * Whether the line over the dock tells how to move around the board: on a
 * desktop or tablet, with the selection tool in hand and nothing selected. A
 * phone moves the board with a finger, which needs no telling.
 */
export function shouldShowPanningHint(state: PanningHintState): boolean {
  return (
    !state.phone &&
    !state.chromeHidden &&
    state.activeTool === 'select' &&
    state.selectedCount === 0
  );
}

/**
 * Which board has been seen with content, after one more look at the board
 * now open. Kept per board, so opening another one starts it over.
 */
export function boardSeenWithContent(
  seenOn: string | null,
  boardId: string,
  hasContent: boolean,
): string | null {
  return hasContent ? boardId : seenOn;
}

/**
 * True once the board has had content since it was opened, and from then on
 * until another board is opened — the welcome does not come back when the
 * last shape is deleted.
 */
export function useHadContent(boardId: string, hasContent: boolean): boolean {
  const [seenOn, setSeenOn] = useState<string | null>(null);
  const next = boardSeenWithContent(seenOn, boardId, hasContent);
  // Set while rendering, so the welcome never paints for a frame after the
  // first shape lands.
  if (next !== seenOn) setSeenOn(next);
  return next === boardId;
}
