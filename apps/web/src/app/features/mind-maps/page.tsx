import { FeaturePage, featureMetadata } from '@/components/marketing/features/feature-page';
import { MIND_MAPS } from '@/lib/marketing/features/mind-maps';

export const metadata = featureMetadata(MIND_MAPS);

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

export default function MindMapsPage() {
  return <FeaturePage content={MIND_MAPS} />;
}
