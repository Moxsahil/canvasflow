import { CircleAlert, TriangleAlert } from 'lucide-react';
import type { Shape, SimFinding } from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { formatLocale, useT } from '../i18n';
import { flowShapeName } from './flow-names';
import { flowPanelStyle, type FlowBarPlace } from './flow-place';

interface FlowChecksProps {
  findings: readonly SimFinding[];
  shapesById: ReadonlyMap<string, Shape>;
  /** Open a box's settings, to fix what was found about it. */
  onOpen: (shapeId: string) => void;
  belowTopRow: boolean;
  /** Where the flow's bar stands, to keep under it wherever the two would meet. */
  place: FlowBarPlace | null;
  boardWidth: number;
  phone: boolean;
}

/** How wide the panel is, but on a phone: `w-80`. */
const PANEL_WIDTH = 320;

/**
 * What the load test's check finds wrong with how the system is set up, in
 * plain words: problems that will go wrong as things stand, then warnings of
 * what would the moment anything did. A finding about a box opens its
 * settings.
 */
export function FlowChecks({
  findings,
  shapesById,
  onOpen,
  belowTopRow,
  place,
  boardWidth,
  phone,
}: FlowChecksProps) {
  const t = useT();
  const count = new Intl.NumberFormat(formatLocale(), { maximumFractionDigits: 0 });
  const name = (shapeId: string | null | undefined) =>
    flowShapeName(shapeId ? shapesById.get(shapeId) : undefined, t);

  const words = (finding: SimFinding): string => {
    switch (finding.code) {
      case 'no-traffic':
        return t('flow.check.noTraffic');
      case 'over-capacity':
        return t('flow.check.overCapacity', {
          name: name(finding.shapeId),
          value: count.format(finding.value ?? 0),
          limit: count.format(finding.limit ?? 0),
        });
      case 'single-point-of-failure':
        return t('flow.check.singlePoint', { name: name(finding.shapeId) });
      case 'timeout-too-short':
        return t('flow.check.timeout', {
          name: name(finding.shapeId),
          other: name(finding.otherShapeId),
          value: count.format(finding.value ?? 0),
          limit: count.format(finding.limit ?? 0),
        });
      case 'unread-queue':
        return t('flow.check.unreadQueue', { name: name(finding.shapeId) });
    }
  };

  return (
    <aside
      aria-label={t('flow.checksTitle')}
      data-testid="flow-checks"
      data-flow-controls=""
      className={cn(
        'absolute z-(--zIndex-layerUI) overflow-y-auto rounded-card border border-(--dock-border-color) bg-(--dock-bg-color) p-1.5 text-neutral-950 backdrop-blur-xl backdrop-saturate-150 dark:text-neutral-50',
        phone ? 'right-2 left-2' : 'right-4 w-80',
      )}
      style={flowPanelStyle({ place, boardWidth, panelWidth: PANEL_WIDTH, phone, belowTopRow })}
    >
      <h2 className="px-2 pt-1 pb-1.5 text-xs font-semibold">{t('flow.checksTitle')}</h2>
      {findings.length === 0 ? (
        <p className="px-2 pb-1.5 text-xs text-neutral-500 dark:text-neutral-400">
          {t('flow.checksNone')}
        </p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {findings.map((finding, index) => {
            const Icon = finding.severity === 'problem' ? CircleAlert : TriangleAlert;
            const shapeId = finding.shapeId;
            return (
              <li key={`${finding.code}-${shapeId ?? ''}-${index}`}>
                <button
                  type="button"
                  disabled={!shapeId}
                  onClick={() => shapeId && onOpen(shapeId)}
                  data-testid="flow-check"
                  data-code={finding.code}
                  className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs enabled:cursor-pointer enabled:hover:bg-(--button-hover-bg)"
                >
                  <Icon
                    aria-hidden="true"
                    className={cn(
                      'mt-px size-3.5 shrink-0',
                      finding.severity === 'problem' ? 'text-(--color-danger)' : 'text-amber-500',
                    )}
                  />
                  <span>{words(finding)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
