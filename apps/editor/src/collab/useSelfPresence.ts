import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  simplifyPoints,
  type PresenceActivity,
  type PresenceCamera,
  type PresencePresenting,
  type PresenceRemote,
  type PresenceScreen,
  type PresenceTyping,
  type Shape,
} from '@canvasflow/canvas-engine';
import type { CursorColor } from '@canvasflow/types';
import type { PresenceChannel } from './PresenceChannel';
import type { EditorUser } from '../auth/token';

/**
 * How often a connected client re-stamps its record.
 *
 * Peers stop drawing a cursor whose record has gone stale, which is what
 * prevents a ghost lingering after an unclean disconnect. Without a heartbeat
 * that same rule would erase someone who is present and connected but simply
 * has not moved — reading the board is not the same as having left. Kept well
 * inside the stale window so a couple of dropped beats are survivable.
 */
const HEARTBEAT_MS = 5_000;

/**
 * How hard to decimate an in-progress freehand stroke before publishing it.
 *
 * Awareness resends a client's whole record on every change, so a growing
 * points array is resent in full on every frame of the stroke — the cost the
 * laser pointer was designed to avoid by sending a flag instead of a trail.
 * A draft cannot do that, because unlike the laser there is no cursor stream
 * to rebuild the shape from.
 *
 * Coarser than the tolerance used for a committed stroke: this is a preview
 * that lives for the length of one gesture and is replaced by the real thing
 * the moment the pen lifts, so fidelity matters far less than staying small.
 */
const DRAFT_SIMPLIFY_TOLERANCE = 2;

/**
 * Trim a shape down to what is worth putting on the wire.
 *
 * Every other kind is a handful of numbers and already bounded; only freehand
 * grows as it is drawn.
 */
function forBroadcast(shape: Shape | null): Shape | null {
  if (!shape) return null;
  if (shape.kind !== 'freehand') return shape;
  return { ...shape, points: simplifyPoints(shape.points, DRAFT_SIMPLIFY_TOLERANCE) };
}

interface UseSelfPresenceOptions {
  channel: PresenceChannel | null;
  user: EditorUser | null;
  /**
   * The colour this account chose, or null to keep the one its id lands on.
   *
   * Unlike the rest of the identity this does not come from the token — it is
   * account data, read from the profile route.
   */
  cursorColor: CursorColor | null;
  /**
   * The version of this account's uploaded photo, or null.
   *
   * Null for a provider's avatar as well as for no photo at all — the board
   * draws only a picture somebody chose.
   */
  avatarVersion: string | null;
  /**
   * The username this account chose, or null. Account data like the colour,
   * from the profile route, so others can find this person in the @ list.
   */
  username: string | null;
  activity: PresenceActivity;
  /** Live camera and viewport, published only while someone follows us. */
  camera: PresenceCamera;
  screen: PresenceScreen;
  /** Who we are following, if anyone. */
  following: string | null;
}

export interface SelfPresence {
  /** World-space pointer position, or null when it leaves the canvas. */
  readonly setCursor: (point: { x: number; y: number } | null) => void;
  readonly setSelection: (ids: readonly string[]) => void;
  /**
   * Whether we are mid-laser-stroke.
   *
   * Peers rebuild the trail from the cursor stream already on this record, so
   * this only has to mark where a stroke starts and stops — two writes per
   * gesture, not one per point.
   */
  readonly setLasering: (active: boolean) => void;
  /**
   * The shape being drawn right now, or null once it is committed or abandoned.
   *
   * Safe to call on every pointer move; writes are coalesced to one per frame.
   */
  readonly setDraft: (shape: Shape | null) => void;
  /**
   * The words being typed into a shape already on the board, or null once
   * they are committed or abandoned. Each change goes out as it is made, so
   * everyone sees them arrive letter by letter.
   */
  readonly setTyping: (typing: PresenceTyping | null) => void;
  /**
   * The slides being presented from here — the slide on screen and the steps
   * in — or null when they aren't. Others offered to join follow it.
   */
  readonly setPresenting: (presenting: PresencePresenting | null) => void;
  /**
   * The presentation followed from here — its presenter's `startedAt` — or
   * null when none is. The presenter sees who is watching from it.
   */
  readonly setWatching: (startedAt: number | null) => void;
  /** This client as a phone remote: its last signed press, or null. */
  readonly setRemote: (remote: PresenceRemote | null) => void;
}

/**
 * Publishes this client's presence.
 *
 * Split from the subscribing side so the two rates stay independent: this
 * writes at pointer rate, while the roster it feeds changes only when someone
 * joins or leaves.
 */
export function useSelfPresence({
  channel,
  user,
  cursorColor,
  avatarVersion,
  username,
  activity,
  camera,
  screen,
  following,
}: UseSelfPresenceOptions): SelfPresence {
  // Written through refs so the callbacks below stay referentially stable —
  // they are wired into pointer handlers, and a new identity every render would
  // rebind the canvas listeners continuously.
  const cursorRef = useRef<{ x: number; y: number } | null>(null);
  const selectionRef = useRef<readonly string[]>([]);
  const laseringRef = useRef(false);
  const frameRef = useRef<number | null>(null);
  const draftRef = useRef<Shape | null>(null);
  const draftFrameRef = useRef<number | null>(null);
  const typingRef = useRef<PresenceTyping | null>(null);
  const presentingRef = useRef<PresencePresenting | null>(null);
  const watchingRef = useRef<number | null>(null);
  const remoteRef = useRef<PresenceRemote | null>(null);

  const followedRef = useRef(false);

  // Read through a ref so that choosing a colour does not re-run the identity
  // publish below; the effect after it carries the change on its own, without
  // resetting the rest of the record.
  const cursorColorRef = useRef(cursorColor);
  cursorColorRef.current = cursorColor;

  const avatarVersionRef = useRef(avatarVersion);
  avatarVersionRef.current = avatarVersion;

  const usernameRef = useRef(username);
  usernameRef.current = username;

  // Read by the identity publish below, which runs again whenever the token is
  // reminted — a few minutes apart, and now also the moment a name is saved.
  // Taking these from refs is what stops that republish from posting stale
  // defaults over them: a follower whose record was reset to `following: null`
  // stops being counted as one, and the person they follow stops publishing the
  // camera that was moving their board.
  const activityRef = useRef(activity);
  activityRef.current = activity;

  const followingRef = useRef(following);
  followingRef.current = following;

  useEffect(() => {
    if (!channel || !user) return;
    return channel.subscribe((peers) => {
      followedRef.current = peers.some((peer) => peer.following === user.id);
    });
  }, [channel, user]);

  // Identity is rebuilt whenever the connection is replaced: a reconnect issues
  // a fresh awareness client id, so the record must be re-published or peers
  // see nothing until the next cursor move.
  useEffect(() => {
    if (!channel || !user) return;

    channel.publish({
      user: {
        id: user.id,
        name: user.name,
        color: cursorColorRef.current,
        avatar: avatarVersionRef.current,
        username: usernameRef.current,
      },
      cursor: cursorRef.current,
      selection: selectionRef.current,
      lasering: false,
      draft: null,
      typing: typingRef.current,
      camera: null,
      screen: null,
      following: followingRef.current,
      presenting: presentingRef.current,
      watching: watchingRef.current,
      remote: remoteRef.current,
      activity: activityRef.current,
      lastActive: Date.now(),
    });

    const heartbeat = window.setInterval(() => {
      channel.patch({});
    }, HEARTBEAT_MS);

    return () => window.clearInterval(heartbeat);
  }, [channel, user]);

  // A colour, photo or username chosen in settings reaches everyone on the
  // board at once rather than at the next reconnect: the record is already
  // published, so this edits the identity on it in place.
  useEffect(() => {
    const local = channel?.getLocal();
    if (!channel || !local) return;
    if (
      local.user.color === cursorColor &&
      local.user.avatar === avatarVersion &&
      local.user.username === username
    ) {
      return;
    }
    channel.patch({ user: { ...local.user, color: cursorColor, avatar: avatarVersion, username } });
  }, [channel, cursorColor, avatarVersion, username]);

  useEffect(() => {
    channel?.patch({ activity });
  }, [channel, activity]);

  useEffect(() => {
    channel?.patch({ following });
  }, [channel, following]);

  // The camera changes on every pan and zoom frame, so this effect would be
  // extremely hot if it published unconditionally. It doesn't: without a
  // follower there is nothing on the wire.
  useEffect(() => {
    if (!channel) return;
    if (!followedRef.current) {
      if (channel.getLocal()?.camera) channel.patch({ camera: null, screen: null });
      return;
    }
    channel.patch({ camera, screen });
  }, [channel, camera, screen]);

  const flushCursor = useCallback(() => {
    frameRef.current = null;
    channel?.patch({ cursor: cursorRef.current });
  }, [channel]);

  /**
   * Coalesced to one write per animation frame.
   *
   * A pointer can fire faster than the display refreshes, and a fixed-interval
   * throttle sends positions the user has already moved away from. Aligning to
   * the frame sends the newest and drops the rest.
   */
  const setCursor = useCallback(
    (point: { x: number; y: number } | null) => {
      cursorRef.current = point;
      if (frameRef.current === null) {
        frameRef.current = requestAnimationFrame(flushCursor);
      }
    },
    [flushCursor],
  );

  const setSelection = useCallback(
    (ids: readonly string[]) => {
      const previous = selectionRef.current;
      if (previous.length === ids.length && previous.every((id, i) => id === ids[i])) return;
      selectionRef.current = [...ids];
      channel?.patch({ selection: selectionRef.current });
    },
    [channel],
  );

  /**
   * Published immediately rather than coalesced with the cursor.
   *
   * The flag brackets a stroke, so a frame's delay on the leading edge would
   * drop the first point of every peer's copy, and on the trailing edge would
   * join the end of one gesture to the start of the next.
   */
  const setLasering = useCallback(
    (active: boolean) => {
      if (laseringRef.current === active) return;
      laseringRef.current = active;
      channel?.patch({ lasering: active });
    },
    [channel],
  );

  const flushDraft = useCallback(() => {
    draftFrameRef.current = null;
    channel?.patch({ draft: draftRef.current });
  }, [channel]);

  const setDraft = useCallback(
    (shape: Shape | null) => {
      // Clearing goes out immediately rather than waiting for a frame. The
      // committed shape is already on its way through the document, and a
      // draft that outlives it by even one frame draws the same thing twice.
      if (shape === null) {
        if (draftRef.current === null) return;
        draftRef.current = null;
        if (draftFrameRef.current !== null) {
          cancelAnimationFrame(draftFrameRef.current);
          draftFrameRef.current = null;
        }
        channel?.patch({ draft: null });
        return;
      }

      // Same reasoning as the cursor: a pointer outruns the display, so send
      // the newest state per frame and drop what it moved past.
      draftRef.current = forBroadcast(shape);
      if (draftFrameRef.current === null) {
        draftFrameRef.current = requestAnimationFrame(flushDraft);
      }
    },
    [channel, flushDraft],
  );

  // Sent as it comes rather than once a frame: keys arrive far slower than a
  // pointer moves, and a letter held back would be one the others miss seeing.
  const setTyping = useCallback(
    (typing: PresenceTyping | null) => {
      const previous = typingRef.current;
      if (previous?.shapeId === typing?.shapeId && previous?.text === typing?.text) return;
      typingRef.current = typing;
      channel?.patch({ typing });
    },
    [channel],
  );

  // Sent as it changes: a slide turned or a step brought in reaches everyone
  // watching at once.
  const setPresenting = useCallback(
    (presenting: PresencePresenting | null) => {
      const previous = presentingRef.current;
      if (
        previous?.slideId === presenting?.slideId &&
        previous?.step === presenting?.step &&
        previous?.startedAt === presenting?.startedAt
      ) {
        return;
      }
      presentingRef.current = presenting;
      channel?.patch({ presenting });
    },
    [channel],
  );

  const setWatching = useCallback(
    (startedAt: number | null) => {
      if (watchingRef.current === startedAt) return;
      watchingRef.current = startedAt;
      channel?.patch({ watching: startedAt });
    },
    [channel],
  );

  // Kept for the first publish too: a phone's hello can come before it.
  const setRemote = useCallback(
    (remote: PresenceRemote | null) => {
      remoteRef.current = remote;
      channel?.patch({ remote });
    },
    [channel],
  );

  useEffect(
    () => () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      if (draftFrameRef.current !== null) cancelAnimationFrame(draftFrameRef.current);
    },
    [],
  );

  return useMemo(
    () => ({
      setCursor,
      setSelection,
      setLasering,
      setDraft,
      setTyping,
      setPresenting,
      setWatching,
      setRemote,
    }),
    [
      setCursor,
      setSelection,
      setLasering,
      setDraft,
      setTyping,
      setPresenting,
      setWatching,
      setRemote,
    ],
  );
}
