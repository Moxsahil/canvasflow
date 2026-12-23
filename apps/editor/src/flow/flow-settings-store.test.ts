import * as Y from 'yjs';
import { describe, expect, it } from 'vitest';
import { FlowSettingsStore, readBoxSettings } from './flow-settings-store';

describe('readBoxSettings', () => {
  it('keeps a known kind and the settings that are numbers, and nothing else', () => {
    expect(
      readBoxSettings({ kind: 'cache', capacity: 900, hitRate: 0.5, colour: 'red', retries: '3' }),
    ).toEqual({ kind: 'cache', capacity: 900, hitRate: 0.5 });
    expect(readBoxSettings({ kind: 'spaceship', latencyMs: Infinity })).toBeNull();
    expect(readBoxSettings('fast')).toBeNull();
    expect(readBoxSettings(null)).toBeNull();
  });
});

describe('FlowSettingsStore', () => {
  it('changes some of a box’s settings and keeps the rest', () => {
    const store = new FlowSettingsStore(new Y.Doc(), () => true);
    store.set('db', { kind: 'database', replicas: 2 });
    store.set('db', { capacity: 500 });
    expect(store.get().get('db')).toEqual({ kind: 'database', replicas: 2, capacity: 500 });
  });

  it('tells whoever listens, and hands back the same settings until they change', () => {
    const store = new FlowSettingsStore(new Y.Doc(), () => true);
    let heard = 0;
    const stop = store.subscribe(() => heard++);
    const before = store.get();
    expect(store.get()).toBe(before);
    store.set('api', { replicas: 3 });
    expect(heard).toBe(1);
    expect(store.get()).not.toBe(before);
    stop();
    store.set('api', { replicas: 4 });
    expect(heard).toBe(1);
  });

  it('puts a box back to its kind’s own settings', () => {
    const store = new FlowSettingsStore(new Y.Doc(), () => true);
    store.set('db', { replicas: 2 });
    store.reset('db');
    expect(store.get().has('db')).toBe(false);
  });

  it('changes nothing for someone who can only look', () => {
    const store = new FlowSettingsStore(new Y.Doc(), () => false);
    store.set('db', { replicas: 2 });
    expect(store.get().size).toBe(0);
  });

  it('is the same on every copy of the board', () => {
    const here = new Y.Doc();
    const there = new Y.Doc();
    here.on('update', (update: Uint8Array) => Y.applyUpdate(there, update));
    const mine = new FlowSettingsStore(here, () => true);
    const theirs = new FlowSettingsStore(there, () => true);
    mine.set('db', { kind: 'database', replicas: 3 });
    expect(theirs.get().get('db')).toEqual({ kind: 'database', replicas: 3 });
  });
});
