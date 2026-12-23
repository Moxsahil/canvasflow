import type { FlowExplainEnd, FlowExplainLine, FlowExplainRequest } from '@canvasflow/types';
import { LineSplitter } from '../diagrams/diagram-client';
import { env } from '../lib/env';

/**
 * Transport for a load test's explanation: the gateway answers with
 * newline-separated JSON, each line of the explanation as it is written and
 * checked, then one `{"t":"end"}` line with how it went. A refusal before
 * anything is written is an ordinary error response, carrying a `code`.
 */

export interface ExplainRefusal {
  status: number;
  /** `diagram-limit-reached`, `sign-in-required`, `diagrams-unavailable`, or null. */
  code: string | null;
}

export type ExplainOutcome =
  | { kind: 'end'; end: FlowExplainEnd }
  | { kind: 'refused'; refusal: ExplainRefusal }
  /** The connection closed before the end line: a network drop, not an answer. */
  | { kind: 'cut' };

const LINE_KINDS: ReadonlySet<unknown> = new Set(['why', 'fix', 'idea']);

function isLine(value: unknown): value is FlowExplainLine {
  return (
    typeof value === 'object' &&
    value !== null &&
    LINE_KINDS.has((value as { t?: unknown }).t) &&
    typeof (value as { text?: unknown }).text === 'string'
  );
}

function isEnd(value: unknown): value is FlowExplainEnd {
  return typeof value === 'object' && value !== null && (value as { t?: unknown }).t === 'end';
}

/**
 * Ask for the explanation and hand each line to `onLine` as it arrives.
 * Aborting the signal stops it, and the gateway gives the use back if no
 * sentence of it had been written; the promise then rejects with the abort.
 */
export async function streamExplain(
  token: string,
  request: FlowExplainRequest,
  onLine: (line: FlowExplainLine) => void,
  signal: AbortSignal,
): Promise<ExplainOutcome> {
  const response = await fetch(`${env.VITE_API_URL}/ai/flow/explain`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(request),
    signal,
  });
  if (!response.ok || !response.body) {
    let code: string | null = null;
    try {
      const body = (await response.json()) as { code?: unknown };
      if (typeof body.code === 'string') code = body.code;
    } catch {
      // Not the gateway's error shape; the status says enough.
    }
    return { kind: 'refused', refusal: { status: response.status, code } };
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const splitter = new LineSplitter();
  let end: FlowExplainEnd | null = null;
  const take = (raw: string) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    if (isEnd(parsed)) end = parsed;
    else if (isLine(parsed)) onLine(parsed);
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    splitter.push(value).forEach(take);
  }
  splitter.flush().forEach(take);
  return end ? { kind: 'end', end } : { kind: 'cut' };
}
