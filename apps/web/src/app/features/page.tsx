import { FeatureIndex } from '@/components/marketing/features/feature-index';
import { pageMetadata } from '@/components/marketing/features/feature-page';
import { FEATURE_GROUPS } from '@/lib/marketing/features';

export const metadata = pageMetadata('/features', {
  title: 'Whiteboard Features | CanvasFlow',
  description:
    'See everything CanvasFlow does: shapes, mind maps, sticky notes, AI diagrams, load tests, live collaboration, comments, presentations and more.',
});

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

/** The languages in the editor's own menu, each in its own words. */
const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'pt-BR', label: 'Português' },
  { code: 'it', label: 'Italiano' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'zh-CN', label: '中文' },
];

export default function FeaturesPage() {
  return <FeatureIndex groups={FEATURE_GROUPS} languages={LANGUAGES} />;
}
