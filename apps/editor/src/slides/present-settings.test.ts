import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import {
  DEFAULT_PRESENT_SETTINGS,
  PresentSettingsStore,
  readPresentSettings,
} from './present-settings';

describe('readPresentSettings', () => {
  it('is the defaults on a board that has never set any', () => {
    expect(readPresentSettings(new Y.Doc().getMap('presentSettings'))).toEqual(
      DEFAULT_PRESENT_SETTINGS,
    );
  });

  it('falls back to the default for a value that is not on or off', () => {
    const map = new Map<string, unknown>([
      ['animate', 'no'],
      ['cursor', 1],
      ['title', true],
    ]);
    expect(readPresentSettings(map)).toEqual({ animate: true, cursor: false, title: true });
  });
});

describe('PresentSettingsStore', () => {
  it('keeps what is set, and only what differs from the default', () => {
    const doc = new Y.Doc();
    const store = new PresentSettingsStore(doc, () => true);
    expect(store.set('animate', false)).toBe(true);
    expect(store.set('title', true)).toBe(true);
    expect(store.getSnapshot()).toEqual({ animate: false, cursor: false, title: true });
    store.set('animate', true);
    expect(doc.getMap('presentSettings').has('animate')).toBe(false);
  });

  it('is seen by everyone on the board', () => {
    const here = new Y.Doc();
    const there = new Y.Doc();
    here.on('update', (update: Uint8Array) => Y.applyUpdate(there, update));
    const theirs = new PresentSettingsStore(there, () => true);
    const heard = vi.fn();
    theirs.subscribe(heard);
    new PresentSettingsStore(here, () => true).set('cursor', true);
    expect(heard).toHaveBeenCalled();
    expect(theirs.getSnapshot().cursor).toBe(true);
  });

  it('writes nothing for someone who may not edit the board', () => {
    const doc = new Y.Doc();
    const store = new PresentSettingsStore(doc, () => false);
    expect(store.set('title', true)).toBe(false);
    expect(doc.getMap('presentSettings').size).toBe(0);
    expect(store.getSnapshot()).toEqual(DEFAULT_PRESENT_SETTINGS);
  });

  it('gives the same object until something changes', () => {
    const store = new PresentSettingsStore(new Y.Doc(), () => true);
    const first = store.getSnapshot();
    expect(store.getSnapshot()).toBe(first);
    store.set('title', true);
    expect(store.getSnapshot()).not.toBe(first);
  });
});
