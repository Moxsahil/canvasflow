import { FeaturePage, featureMetadata } from '@/components/marketing/features/feature-page';
import { STICKY_NOTES } from '@/lib/marketing/features/sticky-notes';

export const metadata = featureMetadata(STICKY_NOTES);

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

export default function StickyNotesPage() {
  return <FeaturePage content={STICKY_NOTES} />;
}
