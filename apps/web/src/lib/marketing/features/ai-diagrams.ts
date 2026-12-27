import {
  BookOpen,
  Columns2,
  Gauge,
  History,
  Image as ImageIcon,
  Network,
  RefreshCw,
  Shapes,
} from 'lucide-react';
import { PLAN_ALLOWANCES } from '@canvasflow/types';
import type { FeaturePageContent } from '@/components/marketing/features/feature-page';

const IMAGES = '/assets/features/ai-diagrams';
const { free, pro, team } = PLAN_ALLOWANCES;

export const AI_DIAGRAMS: FeaturePageContent = {
  slug: 'ai-diagrams',
  name: 'AI diagrams',
  seo: {
    title: 'AI Diagram Maker: Text to Diagram | CanvasFlow',
    description:
      'Describe a process or a system in plain words and get a diagram you can edit. Ask for changes, compare versions, and place it on your board.',
  },
  headline: 'Describe it. Get a diagram you can edit.',
  intro:
    'Write what happens in plain words. CanvasFlow draws the boxes and arrows, and every one of them is yours to move, rename and recolour.',
  image: {
    base: `${IMAGES}/overview`,
    alt: 'A diagram of an online shop drawn from a short description, with its apps, gateway, services and data in coloured groups',
    width: 1600,
    height: 900,
  },
  blocks: [
    {
      title: 'Write it the way you would say it',
      body: 'Name the steps, the choices or the parts of a system. You do not need any special format. If your notes are already in a text file, add the file instead.',
      image: {
        base: `${IMAGES}/describe`,
        alt: 'A few sentences about an online shop typed into the box that asks what to draw',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Ask for the change you want',
      body: 'Choose Refine and say what is missing, like “put a cache in front of search”. You get a new version, and the old one stays in the list.',
      image: {
        base: `${IMAGES}/refine`,
        alt: 'A second version of the shop diagram with a search cache added, beside the request for the change',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'It lands as real shapes',
      body: 'Insert puts the diagram on your board as shapes, text and arrows, not a picture. Drag a box and its arrows follow. Add notes, comments and drawings around it.',
      image: {
        base: `${IMAGES}/insert`,
        alt: 'The finished diagram on the board, close up, with its services, databases and labelled arrows',
        width: 1600,
        height: 1000,
      },
    },
  ],
  details: {
    heading: 'More control than a single prompt',
    items: [
      {
        icon: Shapes,
        title: 'Handles big systems',
        body: 'Text to diagram plans the groups first, for diagrams with many parts.',
      },
      {
        icon: Network,
        title: 'Makes mind maps too',
        body: 'Give it a subject and get a map with its branches.',
      },
      {
        icon: Columns2,
        title: 'Compare versions',
        body: 'Put two versions side by side to see what changed.',
      },
      {
        icon: RefreshCw,
        title: 'Replace in place',
        body: 'Swap the version on your board for a newer one.',
      },
      {
        icon: History,
        title: 'Pick up where you left off',
        body: 'Chats are kept for each board, in the browser you used.',
      },
      {
        icon: ImageIcon,
        title: 'Copy as PNG',
        body: 'Paste a diagram straight into a document or a message.',
      },
    ],
  },
  steps: {
    heading: 'From words to diagram',
    items: [
      {
        title: 'Open Ask AI',
        body: 'It is at the top of every board. Sign in with a free account.',
      },
      { title: 'Describe it', body: 'A few plain sentences are enough to start.' },
      { title: 'Refine it', body: 'Ask for changes until it matches what you mean.' },
      { title: 'Insert it', body: 'Place it on the board and edit it by hand.' },
    ],
  },
  faq: [
    {
      question: 'How many AI diagrams do I get?',
      answer: `Free includes ${free.diagramsPerMonth} a month, Pro ${pro.diagramsPerMonth}, and Team ${team.diagramsPerMonth} for each member. Each request uses one. Text to diagram, which plans large diagrams first, uses three.`,
    },
    {
      question: 'Can I edit the diagram afterwards?',
      answer:
        'Yes. It is made of the same shapes and arrows you draw yourself, so you can move, rename, recolour or delete any part of it.',
    },
    {
      question: 'What can it draw?',
      answer:
        'Flows, processes, system designs, team charts and mind maps. It works best when you name the steps or parts and say how they connect.',
    },
    {
      question: 'Can it read a picture or a PDF?',
      answer:
        'Not yet. It draws from your words and from text files, such as .txt, .md, .csv and .json.',
    },
    {
      question: 'Do I need an account?',
      answer:
        'Yes, a free one. Drawing by hand works without an account, but AI diagrams are counted for each person.',
    },
    {
      question: 'Is the diagram always right?',
      answer:
        'No. AI can leave out a step or connect the wrong parts, so read it through. That is why every piece of it can be changed.',
    },
  ],
  related: [
    {
      icon: Network,
      name: 'Mind maps',
      body: 'Grow an idea branch by branch, by hand or with AI.',
      href: '/features/mind-maps',
    },
    {
      icon: Gauge,
      name: 'Load test',
      body: 'Press play on a system diagram and see what breaks first.',
      href: '/features/load-test',
    },
    {
      icon: BookOpen,
      name: 'Guide: text to flowchart',
      body: 'One process described five ways, and which wording got every rule right.',
      href: '/guides/text-to-flowchart',
    },
  ],
};
