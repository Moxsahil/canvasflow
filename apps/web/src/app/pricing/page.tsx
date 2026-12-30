import {
  DIAGRAM_DETAILED_COST,
  PLAN_ALLOWANCES,
  PLAN_PRICES,
  formatPlanPrice,
} from '@canvasflow/types';
import { Faq, FeatureShell, PAGE, faqData } from '@/components/marketing/features/feature-page';
import { PlanComparator } from '@/components/marketing/sections/plan-comparator';
import { PricingCards } from '@/components/marketing/sections/pricing-cards';
import { SITE, pageMetadata } from '@/lib/seo';
import { cn } from '@/lib/utils';

const pro = PLAN_PRICES.pro!;
const team = PLAN_PRICES.team!;

export const metadata = pageMetadata('/pricing', {
  title: 'Pricing: Free, Pro and Team Plans | CanvasFlow',
  description: `Draw for free with unlimited boards. Pro is ${formatPlanPrice(pro.yearly)} a month and Team ${formatPlanPrice(team.yearly)} per member a month, billed yearly, for more AI diagrams, storage and history.`,
});

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

/**
 * Each answer is what the billing and allowance code does, and what the
 * refund policy promises. Change one, change the others.
 */
const QUESTIONS = [
  {
    question: 'Is the Free plan really free?',
    answer: `Yes. You don’t need a card, and it doesn’t run out. You get unlimited boards, live editing, comments and share links, with ${PLAN_ALLOWANCES.free.diagramsPerMonth} AI diagrams a month and ${PLAN_ALLOWANCES.free.storageGb} GB of storage.`,
  },
  {
    question: 'Do the people I share a board with have to pay?',
    answer:
      'No. Anyone you send a share link to can view or edit that board for free. On Team you pay only for the members of your workspace.',
  },
  {
    question: 'How is Team charged?',
    answer: `For each member of the workspace: ${formatPlanPrice(team.monthly)} a month, or ${formatPlanPrice(team.yearly)} a month when you pay for a year at a time. When someone joins, their seat is added straight away and charged for the rest of the period on your next invoice. When someone leaves, their seat comes off at the next renewal.`,
  },
  {
    question: 'What happens when I use up my AI diagrams?',
    answer: `You can keep drawing by hand as usual. Your AI diagrams come back on the 1st of the next month, or you can upgrade for more. A detailed diagram counts as ${DIAGRAM_DETAILED_COST}, and a mind map counts as one.`,
  },
  {
    question: 'What happens when my storage is full?',
    answer:
      'Nothing is deleted, and you can keep drawing. New pictures can’t be added to your boards until you make room by deleting some pictures or boards, or upgrade.',
  },
  {
    question: 'How does version history work?',
    answer: `Your boards save earlier versions by themselves as they change. You can look at one, name it, bring it back, or copy it to a new board. You can go back ${PLAN_ALLOWANCES.free.historyDays} days on Free, ${PLAN_ALLOWANCES.pro.historyDays} days on Pro, and as far as a board’s history goes on Team. On Pro and Team, versions older than a week are thinned to the ones you’ve named and the last one of each day.`,
  },
  {
    question: 'What happens to older versions if I move to a smaller plan?',
    answer:
      'You see only as far back as the new plan goes. We keep the older versions for 30 days, so if you upgrade again in that time, they come back.',
  },
  {
    question: 'Can I change my plan later?',
    answer:
      'Yes. The workspace’s owner can upgrade from Free at any time, and switch between Pro and Team with Adjust plan in Settings → Billing.',
  },
  {
    question: 'How do I cancel?',
    answer:
      'In Settings → Billing, at any time and with no fee. Your plan stays on until the end of the period you’ve paid for, then the workspace moves to Free. Your boards stay exactly as they are.',
  },
  {
    question: 'Can I get a refund?',
    answer:
      'Payments aren’t refunded for a change of mind, so try the Free plan first. If you were charged by mistake, such as twice or after you cancelled, we refund the wrong charge in full.',
  },
  {
    question: 'How do I pay, and is tax included?',
    answer:
      'By card, in US dollars, through our payment provider, Polar. We never see your card details. Any sales tax, VAT or GST for where you live is shown at checkout before you pay.',
  },
];

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'CanvasFlow', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Pricing', item: `${SITE}/pricing` },
      ],
    },
    faqData(QUESTIONS),
  ],
};

const link = 'font-medium text-[#fafafa] underline underline-offset-4 hover:text-[#4d84fd]';

/** /pricing: the plans, everything in them side by side, and the questions before paying. */
export default function PricingPage() {
  return (
    <FeatureShell data={STRUCTURED_DATA}>
      <PricingCards opening className="bg-[#101012] pt-32 md:pt-40 md:pb-8" />
      <PlanComparator id="compare-plans" className="scroll-mt-16 bg-[#101012]" />
      {/* On wide windows PAGE is a little wider than the plans; this lines the two up. */}
      <div className="mx-auto max-w-5xl xl:px-6">
        <Faq items={QUESTIONS} />
        <p className={cn(PAGE, 'text-sm text-[#9f9fa9]')}>
          The full rules are in our{' '}
          <a href="/refunds" className={link}>
            cancellation and refund policy
          </a>
          . Anything else?{' '}
          <a href="/contact" className={link}>
            Ask us
          </a>
          .
        </p>
      </div>
    </FeatureShell>
  );
}
