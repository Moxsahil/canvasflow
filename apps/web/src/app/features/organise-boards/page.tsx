import { FeaturePage, featureMetadata } from '@/components/marketing/features/feature-page';
import { ORGANISE_BOARDS } from '@/lib/marketing/features/organise-boards';

export const metadata = featureMetadata(ORGANISE_BOARDS);

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

export default function OrganiseBoardsPage() {
  return <FeaturePage content={ORGANISE_BOARDS} />;
}
