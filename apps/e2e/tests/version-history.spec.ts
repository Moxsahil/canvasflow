import { createHash, randomUUID } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { asc, eq, inArray, like } from 'drizzle-orm';
import {
  auditLog,
  boardVersions,
  boards,
  createClient,
  memberships,
  signInFailures,
  users,
  workspaces,
} from '@canvasflow/db';
import { TERMS_VERSION } from '@canvasflow/types';
import { EDITOR, GATEWAY, WEB, urlOn } from './support/urls';
import { openSidebar } from './support/sidebar';

/**
 * Version history, end to end: the list by day, an earlier version laid over
 * the board to look at, the board untouched by keys pressed meanwhile, and the
 * same on a phone's screen; bringing one back, and taking that back;
 * keeping one under a name; and making a new board of one, on both.
 *
 * Needs the local web app, editor, gateway and sync-server running. One
 * throwaway account on Resend's test inbox, signed in afresh for each test and
 * removed afterwards. The versions are put straight in the database, since one
 * saved by drawing would be minutes in the making.
 *
 *   pnpm --filter @canvasflow/e2e test:e2e --project=history
 */

try {
  process.loadEnvFile(new URL('../../../.env', import.meta.url));
} catch {
  // Already in the environment, or not available; the check below says which.
}

const RUN = randomUUID().slice(0, 8);
const PREFIX = 'delivered+e2e-history-';
const EMAIL = `${PREFIX}${RUN}@resend.dev`;
const PASSWORD = 'E2e!Version-history1';

const db = process.env.DATABASE_URL ? createClient(process.env.DATABASE_URL) : null;

test.describe.configure({ mode: 'serial', timeout: 120_000 });

test.skip(!db, 'DATABASE_URL is not set');
test.skip(process.env.NODE_ENV === 'production', 'refusing to run against production');

async function cleanUp() {
  if (!db) return;
  const people = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(like(users.email, `${PREFIX}%`));
  const found = people.map((person) => person.id);
  if (found.length > 0) {
    const owned = await db
      .select({ workspaceId: memberships.workspaceId })
      .from(memberships)
      .where(inArray(memberships.userId, found));
    // Boards name their owner without a cascade, so they go first, and
    // their versions with them.
    await db.delete(boards).where(inArray(boards.ownerId, found));
    if (owned.length > 0) {
      await db.delete(workspaces).where(
        inArray(
          workspaces.id,
          owned.map((row) => row.workspaceId),
        ),
      );
    }
    await db.delete(auditLog).where(inArray(auditLog.actorId, found));
    await db.delete(users).where(inArray(users.id, found));
  }
  for (const { email } of [{ email: EMAIL }, ...people]) {
    const digest = createHash('sha256').update(email).digest('hex');
    await db.delete(signInFailures).where(eq(signInFailures.emailHash, digest));
  }
}

test.beforeAll(async () => {
  test.setTimeout(120_000);
  await cleanUp();
  const response = await fetch(`${GATEWAY}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: WEB },
    body: JSON.stringify({
      email: EMAIL,
      password: PASSWORD,
      name: 'History Tester',
      termsVersion: TERMS_VERSION,
    }),
  });
  expect(response.status, 'signup through the gateway').toBe(201);
  // Confirmed, so the "Confirm your email" notice does not sit in the corner.
  await db!.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.email, EMAIL));
});

test.afterAll(async () => {
  test.setTimeout(120_000);
  await cleanUp();
});

/** Signed in through the login form, on a board of the account's. */
async function openBoard(page: Page): Promise<string> {
  await page.goto(`${WEB}/login`);
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Email', { exact: true }).fill(EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL(urlOn(EDITOR, /\/boards\//), { timeout: 45_000 });
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 20_000 });
  return new URL(page.url()).pathname.split('/').pop()!;
}

const box = (id: string, x: number, text: string) => ({
  id,
  kind: 'rectangle',
  x,
  y: 0,
  width: 220,
  height: 140,
  rotation: 0,
  strokeColor: '#1e1e1e',
  fillColor: '#a5d8ff',
  fillStyle: 'solid',
  strokeWidth: 2,
  strokeStyle: 'solid',
  roughness: 1,
  opacity: 100,
  seed: 1,
  edges: 'round',
  text,
});

/** A version of the board as it was `hoursAgo`. */
async function addVersion(boardId: string, hoursAgo: number, shapes: object[]): Promise<string> {
  const [{ id: authorId }] = (await db!
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, EMAIL))) as [{ id: string }];
  const at = new Date(Date.now() - hoursAgo * 60 * 60 * 1000);
  const json = JSON.stringify({ format: 1, shapes });
  const drawing = gzipSync(json);
  const [row] = await db!
    .insert(boardVersions)
    .values({
      boardId,
      authorId,
      drawing,
      contentHash: createHash('sha256').update(`${json}${hoursAgo}`).digest('hex'),
      sizeBytes: drawing.length,
      createdAt: at,
      updatedAt: at,
    })
    .returning({ id: boardVersions.id });
  return row!.id;
}

/** What each saved version of the board holds, oldest first. */
async function savedVersions(boardId: string) {
  const rows = await db!
    .select()
    .from(boardVersions)
    .where(eq(boardVersions.boardId, boardId))
    .orderBy(asc(boardVersions.createdAt));
  return rows.map(({ id, label, drawing, sealed }) => {
    const { shapes } = JSON.parse(gunzipSync(drawing).toString()) as { shapes: { id: string }[] };
    return { id, label, sealed, ids: shapes.map((shape) => shape.id) };
  });
}

const versionOf = (page: Page, id: string) =>
  page.locator(`[data-testid="version-preview"][data-version-id="${id}"]`);

test('shows the board as it was, and leaves the board alone', async ({ page }) => {
  const boardId = await openBoard(page);
  const canvas = page.locator('.cf-board');
  // Something on the live board, left selected: what a stray Delete would take.
  // Tried again until it takes: a key pressed before the board is ready is lost.
  const undo = page.getByRole('button', { name: /^undo/i });
  await expect(async () => {
    await page.keyboard.press('r');
    const at = (await canvas.boundingBox())!;
    await page.mouse.move(at.x + 300, at.y + 300);
    await page.mouse.down();
    await page.mouse.move(at.x + 480, at.y + 420, { steps: 6 });
    await page.mouse.up();
    await expect(undo).toBeEnabled({ timeout: 1_500 });
  }).toPass({ timeout: 30_000 });

  const older = await addVersion(boardId, 50, [box('a', 0, 'First idea')]);
  const newer = await addVersion(boardId, 26, [box('a', 0, 'First idea'), box('b', 300, 'Second')]);

  await openSidebar(page);
  await page.getByTestId('menu-board-more').click();
  await page.getByTestId('menu-item-versionHistory').click();
  const panel = page.getByTestId('version-history');
  await expect(panel.getByTestId('version-current')).toHaveAttribute('aria-current', 'true');
  const rows = panel.getByTestId('version-row');
  await expect(rows.filter({ hasText: 'History Tester' }).first()).toBeVisible();
  await expect(panel.getByTestId('version-plan')).toContainText('Free keeps the last 7 days.');
  await expect(panel.getByTestId('version-plan')).toContainText('Upgrade to Pro');

  const count = await rows.count();
  const left = (await panel.boundingBox())!.x;
  await rows.nth(count - 1).click();
  await expect(versionOf(page, older)).toBeVisible();
  await expect(versionOf(page, older).getByRole('img')).toBeVisible();
  // Choosing one leaves the list where it was.
  expect((await panel.boundingBox())!.x).toBe(left);

  const back = page.getByTestId('version-back');
  const backAt = await back.boundingBox();

  // Keys for the board do nothing to it from here.
  await page.keyboard.press('Delete');
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => getSelection()?.toString() ?? '')).toBe('');

  await rows.nth(count - 2).click();
  await expect(versionOf(page, newer)).toBeVisible();
  // The bar is the same size for "Yesterday" as for a date.
  expect(await back.boundingBox()).toEqual(backAt);

  await back.click();
  await expect(page.getByTestId('version-preview')).toHaveCount(0);
  await expect(panel).toBeVisible();
  await expect(undo).toBeEnabled();

  // Escape is another way back, and × puts the list away.
  await rows.nth(count - 1).click();
  await expect(versionOf(page, older)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('version-preview')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Close version history' }).click();
  await expect(panel).toHaveCount(0);

  // The box drawn at the start is still there to undo.
  await undo.click();
  await expect(undo).toBeDisabled();
});

test('gives a version the whole of a phone’s screen', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  const boardId = await openBoard(page);
  const id = await addVersion(boardId, 1, [box('a', 0, 'On a phone')]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.cf-phone-menu-button').click();
  await page.getByTestId('drawer-board-actions').click();
  await page.getByText('Version history', { exact: true }).click();

  const sheet = page.getByTestId('phone-version-history');
  await expect(sheet.getByTestId('version-row').first()).toBeVisible();
  // The one an hour old is the newest, whatever else has been saved before it.
  await sheet.getByTestId('version-row').first().click();
  await expect(sheet).toHaveCount(0);
  await expect(versionOf(page, id)).toBeVisible();
  await expect(versionOf(page, id).getByRole('img')).toBeVisible();

  await page.getByTestId('version-show-list').click();
  await expect(sheet).toBeVisible();
  await sheet.getByTestId('version-row').first().click();
  await page.getByTestId('version-back').click();
  await expect(page.getByTestId('version-preview')).toHaveCount(0);
  await expect(sheet).toHaveCount(0);
});

test('brings a version back for everyone, keeps what it replaced, and undoes it', async ({
  page,
}) => {
  const boardId = await openBoard(page);
  await db!.delete(boardVersions).where(eq(boardVersions.boardId, boardId));
  const id = await addVersion(boardId, 26, [box('a', 0, 'First idea'), box('b', 300, 'Second')]);

  // Something on the live board to be replaced, and not yet saved.
  const canvas = page.locator('.cf-board');
  const undo = page.getByRole('button', { name: /^undo/i });
  await expect(async () => {
    await page.keyboard.press('r');
    const at = (await canvas.boundingBox())!;
    await page.mouse.move(at.x + 300, at.y + 300);
    await page.mouse.down();
    await page.mouse.move(at.x + 480, at.y + 420, { steps: 6 });
    await page.mouse.up();
    await expect(undo).toBeEnabled({ timeout: 1_500 });
  }).toPass({ timeout: 30_000 });

  await openSidebar(page);
  await page.getByTestId('menu-board-more').click();
  await page.getByTestId('menu-item-versionHistory').click();
  const panel = page.getByTestId('version-history');
  const oldest = panel.getByTestId('version-row').last();
  await oldest.click();
  await expect(versionOf(page, id).getByRole('img')).toBeVisible();

  // Escape answers the question, and leaves the version up behind it.
  const dialog = page.getByTestId('confirm-dialog');
  await page.getByTestId('version-restore').click();
  await expect(dialog).toContainText('Comments stay as they are.');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(versionOf(page, id)).toBeVisible();

  // Nothing is brought back unless the board as it is could be kept.
  const versionsUrl = `**/boards/${boardId}/versions`;
  await page.route(versionsUrl, (route) =>
    route.request().method() === 'POST' ? route.fulfill({ status: 503 }) : route.fallback(),
  );
  await page.getByTestId('version-restore').click();
  await page.getByTestId('confirm-dialog-confirm').click();
  await expect(dialog.getByRole('alert')).toContainText('nothing on the board changed');
  await page.unroute(versionsUrl);

  await page.getByTestId('confirm-dialog-confirm').click();
  await expect(page.getByTestId('version-preview')).toHaveCount(0);
  const toast = page.getByTestId('toast');
  await expect(toast).toContainText('Restored the version from Yesterday');
  // What was replaced was kept before anything changed.
  const kept = (await savedVersions(boardId)).filter((version) => version.sealed);
  expect(kept).toHaveLength(1);
  expect(kept[0]!.ids.some((shape) => shape !== 'a' && shape !== 'b')).toBe(true);
  await expect
    .poll(async () => (await savedVersions(boardId)).at(-1)!.ids, { timeout: 40_000 })
    .toEqual(['a', 'b']);

  // One undo takes the whole of it back.
  await undo.click();
  await expect
    .poll(async () => (await savedVersions(boardId)).at(-1)!.ids, { timeout: 40_000 })
    .toEqual(kept[0]!.ids);
});

test('brings a version back from a phone', async ({ page }) => {
  const boardId = await openBoard(page);
  const id = await addVersion(boardId, 0, [box('phone', 0, 'On a phone')]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.cf-phone-menu-button').click();
  await page.getByTestId('drawer-board-actions').click();
  await page.getByText('Version history', { exact: true }).click();
  await page.getByTestId('phone-version-history').getByTestId('version-row').first().click();
  await expect(versionOf(page, id).getByRole('img')).toBeVisible();
  await page.getByTestId('version-restore').click();
  const dialog = page.getByTestId('confirm-dialog');
  await expect(dialog).toContainText('Restore this version?');
  await dialog.getByRole('button', { name: 'Restore', exact: true }).click();
  const banner = page.getByTestId('phone-banner');
  await expect(banner).toContainText('Version restored');
  await banner.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('version-preview')).toHaveCount(0);
});

test('keeps the board under a name, and names, renames and unnames a version', async ({ page }) => {
  const boardId = await openBoard(page);
  await db!.delete(boardVersions).where(eq(boardVersions.boardId, boardId));
  const older = await addVersion(boardId, 26, [box('a', 0, 'First idea')]);
  const labels = async () =>
    Object.fromEntries((await savedVersions(boardId)).map(({ id, label }) => [id, label]));

  await openSidebar(page);
  await page.getByTestId('menu-board-more').click();
  await page.getByTestId('menu-item-versionHistory').click();
  const panel = page.getByTestId('version-history');
  const rows = panel.getByTestId('version-row');
  await expect(rows).toHaveCount(1);
  const dialog = page.getByTestId('name-version');
  const field = dialog.getByTestId('version-name');
  const save = dialog.getByTestId('version-name-save');

  // The board as it is now. A save that fails keeps the window and the name.
  await panel.getByTestId('version-save').click();
  await expect(field).toBeFocused();
  await expect(save).toBeDisabled();
  await field.fill('Before client review');
  const versionsUrl = `**/boards/${boardId}/versions`;
  await page.route(versionsUrl, (route) =>
    route.request().method() === 'POST' ? route.fulfill({ status: 503 }) : route.fallback(),
  );
  await save.click();
  await expect(dialog).toContainText('The version couldn’t be saved.');
  await expect(field).toHaveValue('Before client review');
  await page.unroute(versionsUrl);
  await field.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('toast')).toContainText('Version saved');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Before client review');
  await expect(rows.first()).toContainText('History Tester');
  expect(Object.values(await labels()).sort()).toEqual(['Before client review', null]);

  // An earlier one, while it is being looked at: Escape shuts the window only.
  await rows.last().click();
  await expect(versionOf(page, older)).toBeVisible();
  const options = panel.getByTestId('version-options').last();
  await rows.last().hover();
  await options.click();
  await expect(page.getByTestId('version-name-remove')).toHaveCount(0);
  await page.getByTestId('version-name-row').click();
  await expect(field).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(versionOf(page, older)).toBeVisible();

  await rows.last().hover();
  await options.click();
  await page.getByTestId('version-name-row').click();
  await field.fill('First idea');
  await save.click();
  await expect(rows.last()).toContainText('First idea');
  await expect(versionOf(page, older)).toContainText('First idea');
  expect((await labels())[older]).toBe('First idea');

  await rows.last().hover();
  await options.click();
  await page.getByTestId('version-name-row').click();
  await expect(field).toHaveValue('First idea');
  await field.fill('  Kick-off  ');
  await save.click();
  await expect(rows.last()).toContainText('Kick-off');
  expect((await labels())[older]).toBe('Kick-off');

  // Asked about by its name.
  await page.getByTestId('version-restore').click();
  await expect(page.getByTestId('confirm-dialog')).toContainText('Restore “Kick-off”?');
  await page.keyboard.press('Escape');

  await rows.last().hover();
  await options.click();
  await page.getByTestId('version-name-remove').click();
  await expect(rows.last()).not.toContainText('Kick-off');
  await expect(versionOf(page, older)).toBeVisible();
  expect((await labels())[older]).toBeNull();
});

test('names versions from a phone', async ({ page }) => {
  const boardId = await openBoard(page);
  await db!.delete(boardVersions).where(eq(boardVersions.boardId, boardId));
  const id = await addVersion(boardId, 26, [box('phone', 0, 'On a phone')]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.cf-phone-menu-button').click();
  await page.getByTestId('drawer-board-actions').click();
  await page.getByText('Version history', { exact: true }).click();

  const list = page.getByTestId('phone-version-history');
  const sheet = page.getByTestId('phone-name-version');
  await list.getByTestId('version-save').click();
  await sheet.getByTestId('version-name').fill('From my phone');
  await sheet.getByTestId('version-name-save').click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByTestId('phone-banner')).toContainText('Version saved');
  await expect(list.getByTestId('version-row').first()).toContainText('From my phone');

  await list.getByTestId('version-row').last().click();
  await expect(versionOf(page, id)).toBeVisible();
  await page.getByTestId('version-name-row').click();
  await expect(sheet.getByTestId('version-name-remove')).toHaveCount(0);
  await sheet.getByTestId('version-name').fill('Sketch');
  await sheet.getByTestId('version-name-save').click();
  await expect(sheet).toHaveCount(0);
  await expect(versionOf(page, id)).toContainText('Sketch');

  await page.getByTestId('version-name-row').click();
  await sheet.getByTestId('version-name-remove').click();
  await expect(sheet).toHaveCount(0);
  await expect(versionOf(page, id)).not.toContainText('Sketch');
  expect((await savedVersions(boardId)).find((version) => version.id === id)!.label).toBeNull();
});

test('makes a new board of a version, and leaves this one as it is', async ({ page }) => {
  const boardId = await openBoard(page);
  await db!.delete(boardVersions).where(eq(boardVersions.boardId, boardId));
  const id = await addVersion(boardId, 26, [box('a', 0, 'First idea'), box('b', 300, 'Second')]);

  // Somewhere of its own to be looking, which the copy opens at as well.
  const canvas = (await page.locator('.cf-board').boundingBox())!;
  await page.mouse.move(canvas.x + 500, canvas.y + 300);
  await page.mouse.wheel(-120, -160);
  const camera = (id: string) =>
    page.evaluate((key) => localStorage.getItem(key), `cf:camera:${id}`);
  await expect.poll(() => camera(boardId)).not.toBeNull();
  const lookedAt = await camera(boardId);

  await openSidebar(page);
  await page.getByTestId('menu-board-more').click();
  await page.getByTestId('menu-item-versionHistory').click();
  const row = page.getByTestId('version-history').getByTestId('version-row');
  await row.hover();
  await page.getByTestId('version-options').click();
  await page.getByTestId('version-copy').click();
  const dialog = page.getByTestId('copy-version');
  const field = dialog.getByTestId('version-name');
  await expect(field).toHaveValue(/^Copy of /);

  // A copy that fails keeps the window, and what was typed.
  const copyUrl = `**/versions/${id}/copy`;
  await page.route(copyUrl, (route) => route.fulfill({ status: 503 }));
  await field.fill('Second try');
  await field.press('Enter');
  await expect(dialog).toContainText('The copy couldn’t be made.');
  await page.unroute(copyUrl);
  await dialog.getByTestId('version-name-save').click();

  await page.waitForURL(
    (url) => /\/boards\//.test(url.pathname) && !url.pathname.includes(boardId),
  );
  await expect(page.getByTestId('toast')).toContainText('Made “Second try”');
  await expect(page).toHaveTitle(/^Second try/);
  expect(await camera(new URL(page.url()).pathname.split('/').pop()!)).toBe(lookedAt);
  // Both boxes are there to select: they are on the board, not a picture of it.
  await expect(async () => {
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Delete');
    await expect(page.getByRole('button', { name: /^undo/i })).toBeEnabled({ timeout: 1_500 });
  }).toPass({ timeout: 30_000 });
  expect(await savedVersions(boardId)).toHaveLength(1);
});

test('makes a new board of a version from a phone', async ({ page }) => {
  const boardId = await openBoard(page);
  await db!.delete(boardVersions).where(eq(boardVersions.boardId, boardId));
  await addVersion(boardId, 26, [box('phone', 0, 'On a phone')]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.cf-phone-menu-button').click();
  await page.getByTestId('drawer-board-actions').click();
  await page.getByText('Version history', { exact: true }).click();
  await page.getByTestId('phone-version-history').getByTestId('version-row').click();
  await page.getByTestId('version-copy').click();
  const sheet = page.getByTestId('phone-copy-version');
  await sheet.getByTestId('version-name').fill('From my phone');
  await sheet.getByTestId('version-name-save').click();
  await page.waitForURL(
    (url) => /\/boards\//.test(url.pathname) && !url.pathname.includes(boardId),
  );
  await expect(page).toHaveTitle(/^From my phone/);
});
