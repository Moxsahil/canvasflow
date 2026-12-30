import { randomUUID } from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server, type Hocuspocus } from '@hocuspocus/server';
import express from 'express';
import {
  createClient,
  canEdit,
  isSessionLive,
  parseVersionName,
  workspaceMemberIds,
} from '@canvasflow/db';
import type { Env } from './config/env.js';
import { createLogger, type Logger } from './logging/logger.js';
import { verifyEditorToken } from './auth/verify-token.js';
import { checkBoardAccess } from './auth/check-board-access.js';
import {
  startReauthorizeLoop,
  reauthorizeUser,
  ACCESS_REVOKED_REASON,
  SESSION_ENDED_REASON,
  REAUTHORIZE_INTERVAL_MS,
} from './auth/reauthorize.js';
import { getAllowedOrigins, isOriginAllowed } from './security/allowed-origins.js';
import {
  ACCOUNT_CHANGED_PURPOSE,
  COMMENT_LOOKUP_PURPOSE,
  INTERNAL_AUTH_HEADER,
  KEEP_VERSION_PURPOSE,
  WORKSPACE_CHANGED_PURPOSE,
  isInternalCaller,
} from './security/internal-auth.js';
import { announceWorkspaceChanged } from './workspace/workspace-changed.js';
import { announceAccountChanged, isAccountPart } from './account/account-changed.js';
import { findComment } from './comments/comment-lookup.js';
import { BoardActivityCounter, startActivityFlush } from './activity/board-activity.js';
import {
  PRESENCE_RENEW_INTERVAL_MS,
  startPresenceKeepalive,
} from './presence/presence-keepalive.js';
import { createFanOutExtensions } from './scaling/redis-fan-out.js';
import * as Y from 'yjs';
import {
  loadSnapshot,
  saveSnapshot,
  EmptyUpdateError,
  UpdateTooLargeError,
} from './persistence/board-updates-store.js';
import { saveVersion } from './persistence/board-versions-store.js';

export interface SyncServerOptions {
  /** Defaults to a JSON logger built from env. Tests pass their own to read what was rejected. */
  log?: Logger;
  /** Store debounce in ms. Production uses the defaults; tests shorten them. */
  debounce?: number;
  maxDebounce?: number;
  /** How long one version follows the board before the next is started, in ms. */
  versionWindow?: number;
}

export interface SyncServer {
  hocuspocus: Hocuspocus;
  /** Start listening, and the background loops. Resolves with the bound ports. */
  start(): Promise<{ wsPort: number; httpPort: number }>;
  /** Stop the loops, close every connection after its document is saved, flush activity. */
  stop(): Promise<void>;
}

/**
 * Builds one sync-server: the Hocuspocus instance, its HTTP side routes and the
 * background loops. index.ts runs exactly one; the tests start and stop several.
 */
export function createSyncServer(env: Env, options: SyncServerOptions = {}): SyncServer {
  /**
   * What this process last wrote for each room, so an unchanged document is not
   * re-encoded and re-written on every debounce tick.
   *
   * A Yjs snapshot, not a state vector: a vector counts only what was added, so
   * it reads the same after a change that did nothing but erase, and the
   * erased shapes came back the next time the board was loaded.
   *
   * Deliberately per-process. With several instances holding a room, whichever
   * one wins the store lock may not be the one that wrote last, so its entry can
   * be missing or stale and it writes anyway. That costs a redundant snapshot,
   * never a wrong one — the alternative, tracking this in Redis, buys a small
   * saving for a new piece of shared state that could itself go wrong.
   */
  const lastPersisted = new Map<string, Y.Snapshot>();

  /** Who changed each open board last, for a version kept between two saves. */
  const lastEditor = new Map<string, string>();

  const allowedOrigins = getAllowedOrigins(env);
  const log = options.log ?? createLogger(env, { service: 'sync-server' });
  const db = createClient(env.DATABASE_URL);

  /** Who changed which board, added up for the weekly digest. See board-activity.ts. */
  const activity = new BoardActivityCounter();

  /**
   * Hocuspocus server configuration with enterprise-grade authentication.
   *
   * onAuthenticate is the security boundary. It runs on every WebSocket
   * handshake and enforces:
   *   1. Origin allowlist (belt-and-suspenders vs CSRF)
   *   2. JWT signature verification
   *   3. Token/room boardId match (can't reuse a token for a different board)
   *   4. Live DB check for current workspace membership
   *
   * User context (userId, boardId, workspaceId, role) is loaded into the
   * connection state and available to downstream hooks as data.context.
   */
  const hocuspocus = Server.configure({
    port: env.PORT_WS,

    debounce: options.debounce ?? 10_000,
    maxDebounce: options.maxDebounce ?? 30_000,

    /**
     * Empty unless REDIS_URL is set — see createFanOutExtensions.
     *
     * Worth knowing for the store path below: this extension declares a high
     * priority so its own onStoreDocument runs first and takes a short-lived
     * distributed lock. Instances that lose the race have their remaining
     * onStoreDocument hooks skipped, which is what stops every replica holding
     * a room from writing its own snapshot of it.
     */
    extensions: createFanOutExtensions(env.REDIS_URL),

    /**
     * Keep a room in memory after the last client leaves.
     *
     * The default (true) evicts the document the instant the socket closes,
     * so every reconnect — a tab switch, a token refresh, a flaky network —
     * pays a fresh onLoadDocument round trip to Postgres. Holding the room
     * for the debounce window instead makes those reconnects free, which
     * matters most on exactly the connections that drop and return quickly.
     */
    unloadImmediately: false,

    async onAuthenticate(data) {
      const requestId = randomUUID();
      const connLog = log.child({ requestId });

      const origin = data.request.headers.origin;
      if (!isOriginAllowed(origin, allowedOrigins)) {
        connLog.warn('rejected: origin not allowed', { origin });
        throw new Error('Origin not allowed');
      }

      if (!data.token) {
        connLog.warn('rejected: no token provided');
        throw new Error('Authentication required');
      }

      let payload;
      try {
        payload = await verifyEditorToken(data.token, env.AUTH_SECRET);
      } catch (err) {
        connLog.warn('rejected: token verification failed', {
          error: err instanceof Error ? err.message : String(err),
        });
        throw new Error('Invalid token', { cause: err });
      }

      // Room name (documentName) must match the boardId claim in the token.
      // Prevents a valid token for board A from being used to join board B.
      if (payload.boardId !== data.documentName) {
        connLog.warn('rejected: token/room boardId mismatch', {
          tokenBoardId: payload.boardId,
          requestedRoom: data.documentName,
          userId: payload.userId,
        });
        throw new Error('Token does not match requested board');
      }

      // A token minted from a signed-in session is only good while that session
      // stands. Without this a board token from a session that was just signed
      // out, or ended by a password reset, could reconnect for the rest of its
      // five minutes. Named so the editor sends the person to sign in rather
      // than retrying, or telling them the board is gone. Guests carry no
      // session and are judged on the board grant below, as before.
      if (payload.sessionId && !(await isSessionLive(db, payload.sessionId))) {
        connLog.warn('rejected: session has ended', {
          userId: payload.userId,
          boardId: payload.boardId,
        });
        throw Object.assign(new Error('Session ended'), { reason: SESSION_ENDED_REASON });
      }

      // Live DB check — the token could have been minted 5 minutes ago and
      // access revoked since. Defense in depth: we re-verify on every connect.
      const access = await checkBoardAccess(db, payload.userId, payload.boardId);
      if (!access) {
        connLog.warn('rejected: access revoked since token mint', {
          userId: payload.userId,
          boardId: payload.boardId,
        });
        /**
         * The `reason` rides into the permission-denied frame Hocuspocus writes
         * for a rejected connect, and reaches the client as
         * onAuthenticationFailed({ reason }).
         *
         * Naming it matters because the client's two responses are opposite: a
         * token that has merely lapsed should be re-minted and retried, while
         * this one must not be — retrying is refused every time, and the person
         * needs to be told rather than left watching a reconnect spinner. It
         * covers a deleted board too, which is the same answer from where they
         * are standing.
         */
        throw Object.assign(new Error('Access denied'), { reason: ACCESS_REVOKED_REASON });
      }

      // Use the live role, not the one baked into the token — role could
      // have been changed since mint time.
      const readOnly = !canEdit(access);

      /**
       * Mark the connection read-only for viewers.
       *
       * This MUST be a mutation of `data.connection`, not a field on the context
       * object returned below. Hocuspocus reads `hookPayload.connection.readOnly`
       * when it constructs the Connection and when it decides whether to apply an
       * incoming update; anything returned from this hook lands in `data.context`
       * and is never consulted for authorization. Returning `readOnly` looks
       * exactly like enforcement and does nothing at all — a viewer's edits were
       * applied and broadcast like anyone else's.
       */
      data.connection.readOnly = readOnly;

      connLog.info('authenticated', {
        userId: payload.userId,
        email: payload.email,
        boardId: payload.boardId,
        workspaceId: access.workspaceId,
        role: access.role,
        source: access.source,
        readOnly,
      });

      return {
        requestId,
        // Re-checked by the re-authorization sweep, so ending the session closes
        // this connection within seconds rather than when it next reconnects.
        sessionId: payload.sessionId,
        userId: payload.userId,
        email: payload.email,
        name: payload.name,
        boardId: payload.boardId,
        workspaceId: access.workspaceId,
        role: access.role,
        // Informational only — the enforcement is data.connection.readOnly above.
        // Kept so downstream hooks can log why a write never arrived.
        readOnly,
      };
    },
    /**
     * Load persisted state on room entry.
     *
     * Fires once per room, when the first client joins. Reads the board's
     * persisted state from Postgres as a single merged update and applies it
     * to the document Hocuspocus is about to hand out to clients.
     *
     * Note this hook does NOT communicate state via its return value the way
     * a `fetch`-style API would: Hocuspocus ignores a returned Uint8Array and
     * only honours a returned Y.Doc. Applying updates straight onto
     * data.document is the supported path, so that is what we do.
     *
     * On error: log and leave the document empty. Clients still function; they
     * just don't see prior history. Preferable to throwing, which Hocuspocus
     * treats as fatal — it closes every connection for the room, leaving users
     * staring at "sync error" over a transient DB blip.
     */
    async onLoadDocument(data) {
      const documentName = data.documentName;
      const startedAt = Date.now();

      try {
        const snapshot = await loadSnapshot(db, documentName);

        if (!snapshot) {
          log.info('fetch: no prior state', { boardId: documentName });
          return data.document;
        }

        Y.applyUpdate(data.document, snapshot);

        // Seed the skip guard: the document currently matches what is in
        // Postgres, so the first onStoreDocument has nothing to write unless
        // a client actually edits something.
        lastPersisted.set(documentName, Y.snapshot(data.document));

        log.info('fetch: loaded prior state', {
          boardId: documentName,
          snapshotBytes: snapshot.length,
          loadMs: Date.now() - startedAt,
        });

        return data.document;
      } catch (err) {
        log.error('load: failed, starting empty', {
          boardId: documentName,
          error: err instanceof Error ? err.message : String(err),
        });
        return data.document;
      }
    },

    // NOTE: there is deliberately no onConnect hook. Hocuspocus fires it on
    // the first message *before* awaiting onAuthenticate (handleQueueingMessage
    // is not awaited), so data.context is empty there on every connection —
    // successful ones included. A log line in onConnect can only ever emit
    // without userId/boardId, and appears before rejections too. The
    // 'authenticated' log below is the real connect signal.

    async onDisconnect(data) {
      const ctx = data.context as
        | { requestId: string; userId: string; boardId: string }
        | Record<string, never>;
      if (!ctx.userId) return;

      log.info('disconnected', {
        requestId: ctx.requestId,
        userId: ctx.userId,
        boardId: ctx.boardId,
      });
    },

    /**
     * A room is gone from memory, so its cached snapshot is stale — the
     * next load re-seeds it from Postgres. Dropping it here is what keeps
     * lastPersisted bounded by live rooms rather than by every board
     * this process has ever served.
     */
    async afterUnloadDocument(data) {
      lastPersisted.delete(data.documentName);
      lastEditor.delete(data.documentName);
    },

    async onChange(data) {
      const ctx = data.context as
        | { requestId: string; userId: string; boardId: string }
        | Record<string, never>;
      if (!ctx.userId) return;

      log.debug('doc changed', {
        requestId: ctx.requestId,
        userId: ctx.userId,
        boardId: ctx.boardId,
        updateBytes: data.update.length,
      });
      activity.note(ctx.boardId, ctx.userId);
      lastEditor.set(data.documentName, ctx.userId);
    },

    /**
     * Persist the current document state.
     *
     * Debounced by the cadence configured above, so a burst of edits settles
     * into one write rather than a write per Yjs update. That write replaces
     * the board's previous snapshot instead of appending to a log — see
     * saveSnapshot for why the old rows are pruned.
     *
     * On error: log and continue. In-memory state is preserved; the next
     * successful save catches up. Losing the very last save on a server
     * crash is an accepted trade-off.
     */
    async onStoreDocument(data) {
      const ctx = data.context as
        | { requestId: string; userId: string; boardId: string }
        | Record<string, never>;

      // Same guard as onDisconnect/onChange — Hocuspocus can invoke this
      // for connections that never authenticated.
      if (!ctx.userId) return;

      // Nothing new since the last save? Then the round trip would write
      // bytes Postgres already has. See lastPersisted.
      const current = Y.snapshot(data.document);
      const last = lastPersisted.get(data.documentName);
      if (last && Y.equalSnapshots(last, current)) {
        log.debug('skipped unchanged document', {
          requestId: ctx.requestId,
          boardId: ctx.boardId,
        });
        return;
      }

      const update = Y.encodeStateAsUpdate(data.document);

      try {
        await saveSnapshot(db, ctx.boardId, ctx.userId, update);
        lastPersisted.set(data.documentName, current);
        log.info('persisted document state', {
          requestId: ctx.requestId,
          boardId: ctx.boardId,
          userId: ctx.userId,
          bytes: update.length,
        });
      } catch (err) {
        if (err instanceof EmptyUpdateError) {
          log.debug('skipped empty update', {
            requestId: ctx.requestId,
            boardId: ctx.boardId,
          });
          return;
        }
        if (err instanceof UpdateTooLargeError) {
          /**
           * Deliberately an error, not a warning.
           *
           * Nothing about this reaches the people on the board: their document
           * is fine in memory, every edit still syncs, and the session behaves
           * normally right up until the last person leaves — at which point
           * everything since the last successful save is gone. A board in this
           * state is losing work silently, and the only signal it ever gives is
           * this line.
           *
           * The fix is to compact the document, not to raise the ceiling again.
           */
          log.error('DATA LOSS: document exceeds the size cap and is no longer being saved', {
            requestId: ctx.requestId,
            boardId: ctx.boardId,
            bytes: update.length,
            remedy: 'run compact:documents for this board',
          });
          return;
        }
        log.error('failed to persist document state', {
          requestId: ctx.requestId,
          boardId: ctx.boardId,
          error: err instanceof Error ? err.message : String(err),
        });
        return;
      }

      // The board itself is safe by now. Its history comes second and on its
      // own, so a failure here costs a version and never a save.
      try {
        const outcome = await saveVersion(db, {
          boardId: ctx.boardId,
          authorId: ctx.userId,
          state: update,
          ...(options.versionWindow === undefined ? {} : { windowMs: options.versionWindow }),
        });
        log.debug('board version', { boardId: ctx.boardId, outcome });
      } catch (err) {
        log.error('failed to save a board version', {
          requestId: ctx.requestId,
          boardId: ctx.boardId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    },
  });

  /**
   * Separate HTTP server for health checks. Hocuspocus owns the WS port;
   * we run Express on a separate port for HTTP-only routes.
   */
  const app = express();

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      connections: hocuspocus.getConnectionsCount(),
      documents: hocuspocus.getDocumentsCount(),
      timestamp: new Date().toISOString(),
    });
  });

  /**
   * "This person's access to this board just changed — look at them now."
   *
   * Called by the web app the moment an owner removes someone or moves them
   * between editor and viewer. It carries no authority of its own: the board id
   * and user id only say where to look, and the answer still comes from
   * resolveBoardAccess against the database. A forged call can therefore do
   * nothing worse than make this service re-read a row it was going to re-read
   * within five seconds anyway — which is why the shared secret below is enough
   * and this needs no user session.
   *
   * The periodic sweep remains the guarantee. This is what makes the common case
   * feel immediate instead of taking up to one sweep interval.
   */
  app.post('/internal/board-access', express.json({ limit: '1kb' }), async (req, res) => {
    if (!isInternalCaller(req.headers[INTERNAL_AUTH_HEADER], env.AUTH_SECRET)) {
      log.warn('rejected internal call: bad or missing credential');
      res.status(401).json({ error: 'Not authorized' });
      return;
    }

    const body = req.body as { boardId?: unknown; userId?: unknown };
    const boardId = typeof body.boardId === 'string' ? body.boardId : null;
    const userId = typeof body.userId === 'string' ? body.userId : null;

    if (!boardId || !userId) {
      res.status(400).json({ error: 'boardId and userId are required' });
      return;
    }

    try {
      const outcome = await reauthorizeUser({ server: hocuspocus, db, log }, boardId, userId);
      log.info('re-authorized on request', { boardId, userId, ...outcome });
      res.json({ ok: true, ...outcome });
    } catch (err) {
      // The caller treats this as advisory and does not retry — the sweep will
      // reach the same connections shortly.
      log.error('internal re-authorization failed', {
        boardId,
        userId,
        error: err instanceof Error ? err.message : String(err),
      });
      res.status(500).json({ error: 'Re-authorization failed' });
    }
  });

  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  /**
   * "Something about this workspace changed — tell the people in it."
   *
   * Called by the web app after a workspace is renamed or deleted, or a board in
   * it is added, renamed, deleted or shared. Like the route above it carries no
   * authority: the message it fans out names the workspace and nothing more,
   * and each editor re-reads through routes that check who is asking. A forged
   * call can only make editors re-read what they were allowed to see anyway.
   *
   * The audience is the workspace's members, read here, plus any `userIds` the
   * caller adds — the people a change has just taken out of it, who are no
   * longer members to be found.
   */
  app.post('/internal/workspace-changed', express.json({ limit: '4kb' }), async (req, res) => {
    if (
      !isInternalCaller(
        req.headers[INTERNAL_AUTH_HEADER],
        env.AUTH_SECRET,
        WORKSPACE_CHANGED_PURPOSE,
      )
    ) {
      log.warn('rejected internal call: bad or missing credential');
      res.status(401).json({ error: 'Not authorized' });
      return;
    }

    const body = req.body as { workspaceId?: unknown; userIds?: unknown };
    const workspaceId =
      typeof body.workspaceId === 'string' && UUID.test(body.workspaceId) ? body.workspaceId : null;
    const extra = Array.isArray(body.userIds)
      ? body.userIds.filter((id): id is string => typeof id === 'string' && UUID.test(id))
      : [];

    if (!workspaceId) {
      res.status(400).json({ error: 'workspaceId is required' });
      return;
    }

    try {
      const audience = new Set([...(await workspaceMemberIds(db, workspaceId)), ...extra]);
      const told = announceWorkspaceChanged(hocuspocus, workspaceId, audience);
      log.info('workspace change announced', { workspaceId, people: audience.size, told });
      res.json({ ok: true, told });
    } catch (err) {
      // Advisory, like the route above: an editor that misses this re-reads the
      // next time its window comes back into focus.
      log.error('workspace change announcement failed', {
        workspaceId,
        error: err instanceof Error ? err.message : String(err),
      });
      res.status(500).json({ error: 'Announcement failed' });
    }
  });

  /**
   * "Part of this person's account changed — tell their other tabs."
   *
   * Called by the API gateway after somebody flips an email switch, so a
   * Settings window open in another tab or on another device follows it. No
   * authority, like the two routes above: the message names the part, and the
   * editor re-reads it through a route that checks who is asking.
   */
  app.post('/internal/account-changed', express.json({ limit: '1kb' }), (req, res) => {
    if (
      !isInternalCaller(req.headers[INTERNAL_AUTH_HEADER], env.AUTH_SECRET, ACCOUNT_CHANGED_PURPOSE)
    ) {
      log.warn('rejected internal call: bad or missing credential');
      res.status(401).json({ error: 'Not authorized' });
      return;
    }

    const body = req.body as { userId?: unknown; part?: unknown };
    const userId = typeof body.userId === 'string' && UUID.test(body.userId) ? body.userId : null;
    if (!userId || !isAccountPart(body.part)) {
      res.status(400).json({ error: 'userId and a known part are required' });
      return;
    }

    const told = announceAccountChanged(hocuspocus, userId, body.part);
    log.info('account change announced', { userId, part: body.part, told });
    res.json({ ok: true, told });
  });

  /** A comment or thread id as the editor makes them: short, and nothing but word characters and dashes. */
  const COMMENT_ID = /^[\w-]{1,80}$/;

  /**
   * "What does this comment on this board say, and who wrote it?"
   *
   * Asked by the API gateway before it emails anybody about a comment, so the
   * email is built from the board and not from what a browser claims. Answers
   * from the open document only: a comment worth emailing about was written a
   * moment ago by somebody who still has the board open. Reveals a comment to
   * nobody but the gateway, which checks who is asking before it uses one.
   */
  app.post('/internal/comment-lookup', express.json({ limit: '1kb' }), (req, res) => {
    if (
      !isInternalCaller(req.headers[INTERNAL_AUTH_HEADER], env.AUTH_SECRET, COMMENT_LOOKUP_PURPOSE)
    ) {
      log.warn('rejected internal call: bad or missing credential');
      res.status(401).json({ error: 'Not authorized' });
      return;
    }

    const body = req.body as { boardId?: unknown; threadId?: unknown; commentId?: unknown };
    const boardId =
      typeof body.boardId === 'string' && UUID.test(body.boardId) ? body.boardId : null;
    const threadId =
      typeof body.threadId === 'string' && COMMENT_ID.test(body.threadId) ? body.threadId : null;
    const commentId =
      typeof body.commentId === 'string' && COMMENT_ID.test(body.commentId) ? body.commentId : null;
    if (!boardId || !threadId || !commentId) {
      res.status(400).json({ error: 'boardId, threadId and commentId are required' });
      return;
    }

    const document = hocuspocus.documents.get(boardId);
    const comment = document ? findComment(document, threadId, commentId) : null;
    res.json({ comment });
  });

  /**
   * "Keep this board as it is at this moment, as a version of its own."
   *
   * Called by the API gateway when somebody is about to bring back an earlier
   * version, and it is what they can go back to afterwards; or with a `label`,
   * when somebody saves the board under a name. Read from the open
   * document, which is ahead of the last save by up to half a minute; from the
   * last save when nobody has the board open here. The gateway checks who is
   * asking, and brings nothing back unless this answers that it is done.
   */
  app.post('/internal/keep-version', express.json({ limit: '1kb' }), async (req, res) => {
    if (
      !isInternalCaller(req.headers[INTERNAL_AUTH_HEADER], env.AUTH_SECRET, KEEP_VERSION_PURPOSE)
    ) {
      log.warn('rejected internal call: bad or missing credential');
      res.status(401).json({ error: 'Not authorized' });
      return;
    }

    const body = req.body as { boardId?: unknown; userId?: unknown; label?: unknown };
    const boardId =
      typeof body.boardId === 'string' && UUID.test(body.boardId) ? body.boardId : null;
    const userId = typeof body.userId === 'string' && UUID.test(body.userId) ? body.userId : null;
    if (!boardId || !userId) {
      res.status(400).json({ error: 'boardId and userId are required' });
      return;
    }
    const label = body.label === undefined ? null : parseVersionName(body.label);
    if (label && !label.ok) {
      res.status(400).json({ error: label.error });
      return;
    }

    try {
      const document = hocuspocus.documents.get(boardId);
      const state = document ? Y.encodeStateAsUpdate(document) : await loadSnapshot(db, boardId);
      if (!state) {
        res.status(404).json({ error: 'This board has never been saved' });
        return;
      }
      const outcome = await saveVersion(db, {
        boardId,
        authorId: lastEditor.get(boardId) ?? userId,
        state,
        seal: true,
        ...(label ? { label: label.name } : {}),
        ...(options.versionWindow === undefined ? {} : { windowMs: options.versionWindow }),
      });
      log.info('board version kept', { boardId, userId, outcome });
      res.json({ ok: true });
    } catch (err) {
      log.error('failed to keep a board version', {
        boardId,
        userId,
        error: err instanceof Error ? err.message : String(err),
      });
      res.status(500).json({ error: 'The version could not be kept' });
    }
  });

  let stopReauthorize: (() => void) | null = null;
  let stopPresenceKeepalive: (() => void) | null = null;
  let stopActivityFlush: (() => Promise<void>) | null = null;
  let httpServer: HttpServer | null = null;

  async function start(): Promise<{ wsPort: number; httpPort: number }> {
    await hocuspocus.listen();
    const wsPort = hocuspocus.address.port;
    log.info('WebSocket listening', { port: wsPort });

    // Access is resolved at connect time, which would otherwise let someone
    // demoted to viewer keep writing until they happened to reconnect. This
    // re-checks live connections so a role change lands on the session the
    // person is actually in.
    stopReauthorize = startReauthorizeLoop({ server: hocuspocus, db, log });
    log.info('re-authorization sweep started', { intervalMs: REAUTHORIZE_INTERVAL_MS });

    // Keeps a board in a background tab on everyone's list of who is here; see
    // presence-keepalive.ts for why a timer in that tab cannot.
    stopPresenceKeepalive = startPresenceKeepalive(hocuspocus);
    log.info('presence keepalive started', { intervalMs: PRESENCE_RENEW_INTERVAL_MS });

    stopActivityFlush = startActivityFlush({ db, log, counter: activity });

    const http = app.listen(env.PORT_HTTP);
    httpServer = http;
    await new Promise<void>((resolve, reject) => {
      http.once('listening', resolve);
      http.once('error', reject);
    });
    const httpPort = (http.address() as AddressInfo).port;
    log.info('HTTP (health) listening', { port: httpPort });

    log.info('sync-server ready', {
      env: env.NODE_ENV,
      allowedOrigins,
      // Single-instance is a valid way to run this, but running several
      // replicas without fan-out is not — so make which one it is visible in
      // the logs rather than something you infer from a config file.
      fanOut: env.REDIS_URL ? 'redis' : 'none (single instance only)',
    });
    return { wsPort, httpPort };
  }

  async function stop(): Promise<void> {
    stopReauthorize?.();
    stopPresenceKeepalive?.();
    await hocuspocus.destroy();
    // After the documents are saved: the counts of what was just changed are kept.
    await stopActivityFlush?.();
    // Health checks hold nothing worth waiting for, so their sockets are
    // dropped rather than left to delay the exit.
    httpServer?.closeAllConnections();
    await new Promise<void>((resolve) =>
      httpServer ? httpServer.close(() => resolve()) : resolve(),
    );
  }

  return { hocuspocus, start, stop };
}
