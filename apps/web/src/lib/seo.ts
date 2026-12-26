import type { Metadata } from 'next';

/** The live site's address, in preview builds too, so search engines are only ever told of one. */
export const SITE = 'https://canvasflowapp.com';

/**
 * What search results and link previews show for one public page. The canonical
 * is the address search engines should file it under, whatever came after a `?`.
 *
 * Every public page needs this rather than a bare title: without its own
 * address a page inherits the home page's from the root layout, and describes
 * itself to search engines as a copy of it.
 */
export function pageMetadata(url: string, seo: { title: string; description: string }): Metadata {
  const images = [{ url: '/brand/og.png', width: 1200, height: 630, alt: 'CanvasFlow' }];
  return {
    title: seo.title,
    description: seo.description,
    alternates: { canonical: url },
    openGraph: { type: 'website', siteName: 'CanvasFlow', ...seo, url, images },
    twitter: { card: 'summary_large_image', ...seo, images: ['/brand/og.png'] },
  };
}
