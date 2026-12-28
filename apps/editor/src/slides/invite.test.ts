import { describe, expect, it } from 'vitest';
import type { Peer } from '@canvasflow/canvas-engine';
import {
  isPresentationLink,
  presentationLinkFor,
  withoutPresentationLink,
} from './presentation-link';
import { followersAmong } from './useFollowers';

describe('presentationLinkFor', () => {
  it('is the board address with present=1, and nothing else from where it was copied', () => {
    expect(
      presentationLinkFor('https://app.example.com/boards/abc?shapes=x.y&comment=t1#top'),
    ).toBe('https://app.example.com/boards/abc?present=1');
  });

  it('is recognised, and comes off again once acted on', () => {
    const link = presentationLinkFor('http://localhost:3002/boards/abc');
    expect(isPresentationLink(link)).toBe(true);
    expect(isPresentationLink('http://localhost:3002/boards/abc')).toBe(false);
    expect(isPresentationLink('not a link')).toBe(false);
    expect(withoutPresentationLink(link)).toBe('http://localhost:3002/boards/abc');
  });
});

function peer(id: string, name: string, watching: number | null, lastActive = 1_000): Peer {
  return {
    clientId: Math.random(),
    user: { id, name, color: null, avatar: null, username: null },
    cursor: null,
    selection: [],
    lasering: false,
    draft: null,
    typing: null,
    camera: null,
    screen: null,
    following: null,
    presenting: null,
    watching,
    remote: null,
    activity: 'active',
    lastActive,
  };
}

describe('followersAmong', () => {
  it('is everyone following this presentation, once each, by name', () => {
    const peers = [
      peer('b', 'Bea', 500),
      peer('a', 'Ann', 500),
      peer('a', 'Ann', 500),
      peer('c', 'Cal', null),
      peer('d', 'Dev', 400),
    ];
    expect(followersAmong(peers, 500, 1_000).map((f) => f.name)).toEqual(['Ann', 'Bea']);
  });

  it('leaves out someone who has gone quiet', () => {
    expect(followersAmong([peer('a', 'Ann', 500, 0 + 1)], 500, 1_000_000)).toEqual([]);
  });
});
