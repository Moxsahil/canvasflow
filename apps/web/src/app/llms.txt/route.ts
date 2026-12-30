import { PLAN_ALLOWANCES, PLAN_PRICES, formatPlanPrice } from '@canvasflow/types';
import { CONTACT } from '@/lib/legal';
import { FEATURE_GROUPS } from '@/lib/marketing/features';
import { GUIDES } from '@/lib/marketing/guides';
import { SITE } from '@/lib/seo';

export const dynamic = 'force-static';

/**
 * The site in plain text for AI tools that look for it (llmstxt.org): what
 * CanvasFlow is, and each public page with a line on what it covers. Search
 * engines read the pages themselves and ignore this. Built from the same lists
 * as the pages, so it cannot fall behind them.
 */
export function GET() {
  const pro = PLAN_PRICES.pro!;
  const team = PLAN_PRICES.team!;
  const features = FEATURE_GROUPS.flatMap(({ heading, items }) => [
    `### ${heading}`,
    '',
    ...items.map(
      ({ page }) => `- [${page.name}](${SITE}/features/${page.slug}): ${page.seo.description}`,
    ),
    '',
  ]);
  const text = [
    '# CanvasFlow',
    '',
    '> CanvasFlow is a collaborative online whiteboard. Teams sketch diagrams, wireframes, flowcharts and mind maps on an infinite canvas and edit them together in real time.',
    '',
    '- It runs in the browser, with nothing to install.',
    '- Anyone can draw without an account at https://app.canvasflowapp.com/. An account is needed to share a board and work on it together.',
    `- The Free plan has unlimited boards and ${PLAN_ALLOWANCES.free.diagramsPerMonth} AI diagrams a month. Pro is ${formatPlanPrice(pro.yearly)} a month and Team is ${formatPlanPrice(team.yearly)} per member a month, billed yearly.`,
    `- Every board keeps its version history: ${PLAN_ALLOWANCES.free.historyDays} days on Free, ${PLAN_ALLOWANCES.pro.historyDays} days on Pro, unlimited on Team.`,
    '',
    '## Features',
    '',
    `- [All features](${SITE}/features): Every feature on one page.`,
    '',
    ...features,
    '## Using CanvasFlow',
    '',
    `- [How it works](${SITE}/how-it-works): One board followed from empty to finished.`,
    `- [Pricing](${SITE}/pricing): The Free, Pro and Team plans compared.`,
    `- [Contact](${SITE}/contact): Who runs CanvasFlow. For help, email ${CONTACT.support}.`,
    '',
    '## Guides',
    '',
    ...GUIDES.map(
      ({ slug, title, description }) => `- [${title}](${SITE}/guides/${slug}): ${description}`,
    ),
    '',
    '## Optional',
    '',
    `- [Terms of Service](${SITE}/terms)`,
    `- [Privacy Policy](${SITE}/privacy)`,
    `- [Cancellation and Refund Policy](${SITE}/refunds)`,
    '',
  ].join('\n');
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
