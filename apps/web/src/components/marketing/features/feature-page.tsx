import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { ArrowRight, Plus, type LucideIcon } from 'lucide-react';
import { LandingMotion } from '@/components/marketing/landing-motion';
import { SECTION_TYPE } from '@/components/marketing/sections/section-type';
import { SignupCta } from '@/components/marketing/sections/signup-cta';
import { SiteFooter } from '@/components/marketing/sections/site-footer';
import { SiteHeader } from '@/components/ui/hero-section';
import { TitleTooltips } from '@/components/ui/title-tooltips';
import { cn } from '@/lib/utils';
import { WHITEBOARD_HREF } from '@/lib/whiteboard';

/**
 * A screenshot of the real app, stored as `<base>-960.webp` and
 * `<base>-1600.webp`. The size is the large file's, so the page keeps the
 * space while the picture loads.
 */
export interface FeatureImage {
  base: string;
  alt: string;
  width: number;
  height: number;
}

export interface FeaturePageContent {
  /** The address after /features/. */
  slug: string;
  name: string;
  /** What search results and link previews show. */
  seo: { title: string; description: string };
  headline: string;
  intro: string;
  image: FeatureImage;
  /** The main things it does, each beside its own picture. */
  blocks: {
    title: string;
    body: string;
    keys?: { key: string; does: string }[];
    image: FeatureImage;
  }[];
  /** The smaller things, six at a time so the grid stays full. */
  details: { heading: string; items: { icon: LucideIcon; title: string; body: string }[] };
  steps: { heading: string; items: { title: string; body: string }[] };
  faq: { question: string; answer: string }[];
  related: { icon: LucideIcon; name: string; body: string; href: string }[];
}

export const SITE = 'https://canvasflowapp.com';
export const PAGE = 'mx-auto w-full max-w-5xl px-6 xl:px-0';
export const HEADING = 'text-3xl font-semibold tracking-tight text-balance md:text-4xl';

export function featureMetadata({ slug, seo }: FeaturePageContent): Metadata {
  return pageMetadata(`/features/${slug}`, seo);
}

export function pageMetadata(url: string, seo: FeaturePageContent['seo']): Metadata {
  const images = [{ url: '/brand/og.png', width: 1200, height: 630, alt: 'CanvasFlow' }];
  return {
    title: seo.title,
    description: seo.description,
    alternates: { canonical: url },
    openGraph: { type: 'website', siteName: 'CanvasFlow', ...seo, url, images },
    twitter: { card: 'summary_large_image', ...seo, images: ['/brand/og.png'] },
  };
}

/** A page's questions, said to search engines. */
export function faqData(faq: FeaturePageContent['faq']) {
  return {
    '@type': 'FAQPage',
    mainEntity: faq.map(({ question, answer }) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
  };
}

/** The page said to search engines: where it sits on the site, and its questions. */
function structuredData({ slug, name, faq }: FeaturePageContent) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'CanvasFlow', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: 'Features', item: `${SITE}/features` },
          { '@type': 'ListItem', position: 3, name, item: `${SITE}/features/${slug}` },
        ],
      },
      faqData(faq),
    ],
  };
}

/** What /pricing and every page under /features stand in: the site's header, footer and dark ground. */
export function FeatureShell({ data, children }: { data: object; children: ReactNode }) {
  return (
    <LandingMotion className="cf-landing min-h-screen bg-[#101012] font-sans text-[#fafafa] antialiased">
      <script
        type="application/ld+json"
        // Our own words, with `<` escaped so none of them can close the tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
      />
      <SiteHeader />
      <main className={SECTION_TYPE}>{children}</main>
      <SignupCta className="bg-[#101012]" />
      <SiteFooter className="bg-[#101012]" />
      <TitleTooltips />
    </LandingMotion>
  );
}

/**
 * One feature's own page, in the landing page's look: what it is over a large
 * screenshot, its main parts each beside a picture, the smaller ones in a
 * ruled grid, how to use it, questions, and what goes with it. The words and
 * pictures come from `lib/marketing/features`; this only lays them out.
 */
export function FeaturePage({ content }: { content: FeaturePageContent }) {
  return (
    <FeatureShell data={structuredData(content)}>
      <Opening content={content} />

      <div className={cn(PAGE, 'space-y-20 py-16 md:space-y-32 md:py-28')}>
        {content.blocks.map((block, index) => (
          <Block key={block.title} block={block} flipped={index % 2 === 1} />
        ))}
      </div>

      <Details {...content.details} />
      <Steps {...content.steps} />
      <Faq items={content.faq} />
      <Related items={content.related} />
    </FeatureShell>
  );
}

/** Not held back for the scroll motion: it is what the visitor came to see. */
function Opening({ content }: { content: FeaturePageContent }) {
  return (
    <section className="px-6 pt-32 md:pt-40">
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-sm font-medium text-[#4d84fd]">{content.name}</p>
        <h1 className="mt-4 text-[40px] leading-[1.06] font-semibold tracking-[-1.2px] text-balance md:text-[60px] md:leading-none md:tracking-[-1.5px]">
          {content.headline}
        </h1>
        <p className="mx-auto mt-6 max-w-[600px] text-lg leading-7 text-pretty text-[#a6a6b0] md:text-xl">
          {content.intro}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5 text-sm">
          <a
            href={WHITEBOARD_HREF}
            className="rounded-[10px] bg-[#135dfc] px-4 py-2 font-semibold text-white shadow-[0_2px_8px_rgb(19_93_252/0.3)] transition hover:brightness-115 active:translate-y-px"
          >
            Start drawing
          </a>
          <a
            href="#how-to"
            className="rounded-[10px] border border-[#303035] bg-[#1c1c20] px-4 py-2 font-medium transition hover:brightness-115 active:translate-y-px"
          >
            See how it works
          </a>
        </div>
      </div>
      <div className="mx-auto mt-14 max-w-[1074px] rounded-xl border border-[#303035] bg-[#1c1c20]/80 p-1.5 shadow-[0_10px_45px_#00000040] md:mt-20 md:rounded-[20px] md:p-3">
        <Screenshot
          image={content.image}
          sizes="(max-width: 1122px) calc(100vw - 58px), 1050px"
          first
          className="rounded-md md:rounded-[10px]"
        />
      </div>
    </section>
  );
}

export function Screenshot({
  image,
  sizes,
  first = false,
  className,
}: {
  image: FeatureImage;
  sizes: string;
  /** On screen as the page opens, so it is fetched ahead of the rest. */
  first?: boolean;
  className?: string;
}) {
  return (
    <img
      src={`${image.base}-1600.webp`}
      srcSet={`${image.base}-960.webp 960w, ${image.base}-1600.webp 1600w`}
      sizes={sizes}
      width={image.width}
      height={image.height}
      alt={image.alt}
      loading={first ? 'eager' : 'lazy'}
      fetchPriority={first ? 'high' : undefined}
      decoding="async"
      className={cn('block h-auto w-full', className)}
    />
  );
}

function Block({
  block,
  flipped,
}: {
  block: FeaturePageContent['blocks'][number];
  flipped: boolean;
}) {
  return (
    <section className="grid items-center gap-8 md:grid-cols-5 md:gap-14">
      <div className={cn('md:col-span-2', flipped && 'md:order-last')} data-reveal="children">
        <h2 className="text-2xl font-semibold tracking-tight text-balance md:text-[28px] md:leading-9">
          {block.title}
        </h2>
        <p className="mt-4 text-[15px] leading-relaxed text-pretty text-[#9f9fa9]">{block.body}</p>
        {block.keys && (
          <p className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-[#9f9fa9]">
            {block.keys.map(({ key, does }) => (
              <span key={key} className="inline-flex items-center gap-2">
                <kbd className="rounded-md border border-white/10 bg-white/5 px-2 py-1 font-[inherit] text-xs font-medium text-[#fafafa]">
                  {key}
                </kbd>
                {does}
              </span>
            ))}
          </p>
        )}
      </div>
      <div
        className="overflow-hidden rounded-xl border border-white/10 md:col-span-3 md:rounded-2xl"
        data-reveal="self"
      >
        <Screenshot image={block.image} sizes="(max-width: 767px) calc(100vw - 48px), 590px" />
      </div>
    </section>
  );
}

function Details({ heading, items }: FeaturePageContent['details']) {
  return (
    <section className={cn(PAGE, 'py-16 md:py-24')}>
      <h2 data-split className={cn(HEADING, 'max-w-xl')}>
        {heading}
      </h2>
      {/* The rules are the gaps: one pixel of the lighter ground showing between cells. */}
      <div className="mt-12 grid gap-px border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <div key={item.title} className="bg-[#101012] p-6 md:p-8">
            <div className="flex items-center gap-2">
              <item.icon className="size-4 shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-medium">{item.title}</h3>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#9f9fa9]">{item.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Steps({ heading, items }: FeaturePageContent['steps']) {
  return (
    <section id="how-to" className={cn(PAGE, 'scroll-mt-16 py-16 md:py-24')}>
      <h2 data-split className={cn(HEADING, 'max-w-xl')}>
        {heading}
      </h2>
      <ol data-reveal="children" className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((step, index) => (
          <li key={step.title} className="border-t border-white/10 pt-5">
            <span className="text-sm font-medium text-[#4d84fd]" aria-hidden="true">
              {index + 1}
            </span>
            <h3 className="mt-3 font-semibold">{step.title}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-[#9f9fa9]">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Faq({ items }: { items: FeaturePageContent['faq'] }) {
  return (
    <section className={cn(PAGE, 'grid gap-10 py-16 md:grid-cols-5 md:gap-14 md:py-24')}>
      <h2 data-split className={cn(HEADING, 'md:col-span-2')}>
        Questions people ask
      </h2>
      <div className="divide-y divide-white/10 border-y border-white/10 md:col-span-3">
        {items.map((item) => (
          <details key={item.question} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-[15px] font-medium outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#4d84fd] [&::-webkit-details-marker]:hidden">
              <h3>{item.question}</h3>
              <Plus
                className="size-4 shrink-0 text-[#9f9fa9] transition-transform duration-200 group-open:rotate-45 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </summary>
            <p className="pr-8 pb-6 text-[15px] leading-relaxed text-[#9f9fa9]">{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Related({ items }: { items: FeaturePageContent['related'] }) {
  return (
    <section className={cn(PAGE, 'py-16 md:pt-24 md:pb-8')}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-xl font-semibold tracking-tight">Goes well with</h2>
        <a
          href="/features"
          className="text-sm font-medium text-[#9f9fa9] transition-colors hover:text-[#fafafa] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4d84fd]"
        >
          All features
        </a>
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {items.map((item) => (
          <a
            key={item.name}
            href={item.href}
            className="group rounded-xl border border-white/10 p-6 transition-colors hover:border-white/20 hover:bg-white/3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4d84fd]"
          >
            <span className="flex items-center gap-2 text-sm font-medium">
              <item.icon className="size-4" aria-hidden="true" />
              {item.name}
              <ArrowRight
                className="ml-auto size-4 text-[#9f9fa9] transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </span>
            <span className="mt-2 block text-sm leading-relaxed text-[#9f9fa9]">{item.body}</span>
          </a>
        ))}
      </div>
    </section>
  );
}
