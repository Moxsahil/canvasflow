import { FeatureIndex, type FeatureGroup } from '@/components/marketing/features/feature-index';
import { pageMetadata } from '@/components/marketing/features/feature-page';
import { AI_DIAGRAMS } from '@/lib/marketing/features/ai-diagrams';
import { COMMENTS } from '@/lib/marketing/features/comments';
import { EXPORT_AND_EMBEDS } from '@/lib/marketing/features/export-and-embeds';
import { LIVE_COLLABORATION } from '@/lib/marketing/features/live-collaboration';
import { LOAD_TEST } from '@/lib/marketing/features/load-test';
import { MIND_MAPS } from '@/lib/marketing/features/mind-maps';
import { ORGANISE_BOARDS } from '@/lib/marketing/features/organise-boards';
import { PENCIL } from '@/lib/marketing/features/pencil';
import { PRESENTATIONS } from '@/lib/marketing/features/presentations';
import { SHAPES_AND_LIBRARY } from '@/lib/marketing/features/shapes-and-library';
import { SHARING_AND_WORKSPACES } from '@/lib/marketing/features/sharing-and-workspaces';
import { STICKY_NOTES } from '@/lib/marketing/features/sticky-notes';

export const metadata = pageMetadata('/features', {
  title: 'Whiteboard Features | CanvasFlow',
  description:
    'See everything CanvasFlow does: shapes, mind maps, sticky notes, AI diagrams, load tests, live collaboration, comments, presentations and more.',
});

// Stored and regenerated on the home page's schedule, for the same reason: the
// footer asks whether the services are up, which must not hold up a visitor.
export const revalidate = 300;
export const dynamic = 'force-static';

const GROUPS: FeatureGroup[] = [
  {
    heading: 'Get it out of your head',
    lead: 'The tools for putting an idea down before it slips away.',
    items: [
      { page: SHAPES_AND_LIBRARY, line: 'Shapes, arrows that stay attached, and a library.' },
      { page: MIND_MAPS, line: 'Branches that lay themselves out as you type.' },
      { page: STICKY_NOTES, line: 'Collect ideas from everyone, then vote with likes.' },
      { page: PENCIL, line: 'Write and sketch by hand on an iPad.' },
    ],
  },
  {
    heading: 'Work on it together',
    lead: 'For the people drawing with you, and the ones you show it to.',
    items: [
      { page: LIVE_COLLABORATION, line: 'Draw on the same board and see each other move.' },
      { page: COMMENTS, line: 'Pin a conversation to the shape it is about.' },
      { page: SHARING_AND_WORKSPACES, line: 'Send a link, or give the whole team a home.' },
      { page: PRESENTATIONS, line: 'Turn the board into slides without leaving it.' },
    ],
  },
  {
    heading: 'Do more with the board',
    lead: 'What a drawing can do once it is on the board.',
    items: [
      { page: AI_DIAGRAMS, line: 'Describe a diagram in a sentence and get it drawn.' },
      { page: LOAD_TEST, line: 'Send traffic through a system and see what breaks.' },
      { page: EXPORT_AND_EMBEDS, line: 'Save it, copy it, or put it on your website.' },
      { page: ORGANISE_BOARDS, line: 'Frames, locks, search and a Recycle bin.' },
    ],
  },
];

/** The languages in the editor's own menu, each in its own words. */
const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'pt-BR', label: 'Português' },
  { code: 'it', label: 'Italiano' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'zh-CN', label: '中文' },
];

export default function FeaturesPage() {
  return <FeatureIndex groups={GROUPS} languages={LANGUAGES} />;
}
