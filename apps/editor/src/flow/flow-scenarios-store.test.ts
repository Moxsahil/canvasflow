import * as Y from 'yjs';
import { describe, expect, it } from 'vitest';
import type { ScenarioResult, ScenarioSetup } from './flow-scenarios';
import {
  FlowScenariosStore,
  MOST_SCENARIOS,
  readResult,
  readScenario,
  SCENARIO_NAME_MAX,
  tidyName,
} from './flow-scenarios-store';

const setup = (extra: Partial<ScenarioSetup> = {}): ScenarioSetup => ({
  traffic: 5,
  faults: new Map([['cache', new Set(['coldCache'] as const)]]),
  broken: new Set(['a-d']),
  kept: new Map([['paid', 'yes']]),
  ...extra,
});

const result: ScenarioResult = {
  answered: 0.564,
  p95Ms: 840,
  verdict: 'breaks',
  at: 3.1,
  firstOut: 'db',
  ranAt: 1_700_000_000_000,
};

/** A store on a fresh board, its clock moving on a second each save. */
function storeOn(doc = new Y.Doc(), canEdit = () => true) {
  let clock = 1_000;
  return new FlowScenariosStore(doc, canEdit, () => (clock += 1_000));
}

describe('tidyName', () => {
  it('tidies spaces, keeps names short, and gives nothing for nothing', () => {
    expect(tidyName('  Black   Friday ')).toBe('Black Friday');
    expect(tidyName('x'.repeat(SCENARIO_NAME_MAX + 10))).toHaveLength(SCENARIO_NAME_MAX);
    expect(tidyName('   ')).toBeNull();
  });
});

describe('readScenario', () => {
  it('keeps what holds up and leaves the rest out', () => {
    const read = readScenario('s1', {
      name: ' Black Friday ',
      createdAt: 5,
      traffic: 7,
      faults: { cache: ['coldCache', 'meltdown'], db: 'off', api: [] },
      broken: ['a-d', 3],
      kept: { paid: 'yes', other: 4 },
      colour: 'red',
    });
    expect(read).toEqual({
      id: 's1',
      name: 'Black Friday',
      createdAt: 5,
      // Not a traffic offered, so as set.
      traffic: 1,
      faults: new Map([['cache', new Set(['coldCache'])]]),
      broken: new Set(['a-d']),
      kept: new Map([['paid', 'yes']]),
      result: null,
    });
    expect(readScenario('s2', { name: '  ' })).toBeNull();
    expect(readScenario('s3', 'Black Friday')).toBeNull();
  });

  it('reads back what a run found, or nothing that does not hold up', () => {
    expect(readResult({ ...result, extra: true })).toEqual(result);
    expect(readResult({ ...result, answered: 2, at: -1 })).toEqual({
      ...result,
      answered: 1,
      at: null,
    });
    expect(readResult({ ...result, verdict: 'melts' })).toBeNull();
    expect(readResult({ ...result, ranAt: 'today' })).toBeNull();
  });
});

describe('FlowScenariosStore', () => {
  it('saves a setup under a name, newest first, and reads it back the same', () => {
    const store = storeOn();
    const first = store.save('Normal day', setup({ traffic: 1, faults: new Map() }));
    const second = store.save('Black Friday', setup());
    expect(first).not.toBeNull();
    const list = store.get();
    expect(list.map((each) => each.name)).toEqual(['Black Friday', 'Normal day']);
    expect(list[0]).toMatchObject({ id: second, ...setup(), result: null });
  });

  it('is the same board for everyone on it', () => {
    const one = new Y.Doc();
    const other = new Y.Doc();
    one.on('update', (update: Uint8Array) => Y.applyUpdate(other, update));
    storeOn(one).save('Black Friday', setup());
    expect(
      storeOn(other)
        .get()
        .map((each) => each.name),
    ).toEqual(['Black Friday']);
  });

  it('renames, keeps what a run found, and lets it go when the setup changes', () => {
    const store = storeOn();
    const id = store.save('Black Friday', setup())!;
    store.rename(id, '  Cyber   Monday ');
    store.record(id, result);
    expect(store.get()[0]).toMatchObject({ name: 'Cyber Monday', result });
    store.update(id, setup({ traffic: 10 }));
    expect(store.get()[0]).toMatchObject({ name: 'Cyber Monday', traffic: 10, result: null });
  });

  it('deletes a scenario and what it found', () => {
    const doc = new Y.Doc();
    const store = storeOn(doc);
    const id = store.save('Black Friday', setup())!;
    store.record(id, result);
    store.remove(id);
    expect(store.get()).toEqual([]);
    expect(doc.getMap('flowScenarioResults').size).toBe(0);
  });

  it('keeps no more than the most a board keeps', () => {
    const store = storeOn();
    for (let i = 0; i < MOST_SCENARIOS; i++) store.save(`Scenario ${i + 1}`, setup());
    expect(store.full).toBe(true);
    expect(store.save('One more', setup())).toBeNull();
    expect(store.get()).toHaveLength(MOST_SCENARIOS);
  });

  it('changes nothing for someone who may not change the board', () => {
    const doc = new Y.Doc();
    const id = storeOn(doc).save('Black Friday', setup())!;
    const viewer = storeOn(doc, () => false);
    expect(viewer.save('Mine', setup())).toBeNull();
    viewer.rename(id, 'Renamed');
    viewer.record(id, result);
    viewer.update(id, setup({ traffic: 1 }));
    viewer.remove(id);
    expect(viewer.get()).toHaveLength(1);
    expect(viewer.get()[0]).toMatchObject({ name: 'Black Friday', traffic: 5, result: null });
  });

  it('tells whoever listens, and hands back the same list until it changes', () => {
    const store = storeOn();
    let heard = 0;
    const stop = store.subscribe(() => heard++);
    const before = store.get();
    expect(store.get()).toBe(before);
    store.save('Black Friday', setup());
    expect(heard).toBe(1);
    expect(store.get()).not.toBe(before);
    stop();
    store.save('Normal day', setup());
    expect(heard).toBe(1);
  });
});
