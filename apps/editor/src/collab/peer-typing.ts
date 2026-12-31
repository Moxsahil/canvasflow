import { useEffect, useState, type RefObject } from 'react';
import {
  isArrow,
  isNote,
  isPeerFresh,
  isTable,
  isText,
  isTopic,
  layoutMindMaps,
  tableCellKey,
  withTableCellText,
  type Peer,
  type Shape,
  type TableShape,
} from '@canvasflow/canvas-engine';
import type { CursorColor } from '@canvasflow/types';
import { topicTextPatch } from '../mindmap/mind-map-ops';

/** One person's words in progress, and whose they are. */
export interface PeerWords {
  readonly text: string;
  /** The cell they are going into, for a table's. */
  readonly cell?: string;
  readonly userId: string;
  readonly name: string;
  readonly color: CursorColor | null;
}

/**
 * What everyone else is typing right now, by the shape they are typing into.
 * Several people can be in one table at once, each in a cell of their own.
 */
export type PeerTyping = ReadonlyMap<string, readonly PeerWords[]>;

const NONE: PeerTyping = new Map();

function typingFrom(peers: readonly Peer[]): PeerTyping {
  const now = Date.now();
  const out = new Map<string, PeerWords[]>();
  for (const peer of peers) {
    if (!peer.typing || peer.activity === 'away' || !isPeerFresh(peer, now)) continue;
    const { shapeId, text, cell } = peer.typing;
    const { id: userId, name, color = null } = peer.user;
    const words = { text, ...(cell !== undefined && { cell }), userId, name, color };
    out.set(shapeId, [...(out.get(shapeId) ?? []), words]);
  }
  return out.size === 0 ? NONE : out;
}

function same(a: PeerTyping, b: PeerTyping): boolean {
  if (a.size !== b.size) return false;
  for (const [id, words] of a) {
    const others = b.get(id);
    if (others?.length !== words.length) return false;
    const changed = words.some((it, i) => {
      const other = others[i]!;
      return it.text !== other.text || it.cell !== other.cell || it.userId !== other.userId;
    });
    if (changed) return false;
  }
  return true;
}

/**
 * Collaborators' words in progress, as React state.
 *
 * Read off the presence stream, which moves at pointer rate, but only handed
 * on when the words themselves change — a keystroke, not a cursor — so the
 * board redraws once a letter rather than once a mouse move.
 */
export function usePeerTyping(
  peersRef: RefObject<readonly Peer[]>,
  subscribe: (listener: () => void) => () => void,
): PeerTyping {
  const [typing, setTyping] = useState<PeerTyping>(NONE);
  useEffect(() => {
    const read = () => {
      const next = typingFrom(peersRef.current ?? []);
      setTyping((current) => (same(current, next) ? current : next));
    };
    read();
    return subscribe(read);
  }, [peersRef, subscribe]);
  return typing;
}

/**
 * The board drawn with everyone else's words in progress: a text or a note
 * holding what is being typed into it, a table the words in each cell being
 * filled in, an arrow its label, a topic its words — with
 * its map making room around them, as it does for the person typing.
 *
 * `except` is the shape open here, whose words this client's own overlay
 * already shows.
 */
export function withPeerTyping(
  shapes: readonly Shape[],
  typing: PeerTyping,
  except: string | null,
): readonly Shape[] {
  if (typing.size === 0) return shapes;
  let topics = false;
  const next = shapes.map((shape) => {
    const words = typing.get(shape.id);
    if (words === undefined || shape.id === except) return shape;
    if (isTable(shape)) return withPeerCells(shape, words);
    const { text } = words[words.length - 1]!;
    if (isText(shape) || isNote(shape)) return text === shape.text ? shape : { ...shape, text };
    if (isArrow(shape)) return text === shape.label ? shape : { ...shape, label: text };
    if (isTopic(shape) && text !== shape.text) {
      topics = true;
      return { ...shape, ...topicTextPatch(shapes, shape, text) } as Shape;
    }
    return shape;
  });
  return topics ? layoutMindMaps(next) : next;
}

/** A table with everyone else's words in the cells they are typing them into. */
function withPeerCells(table: TableShape, words: readonly PeerWords[]): TableShape {
  return words.reduce((shown, { cell, text }) => {
    if (cell === undefined) return shown;
    for (const row of shown.rows) {
      const column = shown.columns.find((it) => tableCellKey(row.id, it.id) === cell);
      if (column) return withTableCellText(shown, row.id, column.id, text);
    }
    return shown;
  }, table);
}
