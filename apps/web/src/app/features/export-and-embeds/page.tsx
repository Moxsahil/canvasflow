import { FeaturePage, featureMetadata } from '@/components/marketing/features/feature-page';
import { EXPORT_AND_EMBEDS } from '@/lib/marketing/features/export-and-embeds';

export const metadata = featureMetadata(EXPORT_AND_EMBEDS);

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

export default function ExportAndEmbedsPage() {
  return <FeaturePage content={EXPORT_AND_EMBEDS} />;
}
