import type { CodeLanguage } from '@canvasflow/canvas-engine';
import prelude from './worker-prelude.js?raw';

/** How long code may run. A loop with no end is the usual reason to get there. */
export const RUN_LIMIT_MS = 5000;

const RUNNABLE = ['javascript', 'typescript'] as const satisfies readonly CodeLanguage[];
export type RunnableLanguage = (typeof RUNNABLE)[number];

export function isRunnable(language: CodeLanguage): language is RunnableLanguage {
  return (RUNNABLE as readonly CodeLanguage[]).includes(language);
}

export type OutputKind = 'log' | 'warn' | 'error';

export interface OutputLine {
  readonly kind: OutputKind;
  readonly text: string;
}

export interface CodeRun {
  /** The code as it was when run, which the block may have moved on from. */
  readonly code: string;
  readonly status: 'running' | 'done' | 'failed' | 'stopped' | 'timeout';
  readonly lines: readonly OutputLine[];
  /** It printed more than is kept. */
  readonly cut: boolean;
  /** What ended it, and the line of the code that was on, where it is known. */
  readonly error: { readonly text: string; readonly line: number | null } | null;
}

/** What the worker, or the frame around it, says. */
export type RunMessage =
  | { readonly type: 'print'; readonly kind: OutputKind; readonly text: string }
  | { readonly type: 'full' }
  | { readonly type: 'fail'; readonly text: string; readonly line: number | null }
  /** The browser could not read the script; `line` is the script's, not the code's. */
  | { readonly type: 'unreadable'; readonly text: string; readonly line: number | null }
  | { readonly type: 'end' };

/** A message from the frame, where code that means harm could have had a hand in it. */
export function readRunMessage(data: unknown): RunMessage | null {
  if (typeof data !== 'object' || data === null) return null;
  const { type, kind, text, line } = data as Record<string, unknown>;
  if (type === 'full' || type === 'end') return { type };
  if (typeof text !== 'string') return null;
  if (type === 'print') {
    return { type, kind: kind === 'warn' || kind === 'error' ? kind : 'log', text };
  }
  if (type === 'fail' || type === 'unreadable') {
    return { type, text, line: typeof line === 'number' && line > 0 ? line : null };
  }
  return null;
}

/** Code the compiler could not read, and the line it stopped at. */
export class UnreadableCode extends Error {
  constructor(
    message: string,
    readonly line: number | null,
  ) {
    super(message);
  }
}

/** Written as a module. Only these go through the compiler; other JavaScript runs as typed. */
const MODULE_SYNTAX = /^\s*(import|export)\b/m;

/**
 * The code as plain JavaScript a function can hold: types taken out, and
 * imports and exports turned into calls. Every line stays on its own line, so
 * the line an error names is the line that was typed.
 */
export async function toJavaScript(code: string, language: RunnableLanguage): Promise<string> {
  if (language === 'javascript' && !MODULE_SYNTAX.test(code)) return code;
  const { transform } = await import('sucrase');
  try {
    return transform(code, {
      transforms: language === 'typescript' ? ['typescript', 'imports'] : ['imports'],
      disableESTransforms: true,
    }).code;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const place = / \((\d+):\d+\)$/.exec(message);
    throw new UnreadableCode(
      `SyntaxError: ${message.replace(/^Error transforming [^:]*: /, '').replace(/ \(\d+:\d+\)$/, '')}`,
      place ? Number(place[1]) : null,
    );
  }
}

/** The line of the worker's script the code starts on. */
const FIRST_LINE = prelude.split('\n').length + 2;

/**
 * The whole of the worker's script. The code is the body of a function, so it
 * can `await` and its names are its own.
 */
export function workerScript(javascript: string): string {
  return `${prelude}
__run((require, exports, module) => (async () => {
${javascript}
})(), ${FIRST_LINE});`;
}

/** A line of the worker's script as one of the code's. */
export function codeLineOf(scriptLine: number | null, code: string): number | null {
  if (scriptLine === null) return null;
  const last = code.split('\n').length;
  // A bracket never closed is only missed after the last line.
  return Math.min(Math.max(scriptLine - FIRST_LINE + 1, 1), last);
}

/**
 * The page the worker is started from. Framed with scripts and nothing else,
 * it has an origin of its own, so nothing in it can read the board, its
 * storage or its cookies; and its policy, which the worker is held to as well,
 * lets nothing out to the network.
 *
 * It passes on a limited number of messages, whatever the worker sends.
 */
const FRAME = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:"><script>
addEventListener('message', (event) => {
  if (event.source !== parent) return;
  const say = (message) => parent.postMessage(message, '*');
  const worker = new Worker(URL.createObjectURL(new Blob([event.data], { type: 'text/javascript' })));
  let left = 600;
  worker.onmessage = ({ data }) => {
    if (left-- > 0) say(data);
  };
  worker.onerror = (error) => {
    error.preventDefault();
    say({ type: 'unreadable', text: String(error.message || 'SyntaxError').replace(/^Uncaught /, ''), line: error.lineno || null });
  };
}, { once: true });
</script>`;

/** How often what has been printed is shown, so a busy loop does not redraw the board for each line. */
const SHOW_EVERY_MS = 50;

/**
 * Run some code away from the board, telling `onChange` of each step. Returns
 * what stops it.
 *
 * It runs in a worker, so a loop with no end holds up nothing here, inside a
 * frame that is thrown away, and the worker with it, when the run is over.
 */
export function runCode(
  code: string,
  language: RunnableLanguage,
  onChange: (run: CodeRun) => void,
): () => void {
  let run: CodeRun = { code, status: 'running', lines: [], cut: false, error: null };
  let frame: HTMLIFrameElement | null = null;
  let limit: ReturnType<typeof setTimeout> | undefined;
  let showing: ReturnType<typeof setTimeout> | undefined;

  const show = () => {
    clearTimeout(showing);
    showing = undefined;
    onChange(run);
  };
  const finish = (status: CodeRun['status'], error: CodeRun['error'] = null) => {
    if (run.status !== 'running') return;
    run = { ...run, status, error };
    clearTimeout(limit);
    window.removeEventListener('message', hear);
    frame?.remove();
    show();
  };
  const hear = (event: MessageEvent) => {
    if (!frame || event.source !== frame.contentWindow) return;
    const message = readRunMessage(event.data);
    switch (message?.type) {
      case 'print':
        run = { ...run, lines: [...run.lines, { kind: message.kind, text: message.text }] };
        showing ??= setTimeout(show, SHOW_EVERY_MS);
        break;
      case 'full':
        run = { ...run, cut: true };
        showing ??= setTimeout(show, SHOW_EVERY_MS);
        break;
      case 'fail':
        finish('failed', { text: message.text, line: message.line });
        break;
      case 'unreadable':
        finish('failed', { text: message.text, line: codeLineOf(message.line, code) });
        break;
      case 'end':
        finish('done');
        break;
    }
  };

  onChange(run);
  void toJavaScript(code, language).then(
    (javascript) => {
      // Stopped while the compiler was still on its way.
      if (run.status !== 'running') return;
      const page = document.createElement('iframe');
      page.hidden = true;
      page.title = 'Code';
      page.setAttribute('sandbox', 'allow-scripts');
      page.srcdoc = FRAME;
      page.addEventListener(
        'load',
        () => {
          // The frame has no origin to name; the message is only the code.
          page.contentWindow?.postMessage(workerScript(javascript), '*');
          limit = setTimeout(() => finish('timeout'), RUN_LIMIT_MS);
        },
        { once: true },
      );
      frame = page;
      window.addEventListener('message', hear);
      document.body.append(page);
    },
    (error: unknown) => {
      finish('failed', {
        text: error instanceof Error ? error.message : String(error),
        line: error instanceof UnreadableCode ? error.line : null,
      });
    },
  );
  return () => finish('stopped');
}
