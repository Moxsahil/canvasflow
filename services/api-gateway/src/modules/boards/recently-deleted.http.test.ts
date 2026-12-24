import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { accountDeletions, boards, workspaces, type ObjectStore } from '@canvasflow/db';
import { BOARD_TRASH_DAYS } from '@canvasflow/types';
import { StorageService } from '../../infra/storage/storage.service.js';
import {
  signUpAndIn,
  startGateway,
  type Gateway,
  type TestAccount,
} from '../../testing/gateway.js';
import { addMember, createBoard, createTeam } from '../../testing/seed.js';

/**
 * Recently deleted, through the real routes: a deleted board waits there for
 * the people who could have deleted it, comes back as it was, and can be
 * erased ahead of time — and nobody else learns it is there.
 */

let gateway: Gateway;
let owner: TestAccount;
let admin: TestAccount;
let member: TestAccount;
let outsider: TestAccount;
let workspaceId: string;

interface Listed {
  id: string;
  title: string;
  deletedAt: string;
  purgeAfter: string;
  deletedBy: { id: string; name: string } | null;
}

beforeAll(async () => {
  gateway = await startGateway();
});

afterAll(async () => {
  await gateway.close();
});

beforeEach(async () => {
  owner = await signUpAndIn(gateway, 'Owner');
  admin = await signUpAndIn(gateway, 'Admin');
  member = await signUpAndIn(gateway, 'Member');
  outsider = await signUpAndIn(gateway, 'Outsider');
  workspaceId = await createTeam(gateway, owner);
  await gateway.db.update(workspaces).set({ plan: 'team' }).where(eq(workspaces.id, workspaceId));
  await addMember(gateway, workspaceId, admin, 'admin');
  await addMember(gateway, workspaceId, member, 'member');
});

const listDeleted = (account: TestAccount) =>
  account.client.get<{ data: Listed[] }>(`/workspaces/${workspaceId}/boards/deleted`);

const listedIds = async (account: TestAccount) => {
  const reply = await listDeleted(account);
  expect(reply.status).toBe(200);
  return reply.body.data.map((board) => board.id);
};

const row = async (boardId: string) =>
  (await gateway.db.select().from(boards).where(eq(boards.id, boardId)))[0];

describe('deleting a board', () => {
  it('puts it in Recently deleted for 30 days, saying who deleted it', async () => {
    const boardId = await createBoard(owner, workspaceId, 'Roadmap');
    const before = Date.now();
    expect((await admin.client.delete(`/boards/${boardId}`)).status).toBe(200);

    const [listed] = (await listDeleted(owner)).body.data;
    expect(listed?.id).toBe(boardId);
    expect(listed?.title).toBe('Roadmap');
    expect(listed?.deletedBy).toEqual({ id: admin.id, name: 'Admin' });
    const days = (Date.parse(listed!.purgeAfter) - Date.parse(listed!.deletedAt)) / 86_400_000;
    expect(days).toBe(BOARD_TRASH_DAYS);
    expect(Date.parse(listed!.deletedAt)).toBeGreaterThanOrEqual(before - 1000);
  });

  it('shows it to the owner and admins, to a member only for their own boards, and to nobody outside', async () => {
    const ownersBoard = await createBoard(owner, workspaceId, 'Owner board');
    const membersBoard = await createBoard(member, workspaceId, 'Member board');
    expect((await owner.client.delete(`/boards/${ownersBoard}`)).status).toBe(200);
    // An admin deletes the member's board; it is still the member's to get back.
    expect((await admin.client.delete(`/boards/${membersBoard}`)).status).toBe(200);

    expect((await listedIds(owner)).sort()).toEqual([ownersBoard, membersBoard].sort());
    expect((await listedIds(admin)).sort()).toEqual([ownersBoard, membersBoard].sort());
    expect(await listedIds(member)).toEqual([membersBoard]);
    expect((await listDeleted(outsider)).status).toBe(404);
  });

  it('lists the most recently deleted first', async () => {
    const first = await createBoard(owner, workspaceId, 'First');
    const second = await createBoard(owner, workspaceId, 'Second');
    await owner.client.delete(`/boards/${first}`);
    await owner.client.delete(`/boards/${second}`);
    expect(await listedIds(owner)).toEqual([second, first]);
  });
});

describe('restoring a board', () => {
  it('brings it back as it was, once', async () => {
    const boardId = await createBoard(owner, workspaceId, 'Plans');
    expect((await owner.client.put(`/boards/${boardId}/archive`)).status).toBe(200);
    await owner.client.delete(`/boards/${boardId}`);
    expect((await member.client.get(`/boards/${boardId}`)).status).toBe(404);

    const restored = await owner.client.post<{ data: { id: string; archivedAt: string | null } }>(
      `/boards/${boardId}/restore`,
    );
    expect(restored.status).toBe(200);
    expect(restored.body.data.id).toBe(boardId);
    // Archived before, so archived again.
    expect(restored.body.data.archivedAt).not.toBeNull();

    expect((await member.client.get(`/boards/${boardId}`)).status).toBe(200);
    expect(await listedIds(owner)).toEqual([]);
    const after = await row(boardId);
    expect([after?.deletedAt, after?.deletedBy, after?.purgeAfter]).toEqual([null, null, null]);

    // Already back: a second click finds nothing to restore.
    expect((await owner.client.post(`/boards/${boardId}/restore`)).status).toBe(404);
  });

  it('may be done by an admin, and not by a member for a board that is not theirs', async () => {
    const boardId = await createBoard(owner, workspaceId);
    await owner.client.delete(`/boards/${boardId}`);
    expect((await member.client.post(`/boards/${boardId}/restore`)).status).toBe(404);
    expect((await outsider.client.post(`/boards/${boardId}/restore`)).status).toBe(404);
    expect((await admin.client.post(`/boards/${boardId}/restore`)).status).toBe(200);
  });

  it('may be done by a member for their own board', async () => {
    const boardId = await createBoard(member, workspaceId);
    await admin.client.delete(`/boards/${boardId}`);
    expect((await member.client.post(`/boards/${boardId}/restore`)).status).toBe(200);
  });

  it('refuses a restore sent from another site', async () => {
    const boardId = await createBoard(owner, workspaceId);
    await owner.client.delete(`/boards/${boardId}`);
    const reply = await owner.client.post(`/boards/${boardId}/restore`, undefined, {
      origin: 'https://evil.example',
    });
    expect(reply.status).toBe(403);
  });

  it('answers 404 for a board that was never deleted', async () => {
    const boardId = await createBoard(owner, workspaceId);
    expect((await owner.client.post(`/boards/${boardId}/restore`)).status).toBe(404);
  });

  it('is no longer offered once its time is up', async () => {
    const boardId = await createBoard(owner, workspaceId);
    await owner.client.delete(`/boards/${boardId}`);
    await gateway.db
      .update(boards)
      .set({ purgeAfter: new Date(Date.now() - 1000) })
      .where(eq(boards.id, boardId));

    expect(await listedIds(owner)).toEqual([]);
    expect((await owner.client.post(`/boards/${boardId}/restore`)).status).toBe(404);
  });

  it('never offers a board an account deletion hid', async () => {
    const boardId = await createBoard(member, workspaceId);
    const requestedAt = new Date();
    // What requesting an account deletion does to the boards the account owns.
    await gateway.db.update(boards).set({ deletedAt: requestedAt }).where(eq(boards.id, boardId));

    expect(await listedIds(admin)).toEqual([]);
    expect((await admin.client.post(`/boards/${boardId}/restore`)).status).toBe(404);
  });

  it('never offers the boards of an owner whose account is being deleted', async () => {
    const boardId = await createBoard(member, workspaceId);
    await admin.client.delete(`/boards/${boardId}`);
    const now = new Date();
    await gateway.db.insert(accountDeletions).values({
      userId: member.id,
      requestedAt: now,
      purgeAfter: new Date(now.getTime() + 7 * 86_400_000),
    });

    expect(await listedIds(admin)).toEqual([]);
    expect((await admin.client.post(`/boards/${boardId}/restore`)).status).toBe(404);
  });

  it('answers 404 once the workspace itself is deleted', async () => {
    const boardId = await createBoard(owner, workspaceId);
    await owner.client.delete(`/boards/${boardId}`);
    await gateway.db
      .update(workspaces)
      .set({ deletedAt: new Date() })
      .where(eq(workspaces.id, workspaceId));

    expect((await listDeleted(owner)).status).toBe(404);
    expect((await owner.client.post(`/boards/${boardId}/restore`)).status).toBe(404);
  });
});

/** A bucket in memory, refusing keys it is told to. */
class MemoryStore implements ObjectStore {
  readonly refuse = new Set<string>();

  constructor(readonly keys: Set<string>) {}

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

describe('deleting a board forever', () => {
  let store: MemoryStore;
  let storage: StorageService;

  /** Storage as the gateway sees it once configured, backed by `store`. */
  const connectStorage = () => {
    Object.defineProperty(storage, 'isConfigured', { get: () => true, configurable: true });
    storage.objectStore = () => store;
  };

  beforeEach(() => {
    storage = gateway.get(StorageService);
    store = new MemoryStore(new Set());
  });

  afterEach(() => {
    // Back to the prototype's own: unconfigured, as every other test expects.
    delete (storage as unknown as Record<string, unknown>).isConfigured;
    delete (storage as unknown as Record<string, unknown>).objectStore;
  });

  it('erases its pictures and the board, and leaves everything else', async () => {
    const boardId = await createBoard(owner, workspaceId);
    const keptBoard = await createBoard(owner, workspaceId);
    store.keys.add(`boards/${boardId}/a.png`);
    store.keys.add(`boards/${boardId}/b.png`);
    store.keys.add(`boards/${keptBoard}/c.png`);
    connectStorage();

    await owner.client.delete(`/boards/${boardId}`);
    expect((await admin.client.delete(`/boards/${boardId}/forever`)).status).toBe(204);

    expect([...store.keys]).toEqual([`boards/${keptBoard}/c.png`]);
    expect(await row(boardId)).toBeUndefined();
    expect(await row(keptBoard)).toBeDefined();
    expect(await listedIds(owner)).toEqual([]);
    expect((await owner.client.post(`/boards/${boardId}/restore`)).status).toBe(404);
    expect((await owner.client.delete(`/boards/${boardId}/forever`)).status).toBe(404);
  });

  it('is only for a board already in Recently deleted', async () => {
    const boardId = await createBoard(owner, workspaceId);
    connectStorage();
    expect((await owner.client.delete(`/boards/${boardId}/forever`)).status).toBe(404);
    expect(await row(boardId)).toBeDefined();
  });

  it('is for the same people as restoring', async () => {
    const boardId = await createBoard(owner, workspaceId);
    connectStorage();
    await owner.client.delete(`/boards/${boardId}`);
    expect((await member.client.delete(`/boards/${boardId}/forever`)).status).toBe(404);
    expect((await outsider.client.delete(`/boards/${boardId}/forever`)).status).toBe(404);
    expect(
      (
        await owner.client.delete(`/boards/${boardId}/forever`, {
          origin: 'https://evil.example',
        })
      ).status,
    ).toBe(403);
    expect(await listedIds(owner)).toEqual([boardId]);
  });

  it('leaves the board restorable when there is no storage to erase from', async () => {
    const boardId = await createBoard(owner, workspaceId);
    await owner.client.delete(`/boards/${boardId}`);
    expect((await owner.client.delete(`/boards/${boardId}/forever`)).status).toBe(503);
    expect(await listedIds(owner)).toEqual([boardId]);
  });

  it('keeps the board, due and out of reach, when storage will not delete a picture', async () => {
    const boardId = await createBoard(owner, workspaceId);
    store.keys.add(`boards/${boardId}/stuck.png`);
    store.refuse.add(`boards/${boardId}/stuck.png`);
    connectStorage();

    await owner.client.delete(`/boards/${boardId}`);
    expect((await owner.client.delete(`/boards/${boardId}/forever`)).status).toBe(204);

    // Not erased, so the next try can still find what to empty…
    const left = await row(boardId);
    expect(left).toBeDefined();
    expect(left!.purgeAfter!.getTime()).toBeLessThanOrEqual(Date.now());
    // …but gone from the list and past restoring, as asked.
    expect(await listedIds(owner)).toEqual([]);
    expect((await owner.client.post(`/boards/${boardId}/restore`)).status).toBe(404);
  });
});
