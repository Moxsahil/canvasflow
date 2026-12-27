/** Every guide, newest first. The footer, the sitemap and /llms.txt read this. */
export const GUIDES = [
  {
    slug: 'text-to-flowchart',
    /** Short, for a list of links. */
    name: 'Turn text into a flowchart',
    title: 'How to Turn Text Into a Flowchart You Can Edit',
    description:
      'We had AI draw one refund process from five descriptions, ten times each. Numbered steps didn’t help. See which wording got every rule right, and why.',
    /** When it went up, and when its words or numbers last changed. */
    published: '2026-12-27',
    updated: '2026-12-27',
  },
  {
    slug: 'system-design-bottleneck',
    name: 'Find a design’s bottleneck',
    title: 'How to Find the Bottleneck in a System Design',
    description:
      'We load tested one ticket shop design before building it. Tripling the API changed nothing. See what did, step by step, with the numbers from every run.',
    published: '2026-12-26',
    updated: '2026-12-26',
  },
] as const;

export type Guide = (typeof GUIDES)[number];
