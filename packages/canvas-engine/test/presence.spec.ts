import { describe, expect, it } from 'vitest';
import { CURSOR_COLORS } from '@canvasflow/types';
import {
  PRESENCE_PALETTE,
  isPeerFresh,
  parsePresenceState,
  presenceColor,
  presenceColorFor,
  presenceColorOf,
  presenceInitial,
  PEER_STALE_AFTER_MS,
  type Peer,
} from '../src/presence/index.js';
import { edgeHintFor, isCursorVisible, worldToScreen } from '../src/presence/cursor-visibility.js';

const CAMERA = { x: 0, y: 0, zoom: 1 };
const SCREEN = { width: 1000, height: 800 };

describe('parsePresenceState', () => {
  const valid = {
    user: { id: 'u1', name: 'Sahil', color: null, avatar: null, username: null },
    cursor: { x: 10, y: 20 },
    selection: ['s1'],
    lasering: true,
    draft: null,
    typing: null,
    camera: { x: 5, y: 6, zoom: 2 },
    screen: { width: 800, height: 600 },
    following: 'u2',
    presenting: { slideId: 'frame-1', step: 2, startedAt: 1000 },
    watching: 900,
    remote: { at: 5000, command: 'next', proof: 'ab12cd34ef56ab78' },
    activity: 'idle',
    lastActive: 1234,
  };

  it('accepts a well-formed record', () => {
    expect(parsePresenceState(valid)).toEqual(valid);
  });

  it('keeps a username as stored, and drops anything that is not one', () => {
    const named = (username: unknown) =>
      parsePresenceState({ ...valid, user: { ...valid.user, username } })?.user.username;
    expect(named('ada.lovelace')).toBe('ada.lovelace');
    // Older builds send nothing, which reads as no username.
    expect(named(undefined)).toBeNull();
    // Not as this app would store one: capitals, too long, a reserved name,
    // spaces, or not text at all.
    for (const forged of ['Ada', 'a'.repeat(31), 'admin', 'ada lovelace', 42, { x: 1 }]) {
      expect(named(forged)).toBeNull();
    }
  });

  it.each([null, undefined, 7, 'nope', {}, { user: {} }, { user: { id: '' } }])(
    'rejects %p outright',
    (raw) => {
      expect(parsePresenceState(raw)).toBeNull();
    },
  );

  it('accepts a well-formed draft', () => {
    const draft = { kind: 'rectangle', x: 1, y: 2, width: 30, height: 40 };
    const parsed = parsePresenceState({ ...valid, draft });
    expect(parsed?.draft).toMatchObject({ kind: 'rectangle', x: 1, y: 2, width: 30, height: 40 });
  });

  it('drops a draft that is not a usable shape', () => {
    // Authored by another browser, so it can be anything at all. A NaN width
    // would reach the renderer's geometry rather than being rejected here.
    for (const draft of [7, 'rect', {}, { kind: 'rectangle' }, { kind: 'nope', x: 0, y: 0 }]) {
      expect(parsePresenceState({ ...valid, draft })?.draft).toBeNull();
    }
  });

  it('keeps a draft seed, so a peer’s shape does not reroll every frame', () => {
    // Rough.js derives its hand-drawn geometry from the seed. Regenerating it
    // on each parse would make an in-progress shape jitter, because a draft is
    // re-parsed on every awareness update while it is being drawn.
    const draft = { kind: 'ellipse', x: 0, y: 0, width: 10, height: 10, seed: 4242 };
    const first = parsePresenceState({ ...valid, draft })?.draft;
    const second = parsePresenceState({ ...valid, draft })?.draft;
    expect(first?.seed).toBe(4242);
    expect(second?.seed).toBe(4242);
  });

  it('drops a cursor with non-finite coordinates', () => {
    // A NaN would flow into transform maths and silently blank the layer.
    expect(parsePresenceState({ ...valid, cursor: { x: NaN, y: 1 } })?.cursor).toBeNull();
    expect(parsePresenceState({ ...valid, cursor: { x: Infinity, y: 1 } })?.cursor).toBeNull();
  });

  it('rejects a camera that would divide by zero', () => {
    expect(parsePresenceState({ ...valid, camera: { x: 0, y: 0, zoom: 0 } })?.camera).toBeNull();
    expect(parsePresenceState({ ...valid, camera: { x: 0, y: 0, zoom: -1 } })?.camera).toBeNull();
  });

  it('rejects a screen with no area', () => {
    expect(parsePresenceState({ ...valid, screen: { width: 0, height: 10 } })?.screen).toBeNull();
  });

  it('falls back to safe defaults for malformed fields', () => {
    expect(
      parsePresenceState({
        user: { id: 'u1', name: 42 },
        selection: 'not-an-array',
        activity: 'partying',
        following: 99,
        lastActive: 'soon',
      }),
    ).toEqual({
      user: { id: 'u1', name: '', color: null, avatar: null, username: null },
      cursor: null,
      selection: [],
      lasering: false,
      draft: null,
      typing: null,
      camera: null,
      screen: null,
      following: null,
      presenting: null,
      watching: null,
      remote: null,
      activity: 'active',
      lastActive: 0,
    });
  });

  it('reads a presentation only when it names a slide, a whole step and a start', () => {
    const presenting = (value: unknown) =>
      parsePresenceState({ ...valid, presenting: value })?.presenting;
    expect(presenting({ slideId: 'f', step: 0, startedAt: 5 })).toEqual({
      slideId: 'f',
      step: 0,
      startedAt: 5,
    });
    expect(presenting(undefined)).toBeNull();
    expect(presenting({ slideId: '', step: 0, startedAt: 5 })).toBeNull();
    expect(presenting({ slideId: 'f', step: 1.5, startedAt: 5 })).toBeNull();
    expect(presenting({ slideId: 'f', step: -1, startedAt: 5 })).toBeNull();
    expect(presenting({ slideId: 'f', step: 1 })).toBeNull();
  });

  it('reads the presentation followed only as a start time', () => {
    const watching = (value: unknown) =>
      parsePresenceState({ ...valid, watching: value })?.watching;
    expect(watching(1234)).toBe(1234);
    expect(watching(undefined)).toBeNull();
    expect(watching('1234')).toBeNull();
    expect(watching(Number.NaN)).toBeNull();
  });

  it('reads a remote press only with a time, a known command and a hex proof', () => {
    const remote = (value: unknown) => parsePresenceState({ ...valid, remote: value })?.remote;
    const proof = '0123456789abcdef';
    expect(remote({ at: 1, command: 'previous', proof })).toEqual({
      at: 1,
      command: 'previous',
      proof,
    });
    expect(remote({ at: 1, command: null, proof })).toEqual({ at: 1, command: null, proof });
    expect(remote(undefined)).toBeNull();
    expect(remote({ at: 1, command: 'end', proof })).toBeNull();
    expect(remote({ at: 1, command: 'next', proof: 'not hex at all!' })).toBeNull();
    expect(remote({ at: 1, command: 'next', proof: 'abc' })).toBeNull();
    expect(remote({ at: -1, command: 'next', proof })).toBeNull();
  });

  it('reads anything but an explicit true as not lasering', () => {
    // A peer on an older build omits the field entirely, and reading that
    // absence as "not lasering" is the only safe interpretation.
    expect(parsePresenceState({ ...valid, lasering: undefined })?.lasering).toBe(false);
    expect(parsePresenceState({ ...valid, lasering: 'yes' })?.lasering).toBe(false);
    expect(parsePresenceState({ ...valid, lasering: 1 })?.lasering).toBe(false);
    expect(parsePresenceState({ ...valid, lasering: true })?.lasering).toBe(true);
  });

  it('keeps only the string entries of a selection', () => {
    expect(parsePresenceState({ ...valid, selection: ['a', 7, null, 'b'] })?.selection).toEqual([
      'a',
      'b',
    ]);
  });

  it('caps the name length', () => {
    const parsed = parsePresenceState({ ...valid, user: { id: 'u1', name: 'x'.repeat(500) } });
    expect(parsed?.user.name).toHaveLength(64);
  });
});

describe('isPeerFresh', () => {
  const peer = (lastActive: number) => ({ lastActive }) as Peer;

  it('keeps a peer that stamped recently', () => {
    expect(isPeerFresh(peer(1_000), 1_000 + PEER_STALE_AFTER_MS - 1)).toBe(true);
  });

  it('drops a peer whose stamp has gone stale', () => {
    expect(isPeerFresh(peer(1_000), 1_000 + PEER_STALE_AFTER_MS + 1)).toBe(false);
  });

  it('keeps a peer that never stamped', () => {
    // Trust the transport's own expiry rather than hiding them immediately.
    expect(isPeerFresh(peer(0), 9_999_999)).toBe(true);
  });
});

describe('presenceColor', () => {
  it('is stable for the same user', () => {
    expect(presenceColor('8f14e45f-ea3f-4c1e-9a2b-7d1c0b3e5a91')).toBe(
      presenceColor('8f14e45f-ea3f-4c1e-9a2b-7d1c0b3e5a91'),
    );
  });

  it('spreads UUIDs across the whole palette', () => {
    // The reason for hashing rather than assigning: ids sharing a long prefix,
    // as UUIDs from one generator do, must not collapse onto a single colour.
    const seen = new Set<string>();
    for (let i = 0; i < 200; i += 1) {
      seen.add(presenceColor(`0189c4f2-9b3a-7c11-a0e2-${String(i).padStart(12, '0')}`).name);
    }
    expect(seen.size).toBe(PRESENCE_PALETTE.length);
  });

  it('gives a different value per theme', () => {
    expect(presenceColorFor('abc', 'light')).not.toBe(presenceColorFor('abc', 'dark'));
  });

  it('never returns the selection indigo', () => {
    // A collaborator wearing the same colour as your own selection outline is
    // the one collision that actively misleads.
    for (const entry of PRESENCE_PALETTE) {
      expect(entry.light.toLowerCase()).not.toBe('#6366f1');
      expect(entry.dark.toLowerCase()).not.toBe('#6366f1');
    }
  });
});

describe('cursor visibility', () => {
  it('converts world to screen through the camera', () => {
    expect(worldToScreen({ x: 100, y: 50 }, { x: 50, y: 0, zoom: 2 })).toEqual({ x: 100, y: 100 });
  });

  it('sees a cursor inside the viewport', () => {
    expect(isCursorVisible({ x: 500, y: 400 }, CAMERA, SCREEN)).toBe(true);
  });

  it('hides a cursor well outside the viewport', () => {
    expect(isCursorVisible({ x: 5000, y: 400 }, CAMERA, SCREEN)).toBe(false);
    expect(isCursorVisible({ x: -5000, y: 400 }, CAMERA, SCREEN)).toBe(false);
  });

  it('keeps a cursor just past the edge, so the glyph is not clipped away', () => {
    expect(isCursorVisible({ x: SCREEN.width + 4, y: 400 }, CAMERA, SCREEN)).toBe(true);
  });

  it('applies its margin in screen space, not world space', () => {
    // Zoomed far out, a 12px slack must not become a 1200-unit slack.
    const zoomedOut = { x: 0, y: 0, zoom: 0.01 };
    expect(isCursorVisible({ x: 500_000, y: 0 }, zoomedOut, SCREEN)).toBe(false);
  });

  it('clamps an off-screen peer onto the border', () => {
    const hint = edgeHintFor({ x: 9000, y: 400 }, CAMERA, SCREEN);
    expect(hint.x).toBeLessThanOrEqual(SCREEN.width);
    expect(hint.x).toBeGreaterThanOrEqual(0);
    expect(hint.y).toBeGreaterThanOrEqual(0);
  });

  it('points the hint toward where the peer actually is', () => {
    // Measured from the viewport centre: taking the angle from the clamped
    // point would flatten it to nearly horizontal and stop indicating anything.
    const right = edgeHintFor({ x: 9000, y: 400 }, CAMERA, SCREEN);
    expect(Math.abs(right.angle)).toBeLessThan(0.1); // ~0 rad, due east

    const left = edgeHintFor({ x: -9000, y: 400 }, CAMERA, SCREEN);
    expect(Math.abs(Math.abs(left.angle) - Math.PI)).toBeLessThan(0.1); // ~pi, due west
  });
});

describe('presenceInitial', () => {
  it('capitalizes the first letter', () => {
    expect(presenceInitial('sahil')).toBe('S');
  });

  it('keeps an emoji whole', () => {
    // [0] would slice through the surrogate pair and render a replacement char.
    expect(presenceInitial('🎨 Studio')).toBe('🎨');
  });

  it('falls back for an empty name', () => {
    expect(presenceInitial('   ')).toBe('?');
  });
});

describe('presenceColorOf', () => {
  it('gives a person the colour they chose', () => {
    expect(presenceColorOf('u1', 'teal').name).toBe('teal');
  });

  it('falls back to the id colour when nothing is chosen', () => {
    expect(presenceColorOf('u1', null)).toBe(presenceColor('u1'));
    expect(presenceColorOf('u1')).toBe(presenceColor('u1'));
  });

  it('resolves a chosen colour differently per theme', () => {
    expect(presenceColorFor('u1', 'light', 'teal')).toBe('#0D9488');
    expect(presenceColorFor('u1', 'dark', 'teal')).toBe('#2DD4BF');
  });

  it('keeps the palette in step with the names a choice is stored as', () => {
    // The id hash indexes this array, so a colour on one side only would shift
    // everyone who has never chosen one.
    expect(PRESENCE_PALETTE.map((entry) => entry.name)).toEqual([...CURSOR_COLORS]);
  });
});

describe('parsePresenceState colours', () => {
  const record = (color: unknown) => ({ user: { id: 'u1', name: 'Sahil', color } });

  it('keeps a palette colour', () => {
    expect(parsePresenceState(record('teal'))?.user.color).toBe('teal');
  });

  it('drops anything that is not one', () => {
    // A peer running modified code can put whatever it likes here.
    expect(parsePresenceState(record('#000000'))?.user.color).toBeNull();
    expect(parsePresenceState(record(42))?.user.color).toBeNull();
  });

  it('reads a peer with no colour at all as no choice', () => {
    expect(parsePresenceState({ user: { id: 'u1', name: 'Sahil' } })?.user.color).toBeNull();
  });
});

describe('parsePresenceState photos', () => {
  const record = (avatar: unknown) => ({ user: { id: 'u1', name: 'Sahil', avatar } });

  it('keeps a version that looks like one', () => {
    expect(parsePresenceState(record('a1b2c3d4e5f60718'))?.user.avatar).toBe('a1b2c3d4e5f60718');
  });

  it('drops anything that could not be one', () => {
    // This value goes into a request path, so its shape is checked rather than
    // trusted — a peer running modified code writes whatever it likes here.
    for (const avatar of ['../../etc/passwd', 'https://tracker.example/pixel', 'XYZ', 7, '']) {
      expect(parsePresenceState(record(avatar))?.user.avatar, String(avatar)).toBeNull();
    }
  });

  it('reads a peer with no photo as none', () => {
    expect(parsePresenceState({ user: { id: 'u1', name: 'Sahil' } })?.user.avatar).toBeNull();
  });
});
