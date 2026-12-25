import {
  Eraser,
  Presentation,
  Redo2,
  Smartphone,
  StickyNote,
  Timer,
  Undo2,
  Users,
  ZoomIn,
} from 'lucide-react';
import type { FeaturePageContent } from '@/components/marketing/features/feature-page';

const IMAGES = '/assets/features/pencil';

export const PENCIL: FeaturePageContent = {
  slug: 'pencil',
  name: 'Pencil support',
  seo: {
    title: 'Whiteboard for Apple Pencil and iPad | CanvasFlow',
    description:
      'Write and draw on your whiteboard with Apple Pencil. Rest your hand on the screen, move with two fingers, and turn rough sketches into clean shapes.',
  },
  headline: 'Write on it like paper',
  intro:
    'Pick up your Apple Pencil and start. CanvasFlow knows the pen from your hand, so you can rest your palm on the screen and write.',
  image: {
    base: `${IMAGES}/overview`,
    alt: 'Handwritten notes about a bridge project, with a drawing of the bridge, coloured labels and arrows',
    width: 1600,
    height: 900,
  },
  blocks: [
    {
      title: 'The pen writes, your hand rests',
      body: 'Touch the screen with a pen and pen mode turns on by itself. From then on only the pen draws. Use two fingers to move or zoom, and tap Exit pen mode when you want to draw with a finger.',
      image: {
        base: `${IMAGES}/pen-mode`,
        alt: 'A handwritten board with the Exit pen mode button showing in the corner',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Rough sketch in, clean shape out',
      body: 'Choose Sketch to shape and draw a wobbly box. It turns into a real rectangle as you draw. It works for ellipses, diamonds, lines and arrows too, and you can type inside the shapes.',
      image: {
        base: `${IMAGES}/sketch-to-shape`,
        alt: 'The same three shapes drawn twice: rough pencil lines above, and clean shapes below',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Mark up what is already there',
      body: 'Circle a step, cross one out, write in the margin. Your ink sits on the same board as the diagrams, sticky notes and pictures.',
      image: {
        base: `${IMAGES}/mark-up`,
        alt: 'A sign-up diagram with one step circled in red and “cut this one?” written by hand below it',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Ink you can change later',
      body: 'Every stroke stays a shape. Select your writing to move it, make it bigger, or give it another colour or weight, long after you wrote it.',
      image: {
        base: `${IMAGES}/ink-style`,
        alt: 'The panel for a pen stroke, with its colour, weight, pressure look and opacity',
        width: 1600,
        height: 1000,
      },
    },
  ],
  details: {
    heading: 'Feels right in the hand',
    items: [
      {
        icon: Undo2,
        title: 'Undo with two fingers',
        body: 'Tap with two fingers and the last stroke is gone.',
      },
      { icon: Redo2, title: 'Redo with three', body: 'Tap with three fingers to bring it back.' },
      {
        icon: ZoomIn,
        title: 'Pinch to zoom',
        body: 'Get close for small writing, then step back.',
      },
      {
        icon: Timer,
        title: 'Hold for the menu',
        body: 'With the select tool, hold the pen still to open the menu.',
      },
      { icon: Eraser, title: 'Flip to erase', body: 'If your pen has an eraser end, it erases.' },
      {
        icon: Smartphone,
        title: 'Nothing to install',
        body: 'Open your board in the browser on your tablet.',
      },
    ],
  },
  steps: {
    heading: 'Start writing',
    items: [
      {
        title: 'Open CanvasFlow',
        body: 'Use the browser on your iPad. You do not need an account.',
      },
      { title: 'Choose the pencil', body: 'It is in the bar at the bottom of the board.' },
      { title: 'Write', body: 'Pen mode turns on with your first stroke.' },
      { title: 'Move with two fingers', body: 'Drag to move around and pinch to zoom.' },
    ],
  },
  faq: [
    {
      question: 'Which pens work?',
      answer:
        'Apple Pencil on iPad is what we test with. Other pens that your tablet’s browser reports as a pen should work the same way.',
    },
    {
      question: 'Can I draw with my finger?',
      answer:
        'Yes. Before you use a pen, a finger draws. In pen mode a single finger does nothing, so tap Exit pen mode to draw with your finger again.',
    },
    {
      question: 'Is there an app to install?',
      answer: 'No. CanvasFlow runs in the browser on your tablet, phone and computer.',
    },
    {
      question: 'Does it turn my handwriting into text?',
      answer:
        'No. Your handwriting stays as you wrote it. Sketch to shape turns rough boxes, ellipses, diamonds, lines and arrows into clean ones.',
    },
    {
      question: 'Can other people see me write?',
      answer:
        'Yes. Share the board from a free account and your strokes show up on their screens too.',
    },
    {
      question: 'Is it free?',
      answer: 'Yes. Writing and drawing by hand is part of every plan.',
    },
  ],
  related: [
    {
      icon: StickyNote,
      name: 'Sticky notes',
      body: 'Add typed notes beside your handwriting.',
      href: '/features/sticky-notes',
    },
    {
      icon: Presentation,
      name: 'Presentations',
      body: 'Turn a handwritten board into slides.',
      href: '/features/presentations',
    },
    {
      icon: Users,
      name: 'Live collaboration',
      body: 'Draw on the same board as your team.',
      href: '/features/live-collaboration',
    },
  ],
};
