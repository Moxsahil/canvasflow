import { FeaturePage, featureMetadata } from '@/components/marketing/features/feature-page';
import { SHAPES_AND_LIBRARY } from '@/lib/marketing/features/shapes-and-library';

export const metadata = featureMetadata(SHAPES_AND_LIBRARY);

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

export default function ShapesAndLibraryPage() {
  return <FeaturePage content={SHAPES_AND_LIBRARY} />;
}
