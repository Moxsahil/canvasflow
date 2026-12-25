import { useMemo, useRef, useSyncExternalStore } from 'react';
import type * as Y from 'yjs';

/** How the board's slides are presented, for whoever presents them and everyone following. */
export interface PresentSettings {
  /** The board glides from one slide to the next; off, it cuts straight there. */
  readonly animate: boolean;
  /** People following see the presenter's pointer. */
  readonly cursor: boolean;
  /** The slide's name shows on it while it is presented. */
  readonly title: boolean;
}

export type PresentSetting = keyof PresentSettings;

export const DEFAULT_PRESENT_SETTINGS: PresentSettings = {
  animate: true,
  cursor: false,
  title: false,
};

const MAP_NAME = 'presentSettings';
const ORIGIN = 'presentSettings';

/**
 * The settings as written in `map`: each one read on its own, so a value
 * another client wrote wrongly falls back to the default rather than
 * spoiling the rest. Only what differs from the default is kept.
 */
export function readPresentSettings(map: Pick<Y.Map<unknown>, 'get'>): PresentSettings {
  const read = (key: PresentSetting) => {
    const value = map.get(key);
    return typeof value === 'boolean' ? value : DEFAULT_PRESENT_SETTINGS[key];
  };
  return { animate: read('animate'), cursor: read('cursor'), title: read('title') };
}

/**
 * The board's presentation settings, kept in its own document beside the
 * shapes: everyone on the board presents and follows the slides the same
 * way, and they are there the next time. Undo, which follows the shapes,
 * leaves them alone.
 */
export class PresentSettingsStore {
  private readonly map: Y.Map<unknown>;
  private readonly listeners = new Set<() => void>();
  private snapshot: PresentSettings | null = null;

  constructor(
    private readonly yDoc: Y.Doc,
    /**
     * Asked before every write: someone who may only view the board would be
     * refused by the server, and left with a copy out of step with everyone's.
     */
    private readonly canWrite: () => boolean,
  ) {
    this.map = yDoc.getMap<unknown>(MAP_NAME);
    this.map.observe(() => {
      this.snapshot = null;
      for (const listener of this.listeners) listener();
    });
  }

  /** The same object until something changes. */
  getSnapshot(): PresentSettings {
    this.snapshot ??= readPresentSettings(this.map);
    return this.snapshot;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** False when nothing was written. */
  set(key: PresentSetting, value: boolean): boolean {
    if (!this.canWrite()) return false;
    this.yDoc.transact(() => {
      if (value === DEFAULT_PRESENT_SETTINGS[key]) this.map.delete(key);
      else this.map.set(key, value);
    }, ORIGIN);
    return true;
  }
}

/**
 * The board's presentation settings, and the store that changes them.
 * `canWrite` is asked at the moment of writing: whether this person may edit
 * the board, which presenting itself doesn't change.
 */
export function usePresentSettings(
  yDoc: Y.Doc,
  canWrite: () => boolean,
): { store: PresentSettingsStore; settings: PresentSettings } {
  // The latest answer, without making a new store each time it is asked differently.
  const ask = useRef(canWrite);
  ask.current = canWrite;
  const store = useMemo(() => new PresentSettingsStore(yDoc, () => ask.current()), [yDoc, ask]);
  const settings = useSyncExternalStore(
    (listener) => store.subscribe(listener),
    () => store.getSnapshot(),
    () => store.getSnapshot(),
  );
  return { store, settings };
}
