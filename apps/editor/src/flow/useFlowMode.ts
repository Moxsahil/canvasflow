import { useCallback, useMemo, useRef, useState } from 'react';
import {
  buildFlowGraph,
  stageFlow,
  type FlowGraph,
  type FlowWave,
  type Shape,
} from '@canvasflow/canvas-engine';
import type { Point } from '../machine/tool-machine.types';
import { tapDragSlopFor } from '../pointer/usePointerEvents';
import {
  FLOW_REACH_COARSE,
  FLOW_REACH_MOUSE,
  flowArrowAt,
  flowArrows,
  type FlowArrow,
  type FlowSpeed,
} from './flow-arrows';

/**
 * Flow mode: the board played as a flow, packets running along its arrows
 * from the shapes nothing leads into, and a click on an arrow breaking it to
 * show what stops downstream.
 *
 * Only ever on this screen. Nothing about it is written to the board — which
 * arrows are broken, how fast it runs, whether it is on — so two people can
 * each play the same board their own way, and leaving it leaves the board
 * exactly as it was.
 *
 * The editor stays as it is around it. Only a press on the board belongs to
 * the flow: it moves the board or, if it comes up where it went down, breaks
 * or repairs the arrow under it. Picking a tool goes back to editing.
 */

interface FlowModeOptions {
  /** The board's shapes, as they stand. */
  shapes: readonly Shape[];
  /** Read when the mode is asked for, to see whether there is anything to play. */
  getShapes: () => readonly Shape[];
  /** The view, for how far a press may land from an arrow. */
  zoom: number;
  /** Start still, to be played on request: Settings asks for less motion. */
  reduceMotion: boolean;
  /** Asked for on a board with no arrow to play. */
  onNothingToPlay: () => void;
  /** Move the board by this many screen pixels, as a drag does. */
  onPan: (dx: number, dy: number) => void;
}

export interface FlowMode {
  readonly on: boolean;
  readonly playing: boolean;
  readonly speed: FlowSpeed;
  readonly wave: FlowWave;
  readonly arrows: ReadonlyMap<string, FlowArrow>;
  readonly shapesById: ReadonlyMap<string, Shape>;
  /** The flow's clock, in stages; see `advanceFlowClock`. Read and moved by the layer. */
  readonly clockRef: React.MutableRefObject<number>;
  /** The arrow under the pointer, which a click would break or repair. */
  readonly hoveredArrowId: string | null;
  /** A press is moving the board. */
  readonly dragging: boolean;
  enter: () => void;
  exit: () => void;
  togglePlaying: () => void;
  setSpeed: (speed: FlowSpeed) => void;
  toggleArrow: (arrowId: string) => void;
  repairAll: () => void;
  /** The board's own pointer handlers, as the canvas calls them; see CanvasStack. */
  pointerDown: (
    point: Point,
    screen: Point,
    button: number,
    shiftKey: boolean,
    snapOverride: boolean,
    pointerType: string,
  ) => void;
  pointerMove: (point: Point, screen: Point, delta: Point) => void;
  pointerUp: (point: Point, screen: Point) => void;
  /** The press is over without being a click: taken by the system, or by a second finger. */
  pointerCancel: () => void;
  hover: (point: Point | null) => void;
  /** Space plays and pauses: once a press, however long it is held. */
  spaceDown: () => void;
  spaceUp: () => void;
}

const NO_SHAPES: readonly Shape[] = [];
const NO_BREAKS: ReadonlySet<string> = new Set();

interface Press {
  readonly screen: Point;
  readonly pointerType: string;
  moved: boolean;
}

/** Whether the system asks for less motion, whatever the editor's own setting says. */
function systemReducesMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

export function useFlowMode({
  shapes,
  getShapes,
  zoom,
  reduceMotion,
  onNothingToPlay,
  onPan,
}: FlowModeOptions): FlowMode {
  const [on, setOn] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<FlowSpeed>(1);
  const [broken, setBroken] = useState<ReadonlySet<string>>(NO_BREAKS);
  const [hoveredArrowId, setHoveredArrowId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const clockRef = useRef(0);
  const pressRef = useRef<Press | null>(null);
  const spaceHeldRef = useRef(false);

  // Worked out only while the mode is on: off, the board pays nothing for it.
  const shown = on ? shapes : NO_SHAPES;
  const shapesById = useMemo(() => new Map(shown.map((shape) => [shape.id, shape])), [shown]);
  const graph: FlowGraph = useMemo(() => buildFlowGraph(shown), [shown]);
  const arrows = useMemo(() => flowArrows(graph, shapesById), [graph, shapesById]);
  const wave = useMemo(() => stageFlow(graph, broken), [graph, broken]);

  const enter = useCallback(() => {
    if (buildFlowGraph(getShapes()).hops.length === 0) {
      onNothingToPlay();
      return;
    }
    clockRef.current = 0;
    setBroken(NO_BREAKS);
    setPlaying(!(reduceMotion || systemReducesMotion()));
    setHoveredArrowId(null);
    setDragging(false);
    pressRef.current = null;
    setOn(true);
  }, [getShapes, onNothingToPlay, reduceMotion]);

  const exit = useCallback(() => {
    pressRef.current = null;
    setDragging(false);
    setHoveredArrowId(null);
    setBroken(NO_BREAKS);
    setOn(false);
  }, []);

  const togglePlaying = useCallback(() => setPlaying((was) => !was), []);

  // A break or a repair starts the wave again, so what it changed is the
  // first thing the next wave shows.
  const toggleArrow = useCallback((arrowId: string) => {
    setBroken((was) => {
      const next = new Set(was);
      if (!next.delete(arrowId)) next.add(arrowId);
      return next;
    });
    clockRef.current = 0;
  }, []);

  const repairAll = useCallback(() => {
    setBroken(NO_BREAKS);
    clockRef.current = 0;
  }, []);

  const pointerDown = useCallback(
    (
      _point: Point,
      screen: Point,
      button: number,
      _shiftKey: boolean,
      _snapOverride: boolean,
      pointerType: string = 'mouse',
    ) => {
      pressRef.current = button === 0 ? { screen, pointerType, moved: false } : null;
    },
    [],
  );

  const pointerMove = useCallback(
    (_point: Point, screen: Point, delta: Point) => {
      const press = pressRef.current;
      if (!press) return;
      if (!press.moved) {
        const travelled = Math.hypot(screen.x - press.screen.x, screen.y - press.screen.y);
        if (travelled <= tapDragSlopFor(press.pointerType)) return;
        press.moved = true;
        setDragging(true);
        // The way it came from the press, which the steps below did not move.
        onPan(screen.x - press.screen.x - delta.x, screen.y - press.screen.y - delta.y);
      }
      onPan(delta.x, delta.y);
    },
    [onPan],
  );

  const pointerUp = useCallback(
    (point: Point) => {
      const press = pressRef.current;
      pressRef.current = null;
      setDragging(false);
      if (!press || press.moved) return;
      const reach = (press.pointerType === 'mouse' ? FLOW_REACH_MOUSE : FLOW_REACH_COARSE) / zoom;
      const arrowId = flowArrowAt(arrows, point, reach);
      if (arrowId) toggleArrow(arrowId);
    },
    [arrows, zoom, toggleArrow],
  );

  const pointerCancel = useCallback(() => {
    pressRef.current = null;
    setDragging(false);
  }, []);

  const hover = useCallback(
    (point: Point | null) => {
      const id = point ? flowArrowAt(arrows, point, FLOW_REACH_MOUSE / zoom) : null;
      setHoveredArrowId((was) => (was === id ? was : id));
    },
    [arrows, zoom],
  );

  const spaceDown = useCallback(() => {
    if (spaceHeldRef.current) return;
    spaceHeldRef.current = true;
    setPlaying((was) => !was);
  }, []);
  const spaceUp = useCallback(() => {
    spaceHeldRef.current = false;
  }, []);

  return {
    on,
    playing,
    speed,
    wave,
    arrows,
    shapesById,
    clockRef,
    hoveredArrowId,
    dragging,
    enter,
    exit,
    togglePlaying,
    setSpeed,
    toggleArrow,
    repairAll,
    pointerDown,
    pointerMove,
    pointerUp,
    pointerCancel,
    hover,
    spaceDown,
    spaceUp,
  };
}
