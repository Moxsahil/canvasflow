import {
  Archive,
  Eye,
  LockOpen,
  Pin,
  Presentation,
  Search,
  Shapes,
  StickyNote,
  Tag,
} from 'lucide-react';
import type { FeaturePageContent } from '@/components/marketing/features/feature-page';

const IMAGES = '/assets/features/organise-boards';

export const ORGANISE_BOARDS: FeaturePageContent = {
  slug: 'organise-boards',
  name: 'Organise boards',
  seo: {
    title: 'Keep Your Whiteboards Organised | CanvasFlow',
    description:
      'Group a board with frames, lock or hide what is finished, search every word, and get deleted boards back from the Recycle bin for 30 days.',
  },
  headline: 'Big boards that stay tidy',
  intro:
    'Boards grow. Frames give each part its own place, and you can always find a word, lock what is done, or get back what you deleted.',
  image: {
    base: `${IMAGES}/overview`,
    alt: 'A board split into four named frames, Ideas, Plan, Stall map and On the night, with the list of boards beside it',
    width: 1600,
    height: 900,
  },
  blocks: [
    {
      title: 'Give each part a frame',
      body: 'Draw a frame around the things that belong together and name it. Move the frame and everything inside comes along. Each frame is also a slide when you present.',
      keys: [{ key: 'F', does: 'Frame' }],
      image: {
        base: `${IMAGES}/frames`,
        alt: 'A frame called Ideas holding six sticky notes',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Lock it, or hide it',
      body: 'Lock what is finished so nobody drags it by accident. Hide what is not ready, and it is gone for everyone until you bring it back.',
      keys: [
        { key: 'Shift L', does: 'Lock or unlock' },
        { key: 'Ctrl Shift H', does: 'Hide' },
      ],
      image: {
        base: `${IMAGES}/lock`,
        alt: 'A locked frame called Stall map with a dashed outline and an Unlock button',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Find any word',
      body: 'Search looks through the whole board and takes you to each match in turn.',
      keys: [{ key: 'Ctrl F', does: 'Search the board' }],
      image: {
        base: `${IMAGES}/find`,
        alt: 'A search for ramen with the first of two matches marked on a sticky note',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Deleted is not gone',
      body: 'A deleted board waits in the Recycle bin for 30 days. Put it back with one click, just as it was. Empty the ones you are sure about.',
      image: {
        base: `${IMAGES}/recycle-bin`,
        alt: 'The Recycle bin with three deleted boards, who deleted each one and how many days are left',
        width: 1600,
        height: 1000,
      },
    },
  ],
  details: {
    heading: 'Keep your list of boards short',
    items: [
      {
        icon: Pin,
        title: 'Pin favourites',
        body: 'Keep the boards you open every day at the top.',
      },
      {
        icon: Archive,
        title: 'Archive old ones',
        body: 'Put a board away without deleting it. It turns read-only.',
      },
      { icon: Search, title: 'Find a board', body: 'Type part of its name in the sidebar.' },
      {
        icon: Tag,
        title: 'Name it anytime',
        body: 'Double-click a board in the list to rename it.',
      },
      {
        icon: LockOpen,
        title: 'Unlock everything',
        body: 'One click in the menu unlocks the whole board.',
      },
      { icon: Eye, title: 'Show everything', body: 'Bring all hidden shapes back at once.' },
    ],
  },
  steps: {
    heading: 'Tidy a messy board',
    items: [
      { title: 'Press F', body: 'Drag a frame around the things that go together.' },
      { title: 'Name it', body: 'Double-click the name above the frame.' },
      { title: 'Lock it', body: 'Select the frame and press Shift L.' },
      { title: 'Do the next part', body: 'Every frame you add is one more slide, too.' },
    ],
  },
  faq: [
    {
      question: 'Does locking a frame lock what is inside?',
      answer:
        'Yes. Everything in the frame is locked with it, and unlocking the frame frees it all.',
    },
    {
      question: 'Can other people see what I hide?',
      answer:
        'No. A hidden shape is hidden for everyone on the board, and it is left out of exports. Anyone who can edit the board can show it again.',
    },
    {
      question: 'What happens inside a frame when I delete it?',
      answer:
        'Everything in the frame is deleted with it, and undo brings it all back. To keep something, drag it out of the frame first.',
    },
    {
      question: 'Who can restore a deleted board?',
      answer:
        'You can restore your own boards. The owner and admins of a workspace can restore any board in it.',
    },
    {
      question: 'What happens after 30 days?',
      answer: 'The board is deleted for good, with its pictures, comments and history.',
    },
    { question: 'How many boards can I have?', answer: 'As many as you like, on every plan.' },
  ],
  related: [
    {
      icon: Presentation,
      name: 'Presentations',
      body: 'Turn the frames you made into slides.',
      href: '/features/presentations',
    },
    {
      icon: StickyNote,
      name: 'Sticky notes',
      body: 'Fill a frame with ideas.',
      href: '/features/sticky-notes',
    },
    {
      icon: Shapes,
      name: 'Shapes and library',
      body: 'Everything you can put in one.',
      href: '/features/shapes-and-library',
    },
  ],
};
