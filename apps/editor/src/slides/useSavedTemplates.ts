import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Shape } from '@canvasflow/canvas-engine';
import {
  deleteTemplate,
  fetchSavedTemplates,
  fetchTemplateShapes,
  renameTemplate,
  SavedTemplateError,
  saveTemplate,
  type SavedTemplate,
} from './saved-templates';

export interface SavedTemplates {
  /** Off without an account to keep templates in. */
  readonly enabled: boolean;
  /** The list could not be read. */
  readonly failed: boolean;
  /** Newest first. */
  readonly items: readonly SavedTemplate[];
  /** Read the list, each time the window opens. */
  readonly load: () => void;
  /** A template's slides once read, or 'failed'; undefined until then. */
  readonly shapesOf: (id: string) => readonly Shape[] | 'failed' | undefined;
  /** Read a template's slides, unless they are here already. */
  readonly read: (id: string) => void;
  /** These throw a `SavedTemplateError` when the gateway refuses. */
  readonly save: (name: string, shapes: readonly Shape[]) => Promise<SavedTemplate>;
  readonly rename: (id: string, name: string) => Promise<void>;
  readonly remove: (id: string) => Promise<void>;
}

type Read = Readonly<Record<string, readonly Shape[] | 'failed'>>;

/** The slide templates of the account signed in, read when they are first looked at. */
export function useSavedTemplates({
  userId,
  token,
  isGuest,
}: {
  userId: string | null;
  token: string | null;
  isGuest: boolean;
}): SavedTemplates {
  const enabled = userId !== null && token !== null && !isGuest;
  const [items, setItems] = useState<readonly SavedTemplate[]>([]);
  const [failed, setFailed] = useState(false);
  const [decks, setDecks] = useState<Read>({});
  const reading = useRef(new Set<string>());

  // The token is refreshed under a running board; a request wants the latest.
  const tokenRef = useRef(token);
  // Answers for an account no longer signed in here are dropped.
  const userRef = useRef(userId);
  useEffect(() => {
    tokenRef.current = token;
    userRef.current = userId;
  }, [token, userId]);
  useEffect(() => {
    setItems([]);
    setFailed(false);
    setDecks({});
    reading.current.clear();
  }, [userId]);

  const withToken = useCallback(
    <T>(run: (token: string) => Promise<T>): Promise<T> => {
      const current = tokenRef.current;
      return enabled && current ? run(current) : Promise.reject(new SavedTemplateError(403));
    },
    [enabled],
  );

  const load = useCallback(() => {
    if (!enabled) return;
    const forUser = userId;
    withToken(fetchSavedTemplates).then(
      (list) => {
        if (userRef.current !== forUser) return;
        setItems(list);
        setFailed(false);
      },
      () => {
        if (userRef.current === forUser) setFailed(true);
      },
    );
  }, [enabled, userId, withToken]);

  const read = useCallback(
    (id: string) => {
      if (reading.current.has(id)) return;
      reading.current.add(id);
      const forUser = userId;
      const settle = (deck: readonly Shape[] | 'failed') => {
        if (userRef.current !== forUser) return;
        // One that failed may be asked for again.
        if (deck === 'failed') reading.current.delete(id);
        setDecks((was) => ({ ...was, [id]: deck }));
      };
      withToken((current) => fetchTemplateShapes(current, id)).then(settle, () => settle('failed'));
    },
    [userId, withToken],
  );

  const save = useCallback(
    async (name: string, shapes: readonly Shape[]) => {
      const saved = await withToken((current) => saveTemplate(current, name, shapes));
      setItems((was) => [saved, ...was.filter(({ id }) => id !== saved.id)]);
      return saved;
    },
    [withToken],
  );

  const rename = useCallback(
    async (id: string, name: string) => {
      const renamed = await withToken((current) => renameTemplate(current, id, name));
      setItems((was) => was.map((item) => (item.id === id ? renamed : item)));
    },
    [withToken],
  );

  const remove = useCallback(
    async (id: string) => {
      await withToken((current) => deleteTemplate(current, id));
      setItems((was) => was.filter((item) => item.id !== id));
    },
    [withToken],
  );

  const shapesOf = useCallback(
    (id: string) => (Object.hasOwn(decks, id) ? decks[id] : undefined),
    [decks],
  );

  return useMemo(
    () => ({ enabled, failed, items, load, shapesOf, read, save, rename, remove }),
    [enabled, failed, items, load, shapesOf, read, save, rename, remove],
  );
}
