import type { MetadataRoute } from 'next';
import { FEATURE_PAGES } from '@/lib/marketing/features';

/** Public content pages on the production host, including in preview builds. */
export default function sitemap(): MetadataRoute.Sitemap {
  // Add standalone public pages here as they launch. Account flows, invite
  // tokens, API routes, and homepage section anchors do not belong in a sitemap.
  // Omit lastModified until each page has a reliable content-update timestamp.
  return [
    { url: 'https://canvasflowapp.com/' },
    { url: 'https://canvasflowapp.com/features' },
    ...FEATURE_PAGES.map(({ slug }) => ({ url: `https://canvasflowapp.com/features/${slug}` })),
    { url: 'https://canvasflowapp.com/how-it-works' },
    { url: 'https://canvasflowapp.com/pricing' },
    { url: 'https://canvasflowapp.com/terms' },
    { url: 'https://canvasflowapp.com/privacy' },
    { url: 'https://canvasflowapp.com/refunds' },
    { url: 'https://canvasflowapp.com/contact' },
  ];
}
