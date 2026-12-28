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

/**
 * Slides saved as a template of one's own, end to end: kept from one board,
 * used on another with their notes and drawing, renamed, and deleted.
 *
 * Needs the local web app, editor, gateway and sync-server running. One
 * throwaway account on Resend's test inbox, removed afterwards.
 *
 *   pnpm --filter @canvasflow/e2e test:e2e --project=slide-templates
 */

try {
  process.loadEnvFile(new URL('../../../.env', import.meta.url));
} catch {
  // Already in the environment, or not available; the check below says which.
}

const RUN = randomUUID().slice(0, 8);
const PREFIX = 'delivered+e2e-slide-templates-';
const EMAIL = `${PREFIX}${RUN}@resend.dev`;
const PASSWORD = 'E2e!Slide-templates1';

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
    // Boards name their owner without a cascade, so they go first.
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
      name: 'Slides Tester',
      termsVersion: TERMS_VERSION,
    }),
  });
  expect(response.status, 'signup through the gateway').toBe(201);
  // Confirmed, so the "Confirm your email" notice does not stand over the panel.
  await db!.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.email, EMAIL));
});

test.afterAll(async () => {
  test.setTimeout(120_000);
  await cleanUp();
});

/** Signed in through the login form, on a board of the account's. */
async function openBoard(page: Page) {
  await page.goto(`${WEB}/login`);
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Email', { exact: true }).fill(EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL(urlOn(EDITOR, /\/boards\//), { timeout: 45_000 });
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 20_000 });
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

const panel = (page: Page) => page.getByTestId('slides-panel');
const names = (page: Page) => panel(page).locator('li p').allTextContents();

test('slides saved from one board start a presentation on another', async ({ page }) => {
  await openBoard(page);

  // A board with no slides has nothing to save.
  await page.getByTestId('slides-button').click();
  await page.getByTestId('slides-start-template').click();
  const templates = page.getByTestId('slide-templates');
  await expect(templates).toBeVisible();
  await expect(page.getByTestId('slide-templates-save')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Two slides, one with notes.
  await page.getByTestId('slides-add').click();
  await page.getByTestId('slide-layout-title').click();
  await expect.poll(() => names(page)).toEqual(['Title']);
  await panel(page).getByTestId('slide-notes').fill('Welcome everyone');
  await page.getByTestId('slides-add').click();
  await page.getByTestId('slide-layout-timeline').click();
  await expect.poll(() => names(page)).toEqual(['Title', 'Timeline']);

  await page.getByTestId('slides-templates').click();
  await page.getByTestId('slide-templates-save').click();
  const save = page.getByTestId('save-slides');
  await expect(save.getByTestId('save-slides-name')).toBeFocused();
  await expect(save.getByRole('listitem')).toHaveCount(2);
  await save.getByTestId('save-slides-name').fill('Team talk');
  await page.keyboard.press('Enter');

  // Saved, it is the one picked, ahead of the ready-made ones.
  await expect(save).toBeHidden();
  await expect(templates.getByRole('radio').first()).toBeChecked();
  await expect(templates.getByRole('radio', { name: /Team talk/ })).toBeChecked();
  await expect(templates.getByRole('listitem')).toHaveCount(2);

  // Used on another board, it is the same slides with the same notes.
  const boardId = await makeBoard(page, await listedWorkspace(page), `Other ${RUN}`);
  await page.goto(`${EDITOR}/boards/${boardId}`);
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('slides-button').click();
  await page.getByTestId('slides-start-template').click();
  await templates.getByText('Team talk').click();
  await expect(templates.getByRole('listitem')).toHaveCount(2);
  await page.getByTestId('slide-templates-use').click();
  await expect(templates).toBeHidden();
  await expect.poll(() => names(page)).toEqual(['Title', 'Timeline']);
  await expect(panel(page).getByTestId('slide-notes')).toHaveValue('Welcome everyone');

  // Renamed with Enter, which keeps the name rather than using the deck.
  await page.getByTestId('slides-templates').click();
  await templates.getByText('Team talk').first().click();
  // Escape gives up the rename, not the window.
  await templates.getByRole('button', { name: 'Rename' }).click();
  await page.keyboard.press('Escape');
  await expect(templates.getByRole('textbox', { name: 'Name' })).toBeHidden();
  await expect(templates).toBeVisible();
  await templates.getByRole('button', { name: 'Rename' }).click();
  await templates.getByRole('textbox', { name: 'Name' }).fill('All hands');
  await page.keyboard.press('Enter');
  await expect(templates.getByRole('radio', { name: /All hands/ })).toBeChecked();
  await expect(templates).toBeVisible();

  // Deleted once confirmed, and gone from the account.
  await templates.getByRole('button', { name: 'Delete' }).click();
  await expect(templates).toContainText('Delete “All hands”?');
  await page.getByTestId('slide-templates-delete').click();
  await expect(templates.getByRole('radio', { name: /All hands/ })).toHaveCount(0);
  await expect(templates.getByRole('radio', { name: /Project pitch/ })).toBeChecked();
  const left = await page.request.get(`${GATEWAY}/slide-templates`, {
    headers: { Origin: EDITOR },
  });
  expect(((await left.json()) as { data: unknown[] }).data).toEqual([]);
});
