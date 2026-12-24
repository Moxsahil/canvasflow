import { expect, type Page } from '@playwright/test';

/**
 * Pins the editor's sidebar open, for a step that uses something in it.
 *
 * Closed, as a fresh browser starts it, the sidebar is off the edge with one
 * button left in the board's corner. Resting on that button shows the sidebar
 * over the board, with its own button on the same spot, and clicking that
 * pins it, as a person would. Already open, nothing happens.
 */
export async function openSidebar(page: Page) {
  const opener = page.getByTestId('sidebar-opener');
  if (!(await opener.isVisible())) return;
  // From off the button, so the pointer arrives on it: one already resting
  // there, as after closing the sidebar, does not show it.
  await page.mouse.move(1, 300);
  await opener.hover();
  await page.getByTestId('sidebar-collapse').click();
  await expect(page.locator('[data-slot="sidebar"]')).toHaveAttribute('data-state', 'expanded');
}

/**
 * Puts the pinned sidebar away again, for steps that draw at fixed points and
 * need the board back at the window's edge. Waits for the board to settle
 * there, the sidebar sliding off as it moves.
 */
export async function closeSidebar(page: Page) {
  const sidebar = page.locator('[data-slot="sidebar"]');
  if ((await sidebar.getAttribute('data-state')) !== 'expanded') return;
  await page.getByTestId('sidebar-collapse').click();
  await expect(sidebar).toHaveAttribute('data-state', 'collapsed');
  await expect.poll(async () => (await page.locator('.cf-board').boundingBox())?.x).toBe(0);
}
