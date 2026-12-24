import { createHash, randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { eq, inArray, like } from 'drizzle-orm';
import {
  auditLog,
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
 * Recycle bin, end to end: a deleted board can be taken back from the toast —
 * even the open one, from the board the editor moved on to — or restored from
 * the Recycle bin window, and a board there can be deleted for good.
 *
 * Needs the local web app, editor, gateway and sync-server running. One
 * throwaway account on Resend's test inbox, signed in afresh for each test and
 * removed afterwards, so nothing here leans on the shared session — which the
 * sign-out test ends.
 *
 *   pnpm --filter @canvasflow/e2e test:e2e --project=bin
 */

try {
  process.loadEnvFile(new URL('../../../.env', import.meta.url));
} catch {
  // Already in the environment, or not available; the check below says which.
}

const RUN = randomUUID().slice(0, 8);
const PREFIX = 'delivered+e2e-bin-';
const EMAIL = `${PREFIX}${RUN}@resend.dev`;
const PASSWORD = 'E2e!Recycle-bin1';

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
    // Boards name their owner without a cascade, so they go first; the bin's
    // with them.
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
      name: 'Bin Tester',
      termsVersion: TERMS_VERSION,
    }),
  });
  expect(response.status, 'signup through the gateway').toBe(201);
  // Confirmed, so the "Confirm your email" notice does not sit where the
  // toast stands.
  await db!.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.email, EMAIL));
});

test.afterAll(async () => {
  test.setTimeout(120_000);
  await cleanUp();
});

/** Signed in through the login form, on a board of the account's, the sidebar pinned. */
async function openBoard(page: Page) {
  await page.goto(`${WEB}/login`);
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Email', { exact: true }).fill(EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL(urlOn(EDITOR, /\/boards\//), { timeout: 45_000 });
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 20_000 });
  await openSidebar(page);
}

/** The workspace the sidebar lists: the one holding the board on screen. */
async function listedWorkspace(page: Page): Promise<string> {
  const boardId = new URL(page.url()).pathname.split('/').pop();
  const reply = await page.request.get(`${GATEWAY}/boards/${boardId}`, {
    headers: { Origin: EDITOR },
  });
  expect(reply.status()).toBe(200);
  return ((await reply.json()) as { data: { workspaceId: string } }).data.workspaceId;
}

/** A board made as New board makes one, with a name this run can find. */
async function makeBoard(page: Page, workspaceId: string, title: string): Promise<string> {
  const reply = await page.request.post(`${GATEWAY}/workspaces/${workspaceId}/boards`, {
    headers: { Origin: EDITOR },
    data: { title },
  });
  expect(reply.status()).toBe(201);
  return ((await reply.json()) as { data: { id: string } }).data.id;
}

/** Delete a board from its row in the sidebar, through the warning, as a person would. */
async function deleteFromSidebar(page: Page, boardId: string) {
  const row = page.getByTestId(`sidebar-board-${boardId}`);
  await row.hover();
  await page.getByTestId(`sidebar-board-menu-${boardId}`).click();
  await page.getByTestId('board-menu-delete').click();
  const warning = page.getByTestId('delete-warning-dialog');
  // It says where the board goes, and for how long, before anything happens.
  await expect(warning).toContainText('Recycle bin');
  await expect(warning).toContainText('30 days');
  await warning.getByRole('button', { name: 'Delete board' }).click();
  await expect(warning).toBeHidden();
}

test('a deleted board comes back from the toast, even the open one', async ({ page }) => {
  await openBoard(page);
  const workspaceId = await listedWorkspace(page);
  const first = await makeBoard(page, workspaceId, `Trash toast ${RUN}`);
  await expect(page.getByTestId(`sidebar-board-${first}`)).toBeVisible({ timeout: 15_000 });

  // Not the open board: gone from the list, and back with Undo.
  await deleteFromSidebar(page, first);
  await expect(page.getByTestId(`sidebar-board-${first}`)).toBeHidden();
  const toast = page.getByTestId('toast').filter({ hasText: 'moved to the Recycle bin' });
  await expect(toast).toContainText(`Trash toast ${RUN}`);
  await toast.getByTestId('toast-action').click();
  await expect(page.getByTestId(`sidebar-board-${first}`)).toBeVisible({ timeout: 15_000 });

  // The open board: the editor moves to another, and the toast goes with it.
  await page.getByTestId(`sidebar-board-${first}`).click();
  await page.waitForURL(urlOn(EDITOR, new RegExp(`/boards/${first}`)));
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 20_000 });
  await deleteFromSidebar(page, first);
  await expect(page).not.toHaveURL(new RegExp(`/boards/${first}`), { timeout: 15_000 });
  await expect(toast).toBeVisible();
  await toast.getByTestId('toast-action').click();
  await page.waitForURL(urlOn(EDITOR, new RegExp(`/boards/${first}`)), { timeout: 15_000 });
  await expect(page.getByTestId(`sidebar-board-${first}`)).toBeVisible({ timeout: 15_000 });
});

test('Recycle bin restores a board, and deletes one for good', async ({ page }) => {
  await openBoard(page);
  const workspaceId = await listedWorkspace(page);
  const keep = await makeBoard(page, workspaceId, `Trash keep ${RUN}`);
  const drop = await makeBoard(page, workspaceId, `Trash drop ${RUN}`);
  await expect(page.getByTestId(`sidebar-board-${drop}`)).toBeVisible({ timeout: 15_000 });
  await deleteFromSidebar(page, keep);
  await deleteFromSidebar(page, drop);

  await page.getByTestId('sidebar-recycle-bin').click();
  const window = page.getByTestId('recycle-bin-dialog');
  await expect(window).toContainText('wait here for 30 days');
  await expect(window.getByTestId(`deleted-board-${keep}`)).toContainText(
    'Deleted by you · 30 days left',
  );
  await expect(window.getByTestId(`deleted-board-${drop}`)).toBeVisible();

  // Restore: off this list, and back in the sidebar.
  await window.getByTestId(`deleted-board-restore-${keep}`).click();
  await expect(window.getByTestId(`deleted-board-${keep}`)).toBeHidden();
  await expect(window).toContainText(`“Trash keep ${RUN}” is back.`);
  await window.getByRole('button', { name: 'Done' }).click();
  await expect(window).toBeHidden();
  await expect(page.getByTestId(`sidebar-board-${keep}`)).toBeVisible({ timeout: 15_000 });

  // Delete forever asks first, by name.
  await page.getByTestId('sidebar-recycle-bin').click();
  await window.getByTestId(`deleted-board-erase-${drop}`).click();
  const warning = page.getByTestId('delete-warning-dialog');
  await expect(warning).toContainText(`Delete “Trash drop ${RUN}” forever?`);
  await expect(warning).toContainText('You can’t undo this.');
  const answer = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/boards/${drop}/forever`) &&
      response.request().method() === 'DELETE',
  );
  await warning.getByRole('button', { name: 'Delete forever' }).click();
  if ((await answer).status() === 204) {
    await expect(warning).toBeHidden();
    await expect(window.getByTestId(`deleted-board-${drop}`)).toBeHidden();
    await expect(window).toContainText(`“Trash drop ${RUN}” was deleted forever.`);
  } else {
    // A stack with no object storage (the local one) cannot empty the board's
    // pictures, so the gateway refuses and the board stays, said in the warning.
    await expect(warning).toContainText('storage');
    await warning.getByRole('button', { name: 'Cancel' }).click();
    await expect(window.getByTestId(`deleted-board-${drop}`)).toBeVisible();
  }
});
