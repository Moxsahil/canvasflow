import type { ReactNode } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { PLAN_ALLOWANCES } from '@canvasflow/types';
import {
  Faq,
  FeatureShell,
  HEADING,
  PAGE,
  Screenshot,
  faqData,
  type FeatureImage,
} from '@/components/marketing/features/feature-page';
import { SITE, pageMetadata } from '@/lib/seo';
import { cn } from '@/lib/utils';
import { WHITEBOARD_HREF } from '@/lib/whiteboard';

export const metadata = pageMetadata('/how-it-works', {
  title: 'How CanvasFlow Works, Step by Step',
  description:
    'Follow one board from empty to finished: open it without an account, add ideas, draw the plan, invite your team, settle questions, present it and save it.',
});

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

const picture = (base: string, alt: string): FeatureImage => ({
  base,
  alt,
  width: 1600,
  height: 1000,
});

/** One board, a street food night, from empty to finished. Every picture is that board. */
const STEPS: {
  title: string;
  body: string;
  image: FeatureImage;
  links: { label: string; href: string }[];
}[] = [
  {
    title: 'Open an empty board',
    body: 'It opens in your browser, ready to draw on. There is nothing to install and you don’t need an account. Your drawing is kept in this browser until you want it somewhere safer.',
    image: picture(
      '/assets/how-it-works/open',
      'An empty board, with notes pointing at the menu, the search and share buttons, and the drawing tools',
    ),
    links: [],
  },
  {
    title: 'Get every idea down',
    body: 'Say you are planning a street food night. Put each thought on its own sticky note, in any order, and move them around later. You can also write by hand, or type a list and turn it into a mind map.',
    image: picture(
      '/assets/how-it-works/ideas',
      'Seven sticky notes for a street food night, such as Ask Luca about ovens and Who has the card reader?',
    ),
    links: [
      { label: 'Sticky notes', href: '/features/sticky-notes' },
      { label: 'Mind maps', href: '/features/mind-maps' },
      { label: 'Pencil support', href: '/features/pencil' },
    ],
  },
  {
    title: 'Turn the ideas into a plan',
    body: 'Draw the steps, join them with arrows, and put each note under the step it belongs to. The arrows stay attached when you move things. If you would rather describe it, AI can draw the first version for you to change.',
    image: picture(
      '/assets/how-it-works/plan',
      'The same notes, now under four steps joined by arrows: Plan the menu, Order produce, Set up tables, Open the doors',
    ),
    links: [
      { label: 'Shapes and library', href: '/features/shapes-and-library' },
      { label: 'AI diagrams', href: '/features/ai-diagrams' },
    ],
  },
  {
    title: 'Bring people in',
    body: 'Press Share, choose whether people can edit or only look, and send them the link. Everyone is on the same board, and you see each other’s changes as they happen.',
    image: picture(
      '/assets/features/live-collaboration/share',
      'The Share window for the street food board, with Start session, what people who join can do, and who is on the board',
    ),
    links: [
      { label: 'Live collaboration', href: '/features/live-collaboration' },
      { label: 'Sharing and workspaces', href: '/features/sharing-and-workspaces' },
    ],
  },
  {
    title: 'Settle the open questions',
    body: 'Leave a comment on the step you are unsure about. The answer stays next to the drawing instead of getting lost in a chat, and you can resolve it when everyone agrees.',
    image: picture(
      '/assets/how-it-works/comments',
      'A comment on Set up tables asking if there are enough tables, answered by two teammates',
    ),
    links: [{ label: 'Comments', href: '/features/comments' }],
  },
  {
    title: 'Show it to everyone',
    body: 'Draw a frame around each part of the board and it becomes a slide. Present from the board itself, and people who are on it can follow along on their own screens.',
    image: picture(
      '/assets/how-it-works/slides',
      'The board split into four frames, Ideas, Plan, Stall map and On the night, with the Slides panel open beside them',
    ),
    links: [
      { label: 'Presentations', href: '/features/presentations' },
      { label: 'Organise boards', href: '/features/organise-boards' },
    ],
  },
  {
    title: 'Take it with you',
    body: 'Save the board as a PNG or SVG picture, copy it as text or Mermaid, or put the live board on your website. The board stays where it is, ready for the next event.',
    image: picture(
      '/assets/how-it-works/export',
      'The Export as an image window with a preview of the finished plan and choices for size, background and dark mode',
    ),
    links: [{ label: 'Export and embeds', href: '/features/export-and-embeds' }],
  },
];

/** What each step needs, checked against what the editor offers signed out and what the plans include. */
const NEEDS = [
  {
    title: 'Without an account',
    body: 'Open a board and go.',
    items: [
      'Draw with every shape and tool',
      'Make mind maps and slides',
      'Present on your own screen',
      'Save as a picture or a file',
    ],
  },
  {
    title: 'With a free account',
    body: 'Keep your boards and share them.',
    items: [
      'Unlimited boards, on any device',
      'Work together live from a link',
      'Comments and mentions',
      `${PLAN_ALLOWANCES.free.diagramsPerMonth} AI diagrams a month`,
    ],
  },
  {
    title: 'With a paid plan',
    body: 'For more room, or a whole team.',
    items: [
      `${PLAN_ALLOWANCES.pro.diagramsPerMonth} AI diagrams a month on Pro`,
      `${PLAN_ALLOWANCES.pro.storageGb} GB of storage on Pro`,
      'Embeds without our badge',
      'A shared workspace on Team',
    ],
  },
];

const QUESTIONS = [
  {
    question: 'Where is my drawing kept if I don’t have an account?',
    answer:
      'In the browser you drew it in, and nowhere else. If you clear your browsing data it is erased, so create a free account or save a file when it matters.',
  },
  {
    question: 'Do I lose my drawing when I create an account?',
    answer:
      'No. Create the account from the board you are drawing on, in the same browser, and the drawing is copied into it, pictures included.',
  },
  {
    question: 'Do I have to save my work?',
    answer:
      'No. Everything you draw is saved as you go. If your connection drops you can carry on, and your changes are sent when it comes back.',
  },
  {
    question: 'Can I start from something I already have?',
    answer:
      'Yes. Paste an indented list to get a mind map, add your notes to AI diagrams as a text file, put pictures on the board, or open a CanvasFlow or Excalidraw file.',
  },
  {
    question: 'Who can see my board?',
    answer:
      'Only you, until you share it. A board in a team’s workspace is open to everyone in that workspace.',
  },
  {
    question: 'Which devices does it work on?',
    answer:
      'Any computer, tablet or phone with an up-to-date browser. On an iPad you can draw with an Apple Pencil.',
  },
];

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'CanvasFlow', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'How it works', item: `${SITE}/how-it-works` },
      ],
    },
    faqData(QUESTIONS),
  ],
};

const focus =
  'outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#4d84fd] rounded-[2px]';

/** /how-it-works: one board followed from empty to finished, then what each part of that needs. */
export default function HowItWorksPage() {
  return (
    <FeatureShell data={STRUCTURED_DATA}>
      {/* Not held back for the scroll motion: it is what the visitor came to see. */}
      <section className={cn(PAGE, 'pt-32 md:pt-40')}>
        <h1 className="max-w-3xl text-[40px] leading-[1.06] font-semibold tracking-[-1.2px] text-balance md:text-[60px] md:leading-none md:tracking-[-1.5px]">
          One board, from first idea to finished plan
        </h1>
        <p className="mt-6 max-w-[600px] text-lg leading-7 text-pretty text-[#a6a6b0] md:text-xl">
          Here is a street food night planned on CanvasFlow. Every picture is the same board, and
          you can do each step on yours.
        </p>
        <a
          href={WHITEBOARD_HREF}
          className="mt-6 inline-block rounded-[10px] bg-[#135dfc] px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_8px_rgb(19_93_252/0.3)] transition hover:brightness-115 active:translate-y-px"
        >
          Start drawing
        </a>
      </section>

      <ol className={cn(PAGE, 'pt-16 md:pt-24')}>
        {STEPS.map((step, index) => (
          <Step key={step.title} number={index + 1} step={step} last={index === STEPS.length - 1} />
        ))}
      </ol>

      <Needs />
      <Faq items={QUESTIONS} />
    </FeatureShell>
  );
}

/** A step beside its picture. On wide windows a line runs from each number down to the next. */
function Step({
  number,
  step,
  last,
}: {
  number: number;
  step: (typeof STEPS)[number];
  last: boolean;
}) {
  return (
    <li className="grid gap-x-8 md:grid-cols-[32px_minmax(0,2fr)_minmax(0,3fr)] md:gap-x-10">
      <div className="flex flex-col items-center max-md:hidden" aria-hidden="true">
        <StepNumber>{number}</StepNumber>
        {!last && <span className="w-px flex-1 bg-white/10" />}
      </div>
      <div data-reveal="children" className={cn('md:pt-0.5', !last && 'md:pb-28')}>
        <div className="mb-4 md:hidden" aria-hidden="true">
          <StepNumber>{number}</StepNumber>
        </div>
        <h2 className="text-2xl font-semibold tracking-tight text-balance md:text-[28px] md:leading-8">
          {step.title}
        </h2>
        <p className="mt-4 text-[15px] leading-relaxed text-pretty text-[#9f9fa9]">{step.body}</p>
        {step.links.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2.5 text-sm font-medium">
            {step.links.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className={cn(
                    'group inline-flex items-center gap-1.5 transition-colors hover:text-[#4d84fd]',
                    focus,
                  )}
                >
                  {link.label}
                  <ArrowRight
                    className="size-3.5 text-[#9f9fa9] transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className={cn('mt-7 md:mt-0', !last && 'pb-16 md:pb-28')}>
        <div
          className="overflow-hidden rounded-xl border border-white/10 md:rounded-2xl"
          data-reveal="self"
        >
          <Screenshot
            image={step.image}
            sizes="(max-width: 767px) calc(100vw - 48px), 550px"
            first={number === 1}
          />
        </div>
      </div>
    </li>
  );
}

function StepNumber({ children }: { children: ReactNode }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/5 text-sm font-medium tabular-nums ring-1 ring-white/10">
      {children}
    </span>
  );
}

function Needs() {
  return (
    <section className={cn(PAGE, 'pt-24 pb-16 md:pt-40 md:pb-24')}>
      <h2 data-split className={cn(HEADING, 'max-w-xl')}>
        What you need for each part
      </h2>
      {/* The rules are the gaps: one pixel of the lighter ground showing between cells. */}
      <div className="mt-12 grid gap-px border border-white/10 bg-white/10 md:grid-cols-3">
        {NEEDS.map((need) => (
          <div key={need.title} className="bg-[#101012] p-6 md:p-8">
            <h3 className="font-semibold">{need.title}</h3>
            <p className="mt-1.5 text-sm text-[#9f9fa9]">{need.body}</p>
            <ul className="mt-6 space-y-3 text-sm">
              {need.items.map((item) => (
                <li key={item} className="flex gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-[#4d84fd]" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <a
        href="/pricing"
        className={cn(
          'group mt-8 inline-flex items-center gap-1.5 text-sm font-medium transition-colors hover:text-[#4d84fd]',
          focus,
        )}
      >
        See plans and prices
        <ArrowRight
          className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
          aria-hidden="true"
        />
      </a>
    </section>
  );
}
