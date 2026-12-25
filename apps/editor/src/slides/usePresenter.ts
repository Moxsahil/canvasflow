import { useEffect, useState } from 'react';
import { isPeerFresh, type Peer } from '@canvasflow/canvas-engine';
import type { PresenceChannel } from '../collab/PresenceChannel';

/** Someone else on the board presenting the slides, and where they are in them. */
export interface Presenter {
  readonly userId: string;
  readonly name: string;
  readonly slideId: string;
  readonly step: number;
  readonly startedAt: number;
}

function sameAs(a: Presenter | null, b: Presenter | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.userId === b.userId &&
    a.name === b.name &&
    a.slideId === b.slideId &&
    a.step === b.step &&
    a.startedAt === b.startedAt
  );
}

/** The presentation to offer: the one begun last, among people still here. */
export function presenterAmong(peers: readonly Peer[], now: number): Presenter | null {
  let found: Presenter | null = null;
  for (const peer of peers) {
    const presenting = peer.presenting;
    if (!presenting || !isPeerFresh(peer, now)) continue;
    if (found && found.startedAt >= presenting.startedAt) continue;
    found = {
      userId: peer.user.id,
      name: peer.user.name,
      slideId: presenting.slideId,
      step: presenting.step,
      startedAt: presenting.startedAt,
    };
  }
  return found;
}

/**
 * Who is presenting on this board, if anyone, kept up to date from presence.
 * Re-renders only when that answer changes, not on every cursor that moves.
 */
export function usePresenter(channel: PresenceChannel | null): Presenter | null {
  const [presenter, setPresenter] = useState<Presenter | null>(null);
  useEffect(() => {
    if (!channel) {
      setPresenter(null);
      return;
    }
    const update = (peers: readonly Peer[]) => {
      const next = presenterAmong(peers, Date.now());
      setPresenter((current) => (sameAs(current, next) ? current : next));
    };
    update(channel.getPeers());
    return channel.subscribe(update);
  }, [channel]);
  return presenter;
}
