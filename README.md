<div align="center">

<a href="https://canvasflowapp.com"><img src="apps/web/public/brand/logo-512.png" width="88" alt="CanvasFlow logo" /></a>

# CanvasFlow

**A real-time collaborative whiteboard with AI diagrams, load testing and presentations.**

Sketch on an infinite canvas, turn a description into a diagram, and edit the same board with other people live.

[**Open the editor**](https://app.canvasflowapp.com) · [Website](https://canvasflowapp.com) · [All features](https://canvasflowapp.com/features) · [How it works](https://canvasflowapp.com/how-it-works)

[![CI](https://github.com/Moxsahil/canvasflow/actions/workflows/ci.yml/badge.svg)](https://github.com/Moxsahil/canvasflow/actions/workflows/ci.yml)

<img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
<img src="https://img.shields.io/badge/Next.js_15-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 15" />
<img src="https://img.shields.io/badge/React_18-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React 18" />
<img src="https://img.shields.io/badge/NestJS_10-E0234E?style=flat-square&logo=nestjs&logoColor=white" alt="NestJS 10" />
<img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL" />
<img src="https://img.shields.io/badge/Yjs_CRDTs-6E56CF?style=flat-square" alt="Yjs CRDTs" />

<br />

<a href="https://app.canvasflowapp.com"><img src="apps/web/public/assets/features/live-collaboration/overview-1600.webp" width="100%" alt="A CanvasFlow board with a flowchart, sticky notes and the named cursors of two other people" /></a>

<sub>No account needed: open the editor and draw. The board stays in your browser until you sign up.</sub>

</div>

## Contents

[Highlights](#highlights) · [Performance](#performance) · [Features](#features) · [Architecture](#architecture) · [Getting started](#getting-started) · [Development](#development) · [Deployment](#deployment) · [Security](#security) · [Documentation](#documentation)

## Highlights

<table>
<tr>
<td width="50%" valign="top">
<a href="https://canvasflowapp.com/features/live-collaboration"><img src="apps/web/public/assets/features/live-collaboration/follow-960.webp" alt="A shared board while following another person" /></a>
<h4>Edit together, live</h4>
<p>Everyone’s cursor and edits on one board, merged without conflicts. Keeps working offline and catches up after.</p>
</td>
<td width="50%" valign="top">
<a href="https://canvasflowapp.com/features/ai-diagrams"><img src="apps/web/public/assets/features/ai-diagrams/overview-960.webp" alt="The CanvasFlow AI panel with a generated system diagram" /></a>
<h4>Diagrams from a description</h4>
<p>Describe a system or process, get an editable diagram, then ask for changes and compare versions.</p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="https://canvasflowapp.com/features/load-test"><img src="apps/web/public/assets/features/load-test/overview-960.webp" alt="A system diagram under a simulated traffic spike" /></a>
<h4>Load-test a design</h4>
<p>Press play on a system diagram to simulate traffic, send a spike, break an arrow and find the bottleneck.</p>
</td>
<td width="50%" valign="top">
<a href="https://canvasflowapp.com/features/presentations"><img src="apps/web/public/assets/features/presentations/overview-960.webp" alt="Frames on a board shown as slides in the Slides panel" /></a>
<h4>Present from the board</h4>
<p>Frames become slides, with step-by-step entrances, speaker notes, templates and a phone remote.</p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="https://canvasflowapp.com/features/mind-maps"><img src="apps/web/public/assets/features/mind-maps/overview-960.webp" alt="A mind map with coloured branches" /></a>
<h4>Mind maps that lay themselves out</h4>
<p>Grow a map from the keyboard, paste in a list, or expand a branch with AI.</p>
</td>
<td width="50%" valign="top">
<a href="https://canvasflowapp.com/features/comments"><img src="apps/web/public/assets/features/comments/overview-960.webp" alt="A comment thread pinned to a shape" /></a>
<h4>Comments in context</h4>
<p>Threads pinned to the board, with replies, reactions and @mentions.</p>
</td>
</tr>
</table>

## Performance

| Measured locally             | Result                                               |
| ---------------------------- | ---------------------------------------------------- |
| Users connected to one board | **200** in a load test, with zero lost updates       |
| Opening a long-lived board   | **7.6 s → 148 ms** after compacting its sync history |
| Pan and zoom, 2,000 shapes   | **59 FPS**                                           |

The benchmarks live in [`scripts/metrics`](scripts/metrics), and a [local scaling lab](#development) runs the sync server as several instances behind a load balancer.

### How it stays fast

- **Three stacked canvases.** Finished shapes, the shape being drawn, and selection each have their own layer, so moving the pointer never repaints the whole board.
- **A framework-free engine.** Rendering, geometry, hit-testing and arrow routing live in [`packages/canvas-engine`](packages/canvas-engine), with no React and an R-tree spatial index.
- **Conflict-free documents.** Boards are Yjs CRDTs synced through Hocuspocus and cached in the browser, so offline edits merge on reconnect.

## Features

| Area                  | What you get                                                                                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Canvas**            | Hand-drawn shapes, freehand ink, text, images, frames and sticky notes; arrows that stay attached, with routed elbow connectors; bucket fill, snapping, locking and grouping by frame |
| **AI**                | Diagrams from a description, with chats and versions; mind maps started or expanded from a topic; load-test results explained                                                         |
| **Load test**         | Simulated traffic through a system diagram, with spikes, failures, saved scenarios and weak-spot checks                                                                               |
| **Presentations**     | Frames as slides, ready-made and personal templates, animations, speaker notes, presenter view, follow-along links, phone remote, PDF and PowerPoint download                         |
| **Collaboration**     | Live cursors, presence, follow mode, pinned comment threads, emoji reactions and @mentions                                                                                            |
| **Sharing**           | Workspaces with roles and email invites; owner, editor and viewer access per board; guests who join by link without an account                                                        |
| **Library**           | Personal shape library, a catalogue of packs, import and export                                                                                                                       |
| **Embeds and export** | Videos, designs and documents on the board; boards embedded on other sites; PNG, SVG, text, Mermaid, JSON and `.canvasflow` files                                                     |
| **Tablet and phone**  | Pen mode with palm rejection, sketch to shape, touch gestures and a phone layout                                                                                                      |
| **Editor**            | Command palette, board search, focus and view-only modes, light and dark themes, ten languages                                                                                        |
| **Account**           | Email, Google or GitHub sign-in; email notifications and a weekly digest; full data export; a 30-day Recycle bin; account deletion with a 7-day grace period                          |
| **Plans**             | Free, Pro and Team, billed through Polar                                                                                                                                              |

## Architecture

A TypeScript monorepo: two front ends, an API gateway and a real-time sync server.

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

<details>
<summary><b>What each package does</b></summary>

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

</details>

### Tech stack

| Layer         | Tools                                                                  |
| ------------- | ---------------------------------------------------------------------- |
| **Front end** | Next.js 15, React 18, Vite, Tailwind CSS 4, Canvas 2D, Rough.js        |
| **Back end**  | NestJS 10, Hocuspocus, Yjs, Redis (optional, for several instances)    |
| **Data**      | PostgreSQL, Drizzle ORM, Cloudflare R2                                 |
| **Services**  | Anthropic (AI), Polar (billing), Resend (email)                        |
| **Tooling**   | Turborepo, pnpm workspaces, Vitest, Playwright, GitHub Actions, CodeQL |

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

Every pull request runs formatting, type checks, linting, unit tests, a build and the Playwright suite against a local stack.

<details>
<summary><b>Database commands</b></summary>

```bash
pnpm --filter @canvasflow/db db:generate   # a migration from schema changes
pnpm --filter @canvasflow/db db:migrate    # apply migrations
pnpm --filter @canvasflow/db db:studio     # browse the data
```

</details>

<details>
<summary><b>Scheduled jobs</b></summary>

They live in `.github/workflows`:

- `prune-verification-tokens.yml` removes expired and spent rows (verification links, reset links, sign-in failures) every night.
- `purge-deleted-accounts.yml` erases accounts whose 7-day grace period is over, every night.
- `purge-deleted-boards.yml` erases boards whose 30 days in the Recycle bin are over.
- `weekly-digest.yml` sends the weekly digest email on Mondays.

</details>

<details>
<summary><b>End-to-end checks</b></summary>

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

</details>

<details>
<summary><b>Scaling lab</b></summary>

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

</details>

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

## Documentation

- [docs/auth-architecture.md](docs/auth-architecture.md): how sign-in,
  sessions, verification and password recovery work
- [docs/edge-protection.md](docs/edge-protection.md): Cloudflare, the origin
  lock and every rate limit
- [docs/signin-migration-inventory.md](docs/signin-migration-inventory.md): the
  record of moving sign-in into the gateway
- [docs/account-deletion.md](docs/account-deletion.md): how deleting an account
  works, and how support restores one inside its 7 days

## Author

Built by **Sahil Barak**: [Portfolio](https://sahilbarak.com) · [LinkedIn](https://www.linkedin.com/in/sahil-barak/) · [GitHub](https://github.com/Moxsahil) · [X](https://x.com/Mox_sahil01)

## License

Copyright © 2026 Sahil Barak. All rights reserved.

CanvasFlow is proprietary software. The source is public to read, but copying, modifying, distributing or hosting it needs written permission. See [LICENSE](LICENSE) for the full terms, or write to [legal@canvasflowapp.com](mailto:legal@canvasflowapp.com) about commercial licensing.
