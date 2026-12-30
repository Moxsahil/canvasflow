import { gunzipSync } from 'node:zlib';
import { pruneBoardVersions } from '@canvasflow/db';
import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  AUTH_SECRET,
  connect,
  mintToken,
  seed,
  sql,
  startServer,
  testDb,
  waitFor,
  type Client,
  type RunningServer,
  type Seed,
} from './testing/harness.js';
import {
  INTERNAL_AUTH_HEADER,
  KEEP_VERSION_PURPOSE,
  internalToken,
} from './security/internal-auth.js';

interface Version {
  author_id: string;
  drawing: Buffer;
  created_at: Date;
  updated_at: Date;
}

const DAY = 24 * 60 * 60 * 1000;

const versionsOf = (boardId: string) =>
  sql<Version>(
    `select author_id, drawing, created_at, updated_at from board_versions
     where board_id = $1 order by created_at`,
    [boardId],
  );

const parsed = (version: Version) =>
  JSON.parse(gunzipSync(version.drawing).toString()) as { shapes: { id: string }[] };
const shapeIds = (version: Version) => parsed(version).shapes.map((shape) => shape.id);

function draw(doc: Y.Doc, id: string) {
  const shape = new Y.Map<unknown>();
  shape.set('id', id);
  shape.set('kind', 'rectangle');
  doc.getArray('shapes').push([shape]);
}

/** Yjs state reaching a board's version history, beside the save it came from. */
describe('board versions', () => {
  const servers: RunningServer[] = [];
  const clients: Client[] = [];

  async function server(versionWindow?: number) {
    const srv = await startServer({
      debounce: 50,
      maxDebounce: 200,
      ...(versionWindow === undefined ? {} : { versionWindow }),
    });
    servers.push(srv);
    return srv;
  }
  async function join(srv: RunningServer, s: Seed, who = s.owner) {
    const token = await mintToken({ ...who, boardId: s.boardId, workspaceId: s.workspaceId });
    const client = connect(srv.url, s.boardId, token);
    clients.push(client);
    await client.ready;
    return client;
  }
  /** Make a change and wait until the server has dealt with its version. */
  async function change(srv: RunningServer, edit: () => void) {
    const handled = () =>
      srv.log.entries.filter((e) => e.msg === 'board version').map((e) => e.meta.outcome);
    const before = handled().length;
    edit();
    await waitFor(() => handled().length > before, { what: 'version handled' });
    return handled().at(-1);
  }

  afterEach(async () => {
    for (const c of clients.splice(0)) c.destroy();
    for (const srv of servers.splice(0)) await srv.stop();
  });

  it('writes over the newest version until its time is up, and names who saved it', async () => {
    const s = await seed();
    const srv = await server();
    const owner = await join(srv, s);
    expect(await change(srv, () => draw(owner.doc, 'a'))).toBe('started');
    const member = await join(srv, s, s.member);
    expect(await change(srv, () => draw(member.doc, 'b'))).toBe('updated');

    const versions = await versionsOf(s.boardId);
    expect(versions.map(shapeIds)).toEqual([['a', 'b']]);
    expect(versions[0]!.author_id).toBe(s.member.userId);
    expect(versions[0]!.updated_at.getTime()).toBeGreaterThan(versions[0]!.created_at.getTime());
  });

  it('starts another once it is, leaving the last as it was', async () => {
    const s = await seed();
    const srv = await server(0);
    const { doc } = await join(srv, s);
    await change(srv, () => draw(doc, 'a'));
    await change(srv, () => draw(doc, 'b'));
    await change(srv, () => doc.getArray('shapes').delete(0, 2));
    expect((await versionsOf(s.boardId)).map(shapeIds)).toEqual([['a'], ['a', 'b'], []]);
  });

  it('starts another after a two-minute pause, so what was finished is not written over', async () => {
    const s = await seed();
    const srv = await server();
    const owner = await join(srv, s);
    await change(srv, () => draw(owner.doc, 'finished'));
    const rest = (seconds: number) =>
      sql(
        `update board_versions set created_at = now() - interval '5 minutes',
           updated_at = now() - make_interval(secs => $2) where board_id = $1`,
        [s.boardId, seconds],
      );

    await rest(90);
    expect(await change(srv, () => draw(owner.doc, 'too'))).toBe('updated');

    await rest(150);
    const member = await join(srv, s, s.member);
    const outcome = await change(srv, () => {
      member.doc.getArray('shapes').delete(0, 2);
      draw(member.doc, 'broken');
    });
    expect(outcome).toBe('started');
    expect((await versionsOf(s.boardId)).map(shapeIds)).toEqual([['finished', 'too'], ['broken']]);
  });

  it('adds nothing for a comment, and keeps comments out of what it saves', async () => {
    const s = await seed();
    const srv = await server(0);
    const { doc } = await join(srv, s);
    expect(await change(srv, () => doc.getMap('comments').set('early', 'x'))).toBe('nothing-drawn');
    await change(srv, () => draw(doc, 'a'));
    expect(await change(srv, () => doc.getMap('comments').set('t', 'secret'))).toBe('unchanged');

    const versions = await versionsOf(s.boardId);
    expect(versions).toHaveLength(1);
    expect(Object.keys(parsed(versions[0]!)).sort()).toEqual([
      'flowScenarios',
      'flowSettings',
      'format',
      'shapes',
    ]);
  });

  it('begins an older board’s history with how it was before the first change', async () => {
    const s = await seed();
    const old = new Y.Doc();
    draw(old, 'a');
    draw(old, 'b');
    const state = Buffer.from(Y.encodeStateAsUpdate(old));
    await sql(
      `insert into board_updates (board_id, author_id, "update", size_bytes, created_at)
       values ($1, $2, $3, $4, now() - interval '20 days')`,
      [s.boardId, s.member.userId, state, state.length],
    );

    const srv = await server();
    const { doc } = await join(srv, s);
    await change(srv, () => {
      doc.getArray('shapes').delete(0, 1);
      draw(doc, 'c');
    });

    const versions = await versionsOf(s.boardId);
    expect(versions.map(shapeIds)).toEqual([
      ['a', 'b'],
      ['b', 'c'],
    ]);
    expect(versions[0]!.author_id).toBe(s.member.userId);
    expect(Date.now() - versions[0]!.updated_at.getTime()).toBeGreaterThan(19 * DAY);
  });

  it('still saves the board when its version cannot be saved', async () => {
    const s = await seed();
    await sql(
      `create function refuse_version() returns trigger language plpgsql as $$
       begin raise exception 'no versions here'; end $$`,
    );
    await sql(
      `create trigger refuse before insert on board_versions
       for each row when (new.board_id = '${s.boardId}') execute function refuse_version()`,
    );
    const srv = await server();
    const { doc } = await join(srv, s);
    draw(doc, 'a');
    await waitFor(() => srv.log.entries.some((e) => e.msg === 'failed to save a board version'), {
      what: 'version failure',
    });
    expect(srv.log.entries.some((e) => e.msg === 'persisted document state')).toBe(true);
    await sql(`drop trigger refuse on board_versions`);
    await sql(`drop function refuse_version`);
  });
});

describe('keeping a version before an older one is brought back', () => {
  const servers: RunningServer[] = [];
  const clients: Client[] = [];
  afterEach(async () => {
    for (const c of clients.splice(0)) c.destroy();
    for (const srv of servers.splice(0)) await srv.stop();
  });

  /** A server that saves only when told to stop, unless given a debounce. */
  async function server(debounce = 60_000) {
    const srv = await startServer({ debounce, maxDebounce: debounce * 2 });
    servers.push(srv);
    return srv;
  }
  async function join(srv: RunningServer, s: Seed, who = s.owner) {
    const token = await mintToken({ ...who, boardId: s.boardId, workspaceId: s.workspaceId });
    const client = connect(srv.url, s.boardId, token);
    clients.push(client);
    await client.ready;
    return client;
  }
  const keep = (srv: RunningServer, body: object, token?: string) =>
    fetch(`http://127.0.0.1:${srv.httpPort}/internal/keep-version`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [INTERNAL_AUTH_HEADER]: token ?? internalToken(AUTH_SECRET, KEEP_VERSION_PURPOSE),
      },
      body: JSON.stringify(body),
    });
  /** The server has seen this many shapes. */
  const arrived = (srv: RunningServer, s: Seed, count: number) =>
    waitFor(
      () => srv.server.hocuspocus.documents.get(s.boardId)?.getArray('shapes').length === count,
      { what: 'shapes on the server' },
    );

  it('keeps what is on the open board before it is saved, under whoever drew it', async () => {
    const s = await seed();
    const srv = await server();
    const member = await join(srv, s, s.member);
    draw(member.doc, 'a');
    await arrived(srv, s, 1);
    const reply = await keep(srv, { boardId: s.boardId, userId: s.owner.userId });
    expect(reply.status).toBe(200);
    const versions = await versionsOf(s.boardId);
    expect(versions.map(shapeIds)).toEqual([['a']]);
    expect(versions[0]!.author_id).toBe(s.member.userId);
  });

  it('is not written over by the next save, moments later', async () => {
    const s = await seed();
    const srv = await server(50);
    const { doc } = await join(srv, s);
    const saves = (count: number) =>
      waitFor(() => srv.log.entries.filter((e) => e.msg === 'board version').length >= count, {
        what: 'version handled',
      });
    draw(doc, 'a');
    await saves(1);
    // The same drawing as the version still being written: that one is finished.
    for (let i = 0; i < 2; i++) {
      expect((await keep(srv, { boardId: s.boardId, userId: s.owner.userId })).status).toBe(200);
    }
    expect(await versionsOf(s.boardId)).toHaveLength(1);

    doc.getArray('shapes').delete(0, 1);
    draw(doc, 'older');
    await saves(2);
    draw(doc, 'next');
    await saves(3);
    expect((await versionsOf(s.boardId)).map(shapeIds)).toEqual([['a'], ['older', 'next']]);
  });

  it('keeps the board under a name, and never takes a name from another', async () => {
    const s = await seed();
    const srv = await server();
    const { doc } = await join(srv, s);
    const save = async (label: unknown) =>
      (await keep(srv, { boardId: s.boardId, userId: s.owner.userId, label })).status;
    const saved = async () =>
      (
        await sql<Version & { label: string | null }>(
          'select * from board_versions where board_id = $1 order by created_at',
          [s.boardId],
        )
      ).map((version) => [version.label, shapeIds(version)]);

    // Even a board with nothing on it yet, when somebody asks.
    expect(await save(' Before   anything ')).toBe(200);
    expect(await saved()).toEqual([['Before anything', []]]);

    draw(doc, 'a');
    await arrived(srv, s, 1);
    expect(await save(undefined)).toBe(200);
    // The version that holds this drawing already, unnamed, takes the name.
    expect(await save('Draft')).toBe(200);
    expect(await save('Draft')).toBe(200);
    expect(await save('For review')).toBe(200);
    expect(await saved()).toEqual([
      ['Before anything', []],
      ['Draft', ['a']],
      ['For review', ['a']],
    ]);

    for (const bad of ['  ', 7, null, 'x'.repeat(81)]) expect(await save(bad)).toBe(400);
    expect(await saved()).toHaveLength(3);
  });

  it('keeps the last save of a board nobody has open', async () => {
    const s = await seed();
    const saved = new Y.Doc();
    draw(saved, 'a');
    const state = Buffer.from(Y.encodeStateAsUpdate(saved));
    const srv = await server();
    const body = { boardId: s.boardId, userId: s.owner.userId };
    expect((await keep(srv, body)).status).toBe(404);
    await sql(
      `insert into board_updates (board_id, author_id, "update", size_bytes) values ($1, $2, $3, $4)`,
      [s.boardId, s.owner.userId, state, state.length],
    );
    expect((await keep(srv, body)).status).toBe(200);
    expect((await versionsOf(s.boardId)).map(shapeIds)).toEqual([['a']]);
  });

  it('answers only the gateway', async () => {
    const s = await seed();
    const srv = await server();
    const body = { boardId: s.boardId, userId: s.owner.userId };
    expect((await keep(srv, body, internalToken(AUTH_SECRET))).status).toBe(401);
    expect((await keep(srv, { boardId: s.boardId })).status).toBe(400);
  });
});

describe('pruneBoardVersions', () => {
  // Noon, so hours either side of it are the same UTC day.
  const now = new Date(`${new Date().toISOString().slice(0, 10)}T12:00:00Z`);

  /** Versions this many days old, saved the moment they were started. */
  async function versions(s: Seed, ages: number[], label: string | null = null) {
    for (const age of ages) {
      await sql(
        `insert into board_versions
           (board_id, author_id, label, drawing, content_hash, size_bytes, created_at, updated_at)
         values ($1, $2, $3, '', $4, 0, $5, $5)`,
        [s.boardId, s.owner.userId, label, `${age}`, new Date(now.getTime() - age * DAY)],
      );
    }
  }
  const agesLeft = async (s: Seed) =>
    (await versionsOf(s.boardId)).map(
      (v) => Math.round(((now.getTime() - v.created_at.getTime()) / DAY) * 100) / 100,
    );
  const plan = (s: Seed, name: string) =>
    sql(`update workspace set plan = $2 where id = $1`, [s.workspaceId, name]);

  it('keeps each plan’s days, and the drawing that stood when they began', async () => {
    const [free, pro, team] = [await seed(), await seed(), await seed()];
    await plan(pro, 'pro');
    await plan(team, 'team');
    for (const s of [free, pro, team]) await versions(s, [200, 100, 50, 10, 3, 1]);
    await pruneBoardVersions(testDb(), now);
    expect(await agesLeft(free)).toEqual([10, 3, 1]);
    expect(await agesLeft(pro)).toEqual([100, 50, 10, 3, 1]);
    expect(await agesLeft(team)).toEqual([200, 100, 50, 10, 3, 1]);
  });

  it('never takes a board’s only version, however old', async () => {
    const s = await seed();
    await versions(s, [400]);
    await pruneBoardVersions(testDb(), now);
    expect(await agesLeft(s)).toEqual([400]);
  });

  it('keeps the larger plan’s history for 30 days after a move down', async () => {
    const [recent, past] = [await seed(), await seed()];
    for (const [s, ago] of [
      [recent, 29],
      [past, 31],
    ] as const) {
      await versions(s, [80, 60, 1]);
      await sql(
        `insert into audit_log (workspace_id, action, target_type, target_id, metadata, created_at)
         values ($1::uuid, 'workspace.plan.changed', 'workspace', $1::uuid::text, '{"from":"pro","to":"free"}', $2)`,
        [s.workspaceId, new Date(now.getTime() - ago * DAY)],
      );
    }
    await pruneBoardVersions(testDb(), now);
    expect(await agesLeft(recent)).toEqual([80, 60, 1]);
    expect(await agesLeft(past)).toEqual([60, 1]);
  });

  it('thins versions over a week old to the last of each day, sparing named ones', async () => {
    const s = await seed();
    await plan(s, 'team');
    await versions(s, [20.2, 20.1, 20, 2.1, 2]);
    await versions(s, [30.1], 'Before client review');
    await versions(s, [30]);
    await pruneBoardVersions(testDb(), now);
    expect(await agesLeft(s)).toEqual([30.1, 30, 20, 2.1, 2]);
    expect(await pruneBoardVersions(testDb(), now)).toBe(0);
  });
});
