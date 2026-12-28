import { useEffect, useRef, useState } from 'react';
import { isPeerFresh, type Peer, type PresenceRemote } from '@canvasflow/canvas-engine';
import type { PresenceChannel } from '../collab/PresenceChannel';

/**
 * A phone as the presenter's remote. The presenter's screen shows a code
 * holding the board's address and a secret made for it; the phone that scans
 * it opens the board as a remote, and every press it makes goes out on
 * presence signed with that secret. The presenter's screen turns the page
 * only for a press it can check, so nobody else on the board can, and the
 * secret itself never travels.
 */

/** `?remote=<secret>`: the board opened as a remote. */
export const REMOTE_PARAM = 'remote';

export type RemoteCommand = 'next' | 'previous';

const TOKEN_PATTERN = /^[0-9a-f]{32}$/;

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** A new secret for a remote: 128 random bits. */
export function newRemoteToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

/** The address a phone opens to be the remote: the board's own, with the secret. */
export function remoteLinkFor(boardUrl: string | URL, token: string): string {
  const url = new URL(boardUrl);
  url.search = '';
  url.hash = '';
  url.searchParams.set(REMOTE_PARAM, token);
  return url.href;
}

/** The secret in `link` when it opens the board as a remote, or null. */
export function readRemoteToken(link: string | URL): string | null {
  try {
    const token = new URL(link).searchParams.get(REMOTE_PARAM);
    return token && TOKEN_PATTERN.test(token) ? token : null;
  } catch {
    return null;
  }
}

/** Whether this page can sign and check presses: only on a secure address (https). */
export function canSignRemote(): boolean {
  return typeof crypto !== 'undefined' && typeof crypto.subtle?.sign === 'function';
}

const encoder = new TextEncoder();
const keys = new Map<string, Promise<CryptoKey>>();

function keyFor(token: string): Promise<CryptoKey> {
  let key = keys.get(token);
  if (!key) {
    key = crypto.subtle.importKey(
      'raw',
      encoder.encode(token),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    keys.set(token, key);
  }
  return key;
}

/** A press, signed: `at` and what was pressed, under the secret. */
export async function signRemote(
  token: string,
  at: number,
  command: RemoteCommand | null,
): Promise<PresenceRemote> {
  const signature = await crypto.subtle.sign(
    'HMAC',
    await keyFor(token),
    encoder.encode(`${at}:${command ?? 'hello'}`),
  );
  return { at, command, proof: toHex(signature) };
}

/** Whether `remote` was signed with `token`. */
export async function verifyRemote(token: string, remote: PresenceRemote): Promise<boolean> {
  const expected = (await signRemote(token, remote.at, remote.command)).proof;
  if (expected.length !== remote.proof.length) return false;
  let difference = 0;
  for (let i = 0; i < expected.length; i++) {
    difference |= expected.charCodeAt(i) ^ remote.proof.charCodeAt(i);
  }
  return difference === 0;
}

/**
 * Which checked presses to act on. A phone first seen is only noted — its
 * hello, or a press from before this screen was listening — and after that
 * each new press is taken once, in order. A press is only ever newer than
 * every press taken before it, whichever phone sent it, so one copied from
 * presence and sent again comes too late to count.
 */
export class RemoteGate {
  private lastAt = Number.NEGATIVE_INFINITY;
  private readonly seen = new Map<number, number>();

  consider(clientId: number, remote: PresenceRemote): RemoteCommand | null {
    const before = this.seen.get(clientId);
    this.seen.set(clientId, remote.at);
    if (before === undefined) {
      this.lastAt = Math.max(this.lastAt, remote.at);
      return null;
    }
    if (remote.at === before || remote.at <= this.lastAt) return null;
    this.lastAt = remote.at;
    return remote.command;
  }
}

/**
 * The presses of phones holding `token`, for the presentation given from
 * here: each checked press turns the page through `onCommand`, and
 * `connected` says whether a checked phone is on the board now.
 */
export function useRemoteControl({
  channel,
  token,
  enabled,
  onCommand,
}: {
  channel: PresenceChannel | null;
  token: string;
  enabled: boolean;
  onCommand: (command: RemoteCommand) => void;
}): { connected: boolean } {
  const [connected, setConnected] = useState(false);
  const onCommandRef = useRef(onCommand);
  onCommandRef.current = onCommand;

  useEffect(() => {
    if (!channel || !enabled || !canSignRemote()) {
      setConnected(false);
      return;
    }
    const gate = new RemoteGate();
    const checked = new Set<string>();
    const phones = new Set<number>();
    let active = true;
    let peersNow: readonly Peer[] = channel.getPeers();

    const recount = () => {
      const now = Date.now();
      setConnected(
        peersNow.some(
          (peer) => peer.remote !== null && phones.has(peer.clientId) && isPeerFresh(peer, now),
        ),
      );
    };

    const update = (peers: readonly Peer[]) => {
      peersNow = peers;
      for (const peer of peers) {
        const { remote, clientId } = peer;
        if (!remote) continue;
        const key = `${clientId}:${remote.at}:${remote.proof}`;
        if (checked.has(key)) continue;
        checked.add(key);
        void verifyRemote(token, remote).then((valid) => {
          if (!active || !valid) return;
          phones.add(clientId);
          const command = gate.consider(clientId, remote);
          if (command) onCommandRef.current(command);
          recount();
        });
      }
      recount();
    };

    update(peersNow);
    const unsubscribe = channel.subscribe(update);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [channel, token, enabled]);

  return { connected };
}
