import {
  Check,
  CircleDot,
  EyeOff,
  Mail,
  MousePointer2,
  Pencil,
  StickyNote,
  Users,
  Presentation,
} from 'lucide-react';
import type { FeaturePageContent } from '@/components/marketing/features/feature-page';

const IMAGES = '/assets/features/comments';

export const COMMENTS: FeaturePageContent = {
  slug: 'comments',
  name: 'Comments',
  seo: {
    title: 'Comment on Your Whiteboard | CanvasFlow',
    description:
      'Pin a comment to the exact shape you mean. Reply, react, mention a teammate and mark it resolved, right on the board.',
  },
  headline: 'Say it right where it matters',
  intro:
    'Pin a comment to the shape you are talking about, and keep the whole conversation there until it is settled.',
  image: {
    base: `${IMAGES}/overview`,
    alt: 'A sign-up flow with a comment thread open on one step, where three teammates agree to drop the phone number',
    width: 1600,
    height: 900,
  },
  blocks: [
    {
      title: 'Pin it to the shape',
      body: 'Press M and click. A comment on a shape moves when the shape moves, so it never ends up pointing at nothing. You can also leave one on an empty part of the board.',
      keys: [
        { key: 'M', does: 'Add a comment' },
        { key: 'Shift C', does: 'Show or hide them' },
      ],
      image: {
        base: `${IMAGES}/pins`,
        alt: 'Two comment pins on the steps of a sign-up flow, with the cursors of the people who left them',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Mention the person who knows',
      body: 'Type @ and pick a name. CanvasFlow emails them about the comment, so they hear about it even if the board is closed.',
      image: {
        base: `${IMAGES}/mention`,
        alt: 'A reply being typed with @Mar, and Marco Silva offered as the person to mention',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'A thumbs up is often enough',
      body: 'React to a comment instead of writing “agreed” again. Search the emoji, or use the ones people reach for most.',
      image: {
        base: `${IMAGES}/reactions`,
        alt: 'The emoji picker open over a comment thread',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Nothing gets lost',
      body: 'Open the list to see every conversation on the board, and click one to go to it. Resolve it when you are done. Resolved threads are kept, and you can reopen them.',
      image: {
        base: `${IMAGES}/list`,
        alt: 'The list of three open comments, each with its writer and first words',
        width: 1600,
        height: 1000,
      },
    },
  ],
  details: {
    heading: 'Small details that keep it calm',
    items: [
      {
        icon: CircleDot,
        title: 'See what is new',
        body: 'A dot marks the threads you have not read yet.',
      },
      {
        icon: MousePointer2,
        title: 'Read without opening',
        body: 'Rest on a pin to see what it says.',
      },
      {
        icon: EyeOff,
        title: 'Hide them all',
        body: 'Clear the pins away when you need the board.',
      },
      { icon: Pencil, title: 'Fix a typo', body: 'Edit your own comment after you post it.' },
      { icon: Check, title: 'Resolve and reopen', body: 'See who settled a thread, and when.' },
      {
        icon: Mail,
        title: 'Choose your emails',
        body: 'Turn emails about mentions on or off in Settings.',
      },
    ],
  },
  steps: {
    heading: 'Leave your first comment',
    items: [
      { title: 'Sign in', body: 'Comments carry your name, so you need a free account.' },
      { title: 'Press M', body: 'Then click the shape you mean.' },
      { title: 'Write it', body: 'Use @ to bring in a teammate, then press Enter.' },
      { title: 'Resolve it', body: 'Close the thread when it is settled.' },
    ],
  },
  faq: [
    {
      question: 'Who can comment on a board?',
      answer:
        'Anyone who can edit the board. People who can only view it can read the comments but cannot add to them.',
    },
    {
      question: 'Are comments free?',
      answer: 'Yes. Comments, replies, reactions and mentions are part of every plan.',
    },
    {
      question: 'What happens to a comment when I delete the shape?',
      answer: 'The conversation stays on the board, so a decision is not lost with a box.',
    },
    {
      question: 'Do comments show when I present or embed a board?',
      answer:
        'Comments stay private when a board is embedded on a website. When you present, only the slide is shown.',
    },
    {
      question: 'Will I get an email for every comment?',
      answer: 'No. You get an email when somebody mentions you, and you can turn that off.',
    },
    {
      question: 'Can I find an old conversation?',
      answer:
        'Yes. The comment list can show open threads, resolved ones, or all of them. Click one and the board takes you there.',
    },
  ],
  related: [
    {
      icon: Users,
      name: 'Live collaboration',
      body: 'Talk it over while you are both on the board.',
      href: '/features/live-collaboration',
    },
    {
      icon: StickyNote,
      name: 'Sticky notes',
      body: 'Put ideas on the board for everyone to like.',
      href: '/features/sticky-notes',
    },
    {
      icon: Presentation,
      name: 'Presentations',
      body: 'Show the result once it is agreed.',
      href: '/features/presentations',
    },
  ],
};
