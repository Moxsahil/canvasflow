import type { ReactNode } from 'react';
import {
  Faq,
  FeatureShell,
  Screenshot,
  faqData,
  type FeatureImage,
} from '@/components/marketing/features/feature-page';
import type { Guide } from '@/lib/marketing/guides';
import { SITE } from '@/lib/seo';
import { cn } from '@/lib/utils';
import { WHITEBOARD_HREF } from '@/lib/whiteboard';

export const COLUMN = 'mx-auto w-full max-w-[680px]';
export const PROSE =
  'space-y-4 text-[17px] leading-[1.7] text-pretty text-[#b4b4bd] [&_strong]:font-medium [&_strong]:text-[#fafafa]';
export const LINK =
  'text-[#fafafa] underline decoration-white/30 underline-offset-4 transition-colors hover:decoration-[#4d84fd] outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#4d84fd] rounded-[2px]';

export interface GuideStep {
  title: string;
  body: ReactNode;
  image?: FeatureImage;
}

type Questions = { question: string; answer: string }[];

/** The guide said to search engines: where it sits on the site, the article, and its questions. */
function structuredData(guide: Guide, image: string, questions: Questions) {
  const url = `${SITE}/guides/${guide.slug}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'CanvasFlow', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: guide.name, item: url },
        ],
      },
      {
        '@type': 'Article',
        headline: guide.title,
        description: guide.description,
        image: `${SITE}${image}`,
        datePublished: guide.published,
        dateModified: guide.updated,
        mainEntityOfPage: url,
        author: { '@type': 'Organization', name: 'CanvasFlow', url: `${SITE}/` },
        publisher: { '@id': `${SITE}/#organization` },
      },
      faqData(questions),
    ],
  };
}

/** What every guide stands in: its heading, the short answer, whatever it says, and its questions. */
export function GuidePage({
  guide,
  heading,
  image,
  answer,
  questions,
  children,
}: {
  guide: Guide;
  heading: string;
  /** The picture search engines show, as a path on this site. */
  image: string;
  /** The answer first, for someone who only came for that. */
  answer: ReactNode;
  questions: Questions;
  children: ReactNode;
}) {
  const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(guide.updated),
  );
  return (
    <FeatureShell data={structuredData(guide, image, questions)}>
      <article>
        <header className="px-6 pt-32 md:pt-40">
          <div className={COLUMN}>
            <h1 className="text-[36px] leading-[1.1] font-semibold tracking-[-1px] text-balance md:text-[52px] md:leading-[1.04] md:tracking-[-1.4px]">
              {heading}
            </h1>
            <p className="mt-5 text-sm text-[#9f9fa9]">
              By CanvasFlow, <time dateTime={guide.updated}>{date}</time>
            </p>
            <div className={cn(PROSE, 'mt-8')}>{answer}</div>
          </div>
        </header>
        {children}
      </article>

      <Faq items={questions} />
    </FeatureShell>
  );
}

/** The guide's numbered steps, each with its picture below it. */
export function GuideSteps({ steps }: { steps: GuideStep[] }) {
  return (
    <ol className="space-y-20 px-6 pt-20 md:space-y-28 md:pt-28">
      {steps.map((step, index) => (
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
  );
}

/** Where to go from here: the whiteboard, and the feature the guide used. */
export function GuideNext({ action, more, href }: { action: string; more: string; href: string }) {
  return (
    <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
      <a
        href={WHITEBOARD_HREF}
        className="rounded-[10px] bg-[#135dfc] px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_8px_rgb(19_93_252/0.3)] transition hover:brightness-115 active:translate-y-px"
      >
        {action}
      </a>
      <a href={href} className={cn(LINK, 'text-[15px]')}>
        {more}
      </a>
    </div>
  );
}

/** A plain ruled table. Should it ever be too wide, it scrolls sideways rather than the page. */
export function Table({
  head,
  rows,
  numeric,
}: {
  head: string[];
  rows: string[][];
  numeric: number[];
}) {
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
