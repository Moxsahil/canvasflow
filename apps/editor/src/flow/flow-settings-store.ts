import type * as Y from 'yjs';
import {
  COMPONENT_KINDS,
  type ComponentKind,
  type ComponentOverrides,
  type ComponentSettings,
} from '@canvasflow/canvas-engine';

/**
 * What each box is set to be in a load test — its kind, and whichever of its
 * kind's numbers were changed — kept on the board beside its shapes and its
 * comments, so everyone on the board runs the same system.
 *
 * Kept apart from the shapes: nothing about how a box looks changes, a board
 * made before load tests needs nothing done to it, and someone who never runs
 * one never sees any of it.
 */

/** One box's settings, as kept: plain numbers and a kind name, nothing else. */
export type BoxSettings = { readonly kind?: ComponentKind } & Partial<ComponentSettings>;

const NUMBER_FIELDS = [
  'rate',
  'capacity',
  'latencyMs',
  'replicas',
  'timeoutMs',
  'retries',
  'hitRate',
  'queueLimit',
  'errorRate',
] as const satisfies ReadonlyArray<keyof ComponentSettings>;

/**
 * A box's settings read back, keeping only what is one of them and of the
 * right type: the map is written to by every client on the board. Numbers
 * that make no sense for a field are left to `resolveComponent`, which reads
 * them as the kind's own.
 */
export function readBoxSettings(value: unknown): BoxSettings | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;
  const read: Record<string, unknown> = {};
  if (typeof raw.kind === 'string' && (COMPONENT_KINDS as readonly string[]).includes(raw.kind)) {
    read.kind = raw.kind;
  }
  for (const field of NUMBER_FIELDS) {
    if (typeof raw[field] === 'number' && Number.isFinite(raw[field])) read[field] = raw[field];
  }
  return Object.keys(read).length > 0 ? (read as BoxSettings) : null;
}

/**
 * The origin load test settings and scenarios are written under. They are in
 * the board's undo history only so that bringing back an earlier version, which
 * puts them back with the shapes, is undone whole; a change to them on its own
 * is not something Ctrl+Z takes back.
 */
export const FLOW_ORIGIN = 'flow';

/** Make a stored map hold exactly these entries, leaving alone the ones it has. */
export function putBack(map: Y.Map<unknown>, entries: Readonly<Record<string, unknown>>): void {
  for (const key of [...map.keys()]) if (!Object.hasOwn(entries, key)) map.delete(key);
  for (const [key, value] of Object.entries(entries)) {
    if (JSON.stringify(map.get(key)) !== JSON.stringify(value)) map.set(key, value);
  }
}

export class FlowSettingsStore {
  private readonly boxes: Y.Map<unknown>;
  private settings: ComponentOverrides = new Map();
  private readonly listeners = new Set<() => void>();

  constructor(
    yDoc: Y.Doc,
    /** Whether this person may change the board. */
    private readonly canEdit: () => boolean,
  ) {
    this.boxes = yDoc.getMap<unknown>('flowSettings');
    this.settings = this.readAll();
    // Read once a change, however many are listening, so all of them see the
    // same settings.
    this.boxes.observe(() => {
      this.settings = this.readAll();
      for (const listener of this.listeners) listener();
    });
  }

  private readAll(): ComponentOverrides {
    const all = new Map<string, BoxSettings>();
    this.boxes.forEach((value, shapeId) => {
      const read = readBoxSettings(value);
      if (read) all.set(shapeId, read);
    });
    return all;
  }

  /** Every box's settings, by its shape's id: the same map until something changes. */
  get = (): ComponentOverrides => this.settings;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** What a board edit may change in passing, and so has to be undone with it. */
  get undoScope(): Y.Map<unknown> {
    return this.boxes;
  }

  /** Every box's settings as an earlier version kept them, inside the edit that restores it. */
  restore(kept: Readonly<Record<string, unknown>>): void {
    if (this.canEdit()) putBack(this.boxes, kept);
  }

  private write(edit: () => void): void {
    this.boxes.doc?.transact(edit, FLOW_ORIGIN);
  }

  /** Change some of a box's settings, keeping the rest as they were. */
  set(shapeId: string, change: BoxSettings): void {
    if (!this.canEdit()) return;
    const before = readBoxSettings(this.boxes.get(shapeId)) ?? {};
    const next = readBoxSettings({ ...before, ...change });
    if (next) this.write(() => this.boxes.set(shapeId, next));
  }

  /** Put a box back to what its kind does, guessed from its words again. */
  reset(shapeId: string): void {
    if (!this.canEdit() || !this.boxes.has(shapeId)) return;
    this.write(() => this.boxes.delete(shapeId));
  }
}
