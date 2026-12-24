import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { EDITOR, GATEWAY, WEB, urlOn } from './support/urls';
import { openSidebar } from './support/sidebar';

/**
 * Recycle bin, end to end, as the signed-in account: a deleted board can
 * be taken back from the toast — even the open one, from the board the editor
 * moved on to — or restored from the Recycle bin window, and a board
 * there can be deleted for good.
 *
 * Every board here is made for the run and named for it, so nothing else on
 * the account is touched.
 *
 *   pnpm --filter @canvasflow/e2e test:e2e --project=chromium recycle-bin
 */

test.describe.configure({ mode: 'serial', timeout: 120_000 });

const RUN = randomUUID().slice(0, 6);
const made: string[] = [];

async function openBoard(page: Page) {
  await page.goto(`${WEB}/open`);
  await page.waitForURL(urlOn(EDITOR, /\/boards\//), { timeout: 30_000 });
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
  const id = ((await reply.json()) as { data: { id: string } }).data.id;
  made.push(id);
  return id;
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

test.afterAll(async ({ browser }) => {
  // Out of the Recycle bin for good where storage is there to empty; where it
  // is not, the throwaway database goes with the run.
  const page = await browser.newPage();
  await page.goto(`${WEB}/open`);
  for (const id of made) {
    await page.request.delete(`${GATEWAY}/boards/${id}`, { headers: { Origin: EDITOR } });
    await page.request.delete(`${GATEWAY}/boards/${id}/forever`, { headers: { Origin: EDITOR } });
  }
  await page.close();
});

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
