import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { eq, inArray } from 'drizzle-orm';
import { auditLog, createClient, memberships, users, workspaces } from '@canvasflow/db';
import { TERMS_VERSION } from '@canvasflow/types';
import { EDITOR, GATEWAY, WEB, urlOn } from './support/urls';

/**
 * Presenting together, end to end: one screen presents the slides, a second
 * on the same board is offered to join, follows the slides as they turn,
 * leaves and is offered back in, and is brought back to the board when the
 * presentation ends; the board's presentation settings reach it too; and the
 * presenter invites people, sees who follows, and a presentation link joins at
 * once; and a phone opened from the presenter's code turns the slides. Presence needs an account, so this signs a throwaway one
 * up and deletes it again.
 *
 *   pnpm --filter @canvasflow/e2e test:e2e --project=slides-together
 */

try {
  process.loadEnvFile(new URL('../../../.env', import.meta.url));
} catch {
  // Already in the environment, or not available; the check below says which.
}

const EMAIL = `delivered+e2e-slides-${randomUUID().slice(0, 8)}@resend.dev`;
const PASSWORD = 'E2e!SlidesTogether-1';
const NAME = 'E2E Slides';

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
      name: NAME,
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

const counter = (page: Page) => page.getByTestId('present-counter');

test('a second screen joins the presentation, follows it, leaves and is brought back', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    // For the presentation link, copied and read back.
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const presenter = await context.newPage();
  await presenter.goto(`${WEB}/login`);
  await presenter.getByLabel('Email', { exact: true }).fill(EMAIL);
  await presenter.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await presenter.getByRole('button', { name: /^sign in$/i }).click();
  await presenter.waitForURL(urlOn(EDITOR, /\/boards\//), { timeout: 45_000 });
  await expect(presenter.locator('canvas').first()).toBeVisible({ timeout: 20_000 });

  // The same board in a second tab, as the same person: presence counts it as
  // someone else on the board.
  const viewer = await context.newPage();
  await viewer.goto(presenter.url());
  await expect(viewer.locator('canvas').first()).toBeVisible({ timeout: 20_000 });

  // Two slides, presented from the first.
  await presenter.bringToFront();
  await presenter.mouse.click(640, 600);
  await presenter.keyboard.press('Alt+a');
  await presenter.keyboard.press('Alt+a');
  await expect(presenter.getByTestId('slides-panel').locator('li')).toHaveCount(2);
  await presenter.getByTestId('slides-start').click();
  await expect(counter(presenter)).toHaveText('Slide 1 / 2');

  // Inviting people: nobody is following yet. Escape closes the popup, not
  // the presentation.
  const invite = presenter.getByTestId('present-invite');
  await presenter.getByTestId('present-invite-button').click();
  await expect(invite).toContainText('No one else here yet');
  await presenter.keyboard.press('Escape');
  await expect(invite).toBeHidden();
  await expect(counter(presenter)).toHaveText('Slide 1 / 2');

  // The other screen is offered to join, and follows once it has.
  await viewer.bringToFront();
  const prompt = viewer.getByTestId('presenter-prompt');
  await expect(prompt).toContainText(`${NAME} is presenting`, { timeout: 15_000 });
  await viewer.getByTestId('presenter-join').click();
  await expect(counter(viewer)).toHaveText('Slide 1 / 2');
  await expect(viewer.getByTestId('present-watching')).toHaveText(`Following ${NAME}`);
  // The pages are the presenter's to turn.
  await expect(viewer.getByTestId('present-next')).toHaveCount(0);

  // The presenter sees who is following, can show the link as a QR code,
  // and copy it.
  await presenter.bringToFront();
  await presenter.mouse.move(640, 700);
  await presenter.getByTestId('present-invite-button').click();
  await expect(invite.getByTestId('present-follower')).toHaveText([NAME], { timeout: 10_000 });
  await expect(invite).toContainText('1 person following');
  await presenter.getByTestId('present-invite-qr').click();
  await expect(invite.getByTestId('present-invite-qr-code').locator('svg')).toBeVisible();
  await presenter.getByTestId('present-invite-copy').click();
  await expect(presenter.getByTestId('present-invite-copy')).toHaveText('Copied');
  const link = await presenter.evaluate(() => navigator.clipboard.readText());
  expect(new URL(link).searchParams.get('present')).toBe('1');
  await presenter.keyboard.press('Escape');

  // Opened from the link, a third screen joins at once, with no offer to answer.
  const third = await context.newPage();
  await third.goto(link);
  await expect(counter(third)).toHaveText('Slide 1 / 2', { timeout: 20_000 });
  await expect(third.getByTestId('present-watching')).toHaveText(`Following ${NAME}`);
  await expect(third).not.toHaveURL(/present=/);
  await third.close();

  // A phone as the remote: the presenter's code opens the board as a remote,
  // whose presses turn the presenter's slides both ways.
  await presenter.bringToFront();
  await presenter.mouse.move(640, 700);
  await presenter.getByTestId('present-settings-button').click();
  await presenter.getByTestId('present-remote').click();
  const remotePanel = presenter.getByTestId('present-remote-panel');
  await expect(remotePanel.getByTestId('present-remote-status')).toHaveText(
    'No phone connected yet',
  );
  const remoteLink = await remotePanel
    .locator('[data-remote-link]')
    .getAttribute('data-remote-link');
  expect(remoteLink).toMatch(/\?remote=[0-9a-f]{32}$/);
  await presenter.keyboard.press('Escape');

  const phone = await context.newPage();
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.goto(remoteLink!);
  await expect(phone.getByTestId('phone-remote')).toBeVisible({ timeout: 20_000 });
  await expect(phone.getByTestId('remote-counter')).toHaveText('Slide 1 / 2');
  await phone.getByTestId('remote-next').click();
  await expect(counter(presenter)).toHaveText('Slide 2 / 2', { timeout: 10_000 });
  await expect(phone.getByTestId('remote-counter')).toHaveText('Slide 2 / 2');
  await phone.getByTestId('remote-previous').click();
  await expect(counter(presenter)).toHaveText('Slide 1 / 2', { timeout: 10_000 });
  // The presenter's menu says a phone is on.
  await presenter.bringToFront();
  await presenter.mouse.move(640, 700);
  await presenter.getByTestId('present-settings-button').click();
  await presenter.getByTestId('present-remote').click();
  await expect(remotePanel.getByTestId('present-remote-status')).toHaveText('Phone connected');
  await presenter.keyboard.press('Escape');
  await phone.getByTestId('phone-remote-close').click();
  await expect(phone.getByTestId('phone-remote')).toBeHidden();
  await phone.close();

  await presenter.bringToFront();
  await presenter.keyboard.press('ArrowRight');
  await expect(counter(presenter)).toHaveText('Slide 2 / 2');
  await expect(counter(viewer)).toHaveText('Slide 2 / 2', { timeout: 10_000 });

  // The board's settings are everyone's: with the slide title and the
  // presenter's pointer turned on, the second screen shows both.
  await expect(viewer.getByTestId('present-title')).toHaveCount(0);
  await expect(viewer.locator('.cf-cursor')).toHaveCount(0);
  await expect(viewer.getByTestId('present-settings-button')).toHaveCount(0);
  await presenter.bringToFront();
  // The bar has gone while the pointer rested; moving it brings it back.
  await presenter.mouse.move(640, 700);
  await presenter.getByTestId('present-settings-button').click();
  await presenter.getByTestId('present-setting-title').click();
  await presenter.getByTestId('present-setting-cursor').click();
  await presenter.keyboard.press('Escape');
  await expect(counter(presenter)).toHaveText('Slide 2 / 2');
  await expect(presenter.getByTestId('present-title')).toHaveText('Slide 2');
  await presenter.mouse.move(500, 300);
  await presenter.mouse.move(540, 330, { steps: 4 });
  await expect(viewer.getByTestId('present-title')).toHaveText('Slide 2', { timeout: 10_000 });
  await expect(viewer.locator('.cf-cursor')).toHaveCount(1, { timeout: 10_000 });

  // Leaving folds the offer to its Join button, which stays.
  await viewer.bringToFront();
  await viewer.keyboard.press('Escape');
  await expect(viewer.getByTestId('present-bar')).toBeHidden();
  await expect(prompt).toBeVisible();
  await expect(viewer.getByTestId('presenter-dismiss')).toHaveCount(0);

  // Back in, and brought back to the board when the presentation ends.
  await viewer.getByTestId('presenter-join').click();
  await expect(counter(viewer)).toHaveText('Slide 2 / 2');
  await presenter.bringToFront();
  await presenter.keyboard.press('Escape');
  await expect(viewer.getByTestId('present-bar')).toBeHidden({ timeout: 10_000 });
  await expect(viewer.getByText(`${NAME} ended the presentation`)).toBeVisible();
  await expect(prompt).toBeHidden();

  await context.close();
});
