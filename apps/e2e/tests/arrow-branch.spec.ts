import { expect, test, type Page } from '@playwright/test';
import { EDITOR } from './support/urls';

/**
 * Branching an arrow, end to end, on the board kept in the browser: a new
 * arrow started on an existing arrow's line forks it at a branch point, which
 * one undo takes back, and which can be picked up and moved on its own. And a
 * curved arrow bent by hand staying on the shapes it is attached to, and
 * several shapes at once sent up and down the pile.
 *
 * Needs only the editor running; nothing here signs in.
 *
 *   pnpm --filter @canvasflow/e2e test:e2e --project=branch
 */

test.describe.configure({ mode: 'serial', timeout: 60_000 });

/** Drag out a shape or an arrow, with the tool behind `key` when given one. */
async function drag(page: Page, key: string | null, from: [number, number], to: [number, number]) {
  if (key) await page.keyboard.press(key);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 12 });
  await page.mouse.up();
}

/** How many shapes are on the board, as the stats strip counts them. */
async function shapeCount(page: Page): Promise<string> {
  await page.keyboard.press('ControlOrMeta+a');
  const strip = page.locator('.cf-stats-strip');
  await expect(strip).toBeVisible();
  const text = (await strip.textContent()) ?? '';
  await page.keyboard.press('Escape');
  return /(\d+) shapes/.exec(text)?.[1] ?? text;
}

test('forks an arrow where a new one starts on it', async ({ page }) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  await page.keyboard.press('Alt+/');

  await drag(page, 'r', [150, 400], [290, 470]);
  await drag(page, 'r', [800, 250], [940, 320]);
  await drag(page, 'r', [800, 560], [940, 630]);
  await drag(page, 'a', [220, 435], [870, 285]);
  await page.keyboard.press('Escape');
  expect(await shapeCount(page)).toBe('4');

  // With arrows on the board, the arrow tool says how to fork one.
  await page.keyboard.press('a');
  await expect(page.getByTestId('branch-hint')).toHaveText('Start on an arrow to branch it');

  // Started halfway along the arrow and drawn to the third box: the arrow is
  // now two that meet at a branch point, and the new one leaves from it.
  await drag(page, null, [545, 360], [870, 595]);
  await page.keyboard.press('Escape');
  expect(await shapeCount(page)).toBe('7');

  // One undo takes the fork back whole, and one redo brings it back.
  await page.keyboard.press('ControlOrMeta+z');
  expect(await shapeCount(page)).toBe('4');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await shapeCount(page)).toBe('7');

  // The dot is a shape of its own, picked up where the lines meet.
  await page.keyboard.press('v');
  await page.mouse.click(545, 360);
  await expect(page.locator('.cf-stats-strip')).toContainText('Branch point');
  await drag(page, null, [545, 360], [600, 420]);
  await page.mouse.click(1200, 780);
  await page.mouse.click(600, 420);
  await expect(page.locator('.cf-stats-strip')).toContainText('Branch point');
});

test('starts an arrow anywhere else as it always did', async ({ page }) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  await page.keyboard.press('Alt+/');
  await drag(page, 'a', [200, 300], [600, 300]);
  // Started near, but not on, the first arrow's end: a second arrow of its own.
  await drag(page, 'a', [200, 400], [600, 400]);
  await page.keyboard.press('Escape');
  expect(await shapeCount(page)).toBe('2');
});

test('keeps a bent curved arrow on its shapes as they move', async ({ page }) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  await page.keyboard.press('Alt+/');
  const strip = page.locator('.cf-stats-strip');

  await drag(page, 'r', [200, 200], [340, 260]);
  await drag(page, 'r', [600, 480], [740, 540]);
  // Out of the bottom of the first box and into the left of the second, made a
  // curve, then pulled down by its middle.
  await drag(page, 'a', [270, 260], [600, 510]);
  await page.getByRole('radio', { name: 'Curved' }).click();
  await drag(page, null, [435, 385], [340, 520]);
  await page.mouse.click(900, 620);

  // The second box moved away by its edge: the arrow's end is still at it.
  await drag(page, null, [670, 480], [770, 330]);
  await page.waitForTimeout(600);
  await page.mouse.click(900, 620);
  await page.mouse.click(693, 363);
  await expect(strip).toContainText('Arrow');

  // That end dragged off and back on takes hold again.
  await drag(page, null, [698, 361], [560, 600]);
  await drag(page, null, [560, 600], [700, 345]);
  await page.mouse.click(900, 620);
  await drag(page, null, [770, 330], [840, 400]);
  await page.waitForTimeout(600);
  await page.mouse.click(900, 620);
  await page.mouse.click(763, 417);
  await expect(strip).toContainText('Arrow');
});

test('arranges several shapes at once', async ({ page }) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  // Three notes, each over the corner of the one before it.
  for (const at of [300, 380, 460]) {
    await page.keyboard.press('s');
    await page.mouse.click(at, at);
    await page.keyboard.type(`${at}`);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  }
  await page.keyboard.press('v');
  await page.mouse.click(230, 230);
  await page.keyboard.down('Shift');
  await page.mouse.click(440, 310);
  await page.keyboard.up('Shift');

  const board = () =>
    page
      .locator('canvas[data-layer="board"]')
      .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const under = await board();

  // The two underneath, over the third and back under it: by button, then a
  // step at a time from the keyboard.
  await page.getByRole('button', { name: 'Bring to front' }).click();
  await expect.poll(board).not.toBe(under);
  const over = await board();
  await page.getByRole('button', { name: 'Send to back' }).click();
  await expect.poll(board).toBe(under);
  await page.keyboard.press(']');
  await expect.poll(board).toBe(over);
  await page.keyboard.press('[');
  await expect.poll(board).toBe(under);
});
