import { FeaturePage, featureMetadata } from '@/components/marketing/features/feature-page';
import { AI_DIAGRAMS } from '@/lib/marketing/features/ai-diagrams';

export const metadata = featureMetadata(AI_DIAGRAMS);

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

export default function AiDiagramsPage() {
  return <FeaturePage content={AI_DIAGRAMS} />;
}
