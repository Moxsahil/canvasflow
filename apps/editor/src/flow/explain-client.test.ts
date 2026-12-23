import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FlowExplainLine, FlowExplainRequest } from '@canvasflow/types';
import { streamExplain } from './explain-client';

const request = { boardId: 'board' } as FlowExplainRequest;

/** A response whose body arrives in these chunks. */
function streamed(chunks: string[], status = 200): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
      controller.close();
    },
  });
  return new Response(body, { status });
}

async function ask(response: Response) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => response),
  );
  const lines: FlowExplainLine[] = [];
  const outcome = await streamExplain(
    'token',
    request,
    (line) => lines.push(line),
    new AbortController().signal,
  );
  return { lines, outcome };
}

afterEach(() => vi.unstubAllGlobals());

describe('streamExplain', () => {
  it('hands on each line as it is whole, and the end with the month’s count', async () => {
    const why = JSON.stringify({ t: 'why', text: 'Postgres is full.' });
    const fix = JSON.stringify({
      t: 'fix',
      box: 'b3',
      setting: 'replicas',
      value: 2,
      text: 'A second copy',
    });
    const end = JSON.stringify({
      t: 'end',
      ok: true,
      usage: { plan: 'free', used: 1, limit: 10, resetsAt: '2027-01-01T00:00:00.000Z' },
    });
    const all = `${why}\n${fix}\nnot json\n{"t":"shout","text":"hi"}\n${end}`;
    const { lines, outcome } = await ask(
      streamed([all.slice(0, 9), all.slice(9, 70), all.slice(70)]),
    );
    expect(lines.map((line) => line.t)).toEqual(['why', 'fix']);
    expect(outcome).toMatchObject({ kind: 'end', end: { ok: true, usage: { used: 1 } } });
  });

  it('says a stream that ends before its end line was cut', async () => {
    const { outcome } = await ask(
      streamed([JSON.stringify({ t: 'why', text: 'Postgres' }) + '\n']),
    );
    expect(outcome).toEqual({ kind: 'cut' });
  });

  it('passes on why the gateway refused', async () => {
    const { outcome } = await ask(
      new Response(JSON.stringify({ code: 'diagram-limit-reached', message: 'Used up' }), {
        status: 402,
      }),
    );
    expect(outcome).toEqual({
      kind: 'refused',
      refusal: { status: 402, code: 'diagram-limit-reached' },
    });
  });
});
