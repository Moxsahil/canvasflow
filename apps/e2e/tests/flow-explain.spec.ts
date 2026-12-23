import { randomUUID, createHash } from 'node:crypto';
import { expect, test, type Page, type Route } from '@playwright/test';
import { eq, inArray } from 'drizzle-orm';
import {
  auditLog,
  createClient,
  memberships,
  signInFailures,
  users,
  workspaces,
} from '@canvasflow/db';
import { TERMS_VERSION, type FlowExplainRequest } from '@canvasflow/types';
import { EDITOR, GATEWAY, WEB, urlOn } from './support/urls';

/**
 * A load test explained by the AI: asked for an account on the board kept in
 * the browser, and on an account's board, the AI's answer stood in for — so
 * nothing is spent and the answer is known — with every change it suggests
 * run on the system before the panel says what it does.
 *
 * Needs the local web app, editor and gateway running, and DATABASE_URL for
 * the one throwaway account it creates and removes.
 *
 *   pnpm --filter @canvasflow/e2e test:e2e --project=explain
 */

try {
  process.loadEnvFile(new URL('../../../.env', import.meta.url));
} catch {
  // Already in the environment, or not available; the check below says which.
}

const EMAIL = `delivered+e2e-explain-${randomUUID().slice(0, 8)}@resend.dev`;
const PASSWORD = 'E2e!Flow-explain-1';

const db = process.env.DATABASE_URL ? createClient(process.env.DATABASE_URL) : null;

test.describe.configure({ mode: 'serial', timeout: 90_000 });
test.skip(process.env.NODE_ENV === 'production', 'refusing to run against production');

async function drag(page: Page, key: string, from: [number, number], to: [number, number]) {
  await page.keyboard.press(key);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 10 });
  await page.mouse.up();
}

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
  await page.mouse.click(1100, 760);
}

/** Users → API → Postgres, played as a load test with its results open. */
async function loadTestWithResults(page: Page) {
  await shape(page, 'r', [150, 430], [290, 500], 'Users');
  await shape(page, 'r', [450, 430], [590, 500], 'API');
  await shape(page, 'r', [750, 430], [890, 500], 'Postgres');
  await drag(page, 'a', [220, 465], [520, 465]);
  await drag(page, 'a', [520, 465], [820, 465]);
  await page.keyboard.press('Escape');
  await page.getByTestId('flow-button').click();
  await page.getByTestId('flow-load-toggle').click();
  await page.getByTestId('load-results').click();
  await expect(page.getByTestId('flow-results-designed')).toHaveAttribute('data-kind', 'breaks');
}

test('asks for an account on the board kept in the browser', async ({ page }) => {
  await page.goto(`${EDITOR}/`);
  await expect(page.getByTestId('local-account-button')).toBeVisible();
  await loadTestWithResults(page);
  await page.getByTestId('flow-explain-ask').click();
  await expect(page.getByTestId('sign-up-prompt')).toContainText('The AI needs an account');
});

test.describe('signed in', () => {
  test.skip(!db, 'DATABASE_URL is not set');

  test.beforeAll(async () => {
    const response = await fetch(`${GATEWAY}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: WEB },
      body: JSON.stringify({
        email: EMAIL,
        password: PASSWORD,
        name: 'E2E Explain',
        termsVersion: TERMS_VERSION,
      }),
    });
    expect(response.status, 'signup through the gateway').toBe(201);
  });

  test.afterAll(async () => {
    if (!db) return;
    const [row] = await db.select({ id: users.id }).from(users).where(eq(users.email, EMAIL));
    if (row) {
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
    }
    const digest = createHash('sha256').update(EMAIL).digest('hex');
    await db.delete(signInFailures).where(eq(signInFailures.emailHash, digest));
  });

  test('explains the results, and runs each change it suggests before saying what it does', async ({
    page,
  }) => {
    // The AI's answer, stood in for: it names boxes by the keys the editor
    // sent, so they are read off the request.
    let asked: FlowExplainRequest | null = null;
    await page.route('**/ai/flow/explain', async (route: Route) => {
      asked = route.request().postDataJSON() as FlowExplainRequest;
      const key = (name: string) => asked!.boxes.find((box) => box.name === name)!.key;
      const lines = [
        {
          t: 'why',
          text: 'Every request goes through Postgres, and its one copy handles 300 a second.',
        },
        {
          t: 'fix',
          box: key('Postgres'),
          setting: 'replicas',
          value: 2,
          text: 'Give Postgres a second copy',
        },
        {
          t: 'fix',
          box: key('API'),
          setting: 'replicas',
          value: 3,
          text: 'Then give the API a third copy',
        },
        { t: 'idea', text: 'Put a cache in front of Postgres.' },
        {
          t: 'end',
          ok: true,
          usage: { plan: 'free', used: 1, limit: 10, resetsAt: '2027-01-01T00:00:00.000Z' },
        },
      ];
      await route.fulfill({
        status: 200,
        contentType: 'application/x-ndjson',
        body: lines.map((line) => JSON.stringify(line)).join('\n') + '\n',
      });
    });

    await page.goto(`${WEB}/login`);
    await page.getByLabel('Email', { exact: true }).fill(EMAIL);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: /^sign in$/i }).click();
    await page.waitForURL(urlOn(EDITOR, /\/boards\//), { timeout: 30_000 });
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 15_000 });

    await loadTestWithResults(page);
    const explain = page.getByTestId('flow-explain');
    await expect(explain.getByTestId('flow-explain-uses')).toHaveText(
      'Uses 1 of your monthly AI uses',
    );
    await explain.getByTestId('flow-explain-ask').click();
    await expect(explain).toHaveAttribute('data-status', 'done');

    // What was sent: the boxes by name and kind, the arrows, and where it breaks.
    expect(asked!.boxes.map((box) => [box.name, box.kind])).toEqual([
      ['Users', 'client'],
      ['API', 'service'],
      ['Postgres', 'database'],
    ]);
    expect(asked!.arrows).toHaveLength(2);
    expect(asked!.designed.kind).toBe('breaks');
    expect(asked!.locale).toBe('en');

    await expect(explain.getByTestId('flow-explain-why')).toContainText('its one copy handles 300');
    await expect(explain.getByTestId('flow-explain-uses')).toHaveText(
      '9 of 10 AI uses left this month',
    );
    const fixes = explain.getByTestId('flow-explain-fix');
    await expect(fixes.getByTestId('flow-explain-change')).toHaveText([
      'Postgres · Copies: 1 → 2',
      'API · Copies: 2 → 3',
    ]);
    // Postgres's copy moves the limit on to the API; the API's alone does
    // nothing while Postgres is full; both together go further still.
    await expect(fixes.first()).toHaveAttribute('data-helps', 'true');
    await expect(fixes.first().getByTestId('flow-explain-tested')).toHaveText(
      /Tested: breaks at about 4(\.\d)?×/,
    );
    await expect(fixes.nth(1)).toHaveAttribute('data-helps', 'false');
    await expect(fixes.nth(1).getByTestId('flow-explain-apply')).toHaveCount(0);
    await expect(explain.getByTestId('flow-explain-together')).toContainText(
      /All of them together: breaks at about [5-6](\.\d)?×/,
    );
    await expect(explain.getByTestId('flow-explain-ideas')).toContainText('cache in front');

    // Applied, both at once: the board's own settings change, and the
    // results with them; it is not taken for the board having moved on.
    await explain.getByTestId('flow-explain-apply-all').click();
    await expect(explain.getByText('Applied', { exact: true })).toHaveCount(2);
    await expect(page.getByTestId('flow-results-designed-headline')).toHaveText(
      /Breaks at about [5-6](\.\d)?× your traffic/,
    );
    await expect(explain.getByTestId('flow-explain-stale')).toHaveCount(0);

    // A setting changed by hand afterwards is.
    await page.mouse.click(820, 465);
    await page.getByTestId('flow-box-panel').getByLabel('Copies').fill('5');
    await page.getByTestId('load-results').click();
    await expect(page.getByTestId('flow-explain-stale')).toBeVisible();
  });
});
