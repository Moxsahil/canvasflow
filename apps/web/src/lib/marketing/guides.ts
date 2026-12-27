/** Every guide, newest first. The footer, the sitemap and /llms.txt read this. */
export const GUIDES = [
  {
    slug: 'system-design-bottleneck',
    /** Short, for a list of links. */
    name: 'Find a design’s bottleneck',
    title: 'How to Find the Bottleneck in a System Design',
    description:
      'We load tested one ticket shop design before building it. Tripling the API changed nothing. See what did, step by step, with the numbers from every run.',
    /** When it went up, and when its words or numbers last changed. */
    published: '2026-12-26',
    updated: '2026-12-26',
  },
] as const;

export type Guide = (typeof GUIDES)[number];
