import {
  ClipboardCopy,
  EyeOff,
  Maximize2,
  MessageSquare,
  Network,
  Search,
  Type,
  UserRound,
  Users,
} from 'lucide-react';
import type { FeaturePageContent } from '@/components/marketing/features/feature-page';

const IMAGES = '/assets/features/sticky-notes';

export const STICKY_NOTES: FeaturePageContent = {
  slug: 'sticky-notes',
  name: 'Sticky notes',
  seo: {
    title: 'Online Sticky Notes for Brainstorming | CanvasFlow',
    description:
      'Fill a board with sticky notes without lifting your hands from the keyboard. Colour them, join them with arrows, and like the best ideas with your team.',
  },
  headline: 'Sticky notes that keep up with you',
  intro:
    'Write one idea, press Tab, write the next. Collect everybody’s thoughts on one board and see which ones people like.',
  image: {
    base: `${IMAGES}/overview`,
    alt: 'A team review with sticky notes under Went well, Could be better and Try next, each with its writer’s name and likes',
    width: 1600,
    height: 900,
  },
  blocks: [
    {
      title: 'Never stop to place a note',
      body: 'Finish a note and press Tab for one beside it, or Ctrl Enter for one below. New notes line up by themselves. With a mouse, use the dots around a note.',
      keys: [
        { key: 'S', does: 'New note' },
        { key: 'Tab', does: 'Next to it' },
        { key: 'Ctrl Enter', does: 'Below it' },
      ],
      image: {
        base: `${IMAGES}/keyboard`,
        alt: 'Five sticky notes in neat rows, made one after another from the keyboard',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Let the best ideas rise',
      body: 'Everyone can like a note once. You see the count and who liked it, so choosing what to do next takes a minute. The board’s owner can hide the likes until everybody has had a say.',
      image: {
        base: `${IMAGES}/likes`,
        alt: 'Sticky notes with a heart, a number of likes and the name of the person who wrote each one',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Sort them by colour',
      body: 'Eight papers are ready to pick, and any other colour is a click away. Change one note, or select many and change them all.',
      image: {
        base: `${IMAGES}/colours`,
        alt: 'A blue sticky note selected, with the paper colours and colour wheel open beside it',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Join the dots',
      body: 'Draw arrows between notes to turn a pile of ideas into a plan. The arrows stay attached when you move a note or it grows.',
      image: {
        base: `${IMAGES}/arrows`,
        alt: 'Four sticky notes joined by arrows, from “Rain on the day?” to “Tell everyone by Thursday”',
        width: 1600,
        height: 1000,
      },
    },
  ],
  details: {
    heading: 'Simple, in the right places',
    items: [
      { icon: UserRound, title: 'Signed by its writer', body: 'Each note shows who wrote it.' },
      {
        icon: Maximize2,
        title: 'Grows with the words',
        body: 'Write more and the note makes room.',
      },
      {
        icon: Type,
        title: 'Your handwriting or type',
        body: 'Choose the font, the size and how it lines up.',
      },
      {
        icon: EyeOff,
        title: 'Vote without pressure',
        body: 'Hide the likes, then show them together.',
      },
      { icon: Search, title: 'Find a note', body: 'Search the board for any word on it.' },
      {
        icon: ClipboardCopy,
        title: 'Copy the text',
        body: 'Take the notes out as plain text to write them up.',
      },
    ],
  },
  steps: {
    heading: 'Run a quick brainstorm',
    items: [
      { title: 'Open a board', body: 'Start in your browser. You do not need an account.' },
      { title: 'Write notes', body: 'Press S, click the board, and keep going with Tab.' },
      {
        title: 'Invite the team',
        body: 'Share a link with a free account and add notes together.',
      },
      { title: 'Like and sort', body: 'Like the best ones and move them into groups.' },
    ],
  },
  faq: [
    {
      question: 'Are sticky notes free?',
      answer:
        'Yes. They are part of every plan, with no limit on how many notes or boards you make.',
    },
    {
      question: 'Can people vote on notes?',
      answer:
        'Yes, with likes. Each person can like a note once, and take the like back. The owner of the board can hide the likes from everyone and show them again later.',
    },
    {
      question: 'Do I need an account?',
      answer:
        'Not to write notes on your own. To work on them with other people, create a free account and share the board.',
    },
    {
      question: 'Can I use it for a retrospective?',
      answer:
        'Yes. Write a heading for each column, let everyone add notes under it, and use likes to choose what to talk about first.',
    },
    {
      question: 'How are notes different from comments?',
      answer:
        'A note is part of the board: it can be moved, coloured, joined with arrows and exported. A comment is a conversation about the board, and it can be resolved and hidden.',
    },
    {
      question: 'Can I get my notes out?',
      answer: 'Yes. Copy them as text, or export the board as PNG, SVG or JSON.',
    },
  ],
  related: [
    {
      icon: Network,
      name: 'Mind maps',
      body: 'Give loose ideas a shape that lays itself out.',
      href: '/features/mind-maps',
    },
    {
      icon: Users,
      name: 'Live collaboration',
      body: 'Write notes at the same time as your team.',
      href: '/features/live-collaboration',
    },
    {
      icon: MessageSquare,
      name: 'Comments',
      body: 'Talk about a note without changing it.',
      href: '/features/comments',
    },
  ],
};
