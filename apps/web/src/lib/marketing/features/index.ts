import type { FeatureGroup } from '@/components/marketing/features/feature-index';
import { AI_DIAGRAMS } from './ai-diagrams';
import { COMMENTS } from './comments';
import { EXPORT_AND_EMBEDS } from './export-and-embeds';
import { LIVE_COLLABORATION } from './live-collaboration';
import { LOAD_TEST } from './load-test';
import { MIND_MAPS } from './mind-maps';
import { ORGANISE_BOARDS } from './organise-boards';
import { PENCIL } from './pencil';
import { PRESENTATIONS } from './presentations';
import { SHAPES_AND_LIBRARY } from './shapes-and-library';
import { SHARING_AND_WORKSPACES } from './sharing-and-workspaces';
import { STICKY_NOTES } from './sticky-notes';

/**
 * Every feature page, by what it is for. The /features page, the footer and the
 * sitemap all read this, so a new page is listed everywhere once it is here.
 */
export const FEATURE_GROUPS: FeatureGroup[] = [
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

export const FEATURE_PAGES = FEATURE_GROUPS.flatMap((group) => group.items.map(({ page }) => page));
