import { FeaturePage, featureMetadata } from '@/components/marketing/features/feature-page';
import { PENCIL } from '@/lib/marketing/features/pencil';

export const metadata = featureMetadata(PENCIL);

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

export default function PencilPage() {
  return <FeaturePage content={PENCIL} />;
}
