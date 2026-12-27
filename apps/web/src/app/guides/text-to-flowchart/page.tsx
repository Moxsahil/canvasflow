import type { ReactNode } from 'react';
import { PLAN_ALLOWANCES } from '@canvasflow/types';
import { HEADING, type FeatureImage } from '@/components/marketing/features/feature-page';
import {
  COLUMN,
  GuideNext,
  GuidePage,
  GuideSteps,
  PROSE,
  Table,
  type GuideStep,
} from '@/components/marketing/guides/guide-page';
import { GUIDES } from '@/lib/marketing/guides';
import { pageMetadata } from '@/lib/seo';
import { cn } from '@/lib/utils';

const GUIDE = GUIDES.find(({ slug }) => slug === 'text-to-flowchart')!;
const PATH = `/guides/${GUIDE.slug}`;
const IMAGES = '/assets/guides/text-to-flowchart';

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
 * Every figure on this page was counted from AI diagrams' own answers on 27
 * December 2026, ten to each description, word for word as printed here. A
 * change to the model or to what it is told means asking and counting again.
 */
const RUNS = [
  { written: 'A casual paragraph', rules: '2.6', charts: '0' },
  { written: 'Numbered steps', rules: '2.1', charts: '0' },
  { written: 'The first chart, then a request to fix it', rules: '4.4', charts: '4' },
  { written: 'The paragraph, with every “no” written in', rules: '5', charts: '10' },
  { written: 'Questions, each with both answers', rules: '5', charts: '10' },
];

/** A description exactly as it was given to the AI. */
function Said({ children }: { children: ReactNode }) {
  return (
    <blockquote className="rounded-xl border border-white/10 bg-white/[0.03] px-5 py-4 text-[15px] leading-[1.65] text-[#d4d4d8]">
      {children}
    </blockquote>
  );
}

const STEPS: GuideStep[] = [
  {
    title: 'Write it the way you would say it',
    body: (
      <>
        <p>Our example is how an online shop handles refunds. This was our first try:</p>
        <Said>
          When a customer asks for a refund, support checks they bought it in the last 30 days. If
          it&apos;s faulty we just refund them, otherwise they send it back and the warehouse checks
          it. Anything over $200 needs a manager. Then we pay it back to their card and email them.
        </Said>
        <p>
          A few seconds later there was a tidy flowchart, with the work split between support, the
          warehouse and finance. It looks finished. It isn’t.
        </p>
      </>
    ),
    image: picture(
      'first-chart',
      'The flowchart drawn from the first description, with groups for support, the warehouse and finance, beside the words it was drawn from',
    ),
  },
  {
    title: 'Look for the answers you left out',
    body: (
      <>
        <p>
          The warehouse checks the item. What if it has been used? The manager is asked. What if the
          manager says no? We never said, so the chart doesn’t either: every item passes and every
          manager agrees. That happened in <strong>all ten</strong> charts.
        </p>
        <p>
          The gaps you can see are the lucky ones. In 3 of the 10, some refunds over $200 also
          slipped past the manager, because we had written that faulty items “just” get refunded.
        </p>
      </>
    ),
    image: picture(
      'both-answers',
      'The end of two flowcharts side by side. In the first, manager approval leads straight to the refund. In the second, the manager can say no, and the customer is emailed the reason',
    ),
  },
  {
    title: 'Say what happens when the answer is no',
    body: (
      <>
        <p>
          We kept it as a paragraph and added the missing answers, in bold here. We also said
          plainly that faulty items don’t come back:
        </p>
        <Said>
          When a customer asks for a refund, support checks they bought it in the last 30 days.{' '}
          <strong>If they didn&apos;t, we decline it.</strong> If it&apos;s faulty we don&apos;t
          need it back, otherwise they send it back and the warehouse checks it&apos;s unused.{' '}
          <strong>If it has been used, we decline it.</strong> Anything over $200 needs a manager,{' '}
          <strong>and if the manager says no, we decline it.</strong> Otherwise we pay it back to
          their card and email them. When we decline, we email them the reason.
        </Said>
        <p>
          All ten charts now had every rule. Writing the process as a list of questions, each with a
          yes and a no, did just as well. Numbered steps did not: they put things in order, but they
          leave out the same answers. So write it whichever way is easiest, and check one thing.{' '}
          <strong>Every “if”, “check” and “approve” needs two endings.</strong>
        </p>
      </>
    ),
  },
  {
    title: 'Missing a rule? Describe it again',
    body: (
      <>
        <p>
          The obvious shortcut is to keep the first chart and ask for the change. We tried that on
          all ten. The missing answers were added every time, but only 4 of the 10 charts ended up
          with every rule right. Some kept a mistake from the first chart. Others gained a new one,
          such as asking for faulty items back instead of good ones.
        </p>
        <p>
          Asking for a change is fine for something small, like a new name or an extra box. When a
          rule is missing, add it to your description and draw the whole chart again.
        </p>
      </>
    ),
  },
  {
    title: 'Read every arrow before you share it',
    body: (
      <>
        <p>AI draws a wrong chart as neatly as a right one. Check four things:</p>
        <ul className="list-disc space-y-2 pl-5 marker:text-[#9f9fa9]">
          <li>Every question has two ways out, and the yes and no are the right way round.</li>
          <li>Every approval can also be refused.</li>
          <li>Every path reaches an end, and somebody is told.</li>
          <li>Nothing is there that you didn’t say.</li>
        </ul>
        <p>
          The last one matters most when you write very little. We also asked for just “a flowchart
          for handling a customer refund in an online shop”. Seven of ten charts offered partial
          refunds and three offered store credit. This shop does neither.
        </p>
      </>
    ),
  },
  {
    title: 'Put it on a board and finish it by hand',
    body: (
      <p>
        What you get is shapes and arrows, not a picture. Click a box to change its colour,
        double-click words to rewrite them, or draw in a step that is missing. Here we made the
        refusals red, so they are easy to find. Then share the board with someone who does the job.
        They will spot what you forgot faster than any AI.
      </p>
    ),
    image: picture(
      'edit',
      'The flowchart on a board, with the two boxes for a declined refund selected and turned red from the colour panel',
    ),
  },
];

const { free } = PLAN_ALLOWANCES;

const QUESTIONS = [
  {
    question: 'Can AI turn text into a flowchart?',
    answer:
      'Yes. Describe the process in plain words and it draws the boxes, questions and arrows in a few seconds. It can only draw the rules you give it, so say what happens on both sides of every decision.',
  },
  {
    question: 'What should I write to get a good flowchart?',
    answer:
      'Say what starts the process, each check in order, what happens when the answer is yes, what happens when it is no, and where it ends. Full sentences work as well as a list.',
  },
  {
    question: 'Can I edit the flowchart afterwards?',
    answer:
      'In CanvasFlow, yes. The chart goes on your board as ordinary shapes, text and arrows, and you can also copy it as Mermaid code. Some AI tools give you a picture, which you can’t change, or only code, which needs another tool to draw it.',
  },
  {
    question: 'What if my process is long?',
    answer:
      'Draw it in parts, one for each team or stage. If it has to be one chart, pick the Text to diagram tool, which plans a large diagram before it draws. It uses three of your monthly diagrams instead of one.',
  },
  {
    question: 'Does it cost anything?',
    answer: `The Free plan includes ${free.diagramsPerMonth} AI diagrams a month. You need an account for those. Drawing a flowchart by hand needs neither.`,
  },
];

/** One process, described five ways and drawn ten times each: which wording got the rules right. */
export default function TextToFlowchartPage() {
  return (
    <GuidePage
      guide={GUIDE}
      heading="How to turn text into a flowchart you can edit"
      image={`${IMAGES}/both-answers-1600.webp`}
      questions={QUESTIONS}
      answer={
        <>
          <p>
            <strong>
              Describe the process in plain words, and for every check say what happens when the
              answer is no. Let AI draw it, read every arrow, then fix the details by hand on a
              board.
            </strong>
          </p>
          <p>
            The “no” is the part people leave out, and AI rarely tells you it is missing. We
            described one refund process in different ways and had each drawn ten times. The usual
            advice, to write numbered steps, made no difference. Adding the missing answers took us
            from no correct charts to ten out of ten.
          </p>
        </>
      }
    >
      <section className="px-6 pt-14 md:pt-20" aria-labelledby="results">
        <div className={COLUMN}>
          <h2 id="results" className="text-xl font-semibold tracking-tight">
            Which wording worked
          </h2>
          <Table
            head={['How we asked', 'Rules right, of 5', 'Fully right, of 10']}
            rows={RUNS.map((run) => [run.written, run.rules, run.charts])}
            numeric={[1, 2]}
          />
          <p className="mt-4 text-sm leading-relaxed text-[#9f9fa9]">
            Rules right is the average over ten charts. The first two leave some rules unsaid, which
            is the point: that is how most people write a process down.
          </p>
        </div>
      </section>

      <GuideSteps steps={STEPS} />

      <section className="px-6 pt-20 md:pt-28">
        <div className={COLUMN}>
          <h2 className={HEADING}>How we tested it</h2>
          <div className={cn(PROSE, 'mt-5')}>
            <p>
              We used CanvasFlow’s own AI diagrams, on its quick setting, in December 2026. We
              checked every chart for the same five rules:
            </p>
            <ol className="list-decimal space-y-2 pl-5 marker:text-[#9f9fa9]">
              <li>A purchase older than 30 days is declined.</li>
              <li>A faulty item is not sent back.</li>
              <li>An item that comes back used is declined.</li>
              <li>Every refund over $200 goes to a manager.</li>
              <li>The manager can say no.</li>
            </ol>
            <p>
              Then we tried a second process, a request for time off, to see if refunds were a
              special case. Without the “no” answers, none of ten charts was fully right. We wanted
              the person to pick new dates if a teammate was already away. Six charts turned the
              request down instead, and four didn’t say what happens. With the answers written in,
              all ten were right.
            </p>
            <p>
              Ten charts is a small test, and other AI tools may do better or worse. But no tool can
              know a rule you didn’t mention.
            </p>
          </div>
        </div>
      </section>

      <section className="px-6 pt-20 md:pt-28">
        <div className={COLUMN}>
          <h2 className={HEADING}>Try it on your own process</h2>
          <ol className={cn(PROSE, 'mt-5 list-decimal pl-5 marker:text-[#9f9fa9]')}>
            <li>Open a board and choose Ask AI. Sign in, or create an account.</li>
            <li>Describe the process, with a yes and a no for every check.</li>
            <li>Read the chart. If a rule is missing, add it to your words and draw it again.</li>
            <li>Choose Insert, then change anything you like by hand.</li>
          </ol>
          <GuideNext
            action="Open an empty board"
            more="More about AI diagrams"
            href="/features/ai-diagrams"
          />
        </div>
      </section>
    </GuidePage>
  );
}
