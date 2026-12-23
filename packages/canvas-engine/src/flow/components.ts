import { shapeTextOf } from '../shapes/shape-text.js';
import type { Shape } from '../shapes/shape.js';

/**
 * What each box on the board stands for in a simulated system, and how it
 * behaves under load.
 *
 * A box is one kind of component: where traffic comes from, a gateway in
 * front, a service doing the work, a cache, a queue, a database, or someone
 * else's service the system calls out to. Each kind starts with settings a
 * real one of its kind would roughly have, which anyone can change for their
 * own box.
 */

export const COMPONENT_KINDS = [
  'client',
  'gateway',
  'service',
  'cache',
  'queue',
  'database',
  'external',
] as const;

export type ComponentKind = (typeof COMPONENT_KINDS)[number];

/** How one component behaves. Rates are requests per second, times milliseconds. */
export interface ComponentSettings {
  /** Requests sent in per second, by a component traffic starts at. */
  readonly rate: number;
  /** Requests one copy can handle per second. */
  readonly capacity: number;
  /** How long one copy takes over a request when nothing is waiting. */
  readonly latencyMs: number;
  /** How many copies run side by side. */
  readonly replicas: number;
  /** How long it waits on what it calls before giving up on it. */
  readonly timeoutMs: number;
  /** How many more times it tries a call that failed or gave up. */
  readonly retries: number;
  /** For a cache, the share of requests it answers itself, 0–1. */
  readonly hitRate: number;
  /** Requests it can hold waiting before it turns more away. */
  readonly queueLimit: number;
  /** The share of requests it fails of its own accord, 0–1. */
  readonly errorRate: number;
}

/** Each kind's settings to begin with: what a modest real one of its kind manages. */
export const COMPONENT_DEFAULTS: Readonly<Record<ComponentKind, ComponentSettings>> = {
  client: {
    rate: 100,
    capacity: Infinity,
    latencyMs: 0,
    replicas: 1,
    timeoutMs: 5000,
    retries: 1,
    hitRate: 0,
    queueLimit: 0,
    errorRate: 0,
  },
  gateway: {
    rate: 0,
    capacity: 2000,
    latencyMs: 5,
    replicas: 1,
    timeoutMs: 3000,
    retries: 0,
    hitRate: 0,
    queueLimit: 500,
    errorRate: 0,
  },
  service: {
    rate: 0,
    capacity: 200,
    latencyMs: 50,
    replicas: 2,
    timeoutMs: 1000,
    retries: 1,
    hitRate: 0,
    queueLimit: 200,
    errorRate: 0,
  },
  cache: {
    rate: 0,
    capacity: 5000,
    latencyMs: 2,
    replicas: 1,
    timeoutMs: 500,
    retries: 0,
    hitRate: 0.8,
    queueLimit: 500,
    errorRate: 0,
  },
  queue: {
    rate: 0,
    capacity: 1000,
    latencyMs: 5,
    replicas: 1,
    timeoutMs: 1000,
    retries: 0,
    hitRate: 0,
    queueLimit: 100_000,
    errorRate: 0,
  },
  database: {
    rate: 0,
    capacity: 300,
    latencyMs: 20,
    replicas: 1,
    timeoutMs: 1000,
    retries: 0,
    hitRate: 0,
    queueLimit: 100,
    errorRate: 0,
  },
  external: {
    rate: 0,
    capacity: 500,
    latencyMs: 200,
    replicas: 1,
    timeoutMs: 2000,
    retries: 0,
    hitRate: 0,
    queueLimit: 100,
    errorRate: 0.01,
  },
};

/**
 * Words that say what a box is, kind by kind, checked in this order: the
 * first kind with a word among a box's words is the kind. Whole words, any
 * case. A box whose words name none of them is a service.
 */
const KIND_WORDS: ReadonlyArray<readonly [ComponentKind, readonly string[]]> = [
  [
    'client',
    ['user', 'users', 'client', 'clients', 'browser', 'mobile', 'customer', 'customers', 'visitor'],
  ],
  [
    'gateway',
    [
      'gateway',
      'load balancer',
      'balancer',
      'lb',
      'nginx',
      'proxy',
      'ingress',
      'envoy',
      'haproxy',
      'traefik',
    ],
  ],
  ['cache', ['cache', 'redis', 'memcached', 'memcache', 'cdn', 'varnish']],
  [
    'queue',
    [
      'queue',
      'kafka',
      'rabbitmq',
      'rabbit',
      'sqs',
      'pubsub',
      'pub/sub',
      'stream',
      'topic',
      'bus',
      'kinesis',
      'nats',
      'broker',
    ],
  ],
  [
    'database',
    [
      'db',
      'database',
      'postgres',
      'postgresql',
      'mysql',
      'mongo',
      'mongodb',
      'dynamo',
      'dynamodb',
      'sql',
      'cassandra',
      'sqlite',
      'elasticsearch',
      'datastore',
      'warehouse',
    ],
  ],
  [
    'external',
    [
      'external',
      'third party',
      'third-party',
      'stripe',
      'paypal',
      'twilio',
      'sendgrid',
      'payment',
      'payments',
      'email',
      'sms',
      'webhook',
    ],
  ],
];

/** The words a shape carries, whatever field it keeps them in; empty for none. */
export function shapeWords(shape: Shape): string {
  let words: unknown;
  switch (shape.kind) {
    case 'rectangle':
    case 'ellipse':
    case 'diamond':
    case 'geo':
      words = shapeTextOf(shape);
      break;
    case 'text':
    case 'note':
    case 'topic':
      words = shape.text;
      break;
    case 'frame':
      words = shape.name;
      break;
    case 'bookmark':
    case 'embed':
      words = shape.title;
      break;
    default:
      words = '';
  }
  // Read as a string only if it is one: a board's fields come from anywhere.
  return typeof words === 'string' ? words.replace(/\s+/g, ' ').trim() : '';
}

/** Whether `phrase` stands in `text` as whole words. */
function hasWords(text: string, phrase: string): boolean {
  let from = 0;
  for (;;) {
    const at = text.indexOf(phrase, from);
    if (at < 0) return false;
    const before = at === 0 ? '' : text[at - 1]!;
    const after = text[at + phrase.length] ?? '';
    if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) return true;
    from = at + 1;
  }
}

/**
 * What kind of component a box most likely is: from its words — "Postgres" is
 * a database, "Redis" a cache — then from its outline — a cylinder is drawn
 * for a database — and otherwise a service, or, where nothing leads into it,
 * where traffic comes from.
 */
export function guessComponentKind(
  shape: Shape | undefined,
  { isSource }: { readonly isSource: boolean },
): ComponentKind {
  const words = shape ? shapeWords(shape).toLowerCase() : '';
  for (const [kind, names] of KIND_WORDS) {
    if (names.some((name) => hasWords(words, name))) return kind;
  }
  if (shape?.kind === 'geo' && shape.geo === 'cylinder') return 'database';
  return isSource ? 'client' : 'service';
}

/**
 * Settings anyone has given a box, by its id: the kind it is, when not what
 * its words suggest, and whichever of its kind's settings they changed.
 */
export type ComponentOverrides = ReadonlyMap<
  string,
  { readonly kind?: ComponentKind } & Partial<ComponentSettings>
>;

/** A setting read from storage or another client, kept only if it is a number that makes sense. */
function sensible(value: unknown, fallback: number, max = Infinity): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.min(value, max)
    : fallback;
}

/** A box's kind and settings: its kind's defaults, with whatever was changed for it. */
export function resolveComponent(
  shape: Shape | undefined,
  overrides: ComponentOverrides,
  { isSource }: { readonly isSource: boolean },
): { readonly kind: ComponentKind; readonly settings: ComponentSettings } {
  const own = shape ? overrides.get(shape.id) : undefined;
  const kind =
    own?.kind && (COMPONENT_KINDS as readonly string[]).includes(own.kind)
      ? own.kind
      : guessComponentKind(shape, { isSource });
  const base = COMPONENT_DEFAULTS[kind];
  if (!own) return { kind, settings: base };
  return {
    kind,
    settings: {
      rate: sensible(own.rate, base.rate),
      capacity: sensible(own.capacity, base.capacity),
      latencyMs: sensible(own.latencyMs, base.latencyMs),
      replicas: Math.round(sensible(own.replicas, base.replicas)),
      timeoutMs: sensible(own.timeoutMs, base.timeoutMs),
      retries: Math.round(sensible(own.retries, base.retries, 10)),
      hitRate: sensible(own.hitRate, base.hitRate, 1),
      queueLimit: sensible(own.queueLimit, base.queueLimit),
      errorRate: sensible(own.errorRate, base.errorRate, 1),
    },
  };
}
