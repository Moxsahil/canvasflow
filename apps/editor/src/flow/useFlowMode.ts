import { useCallback, useMemo, useRef, useState } from 'react';
import {
  buildFlowGraph,
  shapeContainsPoint,
  choicesForRound,
  stageFlow,
  waveStageAt,
  withNextKept,
  type FaultKind,
  type FlowChoices,
  type FlowGraph,
  type FlowWave,
  type Shape,
  type SimFaults,
} from '@canvasflow/canvas-engine';
import type { Point } from '../machine/tool-machine.types';
import type { ScenarioSetup } from './flow-scenarios';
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
 * or repairs the arrow under it — or, on a decision, keeps it on its next
 * answer. Picking a tool goes back to editing.
 *
 * The flow plays in rounds, one wave each. A decision not kept on an answer
 * takes its answers in turn, one a round, so every outcome of the drawing is
 * shown without anyone having to ask for it — and a round's route, its steps
 * and what it stops are that round's own.
 */

/**
 * What a click on the board would act on: an arrow, a decision's diamond, or
 * during a load test, a box whose settings it opens.
 */
export interface FlowTarget {
  readonly kind: 'arrow' | 'decision' | 'box';
  readonly id: string;
}

/**
 * What the panel beside the flow is showing: its steps, the load test's
 * checks, results or scenarios, or a box's settings.
 */
export type FlowPanel =
  | { readonly kind: 'steps' }
  | { readonly kind: 'checks' }
  | { readonly kind: 'results' }
  | { readonly kind: 'scenarios' }
  | { readonly kind: 'box'; readonly shapeId: string };

/** Where the flow is: the round, and the step of that round's wave, -1 while it rests. */
export interface FlowPlayhead {
  readonly round: number;
  readonly stage: number;
}

/**
 * Where the flow is, for whatever shows it — the list of steps, the line
 * under the controls — to follow without the editor around it drawing again
 * at every step. Set by the flow layer as it draws.
 */
export interface FlowPlayheadStore {
  get: () => FlowPlayhead;
  set: (round: number, stage: number) => void;
  subscribe: (listener: () => void) => () => void;
}

/** The flow's clock: the round it is on, and how far into that round's wave, in stages. */
export interface FlowClock {
  round: number;
  phase: number;
}

function createPlayheadStore(): FlowPlayheadStore {
  let playhead: FlowPlayhead = { round: 0, stage: -1 };
  const listeners = new Set<() => void>();
  return {
    get: () => playhead,
    set: (round, stage) => {
      if (round === playhead.round && stage === playhead.stage) return;
      playhead = { round, stage };
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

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
  readonly graph: FlowGraph;
  /** A round's wave: the route its decisions' answers make, with the breaks. */
  readonly waveFor: (round: number) => FlowWave;
  /** The answers decisions are kept on; the rest take turns. */
  readonly kept: FlowChoices;
  /** The arrows broken, by id. */
  readonly broken: ReadonlySet<string>;
  readonly arrows: ReadonlyMap<string, FlowArrow>;
  readonly shapesById: ReadonlyMap<string, Shape>;
  /** The flow's clock; read and moved by the layer. */
  readonly clockRef: React.MutableRefObject<FlowClock>;
  /** What is under the pointer, which a click would act on. */
  readonly hovered: FlowTarget | null;
  /** Where the flow is, as the layer draws it. */
  readonly playhead: FlowPlayheadStore;
  /** Goes up when a paused flow has to be drawn again: a jump to another step. */
  readonly redraw: number;
  /** Whether the list of steps is open. */
  readonly stepsOpen: boolean;
  /** What the panel beside the flow is showing, if it is open. */
  readonly panel: FlowPanel | null;
  /** Whether the flow is run as a load test, with numbers on its boxes. */
  readonly loadTest: boolean;
  /** How much traffic the load test sends in, as a multiple of what its sources send. */
  readonly traffic: number;
  /** What the load test is trying going wrong, box by box: only on this screen. */
  readonly faults: SimFaults;
  /** What is tried on the system as things stand: what a scenario would keep. */
  readonly setup: ScenarioSetup;
  /** A press is moving the board. */
  readonly dragging: boolean;
  enter: () => void;
  exit: () => void;
  togglePlaying: () => void;
  setSpeed: (speed: FlowSpeed) => void;
  toggleArrow: (arrowId: string) => void;
  /** Try a fault on a box, or mend it if it is being tried already. */
  toggleFault: (shapeId: string, kind: FaultKind) => void;
  /** Mend every arrow broken, and every fault tried. */
  repairAll: () => void;
  /** Put a scenario's setup in place of whatever is tried now. */
  applySetup: (setup: ScenarioSetup) => void;
  /** Keep a decision on its next answer, or once on its last, back to taking turns. */
  nextAnswer: (decisionId: string) => void;
  toggleSteps: () => void;
  openPanel: (panel: FlowPanel | null) => void;
  toggleLoadTest: () => void;
  setTraffic: (traffic: number) => void;
  /** Pause on this step of the round the flow is on, its packets halfway along. */
  goToStep: (stage: number) => void;
  /** Pause on the step before or after the one the flow is on, into the next or last round past either end. */
  stepBy: (delta: -1 | 1) => void;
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
const NO_CHOICES: FlowChoices = new Map();
const NO_FAULTS: SimFaults = new Map();

/** The flow's clock at the start of its first round. */
const START: FlowClock = { round: 0, phase: 0 };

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
  const [kept, setKept] = useState<FlowChoices>(NO_CHOICES);
  const [hovered, setHovered] = useState<FlowTarget | null>(null);
  const [dragging, setDragging] = useState(false);
  const [panel, setPanel] = useState<FlowPanel | null>(null);
  const [loadTest, setLoadTest] = useState(false);
  const [traffic, setTraffic] = useState(1);
  const [faults, setFaults] = useState<SimFaults>(NO_FAULTS);
  const [redraw, setRedraw] = useState(0);
  const [playhead] = useState(createPlayheadStore);
  const clockRef = useRef<FlowClock>({ ...START });
  const pressRef = useRef<Press | null>(null);
  const spaceHeldRef = useRef(false);

  // Worked out only while the mode is on: off, the board pays nothing for it.
  const shown = on ? shapes : NO_SHAPES;
  const shapesById = useMemo(() => new Map(shown.map((shape) => [shape.id, shape])), [shown]);
  const graph: FlowGraph = useMemo(() => buildFlowGraph(shown), [shown]);
  const arrows = useMemo(() => flowArrows(graph, shapesById), [graph, shapesById]);
  // Each mix of answers is staged once, and the same wave handed back for
  // every round that takes it, so what shows a round can tell it has not changed.
  const waveFor = useMemo(() => {
    const waves = new Map<string, FlowWave>();
    return (round: number) => {
      const choices = choicesForRound(graph, kept, round);
      const key = [...choices].map(([decision, answer]) => `${decision}=${answer}`).join('\u0000');
      let wave = waves.get(key);
      if (!wave) {
        wave = stageFlow(graph, broken, choices);
        waves.set(key, wave);
      }
      return wave;
    };
  }, [graph, broken, kept]);

  const enter = useCallback(() => {
    if (buildFlowGraph(getShapes()).hops.length === 0) {
      onNothingToPlay();
      return;
    }
    clockRef.current = { ...START };
    setBroken(NO_BREAKS);
    setKept(NO_CHOICES);
    setFaults(NO_FAULTS);
    setPlaying(!(reduceMotion || systemReducesMotion()));
    setHovered(null);
    setDragging(false);
    pressRef.current = null;
    setOn(true);
  }, [getShapes, onNothingToPlay, reduceMotion]);

  const exit = useCallback(() => {
    pressRef.current = null;
    setDragging(false);
    setHovered(null);
    setBroken(NO_BREAKS);
    setKept(NO_CHOICES);
    setFaults(NO_FAULTS);
    setPanel(null);
    setLoadTest(false);
    setOn(false);
  }, []);

  const togglePlaying = useCallback(() => setPlaying((was) => !was), []);

  // A break or a repair starts the round's wave again, so what it changed is
  // the first thing shown.
  const toggleArrow = useCallback((arrowId: string) => {
    setBroken((was) => {
      const next = new Set(was);
      if (!next.delete(arrowId)) next.add(arrowId);
      return next;
    });
    clockRef.current.phase = 0;
  }, []);

  const toggleFault = useCallback((shapeId: string, kind: FaultKind) => {
    setFaults((was) => {
      const kinds = new Set(was.get(shapeId));
      if (!kinds.delete(kind)) kinds.add(kind);
      const next = new Map(was);
      if (kinds.size > 0) next.set(shapeId, kinds);
      else next.delete(shapeId);
      return next;
    });
  }, []);

  const repairAll = useCallback(() => {
    setBroken(NO_BREAKS);
    setFaults(NO_FAULTS);
    clockRef.current.phase = 0;
  }, []);

  const setup: ScenarioSetup = useMemo(
    () => ({ traffic, faults, broken, kept }),
    [traffic, faults, broken, kept],
  );
  const applySetup = useCallback((next: ScenarioSetup) => {
    setTraffic(next.traffic);
    setFaults(next.faults);
    setBroken(next.broken);
    setKept(next.kept);
    clockRef.current.phase = 0;
    setRedraw((was) => was + 1);
  }, []);

  // So does a decision kept on another answer.
  const nextAnswer = useCallback(
    (decisionId: string) => {
      setKept(withNextKept(graph, kept, decisionId, clockRef.current.round));
      clockRef.current.phase = 0;
      setRedraw((was) => was + 1);
    },
    [graph, kept],
  );

  const stepsOpen = panel?.kind === 'steps';
  const toggleSteps = useCallback(
    () => setPanel((was) => (was?.kind === 'steps' ? null : { kind: 'steps' })),
    [],
  );
  const toggleLoadTest = useCallback(() => {
    setLoadTest((was) => {
      // A box's settings, the checks, the results, the scenarios and the
      // faults tried belong to the load test, and go with it.
      if (was) {
        setPanel((open) => (open?.kind === 'steps' ? open : null));
        setFaults(NO_FAULTS);
      }
      return !was;
    });
  }, []);

  const pauseOn = useCallback((round: number, stage: number) => {
    setPlaying(false);
    clockRef.current = { round, phase: stage + 0.5 };
    setRedraw((was) => was + 1);
  }, []);

  const goToStep = useCallback(
    (stage: number) => pauseOn(clockRef.current.round, stage),
    [pauseOn],
  );

  const stepBy = useCallback(
    (delta: -1 | 1) => {
      const { round, phase } = clockRef.current;
      const wave = waveFor(round);
      const current = waveStageAt(wave, phase);
      if (delta > 0) {
        // On from the last step, or from the rest after it, is the next round's first.
        if (current < 0 || current + 1 >= wave.stages) pauseOn(round + 1, 0);
        else pauseOn(round, current + 1);
      } else if (current < 0) {
        pauseOn(round, wave.stages - 1);
      } else if (current > 0) {
        pauseOn(round, current - 1);
      } else if (round > 0) {
        pauseOn(round - 1, waveFor(round - 1).stages - 1);
      } else {
        pauseOn(0, wave.stages - 1);
      }
    },
    [waveFor, pauseOn],
  );

  /** The decision whose diamond is under the point, if any. */
  const decisionAt = useCallback(
    (point: Point): string | null => {
      for (const id of graph.decisions.keys()) {
        const shape = shapesById.get(id);
        if (shape && shapeContainsPoint(shape, point.x, point.y)) return id;
      }
      return null;
    },
    [graph, shapesById],
  );

  /** During a load test, the box in the flow under the point, whose settings a click opens. */
  const boxAt = useCallback(
    (point: Point): string | null => {
      if (!loadTest) return null;
      let found: string | null = null;
      // The topmost: the last drawn, as the board draws them.
      for (const shape of shown) {
        if (shape.kind === 'arrow' || shape.kind === 'junction' || shape.kind === 'diamond')
          continue;
        if (!graph.outgoing.has(shape.id) && !graph.hops.some((hop) => hop.to === shape.id))
          continue;
        if (shapeContainsPoint(shape, point.x, point.y)) found = shape.id;
      }
      return found;
    },
    [loadTest, shown, graph],
  );

  /** What a click at the point would act on: an arrow first, as they meet a diamond or a box at its edge. */
  const targetAt = useCallback(
    (point: Point, reach: number): FlowTarget | null => {
      const arrowId = flowArrowAt(arrows, point, reach);
      if (arrowId) return { kind: 'arrow', id: arrowId };
      const decisionId = decisionAt(point);
      if (decisionId) return { kind: 'decision', id: decisionId };
      const boxId = boxAt(point);
      return boxId ? { kind: 'box', id: boxId } : null;
    },
    [arrows, decisionAt, boxAt],
  );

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
      // A press on the board takes the keys back from a flow button clicked
      // a moment ago, so the arrow keys step through the flow rather than
      // move along the buttons.
      const focused = document.activeElement;
      if (focused instanceof HTMLButtonElement && focused.closest('[data-flow-controls]')) {
        focused.blur();
      }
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
      const target = targetAt(point, reach);
      if (target?.kind === 'arrow') toggleArrow(target.id);
      else if (target?.kind === 'decision') nextAnswer(target.id);
      else if (target?.kind === 'box') setPanel({ kind: 'box', shapeId: target.id });
    },
    [targetAt, zoom, toggleArrow, nextAnswer],
  );

  const pointerCancel = useCallback(() => {
    pressRef.current = null;
    setDragging(false);
  }, []);

  const hover = useCallback(
    (point: Point | null) => {
      const target = point ? targetAt(point, FLOW_REACH_MOUSE / zoom) : null;
      setHovered((was) => (was?.kind === target?.kind && was?.id === target?.id ? was : target));
    },
    [targetAt, zoom],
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
    graph,
    waveFor,
    kept,
    broken,
    arrows,
    shapesById,
    clockRef,
    hovered,
    playhead,
    redraw,
    stepsOpen,
    panel,
    loadTest,
    traffic,
    faults,
    setup,
    dragging,
    enter,
    exit,
    togglePlaying,
    setSpeed,
    toggleArrow,
    toggleFault,
    repairAll,
    applySetup,
    nextAnswer,
    toggleSteps,
    openPanel: setPanel,
    toggleLoadTest,
    setTraffic,
    goToStep,
    stepBy,
    pointerDown,
    pointerMove,
    pointerUp,
    pointerCancel,
    hover,
    spaceDown,
    spaceUp,
  };
}
