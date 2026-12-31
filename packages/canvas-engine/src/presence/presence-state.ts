import { isCursorColor, isUsername, type CursorColor } from '@canvasflow/types';
import { sanitizeShape } from '../sanitize/sanitize-shape.js';
import type { Shape } from '../shapes/shape.js';

/** Whether a peer is at the keyboard. */
export type PresenceActivity = 'active' | 'idle' | 'away';

export interface PresencePoint {
  readonly x: number;
  readonly y: number;
}

/**
 * A camera, in the same shape the editor uses.
 *
 * `x`/`y` are the world coordinate at the viewport's top-left; `zoom` is world
 * units per screen pixel.
 */
export interface PresenceCamera {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

export interface PresenceScreen {
  readonly width: number;
  readonly height: number;
}

export interface PresenceUser {
  readonly id: string;
  readonly name: string;
  /**
   * The colour this peer chose for their cursor, if they have one.
   *
   * Absent from a peer on an older build, null for anyone who never picked one.
   * Both mean the same thing to a reader: fall back to the colour their id
   * lands on, which is what presenceColorOf does.
   */
  readonly color?: CursorColor | null;
  /**
   * Which version of this peer's photo to draw, if they have one.
   *
   * A token, not a URL — for the same reason the colour is a name: a URL here
   * would let a peer point every other browser at an address of their choosing.
   * The photo itself is fetched from our own API against this, and the token
   * doubles as the cache key, since it changes whenever the photo does.
   *
   * Only ever set for a photo uploaded to this app. A sign-in provider's
   * generated avatar is not a picture of anyone, and an initial says more.
   */
  readonly avatar?: string | null;
  /**
   * The username this peer chose, so others can find them by it in the @
   * list. Account data the token does not carry, published like the colour.
   *
   * Absent from a peer on an older build, null for anyone without one.
   */
  readonly username?: string | null;
}

/**
 * The slides this peer is presenting: which slide is on their screen, and
 * how many of its steps have come in. Everyone who joins shows the same, each
 * fitted to their own screen — the presenter's camera is never sent.
 */
export interface PresencePresenting {
  /** The slide on screen: its frame's id. */
  readonly slideId: string;
  /** How many of the slide's steps have come in, from 0. */
  readonly step: number;
  /** When the presentation began, on the presenter's clock: tells one from the next. */
  readonly startedAt: number;
}

/**
 * A phone acting as a presentation's remote: its last press, signed with the
 * secret in the code it scanned, so the presenter's screen can tell it came
 * from that phone. The secret itself is never sent. `at` only ever grows, so
 * a press copied from here and sent again is older than one already taken.
 */
export interface PresenceRemote {
  /** When it was pressed, on the phone's clock, in milliseconds. */
  readonly at: number;
  /** What was pressed, or null for the hello a phone sends on arriving. */
  readonly command: 'next' | 'previous' | null;
  /** The signature over `at` and `command`, as hex. */
  readonly proof: string;
}

export interface PresenceTyping {
  readonly shapeId: string;
  readonly text: string;
  /** Which cell of a table the words are going into, by `tableCellKey`. */
  readonly cell?: string;
}

export interface PresenceState {
  /**
   * Id and name are taken from the verified editor token, never asserted by
   * the client.
   *
   * The colour, photo and username are the exceptions, because they are
   * account data the token does not carry. Little rests on them — a forged
   * colour draws that peer's own cursor differently, and a forged username
   * only labels that peer's own row in the @ list, whose mention still binds
   * to their id — and each is checked on arrival regardless.
   */
  readonly user: PresenceUser;
  /**
   * Pointer position in **world** coordinates, or null when the pointer is off
   * the canvas.
   *
   * World rather than screen because collaborators sit at different zoom and
   * pan: two people looking at the same rectangle must see each other's cursor
   * over that rectangle, not over the same screen pixel.
   */
  readonly cursor: PresencePoint | null;
  readonly selection: readonly string[];
  /**
   * Whether this peer is mid-laser-stroke right now.
   *
   * One bit rather than the trail itself. Awareness re-broadcasts a client's
   * whole record on every change, so shipping the points would resend a growing
   * array every frame; peers instead rebuild the trail from the cursor samples
   * already arriving on this record, and this flag says which of those samples
   * to join up.
   */
  readonly lasering: boolean;

  /**
   * The shape this peer is drawing right now, before they have finished it.
   *
   * A shape does not enter the document until it is committed, and for good
   * reason: every intermediate drag frame would otherwise become a permanent
   * Yjs operation, and undo would step back through all of them. But that also
   * meant a collaborator saw nothing at all until the mouse came up, which
   * makes drawing together feel like taking turns.
   *
   * So it travels here instead — visible while it happens, never persisted,
   * and gone by itself if the author's tab closes mid-gesture. On commit this
   * clears and the real shape arrives through the document.
   */
  readonly draft: Shape | null;

  /**
   * The words this peer is typing into a shape already on the board — a
   * topic, a text, an arrow's label — before they are committed.
   *
   * A draft cannot carry these: the shape is already in the document and
   * drawn on everyone's board, and a second copy of it on top would read as
   * the words doubled. So the shape is named instead, and each board draws it
   * holding what is being typed, letter by letter.
   */
  readonly typing: PresenceTyping | null;

  readonly camera: PresenceCamera | null;
  /** Paired with `camera`: the follower needs both to reconstruct a viewport. */
  readonly screen: PresenceScreen | null;
  /** The user id this client is following, if any. */
  readonly following: string | null;
  /** The slides this peer is presenting, or null when they aren't. */
  readonly presenting: PresencePresenting | null;
  /**
   * The presentation this peer is following: its `startedAt`, as its
   * presenter sent it. Null when they follow none, which is also what a peer
   * on an older build sends. Lets a presenter see who is watching.
   */
  readonly watching: number | null;
  /** This peer as a phone remote: its last signed press, or null. */
  readonly remote: PresenceRemote | null;
  readonly activity: PresenceActivity;
  /** Author's clock. Liveness only — never used to order anything. */
  readonly lastActive: number;
}

/** A remote peer: their state plus the transport id it arrived under. */
export interface Peer extends PresenceState {
  readonly clientId: number;
}

/**
 * Stop drawing a peer whose record is older than this.
 *
 * The awareness protocol expires an entry roughly 30s after an unclean
 * disconnect, which leaves a frozen cursor on the board long enough to read as
 * a live person. Clients re-stamp `lastActive` on a heartbeat well inside this
 * window, so a peer who is present but simply still is never dropped.
 */
export const PEER_STALE_AFTER_MS = 15_000;

const ACTIVITIES: readonly PresenceActivity[] = ['active', 'idle', 'away'];

/** Longest display name we will render. Bounds text measurement cost. */
const MAX_NAME_LENGTH = 64;

/**
 * Whether a peer's photo token is one we would ask our own API about.
 *
 * The shape is checked rather than trusted: this goes into a request path, and
 * hex of a bounded length is the whole vocabulary a real one uses. Anything
 * else reads as no photo, which costs that peer an initial and nothing more.
 */
function isAvatarVersion(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8,32}$/.test(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parsePoint(raw: unknown): PresencePoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const { x, y } = raw as { x?: unknown; y?: unknown };
  if (!isFiniteNumber(x) || !isFiniteNumber(y)) return null;
  return { x, y };
}

function parseCamera(raw: unknown): PresenceCamera | null {
  if (!raw || typeof raw !== 'object') return null;
  const { x, y, zoom } = raw as { x?: unknown; y?: unknown; zoom?: unknown };
  // A zoom of zero would divide by zero when reconstructing their viewport.
  if (!isFiniteNumber(x) || !isFiniteNumber(y) || !isFiniteNumber(zoom) || zoom <= 0) return null;
  return { x, y, zoom };
}

function parsePresenting(raw: unknown): PresencePresenting | null {
  if (!raw || typeof raw !== 'object') return null;
  const { slideId, step, startedAt } = raw as {
    slideId?: unknown;
    step?: unknown;
    startedAt?: unknown;
  };
  if (typeof slideId !== 'string' || slideId.length === 0 || slideId.length > 128) return null;
  if (!isFiniteNumber(step) || !Number.isInteger(step) || step < 0 || step > 9999) return null;
  if (!isFiniteNumber(startedAt)) return null;
  return { slideId, step, startedAt };
}

const REMOTE_COMMANDS = ['next', 'previous'] as const;

function parseRemote(raw: unknown): PresenceRemote | null {
  if (!raw || typeof raw !== 'object') return null;
  const { at, command, proof } = raw as { at?: unknown; command?: unknown; proof?: unknown };
  if (!isFiniteNumber(at) || at < 0) return null;
  if (command !== null && !REMOTE_COMMANDS.includes(command as 'next')) return null;
  if (typeof proof !== 'string' || !/^[0-9a-f]{16,128}$/.test(proof)) return null;
  return { at, command: command as PresenceRemote['command'], proof };
}

function parseScreen(raw: unknown): PresenceScreen | null {
  if (!raw || typeof raw !== 'object') return null;
  const { width, height } = raw as { width?: unknown; height?: unknown };
  if (!isFiniteNumber(width) || !isFiniteNumber(height)) return null;
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

/**
 * The id every parsed draft is given.
 *
 * A draft is never inserted anywhere, only drawn, so it needs an id purely to
 * be a `Shape` at all. Deliberately constant rather than generated: parsing
 * runs on every awareness frame, and a fresh id each time would defeat any
 * caching downstream that keys on it. Drafts from different peers never meet —
 * each is drawn from its own peer record.
 */
const DRAFT_ID = 'peer-draft';

/**
 * Validate a peer's in-progress shape.
 *
 * Routed through the same sanitizer a board file goes through, for the same
 * reason: this is a plain object authored by another browser. A peer running
 * modified code could otherwise put a NaN width or a string where a point list
 * belongs straight into the renderer's geometry maths.
 */
function parseDraft(raw: unknown): Shape | null {
  if (raw === null || raw === undefined) return null;
  return sanitizeShape(raw, () => DRAFT_ID);
}

/** Longer than anyone types into one shape; past it, the words are not shown live. */
const MAX_TYPING_LENGTH = 20_000;
const MAX_SHAPE_ID_LENGTH = 200;

/** A peer's words in progress, or nothing if they are not a shape id and a string. */
function parseTyping(raw: unknown): PresenceTyping | null {
  if (!raw || typeof raw !== 'object') return null;
  const { shapeId, text, cell } = raw as Record<string, unknown>;
  if (typeof shapeId !== 'string' || shapeId === '' || shapeId.length > MAX_SHAPE_ID_LENGTH) {
    return null;
  }
  if (typeof text !== 'string' || text.length > MAX_TYPING_LENGTH) return null;
  return {
    shapeId,
    text,
    ...(typeof cell === 'string' && cell.length <= MAX_SHAPE_ID_LENGTH * 2 && { cell }),
  };
}

/**
 * Validate an incoming presence payload, or reject it.
 *
 * This is a trust boundary. Every field is authored by another browser, so a
 * peer running modified code can put anything here: a NaN coordinate
 * propagates into transform maths and silently blanks the cursor layer, an
 * unbounded name string stalls text layout. Returns null rather than throwing —
 * one malformed peer must not take the board down for everyone else.
 */
export function parsePresenceState(raw: unknown): PresenceState | null {
  if (!raw || typeof raw !== 'object') return null;

  const candidate = raw as Record<string, unknown>;
  const user = candidate.user as
    | { id?: unknown; name?: unknown; color?: unknown; avatar?: unknown; username?: unknown }
    | undefined;
  if (!user || typeof user.id !== 'string' || user.id.length === 0) return null;

  const name = typeof user.name === 'string' ? user.name : '';
  const activity = candidate.activity as PresenceActivity;

  return {
    user: {
      id: user.id,
      // Trimmed here rather than at the draw call: the renderer measures text
      // before it clips, so an unbounded string is a cost, not just ugly.
      name: name.slice(0, MAX_NAME_LENGTH),
      // Anything that is not a palette name reads as no choice at all, which
      // is also what a peer on an older build sends.
      color: isCursorColor(user.color) ? user.color : null,
      avatar: isAvatarVersion(user.avatar) ? user.avatar : null,
      username: isUsername(user.username) ? user.username : null,
    },
    cursor: parsePoint(candidate.cursor),
    selection: Array.isArray(candidate.selection)
      ? candidate.selection.filter((id): id is string => typeof id === 'string')
      : [],
    // Anything other than an explicit `true` means not lasering. A peer on an
    // older build simply omits it, and reading that as "no" is correct.
    lasering: candidate.lasering === true,
    draft: parseDraft(candidate.draft),
    typing: parseTyping(candidate.typing),
    camera: parseCamera(candidate.camera),
    screen: parseScreen(candidate.screen),
    following: typeof candidate.following === 'string' ? candidate.following : null,
    // A peer on an older build sends none, which reads as not presenting.
    presenting: parsePresenting(candidate.presenting),
    watching: isFiniteNumber(candidate.watching) ? candidate.watching : null,
    remote: parseRemote(candidate.remote),
    activity: ACTIVITIES.includes(activity) ? activity : 'active',
    lastActive: isFiniteNumber(candidate.lastActive) ? candidate.lastActive : 0,
  };
}

/** Whether a peer's record is fresh enough to draw. */
export function isPeerFresh(peer: Peer, now: number): boolean {
  // A zero timestamp means the peer never stamped one; trust the transport's
  // own expiry rather than hiding them immediately.
  if (peer.lastActive === 0) return true;
  return now - peer.lastActive <= PEER_STALE_AFTER_MS;
}

/** First code point of a name, capitalized — the avatar fallback. */
export function presenceInitial(name: string): string {
  // codePointAt, not [0]: a name starting with an emoji or any non-BMP
  // character would otherwise be sliced through the middle of a surrogate pair.
  const first = name.trim().codePointAt(0);
  return (first ? String.fromCodePoint(first) : '?').toUpperCase();
}
