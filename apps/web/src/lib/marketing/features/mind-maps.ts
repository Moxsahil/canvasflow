import {
  ChevronsDownUp,
  ClipboardCopy,
  MessageSquare,
  Move,
  Palette,
  Search,
  TextCursorInput,
  Users,
} from 'lucide-react';
import { PLAN_ALLOWANCES } from '@canvasflow/types';
import type { FeaturePageContent } from '@/components/marketing/features/feature-page';

const IMAGES = '/assets/features/mind-maps';
const { free, pro } = PLAN_ALLOWANCES;

export const MIND_MAPS: FeaturePageContent = {
  slug: 'mind-maps',
  name: 'Mind maps',
  seo: {
    title: 'Free Online Mind Map Maker | CanvasFlow',
    description:
      'Make mind maps that lay themselves out. Type with Tab and Enter, turn a list into a map, grow any branch with AI, and edit it live with your team.',
  },
  headline: 'Mind maps that lay themselves out',
  intro:
    'Type the ideas and CanvasFlow places every branch for you, on the same board as your notes, diagrams and team.',
  image: {
    base: `${IMAGES}/overview`,
    alt: 'A CanvasFlow board with a mind map of a launch plan, branching into product, growth, partners, engineering, design and support',
    width: 1600,
    height: 900,
  },
  blocks: [
    {
      title: 'Keep typing, the map keeps up',
      body: 'Tab adds a topic under the one you are on, and Enter adds one beside it. The other branches move over to make room, so there is nothing to line up by hand.',
      keys: [
        { key: 'N', does: 'New map' },
        { key: 'Tab', does: 'Topic under' },
        { key: 'Enter', does: 'Topic beside' },
      ],
      image: {
        base: `${IMAGES}/keyboard`,
        alt: 'A mind map of a trip to Goa, with a new topic just typed under Stay',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Start from a list you already have',
      body: 'Copy an outline from your notes and choose Paste as mind map. Indents become branches. Bullets, numbered lists, headings and Mermaid mind maps work too.',
      image: {
        base: `${IMAGES}/from-a-list`,
        alt: 'An indented list of podcast launch tasks beside the mind map made from it',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Stuck on a branch? Grow it with AI',
      body: 'Right-click a topic and choose Expand with AI to add a few new ideas under it. Or describe a subject in the AI panel and get a whole map to edit.',
      image: {
        base: `${IMAGES}/expand-with-ai`,
        alt: 'The right-click menu on a mind map topic, with Expand with AI highlighted',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Lay it out your way',
      body: 'Grow the map to both sides, left, right or down like an org chart. Pick curved, straight or elbow lines, and the outline your topics sit in.',
      image: {
        base: `${IMAGES}/layouts`,
        alt: 'A mind map laid out downwards, with the panel for its layout, lines and outline open beside it',
        width: 1600,
        height: 1000,
      },
    },
  ],
  details: {
    heading: 'The small things that keep a big map tidy',
    items: [
      {
        icon: Move,
        title: 'Drag to rearrange',
        body: 'Drop a topic on another and its whole branch moves with it.',
      },
      {
        icon: ChevronsDownUp,
        title: 'Fold branches',
        body: 'Tuck a branch away and see how many topics are inside.',
      },
      {
        icon: Palette,
        title: 'Colours by themselves',
        body: 'New topics take a different colour from the one they grew from.',
      },
      {
        icon: Users,
        title: 'Edit together, live',
        body: 'Teammates see your words appear letter by letter.',
      },
      {
        icon: Search,
        title: 'Find any topic',
        body: 'Search the board and jump to the words you need.',
      },
      {
        icon: ClipboardCopy,
        title: 'Take it with you',
        body: 'Copy a map as an indented list or Mermaid, or export it as PNG or SVG.',
      },
    ],
  },
  steps: {
    heading: 'Make a mind map in four steps',
    items: [
      { title: 'Open a board', body: 'Start drawing in your browser. You do not need an account.' },
      {
        title: 'Name the middle',
        body: 'Press N, click the board and type what the map is about.',
      },
      {
        title: 'Add branches',
        body: 'Press Tab to go a level deeper and Enter for the next idea.',
      },
      { title: 'Share it', body: 'Create a free account and send a link to edit it together.' },
    ],
  },
  faq: [
    {
      question: 'Is the mind map maker free?',
      answer:
        'Yes. Mind maps are part of every plan, including Free, and there is no limit on how many boards you make.',
    },
    {
      question: 'Do I need an account?',
      answer:
        'Not to start. Without an account, your board is kept in your browser only. Create a free account to keep it safe, share it and use AI.',
    },
    {
      question: 'How much AI do I get?',
      answer: `Free includes ${free.diagramsPerMonth} AI diagrams a month and Pro includes ${pro.diagramsPerMonth}. A mind map made with AI counts as one, and so does expanding a topic.`,
    },
    {
      question: 'Can I turn my notes into a mind map?',
      answer:
        'Yes. Copy an indented or bulleted list, right-click the board and choose Paste as mind map. Each indent becomes a branch.',
    },
    {
      question: 'Can several people edit one mind map?',
      answer:
        'Yes. Share the board and everyone can add, move and rename topics at the same time, and see each change as it happens.',
    },
    {
      question: 'Can I get my mind map out of CanvasFlow?',
      answer:
        'Yes. Export it as PNG, SVG or JSON, or copy it as an indented list or Mermaid code to paste somewhere else.',
    },
  ],
  related: [
    {
      icon: TextCursorInput,
      name: 'AI diagrams',
      body: 'Describe a process in plain words and get a diagram you can edit.',
      href: '/features/ai-diagrams',
    },
    {
      icon: Users,
      name: 'Live collaboration',
      body: 'Draw together and follow each other around the board.',
      href: '/features/live-collaboration',
    },
    {
      icon: MessageSquare,
      name: 'Comments',
      body: 'Talk an idea through right where it sits.',
      href: '/features/comments',
    },
  ],
};
