import { describe, expect, it } from 'vitest';
import type { Peer } from '@canvasflow/canvas-engine';
import { presenterAmong } from './usePresenter';

function peer(
  id: string,
  presenting: Peer['presenting'],
  lastActive = 1_000,
  name = id.toUpperCase(),
): Peer {
  return {
    clientId: id.length,
    user: { id, name, color: null, avatar: null, username: null },
    cursor: null,
    selection: [],
    lasering: false,
    draft: null,
    typing: null,
    camera: null,
    screen: null,
    following: null,
    presenting,
    watching: null,
    remote: null,
    activity: 'active',
    lastActive,
  };
}

describe('presenterAmong', () => {
  it('is nobody when nobody presents', () => {
    expect(presenterAmong([peer('a', null)], 1_000)).toBeNull();
  });

  it('offers the presentation begun last, with where it is', () => {
    const peers = [
      peer('a', { slideId: 'f1', step: 0, startedAt: 10 }),
      peer('b', { slideId: 'f2', step: 3, startedAt: 20 }),
    ];
    expect(presenterAmong(peers, 1_000)).toEqual({
      userId: 'b',
      name: 'B',
      slideId: 'f2',
      step: 3,
      startedAt: 20,
    });
  });

  it('passes over a presenter who has not been heard from for a while', () => {
    const gone = peer('a', { slideId: 'f1', step: 0, startedAt: 10 }, 1_000);
    expect(presenterAmong([gone], 60_000)).toBeNull();
  });
});
