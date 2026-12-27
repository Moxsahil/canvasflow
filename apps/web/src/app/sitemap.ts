import type { MetadataRoute } from 'next';
import { FEATURE_PAGES } from '@/lib/marketing/features';
import { GUIDES } from '@/lib/marketing/guides';

/** Public content pages on the production host, including in preview builds. */
export default function sitemap(): MetadataRoute.Sitemap {
  // Add standalone public pages here as they launch. Account flows, invite
  // tokens, API routes, and homepage section anchors do not belong in a sitemap.
  // Omit lastModified until a page has a reliable content-update
  // timestamp, as the guides do.
  return [
    { url: 'https://canvasflowapp.com/' },
    { url: 'https://canvasflowapp.com/features' },
    ...FEATURE_PAGES.map(({ slug }) => ({ url: `https://canvasflowapp.com/features/${slug}` })),
    { url: 'https://canvasflowapp.com/how-it-works' },
    ...GUIDES.map(({ slug, updated }) => ({
      url: `https://canvasflowapp.com/guides/${slug}`,
      lastModified: updated,
    })),
    { url: 'https://canvasflowapp.com/pricing' },
    { url: 'https://canvasflowapp.com/terms' },
    { url: 'https://canvasflowapp.com/privacy' },
    { url: 'https://canvasflowapp.com/refunds' },
    { url: 'https://canvasflowapp.com/contact' },
  ];
}
