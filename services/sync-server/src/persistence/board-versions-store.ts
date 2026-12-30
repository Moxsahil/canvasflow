import {
  boardUpdates,
  hasBoardVersion,
  recordBoardVersion,
  type Database,
  type RecordVersionOutcome,
} from '@canvasflow/db';
import { desc, eq } from 'drizzle-orm';
import * as Y from 'yjs';

/**
 * The parts of a board's document beside its shapes that belong to the
 * drawing. Comments and likes are people talking about it, and stay as they
 * are when an older version is brought back, so no version holds them.
 */
const DRAWING_MAPS = ['flowSettings', 'flowScenarios'] as const;

type Fields = Record<string, unknown>;

/**
 * Fields in name order. A Yjs map lists its own in the order they arrived,
 * which changes when a board is loaded again, and the same drawing must read
 * the same for a version to be recognised as unchanged.
 */
function sorted(fields: Fields): Fields {
  return Object.fromEntries(Object.entries(fields).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** What a version holds of a saved document, as JSON; null when nothing is drawn. */
export function drawingOf(state: Uint8Array): string | null {
  const doc = new Y.Doc();
  try {
    Y.applyUpdate(doc, state);
    const shapes = doc
      .getArray<unknown>('shapes')
      .toArray()
      .filter((item): item is Y.Map<unknown> => item instanceof Y.Map)
      .map((shape) => sorted(shape.toJSON()));
    if (shapes.length === 0) return null;
    const maps = DRAWING_MAPS.map((name) => [name, sorted(doc.getMap(name).toJSON())] as const);
    return JSON.stringify({ format: 1, shapes, ...Object.fromEntries(maps) });
  } finally {
    doc.destroy();
  }
}

/** A board with everything on it erased. */
const EMPTY_DRAWING = JSON.stringify({ format: 1, shapes: [] });

/**
 * Keep the board as it was just saved in its version history.
 *
 * A board's first version is the save before this one, when there is one.
 * Boards drawn before there was a history would otherwise start theirs with
 * the first change made to them, which may be the very one to go back from.
 *
 * With `seal`, no later save writes over what this one kept.
 */
export async function saveVersion(
  db: Database,
  input: {
    boardId: string;
    authorId: string;
    state: Uint8Array;
    windowMs?: number;
    seal?: boolean;
    label?: string;
  },
): Promise<RecordVersionOutcome | 'nothing-drawn'> {
  const { boardId, authorId, state, windowMs, seal, label } = input;
  const drawing = drawingOf(state);

  let begun = await hasBoardVersion(db, boardId);
  if (!begun) {
    const [before] = await db
      .select({
        update: boardUpdates.update,
        authorId: boardUpdates.authorId,
        createdAt: boardUpdates.createdAt,
      })
      .from(boardUpdates)
      .where(eq(boardUpdates.boardId, boardId))
      .orderBy(desc(boardUpdates.createdAt))
      .offset(1)
      .limit(1);
    const earlier = before ? drawingOf(before.update) : null;
    if (before && earlier) {
      await recordBoardVersion(db, {
        boardId,
        authorId: before.authorId,
        drawing: earlier,
        at: before.createdAt,
      });
      begun = true;
    }
  }

  // A new board nobody has drawn on has no history to begin; one that was
  // cleared has lost its drawing, which is a version like any other. One
  // somebody asks to keep under a name is kept whatever is on it.
  if (!drawing && !begun && label === undefined) return 'nothing-drawn';
  return recordBoardVersion(db, {
    boardId,
    authorId,
    drawing: drawing ?? EMPTY_DRAWING,
    ...(windowMs === undefined ? {} : { windowMs }),
    ...(seal ? { seal } : {}),
    ...(label === undefined ? {} : { label }),
  });
}
