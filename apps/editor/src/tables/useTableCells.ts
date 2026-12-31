import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isTable,
  tableCellKey,
  tableCellText,
  tablePatch,
  withTableCellText,
  withTableTrackAdded,
  type BoardDocument,
  type Shape,
  type TableShape,
} from '@canvasflow/canvas-engine';
import { cellAlong } from './table-ops';

/** One cell, by the ids of its row and column, so it stays itself as others come and go. */
export interface CellRef {
  readonly tableId: string;
  readonly rowId: string;
  readonly columnId: string;
}

/** The words going into a cell right now. */
export interface CellTyping extends CellRef {
  /** `tableCellKey` of the cell. */
  readonly cell: string;
  readonly text: string;
  /** What the field opened with. */
  readonly initial: string;
}

interface UseTableCellsOptions {
  doc: BoardDocument;
  shapes: readonly Shape[];
  selectedIds: readonly string[];
  /** Tables can be worked on: the select tool in hand, and the board open to edits. */
  enabled: boolean;
  lockedIds: ReadonlySet<string>;
  /** Delete the whole table, as Delete does: its last row or column has gone. */
  onRemoveTable: (tableId: string) => void;
  /** Move the arrows attached to a table to where its edge now is. */
  settleArrows: (tableId: string) => void;
  genId: () => string;
}

function tableIn(shapes: readonly Shape[], id: string): TableShape | null {
  const shape = shapes.find((it) => it.id === id);
  return shape && isTable(shape) ? shape : null;
}

/**
 * Working inside the one table that is selected: which cell is picked out,
 * what is being typed into it, and every change made to the table's rows,
 * columns and words.
 *
 * A change is made to the table as it stands on the board at that moment and
 * only what it changed is written, so somebody else's edits to the rest of
 * the table are never undone by it.
 */
export function useTableCells({
  doc,
  shapes,
  selectedIds,
  enabled,
  lockedIds,
  onRemoveTable,
  settleArrows,
  genId,
}: UseTableCellsOptions) {
  const [active, setActive] = useState<CellRef | null>(null);
  const [typing, setTyping] = useState<CellTyping | null>(null);
  // The same, read by the handlers: a key that ends typing in one cell and
  // starts it in the next does both before anything renders.
  const typingRef = useRef<CellTyping | null>(null);
  const putTyping = useCallback((next: CellTyping | null) => {
    typingRef.current = next;
    setTyping(next);
  }, []);

  const table = useMemo(() => {
    const id = selectedIds.length === 1 ? selectedIds[0]! : null;
    return enabled && id !== null && !lockedIds.has(id) ? tableIn(shapes, id) : null;
  }, [enabled, selectedIds, lockedIds, shapes]);

  /** Where the picked cell stands now, or null when there is none. */
  const cell = useMemo(() => {
    if (!active || active.tableId !== table?.id) return null;
    const row = table.rows.findIndex((it) => it.id === active.rowId);
    const column = table.columns.findIndex((it) => it.id === active.columnId);
    return row === -1 || column === -1 ? null : { row, column };
  }, [active, table]);

  // Let go of the cell with its table, or when its row or column is taken out.
  // Asked of the document, which is ahead of `shapes` for a row just added.
  useEffect(() => {
    if (!active) return;
    const now = tableIn(doc.getShapes(), active.tableId);
    const gone =
      !enabled ||
      selectedIds.length !== 1 ||
      selectedIds[0] !== active.tableId ||
      !now?.rows.some((it) => it.id === active.rowId) ||
      !now.columns.some((it) => it.id === active.columnId);
    if (!gone) return;
    setActive(null);
    putTyping(null);
  }, [active, doc, enabled, selectedIds, shapes, putTyping]);

  /**
   * Change a table. `during` is a drag still going on, which is one undo step
   * from its start to its end rather than one for each move.
   */
  const change = useCallback(
    (tableId: string, edit: (table: TableShape) => TableShape | null, during = false) => {
      const before = tableIn(doc.getShapes(), tableId);
      if (!before) return;
      const after = edit(before);
      if (!after) {
        onRemoveTable(tableId);
        return;
      }
      const patch = tablePatch(before, after);
      if (Object.keys(patch).length === 0) {
        // A drag may have ended on what it had already made of the table.
        if (!during) doc.breakUndoGroup();
        return;
      }
      if (!during) doc.breakUndoGroup();
      doc.batch(() => {
        doc.updateShape(tableId, patch);
        settleArrows(tableId);
      });
      if (!during) doc.breakUndoGroup();
    },
    [doc, onRemoveTable, settleArrows],
  );

  const pick = useCallback(
    (tableId: string, row: number, column: number): CellRef | null => {
      const now = tableIn(doc.getShapes(), tableId);
      const rowId = now?.rows[row]?.id;
      const columnId = now?.columns[column]?.id;
      if (rowId === undefined || columnId === undefined) return null;
      const next = { tableId, rowId, columnId };
      setActive(next);
      return next;
    },
    [doc],
  );

  /** Keep what is being typed, if anything is. `only` is the cell that asked. */
  const commit = useCallback(
    (only?: string) => {
      const typed = typingRef.current;
      if (!typed || (only !== undefined && only !== typed.cell)) return;
      putTyping(null);
      change(typed.tableId, (it) => withTableCellText(it, typed.rowId, typed.columnId, typed.text));
    },
    [change, putTyping],
  );

  /** Pick out a cell, keeping whatever was being typed in another. */
  const select = useCallback(
    (tableId: string, row: number, column: number) => {
      commit();
      pick(tableId, row, column);
      // A press on the board leaves focus where it was, on a toolbar button
      // say, which would keep the keys meant for the cell.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    },
    [commit, pick],
  );

  const letGo = useCallback(() => {
    commit();
    setActive(null);
  }, [commit]);

  /** Open a cell for typing; `text` starts it afresh with a letter just pressed. */
  const edit = useCallback(
    (tableId: string, row: number, column: number, text?: string) => {
      commit();
      const next = pick(tableId, row, column);
      const now = tableIn(doc.getShapes(), tableId);
      if (!next || !now) return;
      const initial = text ?? tableCellText(now, row, column);
      putTyping({ ...next, cell: tableCellKey(next.rowId, next.columnId), text: initial, initial });
    },
    [commit, doc, pick, putTyping],
  );

  const type = useCallback(
    (text: string) => {
      if (typingRef.current) putTyping({ ...typingRef.current, text });
    },
    [putTyping],
  );

  /**
   * Keep what was typed and carry on: Tab in the next cell along, Enter in the
   * one below. Tab in the last cell of all adds a row to carry on in; past any
   * other edge, typing ends with the cell still picked.
   */
  const carryOn = useCallback(
    (to: 'next' | 'previous' | 'below') => {
      const typed = typingRef.current;
      if (!typed) return;
      const now = tableIn(doc.getShapes(), typed.tableId);
      const row = now?.rows.findIndex((it) => it.id === typed.rowId) ?? -1;
      const column = now?.columns.findIndex((it) => it.id === typed.columnId) ?? -1;
      if (!now || row === -1 || column === -1) return;

      const target =
        to === 'below'
          ? row + 1 < now.rows.length
            ? { row: row + 1, column }
            : null
          : cellAlong(now, row, column, to === 'next' ? 1 : -1);
      if (!target && to === 'next') {
        // The words and the row they led to are one step to undo.
        putTyping(null);
        change(typed.tableId, (it) =>
          withTableTrackAdded(
            withTableCellText(it, typed.rowId, typed.columnId, typed.text),
            'row',
            it.rows.length,
            genId(),
          ),
        );
        edit(typed.tableId, row + 1, 0);
        return;
      }
      commit();
      if (target) edit(typed.tableId, target.row, target.column);
    },
    [change, commit, doc, edit, genId, putTyping],
  );

  // The keys that work on a picked cell. Heard ahead of the board's own
  // shortcuts, whose letters pick tools and whose arrows move the shape — and
  // only from the board: a button, a field or a menu keeps its keys.
  const tableId = table?.id ?? null;
  const row = cell?.row ?? -1;
  const column = cell?.column ?? -1;
  const listening = tableId !== null && cell !== null && typing === null;
  useEffect(() => {
    if (!listening || tableId === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      const { target } = event;
      if (target instanceof Element && target.closest(KEEPS_ITS_KEYS)) return;
      const now = tableIn(doc.getShapes(), tableId);
      if (!now) return;

      const move = ARROWS[event.key];
      if (move) {
        if (event.shiftKey) return;
        const clamp = (value: number, count: number) => Math.max(0, Math.min(count - 1, value));
        pick(
          tableId,
          clamp(row + move[0], now.rows.length),
          clamp(column + move[1], now.columns.length),
        );
      } else if (event.key === 'Tab') {
        const next = cellAlong(now, row, column, event.shiftKey ? -1 : 1);
        if (next) pick(tableId, next.row, next.column);
      } else if (event.key === 'Enter' || event.key === 'F2') {
        edit(tableId, row, column);
      } else if (event.key === 'Escape') {
        letGo();
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        change(tableId, (it) =>
          withTableCellText(it, it.rows[row]!.id, it.columns[column]!.id, ''),
        );
      } else if ([...event.key].length === 1 && event.key !== ' ') {
        edit(tableId, row, column, event.key);
      } else {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [listening, tableId, row, column, doc, pick, edit, letGo, change]);

  return { table, cell, typing, change, select, letGo, edit, type, commit, carryOn };
}

export type TableCells = ReturnType<typeof useTableCells>;

/** What has a use of its own for a key pressed on it. */
const KEEPS_ITS_KEYS =
  'button, a[href], input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]';

/** Rows down, then columns across. */
const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};
