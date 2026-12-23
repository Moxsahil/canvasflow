import { describe, expect, it } from 'vitest';
import { createRectangle, type Shape, type SimTotals } from '@canvasflow/canvas-engine';
import { t } from '../i18n';
import { formatTimes, resultsText, verdictOf } from './results-text';

const box = (id: string, label: string): Shape =>
  createRectangle({ id, x: 0, y: 0, width: 100, height: 50, seed: 1, label });

const shapesById = new Map(
  [box('api', 'API'), box('db', 'Postgres'), box('cache', 'Redis')].map((shape) => [
    shape.id,
    shape,
  ]),
);

const breaks = {
  kind: 'breaks',
  at: 3.04,
  offered: 304,
  holdingUp: 'db',
  outOfRoom: [
    { shapeId: 'db', at: 3 },
    { shapeId: 'api', at: 4.02 },
    { shapeId: 'cache', at: 49 },
  ],
} as const;

describe('formatTimes', () => {
  it('gives a multiple of the traffic to two figures', () => {
    expect(formatTimes(3.04, 'en')).toBe('3');
    expect(formatTimes(3.24, 'en')).toBe('3.2');
    expect(formatTimes(15.4, 'en')).toBe('15');
    expect(formatTimes(0.303, 'en')).toBe('0.3');
    expect(formatTimes(3.24, 'de')).toBe('3,2');
  });
});

describe('verdictOf', () => {
  it('says where it breaks, what gives way first, and the next two after it', () => {
    expect(verdictOf(breaks, shapesById, t, 'en')).toEqual({
      headline: 'Breaks at about 3× your traffic',
      detail: 'About 300 requests a second',
      boxes: [
        { shapeId: 'db', words: 'Postgres runs out of room first' },
        { shapeId: 'api', words: 'Then API, at about 4×' },
        { shapeId: 'cache', words: 'Then Redis, at about 49×' },
      ],
    });
  });

  it('says how far it holds', () => {
    const verdict = verdictOf(
      { kind: 'holds', upTo: 100, offered: 1000, outOfRoom: [] },
      shapesById,
      t,
      'en',
    );
    expect(verdict.headline).toBe('Holds up to 100× your traffic');
    expect(verdict.detail).toBe('About 1,000 requests a second');
  });

  it('says when it fails whatever the traffic, and why that might be', () => {
    const verdict = verdictOf({ kind: 'already', answered: 0.4 }, shapesById, t, 'en');
    expect(verdict.headline).toBe('Fails even with very little traffic');
    expect(verdict.detail).toContain('Only 40% come back');
  });

  it('says when nothing sends requests in', () => {
    expect(verdictOf({ kind: 'no-traffic' }, shapesById, t, 'en').headline).toContain(
      'Nothing sends requests in',
    );
  });
});

describe('resultsText', () => {
  const now: SimTotals = {
    offered: 200,
    availability: 1,
    latencyMs: 42.4,
    p95Ms: 127,
    bottleneck: null,
  };

  it('puts the results a line a thought, with how it is doing now', () => {
    expect(
      resultsText({ designed: breaks, tried: null, now, traffic: 2, shapesById, t, locale: 'en' }),
    ).toBe(
      [
        'Load test results',
        'Breaks at about 3× your traffic · About 300 requests a second',
        'Postgres runs out of room first · Then API, at about 4× · Then Redis, at about 49×',
        'Right now at 2×: 100% answered · average 42 ms · slowest 1 in 20 127 ms',
        'Broken means fewer than 99 in 100 requests come back answered.',
      ].join('\n'),
    );
  });

  it('sets what was made to fail beside how it is designed', () => {
    const text = resultsText({
      designed: breaks,
      tried: { ...breaks, at: 1.43, offered: 143, holdingUp: 'cache' },
      now: null,
      traffic: 1,
      shapesById,
      t,
      locale: 'en',
    });
    expect(text.split('\n')).toEqual([
      'Load test results',
      'As designed: Breaks at about 3× your traffic · About 300 requests a second',
      'Postgres runs out of room first · Then API, at about 4× · Then Redis, at about 49×',
      'With what you made fail: Breaks at about 1.4× your traffic · About 140 requests a second',
      'Redis runs out of room first',
      'Broken means fewer than 99 in 100 requests come back answered.',
    ]);
  });
});
