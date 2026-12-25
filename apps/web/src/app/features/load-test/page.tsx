import { FeaturePage, featureMetadata } from '@/components/marketing/features/feature-page';
import { LOAD_TEST } from '@/lib/marketing/features/load-test';

export const metadata = featureMetadata(LOAD_TEST);

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

export default function LoadTestPage() {
  return <FeaturePage content={LOAD_TEST} />;
}
