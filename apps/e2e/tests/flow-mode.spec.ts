import { expect, test, type Page } from '@playwright/test';
import { EDITOR } from './support/urls';

/**
 * Flow mode, end to end, on the board kept in the browser: a flow played
 * along the arrows with the editor left as it was around it, broken and
 * repaired with a click, sped up, paused, moved about and stopped again — and
 * refused, with a word why, on a board with no arrow to play.
 *
 * Needs only the editor running; nothing here signs in.
 *
 *   pnpm --filter @canvasflow/e2e test:e2e --project=flow
 */

test.describe.configure({ mode: 'serial', timeout: 60_000 });

/** Drag out a shape or an arrow with the tool behind `key`. */
async function drag(page: Page, key: string, from: [number, number], to: [number, number]) {
  await page.keyboard.press(key);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 10 });
  await page.mouse.up();
}

/** Whether anything at all is drawn on the flow's canvas. */
async function flowDrawn(page: Page): Promise<boolean> {
  return page.getByTestId('flow-layer').evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) return true;
    return false;
  });
}

test('plays the arrows, breaks and repairs them, and leaves the board as it was', async ({
  page,
}) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();

  // A board with no arrow has nothing to play, and says so.
  await drag(page, 'r', [200, 300], [320, 380]);
  await page.getByTestId('flow-button').click();
  await expect(page.getByText('Draw an arrow between two shapes to play the flow')).toBeVisible();
  await expect(page.getByTestId('flow-controls')).toHaveCount(0);

  // Four boxes in a row, each joined to the next: A → B → C → D.
  await drag(page, 'r', [500, 300], [620, 380]);
  await drag(page, 'r', [800, 300], [920, 380]);
  await drag(page, 'r', [1100, 300], [1220, 380]);
  await drag(page, 'a', [260, 340], [560, 340]);
  await drag(page, 'a', [560, 340], [860, 340]);
  await drag(page, 'a', [860, 340], [1160, 340]);
  await page.keyboard.press('Escape');

  const playButton = page.getByTestId('flow-button');
  await expect(playButton).toHaveText('Play');
  await playButton.click();
  const status = page.getByTestId('flow-status');
  await expect(page.getByTestId('flow-controls')).toBeVisible();
  await expect(status).toHaveText('Click an arrow to break or repair it');
  // The editor is as it was, and the button that played it now stops it.
  await expect(page.getByTestId('toolbar-rectangle')).toBeVisible();
  await expect(page.getByTestId('diagrams-button')).toBeVisible();
  await expect(playButton).toHaveText('Stop');
  await expect(playButton).toHaveAttribute('aria-pressed', 'true');
  // Something moves along the arrows.
  await expect.poll(() => flowDrawn(page)).toBe(true);

  // Breaking B → C stops C → D as well.
  await page.mouse.click(710, 340);
  await expect(status).toHaveText('1 arrow broken · 1 path stopped');
  await expect(page.getByTestId('flow-repair-all')).toBeVisible();
  // A second click on it repairs it.
  await page.mouse.click(710, 340);
  await expect(status).toHaveText('Click an arrow to break or repair it');

  // A drag moves the board rather than anything on it: the arrow is found
  // where the board has carried it to.
  await page.mouse.move(700, 600);
  await page.mouse.down();
  await page.mouse.move(760, 650, { steps: 8 });
  await page.mouse.up();
  await expect(status).toHaveText('Click an arrow to break or repair it');
  await page.mouse.click(1070, 390);
  await expect(status).toHaveText('1 arrow broken');
  await page.mouse.click(770, 390);
  await expect(status).toHaveText('2 arrows broken · 1 path stopped');
  await page.getByTestId('flow-repair-all').click();
  await expect(status).toHaveText('Click an arrow to break or repair it');
  await expect(page.getByTestId('flow-repair-all')).toHaveCount(0);

  // Faster, and paused with Space.
  await page.getByTestId('flow-speed-2').click();
  await expect(page.getByTestId('flow-speed-2')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('flow-speed-1')).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.move(700, 150);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('flow-play')).toHaveAttribute('aria-label', 'Play');
  await page.keyboard.press('Space');
  await expect(page.getByTestId('flow-play')).toHaveAttribute('aria-label', 'Pause');

  // Escape stops it.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('flow-controls')).toHaveCount(0);
  await expect(page.getByTestId('flow-layer')).toHaveCount(0);
  await expect(playButton).toHaveText('Play');

  // So does the button at the top right, and so does picking a tool, which
  // goes back to editing with it.
  await playButton.click();
  await expect(page.getByTestId('flow-controls')).toBeVisible();
  await playButton.click();
  await expect(page.getByTestId('flow-controls')).toHaveCount(0);
  await playButton.click();
  await expect(page.getByTestId('flow-controls')).toBeVisible();
  await page.keyboard.press('r');
  await expect(page.getByTestId('flow-controls')).toHaveCount(0);
  await expect(page.getByTestId('toolbar-rectangle')).toBeChecked();

  // The palette plays it too.
  await page.keyboard.press('ControlOrMeta+/');
  await page.getByPlaceholder('Search for a command…').fill('Play the flow');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('flow-controls')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('flow-controls')).toHaveCount(0);
});
