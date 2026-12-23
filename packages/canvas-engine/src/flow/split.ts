import type { FlowPath } from './path.js';
import { pointAlongFlowPath } from './path.js';
import type { FlowWave, WaveHop } from './wave.js';

/**
 * Packets that part where their arrows part.
 *
 * A request that goes out to two places is drawn as two arrows from the same
 * spot, running together before they turn their separate ways — there is no
 * other way to draw one line that forks. Moved each at its own arrow's pace,
 * the two packets would pull apart on the stretch the arrows share and read
 * as two requests. So packets setting off from one shape on one step travel
 * together, at one pace, for as long as their arrows run together, and each
 * then takes the rest of its own arrow in the time that is left: one packet
 * up to the fork, and one down each branch after it.
 */

/** How far apart two arrows may be, in world units, and still be running together. */
const TOGETHER = 1.5;
/** How often two arrows are compared along their length, in world units. */
const SAMPLE = 2;

/** How a hop's packet is paced along its path. */
export interface HopPace {
  /** The length of the hop's path. */
  readonly length: number;
  /** How far from its start the hop runs together with another leaving with it. */
  readonly shared: number;
  /** The distance covered per step while it runs together: the same for all that set off together. */
  readonly speed: number;
}

/** The path the other way round, for a hop back along a two-headed arrow. */
export function reversedFlowPath(path: FlowPath): FlowPath {
  const points = [...path.points].reverse();
  const distances = [...path.distances].reverse().map((d) => path.length - d);
  return { points, distances, length: path.length };
}

/** How far from their starts two paths run together, within `TOGETHER` of each other. */
export function sharedLength(a: FlowPath, b: FlowPath): number {
  const limit = Math.min(a.length, b.length);
  if (limit === 0) return 0;
  let shared = 0;
  for (let along = 0; ; along = Math.min(limit, along + SAMPLE)) {
    const [ax, ay] = pointAlongFlowPath(a, along / a.length);
    const [bx, by] = pointAlongFlowPath(b, along / b.length);
    if (Math.hypot(ax - bx, ay - by) > TOGETHER) return shared;
    shared = along;
    if (along === limit) return shared;
  }
}

/**
 * The pace of every hop on the route: hops setting off from the same end on
 * the same step share a speed — enough for the longest of them to land on
 * time — and each knows how far it runs together with another of them.
 * `pathOf` gives a hop's path from where it leaves, reversed for a hop back.
 */
export function hopPaces(
  wave: FlowWave,
  pathOf: (hop: WaveHop) => FlowPath | undefined,
): Map<string, HopPace> {
  const groups = new Map<string, Array<{ hop: WaveHop; path: FlowPath }>>();
  for (const hop of wave.hops) {
    if (hop.stage < 0) continue;
    const path = pathOf(hop);
    if (!path) continue;
    const key = `${hop.stage}\u0000${hop.from}`;
    const group = groups.get(key);
    if (group) group.push({ hop, path });
    else groups.set(key, [{ hop, path }]);
  }

  const paces = new Map<string, HopPace>();
  for (const group of groups.values()) {
    const speed = Math.max(...group.map(({ path }) => path.length));
    for (const { hop, path } of group) {
      let shared = 0;
      for (const other of group) {
        if (other.hop !== hop) shared = Math.max(shared, sharedLength(path, other.path));
      }
      paces.set(hop.id, { length: path.length, shared, speed });
    }
  }
  return paces;
}

/**
 * How far along its path a hop's packet is, `progress` of the way through its
 * step: at the shared speed while it runs together with another, then over the
 * rest of its own path in the time left, so every packet still lands on time.
 */
export function pacedDistance(pace: HopPace, progress: number): number {
  const { length, shared, speed } = pace;
  if (shared <= 0 || speed <= 0) return progress * length;
  const apart = shared / speed;
  if (progress <= apart) return progress * speed;
  // The arrows are one all the way: nothing left to part over.
  if (apart >= 1) return Math.min(progress * speed, length);
  return shared + ((length - shared) * (progress - apart)) / (1 - apart);
}
