import { FeaturePage, featureMetadata } from '@/components/marketing/features/feature-page';
import { LIVE_COLLABORATION } from '@/lib/marketing/features/live-collaboration';

export const metadata = featureMetadata(LIVE_COLLABORATION);

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

export default function LiveCollaborationPage() {
  return <FeaturePage content={LIVE_COLLABORATION} />;
}
