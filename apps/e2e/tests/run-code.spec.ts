import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { EDITOR } from './support/urls';

/**
 * Running a code block, end to end, on the board kept in the browser: what it
 * prints, the line an error names, a loop with no end stopped, and the code
 * kept away from the board, its storage and the network.
 *
 * Needs only the editor running; nothing here signs in.
 *
 *   pnpm --filter @canvasflow/e2e test:e2e --project=run-code
 */

test.describe.configure({ timeout: 60_000 });
test.use({ actionTimeout: 10_000 });

const output = (page: Page) => page.getByTestId('code-output');

async function addCode(page: Page, code: string) {
  await page.goto(`${EDITOR}/`);
  // The page can finish loading before the board listens for keys.
  await expect(async () => {
    await page.keyboard.press('/');
    await expect(page.getByTestId('insert-code')).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 20_000 });
  await page.getByTestId('insert-code').click();
  const editor = page.getByTestId('code-editor');
  await expect(editor).toBeVisible();
  await editor.fill(code);
  await page.keyboard.press('Control+Enter');
  await expect(editor).toBeHidden();
}

async function run(page: Page, status: string) {
  await page.getByTestId('code-run').click();
  await expect(output(page)).toHaveAttribute('data-status', status, { timeout: 15_000 });
}

test('shows what the code printed, and puts it away', async ({ page }) => {
  await addCode(
    page,
    `const total = [1, 2, 3].reduce((a, b) => a + b);\nconsole.log('Total', total);`,
  );
  await expect(output(page)).toHaveCount(0);
  await run(page, 'done');
  await expect(output(page)).toContainText('Total 6');
  // The frame it ran in goes with the run.
  await expect(page.locator('iframe[sandbox="allow-scripts"]')).toHaveCount(0);
  await page.getByTestId('code-output-close').click();
  await expect(output(page)).toHaveCount(0);
});

test('names the line of an error thrown, and of code that cannot be read', async ({ page }) => {
  await addCode(
    page,
    `console.log('before');\nfor (let i = 0; i < 40; i++) console.log(i);\ntotal + 1;`,
  );
  await run(page, 'failed');
  await expect(output(page)).toContainText('before');
  await expect(page.getByTestId('code-output-error')).toHaveText(
    'Line 3: ReferenceError: total is not defined',
  );
  // Brought into view past everything printed before it.
  const below = await page
    .getByRole('log')
    .evaluate((log) => log.scrollHeight - log.clientHeight - log.scrollTop);
  expect(below).toBeLessThan(2);
  await page.reload();
  await addCode(page, `const a = 1;\nconst b = ;\nconsole.log(a);`);
  await page.getByTestId('code-run').last().click();
  await expect(page.getByTestId('code-output-error')).toHaveText(/^Line 2: SyntaxError: /);
});

test('stops a loop with no end, by itself and when asked', async ({ page }) => {
  await addCode(page, `console.log('started');\nwhile (true) {}`);
  await page.getByTestId('code-run').click();
  await expect(output(page)).toContainText('started');
  await expect(page.getByTestId('code-run')).toHaveText('Stop');
  await page.getByTestId('code-run').click();
  await expect(output(page)).toHaveAttribute('data-status', 'stopped');
  await run(page, 'timeout');
  await expect(output(page)).toContainText('more than 5 seconds');
});

test('keeps the code from the board, its storage and the network', async ({ page }) => {
  // A real server, counting what reaches it: the browser also reports the
  // requests its policy refused to send.
  const asked: string[] = [];
  const server = createServer((request, response) => {
    asked.push(request.url ?? '');
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Content-Type', 'text/javascript');
    response.end('');
  });
  server.on('upgrade', (request, socket) => {
    asked.push(request.url ?? '');
    socket.destroy();
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await addCode(
    page,
    // In short lines: a wide block would reach under the style panel.
    `const tryTo = async (name, go) => {
  try {
    await go();
    console.log(name, 'allowed');
  } catch {
    console.log(name, 'refused');
  }
};
console.log(
  self.origin,
  typeof document,
  typeof localStorage,
  typeof postMessage,
);
const at = '${address}/escape';
await tryTo('xhr', () => {
  const xhr = new XMLHttpRequest();
  xhr.open('GET', at, false);
  xhr.send();
});
await tryTo('import', () => import(at));
await tryTo('script', () => {
  importScripts(at);
});
await tryTo('socket', () =>
  new Promise((open, no) => {
    const url = at.replace('http', 'ws');
    const socket = new WebSocket(url);
    socket.onopen = open;
    socket.onerror = no;
  }));
await tryTo('database', () =>
  indexedDB.open('canvasflow'));`,
  );
  await run(page, 'done');
  await expect(output(page)).toContainText('null undefined undefined undefined');
  for (const name of ['xhr', 'import', 'script', 'socket', 'database']) {
    await expect(output(page)).toContainText(`${name} refused`);
  }
  expect(asked).toEqual([]);
  // The server was there to be reached: the page itself can.
  await page.evaluate((url) => fetch(url).then((reply) => reply.text()), `${address}/page`);
  expect(asked).toEqual(['/page']);
  server.close();
});
