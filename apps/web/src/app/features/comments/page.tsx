import { FeaturePage, featureMetadata } from '@/components/marketing/features/feature-page';
import { COMMENTS } from '@/lib/marketing/features/comments';

export const metadata = featureMetadata(COMMENTS);

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

export default function CommentsPage() {
  return <FeaturePage content={COMMENTS} />;
}
