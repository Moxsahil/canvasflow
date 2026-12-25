import {
  FileImage,
  FolderOpen,
  Image,
  Link2,
  Moon,
  Presentation,
  SquareDashed,
  TextCursorInput,
} from 'lucide-react';
import type { FeaturePageContent } from '@/components/marketing/features/feature-page';

const IMAGES = '/assets/features/export-and-embeds';

export const EXPORT_AND_EMBEDS: FeaturePageContent = {
  slug: 'export-and-embeds',
  name: 'Export and embeds',
  seo: {
    title: 'Export and Embed Your Whiteboard | CanvasFlow',
    description:
      'Save a board as PNG or SVG, copy it as text or Mermaid, put a live board on your website, and bring maps, videos and documents in.',
  },
  headline: 'Take your board anywhere',
  intro:
    'Save it as a picture, paste it into a document, or put the live board on your website. It works the other way too: bring a map or a video onto the board.',
  image: {
    base: `${IMAGES}/overview`,
    alt: 'The Export as an image window with a preview of a sign-up flow and choices for size, background and dark mode',
    width: 1600,
    height: 900,
  },
  blocks: [
    {
      title: 'Copy it as what you need',
      body: 'Select a few shapes, or nothing for the whole board. Copy them as a picture for a chat, as text for a document, or as Mermaid for your code.',
      keys: [{ key: 'Shift Alt C', does: 'Copy as PNG' }],
      image: {
        base: `${IMAGES}/copy-as`,
        alt: 'The Copy as menu open over a flow, with PNG, SVG, Text, Mermaid and JSON',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Bring the web onto the board',
      body: 'Paste a link and the page appears on the board, live. Move a map, play a video or scroll a document without leaving. It works with 17 sites, such as YouTube, Figma, Google Docs and Google Maps.',
      keys: [{ key: 'W', does: 'Add an embed' }],
      image: {
        base: `${IMAGES}/live-page`,
        alt: 'A lunch plan on a board beside a live map of a market',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Put a board on your website',
      body: 'Turn on embedding, copy the code and paste it into your page. Visitors can look around the board but cannot change it, and your comments stay private.',
      image: {
        base: `${IMAGES}/website`,
        alt: 'The Share window with Embed on a website turned on and the code ready to copy',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Your work is yours to keep',
      body: 'Download every board you own in one file, with the pictures and your library. Do it whenever you like.',
      image: {
        base: `${IMAGES}/everything`,
        alt: 'Data and Privacy settings with the button to export all boards',
        width: 1600,
        height: 1000,
      },
    },
  ],
  details: {
    heading: 'More ways in and out',
    items: [
      {
        icon: Image,
        title: 'PNG or SVG',
        body: 'Up to three times the size, with or without the background.',
      },
      {
        icon: Moon,
        title: 'Light or dark',
        body: 'Export in either look, whichever one you draw in.',
      },
      {
        icon: FileImage,
        title: 'A picture you can edit',
        body: 'Keep the board inside the image, and open the image later to carry on.',
      },
      {
        icon: FolderOpen,
        title: 'Save to a file',
        body: 'Keep a board on your own computer and open it again.',
      },
      {
        icon: Link2,
        title: 'Link cards',
        body: 'Paste any other link and it becomes a tidy card.',
      },
      { icon: SquareDashed, title: 'Just one part', body: 'Export only the shapes you selected.' },
    ],
  },
  steps: {
    heading: 'Export your first board',
    items: [
      { title: 'Open a board', body: 'You can draw and export without an account.' },
      { title: 'Select a part', body: 'Or select nothing, to take the whole board.' },
      { title: 'Open Export image', body: 'Press Ctrl Shift E, or Command Shift E on a Mac.' },
      { title: 'Save or copy', body: 'Pick PNG or SVG and a size, then save it or paste it.' },
    ],
  },
  faq: [
    {
      question: 'Do I need an account to export?',
      answer:
        'No. You can draw a board and save it as an image without signing in. Putting a board on your website needs an account.',
    },
    {
      question: 'Is there a watermark on my images?',
      answer:
        'No. Exported images have nothing added to them. A board embedded on a website shows a small CanvasFlow badge on the Free plan, and none on Pro and Team.',
    },
    {
      question: 'Does an embedded board stay up to date?',
      answer: 'Yes. It shows the board itself, not a picture of it.',
    },
    {
      question: 'How do I take an embedded board down?',
      answer:
        'Turn embedding off in the Share window. The board disappears from every site it was added to.',
    },
    {
      question: 'Can I open files from other whiteboards?',
      answer: 'You can open CanvasFlow files and Excalidraw drawings.',
    },
    {
      question: 'Do hidden shapes show in an export?',
      answer: 'No. Shapes you hide are left out.',
    },
  ],
  related: [
    {
      icon: Presentation,
      name: 'Presentations',
      body: 'Show the board as slides instead.',
      href: '/features/presentations',
    },
    {
      icon: Link2,
      name: 'Sharing and workspaces',
      body: 'Let people in to work on it with you.',
      href: '/features/sharing-and-workspaces',
    },
    {
      icon: TextCursorInput,
      name: 'AI diagrams',
      body: 'Describe a diagram, then export it.',
      href: '/features/ai-diagrams',
    },
  ],
};
