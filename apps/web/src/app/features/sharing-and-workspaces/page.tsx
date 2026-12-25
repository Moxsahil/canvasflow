import { FeaturePage, featureMetadata } from '@/components/marketing/features/feature-page';
import { SHARING_AND_WORKSPACES } from '@/lib/marketing/features/sharing-and-workspaces';

export const metadata = featureMetadata(SHARING_AND_WORKSPACES);

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

export default function SharingAndWorkspacesPage() {
  return <FeaturePage content={SHARING_AND_WORKSPACES} />;
}
