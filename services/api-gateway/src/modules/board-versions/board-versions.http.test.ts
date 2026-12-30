import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  BOARD_VERSION_PAGE,
  boards,
  boardVersions,
  recordBoardVersion,
  users,
  workspaces,
} from '@canvasflow/db';
import type { BoardVersionDrawing, BoardVersionPage, WorkspacePlan } from '@canvasflow/types';
import {
  signUpAndIn,
  startGateway,
  type Gateway,
  type TestAccount,
} from '../../testing/gateway.js';
import { SyncInternalService } from '../../infra/sync/sync-internal.service.js';
import { addMember, createBoard, createTeam, shareBoard } from '../../testing/seed.js';

/**
 * Reading a board's history through the real routes: who may, how far back
 * the plan reaches, and what a version holds.
 */

const DAY = 24 * 60 * 60 * 1000;

let gateway: Gateway;
let owner: TestAccount;
let workspaceId: string;
let boardId: string;

beforeAll(async () => {
  gateway = await startGateway();
});

afterAll(async () => {
  await gateway.close();
});

beforeEach(async () => {
  owner = await signUpAndIn(gateway, 'Owner');
  workspaceId = await createTeam(gateway, owner);
  boardId = await createBoard(owner, workspaceId);
});

const drawing = (name: string) => JSON.stringify({ format: 1, shapes: [{ id: name }] });

/** Versions drawn this many days ago, oldest first, each named by its age. */
async function drawn(ages: number[], author = owner, on = boardId) {
  for (const age of ages) {
    await recordBoardVersion(gateway.db, {
      boardId: on,
      authorId: author.id,
      drawing: drawing(`day-${age}`),
      at: new Date(Date.now() - age * DAY),
    });
  }
}
const setPlan = (plan: WorkspacePlan) =>
  gateway.db.update(workspaces).set({ plan }).where(eq(workspaces.id, workspaceId));

const list = (account: TestAccount, query = '', on = boardId) =>
  account.client.get<{ data: BoardVersionPage }>(`/boards/${on}/versions${query}`);
const open = (account: TestAccount, versionId: string, on = boardId) =>
  account.client.get<{ data: BoardVersionDrawing }>(`/boards/${on}/versions/${versionId}`);

const agesListed = async () => {
  const reply = await list(owner);
  expect(reply.status).toBe(200);
  return reply.body.data.versions.map((version) =>
    Math.round((Date.now() - Date.parse(version.savedAt)) / DAY),
  );
};
const idOf = async (age: number) => {
  const rows = await gateway.db
    .select()
    .from(boardVersions)
    .where(eq(boardVersions.boardId, boardId));
  return rows.find((row) => Math.round((Date.now() - row.createdAt.getTime()) / DAY) === age)!.id;
};

describe('the list', () => {
  it('is newest first, says who drew each, and never carries the drawings', async () => {
    const member = await signUpAndIn(gateway, 'Member');
    await addMember(gateway, workspaceId, member);
    await drawn([2]);
    await drawn([1], member);

    const reply = await list(member);
    expect(reply.status).toBe(200);
    expect(reply.body.data).toMatchObject({ plan: 'free', historyDays: 7, nextBefore: null });
    expect(reply.body.data.versions.map((version) => version.author)).toEqual([
      { id: member.id, name: 'Member' },
      { id: owner.id, name: 'Owner' },
    ]);
    expect(Object.keys(reply.body.data.versions[0]!).sort()).toEqual([
      'author',
      'id',
      'label',
      'savedAt',
    ]);
  });

  it('is empty for a board with no history', async () => {
    expect((await list(owner)).body.data.versions).toEqual([]);
  });

  it('goes as far back as the plan, counting from when a version was replaced', async () => {
    await drawn([200, 100, 50, 10, 3]);
    expect(await agesListed()).toEqual([3, 10]);
    await setPlan('pro');
    expect(await agesListed()).toEqual([3, 10, 50, 100]);
    await setPlan('team');
    expect(await agesListed()).toEqual([3, 10, 50, 100, 200]);
  });

  it('comes in pages that neither repeat nor skip', async () => {
    const start = Date.now() - DAY;
    await gateway.db.insert(boardVersions).values(
      Array.from({ length: BOARD_VERSION_PAGE + 5 }, (_, i) => ({
        boardId,
        authorId: owner.id,
        drawing: new Uint8Array(),
        contentHash: `${i}`,
        sizeBytes: 0,
        createdAt: new Date(start + i * 1000),
        updatedAt: new Date(start + i * 1000),
      })),
    );
    const first = (await list(owner)).body.data;
    expect(first.versions).toHaveLength(BOARD_VERSION_PAGE);
    const second = (await list(owner, `?before=${encodeURIComponent(first.nextBefore!)}`)).body
      .data;
    expect(second.versions).toHaveLength(5);
    expect(second.nextBefore).toBeNull();
    expect(new Set([...first.versions, ...second.versions].map((version) => version.id)).size).toBe(
      BOARD_VERSION_PAGE + 5,
    );
    expect((await list(owner, '?before=yesterday')).status).toBe(400);
  });
});

describe('one version', () => {
  it('opens with what was drawn', async () => {
    await drawn([2, 1]);
    const reply = await open(owner, await idOf(2));
    expect(reply.status).toBe(200);
    expect(reply.body.data).toMatchObject({
      label: null,
      author: { name: 'Owner' },
      shapes: [{ id: 'day-2' }],
    });
  });

  it('is not found past the plan’s reach, even by its id', async () => {
    await drawn([50, 20, 1]);
    const old = await idOf(50);
    expect((await open(owner, old)).status).toBe(404);
    await setPlan('pro');
    expect((await open(owner, old)).status).toBe(200);
  });

  it('is not found through another board', async () => {
    await drawn([1]);
    const other = await createBoard(owner, workspaceId, 'Other');
    expect((await open(owner, await idOf(1), other)).status).toBe(404);
  });
});

describe('who may look', () => {
  /** What somebody gets for the list and for a version of it. */
  async function answers(account: TestAccount) {
    const id = await idOf(1);
    return [(await list(account)).status, (await open(account, id)).status];
  }
  beforeEach(() => drawn([1]));

  it('editors by share link may, viewers may not, and outsiders learn nothing', async () => {
    const [editor, viewer, outsider] = [
      await signUpAndIn(gateway, 'Editor'),
      await signUpAndIn(gateway, 'Viewer'),
      await signUpAndIn(gateway, 'Outsider'),
    ];
    await shareBoard(gateway, boardId, editor, 'editor', owner);
    await shareBoard(gateway, boardId, viewer, 'viewer', owner);
    expect(await answers(editor)).toEqual([200, 200]);
    expect(await answers(viewer)).toEqual([403, 403]);
    expect(await answers(outsider)).toEqual([404, 404]);
  });

  it('a guest with no account may not, even with edit access', async () => {
    const guest = await signUpAndIn(gateway, 'Guest');
    await shareBoard(gateway, boardId, guest, 'editor', owner);
    await gateway.db.update(users).set({ isGuest: true }).where(eq(users.id, guest.id));
    expect(await answers(guest)).toEqual([403, 403]);
  });

  it('an archived board’s history can still be read, a deleted one’s cannot', async () => {
    const set = (values: Partial<typeof boards.$inferInsert>) =>
      gateway.db.update(boards).set(values).where(eq(boards.id, boardId));
    await set({ archivedAt: new Date() });
    expect(await answers(owner)).toEqual([200, 200]);
    await set({ deletedAt: new Date() });
    expect(await answers(owner)).toEqual([404, 404]);
  });
});

describe('keeping the board as it is now', () => {
  const ask = () => vi.spyOn(gateway.get(SyncInternalService), 'ask');
  const keep = (account: TestAccount) =>
    account.client.request('POST', `/boards/${boardId}/versions`);
  afterEach(() => vi.restoreAllMocks());

  it('has the sync-server keep it, for whoever may edit the board', async () => {
    const asked = ask().mockResolvedValue({ ok: true });
    const editor = await signUpAndIn(gateway, 'Editor');
    await shareBoard(gateway, boardId, editor, 'editor', owner);
    expect((await keep(owner)).status).toBe(204);
    expect((await keep(editor)).status).toBe(204);
    expect(asked.mock.calls.map(([path, , body]) => [path, body])).toEqual([
      ['/internal/keep-version', { boardId, userId: owner.id }],
      ['/internal/keep-version', { boardId, userId: editor.id }],
    ]);
  });

  it('passes on a name for it, tidied, and refuses one that is not a name', async () => {
    const asked = ask().mockResolvedValue({ ok: true });
    const save = (label: unknown) =>
      owner.client.request('POST', `/boards/${boardId}/versions`, { body: { label } });
    expect((await save('  Before  client review ')).status).toBe(204);
    expect(asked.mock.calls[0]![2]).toEqual({
      boardId,
      userId: owner.id,
      label: 'Before client review',
    });
    for (const bad of ['', '   ', 5, null, 'x'.repeat(81)]) {
      expect((await save(bad)).status).toBe(400);
    }
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('says so when it could not be kept', async () => {
    ask().mockResolvedValue(null);
    expect((await keep(owner)).status).toBe(503);
  });

  it('is refused to viewers, outsiders, and everyone on an archived board', async () => {
    const asked = ask().mockResolvedValue({ ok: true });
    const [viewer, outsider] = [
      await signUpAndIn(gateway, 'Viewer'),
      await signUpAndIn(gateway, 'Outsider'),
    ];
    await shareBoard(gateway, boardId, viewer, 'viewer', owner);
    expect((await keep(viewer)).status).toBe(403);
    expect((await keep(outsider)).status).toBe(404);
    await gateway.db.update(boards).set({ archivedAt: new Date() }).where(eq(boards.id, boardId));
    expect((await keep(owner)).status).toBe(403);
    expect(asked).not.toHaveBeenCalled();
  });
});

describe('naming a version', () => {
  const name = (account: TestAccount, versionId: string, label: unknown, on = boardId) =>
    account.client.request<{ data: BoardVersionDrawing }>(
      'PATCH',
      `/boards/${on}/versions/${versionId}`,
      { body: { label } },
    );
  const labels = async () => (await list(owner)).body.data.versions.map((it) => it.label);

  it('names it, names it again, and takes the name away, for any editor', async () => {
    const editor = await signUpAndIn(gateway, 'Editor');
    await shareBoard(gateway, boardId, editor, 'editor', owner);
    await drawn([2, 1]);
    const id = await idOf(2);
    const before = (await list(owner)).body.data.versions[1]!;

    const reply = await name(editor, id, '  Before  client review ');
    expect(reply.status).toBe(200);
    // Still by whoever drew it, and still from when they did.
    expect(reply.body.data).toEqual({ ...before, label: 'Before client review' });
    expect(await labels()).toEqual([null, 'Before client review']);
    await name(owner, id, 'Approved');
    expect(await labels()).toEqual([null, 'Approved']);
    await name(editor, id, null);
    expect(await labels()).toEqual([null, null]);
  });

  it('finishes a version the board was still being saved to', async () => {
    const save = (it: string) =>
      recordBoardVersion(gateway.db, { boardId, authorId: owner.id, drawing: drawing(it) });
    await save('a');
    expect(await save('b')).toBe('updated');
    const id = (await list(owner)).body.data.versions[0]!.id;
    await name(owner, id, 'Draft');
    expect(await save('c')).toBe('started');
    await name(owner, id, null);
    expect((await open(owner, id)).body.data.shapes).toEqual([{ id: 'b' }]);
  });

  it('refuses what is not a name, and leaves the version alone', async () => {
    await drawn([1]);
    const id = await idOf(1);
    for (const bad of ['', '  ', 5, undefined, 'x'.repeat(81)]) {
      expect((await name(owner, id, bad)).status).toBe(400);
    }
    expect(await labels()).toEqual([null]);
  });

  it('is only for people who can edit the board, and versions it can reach', async () => {
    const [viewer, outsider] = [
      await signUpAndIn(gateway, 'Viewer'),
      await signUpAndIn(gateway, 'Outsider'),
    ];
    await shareBoard(gateway, boardId, viewer, 'viewer', owner);
    await drawn([50, 20, 1]);
    const id = await idOf(1);
    const other = await createBoard(owner, workspaceId, 'Other');
    expect((await name(viewer, id, 'x')).status).toBe(403);
    expect((await name(outsider, id, 'x')).status).toBe(404);
    expect((await name(owner, id, 'x', other)).status).toBe(404);
    expect((await name(owner, await idOf(50), 'x')).status).toBe(404);
    await gateway.db.update(boards).set({ archivedAt: new Date() }).where(eq(boards.id, boardId));
    expect((await name(owner, id, 'x')).status).toBe(403);
  });
});
