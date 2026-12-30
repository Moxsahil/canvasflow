import type { BoardVersionDrawing } from '@canvasflow/types';
import * as Y from 'yjs';

type Drawing = Pick<BoardVersionDrawing, 'shapes' | 'flowSettings' | 'flowScenarios'>;

/**
 * A version's drawing as the document of a new board: its shapes as they were
 * stored, any field this server does not know included, and the load test's
 * settings beside them.
 */
export function documentOf({ shapes, flowSettings, flowScenarios }: Drawing): Uint8Array {
  const doc = new Y.Doc();
  try {
    doc.transact(() => {
      doc
        .getArray<Y.Map<unknown>>('shapes')
        .push(shapes.map((fields) => new Y.Map(Object.entries(fields))));
      for (const [name, fields] of Object.entries({ flowSettings, flowScenarios })) {
        const map = doc.getMap(name);
        for (const [key, value] of Object.entries(fields ?? {})) map.set(key, value);
      }
    });
    return Y.encodeStateAsUpdate(doc);
  } finally {
    doc.destroy();
  }
}

/** The pictures a drawing shows, each once however often it is on the board. */
export function picturesIn({ shapes }: Pick<Drawing, 'shapes'>): string[] {
  const ids = shapes.flatMap(({ kind, fileId }) =>
    kind === 'image' && typeof fileId === 'string' && fileId !== '' ? [fileId] : [],
  );
  return [...new Set(ids)];
}
