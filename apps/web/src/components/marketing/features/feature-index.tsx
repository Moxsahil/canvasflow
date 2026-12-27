import { ArrowRight } from 'lucide-react';
import {
  FeatureShell,
  HEADING,
  PAGE,
  Screenshot,
  type FeaturePageContent,
} from '@/components/marketing/features/feature-page';
import { SITE } from '@/lib/seo';
import { cn } from '@/lib/utils';
import { WHITEBOARD_HREF } from '@/lib/whiteboard';

export interface FeatureGroup {
  heading: string;
  lead: string;
  /** Four each, so both columns end level. */
  items: { page: FeaturePageContent; line: string }[];
}

/** /features: every feature page as a picture and a line, by what it is for. */
export function FeatureIndex({
  groups,
  languages,
}: {
  groups: FeatureGroup[];
  languages: { code: string; label: string }[];
}) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'CanvasFlow', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Features', item: `${SITE}/features` },
    ],
  };
  return (
    <FeatureShell data={data}>
      <section className={cn(PAGE, 'pt-32 md:pt-40')}>
        <h1 className="max-w-3xl text-[40px] leading-[1.06] font-semibold tracking-[-1.2px] text-balance md:text-[60px] md:leading-none md:tracking-[-1.5px]">
          Everything you can do on a board
        </h1>
        <p className="mt-6 max-w-[600px] text-lg leading-7 text-pretty text-[#a6a6b0] md:text-xl">
          Draw it, work on it together, and take it where it needs to go. Pick a feature to see how
          it works.
        </p>
        <a
          href={WHITEBOARD_HREF}
          className="mt-6 inline-block rounded-[10px] bg-[#135dfc] px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_8px_rgb(19_93_252/0.3)] transition hover:brightness-115 active:translate-y-px"
        >
          Start drawing
        </a>
      </section>

      {groups.map((group, index) => (
        <section key={group.heading} className={cn(PAGE, 'pt-16 md:pt-28')}>
          <h2 className={HEADING}>{group.heading}</h2>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#9f9fa9]">{group.lead}</p>
          <div className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2">
            {group.items.map(({ page, line }, position) => (
              <a
                key={page.slug}
                href={`/features/${page.slug}`}
                className="group rounded-xl outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#4d84fd]"
              >
                <div className="overflow-hidden rounded-xl border border-white/10 transition-colors group-hover:border-white/25">
                  <Screenshot
                    image={page.image}
                    sizes="(max-width: 639px) calc(100vw - 48px), 500px"
                    first={index === 0 && position < 2}
                  />
                </div>
                <h3 className="mt-4 flex items-center gap-2 font-semibold">
                  {page.name}
                  <ArrowRight
                    className="size-4 text-[#9f9fa9] transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </h3>
                <p className="mt-1 text-[15px] leading-relaxed text-[#9f9fa9]">{line}</p>
              </a>
            ))}
          </div>
        </section>
      ))}

      <section
        id="languages"
        className={cn(PAGE, 'grid scroll-mt-16 gap-8 py-16 md:grid-cols-5 md:gap-14 md:py-28')}
      >
        <div className="md:col-span-2">
          <h2 className={HEADING}>In your language</h2>
          <p className="mt-4 text-[15px] leading-relaxed text-pretty text-[#9f9fa9]">
            The editor speaks {languages.length} languages. Choose yours from the menu, and every
            button and message follows. Your own drawings stay as you wrote them.
          </p>
        </div>
        <ul className="grid grid-cols-2 border-t border-white/10 md:col-span-3">
          {languages.map(({ code, label }) => (
            <li
              key={code}
              lang={code}
              className="border-b border-white/10 py-4 text-[15px] font-medium"
            >
              {label}
            </li>
          ))}
        </ul>
      </section>
    </FeatureShell>
  );
}
