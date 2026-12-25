import { FeaturePage, featureMetadata } from '@/components/marketing/features/feature-page';
import { PRESENTATIONS } from '@/lib/marketing/features/presentations';

export const metadata = featureMetadata(PRESENTATIONS);

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

export default function PresentationsPage() {
  return <FeaturePage content={PRESENTATIONS} />;
}
