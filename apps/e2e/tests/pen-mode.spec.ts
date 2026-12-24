import { randomUUID } from 'node:crypto';
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { eq, inArray } from 'drizzle-orm';
import { auditLog, createClient, memberships, users, workspaces } from '@canvasflow/db';
import { TERMS_VERSION } from '@canvasflow/types';
import { EDITOR, GATEWAY, WEB, urlOn } from './support/urls';
import { closeSidebar, openSidebar } from './support/sidebar';

/**
 * Pen mode, end to end, through the real editor on an emulated touch screen.
 *
 * A pen and a hand are driven through Chrome's own input emulation rather than
 * events made up in the page, so the browser hands the board real pointers —
 * which is what pointer capture, and telling one pointer from another, need.
 * What each step left behind is read off the stats panel's shape count.
 *
 * Needs the local web app, editor, gateway and sync-server running. Creates one
 * throwaway account through the real signup route, on Resend's test inbox so
 * nothing real is emailed, and removes it afterwards — which is why it reads
 * DATABASE_URL, from the repository's .env when it is not already set.
 *
 *   pnpm --filter @canvasflow/e2e test:e2e --project=pen
 */

try {
  process.loadEnvFile(new URL('../../../.env', import.meta.url));
} catch {
  // Already in the environment, or not available; the check below says which.
}

const EMAIL = `delivered+e2e-pen-${randomUUID().slice(0, 8)}@resend.dev`;
const PASSWORD = 'E2e!PenMode-one1';
/** Somewhere a link badge can lead that is local and opens in a new tab. */
const LINK = `${WEB}/terms`;

const db = process.env.DATABASE_URL ? createClient(process.env.DATABASE_URL) : null;

test.describe.configure({ timeout: 120_000 });

test.skip(!db, 'DATABASE_URL is not set');
test.skip(process.env.NODE_ENV === 'production', 'refusing to run against production');

test.beforeAll(async () => {
  const response = await fetch(`${GATEWAY}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: WEB },
    body: JSON.stringify({
      email: EMAIL,
      password: PASSWORD,
      name: 'E2E Pen',
      termsVersion: TERMS_VERSION,
    }),
  });
  expect(response.status, 'signup through the gateway').toBe(201);
});

test.afterAll(async () => {
  if (!db) return;
  const [row] = await db.select({ id: users.id }).from(users).where(eq(users.email, EMAIL));
  if (!row) return;
  // Boards name their owner without a cascade, so the workspaces go first.
  const owned = await db
    .select({ workspaceId: memberships.workspaceId })
    .from(memberships)
    .where(eq(memberships.userId, row.id));
  if (owned.length > 0) {
    await db.delete(workspaces).where(
      inArray(
        workspaces.id,
        owned.map((m) => m.workspaceId),
      ),
    );
  }
  await db.delete(auditLog).where(eq(auditLog.actorId, row.id));
  await db.delete(users).where(eq(users.id, row.id));
});

type PenAction = 'mousePressed' | 'mouseMoved' | 'mouseReleased';
type TouchAction = 'touchStart' | 'touchMove' | 'touchEnd';
interface Spot {
  x: number;
  y: number;
}

const pen = (cdp: CDPSession, type: PenAction, { x, y }: Spot) =>
  cdp.send('Input.dispatchMouseEvent', {
    type,
    x,
    y,
    button: 'left',
    buttons: type === 'mouseReleased' ? 0 : 1,
    clickCount: 1,
    pointerType: 'pen',
    force: 0.5,
  });

/** One hand on the screen. Id 7, so it never shares an id with a finger. */
const PALM = 7;
const palm = (cdp: CDPSession, type: TouchAction, at?: Spot) =>
  cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: at ? [{ ...at, id: PALM, radiusX: 30, radiusY: 30 }] : [],
  });

/** A pen stroke across the board, with a resting hand sliding along under it. */
async function penStroke(cdp: CDPSession, y: number, hand?: Spot) {
  await pen(cdp, 'mousePressed', { x: 200, y });
  for (let x = 220; x <= 420; x += 20) {
    await pen(cdp, 'mouseMoved', { x, y: y + Math.sin(x / 30) * 10 });
    if (hand) await palm(cdp, 'touchMove', { x: hand.x + (x - 200) / 4, y: hand.y });
  }
  await pen(cdp, 'mouseReleased', { x: 420, y });
}

/** A finger drawn straight across the board. */
async function fingerStroke(cdp: CDPSession, y: number) {
  const finger = (type: TouchAction, x?: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: x === undefined ? [] : [{ x, y, id: 1 }],
    });
  await finger('touchStart', 200);
  for (let x = 220; x <= 420; x += 20) await finger('touchMove', x);
  await finger('touchEnd');
}

/** Fingers placed together, each given an id of its own from 10 up. */
const fingers = (cdp: CDPSession, type: TouchAction, points: Spot[]) =>
  cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((at, i) => ({ ...at, id: 10 + i })),
  });

const between = (from: Spot, to: Spot, t: number): Spot => ({
  x: from.x + (to.x - from.x) * t,
  y: from.y + (to.y - from.y) * t,
});

/** Fingers dragged from one set of places to another, in ten steps, then lifted. */
async function drag(cdp: CDPSession, from: Spot[], to: Spot[]) {
  await fingers(cdp, 'touchStart', from);
  for (let i = 1; i <= 10; i += 1) {
    await fingers(
      cdp,
      'touchMove',
      from.map((at, n) => between(at, to[n]!, i / 10)),
    );
  }
  await fingers(cdp, 'touchEnd', []);
}

/** A quick tap of however many fingers. */
async function tap(cdp: CDPSession, count: number) {
  const at = Array.from({ length: count }, (_, i) => ({ x: 600 + i * 60, y: 450 }));
  await fingers(cdp, 'touchStart', at);
  await fingers(cdp, 'touchEnd', []);
}

/**
 * Where the board is looking, as the editor saves it shortly after the view
 * settles; the origin until it has moved.
 */
const camera = (page: Page) =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('cf:camera:'));
    const stored = key ? localStorage.getItem(key) : null;
    return (stored ? JSON.parse(stored) : { x: 0, y: 0, zoom: 1 }) as {
      x: number;
      y: number;
      zoom: number;
    };
  });

/** Past the moment after a pen stroke when any touch is taken for the hand holding it. */
const PEN_GRACE = 500;

/**
 * The stats panel's shape count. Asked for as the status it is, since the
 * toolbar's Shapes button carries the same name.
 */
const shapeCount = (page: Page) => page.getByRole('status', { name: 'Shapes', exact: true });

/** How long a press has to be held still to open the board's menu. */
const HOLD = 500;

/** The board's own context menu, for a selection or for the board. */
const menu = (page: Page, name: 'Selection' | 'Canvas') => page.getByRole('menu', { name });

test('a pen draws, fingers move the board, and a resting hand leaves it alone', async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 1280, height: 800 },
  });
  // The stats panel, for its shape count. Only on a first visit, so the
  // preferences the steps below change are not put back on a reload.
  await context.addInitScript(() => {
    if (!localStorage.getItem('cf:preferences')) {
      localStorage.setItem('cf:preferences', JSON.stringify({ canvasStats: true }));
    }
  });
  const page = await context.newPage();
  await page.goto(`${WEB}/login`);
  await page.getByLabel('Email', { exact: true }).fill(EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL(urlOn(EDITOR, /\/boards\//), { timeout: 45_000 });
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 20_000 });
  await expect(shapeCount(page)).toHaveText('0', { timeout: 15_000 });

  const cdp = await context.newCDPSession(page);
  // The radios sit under their icons, which take the click.
  const pickTool = (tool: string) => page.getByTestId(`toolbar-${tool}`).check({ force: true });
  await pickTool('freehand');

  await test.step('with pen mode off, a finger draws', async () => {
    await fingerStroke(cdp, 150);
    await expect(shapeCount(page)).toHaveText('1');
  });

  await test.step('the first pen turns pen mode on and takes back the hand that got there first', async () => {
    // Far enough for a stroke of its own, had it been kept.
    await palm(cdp, 'touchStart', { x: 700, y: 300 });
    for (let i = 1; i <= 8; i += 1)
      await palm(cdp, 'touchMove', { x: 700 + i * 10, y: 300 + i * 4 });
    await penStroke(cdp, 300, { x: 780, y: 332 });
    await palm(cdp, 'touchEnd');
    await expect(page.getByTestId('exit-pen-mode')).toBeVisible();
    await expect(shapeCount(page)).toHaveText('2');
  });

  await test.step('in pen mode a resting hand leaves no marks beside the pen', async () => {
    await palm(cdp, 'touchStart', { x: 700, y: 600 });
    await penStroke(cdp, 600, { x: 700, y: 600 });
    await palm(cdp, 'touchEnd');
    await expect(shapeCount(page)).toHaveText('3');
  });

  await test.step('a pen double tap still opens a text box with a hand resting', async () => {
    await pickTool('select');
    await palm(cdp, 'touchStart', { x: 900, y: 650 });
    for (let i = 0; i < 2; i += 1) {
      await pen(cdp, 'mousePressed', { x: 900, y: 200 });
      await pen(cdp, 'mouseReleased', { x: 900, y: 200 });
    }
    await expect(page.locator('textarea')).toBeVisible();
    await palm(cdp, 'touchEnd');
    await page.keyboard.press('Escape');
  });

  await test.step('a hand on a link badge does not follow it; a pen does', async () => {
    // The first finger stroke, straight along y = 150, selected and linked.
    await page.mouse.click(300, 150);
    await page.keyboard.press('ControlOrMeta+k');
    await page.getByTestId('link-box-input').fill(LINK);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    const badge = page.getByTestId('link-badge');
    await expect(badge).toBeVisible();
    const box = (await badge.boundingBox())!;
    const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

    const opened: Page[] = [];
    context.on('page', (tab) => opened.push(tab));
    await palm(cdp, 'touchStart', centre);
    await palm(cdp, 'touchEnd');
    await page.waitForTimeout(1000);
    expect(opened, 'a hand lifting off the badge opened the link').toHaveLength(0);

    const tab = context.waitForEvent('page');
    await pen(cdp, 'mousePressed', centre);
    await pen(cdp, 'mouseReleased', centre);
    await expect((await tab).url()).toBe(LINK);
  });

  await test.step('in pen mode one finger neither draws nor moves the board; two move it', async () => {
    await pickTool('freehand');
    await page.waitForTimeout(PEN_GRACE);
    const before = await camera(page);
    await drag(cdp, [{ x: 300, y: 450 }], [{ x: 500, y: 450 }]);
    await page.waitForTimeout(300);
    expect(await camera(page)).toEqual(before);
    await expect(shapeCount(page)).toHaveText('3');

    const left = [
      { x: 300, y: 450 },
      { x: 300, y: 550 },
    ];
    const right = [
      { x: 500, y: 450 },
      { x: 500, y: 550 },
    ];
    await drag(cdp, left, right);
    await expect
      .poll(async () => (await camera(page)).x)
      .toBeCloseTo(before.x - 200 / before.zoom, 0);
    await drag(cdp, right, left);
    await expect.poll(async () => (await camera(page)).x).toBeCloseTo(before.x, 0);
    await expect(shapeCount(page)).toHaveText('3');
  });

  await test.step('a still touch, and one just after the pen, leave the board where it is', async () => {
    await page.waitForTimeout(PEN_GRACE);
    const before = await camera(page);
    await drag(cdp, [{ x: 300, y: 450 }], [{ x: 305, y: 452 }]);
    await penStroke(cdp, 520);
    await drag(cdp, [{ x: 300, y: 450 }], [{ x: 500, y: 450 }]);
    await page.waitForTimeout(800);
    expect(await camera(page)).toEqual(before);
    await expect(shapeCount(page)).toHaveText('4');
  });

  await test.step('a hand moving the board when the pen lands puts it back', async () => {
    await page.waitForTimeout(PEN_GRACE);
    const before = await camera(page);
    await fingers(cdp, 'touchStart', [
      { x: 900, y: 500 },
      { x: 900, y: 600 },
    ]);
    for (let x = 920; x <= 1000; x += 20) {
      await fingers(cdp, 'touchMove', [
        { x, y: 500 },
        { x, y: 600 },
      ]);
    }
    await expect.poll(async () => (await camera(page)).x).not.toBeCloseTo(before.x, 0);
    await penStroke(cdp, 680);
    await fingers(cdp, 'touchEnd', []);
    await expect.poll(async () => (await camera(page)).x).toBeCloseTo(before.x, 0);
    await expect(shapeCount(page)).toHaveText('5');
  });

  await test.step('two fingers pinch to zoom, and pinch back', async () => {
    await page.waitForTimeout(PEN_GRACE);
    const before = await camera(page);
    const near = [
      { x: 590, y: 400 },
      { x: 690, y: 400 },
    ];
    const far = [
      { x: 540, y: 400 },
      { x: 740, y: 400 },
    ];
    await drag(cdp, near, far);
    await expect.poll(async () => (await camera(page)).zoom).toBeCloseTo(before.zoom * 2, 1);
    await drag(cdp, far, near);
    await expect.poll(async () => (await camera(page)).zoom).toBeCloseTo(before.zoom, 2);
    expect((await camera(page)).x).toBeCloseTo(before.x, 0);
  });

  await test.step('a thumb laid flat pinches like any finger', async () => {
    const before = await camera(page);
    // As wide as the side of a hand, which is why size can't tell them apart.
    const pinch = (type: TouchAction, spread: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints:
          type === 'touchEnd'
            ? []
            : [
                { x: 640 - spread, y: 400, id: 20, radiusX: 50, radiusY: 50 },
                { x: 640 + spread, y: 400, id: 21 },
              ],
      });
    await pinch('touchStart', 50);
    for (let spread = 55; spread <= 100; spread += 5) await pinch('touchMove', spread);
    await pinch('touchEnd', 0);
    await expect.poll(async () => (await camera(page)).zoom).toBeCloseTo(before.zoom * 2, 1);
    await drag(
      cdp,
      [
        { x: 540, y: 400 },
        { x: 740, y: 400 },
      ],
      [
        { x: 590, y: 400 },
        { x: 690, y: 400 },
      ],
    );
    await expect.poll(async () => (await camera(page)).zoom).toBeCloseTo(before.zoom, 2);
  });

  await test.step('a quick two-finger tap is undo, and three is redo', async () => {
    await tap(cdp, 2);
    await expect(shapeCount(page)).toHaveText('4');
    await tap(cdp, 3);
    await expect(shapeCount(page)).toHaveText('5');
  });

  await test.step('with the select tool, a pen held still opens the menu for what is under it', async () => {
    await pickTool('select');
    await page.waitForTimeout(PEN_GRACE);
    await pen(cdp, 'mousePressed', { x: 1000, y: 250 });
    await expect(menu(page, 'Canvas')).toBeVisible({ timeout: HOLD + 1000 });
    await pen(cdp, 'mouseReleased', { x: 1000, y: 250 });
    // Its lift belongs to the menu, which stays up for a row to be picked.
    await expect(menu(page, 'Canvas')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu(page, 'Canvas')).toBeHidden();

    // Inside the first pen stroke's wave, around y = 300. Not the straight
    // finger stroke: a shape is hit inside its bounds, and a dead-straight
    // line has none to speak of once a pinch has left the zoom a hair off 1.
    await pen(cdp, 'mousePressed', { x: 300, y: 300 });
    await expect(menu(page, 'Selection')).toBeVisible({ timeout: HOLD + 1000 });
    await pen(cdp, 'mouseReleased', { x: 300, y: 300 });
    await page.keyboard.press('Escape');
    await expect(menu(page, 'Selection')).toBeHidden();

    // Left of where the pen came down as the board went back. Read through
    // the camera it was going back from, the stroke would start out here.
    await pen(cdp, 'mousePressed', { x: 150, y: 680 });
    await expect(menu(page, 'Canvas')).toBeVisible({ timeout: HOLD + 1000 });
    await pen(cdp, 'mouseReleased', { x: 150, y: 680 });
    await page.keyboard.press('Escape');
  });

  await test.step('a hold that moves, a drawing tool, or a finger in pen mode opens no menu', async () => {
    const anyMenu = page.getByRole('menu');
    await pen(cdp, 'mousePressed', { x: 1000, y: 250 });
    for (let x = 1005; x <= 1040; x += 5) await pen(cdp, 'mouseMoved', { x, y: 250 });
    await page.waitForTimeout(HOLD + 300);
    await expect(anyMenu).toHaveCount(0);
    await pen(cdp, 'mouseReleased', { x: 1040, y: 250 });

    // With the pencil in hand a press held still is a dot, as a tap is. Off
    // to the side, clear of the spot the holds below press on the bare board.
    await pickTool('freehand');
    await pen(cdp, 'mousePressed', { x: 1100, y: 180 });
    await page.waitForTimeout(HOLD + 300);
    await expect(anyMenu).toHaveCount(0);
    await pen(cdp, 'mouseReleased', { x: 1100, y: 180 });
    await expect(shapeCount(page)).toHaveText('6');

    await pickTool('select');
    await page.waitForTimeout(PEN_GRACE);
    await fingers(cdp, 'touchStart', [{ x: 1000, y: 250 }]);
    await page.waitForTimeout(HOLD + 300);
    await expect(anyMenu).toHaveCount(0);
    await fingers(cdp, 'touchEnd', []);
    await expect(shapeCount(page)).toHaveText('6');
  });

  await test.step('Exit pen mode lets a finger draw again, until the next pen turns it back on', async () => {
    await page.getByTestId('exit-pen-mode').click();
    await expect(page.getByTestId('exit-pen-mode')).toHaveCount(0);
    // Set by the pen and the button alone: there is no row for it in Preferences.
    await openSidebar(page);
    await page.getByTestId('menu-account').click();
    await page.getByTestId('menu-preferences').click();
    await expect(page.getByTestId('preference-snapToObjects')).toBeVisible();
    await expect(page.getByTestId('preference-penMode')).toHaveCount(0);
    await page.keyboard.press('Escape');
    // The strokes below start where the open sidebar would be.
    await closeSidebar(page);

    await pickTool('freehand');
    // In the clear band between the strokes above: lower down, the shape
    // stats strip at the bottom left takes the touch instead of the canvas.
    await fingerStroke(cdp, 400);
    await expect(shapeCount(page)).toHaveText('7');
    await expect(page.getByTestId('exit-pen-mode')).toHaveCount(0);
    await penStroke(cdp, 440);
    await expect(shapeCount(page)).toHaveText('8');
    await expect(page.getByTestId('exit-pen-mode')).toBeVisible();
    const stored = await page.evaluate(() => localStorage.getItem('cf:preferences'));
    expect(JSON.parse(stored!).penMode).toBe(true);
  });

  await test.step('the button at the top left turns pen mode off again', async () => {
    await page.getByTestId('exit-pen-mode').click();
    await expect(page.getByTestId('exit-pen-mode')).toHaveCount(0);
    const stored = await page.evaluate(() => localStorage.getItem('cf:preferences'));
    expect(JSON.parse(stored!).penMode).toBe(false);
  });

  await test.step('with pen mode off, a finger held still opens the menu too', async () => {
    await pickTool('select');
    await page.waitForTimeout(PEN_GRACE);
    await fingers(cdp, 'touchStart', [{ x: 1000, y: 250 }]);
    await expect(menu(page, 'Canvas')).toBeVisible({ timeout: HOLD + 1000 });
    await fingers(cdp, 'touchEnd', []);
    await page.keyboard.press('Escape');
    await expect(menu(page, 'Canvas')).toBeHidden();
    await pickTool('freehand');
  });

  await test.step('with pen mode off, a second finger turns a stroke into a pinch', async () => {
    await page.waitForTimeout(PEN_GRACE);
    const before = await camera(page);
    // The first finger lands and starts to draw before the second arrives.
    await fingers(cdp, 'touchStart', [{ x: 590, y: 300 }]);
    await fingers(cdp, 'touchMove', [{ x: 585, y: 300 }]);
    await drag(
      cdp,
      [
        { x: 585, y: 300 },
        { x: 685, y: 300 },
      ],
      [
        { x: 535, y: 300 },
        { x: 735, y: 300 },
      ],
    );
    await expect.poll(async () => (await camera(page)).zoom).toBeGreaterThan(before.zoom * 1.5);
    await expect(shapeCount(page)).toHaveText('8');
  });
});
