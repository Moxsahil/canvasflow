import * as Y from 'yjs';
import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';
import { layerOrderAfter, shapesMovedInLayers, type LayerMove } from '../shapes/layer-order.js';
import { lockedShapeIds, type LockFacts } from '../shapes/lock.js';
import type { ArrowShape, Shape } from '../shapes/shape.js';
import { layoutMindMaps } from '../mindmap/layout.js';
import { shapeToYMap, yMapToShape } from './yjs-shape.js';

const UNDO_CAPTURE_TIMEOUT_MS = 1000;

/** The origin bindings are fixed under: synced like any edit, but not one to undo. */
const PIN_ORIGIN = 'binding-pin';
/** The origin a shape learns about itself under — a link card its page — likewise. */
const SETTLE_ORIGIN = 'settle';

/**
 * Layer keys in drawing order: by character code, the order the keys are
 * generated in.
 *
 * Not `localeCompare`, which reads them as words and puts `aa` before `aA` —
 * so past the thirty-sixth shape on a board, a new shape took a key the
 * comparison already thought was below the top, was drawn under shapes made
 * before it, and every shape after it was given that same key.
 */
function compareZIndex(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export interface ShapeUpdate {
  readonly id: string;
  readonly patch: Partial<Shape>;
}

const NO_IDS: ReadonlySet<string> = new Set();

/** The fields lock is worked out from, read straight off a stored shape. */
function lockFactsOf(yMap: Y.Map<unknown>): LockFacts {
  const bindingTarget = (value: unknown) => {
    const shapeId = (value as { shapeId?: unknown } | null | undefined)?.shapeId;
    return typeof shapeId === 'string' ? { shapeId } : null;
  };
  const frameId = yMap.get('frameId');
  return {
    id: yMap.get('id') as string,
    kind: yMap.get('kind') as string,
    locked: yMap.get('locked') === true,
    frameId: typeof frameId === 'string' ? frameId : null,
    startBinding: bindingTarget(yMap.get('startBinding')),
    endBinding: bindingTarget(yMap.get('endBinding')),
  };
}

/**
 * A patch that does nothing but lock, unlock, hide or show the shape — the
 * changes a locked shape takes. They say how the shape is held and whether it
 * is drawn, and leave the shape itself exactly as it was.
 */
function onlySetsLockOrVisibility(patch: Partial<Shape>): boolean {
  const keys = Object.keys(patch);
  return keys.length > 0 && keys.every((key) => key === 'locked' || key === 'hidden');
}

/**
 * The canonical document API for CanvasFlow boards.
 *
 * Wraps a Y.Doc containing a single Y.Array<Y.Map> called 'shapes'.
 * All shape mutations go through methods on this class so we can:
 *   - Enforce fractional indexing consistency
 *   - Emit change notifications for React
 *   - Provide undo/redo via Y.UndoManager
 *   - Centralize the Y.Doc <-> Shape[] conversion
 */
export class BoardDocument {
  readonly yDoc: Y.Doc;
  private readonly yShapes: Y.Array<Y.Map<unknown>>;
  private readonly undoManager: Y.UndoManager;
  private listeners = new Set<() => void>();
  private undoListeners = new Set<() => void>();
  private userId: string | null = null;
  private readOnly = false;

  constructor(doc?: Y.Doc, userId?: string | null) {
    this.yDoc = doc ?? new Y.Doc();
    this.yShapes = this.yDoc.getArray<Y.Map<unknown>>('shapes');
    this.userId = userId ?? null;

    this.undoManager = new Y.UndoManager(this.yShapes, {
      captureTimeout: UNDO_CAPTURE_TIMEOUT_MS,
      trackedOrigins: new Set([null, undefined, 'local']),
    });

    // Notify listeners on any deep change to the shapes array
    this.yShapes.observeDeep(() => {
      for (const listener of this.listeners) listener();
    });

    // Notify undo listeners when undo/redo state changes
    const notifyUndo = () => {
      for (const listener of this.undoListeners) listener();
    };
    this.undoManager.on('stack-item-added', notifyUndo);
    this.undoManager.on('stack-item-popped', notifyUndo);
    this.undoManager.on('stack-cleared', notifyUndo);
  }

  /**
   * Refuse locally-originated edits.
   *
   * Set for viewers, whose connection the sync-server marks read-only. Without
   * a guard here a viewer's drawing would apply to their local Y.Doc, be
   * rejected by the server, and stay — leaving them looking at shapes nobody
   * else can see and no way to reconcile.
   *
   * Deliberately at the document boundary rather than in the UI: every write
   * path — drag, paste, delete, nudge, undo, text commit — funnels through
   * these methods, so this is the one place that cannot be routed around.
   * Disabling toolbar buttons is presentation; this is the rule.
   *
   * Remote updates are unaffected: `applyUpdate` is inbound state, not a local
   * edit, and a viewer must still receive everyone else's work.
   */
  setReadOnly(readOnly: boolean): void {
    this.readOnly = readOnly;
  }

  isReadOnly(): boolean {
    return this.readOnly;
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onUndoChange(listener: () => void): () => void {
    this.undoListeners.add(listener);
    return () => this.undoListeners.delete(listener);
  }

  canUndo(): boolean {
    return this.undoManager.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.undoManager.redoStack.length > 0;
  }

  undo(): void {
    if (this.readOnly) return;
    this.undoManager.undo();
  }

  redo(): void {
    if (this.readOnly) return;
    this.undoManager.redo();
  }

  /**
   * An opaque handle to the edit that the next undo would revert (and, for
   * `peekRedoItem`, the next redo).
   *
   * These exist so a caller can pair state of its own with one specific edit —
   * the editor uses them to put the camera back when an opened file is undone,
   * since that action moved the viewport as well as the document. Identity is
   * the whole point: a handle only ever matches the edit it came from, so a
   * later edit can't be mistaken for it.
   */
  peekUndoItem(): object | null {
    return this.undoManager.undoStack[this.undoManager.undoStack.length - 1] ?? null;
  }

  peekRedoItem(): object | null {
    return this.undoManager.redoStack[this.undoManager.redoStack.length - 1] ?? null;
  }

  setUserId(userId: string | null): void {
    this.userId = userId;
  }

  private setAttribution(yMap: Y.Map<unknown>): void {
    if (this.userId === null) return;
    yMap.set('lastEditedBy', this.userId);
    yMap.set('lastEditedAt', Date.now());
  }

  breakUndoGroup(): void {
    this.undoManager.stopCapturing();
  }

  /**
   * Bring another part of the document under this undo history: its edits
   * made inside a board edit are undone with it.
   *
   * Only those. A part that writes under an origin of its own — the comments
   * do — keeps its own edits out of undo, as before; what is tracked is what a
   * board edit does to it in passing, such as a flip moving the pins on the
   * shapes it reflects.
   */
  trackInUndo(type: Parameters<Y.UndoManager['addToScope']>[0]): void {
    this.undoManager.addToScope(type);
  }

  /**
   * The shapes locked right now, by their own flag, a locked frame around them
   * or a locked shape they are attached to. See `lockedShapeIds`.
   *
   * Read from the stored fields rather than by rebuilding every shape: this
   * runs on every write, and on a board with nothing locked it is one pass
   * that finds no flag.
   */
  lockedIds(): ReadonlySet<string> {
    let anyLocked = false;
    for (const yMap of this.yShapes) {
      if (yMap.get('locked') === true) {
        anyLocked = true;
        break;
      }
    }
    if (!anyLocked) return NO_IDS;
    return lockedShapeIds(Array.from(this.yShapes, lockFactsOf));
  }

  /** Several edits as one: one sync update to everyone else, and one undo step. */
  batch(edit: () => void): void {
    if (this.readOnly) return;
    this.yDoc.transact(edit, 'local');
  }

  getShapes(): Shape[] {
    const shapes: Shape[] = [];
    for (let i = 0; i < this.yShapes.length; i++) {
      const yMap = this.yShapes.get(i);
      const shape = yMapToShape(yMap);
      if (shape) shapes.push(shape);
    }
    // Stable, so shapes sharing a key — boards still carry them from before
    // keys were compared by character code — keep the order they were added
    // in, which every client agrees on.
    shapes.sort((a, b) => {
      const az = (a as Shape & { zIndex?: string }).zIndex ?? '';
      const bz = (b as Shape & { zIndex?: string }).zIndex ?? '';
      return compareZIndex(az, bz);
    });
    // A mind map's branches are where its layout puts them, not where they
    // were last written — see `TopicShape`. Placed here, on the one read every
    // part of the editor goes through, so nothing downstream sees a branch
    // anywhere else.
    return layoutMindMaps(shapes);
  }

  /**
   * Get all zIndex strings currently in use, sorted ascending.
   * Used by layer-order methods to find neighbors.
   */
  private getSortedZIndexes(): Array<{ id: string; zIndex: string; yMap: Y.Map<unknown> }> {
    const items: Array<{ id: string; zIndex: string; yMap: Y.Map<unknown> }> = [];
    for (let i = 0; i < this.yShapes.length; i++) {
      const yMap = this.yShapes.get(i);
      const id = yMap.get('id') as string;
      const z = yMap.get('zIndex');
      if (typeof z === 'string') {
        items.push({ id, zIndex: z, yMap });
      }
    }
    return items.sort((a, b) => compareZIndex(a.zIndex, b.zIndex));
  }

  /**
   * The shapes in layer order, with no two sharing a key. Inside a transaction.
   *
   * There is no key between two equal keys, so a step forward or back through
   * shapes that share one — as boards written before keys were compared by
   * character code do — first gives each of them a key of its own, in the
   * order they are drawn in and below the next key up. Only those shapes are
   * rewritten, and only once.
   */
  private getDistinctZIndexes(): Array<{ id: string; zIndex: string; yMap: Y.Map<unknown> }> {
    const sorted = this.getSortedZIndexes();
    let i = 1;
    while (i < sorted.length) {
      const below = sorted[i - 1]!.zIndex;
      if (sorted[i]!.zIndex !== below) {
        i++;
        continue;
      }
      let end = i;
      while (end < sorted.length && sorted[end]!.zIndex === below) end++;
      const keys = generateNKeysBetween(below, sorted[end]?.zIndex ?? null, end - i);
      for (let j = i; j < end; j++) {
        const zIndex = keys[j - i]!;
        sorted[j]!.yMap.set('zIndex', zIndex);
        sorted[j] = { ...sorted[j]!, zIndex };
      }
      i = end;
    }
    return sorted;
  }

  private getMaxZIndex(): string | null {
    const sorted = this.getSortedZIndexes();
    return sorted.length > 0 ? sorted[sorted.length - 1]!.zIndex : null;
  }

  addShape(shape: Shape): void {
    if (this.readOnly) return;
    this.yDoc.transact(() => {
      const currentMax = this.getMaxZIndex();
      const newZIndex = generateKeyBetween(currentMax, null);
      const shapeWithZ = { ...shape, zIndex: newZIndex } as Shape & { zIndex: string };
      const yMap = shapeToYMap(shapeWithZ);
      this.setAttribution(yMap);
      this.yShapes.push([yMap]);
    }, 'local');
  }

  /**
   * Add a shape just above or just below one already on the board, rather
   * than on top of everything — where a bucket fill goes, under the outlines
   * that bound it. On top, as `addShape` puts it, when that shape is gone.
   */
  addShapeBeside(
    shape: Shape,
    beside: { readonly placement: 'above' | 'below'; readonly shapeId: string },
  ): void {
    if (this.readOnly) return;
    this.yDoc.transact(() => {
      const sorted = this.getDistinctZIndexes();
      const index = sorted.findIndex((s) => s.id === beside.shapeId);
      const zIndex =
        index === -1
          ? generateKeyBetween(sorted[sorted.length - 1]?.zIndex ?? null, null)
          : beside.placement === 'above'
            ? generateKeyBetween(sorted[index]!.zIndex, sorted[index + 1]?.zIndex ?? null)
            : generateKeyBetween(sorted[index - 1]?.zIndex ?? null, sorted[index]!.zIndex);
      const yMap = shapeToYMap({ ...shape, zIndex } as Shape & { zIndex: string });
      this.setAttribution(yMap);
      this.yShapes.push([yMap]);
    }, 'local');
  }

  /**
   * Swap the board's entire contents — the file-open path.
   *
   * One transact, so it lands as a single undo step and a single sync update:
   * a collaborator sees the board change once, rather than watching the old
   * shapes vanish one by one and the new ones arrive after. zIndexes are
   * regenerated in array order, so the file's stacking order is what shows.
   */
  replaceShapes(shapes: readonly Shape[]): void {
    if (this.readOnly) return;
    this.yDoc.transact(() => {
      if (this.yShapes.length > 0) {
        this.yShapes.delete(0, this.yShapes.length);
      }
      let zIndex: string | null = null;
      for (const shape of shapes) {
        zIndex = generateKeyBetween(zIndex, null);
        const yMap = shapeToYMap({ ...shape, zIndex } as Shape & { zIndex: string });
        this.setAttribution(yMap);
        this.yShapes.push([yMap]);
      }
    }, 'local');
  }

  /**
   * Put the board back to shapes it held before, as the document stored them:
   * the way an earlier version comes back.
   *
   * Written as they are, unlike an opened file's: their own stacking keys and
   * whoever last edited each, and any field this client does not know. One
   * transact, like `replaceShapes`, so it is one undo step and everyone sees
   * the board change once. Locked shapes come and go with the rest.
   */
  restoreShapes(stored: ReadonlyArray<Readonly<Record<string, unknown>>>): void {
    if (this.readOnly) return;
    this.yDoc.transact(() => {
      if (this.yShapes.length > 0) this.yShapes.delete(0, this.yShapes.length);
      this.yShapes.push(stored.map((fields) => new Y.Map(Object.entries(fields))));
    }, 'local');
  }

  /**
   * Fix arrows' bindings in place — see `withPinnedBindings` — without it
   * counting as an edit.
   *
   * Nothing on the board moves, so there is nothing to undo: written under an
   * origin of its own, it stays out of the undo history, and an undo cannot
   * put back a binding that re-aims. Nobody's name goes on the arrows either,
   * since nobody edited them. Locked arrows take it too, for the same reason.
   */
  pinArrowBindings(
    pins: ReadonlyArray<Pick<ArrowShape, 'id' | 'startBinding' | 'endBinding'>>,
  ): void {
    if (this.readOnly || pins.length === 0) return;
    const byId = new Map(pins.map((pin) => [pin.id, pin]));
    this.yDoc.transact(() => {
      for (const yMap of this.yShapes) {
        const pin = byId.get(yMap.get('id') as string);
        if (!pin) continue;
        if (pin.startBinding) yMap.set('startBinding', pin.startBinding);
        if (pin.endBinding) yMap.set('endBinding', pin.endBinding);
      }
    }, PIN_ORIGIN);
  }

  /**
   * Write what a shape has learned about itself — a link card, the page it was
   * waiting on — without it counting as an edit.
   *
   * Under an origin of its own, as `pinArrowBindings` is: nobody chose this
   * change, so an undo should take back the card, not leave it empty. Nobody's
   * name goes on it either. A shape that is gone by the time the answer lands
   * is left gone.
   */
  settleShape(id: string, patch: Partial<Shape>): void {
    if (this.readOnly) return;
    this.yDoc.transact(() => {
      for (const yMap of this.yShapes) {
        if (yMap.get('id') !== id) continue;
        for (const [key, value] of Object.entries(patch)) {
          if (key === 'id' || key === 'kind') continue;
          yMap.set(key, value);
        }
        return;
      }
    }, SETTLE_ORIGIN);
  }

  /**
   * Change one shape. A locked one takes nothing but being unlocked, locked,
   * hidden or shown, unless the caller vouches for the change with
   * `allowLocked` — an arrow following
   * the shape it is attached to, say, which is the shape moving rather than
   * the arrow being edited.
   */
  updateShape(id: string, patch: Partial<Shape>, options?: { allowLocked?: boolean }): void {
    if (this.readOnly) return;
    if (!options?.allowLocked && !onlySetsLockOrVisibility(patch) && this.lockedIds().has(id))
      return;
    this.yDoc.transact(() => {
      for (let i = 0; i < this.yShapes.length; i++) {
        const yMap = this.yShapes.get(i);
        if (yMap.get('id') === id) {
          for (const [key, value] of Object.entries(patch)) {
            if (key === 'id' || key === 'kind') continue;
            yMap.set(key, value);
          }
          this.setAttribution(yMap);
          return;
        }
      }
    }, 'local');
  }

  /**
   * Apply geometry and ordered layer raises in one transaction and board pass.
   *
   * Locked shapes are left out, as `updateShape` leaves them, except for a
   * change that only sets the lock or the visibility, and for the ids named
   * in `allowLocked`.
   */
  updateShapes(
    updates: readonly ShapeUpdate[],
    options?: {
      readonly bringToFront?: readonly string[];
      /**
       * Locked shapes this write may move anyway, because something else is
       * carrying them: members of a frame being dragged, arrows following
       * the shapes they are attached to.
       */
      readonly allowLocked?: ReadonlySet<string>;
    },
  ): void {
    const raiseIds = options?.bringToFront ?? [];
    if (this.readOnly || (updates.length === 0 && raiseIds.length === 0)) return;
    const locked = this.lockedIds();
    const allowed = options?.allowLocked ?? NO_IDS;
    const writable = (id: string) => !locked.has(id) || allowed.has(id);
    const patches = new Map(
      updates
        .filter(({ id, patch }) => writable(id) || onlySetsLockOrVisibility(patch))
        .map(({ id, patch }) => [id, patch]),
    );
    const toRaise = new Map<string, Y.Map<unknown> | null>();
    // A frame may occur once directly and again with its parent. Keeping the
    // last occurrence leaves its descendants above it in the requested order.
    for (const id of raiseIds) {
      if (!writable(id)) continue;
      toRaise.delete(id);
      toRaise.set(id, null);
    }

    this.yDoc.transact(() => {
      const changed = new Set<Y.Map<unknown>>();
      let maxZIndex: string | null = null;
      for (const yMap of this.yShapes) {
        const id = yMap.get('id') as string;
        const patch = patches.get(id);
        if (patch) {
          for (const [key, value] of Object.entries(patch)) {
            if (key === 'id' || key === 'kind' || Object.is(yMap.get(key), value)) continue;
            yMap.set(key, value);
            changed.add(yMap);
          }
        }
        if (toRaise.size > 0) {
          if (toRaise.has(id)) toRaise.set(id, yMap);
          const zIndex = yMap.get('zIndex');
          if (
            typeof zIndex === 'string' &&
            (maxZIndex === null || compareZIndex(zIndex, maxZIndex) > 0)
          ) {
            maxZIndex = zIndex;
          }
        }
      }
      for (const yMap of toRaise.values()) {
        if (!yMap) continue;
        maxZIndex = generateKeyBetween(maxZIndex, null);
        yMap.set('zIndex', maxZIndex);
        changed.add(yMap);
      }
      for (const yMap of changed) this.setAttribution(yMap);
    }, 'local');
  }

  /**
   * Put a new version of a shape in the place of the one with its id — the
   * same layer, the same place on the board — when what changes is its kind,
   * which `updateShape` never writes: a box turned into a cloud.
   *
   * The shape is written whole rather than patched, so nothing of the old
   * kind is left on it. Refused for a locked shape, as any edit is, and for
   * one that is no longer on the board.
   */
  replaceShape(shape: Shape): void {
    if (this.readOnly || this.lockedIds().has(shape.id)) return;
    this.yDoc.transact(() => {
      for (let i = 0; i < this.yShapes.length; i++) {
        const old = this.yShapes.get(i);
        if (old.get('id') !== shape.id) continue;
        const zIndex = old.get('zIndex');
        const { zIndex: _stale, ...rest } = shape as Shape & { zIndex?: string };
        const yMap = shapeToYMap(
          (typeof zIndex === 'string' ? { ...rest, zIndex } : rest) as Shape,
        );
        this.setAttribution(yMap);
        this.yShapes.delete(i, 1);
        this.yShapes.insert(i, [yMap]);
        return;
      }
    }, 'local');
  }

  /** Locked shapes are not deleted: a lock is there to keep the shape. */
  deleteShapes(ids: readonly string[]): void {
    if (this.readOnly) return;
    const locked = this.lockedIds();
    const idSet = new Set(ids.filter((id) => !locked.has(id)));
    this.yDoc.transact(() => {
      for (let i = this.yShapes.length - 1; i >= 0; i--) {
        const yMap = this.yShapes.get(i);
        if (idSet.has(yMap.get('id') as string)) {
          this.yShapes.delete(i, 1);
        }
      }
    }, 'local');
  }

  bringToFront(id: string): void {
    if (this.readOnly) return;
    this.yDoc.transact(() => {
      const currentMax = this.getMaxZIndex();
      const newZIndex = generateKeyBetween(currentMax, null);
      this.updateShape(id, { zIndex: newZIndex } as unknown as Partial<Shape>);
    }, 'local');
  }

  /**
   * Send shapes to the front or back of the board, or one step forward or
   * backward, as one undo step. See `layerOrderAfter` for where that puts
   * them.
   *
   * Only the shapes that move are given new keys. Locked ones are left where
   * they are, unless they stand in a frame that is being moved.
   */
  arrangeShapes(ids: readonly string[], move: LayerMove): void {
    if (this.readOnly) return;
    const locked = this.lockedIds();
    const shapes = this.getShapes();
    const moving = shapesMovedInLayers(
      shapes,
      ids.filter((id) => !locked.has(id)),
    );
    const order = layerOrderAfter(shapes, moving, move);
    if (!order) return;

    this.yDoc.transact(() => {
      const stored = new Map(this.getDistinctZIndexes().map((item) => [item.id, item]));
      let below: string | null = null;
      for (let i = 0; i < order.length; i++) {
        if (!moving.has(order[i]!)) {
          below = stored.get(order[i]!)?.zIndex ?? below;
          continue;
        }
        let end = i;
        while (end < order.length && moving.has(order[end]!)) end++;
        const above = end < order.length ? (stored.get(order[end]!)?.zIndex ?? null) : null;
        const keys = generateNKeysBetween(below, above, end - i);
        for (; i < end; i++) {
          const yMap = stored.get(order[i]!)?.yMap;
          if (!yMap) continue;
          yMap.set('zIndex', keys[keys.length - (end - i)]!);
          this.setAttribution(yMap);
        }
        i--;
      }
    }, 'local');
  }

  /**
   * Batch-nudge multiple shapes by a delta.
   * Wrapped in a single transact so it's one undo step.
   */
  nudgeShapes(ids: readonly string[], dx: number, dy: number): void {
    if (this.readOnly) return;
    if (ids.length === 0 || (dx === 0 && dy === 0)) return;
    const locked = this.lockedIds();
    const idSet = new Set(ids.filter((id) => !locked.has(id)));
    this.yDoc.transact(() => {
      for (let i = 0; i < this.yShapes.length; i++) {
        const yMap = this.yShapes.get(i);
        const id = yMap.get('id') as string;
        if (!idSet.has(id)) continue;
        const x = yMap.get('x') as number;
        const y = yMap.get('y') as number;
        yMap.set('x', x + dx);
        yMap.set('y', y + dy);
        this.setAttribution(yMap);
      }
    }, 'local');
    this.breakUndoGroup();
  }

  /**
   * Duplicate a set of shapes with a positional offset. Returns the new
   * shape IDs so the caller can select them.
   *
   * All duplicates share one transact = one undo step.
   *
   * A copied note is signed by `noteAuthor`, whoever is making the copy, and
   * by nobody when that is nobody — never by whoever signed the original.
   */
  duplicateShapes(
    ids: readonly string[],
    offset: { dx: number; dy: number },
    genId: () => string,
    noteAuthor?: string,
  ): string[] {
    if (this.readOnly) return [];
    const idSet = new Set(ids);
    const originals: Array<{ yMap: Y.Map<unknown>; newId: string }> = [];

    // First pass: collect the originals + generate new IDs
    for (let i = 0; i < this.yShapes.length; i++) {
      const yMap = this.yShapes.get(i);
      if (idSet.has(yMap.get('id') as string)) {
        originals.push({ yMap, newId: genId() });
      }
    }

    if (originals.length === 0) return [];

    // Old id to new id, so a reference between two shapes copied together
    // points at the copy rather than back at the original.
    const remapped = new Map(originals.map((o) => [o.yMap.get('id') as string, o.newId]));
    const locked = this.lockedIds();

    this.yDoc.transact(() => {
      let currentMax = this.getMaxZIndex();
      for (const { yMap, newId } of originals) {
        // Clone every property from the original Y.Map into a new one
        const clone = new Y.Map<unknown>();
        yMap.forEach((value, key) => {
          if (key === 'id') return; // will set new id below
          if (key === 'x') {
            clone.set('x', (value as number) + offset.dx);
          } else if (key === 'y') {
            clone.set('y', (value as number) + offset.dy);
          } else if (key === 'frameId') {
            // A member copied alongside its frame joins the copy. One copied
            // without its frame stays in the original — which is the frame it
            // is still standing in, since the copy lands offset from it —
            // unless that frame is locked, which would lock the copy with it.
            const copiedFrame = remapped.get(value as string);
            if (copiedFrame) clone.set('frameId', copiedFrame);
            else if (!locked.has(value as string)) clone.set('frameId', value);
          } else if (key === 'parentId' && typeof value === 'string') {
            // A topic copied with the topic it branches from hangs off the
            // copy. One copied without it joins the same map beside the
            // original, which is where a copy of one branch belongs.
            clone.set('parentId', remapped.get(value) ?? value);
          } else if (key === 'locked') {
            // A copy is something to work on. One that came out locked could
            // not even be moved off the original it was copied from.
          } else if (key === 'author') {
            // Signed afresh below, by whoever is copying.
          } else {
            clone.set(key, value);
          }
        });
        clone.set('id', newId);
        // Asked of the original: a map not yet on the document reads as empty.
        if (noteAuthor && yMap.get('kind') === 'note') clone.set('author', noteAuthor);

        // Give the clone a fresh zIndex above current max
        const newZIndex = generateKeyBetween(currentMax, null);
        clone.set('zIndex', newZIndex);
        currentMax = newZIndex;
        this.setAttribution(clone);

        this.yShapes.push([clone]);
      }
    }, 'local');

    return originals.map((o) => o.newId);
  }

  applyUpdate(update: Uint8Array): void {
    Y.applyUpdate(this.yDoc, update);
  }

  encodeState(): Uint8Array {
    return Y.encodeStateAsUpdate(this.yDoc);
  }

  destroy(): void {
    this.listeners.clear();
    this.undoListeners.clear();
    this.undoManager.destroy();
    this.yDoc.destroy();
  }
}
