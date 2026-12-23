import { BadRequestException } from '@nestjs/common';
import {
  FLOW_EXPLAIN_FAULTS,
  FLOW_EXPLAIN_KINDS,
  FLOW_EXPLAIN_MAX_ARROWS,
  FLOW_EXPLAIN_MAX_BOXES,
  FLOW_EXPLAIN_MAX_FIXES,
  FLOW_EXPLAIN_MAX_IDEAS,
  FLOW_EXPLAIN_MAX_WHY,
  FLOW_EXPLAIN_NAME_MAX,
  FLOW_EXPLAIN_SETTINGS,
  FLOW_EXPLAIN_TEXT_MAX,
  isFlowExplainValue,
  type FlowExplainArrow,
  type FlowExplainBox,
  type FlowExplainBreaking,
  type FlowExplainKind,
  type FlowExplainLine,
  type FlowExplainRequest,
  type FlowExplainSetting,
} from '@canvasflow/types';
import {
  DiagramWriterError,
  type DiagramWriter,
  type DiagramWriterFailure,
} from './diagram-writer.js';
import {
  FLOW_EXPLAIN_LANGUAGES,
  flowExplainMessage,
  flowExplainSystemPrompt,
} from './flow-explain-prompt.js';

/**
 * A load test explained: the request read and checked, the model asked, and
 * its answer passed on a line at a time — each line checked first, so what
 * reaches the editor is only ever a sentence, a change to one setting of a
 * box it sent, or an idea, and never more of them than it shows.
 */

/** The most traffic, as a multiple, a request may say it sent or found. */
const MOST_TRAFFIC = 1000;

const KEY = /^b\d{1,4}$/;

const unreadable = () =>
  new BadRequestException('The load test’s results can’t be read. Run it again and ask once more.');

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const finite = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

/** Words from the board: spaces tidied and cut to length; an empty name is allowed. */
function words(value: unknown, max: number): string {
  if (value === undefined) return '';
  if (typeof value !== 'string') throw unreadable();
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

function readBox(value: unknown, seen: Set<string>): FlowExplainBox {
  if (!isRecord(value) || typeof value.key !== 'string' || !KEY.test(value.key)) {
    throw unreadable();
  }
  if (seen.has(value.key)) throw unreadable();
  seen.add(value.key);
  if (!(FLOW_EXPLAIN_KINDS as readonly unknown[]).includes(value.kind)) throw unreadable();
  const box: FlowExplainBox = {
    key: value.key,
    name: words(value.name, FLOW_EXPLAIN_NAME_MAX),
    kind: value.kind as FlowExplainKind,
  };
  if (value.settings !== undefined) {
    if (!isRecord(value.settings)) throw unreadable();
    const settings: Partial<Record<FlowExplainSetting | 'rate', number>> = {};
    for (const field of [...FLOW_EXPLAIN_SETTINGS, 'rate'] as const) {
      const setting = value.settings[field];
      if (setting === undefined) continue;
      if (!finite(setting, 0, 1e9)) throw unreadable();
      settings[field] = setting;
    }
    box.settings = settings;
  }
  if (value.load !== undefined) {
    if (!finite(value.load, 0, 1e6)) throw unreadable();
    box.load = value.load;
  }
  return box;
}

function readArrow(value: unknown, keys: ReadonlySet<string>): FlowExplainArrow {
  if (!isRecord(value) || !keys.has(value.from as string) || !keys.has(value.to as string)) {
    throw unreadable();
  }
  const label = words(value.label, FLOW_EXPLAIN_NAME_MAX);
  return {
    from: value.from as string,
    to: value.to as string,
    ...(label ? { label } : {}),
  };
}

function readOutOfRoom(value: unknown, keys: ReadonlySet<string>) {
  if (!Array.isArray(value) || value.length > FLOW_EXPLAIN_MAX_BOXES) throw unreadable();
  return value.map((each: unknown) => {
    if (!isRecord(each) || !keys.has(each.box as string) || !finite(each.at, 0, MOST_TRAFFIC)) {
      throw unreadable();
    }
    return { box: each.box as string, at: each.at };
  });
}

function readBreaking(value: unknown, keys: ReadonlySet<string>): FlowExplainBreaking {
  if (!isRecord(value)) throw unreadable();
  switch (value.kind) {
    case 'breaks': {
      if (!finite(value.at, 0, MOST_TRAFFIC)) throw unreadable();
      if (value.first !== undefined && !keys.has(value.first as string)) throw unreadable();
      return {
        kind: 'breaks',
        at: value.at,
        ...(value.first !== undefined ? { first: value.first as string } : {}),
        outOfRoom: readOutOfRoom(value.outOfRoom, keys),
      };
    }
    case 'holds':
      if (!finite(value.upTo, 0, MOST_TRAFFIC)) throw unreadable();
      return { kind: 'holds', upTo: value.upTo, outOfRoom: readOutOfRoom(value.outOfRoom, keys) };
    case 'already':
      if (!finite(value.answered, 0, 1)) throw unreadable();
      return { kind: 'already', answered: value.answered };
    case 'no-traffic':
      return { kind: 'no-traffic' };
    default:
      throw unreadable();
  }
}

/** What the editor sent, checked through: anything that does not hold up is refused. */
export function readExplainRequest(body: unknown): FlowExplainRequest {
  if (!isRecord(body)) throw unreadable();
  const locale =
    typeof body.locale === 'string' && body.locale in FLOW_EXPLAIN_LANGUAGES ? body.locale : 'en';

  if (
    !Array.isArray(body.boxes) ||
    body.boxes.length === 0 ||
    body.boxes.length > FLOW_EXPLAIN_MAX_BOXES
  ) {
    throw unreadable();
  }
  const seen = new Set<string>();
  const boxes = body.boxes.map((box: unknown) => readBox(box, seen));
  if (!Array.isArray(body.arrows) || body.arrows.length > FLOW_EXPLAIN_MAX_ARROWS) {
    throw unreadable();
  }
  const arrows = body.arrows.map((arrow: unknown) => readArrow(arrow, seen));

  if (!finite(body.traffic, 0, MOST_TRAFFIC)) throw unreadable();
  const now = body.now;
  if (
    !isRecord(now) ||
    !finite(now.answered, 0, 1) ||
    !finite(now.averageMs, 0, 1e9) ||
    !finite(now.p95Ms, 0, 1e9)
  ) {
    throw unreadable();
  }

  let tried: FlowExplainRequest['tried'];
  if (body.tried !== undefined) {
    const value = body.tried;
    if (
      !isRecord(value) ||
      !Array.isArray(value.faults) ||
      value.faults.length > FLOW_EXPLAIN_MAX_BOXES ||
      !finite(value.brokenArrows, 0, FLOW_EXPLAIN_MAX_ARROWS)
    ) {
      throw unreadable();
    }
    tried = {
      breaking: readBreaking(value.breaking, seen),
      faults: value.faults.map((each: unknown) => {
        if (
          !isRecord(each) ||
          !seen.has(each.box as string) ||
          !Array.isArray(each.faults) ||
          !each.faults.every((fault: unknown) =>
            (FLOW_EXPLAIN_FAULTS as readonly unknown[]).includes(fault),
          )
        ) {
          throw unreadable();
        }
        return {
          box: each.box as string,
          faults: [...new Set(each.faults as Array<(typeof FLOW_EXPLAIN_FAULTS)[number]>)],
        };
      }),
      brokenArrows: Math.round(value.brokenArrows),
    };
  }

  return {
    boardId: typeof body.boardId === 'string' ? body.boardId : '',
    locale,
    boxes,
    arrows,
    traffic: body.traffic,
    now: { answered: now.answered, averageMs: now.averageMs, p95Ms: now.p95Ms },
    designed: readBreaking(body.designed, seen),
    ...(tried ? { tried } : {}),
  };
}

/** The boxes a change may be suggested for: those that do work, users aside. */
const WORKERS: ReadonlySet<FlowExplainKind> = new Set([
  'gateway',
  'service',
  'cache',
  'queue',
  'database',
  'external',
]);

export interface FlowExplainRunResult {
  /** Sentences of why passed on; none means there is no explanation. */
  why: number;
  failure: DiagramWriterFailure | 'empty' | null;
}

/**
 * Ask for the explanation and pass each line on, checked, as soon as it is
 * whole. A line that is not one of the three kinds, names a box or setting
 * the request did not, sets a value out of bounds or no different, or comes
 * after the most of its kind, is left out.
 */
export async function runFlowExplain(input: {
  writer: DiagramWriter;
  request: FlowExplainRequest;
  signal: AbortSignal;
  emit: (line: string) => void;
}): Promise<FlowExplainRunResult> {
  const { writer, request, signal, emit } = input;
  const boxes = new Map(request.boxes.map((box) => [box.key, box]));
  const fixed = new Set<string>();
  let why = 0;
  let fixes = 0;
  let ideas = 0;

  const pass = (line: FlowExplainLine) => {
    if (!signal.aborted) emit(JSON.stringify(line));
  };

  const take = (raw: string) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw.trim());
    } catch {
      return;
    }
    if (!isRecord(parsed) || typeof parsed.text !== 'string') return;
    const text = parsed.text.replace(/\s+/g, ' ').trim().slice(0, FLOW_EXPLAIN_TEXT_MAX);
    if (!text) return;

    if (parsed.t === 'why' && why < FLOW_EXPLAIN_MAX_WHY) {
      why++;
      pass({ t: 'why', text });
    } else if (parsed.t === 'idea' && ideas < FLOW_EXPLAIN_MAX_IDEAS) {
      ideas++;
      pass({ t: 'idea', text });
    } else if (parsed.t === 'fix' && fixes < FLOW_EXPLAIN_MAX_FIXES) {
      const box = boxes.get(parsed.box as string);
      const setting = parsed.setting as FlowExplainSetting;
      if (!box || !WORKERS.has(box.kind)) return;
      if (!(FLOW_EXPLAIN_SETTINGS as readonly unknown[]).includes(setting)) return;
      if (setting === 'hitRate' && box.kind !== 'cache') return;
      if (!isFlowExplainValue(setting, parsed.value)) return;
      if (box.settings?.[setting] === parsed.value) return;
      const which = `${box.key}:${setting}`;
      if (fixed.has(which)) return;
      fixed.add(which);
      fixes++;
      pass({ t: 'fix', box: box.key, setting, value: parsed.value, text });
    }
  };

  try {
    let pending = '';
    for await (const chunk of writer.write(
      [{ role: 'user', text: flowExplainMessage(request) }],
      signal,
      { system: flowExplainSystemPrompt(request.locale), label: 'Load test explanation' },
    )) {
      pending += chunk;
      const lines = pending.split('\n');
      pending = lines.pop() ?? '';
      lines.forEach(take);
    }
    if (pending.trim()) take(pending);
  } catch (error) {
    if (error instanceof DiagramWriterError)
      return { why, failure: why > 0 ? null : error.failure };
    throw error;
  }
  return { why, failure: why > 0 ? null : 'empty' };
}
