import {
  BookOpen,
  ClipboardCopy,
  GitBranch,
  Gauge,
  ListChecks,
  ListOrdered,
  Scissors,
  TextCursorInput,
  Users,
} from 'lucide-react';
import { PLAN_ALLOWANCES } from '@canvasflow/types';
import type { FeaturePageContent } from '@/components/marketing/features/feature-page';

const IMAGES = '/assets/features/load-test';
const { free, pro } = PLAN_ALLOWANCES;

export const LOAD_TEST: FeaturePageContent = {
  slug: 'load-test',
  name: 'Load test',
  seo: {
    title: 'Load Test Your Architecture Diagram | CanvasFlow',
    description:
      'Press play on a system diagram and watch traffic move through it. Send a traffic spike, make a service fail, and see what breaks first, before you build it.',
  },
  headline: 'See what breaks before you build it',
  intro:
    'Draw your system, press play, and send traffic through it. CanvasFlow simulates every box and shows you which one runs out of room first.',
  image: {
    base: `${IMAGES}/overview`,
    alt: 'A shop’s system diagram under a traffic spike, with the load balancer and the shop API marked red and only a quarter of requests answered',
    width: 1600,
    height: 900,
  },
  blocks: [
    {
      title: 'Your diagram, running',
      body: 'Press play and requests travel along the arrows. Turn on Load test and each box shows how many it handles and how long it takes. Green is coping, amber is busy, red is overloaded.',
      image: {
        base: `${IMAGES}/watch`,
        alt: 'Requests moving between a load balancer, an API, a cache, a queue and a database, each with its own rate and response time',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Send a traffic spike',
      body: 'One button sends five times the traffic for ten seconds. Results tells you roughly how much traffic the design can take, which box gives in first, and what the last minute looked like.',
      image: {
        base: `${IMAGES}/spike`,
        alt: 'The results panel saying the design breaks at about 4.1 times its traffic, and that the shop API runs out of room first',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Ask what happens if it fails',
      body: 'Click a box to turn it off, slow it down, or make some of its requests fail. You can also change its real numbers, like how many copies run and when it gives up waiting.',
      image: {
        base: `${IMAGES}/what-if`,
        alt: 'The panel for an outside payment service, made ten times slower, while the board shows fewer requests being answered',
        width: 1600,
        height: 1000,
      },
    },
    {
      title: 'Save the bad days and run them again',
      body: 'Save a scenario with its traffic and its failures. After you change the design, run it again and see whether it did better or worse than last time.',
      image: {
        base: `${IMAGES}/scenarios`,
        alt: 'Three saved scenarios, a normal evening, a festival sale and slow payments, each with its last result',
        width: 1600,
        height: 1000,
      },
    },
  ],
  details: {
    heading: 'Built for thinking a design through',
    items: [
      {
        icon: Gauge,
        title: 'Knows what a box is',
        body: 'Name a box Redis or Postgres and it behaves like a cache or a database.',
      },
      {
        icon: ListChecks,
        title: 'Points out weak spots',
        body: 'Checks warn about a single copy, a short timeout or a queue nobody reads.',
      },
      {
        icon: Scissors,
        title: 'Break any arrow',
        body: 'Click an arrow to cut it and watch what stops. Click again to repair it.',
      },
      {
        icon: GitBranch,
        title: 'Follow each answer',
        body: 'Click a diamond to pick which way the flow goes.',
      },
      {
        icon: ListOrdered,
        title: 'One step at a time',
        body: 'Read the flow as a list, or slow it to half speed to explain it.',
      },
      {
        icon: ClipboardCopy,
        title: 'Copy the results',
        body: 'Paste them as text into a design doc or a review.',
      },
    ],
  },
  steps: {
    heading: 'Run your first load test',
    items: [
      { title: 'Draw the system', body: 'Add boxes and join them with arrows. No account needed.' },
      { title: 'Press play', body: 'Then choose Load test to see the numbers on every box.' },
      { title: 'Push it', body: 'Raise the traffic, send a spike, or make something fail.' },
      { title: 'Fix and rerun', body: 'Change the design and run the same scenario again.' },
    ],
  },
  faq: [
    {
      question: 'Does this send real traffic to my servers?',
      answer:
        'No. It is a simulation of the diagram on your board. Nothing is sent to your servers, so you can use it before any of them exist.',
    },
    {
      question: 'How accurate are the numbers?',
      answer:
        'They are as good as the numbers you give it. Each box starts with modest typical settings, and you can replace them with your own. Use it to compare designs and find weak spots, then test the real system before launch.',
    },
    {
      question: 'Do I need an account?',
      answer:
        'Not to run a load test. You need a free account to share the board with other people or to have the results explained by AI.',
    },
    {
      question: 'Can AI tell me what to fix?',
      answer: `Yes. Explain with AI reads the results and suggests changes. Each suggestion is tried in the simulation before you see whether it helps. It uses one of your AI diagrams for the month: ${free.diagramsPerMonth} on Free and ${pro.diagramsPerMonth} on Pro.`,
    },
    {
      question: 'Will making a box fail change the board for my team?',
      answer:
        'No. Failures and extra traffic are only on your screen. Saved scenarios and the settings of a box are kept on the board for everyone.',
    },
    {
      question: 'Can I try it on a diagram I already have?',
      answer:
        'Yes. Any shapes joined by arrows can be played, including a diagram made with AI or brought in from another file.',
    },
  ],
  related: [
    {
      icon: TextCursorInput,
      name: 'AI diagrams',
      body: 'Describe a system in plain words and get a diagram to test.',
      href: '/features/ai-diagrams',
    },
    {
      icon: BookOpen,
      name: 'Guide: find the bottleneck',
      body: 'One design load tested step by step, with the numbers from every run.',
      href: '/guides/system-design-bottleneck',
    },
    {
      icon: Users,
      name: 'Live collaboration',
      body: 'Work out the design together on one board.',
      href: '/features/live-collaboration',
    },
  ],
};
