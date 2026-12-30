import { describe, expect, it } from 'vitest';
import { BoardDocument, createRectangle } from '@canvasflow/canvas-engine';
import type { BoardVersionDrawing } from '@canvasflow/types';
import { FlowScenariosStore } from '../flow/flow-scenarios-store';
import { FlowSettingsStore } from '../flow/flow-settings-store';
import { restoreDrawing } from './useRestoredVersion';

const rect = (id: string) => createRectangle({ id, x: 0, y: 0, width: 10, height: 10, seed: 1 });
const setup = { traffic: 5, faults: new Map(), broken: new Set<string>(), kept: new Map() };
const result = {
  answered: 1,
  p95Ms: 1,
  verdict: 'holds',
  at: null,
  firstOut: null,
  ranAt: 1,
} as const;

function board() {
  const doc = new BoardDocument();
  const settings = new FlowSettingsStore(doc.yDoc, () => !doc.isReadOnly());
  const scenarios = new FlowScenariosStore(doc.yDoc, () => !doc.isReadOnly());
  doc.trackInUndo(settings.undoScope);
  for (const map of scenarios.undoScope) doc.trackInUndo(map);
  return { doc, settings, scenarios };
}

/** The board as a version of it would hold it. */
const versionOf = ({ doc }: ReturnType<typeof board>): BoardVersionDrawing => ({
  id: 'v',
  label: null,
  savedAt: new Date().toISOString(),
  author: { id: 'asha', name: 'Asha' },
  shapes: doc.yDoc.getArray('shapes').toJSON() as Record<string, unknown>[],
  flowSettings: doc.yDoc.getMap('flowSettings').toJSON(),
  flowScenarios: doc.yDoc.getMap('flowScenarios').toJSON(),
});
const stateOf = (it: ReturnType<typeof board>) => {
  const { shapes, flowSettings, flowScenarios } = versionOf(it);
  return {
    shapes,
    flowSettings,
    flowScenarios,
    results: it.doc.yDoc.getMap('flowScenarioResults').toJSON(),
    comments: it.doc.yDoc.getMap('comments').toJSON(),
  };
};

describe('restoreDrawing', () => {
  it('puts back shapes and load test settings, leaves comments, and undoes as one step', () => {
    const it = board();
    const { doc, settings, scenarios } = it;
    doc.addShape(rect('a'));
    settings.set('a', { replicas: 2 });
    const kept = scenarios.save('Launch day', setup)!;
    scenarios.record(kept, result);
    const version = versionOf(it);

    doc.updateShape('a', { x: 500 });
    doc.addShape(rect('b'));
    settings.set('a', { replicas: 9 });
    settings.set('b', { replicas: 3 });
    const added = scenarios.save('Later', setup)!;
    scenarios.record(added, result);
    doc.yDoc.getMap('comments').set('c1', 'Looks good');
    const before = stateOf(it);

    restoreDrawing(doc, settings, scenarios, version);
    const restored = stateOf(it);
    expect(restored.shapes).toEqual(version.shapes);
    expect(restored.flowSettings).toEqual(version.flowSettings);
    expect(restored.flowScenarios).toEqual(version.flowScenarios);
    expect(Object.keys(restored.results)).toEqual([kept]);
    expect(restored.comments).toEqual({ c1: 'Looks good' });

    doc.undo();
    expect(stateOf(it)).toEqual(before);
    doc.redo();
    expect(stateOf(it).shapes).toEqual(version.shapes);
  });

  it('keeps settings a version says nothing about', () => {
    const it = board();
    it.settings.set('a', { replicas: 2 });
    const { flowSettings: _s, flowScenarios: _c, ...bare } = versionOf(it);
    restoreDrawing(it.doc, it.settings, it.scenarios, { ...bare, shapes: [] });
    expect(it.settings.get().get('a')).toEqual({ replicas: 2 });
  });

  it('leaves a change to load test settings on its own out of undo', () => {
    const { doc, settings, scenarios } = board();
    settings.set('a', { replicas: 2 });
    scenarios.save('Launch day', setup);
    expect(doc.canUndo()).toBe(false);
  });

  it('changes nothing on a board that takes no edits', () => {
    const it = board();
    it.doc.addShape(rect('a'));
    const before = stateOf(it);
    it.doc.setReadOnly(true);
    restoreDrawing(it.doc, it.settings, it.scenarios, { ...versionOf(it), shapes: [] });
    expect(stateOf(it)).toEqual(before);
  });
});
