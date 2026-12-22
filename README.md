# CanvasFlow

[![CI](https://github.com/Moxsahil/canvasflow/actions/workflows/ci.yml/badge.svg)](https://github.com/Moxsahil/canvasflow/actions/workflows/ci.yml)

A collaborative whiteboard. Sketch diagrams, mind maps and notes on an infinite
canvas, turn a description into a diagram with AI, and edit the same board with
other people in real time, with live cursors and comments.

Live at [canvasflowapp.com](https://canvasflowapp.com). The editor is at
[app.canvasflowapp.com](https://app.canvasflowapp.com), and works without an
account.

## Features

- **Canvas**: rectangles, diamonds, ellipses, arrows, lines, freehand drawing,
  text, images, frames and sticky notes, drawn in a hand-sketched style. Text
  goes inside shapes, with a font picker and text colour. Arrows attach
  anywhere on a shape's outline, straight or as elbow connectors with routed,
  rounded bends and draggable segments. A bucket fill tool fills closed areas.
- **Shapes**: rotate, resize from any edge, flip, snap, reorder, lock, hide and
  add links to shapes, then copy a link that opens the board framed on them.
  Undo, an eraser and a laser pointer for presenting.
- **Mind maps**: grown from the keyboard and laid out automatically, with
  lists pasted in and copied out.
- **AI**: describe a diagram and get laid-out shapes, from a CanvasFlow AI panel
  that keeps chats and versions. It can also start a mind map or expand a topic.
  Use is counted against the plan.
- **Embeds**: videos, designs and documents play on the board, other pages
  become link cards, and a board can be embedded on another website.
- **Library**: save shapes to a personal library, place them on any board,
  browse packs in a catalogue, and import or export them.
- **Real-time collaboration**: boards sync through Yjs, so edits from everyone
  merge without conflicts, with live cursors and presence. Boards keep working
  offline and catch up when the connection returns.
- **Comments**: threads pinned to the board, with replies, emoji reactions and
  @mentions by username.
- **Sharing and workspaces**: workspaces with email invites, member roles and
  ownership hand-over; board members with owner, editor and viewer roles; a
  live share session with links; and guests who join by link without an
  account. Boards can be pinned, archived and renamed in place.
- **Without an account**: draw at the editor's own address. The board stays in
  the browser until you sign up.
- **Export**: PNG or SVG, copy as PNG, SVG, text, Mermaid or JSON, save or
  open `.canvasflow` board files, and download every board you own as a zip.
- **Editor**: a command palette, search across the board, a context menu, a
  docked or floating style panel, canvas stats, focus and view-only modes,
  light and dark themes with an accent colour, and ten languages.
- **Phones, tablets and pens**: a phone layout with bottom sheets; a pen mode
  that ignores a resting hand, fingers to pan and pinch-zoom, two- and
  three-finger taps to undo and redo, and hold to open the menu.
- **Notifications**: emails for mentions, people joining and access changes,
  and a weekly digest of what others changed on your boards.
- **Plans**: Free, Pro and Team, billed through Polar.
- **Accounts and privacy**: email and password, Google or GitHub, usernames,
  email verification, password recovery by email link, and sessions that can be
  ended everywhere at once. Data & Privacy shows storage used, exports
  everything, and holds the opt-in usage analytics switch. Deleting an account
  has a 7-day grace period.

## How it fits together

```mermaid
flowchart LR
    B["Browser"] --> WEB["apps/web<br/>Next.js · canvasflowapp.com"]
    B --> ED["apps/editor<br/>Vite + React · app.canvasflowapp.com"]
    WEB --> GW
    ED --> GW["services/api-gateway<br/>NestJS · api.canvasflowapp.com"]
    ED -- "WebSocket (Yjs)" --> SY["services/sync-server<br/>Hocuspocus"]
    WEB -- "internal calls" --> SY
    GW --> PG[("Postgres<br/>Neon")]
    WEB --> PG
    SY --> PG
    GW --> R2[("Cloudflare R2<br/>images")]
    GW --> RS["Resend<br/>email"]
    GW --> AI["Anthropic<br/>AI diagrams"]
    GW --> PO["Polar<br/>billing"]
```

| Part                     | What it does                                                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`               | Website, pricing and upgrade pages, legal pages, sign-in and sign-up, password recovery, invites, and the remaining workspace and board APIs. |
| `apps/editor`            | The canvas application. Runs on its own origin and holds only short-lived, board-scoped tokens.                                               |
| `services/api-gateway`   | Authentication, boards, workspaces, images, notifications and emails, AI diagrams, link previews, embeds and billing.                         |
| `services/sync-server`   | Real-time document sync and persistence over WebSocket, with live permission checks. Redis is optional, for running more than one instance.   |
| `packages/canvas-engine` | Rendering, geometry, hit-testing, arrow routing and the board document model. No React, no DOM coupling.                                      |
| `packages/db`            | Drizzle schema, migrations, shared data access, and maintenance scripts.                                                                      |
| `packages/ui`            | Shared design system components.                                                                                                              |
| `packages/types`         | Shared TypeScript types, including the plan limits and prices.                                                                                |
| `packages/config`        | Shared ESLint, TypeScript and Prettier configuration.                                                                                         |
| `apps/e2e`               | Playwright end-to-end tests.                                                                                                                  |
| `infra/scaling`          | A local lab for running the sync server as several instances behind a load balancer.                                                          |

**Stack:** TypeScript throughout · Next.js 15 · React 18 · Vite · NestJS 10 ·
Hocuspocus and Yjs · Drizzle ORM · PostgreSQL · Tailwind CSS 4 · Turborepo and
pnpm workspaces · Vitest and Playwright.

## Getting started

### Prerequisites

- **Node.js 22** (the web app and editor require 22.x)
- **pnpm 11**: `corepack enable` picks up the version pinned in `package.json`
- A **PostgreSQL** database. A free [Neon](https://neon.tech) project works.

### 1. Install

```bash
pnpm install
```

### 2. Configure

Each app and service reads its own `.env`. Copy every example and fill in the
blanks:

```bash
cp .env.example .env
cp apps/web/.env.example apps/web/.env
cp apps/editor/.env.example apps/editor/.env
cp services/api-gateway/.env.example services/api-gateway/.env
cp services/sync-server/.env.example services/sync-server/.env
```

- Put the **same `DATABASE_URL`** in the root, web, gateway and sync-server
  files.
- Put the **same `AUTH_SECRET`** (at least 32 characters) in the web, gateway
  and sync-server files. Generate one with `openssl rand -base64 32`.
- Everything else has a working local default. Email, Google/GitHub sign-in,
  image uploads, AI diagrams, billing and usage analytics are optional locally;
  each example explains what it needs.

### 3. Create the database tables

```bash
pnpm --filter @canvasflow/db db:migrate
```

### 4. Build the shared packages once, then run everything

```bash
pnpm build
pnpm dev
```

| Service     | Local address                    |
| ----------- | -------------------------------- |
| Web app     | http://localhost:3000            |
| API gateway | http://localhost:3001            |
| Editor      | http://localhost:3002            |
| Sync server | ws://localhost:4000 (HTTP :4001) |

Open http://localhost:3000, sign up, and you land on your first board.

## Development

```bash
pnpm verify          # typecheck + lint + build, what CI checks
pnpm test            # unit tests (Vitest)
pnpm format          # Prettier; CI runs `pnpm format:check`
```

Run one package with a filter, for example `pnpm --filter @canvasflow/api-gateway dev`.

### Database

```bash
pnpm --filter @canvasflow/db db:generate   # a migration from schema changes
pnpm --filter @canvasflow/db db:migrate    # apply migrations
pnpm --filter @canvasflow/db db:studio     # browse the data
```

Scheduled jobs in `.github/workflows`:

- `prune-verification-tokens.yml` removes expired and spent rows (verification
  links, reset links, sign-in failures) every night.
- `purge-deleted-accounts.yml` erases accounts whose 7-day grace period is over,
  every night.
- `weekly-digest.yml` sends the weekly digest email on Mondays.

### End-to-end checks

These run against the local servers and the database in your `.env`, and clean
up after themselves.

```bash
# Sign-in, session rotation and rate limits
pnpm --filter @canvasflow/api-gateway verify:auth

# Forgot and reset password, sessions and limits
# (uses the forgot route's whole per-IP budget: once per ten minutes)
pnpm --filter @canvasflow/api-gateway verify:password-reset

# Browser tests. The main suite signs in with an existing account:
E2E_EMAIL=you@example.com E2E_PASSWORD=your-password pnpm --filter @canvasflow/e2e test:e2e
# Password recovery makes its own throwaway account:
pnpm --filter @canvasflow/e2e test:e2e --project=recovery
```

### Scaling lab

`infra/scaling/docker-compose.yml` runs the sync server the way a second
replica would: Postgres, Redis, two sync-server instances built from
`services/sync-server/Dockerfile` (1 CPU and 1 GB each) and an nginx load
balancer. All of it stays on this machine: ports are bound to `127.0.0.1`,
the secrets are fake, and Postgres keeps its data in memory.

| Service     | Address               | Notes                                            |
| ----------- | --------------------- | ------------------------------------------------ |
| `lb`        | `ws://127.0.0.1:4200` | nginx, round-robin, no sticky sessions           |
| `sync-1`    | `ws://127.0.0.1:4201` | `REDIS_URL` set                                  |
| `sync-2`    | `ws://127.0.0.1:4202` | `REDIS_URL` set                                  |
| `sync-solo` | `ws://127.0.0.1:4203` | profile `solo`: no Redis, the production default |
| `postgres`  | `127.0.0.1:55432`     | `postgres` / `postgres`, database `canvasflow`   |
| `redis`     | `127.0.0.1:56379`     |                                                  |

```bash
C="docker compose -f infra/scaling/docker-compose.yml"

# Build and start Postgres, Redis, both instances and the balancer,
# then apply the migrations and seed a user and boards
$C up -d --build --wait
node scripts/metrics/scaling/seed.mjs --spare-boards=300

# Two clients on different instances: do they sync, and how fast?
$C --profile load run --rm loadgen cross-instance.mjs --samples=200 --runs=3

# Reopening a board before its last edit is saved must not split the room
$C --profile load run --rm loadgen redis-unload-race.mjs --tries=5

# Raise the number of clients on one board until a level is not stable:
# solo = one instance without Redis, lb1 / lb2 = one / two instances behind nginx
node scripts/metrics/scaling/sweep.mjs --mode=solo --levels=500,1000,2000,5000 --runs=2
node scripts/metrics/scaling/sweep.mjs --mode=lb2 --levels=500,1000,2000,5000 --runs=2

# Stop everything and throw the data away
$C --profile solo down -v
```

The load clients run inside the compose network (the `loadgen` service
reuses the sync-server image), so the traffic never crosses Docker's port
forwarding. Results are written to `scripts/metrics/scaling/results/`.

## Deployment

| Part                     | Hosted on                                          |
| ------------------------ | -------------------------------------------------- |
| Web app and editor       | Vercel, deployed on merge to `main`                |
| API gateway, sync server | Fly.io (Singapore), deployed by hand               |
| Database                 | Neon Postgres                                      |
| DNS, edge proxy, images  | Cloudflare (proxy, rate limits, R2)                |
| Email                    | Resend                                             |
| AI diagrams              | Anthropic                                          |
| Payments                 | Polar                                              |
| Analytics                | Vercel (website), PostHog EU (opt-in editor usage) |

Database migrations run by hand before a gateway deploy, and the gateway is
deployed before merging any change the web app or editor depends on. The Fly
configurations are `fly.api-gateway.toml` and `fly.sync-server.toml`.

## Security

- The gateway only accepts traffic through Cloudflare, so rate limits cannot be
  skipped by calling it directly.
- Sessions are revocable server-side records. Signing out, signing out
  everywhere or resetting a password ends a session on its very next request,
  including open editors.
- Sign-in and password recovery never reveal whether an address has an account.
- Session, verification and reset tokens are stored only as SHA-256 digests.

More in [docs/auth-architecture.md](docs/auth-architecture.md) and
[docs/edge-protection.md](docs/edge-protection.md).

## Documentation

- [docs/auth-architecture.md](docs/auth-architecture.md): how sign-in,
  sessions, verification and password recovery work
- [docs/edge-protection.md](docs/edge-protection.md): Cloudflare, the origin
  lock and every rate limit
- [docs/signin-migration-inventory.md](docs/signin-migration-inventory.md): the
  record of moving sign-in into the gateway
- [docs/account-deletion.md](docs/account-deletion.md): how deleting an account
  works, and how support restores one inside its 7 days

## License

UNLICENSED. Proprietary; all rights reserved.
