import type { ReactNode } from 'react';
import {
  Faq,
  FeatureShell,
  HEADING,
  Screenshot,
  faqData,
  type FeatureImage,
} from '@/components/marketing/features/feature-page';
import { GUIDES } from '@/lib/marketing/guides';
import { SITE, pageMetadata } from '@/lib/seo';
import { cn } from '@/lib/utils';
import { WHITEBOARD_HREF } from '@/lib/whiteboard';

const GUIDE = GUIDES.find(({ slug }) => slug === 'system-design-bottleneck')!;
const PATH = `/guides/${GUIDE.slug}`;
const IMAGES = '/assets/guides/system-design-bottleneck';

export const metadata = pageMetadata(PATH, {
  title: `${GUIDE.title} | CanvasFlow`,
  description: GUIDE.description,
});

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

const picture = (name: string, alt: string): FeatureImage => ({
  base: `${IMAGES}/${name}`,
  alt,
  width: 1600,
  height: 900,
});

/**
 * Every figure on this page came out of the editor's own load test, run on the
 * board in the pictures with each box at its starting settings but for the
 * changes named. If those settings or the simulation change, run it again.
 */
const RUNS = [
  { change: 'The first design', limit: '310', first: 'Postgres', answered: '54%' },
  { change: 'Ticket API from 2 copies to 6', limit: '310', first: 'Postgres', answered: '28%' },
  { change: 'A cache instead, API back to 2', limit: '410', first: 'Ticket API', answered: '79%' },
  {
    change: 'Cache, and 4 copies of the API',
    limit: '500',
    first: 'Email service',
    answered: '91%',
  },
  { change: 'And a queue for the emails', limit: '820', first: 'Ticket API', answered: '100%' },
  { change: 'The same, with the cache empty', limit: '300', first: 'Postgres', answered: '42%' },
];

const START = [
  { box: 'Load balancer', copies: '1', each: '2,000', total: '2,000', takes: '5 ms' },
  { box: 'Ticket API', copies: '2', each: '200', total: '400', takes: '50 ms' },
  { box: 'Postgres', copies: '1', each: '300', total: '300', takes: '20 ms' },
  { box: 'Email service', copies: '1', each: '500', total: '500', takes: '200 ms' },
];

const STEPS: { title: string; body: ReactNode; image?: FeatureImage }[] = [
  {
    title: 'Draw the path of one request',
    body: (
      <>
        <p>
          Our example sells concert tickets. Fans reach a load balancer, which passes them to the
          Ticket API. The API reads from Postgres and sends a confirmation email. That is five boxes
          and four arrows. Leave out anything a request doesn’t wait for.
        </p>
        <p>
          At 100 requests a second everything is green, and an answer takes 255 ms on average. Most
          designs look fine at this point, which is why you have to push them.
        </p>
      </>
    ),
    image: picture(
      'first-design',
      'The first ticket shop design: fans, a load balancer, the Ticket API, Postgres and an email service, all green at about 100 requests a second',
    ),
  },
  {
    title: 'Push it until it breaks',
    body: (
      <>
        <p>
          Now send five times the traffic. Only about half the requests are answered, and the design
          gives in at about 310 a second. Postgres runs out of room first.
        </p>
        <p>
          The live figures along the top blame the Ticket API, though. Every request that fails is
          sent again, so 500 requests a second turn into about 850 by the time they reach it. That
          is more than it can take, but it started with the database.{' '}
          <strong>The box that looks worst is often not the one to fix.</strong> Look for the one
          that runs out first as traffic rises.
        </p>
      </>
    ),
    image: picture(
      'breaking-point',
      'The same design at five times the traffic. The live figures name the Ticket API, but the results say Postgres runs out of room first, at about 310 requests a second',
    ),
  },
  {
    title: 'Check that the fix is a fix',
    body: (
      <>
        <p>
          The usual reaction is to add more servers. We went from 2 copies of the API to 6. The
          limit didn’t move: still about 310 requests a second.
        </p>
        <p>
          In the overload it got worse. The share of requests answered fell from 54% to 28%. Six
          copies pass on more requests, and more retries, to a database that was already full. More
          room in front of a bottleneck only means a longer line behind it.
        </p>
      </>
    ),
    image: picture(
      'more-servers',
      'The design with six copies of the Ticket API. It still breaks at about 310 requests a second, and only about a quarter of requests are answered',
    ),
  },
  {
    title: 'Fix the bottleneck, then find the next one',
    body: (
      <>
        <p>
          Most requests here read the same event pages, so we put the API back to 2 copies and added
          a cache that answers 80% of reads. Postgres stopped being the limit, and the Ticket API
          took its place at about 410 requests a second. Doubling the API helps now: with 4 copies
          the limit is about 500.
        </p>
        <p>
          The next to run out is the email service. Every fix moves the bottleneck somewhere else.
          You are done when it breaks well above the traffic you expect, not when nothing breaks.
        </p>
      </>
    ),
    image: picture(
      'cache',
      'The design with a Redis cache and four copies of the Ticket API at five times the traffic. The email service is now the box that runs out of room',
    ),
  },
  {
    title: 'Stop waiting for work that can wait',
    body: (
      <>
        <p>
          A fan doesn’t need the email sent before seeing “You’re in”. With a queue in between, the
          API hands the email over and moves on. The limit goes up to about 820 requests a second,
          and the average answer drops from 255 ms to 61 ms.
        </p>
        <p>
          The queue doesn’t make emails faster. Above 500 a second they still pile up, and arrive
          late. That is why the results name the queue first, at 5×. But no ticket is waiting for an
          email any more, so requests only start to fail at about 8×, when the Ticket API is full.
        </p>
      </>
    ),
    image: picture(
      'queue',
      'The design with an email queue. At five times the traffic every request is answered, in 61 milliseconds on average, and the limit is about 820 requests a second',
    ),
  },
  {
    title: 'Take away the part you rely on',
    body: (
      <>
        <p>
          This design is only as good as its cache. After a restart a cache is empty, so every read
          goes to Postgres again. We tried that, and the limit fell from 820 to about 300 requests a
          second. That is no better than the design we started with.
        </p>
        <p>
          You want to know that before the night of the sale. Filling the cache before the doors
          open is one way out. Two more read copies of Postgres is another: with three in all, the
          design got back to about 820 even with the cache empty.
        </p>
      </>
    ),
    image: picture(
      'empty-cache',
      'The results with the cache made empty: as designed it breaks at about 820 requests a second, and with the empty cache at about 300, with Postgres first',
    ),
  },
];

const QUESTIONS = [
  {
    question: 'What is a bottleneck in system design?',
    answer:
      'It is the part that runs out of room first as traffic grows. Until you give it more room, or send it less work, making any other part bigger doesn’t raise what the whole system can handle.',
  },
  {
    question: 'How do I find it without a tool?',
    answer:
      'For each part, multiply how many copies run by how many requests each can handle a second. Then divide by how many calls one user request makes to that part. The smallest answer is your bottleneck. That gives you the limit, but not what retries and waiting do once you pass it.',
  },
  {
    question: 'What numbers should I use before anything is built?',
    answer:
      'Start with modest guesses and write them down. Then double and halve the ones you trust least. If the bottleneck stays the same, the guess was good enough. If it moves, that is the number to measure first.',
  },
  {
    question: 'Does this replace a real load test?',
    answer:
      'No. A simulation compares designs and shows where they are weak, using the numbers you give it. It can’t know about a slow query or a wrong setting. Test the real system before you launch.',
  },
];

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'CanvasFlow', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: GUIDE.name, item: `${SITE}${PATH}` },
      ],
    },
    {
      '@type': 'Article',
      headline: GUIDE.title,
      description: GUIDE.description,
      image: `${SITE}${IMAGES}/breaking-point-1600.webp`,
      datePublished: GUIDE.published,
      dateModified: GUIDE.updated,
      mainEntityOfPage: `${SITE}${PATH}`,
      author: { '@type': 'Organization', name: 'CanvasFlow', url: `${SITE}/` },
      publisher: { '@id': `${SITE}/#organization` },
    },
    faqData(QUESTIONS),
  ],
};

const COLUMN = 'mx-auto w-full max-w-[680px]';
const PROSE =
  'space-y-4 text-[17px] leading-[1.7] text-pretty text-[#b4b4bd] [&_strong]:font-medium [&_strong]:text-[#fafafa]';
const LINK =
  'text-[#fafafa] underline decoration-white/30 underline-offset-4 transition-colors hover:decoration-[#4d84fd] outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#4d84fd] rounded-[2px]';

const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(
  new Date(GUIDE.updated),
);

/** One design, load tested on a real board: what broke it, what didn’t help, and what did. */
export default function SystemDesignBottleneckPage() {
  return (
    <FeatureShell data={STRUCTURED_DATA}>
      <article>
        <header className="px-6 pt-32 md:pt-40">
          <div className={COLUMN}>
            <h1 className="text-[36px] leading-[1.1] font-semibold tracking-[-1px] text-balance md:text-[52px] md:leading-[1.04] md:tracking-[-1.4px]">
              How to find the bottleneck in a system design
            </h1>
            <p className="mt-5 text-sm text-[#9f9fa9]">
              By CanvasFlow, <time dateTime={GUIDE.updated}>{date}</time>
            </p>
            {/* The answer first, for someone who only came for that. */}
            <div className={cn(PROSE, 'mt-8')}>
              <p>
                <strong>
                  The bottleneck is the part that runs out of room first as traffic grows. To find
                  it, draw the path of one request, note how many requests a second each part can
                  handle, and raise the traffic until one gives in.
                </strong>
              </p>
              <p>
                You can do that before writing any code. We did it here with a small ticket shop, in
                a simulation, and wrote down every result. The first fix most people would try did
                nothing at all.
              </p>
            </div>
          </div>
        </header>

        <section className="px-6 pt-14 md:pt-20" aria-labelledby="results">
          <div className={COLUMN}>
            <h2 id="results" className="text-xl font-semibold tracking-tight">
              What each change did
            </h2>
            <Table
              head={['Change', 'Limit a second', 'Held back by', 'Answered at 5×']}
              rows={RUNS.map((run) => [run.change, run.limit, run.first, run.answered])}
              numeric={[1, 3]}
            />
            <p className="mt-4 text-sm leading-relaxed text-[#9f9fa9]">
              The limit is in requests a second, where fewer than 99 in 100 requests are answered.
              5× is about 500 requests a second, five times the traffic we designed for. Traffic
              wobbles a little, so the live numbers in the pictures can be a few points off these.
            </p>
          </div>
        </section>

        <ol className="space-y-20 px-6 pt-20 md:space-y-28 md:pt-28">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <div className={COLUMN}>
                <h2 className="text-2xl font-semibold tracking-tight text-balance md:text-[28px] md:leading-9">
                  {index + 1}. {step.title}
                </h2>
                <div className={cn(PROSE, 'mt-5')}>{step.body}</div>
              </div>
              {step.image && (
                <div className="mx-auto mt-9 max-w-[960px] overflow-hidden rounded-xl border border-white/10 md:rounded-2xl">
                  <Screenshot
                    image={step.image}
                    sizes="(max-width: 1008px) calc(100vw - 48px), 960px"
                  />
                </div>
              )}
            </li>
          ))}
        </ol>

        <section className="px-6 pt-20 md:pt-28">
          <div className={COLUMN}>
            <h2 className={HEADING}>The numbers we started with</h2>
            <div className={cn(PROSE, 'mt-5')}>
              <p>
                These are the settings each box begins with in CanvasFlow: a modest one of its kind,
                not a measurement of any real product. The API gives up on a call after a second.
                Fans and the API each try once more when a request fails. The email service fails 1
                request in 100 on its own. “Each” is how many requests one copy can take a second,
                and “In all” is what its copies can take together.
              </p>
            </div>
          </div>
          <div className={COLUMN}>
            <Table
              head={['Box', 'Copies', 'Each', 'In all', 'Takes']}
              rows={START.map((row) => [row.box, row.copies, row.each, row.total, row.takes])}
              numeric={[1, 2, 3, 4]}
            />
          </div>
          <div className={cn(COLUMN, PROSE, 'mt-8')}>
            <p>
              Read down the “In all” column and you can see the answer coming. Postgres, at 300, is
              the smallest. That sum takes a minute and is worth doing for any design. What it
              doesn’t show is how the retries pile up afterwards, or what an empty cache does.
            </p>
          </div>
        </section>

        <section className="px-6 pt-20 md:pt-28">
          <div className={COLUMN}>
            <h2 className={HEADING}>Try it on your own design</h2>
            <ol className={cn(PROSE, 'mt-5 list-decimal pl-5 marker:text-[#9f9fa9]')}>
              <li>
                Open an empty board. You don’t need an account. Draw a box for each part and join
                them with arrows.
              </li>
              <li>
                Name the boxes after what they are. Redis is treated as a cache, and Postgres as a
                database.
              </li>
              <li>Press play, then choose Load test, and set the traffic to 5×.</li>
              <li>Open Results to see the limit and which box runs out first.</li>
              <li>
                Click a box to use your own numbers, or to see what happens when it slows down or
                stops.
              </li>
            </ol>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              <a
                href={WHITEBOARD_HREF}
                className="rounded-[10px] bg-[#135dfc] px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_8px_rgb(19_93_252/0.3)] transition hover:brightness-115 active:translate-y-px"
              >
                Open an empty board
              </a>
              <a href="/features/load-test" className={cn(LINK, 'text-[15px]')}>
                More about Load test
              </a>
            </div>
          </div>
        </section>
      </article>

      <Faq items={QUESTIONS} />
    </FeatureShell>
  );
}

/** A plain ruled table. Should it ever be too wide, it scrolls sideways rather than the page. */
function Table({ head, rows, numeric }: { head: string[]; rows: string[][]; numeric: number[] }) {
  const align = (column: number) => (numeric.includes(column) ? 'text-right tabular-nums' : '');
  return (
    <div className="mt-6 overflow-x-auto" tabIndex={0} role="region" aria-label={head.join(', ')}>
      <table className="w-full border-collapse text-left text-[13px] sm:text-[15px]">
        <thead>
          <tr className="border-b border-white/20 align-bottom text-xs text-[#9f9fa9] sm:text-sm">
            {head.map((cell, column) => (
              <th
                key={cell}
                scope="col"
                className={cn('py-3 pr-3 sm:pr-6 font-medium last:pr-0', align(column))}
              >
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([first, ...rest]) => (
            <tr key={first} className="border-b border-white/10">
              <th scope="row" className="py-3.5 pr-3 font-medium">
                {first}
              </th>
              {rest.map((cell, index) => (
                <td
                  key={head[index + 1]}
                  className={cn('py-3.5 pr-3 sm:pr-6 text-[#b4b4bd] last:pr-0', align(index + 1))}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
