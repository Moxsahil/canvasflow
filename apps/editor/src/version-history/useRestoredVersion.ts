import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardDocument } from '@canvasflow/canvas-engine';
import type { BoardVersion, BoardVersionDrawing } from '@canvasflow/types';
import type { FlowScenariosStore } from '../flow/flow-scenarios-store';
import type { FlowSettingsStore } from '../flow/flow-settings-store';
import { t } from '../i18n';
import { versionMoment } from './version-list';

/** Put a version's drawing on the board: one change for everyone, and one undo step. */
export function restoreDrawing(
  doc: BoardDocument,
  settings: FlowSettingsStore,
  scenarios: FlowScenariosStore,
  { shapes, flowSettings, flowScenarios }: BoardVersionDrawing,
): void {
  // Its own step: an edit made within the last second is not taken back with it.
  doc.breakUndoGroup();
  doc.batch(() => {
    doc.restoreShapes(shapes);
    if (flowSettings) settings.restore(flowSettings);
    if (flowScenarios) scenarios.restore(flowScenarios);
  });
  doc.breakUndoGroup();
}

/**
 * Bringing an earlier version back to the live board, once it has been agreed
 * to and the board as it was is kept.
 *
 * The board takes no changes while a version is looked at, so the drawing
 * waits here for the render after the version is left. If the board takes none
 * then either — archived in the meantime, or edit access gone — it is dropped,
 * and said so.
 */
export function useRestoredVersion({
  doc,
  settings,
  scenarios,
  readOnly,
  onRestored,
  onRefused,
}: {
  doc: BoardDocument;
  settings: FlowSettingsStore;
  scenarios: FlowScenariosStore;
  readOnly: boolean;
  /** `text` says which version came back. */
  onRestored: (text: string) => void;
  onRefused: (text: string) => void;
}): (version: BoardVersion, drawing: BoardVersionDrawing) => void {
  const [waiting, setWaiting] = useState<{
    version: BoardVersion;
    drawing: BoardVersionDrawing;
  } | null>(null);
  const said = useRef({ onRestored, onRefused });
  said.current = { onRestored, onRefused };

  useEffect(() => {
    doc.trackInUndo(settings.undoScope);
    for (const map of scenarios.undoScope) doc.trackInUndo(map);
  }, [doc, settings, scenarios]);

  useEffect(() => {
    if (!waiting) return;
    setWaiting(null);
    if (readOnly) {
      said.current.onRefused(t('history.restoreFailed'));
      return;
    }
    const { version, drawing } = waiting;
    restoreDrawing(doc, settings, scenarios, drawing);
    said.current.onRestored(
      version.label
        ? t('history.restoredNamed', { name: version.label })
        : t('history.restored', { when: versionMoment(version.savedAt) }),
    );
  }, [waiting, readOnly, doc, settings, scenarios]);

  return useCallback((version, drawing) => setWaiting({ version, drawing }), []);
}
