import { describe, expect, it } from 'vitest';
import {
  advanceFlowClock,
  arrowFlowPath,
  buildFlowGraph,
  choicesForRound,
  decisionAnswer,
  FLOW_BACK_SUFFIX,
  FLOW_BROKEN_REACH,
  FLOW_MAX_FRAME_MS,
  FLOW_REST,
  FLOW_STAGE_MS,
  hopPaces,
  hopPoint,
  landingGlow,
  landingGlows,
  pacedDistance,
  packetProgress,
  pointAlongFlowPath,
  reversedFlowPath,
  sharedLength,
  stageFlow,
  waveStageAt,
  waveSteps,
  withNextKept,
  type FlowGraph,
  type FlowWave,
} from '../src/flow/index.js';
import { createArrow } from '../src/shapes/arrow.js';
import { createDiamond } from '../src/shapes/diamond.js';
import { createJunction } from '../src/shapes/junction.js';
import { createLine } from '../src/shapes/line.js';
import { createRectangle } from '../src/shapes/rectangle.js';
import type { ArrowBinding, ArrowShape, Shape } from '../src/shapes/shape.js';

const box = (id: string, extra: Partial<Shape> = {}): Shape =>
  ({ ...createRectangle({ id, x: 0, y: 0, width: 100, height: 50, seed: 1 }), ...extra }) as Shape;

const bind = (shapeId: string): ArrowBinding => ({
  shapeId,
  anchor: { x: 0.5, y: 0.5 },
  precise: true,
});

/** An arrow from one shape to another; null leaves that end loose. */
function arrow(
  id: string,
  from: string | null,
  to: string | null,
  extra: Partial<ArrowShape> = {},
): ArrowShape {
  return {
    ...createArrow({
      id,
      x: 0,
      y: 0,
      points: [
        [0, 0],
        [100, 0],
      ],
      seed: 1,
      startBinding: from ? bind(from) : null,
      endBinding: to ? bind(to) : null,
    }),
    ...extra,
  };
}

/** Boxes with these ids, then the arrows. */
const board = (ids: string[], ...arrows: ArrowShape[]): Shape[] => [
  ...ids.map((id) => box(id)),
  ...arrows,
];

const waveOf = (shapes: Shape[], broken: string[] = []): FlowWave =>
  stageFlow(buildFlowGraph(shapes), new Set(broken));

const stages = (wave: FlowWave): Record<string, number> =>
  Object.fromEntries(wave.hops.map((hop) => [hop.id, hop.stage]));

describe('buildFlowGraph', () => {
  it('makes each arrow a hop from its tail to its head, starting from what nothing leads into', () => {
    const graph = buildFlowGraph(
      board(['a', 'b', 'c'], arrow('ab', 'a', 'b'), arrow('bc', 'b', 'c')),
    );
    expect(graph.hops.map((hop) => [hop.id, hop.from, hop.to])).toEqual([
      ['ab', 'a', 'b'],
      ['bc', 'b', 'c'],
    ]);
    expect(graph.hops[0]).toMatchObject({ fromShapeId: 'a', toShapeId: 'b', reversed: false });
    expect(graph.sources).toEqual(['a']);
  });

  it('runs a two-headed arrow both ways, and a start-headed one backwards', () => {
    const graph = buildFlowGraph(
      board(
        ['a', 'b', 'c'],
        arrow('both', 'a', 'b', { startArrowhead: 'arrow' }),
        arrow('back', 'b', 'c', { startArrowhead: 'triangle', endArrowhead: 'none' }),
      ),
    );
    expect(graph.hops.map((hop) => [hop.id, hop.from, hop.to, hop.reversed])).toEqual([
      ['both', 'a', 'b', false],
      ['both' + FLOW_BACK_SUFFIX, 'b', 'a', true],
      ['back' + FLOW_BACK_SUFFIX, 'c', 'b', true],
    ]);
    expect(graph.hops.every((hop) => hop.arrowId === hop.id.split(':')[0])).toBe(true);
    expect(graph.sources).toEqual(['c']);
  });

  it('leaves out lines, arrows with no heads and hidden arrows', () => {
    const line = createLine({
      id: 'line',
      x: 0,
      y: 0,
      points: [
        [0, 0],
        [10, 0],
      ],
      seed: 1,
    }) as Shape;
    const graph = buildFlowGraph([
      ...board(
        ['a', 'b'],
        arrow('headless', 'a', 'b', { endArrowhead: 'none' }),
        arrow('hidden', 'a', 'b', { hidden: true }),
      ),
      line,
    ]);
    expect(graph.hops).toEqual([]);
    expect(graph.sources).toEqual([]);
  });

  it('gives an end attached to nothing a key of its own', () => {
    const graph = buildFlowGraph(board(['a'], arrow('in', null, 'a'), arrow('out', 'a', null)));
    expect(graph.hops.map((hop) => [hop.from, hop.to, hop.fromShapeId, hop.toShapeId])).toEqual([
      ['in:start', 'a', null, 'a'],
      ['a', 'out:end', 'a', null],
    ]);
    expect(graph.sources).toEqual(['in:start']);
  });

  it('treats an end attached to a shape that is gone, hidden or not attachable as loose', () => {
    const graph = buildFlowGraph([
      box('shown'),
      box('hidden', { hidden: true }),
      arrow('target', null, null),
      arrow('gone', 'shown', 'nowhere'),
      arrow('veiled', 'shown', 'hidden'),
      arrow('knot', 'shown', 'target'),
    ]);
    expect(graph.hops.map((hop) => hop.toShapeId)).toEqual([null, null, null, null]);
    expect(graph.hops.map((hop) => hop.to)).toEqual([
      'target:end',
      'gone:end',
      'veiled:end',
      'knot:end',
    ]);
  });

  it('starts a loop nothing leads into at the end its first arrow leaves', () => {
    const graph = buildFlowGraph(
      board(['a', 'b', 'c'], arrow('bc', 'b', 'c'), arrow('cb', 'c', 'b')),
    );
    expect(graph.sources).toEqual(['b']);
  });

  it('chooses no start for a loop that something leads into', () => {
    const graph = buildFlowGraph(
      board(['s', 'a', 'b'], arrow('ab', 'a', 'b'), arrow('ba', 'b', 'a'), arrow('sa', 's', 'a')),
    );
    expect(graph.sources).toEqual(['s']);
  });

  it('chooses one start for each separate loop', () => {
    const graph = buildFlowGraph(
      board(
        ['a', 'b', 'c', 'd'],
        arrow('ab', 'a', 'b'),
        arrow('ba', 'b', 'a'),
        arrow('cd', 'c', 'd'),
        arrow('dc', 'd', 'c'),
      ),
    );
    expect(graph.sources).toEqual(['a', 'c']);
  });
});

describe('stageFlow', () => {
  it('numbers the stages out from the sources, with a rest after the last', () => {
    const wave = waveOf(board(['a', 'b', 'c'], arrow('ab', 'a', 'b'), arrow('bc', 'b', 'c')));
    expect(stages(wave)).toEqual({ ab: 0, bc: 1 });
    expect(wave.stages).toBe(2);
    expect(wave.period).toBeCloseTo(2 + FLOW_REST);
    expect(wave).toMatchObject({ brokenArrows: 0, quietHops: 0 });
  });

  it('sends on from a shape at the earliest stage any way reaches it', () => {
    const wave = waveOf(
      board(
        ['a', 'b', 'd', 'e'],
        arrow('ab', 'a', 'b'),
        arrow('bd', 'b', 'd'),
        arrow('ad', 'a', 'd'),
        arrow('de', 'd', 'e'),
      ),
    );
    expect(stages(wave)).toEqual({ ab: 0, bd: 1, ad: 0, de: 1 });
    expect(wave.stages).toBe(2);
  });

  it('has one stage for a board with nothing to number', () => {
    const wave = waveOf([box('a')]);
    expect(wave.hops).toEqual([]);
    expect(wave.stages).toBe(1);
  });

  it('stops at a broken arrow, and quiets what is only reached through it', () => {
    const wave = waveOf(
      board(
        ['a', 'b', 'c', 'd'],
        arrow('ab', 'a', 'b'),
        arrow('bc', 'b', 'c'),
        arrow('cd', 'c', 'd'),
      ),
      ['bc'],
    );
    expect(stages(wave)).toEqual({ ab: 0, bc: 1, cd: -1 });
    expect(wave.hops.map((hop) => hop.broken)).toEqual([false, true, false]);
    expect(wave).toMatchObject({ stages: 2, brokenArrows: 1, quietHops: 1 });
  });

  it('keeps going past a broken arrow by any other way round it', () => {
    const wave = waveOf(
      board(
        ['a', 'b', 'c', 'd', 'e'],
        arrow('ab', 'a', 'b'),
        arrow('bd', 'b', 'd'),
        arrow('ac', 'a', 'c'),
        arrow('cd', 'c', 'd'),
        arrow('de', 'd', 'e'),
      ),
      ['bd'],
    );
    expect(stages(wave)).toEqual({ ab: 0, bd: 1, ac: 0, cd: 1, de: 2 });
    expect(wave.quietHops).toBe(0);
  });

  it('keeps a loop starting where it did when one of its arrows breaks', () => {
    const wave = waveOf(
      board(['a', 'b', 'c'], arrow('ab', 'a', 'b'), arrow('bc', 'b', 'c'), arrow('ca', 'c', 'a')),
      ['ab'],
    );
    expect(stages(wave)).toEqual({ ab: 0, bc: -1, ca: -1 });
    expect(wave.quietHops).toBe(2);
  });

  it('breaks a two-headed arrow both ways at once', () => {
    const wave = waveOf(
      board(
        ['a', 'b', 'c'],
        arrow('ab', 'a', 'b', { startArrowhead: 'arrow' }),
        arrow('bc', 'b', 'c'),
      ),
      ['ab'],
    );
    expect(wave.hops.map((hop) => [hop.id, hop.broken])).toEqual([
      ['ab', true],
      ['ab' + FLOW_BACK_SUFFIX, true],
      ['bc', false],
    ]);
    expect(wave.brokenArrows).toBe(1);
  });

  it('counts only broken arrows that are on the board', () => {
    const wave = waveOf(board(['a', 'b'], arrow('ab', 'a', 'b')), ['deleted-long-ago']);
    expect(wave.brokenArrows).toBe(0);
  });
});

describe('the clock', () => {
  it('moves a stage every FLOW_STAGE_MS at normal speed, faster or slower with the speed', () => {
    const frame = FLOW_MAX_FRAME_MS / 2;
    expect(advanceFlowClock(0, frame, 1)).toBeCloseTo(frame / FLOW_STAGE_MS);
    expect(advanceFlowClock(1, frame, 2)).toBeCloseTo(1 + (2 * frame) / FLOW_STAGE_MS);
    expect(advanceFlowClock(1, frame, 0.5)).toBeCloseTo(1 + (0.5 * frame) / FLOW_STAGE_MS);
  });

  it('moves no more than one frame’s worth however long it has been, and never back', () => {
    expect(advanceFlowClock(0, 60_000, 1)).toBeCloseTo(FLOW_MAX_FRAME_MS / FLOW_STAGE_MS);
    expect(advanceFlowClock(3, -500, 1)).toBe(3);
    expect(advanceFlowClock(3, 16, -1)).toBe(3);
  });
});

describe('packets', () => {
  const chain = waveOf(board(['a', 'b', 'c'], arrow('ab', 'a', 'b'), arrow('bc', 'b', 'c')));
  const [ab, bc] = chain.hops as [FlowWave['hops'][number], FlowWave['hops'][number]];

  it('puts a packet on a hop during its stage only', () => {
    expect(packetProgress(chain, ab, 0.25)).toBeCloseTo(0.25);
    expect(packetProgress(chain, bc, 0.25)).toBeNull();
    expect(packetProgress(chain, ab, 1.5)).toBeNull();
    expect(packetProgress(chain, bc, 1.5)).toBeCloseTo(0.5);
    expect(packetProgress(chain, bc, 2.5)).toBeNull();
  });

  it('starts the next wave after the rest', () => {
    expect(packetProgress(chain, ab, chain.period + 0.25)).toBeCloseTo(0.25);
    expect(packetProgress(chain, ab, 5 * chain.period + 0.75)).toBeCloseTo(0.75);
  });

  it('loses a broken arrow’s packet partway, and puts none on a quiet hop', () => {
    const broken = waveOf(board(['a', 'b', 'c'], arrow('ab', 'a', 'b'), arrow('bc', 'b', 'c')), [
      'ab',
    ]);
    const [lost, quiet] = broken.hops as [FlowWave['hops'][number], FlowWave['hops'][number]];
    expect(packetProgress(broken, lost, FLOW_BROKEN_REACH - 0.1)).toBeCloseTo(
      FLOW_BROKEN_REACH - 0.1,
    );
    expect(packetProgress(broken, lost, FLOW_BROKEN_REACH + 0.1)).toBeNull();
    for (let clock = 0; clock < broken.period; clock += 0.1) {
      expect(packetProgress(broken, quiet, clock)).toBeNull();
    }
  });
});

describe('landing glow', () => {
  const chain = waveOf(board(['a', 'b', 'c'], arrow('ab', 'a', 'b'), arrow('bc', 'b', 'c')));
  const [ab, bc] = chain.hops as [FlowWave['hops'][number], FlowWave['hops'][number]];

  it('lights a shape as the packet lands and fades it over the next stage', () => {
    expect(landingGlow(chain, ab, 0.5)).toBe(0);
    expect(landingGlow(chain, ab, 1)).toBeGreaterThan(0.9);
    expect(landingGlow(chain, ab, 1.36)).toBeCloseTo(0.5);
    expect(landingGlow(chain, ab, 1.8)).toBe(0);
  });

  it('has faded from the last stage before the next wave sets off', () => {
    const justBefore = chain.period - 1e-6;
    expect(landingGlow(chain, bc, justBefore)).toBe(0);
    expect(landingGlow(chain, bc, chain.stages + 0.2)).toBeGreaterThan(0);
  });

  it('never lights the end of a broken arrow', () => {
    const broken = waveOf(board(['a', 'b'], arrow('ab', 'a', 'b')), ['ab']);
    for (let clock = 0; clock < broken.period; clock += 0.05) {
      expect(landingGlow(broken, broken.hops[0]!, clock)).toBe(0);
    }
  });

  it('gives each shape the strongest glow landing on it, and none to loose ends', () => {
    const wave = waveOf(
      board(
        ['a', 'b', 'd'],
        arrow('ab', 'a', 'b'),
        arrow('bd', 'b', 'd'),
        arrow('ad', 'a', 'd'),
        arrow('away', 'd', null),
      ),
    );
    // `ad` lands on d at the end of stage 0, `bd` a stage later.
    const glows = landingGlows(wave, 1.2);
    expect([...glows.keys()].sort()).toEqual(['b', 'd']);
    expect(glows.get('d')).toBeCloseTo(glows.get('b')!);
    expect(landingGlows(wave, 2.2).get('d')).toBeGreaterThan(0);
    expect(landingGlows(wave, 2.2).has('away:end')).toBe(false);
  });
});

describe('arrowFlowPath', () => {
  const at = (points: Array<[number, number]>, extra: Partial<ArrowShape> = {}) =>
    arrow('p', null, null, { x: 10, y: 20, points, ...extra });

  it('measures a straight arrow in world coordinates and finds points along it', () => {
    const path = arrowFlowPath(
      at([
        [0, 0],
        [100, 0],
      ]),
    );
    expect(path.length).toBe(100);
    expect(pointAlongFlowPath(path, 0)).toEqual([10, 20]);
    expect(pointAlongFlowPath(path, 0.25)).toEqual([35, 20]);
    expect(pointAlongFlowPath(path, 1)).toEqual([110, 20]);
  });

  it('holds points beyond either end at that end', () => {
    const path = arrowFlowPath(
      at([
        [0, 0],
        [100, 0],
      ]),
    );
    expect(pointAlongFlowPath(path, -1)).toEqual([10, 20]);
    expect(pointAlongFlowPath(path, Number.NaN)).toEqual([10, 20]);
    expect(pointAlongFlowPath(path, 2)).toEqual([110, 20]);
  });

  it('goes by distance along an arrow with bends, not by bend', () => {
    const path = arrowFlowPath(
      at([
        [0, 0],
        [30, 0],
        [30, 90],
      ]),
    );
    expect(path.length).toBe(120);
    expect(pointAlongFlowPath(path, 0.25)).toEqual([40, 20]);
    expect(pointAlongFlowPath(path, 0.5)).toEqual([40, 50]);
  });

  it('follows the route an elbow arrow is drawn along', () => {
    const path = arrowFlowPath(
      at(
        [
          [0, 0],
          [60, 40],
        ],
        { arrowType: 'elbow' },
      ),
    );
    expect(path.length).toBe(100);
    expect(pointAlongFlowPath(path, 0.6)).toEqual([70, 20]);
    expect(pointAlongFlowPath(path, 0.8)).toEqual([70, 40]);
  });

  it('rounds the bends an arrow is drawn with rounded, keeping its ends where they are', () => {
    const points: Array<[number, number]> = [
      [0, 0],
      [100, 0],
      [100, 100],
    ];
    const sharp = arrowFlowPath(at(points));
    const round = arrowFlowPath(at(points, { edges: 'round' }));
    expect(round.length).toBeLessThan(sharp.length);
    expect(round.length).toBeGreaterThan(sharp.length - 16);
    expect(round.points[0]).toEqual([10, 20]);
    expect(round.points[round.points.length - 1]).toEqual([110, 120]);
    // The bend's corner itself is cut off.
    expect(round.points.some(([x, y]) => x === 110 && y === 20)).toBe(false);
  });

  it('follows a curved arrow through its points', () => {
    const path = arrowFlowPath(
      at(
        [
          [0, 0],
          [50, -40],
          [100, 0],
        ],
        { arrowType: 'curved' },
      ),
    );
    expect(path.points).toContainEqual([60, -20]);
    expect(path.points.length).toBeGreaterThan(3);
    expect(path.length).toBeGreaterThan(2 * Math.hypot(50, 40) - 1);
  });

  it('gives its start for an arrow with no length', () => {
    const path = arrowFlowPath(
      at([
        [0, 0],
        [0, 0],
      ]),
    );
    expect(path.length).toBe(0);
    expect(pointAlongFlowPath(path, 0.5)).toEqual([10, 20]);
  });

  it('runs a hop back along a two-headed arrow from its end', () => {
    const path = arrowFlowPath(
      at([
        [0, 0],
        [100, 0],
      ]),
    );
    expect(hopPoint(path, { reversed: false }, 0.25)).toEqual([35, 20]);
    expect(hopPoint(path, { reversed: true }, 0.25)).toEqual([85, 20]);
  });
});

describe('decisions', () => {
  const diamond = (id: string): Shape =>
    createDiamond({ id, x: 0, y: 0, width: 100, height: 100, seed: 1 }) as Shape;
  const said = (label: string) => ({ label });

  /** S → D, then D → Y → M and D → N → M, then M → E. */
  const branching = (): Shape[] => [
    ...board(['s', 'y', 'n', 'm', 'e']),
    diamond('d'),
    arrow('sd', 's', 'd'),
    arrow('dy', 'd', 'y', said('Yes')),
    arrow('dn', 'd', 'n', said('No')),
    arrow('ym', 'y', 'm'),
    arrow('nm', 'n', 'm'),
    arrow('me', 'm', 'e'),
  ];
  const decide = (shapes: Shape[], choices: Array<[string, string]> = [], broken: string[] = []) =>
    stageFlow(buildFlowGraph(shapes), new Set(broken), new Map(choices));
  const taken = (wave: FlowWave) => wave.hops.filter((hop) => hop.taken).map((hop) => hop.id);
  const answers = (graph: FlowGraph, id: string) =>
    graph.decisions.get(id)!.map((answer) => [answer.key, answer.hops.map((hop) => hop.id)]);

  it('finds each diamond with more than one answer, its answers in board order', () => {
    const graph = buildFlowGraph(branching());
    expect([...graph.decisions.keys()]).toEqual(['d']);
    expect(answers(graph, 'd')).toEqual([
      ['yes', ['dy']],
      ['no', ['dn']],
    ]);
    expect(graph.decisions.get('d')!.map((answer) => answer.label)).toEqual(['Yes', 'No']);
  });

  it('makes the arrows that say the same thing one answer, capitals and spaces aside', () => {
    const graph = buildFlowGraph([
      ...board(['a', 'b', 'c']),
      diamond('d'),
      arrow('da', 'd', 'a', said('valid')),
      arrow('db', 'd', 'b', said('  Valid ')),
      arrow('dc', 'd', 'c', said('expired')),
    ]);
    expect(answers(graph, 'd')).toEqual([
      ['valid', ['da', 'db']],
      ['expired', ['dc']],
    ]);
  });

  it('makes each arrow with no words an answer of its own', () => {
    const graph = buildFlowGraph([
      ...board(['a', 'b']),
      diamond('d'),
      arrow('da', 'd', 'a'),
      arrow('db', 'd', 'b'),
    ]);
    expect(answers(graph, 'd')).toEqual([
      ['#da', ['da']],
      ['#db', ['db']],
    ]);
  });

  it('leaves out a diamond with one answer, and a box with two', () => {
    const graph = buildFlowGraph([
      ...board(['a', 'b', 'c']),
      diamond('d'),
      arrow('ab', 'a', 'b', said('yes')),
      arrow('ac', 'a', 'c', said('no')),
      arrow('db', 'd', 'b', said('yes')),
      arrow('dc', 'd', 'c', said('Yes')),
    ]);
    expect(graph.decisions.size).toBe(0);
  });

  it('counts the ways back along two-headed arrows among its answers', () => {
    const graph = buildFlowGraph([
      ...board(['a', 'b']),
      diamond('d'),
      arrow('da', 'd', 'a'),
      arrow('bd', 'b', 'd', { startArrowhead: 'arrow' }),
    ]);
    expect(answers(graph, 'd')).toEqual([
      ['#da', ['da']],
      ['#bd' + FLOW_BACK_SUFFIX, ['bd' + FLOW_BACK_SUFFIX]],
    ]);
  });

  it('takes the first answer until another is chosen, and nothing down the others', () => {
    const wave = decide(branching());
    expect(stages(wave)).toEqual({ sd: 0, dy: 1, dn: -1, ym: 2, nm: -1, me: 3 });
    expect(taken(wave)).toEqual(['sd', 'dy', 'ym', 'me']);
    // An answer not taken is not a path stopped.
    expect(wave.quietHops).toBe(0);
  });

  it('takes the answer chosen, down every one of its arrows', () => {
    expect(taken(decide(branching(), [['d', 'no']]))).toEqual(['sd', 'dn', 'nm', 'me']);
    const wave = decide(
      [
        ...board(['s', 'a', 'b', 'c']),
        diamond('d'),
        arrow('sd', 's', 'd'),
        arrow('da', 'd', 'a', said('yes')),
        arrow('db', 'd', 'b', said('yes')),
        arrow('dc', 'd', 'c', said('no')),
      ],
      [['d', 'yes']],
    );
    expect(stages(wave)).toEqual({ sd: 0, da: 1, db: 1, dc: -1 });
  });

  it('falls back on the first answer for one the decision no longer has', () => {
    expect(taken(decide(branching(), [['d', 'gone']]))).toEqual(['sd', 'dy', 'ym', 'me']);
  });

  it('takes the answers in turn, round by round, unless kept on one', () => {
    const graph = buildFlowGraph(branching());
    const turns = new Map<string, string>();
    expect(choicesForRound(graph, turns, 0).get('d')).toBe('yes');
    expect(choicesForRound(graph, turns, 1).get('d')).toBe('no');
    expect(choicesForRound(graph, turns, 2).get('d')).toBe('yes');
    const kept = new Map([['d', 'no']]);
    expect(choicesForRound(graph, kept, 0).get('d')).toBe('no');
    expect(choicesForRound(graph, kept, 1).get('d')).toBe('no');
    // Kept on an answer it no longer has, it takes turns.
    expect(choicesForRound(graph, new Map([['d', 'gone']]), 1).get('d')).toBe('no');
  });

  it('keeps a clicked decision on the answer after the one showing, then back to turns', () => {
    const graph = buildFlowGraph(branching());
    const none = new Map<string, string>();
    // Showing yes on round 0: kept on no.
    const keptNo = withNextKept(graph, none, 'd', 0);
    expect(keptNo.get('d')).toBe('no');
    // Showing no on round 1: kept on yes, round the end.
    expect(withNextKept(graph, none, 'd', 1).get('d')).toBe('yes');
    // Kept on its last answer, a click hands it back to taking turns.
    expect(withNextKept(graph, keptNo, 'd', 0).has('d')).toBe(false);
    // Kept on its first, a click keeps it on the next.
    expect(withNextKept(graph, new Map([['d', 'yes']]), 'd', 5).get('d')).toBe('no');
    expect(withNextKept(graph, none, 's', 0)).toBe(none);
    expect(decisionAnswer(graph, none, 's')).toBeNull();
  });

  it('counts as stopped only what the route loses to a break', () => {
    const wave = decide(branching(), [], ['ym']);
    expect(stages(wave)).toMatchObject({ ym: 2, me: -1 });
    expect(wave.quietHops).toBe(1);
  });
});

describe('steps', () => {
  it('groups a wave’s hops by the stage they set off on, in order', () => {
    const wave = waveOf(
      board(
        ['a', 'b', 'c', 'd'],
        arrow('ab', 'a', 'b'),
        arrow('bc', 'b', 'c'),
        arrow('bd', 'b', 'd'),
      ),
    );
    expect(waveSteps(wave).map((step) => [step.stage, step.hops.map((hop) => hop.id)])).toEqual([
      [0, ['ab']],
      [1, ['bc', 'bd']],
    ]);
  });

  it('has none for a board with nothing to play', () => {
    expect(waveSteps(waveOf([box('a')]))).toEqual([]);
  });

  it('says which stage the wave is on, and none while it rests', () => {
    const wave = waveOf(board(['a', 'b', 'c'], arrow('ab', 'a', 'b'), arrow('bc', 'b', 'c')));
    expect(waveStageAt(wave, 0.5)).toBe(0);
    expect(waveStageAt(wave, 1.2)).toBe(1);
    expect(waveStageAt(wave, 2.5)).toBe(-1);
    expect(waveStageAt(wave, wave.period + 1.2)).toBe(1);
  });
});

describe('packets that part where their arrows part', () => {
  /** An arrow from the box `a` along these points, ending at `to`. */
  const fork = (id: string, to: string, points: Array<[number, number]>) =>
    arrow(id, 'a', to, { x: 0, y: 0, points });
  // Both leave a at (0, 0) and run right together for 100, then one turns up
  // and one turns down.
  const shapes = (): Shape[] => [
    ...board(['a', 'b', 'c']),
    fork('up', 'b', [
      [0, 0],
      [100, 0],
      [100, -100],
    ]),
    fork('down', 'c', [
      [0, 0],
      [100, 0],
      [100, 200],
    ]),
  ];
  const pacesOf = (all: Shape[]) => {
    const wave = waveOf(all);
    const byId = new Map(all.map((shape) => [shape.id, shape]));
    return hopPaces(wave, (hop) => {
      const path = arrowFlowPath(byId.get(hop.arrowId) as ArrowShape);
      return hop.reversed ? reversedFlowPath(path) : path;
    });
  };

  it('measures how far two paths run together', () => {
    const [up, down] = ['up', 'down'].map((id) =>
      arrowFlowPath(shapes().find((shape) => shape.id === id) as ArrowShape),
    );
    expect(sharedLength(up!, down!)).toBe(100);
    const apart = arrowFlowPath(
      arrow('x', null, null, {
        points: [
          [0, 0],
          [0, 100],
        ],
      }),
    );
    expect(sharedLength(up!, apart)).toBe(0);
  });

  it('paces packets setting off together alike, and knows where they part', () => {
    const paces = pacesOf(shapes());
    expect(paces.get('up')).toEqual({ length: 200, shared: 100, speed: 300 });
    expect(paces.get('down')).toEqual({ length: 300, shared: 100, speed: 300 });
  });

  it('keeps them together up to the fork, then lands each on time', () => {
    const paces = pacesOf(shapes());
    const up = paces.get('up')!;
    const down = paces.get('down')!;
    for (const progress of [0, 0.1, 0.2, 0.3]) {
      expect(pacedDistance(up, progress)).toBeCloseTo(pacedDistance(down, progress));
    }
    expect(pacedDistance(up, 1 / 3)).toBeCloseTo(100);
    expect(pacedDistance(up, 0.5)).toBeGreaterThan(100);
    expect(pacedDistance(up, 1)).toBeCloseTo(200);
    expect(pacedDistance(down, 1)).toBeCloseTo(300);
  });

  it('paces a packet with nobody to part from along its own arrow', () => {
    const paces = pacesOf(board(['a', 'b'], arrow('ab', 'a', 'b')));
    expect(paces.get('ab')).toEqual({ length: 100, shared: 0, speed: 100 });
    expect(pacedDistance(paces.get('ab')!, 0.25)).toBe(25);
  });

  it('runs a hop back along a two-headed arrow from its far end', () => {
    const path = arrowFlowPath(
      arrow('p', null, null, {
        points: [
          [0, 0],
          [100, 0],
        ],
      }),
    );
    const back = reversedFlowPath(path);
    expect(back.points[0]).toEqual(path.points[path.points.length - 1]);
    expect(back.distances).toEqual([0, 100]);
    expect(pointAlongFlowPath(back, 0.25)).toEqual([75, 0]);
  });
});

describe('a forked arrow played', () => {
  it('runs one packet into the branch point, and on as one until the branches part', () => {
    const dot = createJunction({ id: 'j', centre: { x: 100, y: 0 } });
    const intoDot = { shapeId: 'j', anchor: { x: 0.5, y: 0.5 }, precise: true };
    const shapes: Shape[] = [
      ...board(['a', 'b', 'c']),
      dot,
      // The trunk, headless into the dot.
      arrow('trunk', 'a', null, {
        endArrowhead: 'none',
        endBinding: intoDot,
        points: [
          [0, 0],
          [100, 0],
        ],
      }),
      // Two branches out of it, on together for 100 before one turns up and one down.
      arrow('up', null, 'b', {
        x: 100,
        startBinding: intoDot,
        points: [
          [0, 0],
          [100, 0],
          [100, -100],
        ],
      }),
      arrow('down', null, 'c', {
        x: 100,
        startBinding: intoDot,
        points: [
          [0, 0],
          [100, 0],
          [100, 200],
        ],
      }),
    ];
    const wave = waveOf(shapes);
    expect(stages(wave)).toEqual({ trunk: 0, up: 1, down: 1 });
    const byId = new Map(shapes.map((shape) => [shape.id, shape]));
    const paces = hopPaces(wave, (hop) => arrowFlowPath(byId.get(hop.arrowId) as ArrowShape));
    expect(paces.get('up')).toMatchObject({ shared: 100, speed: 300 });
    expect(paces.get('down')).toMatchObject({ shared: 100, speed: 300 });
    expect(pacedDistance(paces.get('up')!, 0.2)).toBeCloseTo(
      pacedDistance(paces.get('down')!, 0.2),
    );
  });
});
