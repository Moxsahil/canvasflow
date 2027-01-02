import { describe, expect, it } from 'vitest';
import { isRunnable, readRunMessage, toJavaScript, UnreadableCode, workerScript } from './run-code';

interface Message {
  type: string;
  kind?: string;
  text?: string;
  line?: number | null;
}

/** Run a worker's whole script with a stand-in for the worker, until it says it is over. */
async function run(javascript: string): Promise<Message[]> {
  const sent: Message[] = [];
  await new Promise<void>((resolve, reject) => {
    const scope: Record<string, unknown> = {
      setTimeout,
      setInterval,
      clearTimeout,
      clearInterval,
      addEventListener: () => {},
      postMessage: (message: Message) => {
        sent.push(message);
        if (message.type === 'end') resolve();
      },
    };
    const script = workerScript(javascript);
    try {
      new Function('self', `with (self) { ${script} }`)(scope);
    } catch (error) {
      reject(error as Error);
    }
  });
  return sent;
}

const printed = async (code: string) =>
  (await run(code)).filter((message) => message.type === 'print').map((message) => message.text);

describe('running code', () => {
  it('prints values as they would be written', async () => {
    expect(
      await printed(`
        console.log('words', 1, true, null, undefined, 5n);
        console.log([1, 'two', { three: 3 }], new Map([['a', 1]]), new Set([2]));
        class Point { constructor() { this.x = 1; } }
        console.log(new Point(), Point, () => 1);
        console.log('%s is %d%%', 'half', 50, 'extra');
      `),
    ).toEqual([
      'words 1 true null undefined 5n',
      "[ 1, 'two', { three: 3 } ] Map(1) { 'a' => 1 } Set(1) { 2 }",
      'Point { x: 1 } [class: Point] [Function]',
      'half is 50% extra',
    ]);
  });

  it('prints what loops back on itself, and what cannot be read', async () => {
    expect(
      await printed(`
        const ring = {}; ring.self = ring;
        console.log(ring);
        console.log({ get broken() { throw new Error('no'); } });
      `),
    ).toEqual(['{ self: [Circular] }', '[Unreadable]']);
  });

  it('waits for timers and awaited work before it is over', async () => {
    expect(
      await printed(`
        setTimeout(() => console.log('last'), 30);
        await new Promise((resolve) => setTimeout(resolve, 5));
        console.log('first');
      `),
    ).toEqual(['first', 'last']);
  });

  it('stops counting a timer that was cleared', async () => {
    expect(
      await printed(`
        let n = 0;
        const id = setInterval(() => { console.log(++n); if (n === 2) clearInterval(id); }, 2);
      `),
    ).toEqual(['1', '2']);
  });

  it('keeps a limited number of lines', async () => {
    const sent = await run('for (let i = 0; i < 2000; i++) console.log(i);');
    expect(sent.filter((message) => message.type === 'print')).toHaveLength(500);
    expect(sent.filter((message) => message.type === 'full')).toHaveLength(1);
  });

  it('says what was thrown, after what was printed', async () => {
    const sent = await run(`console.log('before');\nnull.x;`);
    expect(sent.map((message) => message.type)).toEqual(['print', 'fail', 'end']);
    expect(sent[1]!.text).toMatch(/^TypeError: /);
  });

  it('refuses a package with words that say why', async () => {
    const sent = await run(await toJavaScript(`import _ from 'lodash';`, 'javascript'));
    expect(sent[0]!.text).toBe("Error: Code on a board cannot load packages: 'lodash'");
  });
});

describe('toJavaScript', () => {
  it('leaves plain JavaScript as it was typed', async () => {
    const code = 'const a = 1;\nconsole.log(a);';
    expect(await toJavaScript(code, 'javascript')).toBe(code);
  });

  it('takes types out and keeps every line where it was', async () => {
    const code = `interface User {\n  name: string;\n}\nenum Size { Small, Large }\nconst user: User = { name: 'Ada' };\nconsole.log(user.name as string, Size.Large);`;
    const javascript = await toJavaScript(code, 'typescript');
    expect(javascript.split('\n')).toHaveLength(code.split('\n').length);
    expect(await printed(javascript)).toEqual(['Ada 1']);
  });

  it('names the line it could not read', async () => {
    const error = await toJavaScript('const a = 1;\nconst b = ;', 'typescript').catch(
      (thrown: unknown) => thrown,
    );
    expect(error).toBeInstanceOf(UnreadableCode);
    expect(error).toMatchObject({ line: 2, message: expect.stringMatching(/^SyntaxError: \w/) });
  });
});

describe('readRunMessage', () => {
  it('takes only what a run can say', () => {
    expect(readRunMessage({ type: 'print', kind: 'loud', text: 'hi' })).toEqual({
      type: 'print',
      kind: 'log',
      text: 'hi',
    });
    expect(readRunMessage({ type: 'print', text: 5 })).toBeNull();
    expect(readRunMessage({ type: 'other', text: 'hi' })).toBeNull();
    expect(readRunMessage(null)).toBeNull();
    expect(readRunMessage({ type: 'fail', text: 'no', line: 'x' })).toMatchObject({ line: null });
  });
});

it('runs only the languages a browser can', () => {
  expect(isRunnable('typescript')).toBe(true);
  expect(isRunnable('python')).toBe(false);
});
