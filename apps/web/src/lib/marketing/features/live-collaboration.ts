import {
  Building2,
  Compass,
  Eye,
  MessageSquare,
  Moon,
  Presentation,
  QrCode,
  ShieldCheck,
  StickyNote,
} from 'lucide-react';
import type { FeaturePageContent } from '@/components/marketing/features/feature-page';

const IMAGES = '/assets/features/live-collaboration';

export const LIVE_COLLABORATION: FeaturePageContent = {
  slug: 'live-collaboration',
  name: 'Live collaboration',
  seo: {
    title: 'Online Whiteboard for Real-Time Collaboration | CanvasFlow',
    description:
      'Work on one whiteboard together. See everyone’s cursor, watch words appear as they are typed, follow a teammate, and invite people with a link.',
  },
  headline: 'One board, everyone on it',
  intro:
    'See who is here, where they are and what they are writing. Work side by side, even when you are not in the same room.',
  image: {
    base: `${IMAGES}/overview`,
    alt: 'A plan for a street food night, with the named cursors of two teammates moving on the board',
    width: 1600,
    height: 900,
  },
  blocks: [
    {
      title: 'Watch the idea arrive',
      body: 'Words appear letter by letter as your teammate types them, and shapes move as they are dragged. Nobody has to save or refresh.',
      image: {
        base: `${IMAGES}/typing`,
        alt: 'A sticky note half written by a teammate, reading “Who has the card rea”',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Follow someone around',
      body: 'Click a person’s picture and your screen goes where theirs goes. It helps when a board is large and someone says “look at this part”.',
      image: {
        base: `${IMAGES}/follow`,
        alt: 'A board that is following Marco Silva, with their cursor in view and their name at the top',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Invite people with a link',
      body: 'Start a session and send the link. You choose whether people can edit or only look, and whether they can join without an account. Stop the session and the link stops working.',
      image: {
        base: `${IMAGES}/share`,
        alt: 'The Share window, with Start session, what people who join can do, and who is on the board',
        width: 1600,
        height: 1000,
      },
    },
  ],
  details: {
    heading: 'Made for working at the same time',
    items: [
      {
        icon: Compass,
        title: 'Find people off screen',
        body: 'A name at the edge shows which way your teammate is.',
      },
      {
        icon: Eye,
        title: 'View only',
        body: 'Let someone watch the board without changing it.',
      },
      {
        icon: Moon,
        title: 'Here or away',
        body: 'See when somebody has gone idle or left the tab.',
      },
      {
        icon: QrCode,
        title: 'Join by QR code',
        body: 'Scan it to open the board on a phone or tablet.',
      },
      {
        icon: ShieldCheck,
        title: 'Change your mind',
        body: 'Change a person’s role, or remove them, at any time.',
      },
      {
        icon: Building2,
        title: 'Workspaces for teams',
        body: 'On the Team plan, members get to the team’s boards without a link.',
      },
    ],
  },
  steps: {
    heading: 'Start working together',
    items: [
      { title: 'Create an account', body: 'It is free, and it keeps your boards safe.' },
      { title: 'Open Share', body: 'Choose what people who join can do.' },
      { title: 'Send the link', body: 'Start the session and copy the link or show the QR code.' },
      { title: 'Work together', body: 'Everybody’s changes show up as they happen.' },
    ],
  },
  faq: [
    {
      question: 'Is working together free?',
      answer:
        'Yes. You can share a board and work on it together on the Free plan. The Team plan adds a shared workspace for all your team’s boards.',
    },
    {
      question: 'Do the people I invite need an account?',
      answer:
        'Only if you want them to. Leave Allow guests on and they can join from the link without one. Turn it off and they need to sign in.',
    },
    {
      question: 'What if my connection drops?',
      answer:
        'You can keep working. Your changes are sent when you are connected again, and they are joined with what everybody else did.',
    },
    {
      question: 'What if two people change the same thing?',
      answer:
        'Both can work at once and the board stays the same for everyone. If you both change the same setting of the same shape, the board keeps one of the two.',
    },
    {
      question: 'Can I stop sharing a board?',
      answer:
        'Yes. Stop the session and the link no longer lets new people in. You can also remove a person who has already joined.',
    },
    {
      question: 'Does it work on a phone or tablet?',
      answer: 'Yes. Open the link in the browser. There is nothing to install.',
    },
  ],
  related: [
    {
      icon: MessageSquare,
      name: 'Comments',
      body: 'Leave a question for someone who is not here right now.',
      href: '/features/comments',
    },
    {
      icon: Presentation,
      name: 'Presentations',
      body: 'Present the board and let everyone follow.',
      href: '/features/presentations',
    },
    {
      icon: StickyNote,
      name: 'Sticky notes',
      body: 'Collect everybody’s ideas and like the best ones.',
      href: '/features/sticky-notes',
    },
  ],
};
