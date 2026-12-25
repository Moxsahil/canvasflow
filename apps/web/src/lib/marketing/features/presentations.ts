import {
  Maximize,
  MousePointer2,
  Network,
  PanelRight,
  Pencil,
  Play,
  Rows3,
  Timer,
  Users,
} from 'lucide-react';
import type { FeaturePageContent } from '@/components/marketing/features/feature-page';

const IMAGES = '/assets/features/presentations';

export const PRESENTATIONS: FeaturePageContent = {
  slug: 'presentations',
  name: 'Presentations',
  seo: {
    title: 'Present From Your Whiteboard | CanvasFlow',
    description:
      'Turn the frames on your board into slides. Reorder them, bring shapes in step by step, keep speaker notes, and let everyone on the board follow along.',
  },
  headline: 'Present the board you already made',
  intro:
    'Every frame is a slide. Put them in order, add notes, and present without copying your work into another app.',
  image: {
    base: `${IMAGES}/overview`,
    alt: 'A board with four slides about a café’s winter menu, and the Slides panel open beside them',
    width: 1600,
    height: 900,
  },
  blocks: [
    {
      title: 'Your frames are your slides',
      body: 'Draw a frame around anything on the board and it joins the Slides panel. Drag to change the order and rename a slide where it sits. Change the drawing and the slide changes with it.',
      keys: [
        { key: 'F', does: 'Draw a frame' },
        { key: 'Alt A', does: 'Add a slide' },
      ],
      image: {
        base: `${IMAGES}/slides`,
        alt: 'The Slides panel with each slide’s picture and name in order, and Start presentation below',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Bring ideas in one at a time',
      body: 'Select a shape and choose how it arrives: fade in, or slide from any side. Shapes with the same number come in together, so you decide what people see and when.',
      image: {
        base: `${IMAGES}/animations`,
        alt: 'A bar chart whose bars are numbered one to four, with the Animations panel showing the order they slide in',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Keep your notes beside the slide',
      body: 'Presenter view shows your notes, what comes next and how long you have been talking. It sits next to the slide in the same window, for when you talk from your own screen.',
      image: {
        base: `${IMAGES}/presenter-view`,
        alt: 'Presenter view with a timer, the next step and speaker notes beside the current slide',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Everyone can follow along',
      body: 'When you start, people on the board are asked to join. Their screens turn the page with yours, so there is no need to share your screen. They can leave at any time.',
      image: {
        base: `${IMAGES}/together`,
        alt: 'A teammate’s board with a message that Priya Nair is presenting, and a Join button',
        width: 1600,
        height: 1000,
      },
    },
  ],
  details: {
    heading: 'Everything you need on the day',
    items: [
      {
        icon: Maximize,
        title: 'Full screen',
        body: 'Only the slide shows. The rest of the board is hidden.',
      },
      {
        icon: MousePointer2,
        title: 'Laser pointer',
        body: 'Press on the slide to point. The line fades by itself.',
      },
      { icon: Timer, title: 'A timer you control', body: 'Pause it or start it again as you go.' },
      {
        icon: Play,
        title: 'Preview one slide',
        body: 'Check its animations without starting the whole talk.',
      },
      {
        icon: Rows3,
        title: 'Slides in any size',
        body: 'Each frame is fitted to the screen when you present.',
      },
      {
        icon: PanelRight,
        title: 'Bigger notes',
        body: 'Make your speaker notes larger or smaller while you talk.',
      },
    ],
  },
  steps: {
    heading: 'Present in four steps',
    items: [
      { title: 'Open Slides', body: 'The button is at the top of every board.' },
      { title: 'Add your slides', body: 'Press Alt A, or draw a frame around what is there.' },
      { title: 'Set the order', body: 'Drag them, then add notes and animations.' },
      {
        title: 'Start presentation',
        body: 'Move on with the arrow keys, and choose End presentation when you are done.',
      },
    ],
  },
  faq: [
    {
      question: 'Do I need an account to present?',
      answer:
        'No. You can make slides and present them on your own screen without one. You need a free account for other people to join.',
    },
    {
      question: 'Are presentations part of the free plan?',
      answer: 'Yes. Slides, animations, notes and presenting together are part of every plan.',
    },
    {
      question: 'Can other people see my speaker notes?',
      answer:
        'People who join your presentation see only the slide. The notes are saved on the board, so anyone who can open the board can read them in the Slides panel.',
    },
    {
      question: 'What do I use for a slide?',
      answer:
        'Anything on the board: drawings, diagrams, sticky notes, mind maps, pictures and text. If it is inside a frame, it is on the slide.',
    },
    {
      question: 'Can the people watching turn the page?',
      answer:
        'No. The presenter turns the pages for everyone. A person who wants to look around can leave, and join again when they are ready.',
    },
    {
      question: 'Can I edit a slide after I have made it?',
      answer:
        'Yes. A slide is a view of the board, not a copy. Change the board and the slide is already up to date.',
    },
  ],
  related: [
    {
      icon: Users,
      name: 'Live collaboration',
      body: 'See who is here and follow them around the board.',
      href: '/features/live-collaboration',
    },
    {
      icon: Network,
      name: 'Mind maps',
      body: 'Plan the talk before you make the slides.',
      href: '/features/mind-maps',
    },
    {
      icon: Pencil,
      name: 'Pencil support',
      body: 'Write and draw on your board by hand.',
      href: '/features/pencil',
    },
  ],
};
