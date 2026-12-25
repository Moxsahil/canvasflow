import {
  Gauge,
  Link2,
  Magnet,
  PenTool,
  Pencil,
  RotateCw,
  TextCursorInput,
  Type,
  Upload,
} from 'lucide-react';
import type { FeaturePageContent } from '@/components/marketing/features/feature-page';

const IMAGES = '/assets/features/shapes-and-library';

export const SHAPES_AND_LIBRARY: FeaturePageContent = {
  slug: 'shapes-and-library',
  name: 'Shapes and library',
  seo: {
    title: 'Shapes, Smart Arrows and a Library | CanvasFlow',
    description:
      'Draw with 24 hand-drawn shapes, arrows that stay attached and find their own way, one-click colour, and a library to reuse what you make.',
  },
  headline: 'Every shape, ready when you are',
  intro:
    'Boxes, clouds, databases and speech bubbles, all with the same hand-drawn look. Join them with arrows that stay attached, and save what you will need again.',
  image: {
    base: `${IMAGES}/overview`,
    alt: 'A drawing of how an online order gets home, made from ovals, a diamond, a cylinder, a cloud and a speech bubble',
    width: 1600,
    height: 900,
  },
  blocks: [
    {
      title: '24 shapes, one keystroke away',
      body: 'Press G and pick one. Type inside it and the shape grows to fit your words. Picked the wrong one? Change it to another, and the words and arrows stay.',
      keys: [
        { key: 'G', does: 'Open the shapes' },
        { key: 'R', does: 'Rectangle' },
      ],
      image: {
        base: `${IMAGES}/picker`,
        alt: 'The shape picker open above the toolbar, with the cylinder chosen',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Arrows that find their own way',
      body: 'Attach an arrow to a shape and it follows when the shape moves. Draw it straight, curved, or with square corners that go around whatever is in between.',
      keys: [{ key: 'A', does: 'Arrow' }],
      image: {
        base: `${IMAGES}/arrows`,
        alt: 'A restaurant service drawn with arrows that turn square corners between the boxes',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Colour any space with one click',
      body: 'Take the bucket and click inside any closed outline, even where shapes overlap. Press B again for the next colour.',
      keys: [
        { key: 'B', does: 'Bucket fill' },
        { key: 'Alt', does: 'Pick a colour from the board' },
      ],
      image: {
        base: `${IMAGES}/fill`,
        alt: 'Three overlapping circles, Cheap, Fast and Good, with each area filled in its own colour',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Save it once, use it everywhere',
      body: 'Add anything you draw to your library, then drag it onto any board. Start from the flowchart, wireframe and notes packs, or browse more than 200 free libraries other people have shared.',
      image: {
        base: `${IMAGES}/library`,
        alt: 'The library open beside a board, showing the flowchart pack',
        width: 1600,
        height: 1000,
      },
    },
  ],
  details: {
    heading: 'Drawn the way you like',
    items: [
      {
        icon: Pencil,
        title: 'Rough or neat',
        body: 'Go from a loose sketch to clean lines, shape by shape.',
      },
      { icon: RotateCw, title: 'Turn it', body: 'Rotate a shape by the handle above it.' },
      { icon: Type, title: 'Handwriting or type', body: 'Choose the font for each piece of text.' },
      {
        icon: Magnet,
        title: 'Line things up',
        body: 'Turn on snapping, and shapes line up as you move them.',
      },
      { icon: Link2, title: 'Add a link', body: 'Put a web address on any shape.' },
      {
        icon: Upload,
        title: 'Import and export',
        body: 'Bring library files in, and take your own with you.',
      },
    ],
  },
  steps: {
    heading: 'Draw your first diagram',
    items: [
      { title: 'Open a board', body: 'Start drawing right away, without an account.' },
      { title: 'Press G', body: 'Pick a shape, then drag it onto the board.' },
      { title: 'Type in it', body: 'Your words go inside, and the shape makes room.' },
      { title: 'Press A', body: 'Draw an arrow from one shape to the next.' },
    ],
  },
  faq: [
    {
      question: 'Are all the shapes free?',
      answer: 'Yes. Every shape, arrow and fill is part of every plan, and so is the library.',
    },
    {
      question: 'Do I need an account?',
      answer: 'Not to draw. You need a free account to keep a library of your own.',
    },
    {
      question: 'Can I draw my own shapes?',
      answer: 'Yes. Draw them with the pen, lines or other shapes, then save them to your library.',
    },
    {
      question: 'What happens to an arrow when I delete a shape?',
      answer: 'The arrow stays on the board, no longer attached at that end.',
    },
    {
      question: 'Can my team share a library?',
      answer:
        'Not yet. Your library belongs to you. You can export it as a file and send it to somebody.',
    },
    {
      question: 'Which library files can I import?',
      answer: 'CanvasFlow libraries and Excalidraw libraries.',
    },
  ],
  related: [
    {
      icon: TextCursorInput,
      name: 'AI diagrams',
      body: 'Describe it, and get the shapes drawn for you.',
      href: '/features/ai-diagrams',
    },
    {
      icon: Gauge,
      name: 'Load test',
      body: 'See what your diagram does under traffic.',
      href: '/features/load-test',
    },
    {
      icon: PenTool,
      name: 'Pencil support',
      body: 'Draw by hand on an iPad.',
      href: '/features/pencil',
    },
  ],
};
