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

/**
 * How many packets the flow's canvas shows: its solid cores, each with its
 * ring, counted as clusters of opaque pixels. Halos, glows and faded arrows
 * are all see-through, so only packets count.
 */
async function packetsOnBoard(page: Page): Promise<Array<[number, number]>> {
  return page.getByTestId('flow-layer').evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];
    const { width, height } = canvas;
    const { data } = ctx.getImageData(0, 0, width, height);
    const clusters: Array<[number, number]> = [];
    const reach = 24 * window.devicePixelRatio;
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        if (data[(y * width + x) * 4 + 3]! < 250) continue;
        if (!clusters.some(([cx, cy]) => Math.hypot(cx - x, cy - y) < reach)) clusters.push([x, y]);
      }
    }
    // Where each was first met, in the page's own pixels.
    return clusters.map(
      ([x, y]) => [x / window.devicePixelRatio, y / window.devicePixelRatio] as [number, number],
    );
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
  await expect(playButton).toHaveAccessibleName('Play');
  const before = await playButton.boundingBox();
  await playButton.click();
  const status = page.getByTestId('flow-status');
  await expect(page.getByTestId('flow-controls')).toBeVisible();
  await expect(status).toHaveText('Click an arrow to break or repair it');
  // The editor is as it was, and the button that played it now stops it.
  await expect(page.getByTestId('toolbar-rectangle')).toBeVisible();
  await expect(page.getByTestId('diagrams-button')).toBeVisible();
  await expect(playButton).toHaveAccessibleName('Stop');
  await expect(playButton).toHaveAttribute('aria-pressed', 'true');
  // The same size as it was when it said Play, so the buttons to its left have
  // not moved. Measured with the mouse off the bar, which grows what it rests on.
  await page.mouse.move(600, 600);
  await expect.poll(() => playButton.boundingBox()).toEqual(before);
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
  await expect(playButton).toHaveAccessibleName('Play');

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

/** Drag out a shape and write on it. */
async function shape(
  page: Page,
  key: string,
  from: [number, number],
  to: [number, number],
  words: string,
) {
  await drag(page, key, from, to);
  await page.mouse.dblclick((from[0] + to[0]) / 2, (from[1] + to[1]) / 2);
  await page.keyboard.type(words);
  // Clicking away writes the words.
  await page.mouse.click(1100, 640);
}

test('takes turns between a decision’s answers, keeps one, and steps through the flow', async ({
  page,
}) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();

  // Order → In stock? → Ship → Done, or → Refund → Done.
  await shape(page, 'r', [100, 330], [230, 410], 'Order');
  await shape(page, 'd', [330, 300], [470, 440], 'In stock?');
  await shape(page, 'r', [600, 200], [730, 270], 'Ship');
  await shape(page, 'r', [600, 470], [730, 540], 'Refund');
  await shape(page, 'r', [860, 330], [990, 410], 'Done');
  await drag(page, 'a', [165, 370], [400, 370]);
  await drag(page, 'a', [400, 355], [665, 235]);
  await drag(page, 'a', [400, 385], [665, 505]);
  await drag(page, 'a', [665, 235], [925, 370]);
  await drag(page, 'a', [665, 505], [925, 370]);
  await page.keyboard.press('Escape');

  await page.getByTestId('flow-button').click();
  await expect(page.getByTestId('flow-status')).toHaveText(
    'Click an arrow to break it, or a diamond to pick its answer',
  );
  await page.getByTestId('flow-steps-toggle').click();
  // A press on the board hands the keys back from the buttons to the flow.
  await page.mouse.click(1100, 640);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('flow-play')).toHaveAttribute('aria-label', 'Play');
  const steps = page.getByTestId('flow-step');
  const shipping = ['1Order → In stock?', '2In stock? → Ship', '3Ship → Done'];
  const refunding = ['1Order → In stock?', '2In stock? → Refund', '3Refund → Done'];
  const answer = page.getByTestId('flow-next-answer');

  // The first round takes the first answer, and the next round the other:
  // three steps on from anywhere in the first round is in the second.
  await expect(steps).toHaveText(shipping);
  await expect(answer).toHaveAttribute('aria-label', 'Next answer · Its answers take turns');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await expect(steps).toHaveText(refunding);

  // A click on the diamond keeps it on the answer after the one showing,
  // round after round.
  await page.mouse.click(400, 325);
  await expect(steps).toHaveText(shipping);
  await expect(answer).toHaveAttribute('aria-label', 'Next answer · Kept on this way');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await expect(steps).toHaveText(shipping);

  // The list moves it on too, and past its last answer back to taking turns.
  await answer.click();
  await expect(steps).toHaveText(refunding);
  await answer.click();
  await expect(answer).toHaveAttribute('aria-label', 'Next answer · Its answers take turns');

  // A click on a step goes to it.
  const current = page.locator('[data-testid="flow-step"][aria-current="step"]');
  await steps.nth(2).getByRole('button').first().click();
  await expect(current).toHaveCount(1);
  await expect(current).toContainText('→ Done');
});

test('sends one packet down a stretch two arrows share, and parts it where they part', async ({
  page,
}) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();

  // Two elbow arrows from the same spot on Login, running right together
  // before one turns down to Audit, near, and the other goes on to Access, far.
  await shape(page, 'r', [100, 330], [230, 410], 'Login');
  await shape(page, 'r', [850, 130], [980, 200], 'Access');
  await shape(page, 'r', [480, 540], [610, 610], 'Audit');
  await page.keyboard.press('a');
  await page.getByRole('radio', { name: 'Elbow' }).check({ force: true });
  await drag(page, 'a', [229, 370], [915, 165]);
  await drag(page, 'a', [229, 370], [545, 575]);
  await page.keyboard.press('Escape');

  // Played slowly. Paced each by its own arrow, the far one's packet would
  // have pulled ahead of the near one's well before the fork; instead there
  // is one packet well along the shared stretch, and two once they part.
  await page.getByTestId('flow-button').click();
  await page.getByTestId('flow-speed-0.5').click();
  const watch = { intervals: [40], timeout: 15_000 };
  await expect
    .poll(async () => {
      const packets = await packetsOnBoard(page);
      return packets.length === 1 && packets[0]![0] > 300;
    }, watch)
    .toBe(true);
  await expect.poll(async () => (await packetsOnBoard(page)).length, watch).toBe(2);
});

test('plays a forked arrow as one request that splits where its branches part', async ({
  page,
}) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();

  // login → access, then forked a little way along to Audit log: the branch
  // leaves the branch point beside the rest of the arrow and turns down later.
  await shape(page, 'r', [100, 300], [300, 350], 'login');
  await shape(page, 'r', [700, 300], [850, 350], 'access');
  await shape(page, 'r', [700, 500], [850, 550], 'Audit log');
  await page.keyboard.press('a');
  await page.getByRole('radio', { name: 'Elbow' }).check({ force: true });
  await drag(page, 'a', [200, 325], [775, 325]);
  await drag(page, 'a', [420, 325], [775, 525]);
  await page.keyboard.press('Escape');

  // Played slowly: one packet goes on past the branch point while the two
  // branches run together, and only then are there two.
  await page.getByTestId('flow-button').click();
  await page.getByTestId('flow-speed-0.5').click();
  await page.mouse.click(1100, 640);
  const watch = { intervals: [40], timeout: 15_000 };
  await expect
    .poll(async () => {
      const packets = await packetsOnBoard(page);
      return packets.length === 1 && packets[0]![0] > 490;
    }, watch)
    .toBe(true);
  await expect.poll(async () => (await packetsOnBoard(page)).length, watch).toBe(2);
});

test('runs the board as a load test, names what overloads, and keeps box settings on the board', async ({
  page,
}) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();

  // Users → API → Postgres: the API runs two copies of 200 a second, the
  // database one of 300.
  await shape(page, 'r', [100, 330], [240, 400], 'Users');
  await shape(page, 'r', [420, 330], [560, 400], 'API');
  await shape(page, 'r', [740, 330], [880, 400], 'Postgres');
  await drag(page, 'a', [170, 365], [490, 365]);
  await drag(page, 'a', [490, 365], [810, 365]);
  await page.keyboard.press('Escape');

  await page.getByTestId('flow-button').click();
  await page.getByTestId('flow-load-toggle').click();
  await expect(page.getByTestId('load-bar')).toBeVisible();
  await expect(page.getByTestId('load-badge')).toHaveCount(3);
  const bottleneck = page.getByTestId('load-bottleneck');
  await expect(bottleneck).toContainText('none');

  // Ten times the traffic: the API, at 400 a second, is what gives first.
  // Escape closes the list and leaves the flow playing.
  await page.getByTestId('load-traffic').click();
  await expect(page.getByTestId('load-traffic-option')).toHaveCount(6);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('load-traffic-option')).toHaveCount(0);
  await expect(page.getByTestId('flow-controls')).toBeVisible();
  await page.getByTestId('load-traffic').click();
  await page.locator('[data-testid="load-traffic-option"][data-value="10"]').click();
  await expect(page.getByTestId('load-traffic')).toHaveAccessibleName('Traffic: 10×');
  const api = page.locator('[data-testid="load-badge"]').filter({ hasText: 'fail' }).first();
  await expect(bottleneck).toContainText('API', { timeout: 15_000 });
  await expect(
    page.locator('[data-testid="load-badge"][data-health="overloaded"]').first(),
  ).toBeVisible();
  await page.getByTestId('load-checks').click();
  await expect(page.getByTestId('flow-check').first()).toContainText('API is sent');

  // Ten copies of the API move the bottleneck on to the database.
  await api.click();
  const panel = page.getByTestId('flow-box-panel');
  await expect(panel).toContainText('API');
  const copies = panel.getByLabel('Copies');
  await copies.fill('10');
  await expect(bottleneck).toContainText('Postgres', { timeout: 15_000 });

  // The settings are the board's: still there once it is opened again.
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  await page.getByTestId('flow-button').click();
  await page.getByTestId('flow-load-toggle').click();
  await page.mouse.click(490, 365);
  await expect(page.getByTestId('flow-box-panel').getByLabel('Copies')).toHaveValue('10');
});

test('keeps the flow’s bar clear of the buttons at the top right, and its panels clear of the bar', async ({
  page,
}) => {
  // A laptop's window: too narrow for the bar centred beside the top row.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();

  await shape(page, 'r', [100, 330], [240, 400], 'Users');
  await shape(page, 'r', [420, 330], [560, 400], 'API');
  await drag(page, 'a', [170, 365], [490, 365]);
  await page.keyboard.press('Escape');

  type Box = { x: number; y: number; width: number; height: number };
  const apart = (a: Box | null, b: Box | null) =>
    Boolean(a && b) &&
    (a!.x + a!.width <= b!.x ||
      b!.x + b!.width <= a!.x ||
      a!.y + a!.height <= b!.y ||
      b!.y + b!.height <= a!.y);
  const topRight = page.locator('.cf-top-right-dock');
  const buttons = page.getByTestId('flow-controls').getByRole('toolbar');

  await page.getByTestId('flow-button').click();
  await expect(buttons).toBeVisible();
  expect(apart(await buttons.boundingBox(), await topRight.boundingBox())).toBe(true);

  await page.getByTestId('flow-load-toggle').click();
  await page.mouse.click(490, 365);
  const panel = page.getByTestId('flow-box-panel');
  await expect(panel).toBeVisible();
  expect(apart(await buttons.boundingBox(), await topRight.boundingBox())).toBe(true);
  expect(apart(await page.getByTestId('load-bar').boundingBox(), await panel.boundingBox())).toBe(
    true,
  );
  // The checks, at the bar's far end, can still be reached with the panel open.
  await page.getByTestId('load-checks').click();
  await expect(page.getByTestId('flow-checks')).toBeVisible();
});

test('keeps the flow’s bar up in the top row on a tablet, as on a wide screen', async ({
  page,
}) => {
  // An 11-inch tablet held sideways.
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();

  await shape(page, 'r', [100, 330], [240, 400], 'Users');
  await shape(page, 'r', [420, 330], [560, 400], 'API');
  await drag(page, 'a', [170, 365], [490, 365]);
  await page.keyboard.press('Escape');

  const topRight = page.locator('.cf-top-right-dock');
  const buttons = page.getByTestId('flow-controls').getByRole('toolbar');
  await page.getByTestId('flow-button').click();
  await expect(buttons).toBeVisible();

  // Level with the buttons at the top right and short of them, not under them.
  const ours = (await buttons.boundingBox())!;
  const row = (await topRight.boundingBox())!;
  expect(Math.abs(ours.y + ours.height / 2 - (row.y + row.height / 2))).toBeLessThan(2);
  expect(ours.x + ours.width).toBeLessThanOrEqual(row.x - 8);
  await expect(page.getByTestId('flow-controls')).not.toHaveAttribute('data-lower', '');
});

test('makes a box fail on purpose, sends a spike of traffic, and repairs it all', async ({
  page,
}) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();

  await shape(page, 'r', [100, 330], [240, 400], 'Users');
  await shape(page, 'r', [420, 330], [560, 400], 'API');
  await shape(page, 'r', [740, 330], [880, 400], 'Postgres');
  await drag(page, 'a', [170, 365], [490, 365]);
  await drag(page, 'a', [490, 365], [810, 365]);
  await page.keyboard.press('Escape');

  await page.getByTestId('flow-button').click();
  await page.getByTestId('flow-load-toggle').click();
  await expect(page.getByTestId('load-badge')).toHaveCount(3);
  const status = page.getByTestId('flow-status');
  const users = page.locator('[data-testid="load-badge"]').filter({ hasText: 'answered' });

  // The database turned off: every request fails, which the users feel.
  await page.mouse.click(810, 365);
  const panel = page.getByTestId('flow-box-panel');
  await expect(panel).toContainText('What if');
  const database = page.locator(
    `[data-testid="load-badge"][data-shape-id="${await panel.getAttribute('data-shape-id')}"]`,
  );
  await expect(panel.getByTestId('flow-fault-fewerCopies')).toHaveCount(0);
  await panel.getByTestId('flow-fault-off').click();
  await expect(panel.getByTestId('flow-fault-off')).toHaveAttribute('aria-pressed', 'true');
  await expect(database).toHaveAttribute('data-health', 'down');
  await expect(database).toHaveAttribute('data-faulted', '');
  await expect(users).toHaveAttribute('data-health', 'overloaded', { timeout: 15_000 });
  await expect(status).toContainText('1 box made to fail');

  // Repair all mends it, and the users are answered again.
  await page.getByTestId('flow-repair-all').click();
  await expect(panel.getByTestId('flow-fault-off')).toHaveAttribute('aria-pressed', 'false');
  await expect(database).not.toHaveAttribute('data-faulted', '');
  await expect(status).not.toContainText('made to fail');
  await expect(page.getByTestId('flow-repair-all')).toHaveCount(0);
  await expect(users).toHaveAttribute('data-health', 'ok', { timeout: 15_000 });

  // A spike: five times the traffic, which something gives under, until it
  // is ended early.
  const spike = page.getByTestId('load-spike');
  await spike.click();
  await expect(spike).toHaveAttribute('aria-pressed', 'true');
  await expect(spike).toContainText('left');
  await expect(page.getByTestId('load-bottleneck')).not.toContainText('none', {
    timeout: 15_000,
  });
  await spike.click();
  await expect(spike).toHaveAttribute('aria-pressed', 'false');
  await expect(spike).toContainText('Traffic spike');
});

test('finds where the system breaks, names what gives way, and copies the results', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();

  // Users send 100 a second; the API handles 400 and Postgres 300, so
  // Postgres gives way at about 3× and the API, given room behind it, at 4×.
  await shape(page, 'r', [100, 330], [240, 400], 'Users');
  await shape(page, 'r', [420, 330], [560, 400], 'API');
  await shape(page, 'r', [740, 330], [880, 400], 'Postgres');
  await drag(page, 'a', [170, 365], [490, 365]);
  await drag(page, 'a', [490, 365], [810, 365]);
  await page.keyboard.press('Escape');

  await page.getByTestId('flow-button').click();
  await page.getByTestId('flow-load-toggle').click();
  await page.getByTestId('load-results').click();
  await expect(page.getByTestId('load-results')).toHaveAttribute('aria-pressed', 'true');
  const results = page.getByTestId('flow-results');
  const designed = results.getByTestId('flow-results-designed');
  await expect(designed).toHaveAttribute('data-kind', 'breaks');
  await expect(designed).toContainText(/Breaks at about 3(\.\d)?× your traffic/);
  await expect(designed.getByTestId('flow-results-box')).toHaveText([
    'Postgres runs out of room first',
    'Then API, at about 4×',
  ]);
  await expect(results.getByTestId('flow-results-tried')).toHaveCount(0);

  // What is made to fail is set beside it, and the timeline marks when.
  await page.mouse.click(810, 365);
  await page.getByTestId('flow-box-panel').getByTestId('flow-fault-off').click();
  await page.getByTestId('load-results').click();
  const tried = results.getByTestId('flow-results-tried');
  await expect(tried).toHaveAttribute('data-kind', 'already');
  await expect(tried).toContainText('Fails even with very little traffic');
  await expect(results.getByTestId('load-answered')).toBeVisible({ timeout: 15_000 });
  await expect(results.locator('[data-testid="load-answered"] [data-mark="fault"]')).toHaveCount(1);

  // Repair all takes it away again.
  await page.getByTestId('flow-repair-all').click();
  await expect(tried).toHaveCount(0);

  // A box named opens its settings, to give it more room.
  await designed.getByTestId('flow-results-box').first().click();
  await expect(page.getByTestId('flow-box-panel')).toContainText('Postgres');
  await page.getByTestId('load-results').click();

  // Copied as text, with a word that it was.
  await results.getByTestId('flow-results-copy').click();
  await expect(page.getByText('Results copied')).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text.split('\n')[0]).toBe('Load test results');
  expect(text).toMatch(/Breaks at about 3(\.\d)?× your traffic · About 3\d0 requests a second/);
  expect(text).toContain('Postgres runs out of room first · Then API, at about 4×');
  expect(text).toContain('Right now at 1×:');
});

test('saves scenarios on the board, runs them again, and says whether a change made things better', async ({
  page,
}) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();

  await shape(page, 'r', [100, 330], [240, 400], 'Users');
  await shape(page, 'r', [420, 330], [560, 400], 'API');
  await shape(page, 'r', [740, 330], [880, 400], 'Postgres');
  await drag(page, 'a', [170, 365], [490, 365]);
  await drag(page, 'a', [490, 365], [810, 365]);
  await page.keyboard.press('Escape');

  await page.getByTestId('flow-button').click();
  await page.getByTestId('flow-load-toggle').click();
  await page.getByTestId('load-scenarios').click();
  const panel = page.getByTestId('flow-scenarios');
  await expect(panel.getByTestId('flow-scenarios-none')).toBeVisible();
  const rows = panel.getByTestId('flow-scenario');
  const names = panel.getByTestId('flow-scenario-name');

  // What runs now, saved as it is: one times the traffic, nothing failing.
  await panel.getByTestId('flow-scenario-save').click();
  await panel.getByTestId('flow-scenario-name-input').fill('Normal day');
  await page.keyboard.press('Enter');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('data-active', '');
  await expect(rows.first().getByTestId('flow-scenario-setup')).toHaveText(
    '1× · nothing made to fail',
  );
  await expect(rows.first()).toContainText('Now · At 1×: 100% answered · breaks at about 3');

  // Five times the traffic is not the scenario any more, until saved as its own.
  await page.getByTestId('load-traffic').click();
  await page.locator('[data-testid="load-traffic-option"][data-value="5"]').click();
  await expect(rows.first()).toContainText('Changed since you ran it');
  await panel.getByTestId('flow-scenario-save').click();
  await panel.getByTestId('flow-scenario-name-input').fill('Black Friday');
  await panel.getByTestId('flow-scenario-name-save').click();
  await expect(names).toHaveText(['Black Friday', 'Normal day']);
  const black = rows.first();
  await expect(black).toContainText(/Now · At 5×: \d\d(\.\d)?% answered/);

  // More room for the API and Postgres: Black Friday, still running, is better.
  await page.mouse.click(490, 365);
  await page.getByTestId('flow-box-panel').getByLabel('Copies').fill('10');
  await page.mouse.click(810, 365);
  await page.getByTestId('flow-box-panel').getByLabel('Copies').fill('3');
  await page.getByTestId('load-scenarios').click();
  await expect(black.getByTestId('flow-scenario-change')).toHaveAttribute('data-change', 'better');
  await expect(black).toContainText('Now · At 5×: 100% answered');

  // Running Normal day puts its traffic back.
  await rows.nth(1).getByTestId('flow-scenario-run').click();
  await expect(page.getByTestId('load-traffic')).toHaveAccessibleName('Traffic: 1×');
  await expect(rows.nth(1)).toHaveAttribute('data-active', '');

  // Renamed through its menu; Escape in the name leaves the flow playing.
  await rows.nth(1).getByTestId('flow-scenario-options').click();
  await page.getByTestId('flow-scenario-rename').click();
  await panel.getByTestId('flow-scenario-name-input').press('Escape');
  await expect(page.getByTestId('flow-controls')).toBeVisible();
  await rows.nth(1).getByTestId('flow-scenario-options').click();
  await page.getByTestId('flow-scenario-rename').click();
  await panel.getByTestId('flow-scenario-name-input').fill('Quiet Tuesday');
  await page.keyboard.press('Enter');
  await expect(names).toHaveText(['Black Friday', 'Quiet Tuesday']);

  // The scenarios are the board's: still there once it is opened again,
  // with what each found last.
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  await page.getByTestId('flow-button').click();
  await page.getByTestId('flow-load-toggle').click();
  await page.getByTestId('load-scenarios').click();
  await expect(names).toHaveText(['Black Friday', 'Quiet Tuesday']);
  await expect(rows.first().getByTestId('flow-scenario-last')).toContainText(
    'At 5×: 100% answered',
  );

  // Deleted, asked twice.
  await rows.nth(1).getByTestId('flow-scenario-options').click();
  await page.getByTestId('flow-scenario-delete').click();
  await expect(page.getByTestId('flow-scenario-delete')).toHaveText('Click again to delete');
  await page.getByTestId('flow-scenario-delete').click();
  await expect(names).toHaveText(['Black Friday']);
});
