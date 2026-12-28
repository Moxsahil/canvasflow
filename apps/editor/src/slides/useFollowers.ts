import { useEffect, useState } from 'react';
import { isPeerFresh, type Peer } from '@canvasflow/canvas-engine';
import type { CursorColor } from '@canvasflow/types';
import type { PresenceChannel } from '../collab/PresenceChannel';

/** Someone following the presentation given from here. */
export interface Follower {
  readonly userId: string;
  readonly name: string;
  readonly color: CursorColor | null;
  readonly avatarVersion: string | null;
}

function sameFollowers(a: readonly Follower[], b: readonly Follower[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (follower, i) =>
        follower.userId === b[i]!.userId &&
        follower.name === b[i]!.name &&
        follower.color === b[i]!.color &&
        follower.avatarVersion === b[i]!.avatarVersion,
    )
  );
}

/**
 * Everyone still here following the presentation that began at `startedAt`,
 * once each however many tabs they follow it in, by name.
 */
export function followersAmong(peers: readonly Peer[], startedAt: number, now: number): Follower[] {
  const byUser = new Map<string, Follower>();
  for (const peer of peers) {
    if (peer.watching !== startedAt || !isPeerFresh(peer, now) || byUser.has(peer.user.id)) {
      continue;
    }
    byUser.set(peer.user.id, {
      userId: peer.user.id,
      name: peer.user.name,
      color: peer.user.color ?? null,
      avatarVersion: peer.user.avatar ?? null,
    });
  }
  return [...byUser.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const NONE: readonly Follower[] = [];

/**
 * Who is following the presentation given from here, kept up to date from
 * presence: nobody while `startedAt` is null. Re-renders only when that list
 * changes, not on every cursor that moves.
 */
export function useFollowers(
  channel: PresenceChannel | null,
  startedAt: number | null,
): readonly Follower[] {
  const [followers, setFollowers] = useState<readonly Follower[]>(NONE);
  useEffect(() => {
    if (!channel || startedAt === null) {
      setFollowers(NONE);
      return;
    }
    const update = (peers: readonly Peer[]) => {
      const next = followersAmong(peers, startedAt, Date.now());
      setFollowers((current) => (sameFollowers(current, next) ? current : next));
    };
    update(channel.getPeers());
    return channel.subscribe(update);
  }, [channel, startedAt]);
  return followers;
}
