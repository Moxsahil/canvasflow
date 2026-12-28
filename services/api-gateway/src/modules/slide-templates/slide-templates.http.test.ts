import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { SLIDE_TEMPLATES_MAX, slideTemplates, storageUsage, users } from '@canvasflow/db';
import {
  signUpAndIn,
  startGateway,
  type Gateway,
  type TestAccount,
} from '../../testing/gateway.js';

/** Saved slide templates, through the real routes: kept, read back, and nobody else's business. */

let gateway: Gateway;
let owner: TestAccount;
let other: TestAccount;

const slide = { id: 's', kind: 'frame', x: 0, y: 0, width: 1600, height: 900, name: 'One' };
const box = { id: 'a', kind: 'rectangle', x: 9, y: 9, width: 10, height: 10, frameId: 's' };

interface Summary {
  id: string;
  name: string;
  createdAt: string;
}

beforeAll(async () => {
  gateway = await startGateway();
  owner = await signUpAndIn(gateway, 'Owner');
  other = await signUpAndIn(gateway, 'Other');
});

afterAll(async () => {
  await gateway.close();
});

const save = (account: TestAccount, name: string) =>
  account.client.post<{ data: Summary }>('/slide-templates', { name, shapes: [slide, box] });
const names = async (account: TestAccount) =>
  (await account.client.get<{ data: Summary[] }>('/slide-templates')).body.data.map((t) => t.name);

describe('slide templates', () => {
  it('keeps slides, lists them newest first without their shapes, and gives them back', async () => {
    const before = (await storageUsage(gateway.db, owner.id)).libraryBytes;
    const first = await save(owner, 'First');
    expect(first.status).toBe(201);
    expect(first.body.data).toEqual({
      id: expect.any(String),
      name: 'First',
      createdAt: expect.any(String),
    });
    await save(owner, 'Second');
    expect(await names(owner)).toEqual(['Second', 'First']);

    const read = await owner.client.get(`/slide-templates/${first.body.data.id}`);
    expect(read.body).toEqual({ data: { shapes: [slide, box] } });

    const size = Buffer.byteLength(JSON.stringify([slide, box]));
    expect((await storageUsage(gateway.db, owner.id)).libraryBytes - before).toBe(size * 2);
  });

  it('answers for somebody else’s as for one that is not there', async () => {
    const { id } = (await save(owner, 'Mine')).body.data;
    expect(await names(other)).toEqual([]);
    const path = `/slide-templates/${id}`;
    expect((await other.client.get(path)).status).toBe(404);
    expect((await other.client.patch(path, { name: 'Theirs' })).status).toBe(404);
    expect((await other.client.delete(path)).status).toBe(404);
    expect(await names(owner)).toContain('Mine');
  });

  it('renames and deletes', async () => {
    const { id } = (await save(owner, 'Draft')).body.data;
    const path = `/slide-templates/${id}`;
    expect((await owner.client.patch(path, { name: '  ' })).status).toBe(400);
    expect((await owner.client.patch(path, { name: 'Final' })).status).toBe(200);
    expect(await names(owner)).toContain('Final');
    expect((await owner.client.delete(path)).status).toBe(204);
    expect((await owner.client.get(path)).status).toBe(404);
  });

  it('refuses what is not slides, a guest, and one more than an account may keep', async () => {
    expect((await owner.client.post('/slide-templates', { name: 'x', shapes: [box] })).status).toBe(
      400,
    );

    await gateway.db.insert(slideTemplates).values(
      Array.from({ length: SLIDE_TEMPLATES_MAX }, () => ({
        ownerId: other.id,
        name: 'x',
        shapes: [slide],
        sizeBytes: 100,
      })),
    );
    expect((await save(other, 'One more')).status).toBe(409);

    await gateway.db.update(users).set({ isGuest: true }).where(eq(users.id, other.id));
    expect((await other.client.get('/slide-templates')).status).toBe(403);
    expect((await save(other, 'Guest')).status).toBe(403);
  });
});
