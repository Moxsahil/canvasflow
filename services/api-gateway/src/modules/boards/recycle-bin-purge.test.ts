import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  BOARD_PURGE_LIMIT,
  accountDeletions,
  boards,
  runBoardPurge,
  type ObjectStore,
} from '@canvasflow/db';
import {
  signUpAndIn,
  startGateway,
  type Gateway,
  type TestAccount,
} from '../../testing/gateway.js';
import { createBoard, createTeam } from '../../testing/seed.js';

/**
 * The nightly erase of the Recycle bin, against the same database the routes
 * write: boards deleted through the real route, then their time moved on.
 * Every run names its boards, so other tests' boards are never touched.
 */

const DAY = 24 * 60 * 60 * 1000;

let gateway: Gateway;
let owner: TestAccount;
let workspaceId: string;

/** A bucket in memory, refusing keys it is told to. */
class MemoryStore implements ObjectStore {
  readonly refuse = new Set<string>();

  constructor(readonly keys = new Set<string>()) {}

  async list(prefix: string) {
    return { keys: [...this.keys].filter((key) => key.startsWith(prefix)) };
  }

  async remove(keys: readonly string[]) {
    const refused: { key: string; reason: string }[] = [];
    for (const key of keys) {
      if (this.refuse.has(key)) refused.push({ key, reason: 'AccessDenied: Access Denied' });
      else this.keys.delete(key);
    }
    return refused;
  }
}

beforeAll(async () => {
  gateway = await startGateway();
});

afterAll(async () => {
  await gateway.close();
});

beforeEach(async () => {
  owner = await signUpAndIn(gateway, 'Owner');
  workspaceId = await createTeam(gateway, owner);
});

const row = async (boardId: string) =>
  (await gateway.db.select().from(boards).where(eq(boards.id, boardId)))[0];

/** A board deleted through the route, its time in the Recycle bin moved by `shift`. */
async function deletedBoard(shiftMs: number): Promise<string> {
  const boardId = await createBoard(owner, workspaceId);
  expect((await owner.client.delete(`/boards/${boardId}`)).status).toBe(200);
  const purgeAfter = (await row(boardId))!.purgeAfter!;
  await gateway.db
    .update(boards)
    .set({ purgeAfter: new Date(purgeAfter.getTime() + shiftMs) })
    .where(eq(boards.id, boardId));
  return boardId;
}

/** Moved past its 30 days. */
const overdue = () => deletedBoard(-31 * DAY);

describe('the nightly erase', () => {
  it('erases a board whose time is up, its pictures first, and leaves the rest', async () => {
    const gone = await overdue();
    const waiting = await deletedBoard(0);
    const live = await createBoard(owner, workspaceId);
    const store = new MemoryStore(
      new Set([`boards/${gone}/a.png`, `boards/${gone}/b.png`, `boards/${waiting}/c.png`]),
    );

    const report = await runBoardPurge({
      db: gateway.db,
      store,
      dryRun: false,
      boardIds: [gone, waiting, live],
    });

    expect(report.purged).toEqual([{ boardId: gone, files: 2 }]);
    expect(report.failed).toEqual([]);
    expect(report.waiting).toBe(0);
    expect(await row(gone)).toBeUndefined();
    expect(await row(waiting)).toBeDefined();
    expect(await row(live)).toBeDefined();
    expect([...store.keys]).toEqual([`boards/${waiting}/c.png`]);

    // Run again: nothing left to do.
    const again = await runBoardPurge({ db: gateway.db, store, dryRun: false, boardIds: [gone] });
    expect(again.purged).toEqual([]);
  });

  it('on a dry run counts what would go, and changes nothing', async () => {
    const gone = await overdue();
    const store = new MemoryStore(new Set([`boards/${gone}/a.png`]));

    const report = await runBoardPurge({ db: gateway.db, store, dryRun: true, boardIds: [gone] });

    expect(report.purged).toEqual([{ boardId: gone, files: 1 }]);
    expect(await row(gone)).toBeDefined();
    expect(store.keys.size).toBe(1);
  });

  it('keeps a board whose picture storage would not delete, and reports it', async () => {
    const stuck = await overdue();
    const store = new MemoryStore(new Set([`boards/${stuck}/a.png`]));
    store.refuse.add(`boards/${stuck}/a.png`);

    const report = await runBoardPurge({
      db: gateway.db,
      store,
      dryRun: false,
      boardIds: [stuck],
    });

    expect(report.purged).toEqual([]);
    expect(report.failed).toHaveLength(1);
    expect(report.failed[0]!.error).toMatch(/refused to delete 1 file/);
    expect(await row(stuck)).toBeDefined();
  });

  it('takes the oldest first, up to its limit, and says how many wait', async () => {
    const first = await deletedBoard(-33 * DAY);
    const second = await deletedBoard(-32 * DAY);
    const third = await overdue();

    const report = await runBoardPurge({
      db: gateway.db,
      store: new MemoryStore(),
      dryRun: false,
      limit: 2,
      boardIds: [first, second, third],
    });

    expect(report.purged.map((board) => board.boardId)).toEqual([first, second]);
    expect(report.waiting).toBe(1);
    expect(await row(third)).toBeDefined();
    expect(BOARD_PURGE_LIMIT).toBe(200);
  });

  it('gives a deleted board with no time its 30 days from when it was deleted', async () => {
    const boardId = await createBoard(owner, workspaceId);
    const deletedAt = new Date('2026-12-24T04:00:00.000Z');
    // What a gateway from before the Recycle bin wrote: deleted, and nothing more.
    await gateway.db.update(boards).set({ deletedAt }).where(eq(boards.id, boardId));

    const dry = await runBoardPurge({
      db: gateway.db,
      store: new MemoryStore(),
      dryRun: true,
      boardIds: [boardId],
    });
    expect(dry.clocked).toBe(1);
    expect((await row(boardId))!.purgeAfter).toBeNull();

    const real = await runBoardPurge({
      db: gateway.db,
      store: new MemoryStore(),
      dryRun: false,
      now: new Date('2026-12-25T00:00:00.000Z'),
      boardIds: [boardId],
    });
    expect(real.clocked).toBe(1);
    expect(real.purged).toEqual([]);
    expect((await row(boardId))!.purgeAfter!.toISOString()).toBe('2027-01-23T04:00:00.000Z');
  });

  it('never touches a board an account deletion still waiting has hidden', async () => {
    const boardId = await createBoard(owner, workspaceId);
    const requestedAt = new Date(Date.now() - 40 * DAY);
    // What asking to delete an account does to the boards it owns.
    await gateway.db.update(boards).set({ deletedAt: requestedAt }).where(eq(boards.id, boardId));
    await gateway.db.insert(accountDeletions).values({
      userId: owner.id,
      requestedAt,
      purgeAfter: new Date(requestedAt.getTime() + 7 * DAY),
    });

    const report = await runBoardPurge({
      db: gateway.db,
      store: new MemoryStore(),
      dryRun: false,
      boardIds: [boardId],
    });

    expect(report.clocked).toBe(0);
    expect(report.purged).toEqual([]);
    expect((await row(boardId))!.purgeAfter).toBeNull();
  });
});
