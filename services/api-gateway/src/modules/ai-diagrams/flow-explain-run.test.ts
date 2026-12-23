import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  FLOW_EXPLAIN_MAX_BOXES,
  FLOW_EXPLAIN_MAX_FIXES,
  FLOW_EXPLAIN_MAX_WHY,
  type FlowExplainRequest,
} from '@canvasflow/types';
import { DiagramWriterError, type DiagramTurn, type DiagramWriter } from './diagram-writer.js';
import { readExplainRequest, runFlowExplain } from './flow-explain-run.js';

const BOARD = '8d1a2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e';

/** Users → API → Postgres, Postgres breaking it at about 3×. */
const body = (extra: Record<string, unknown> = {}) => ({
  boardId: BOARD,
  locale: 'de',
  boxes: [
    { key: 'b1', name: 'Users', kind: 'client', settings: { rate: 100 } },
    {
      key: 'b2',
      name: 'API',
      kind: 'service',
      settings: { capacity: 200, replicas: 2 },
      load: 0.25,
    },
    { key: 'b3', name: '  Postgres  ', kind: 'database', settings: { capacity: 300, replicas: 1 } },
  ],
  arrows: [
    { from: 'b1', to: 'b2' },
    { from: 'b2', to: 'b3', label: 'reads' },
  ],
  traffic: 1,
  now: { answered: 1, averageMs: 72, p95Ms: 216 },
  designed: {
    kind: 'breaks',
    at: 3.1,
    first: 'b3',
    outOfRoom: [
      { box: 'b3', at: 3 },
      { box: 'b2', at: 4 },
    ],
  },
  ...extra,
});

describe('readExplainRequest', () => {
  it('keeps what holds up, tidying names', () => {
    const request = readExplainRequest(body());
    expect(request.locale).toBe('de');
    expect(request.boxes[2]).toEqual({
      key: 'b3',
      name: 'Postgres',
      kind: 'database',
      settings: { capacity: 300, replicas: 1 },
    });
    expect(request.arrows[1]).toEqual({ from: 'b2', to: 'b3', label: 'reads' });
    expect(request.designed).toMatchObject({ kind: 'breaks', at: 3.1, first: 'b3' });
  });

  it('writes in English for a language it does not know', () => {
    expect(readExplainRequest(body({ locale: 'xx' })).locale).toBe('en');
  });

  it('refuses boxes it cannot read, arrows to boxes it was not sent, and too many boxes', () => {
    const bad = [
      body({ boxes: [] }),
      body({ boxes: [{ key: 'one', name: 'API', kind: 'service' }] }),
      body({ boxes: [{ key: 'b1', name: 'API', kind: 'spaceship' }] }),
      body({ arrows: [{ from: 'b1', to: 'b9' }] }),
      body({ traffic: Infinity }),
      body({ designed: { kind: 'melts' } }),
      body({ designed: { kind: 'breaks', at: 3, first: 'b9', outOfRoom: [] } }),
      body({
        boxes: Array.from({ length: FLOW_EXPLAIN_MAX_BOXES + 1 }, (_, i) => ({
          key: `b${i + 1}`,
          name: 'Box',
          kind: 'service',
        })),
        arrows: [],
      }),
      body({
        tried: {
          breaking: { kind: 'no-traffic' },
          faults: [{ box: 'b3', faults: ['melt'] }],
          brokenArrows: 0,
        },
      }),
      null,
    ];
    for (const request of bad) {
      expect(() => readExplainRequest(request)).toThrow(BadRequestException);
    }
  });

  it('reads what was made to fail on purpose', () => {
    const request = readExplainRequest(
      body({
        tried: {
          breaking: { kind: 'already', answered: 0 },
          faults: [{ box: 'b3', faults: ['off', 'off'] }],
          brokenArrows: 1,
        },
      }),
    );
    expect(request.tried).toEqual({
      breaking: { kind: 'already', answered: 0 },
      faults: [{ box: 'b3', faults: ['off'] }],
      brokenArrows: 1,
    });
  });
});

/** A writer that answers with these chunks, then throws `error` if given. Records what it was asked. */
function scripted(
  chunks: string[],
  error?: Error,
): DiagramWriter & { asked: DiagramTurn[][]; system: string[] } {
  const asked: DiagramTurn[][] = [];
  const system: string[] = [];
  return {
    asked,
    system,
    async *write(turns, _signal, options) {
      asked.push(turns.map((turn) => ({ ...turn })));
      system.push(options?.system ?? '');
      for (const chunk of chunks) yield chunk;
      if (error) throw error;
    },
  };
}

async function run(
  writer: DiagramWriter,
  request: FlowExplainRequest = readExplainRequest(body()),
) {
  const emitted: unknown[] = [];
  const result = await runFlowExplain({
    writer,
    request,
    signal: new AbortController().signal,
    emit: (line) => emitted.push(JSON.parse(line)),
  });
  return { ...result, emitted };
}

const line = (value: Record<string, unknown>) => `${JSON.stringify(value)}\n`;

describe('runFlowExplain', () => {
  it('passes each whole line on, however the answer is cut into chunks, in the language asked', async () => {
    const answer =
      line({ t: 'why', text: 'Jede Anfrage geht durch Postgres.' }) +
      line({
        t: 'fix',
        box: 'b3',
        setting: 'replicas',
        value: 2,
        text: 'Gib Postgres eine zweite Kopie',
      }) +
      line({ t: 'idea', text: 'Ein Cache vor Postgres.' });
    const writer = scripted([answer.slice(0, 11), answer.slice(11, 90), answer.slice(90)]);
    const { why, failure, emitted } = await run(writer);
    expect(why).toBe(1);
    expect(failure).toBeNull();
    expect(emitted).toEqual([
      { t: 'why', text: 'Jede Anfrage geht durch Postgres.' },
      {
        t: 'fix',
        box: 'b3',
        setting: 'replicas',
        value: 2,
        text: 'Gib Postgres eine zweite Kopie',
      },
      { t: 'idea', text: 'Ein Cache vor Postgres.' },
    ]);
    expect(writer.system[0]).toContain('Write in German.');
    expect(writer.asked[0]![0]!.text).toContain('"breakingPointAsDesigned"');
  });

  it('leaves out changes it cannot test: unknown boxes and settings, users, values out of bounds or the same', async () => {
    const fix = (extra: Record<string, unknown>) =>
      line({ t: 'fix', box: 'b3', setting: 'replicas', value: 2, text: 'More', ...extra });
    const { emitted } = await run(
      scripted([
        line({ t: 'why', text: 'Postgres is full.' }),
        fix({ box: 'b9' }),
        fix({ box: 'b1', setting: 'capacity', value: 500 }),
        fix({ setting: 'colour' }),
        fix({ setting: 'rate', value: 50 }),
        fix({ value: 1 }),
        fix({ value: 2.5 }),
        fix({ value: 500 }),
        fix({ setting: 'hitRate', value: 0.9 }),
        fix({ text: '   ' }),
        'not json\n',
        line({ t: 'shout', text: 'Hello' }),
        fix({}),
        fix({ value: 3 }),
      ]),
    );
    expect(emitted).toEqual([
      { t: 'why', text: 'Postgres is full.' },
      { t: 'fix', box: 'b3', setting: 'replicas', value: 2, text: 'More' },
    ]);
  });

  it('keeps no more of each kind than the editor shows', async () => {
    const whys = Array.from({ length: FLOW_EXPLAIN_MAX_WHY + 2 }, (_, i) =>
      line({ t: 'why', text: `Reason ${i}` }),
    );
    const fixes = ['capacity', 'replicas', 'latencyMs', 'timeoutMs', 'retries'].map((setting, i) =>
      line({ t: 'fix', box: 'b2', setting, value: i === 1 ? 4 : 999, text: 'More' }),
    );
    const { emitted } = await run(scripted([...whys, ...fixes]));
    const kinds = (kind: string) => emitted.filter((each) => (each as { t: string }).t === kind);
    expect(kinds('why')).toHaveLength(FLOW_EXPLAIN_MAX_WHY);
    expect(kinds('fix')).toHaveLength(FLOW_EXPLAIN_MAX_FIXES);
  });

  it('says nothing usable came when there is no sentence of why', async () => {
    const { why, failure } = await run(scripted([line({ t: 'idea', text: 'A cache.' })]));
    expect(why).toBe(0);
    expect(failure).toBe('empty');
  });

  it('says why when the model failed, but keeps what it had passed on', async () => {
    expect((await run(scripted([], new DiagramWriterError('busy')))).failure).toBe('busy');
    const partial = await run(
      scripted(
        [line({ t: 'why', text: 'Postgres is full.' })],
        new DiagramWriterError('unavailable'),
      ),
    );
    expect(partial).toMatchObject({ why: 1, failure: null });
  });
});
