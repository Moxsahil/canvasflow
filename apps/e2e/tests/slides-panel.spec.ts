import { expect, test, type Page } from '@playwright/test';
import { EDITOR } from './support/urls';

/**
 * The slides panel, end to end, on the board kept in the browser: slides
 * added with Alt+A, renamed, put in another order by keyboard and by drag,
 * the order kept across a reload and taken back by an undo.
 *
 * Needs only the editor running; nothing here signs in.
 *
 *   pnpm --filter @canvasflow/e2e test:e2e --project=slides
 */

test.describe.configure({ timeout: 60_000 });

const panel = (page: Page) => page.getByTestId('slides-panel');
const names = (page: Page) => panel(page).locator('li p').allTextContents();

test('adds, renames and reorders slides, and keeps the order', async ({ page }) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  // Three slides from the keyboard; the first opens the panel.
  await page.mouse.click(700, 650);
  for (let i = 0; i < 3; i++) await page.keyboard.press('Alt+a');
  await expect(panel(page)).toBeVisible();
  await expect.poll(() => names(page)).toEqual(['Slide 1', 'Slide 2', 'Slide 3']);
  await expect(panel(page)).toContainText('3 slides');

  // A double-click on a name renames the frame.
  await panel(page).locator('li p').nth(1).dblclick();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Agenda');
  await page.keyboard.press('Enter');
  await expect.poll(() => names(page)).toEqual(['Slide 1', 'Agenda', 'Slide 3']);

  // Alt+Up moves the focused slide earlier, and the cursor stays on it.
  const third = panel(page).getByRole('button', { name: 'Slide 3: Slide 3' });
  await third.focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(() => names(page)).toEqual(['Slide 1', 'Slide 3', 'Agenda']);
  await expect(panel(page).getByRole('button', { name: 'Slide 2: Slide 3' })).toBeFocused();

  // A drag moves one too.
  const rows = panel(page).locator('li');
  const last = (await rows.nth(2).boundingBox())!;
  const first = (await rows.nth(0).boundingBox())!;
  await page.mouse.move(last.x + 80, last.y + 40);
  await page.mouse.down();
  await page.mouse.move(last.x + 80, last.y + 20, { steps: 3 });
  await page.mouse.move(first.x + 80, first.y + 8, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => names(page)).toEqual(['Agenda', 'Slide 1', 'Slide 3']);

  // The order is the board's: it is there after a reload.
  await page.waitForTimeout(500);
  await page.reload();
  await page.mouse.click(700, 650);
  await page.keyboard.press('ControlOrMeta+/');
  await page.keyboard.type('Show or hide slides');
  await page.keyboard.press('Enter');
  await expect.poll(() => names(page)).toEqual(['Agenda', 'Slide 1', 'Slide 3']);

  // An undo takes back a move, as one step.
  await page.mouse.click(700, 800);
  await panel(page).getByRole('button', { name: 'Slide 1: Agenda' }).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(() => names(page)).toEqual(['Slide 1', 'Agenda', 'Slide 3']);
  await page.mouse.click(700, 800);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => names(page)).toEqual(['Agenda', 'Slide 1', 'Slide 3']);
});

test('shows how to make a slide on a board with none', async ({ page }) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  // The Slides button in the bar at the top right opens the panel, and is lit
  // while it is up.
  const button = page.getByTestId('slides-button');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(panel(page)).toContainText('No slides yet');
  await panel(page).getByRole('button', { name: 'Add slide' }).last().click();
  await expect.poll(() => names(page)).toEqual(['Slide 1']);
  // Pressed again, it puts the panel away.
  await button.click();
  await expect(panel(page)).toBeHidden();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});
