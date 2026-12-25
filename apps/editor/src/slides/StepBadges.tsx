import type { Camera } from '../machine/tool-machine.types';

/** One shape's step, and the board point its badge stands at. */
export interface StepBadge {
  readonly id: string;
  readonly rank: number;
  readonly x: number;
  readonly y: number;
}

/**
 * While the Animations tab is open: each shape that comes onto its slide in
 * steps wears its step number at its top-left corner, so the order can be
 * read off the board as well as off the list.
 */
export function StepBadges({ badges, camera }: { badges: readonly StepBadge[]; camera: Camera }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-(--zIndex-layerUI)">
      {badges.map((badge) => (
        <span
          key={badge.id}
          data-testid="step-badge"
          className="absolute grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-(--color-primary) text-[10px] font-semibold text-white tabular-nums shadow-sm"
          style={{
            left: (badge.x - camera.x) * camera.zoom,
            top: (badge.y - camera.y) * camera.zoom,
          }}
        >
          {badge.rank}
        </span>
      ))}
    </div>
  );
}
