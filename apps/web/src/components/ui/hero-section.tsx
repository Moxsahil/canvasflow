'use client';

import { useEffect, useId, useRef, useState, type ComponentProps, type CSSProperties } from 'react';
import {
  Bell,
  BookOpen,
  Building2,
  ChevronDown,
  Code,
  Download,
  Frame,
  Gauge,
  Languages,
  Library,
  Link2,
  Lock,
  Mail,
  Menu,
  MessageSquare,
  Network,
  PenTool,
  Presentation,
  Shapes,
  StickyNote,
  TextCursorInput,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { WHITEBOARD_HREF } from '@/lib/whiteboard';

const ASSETS = '/assets/hero-section';

// scoped to the root so the template never leaks styles into the host page
const STYLES = `
[data-slot=hero-section] { --background: #fafafa; --foreground: #09090b; --primary: #135dfc; --primary-foreground: #fff; --border: #e4e4e7; --muted-foreground: #5e5e65; --card: #fff; --accent: #f5f5f5; background: var(--background); color: var(--foreground); font-family: var(--font-inter), Inter, Arial, sans-serif; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
[data-slot=hero-section]:is(.dark, .dark *) { color-scheme: dark; --background: #101012; --foreground: #f4f4f5; --primary: #135dfc; --primary-foreground: #fff; --border: #303035; --muted-foreground: #a6a6b0; --card: #1c1c20; --accent: #27272d; }
[data-slot=hero-section], [data-slot=hero-section] * { border-color: var(--border); }
[data-slot=hero-section] button, [data-slot=hero-section] a { -webkit-tap-highlight-color: transparent; }
[data-slot=hero-section] button { cursor: pointer; }
[data-slot=hero-section] a { text-decoration: none; }
[data-slot=hero-section] :focus-visible { outline: 2px solid var(--primary); outline-offset: 4px; }
[data-slot=hero-section] .site-header { position: fixed; inset: 0 0 auto; z-index: 30; background: rgb(250 250 250 / 85%); backdrop-filter: blur(16px); }
[data-slot=hero-section] .header-inner { max-width: 1024px; height: 71px; padding: 0 24px; margin: auto; display: flex; align-items: center; gap: 32px; }
[data-slot=hero-section] .brand { display: flex; align-items: center; gap: 5px; font-size: 19px; font-weight: 600; letter-spacing: -.7px; }
[data-slot=hero-section] .brand-mark { width: 20px; height: 20px; flex-shrink: 0; }
[data-slot=hero-section] .main-nav { display: flex; align-items: center; gap: 12px; font-size: 14px; color: #48484e; }
[data-slot=hero-section] .main-nav > a, [data-slot=hero-section] .nav-trigger { padding: 8px 16px; border-radius: 9px; transition: background .2s, color .2s; }
[data-slot=hero-section] .nav-trigger { display: flex; align-items: center; gap: 8px; }
[data-slot=hero-section] .nav-trigger:hover, [data-slot=hero-section] .nav-trigger.expanded, [data-slot=hero-section] .main-nav > a:hover { background: #f0f0f0; color: #09090b; }
[data-slot=hero-section] .nav-trigger svg { transition: transform .2s; }
[data-slot=hero-section] .nav-trigger.expanded svg { transform: rotate(180deg); }
[data-slot=hero-section] .header-actions { margin-left: auto; display: flex; gap: 10px; }
[data-slot=hero-section] .action { display: inline-flex; align-items: center; justify-content: center; border: 1px solid #d9d9df; background: white; border-radius: 10px; padding: 8px 16px; font-size: 14px; line-height: 20px; font-weight: 500; white-space: nowrap; box-shadow: 0 1px 2px #00000012, inset 0 1px 1px #ffffff60; transition: filter .2s, box-shadow .2s, transform .2s; }
[data-slot=hero-section] .action:hover { filter: brightness(.97); box-shadow: 0 3px 7px #00000012; }
[data-slot=hero-section] .action:active { transform: translateY(1px); }
[data-slot=hero-section] .action.primary { color: white; border-color: #0b4ad6; background: var(--primary); font-weight: 600; box-shadow: 0 2px 6px rgb(19 93 252 / 25%); }
[data-slot=hero-section] .header-actions .action { font-size: 13px; padding: 6px 13px; }
[data-slot=hero-section] .mobile-toggle { display: none; }
[data-slot=hero-section] .header-inner { display: grid; grid-template-columns: 1fr auto 1fr; }
[data-slot=hero-section] .header-actions { justify-self: end; }
[data-slot=hero-section] .menu-backdrop { position: fixed; inset: 71px 0 0; z-index: 20; backdrop-filter: blur(7px); background: #fafafa30; animation: hero-section-veil-in .2s ease; }
[data-slot=hero-section] .mega-menu { max-width: 976px; margin: auto; padding: 20px 0 38px; border-top: 1px dotted #d4d4d8; animation: hero-section-menu-in .22s ease both; }
[data-slot=hero-section] .mega-menu h2 { color: #71717a; font-size: 11px; font-weight: 500; letter-spacing: .04em; text-transform: uppercase; margin: 0 0 8px; }
[data-slot=hero-section] .product-grid { display: grid; grid-template-columns: 1fr 2fr 1fr; gap: 24px; }
[data-slot=hero-section] .product-grid > div + div { border-left: 1px solid var(--border); padding-left: 16px; }
[data-slot=hero-section] .menu-links { display: grid; gap: 2px; margin-inline: -8px; }
[data-slot=hero-section] .product-grid > div:nth-child(2) .menu-links, [data-slot=hero-section] .solutions-grid .menu-links { grid-template-columns: 1fr 1fr; }
[data-slot=hero-section] .menu-links a { display: flex; gap: 10px; align-items: flex-start; border-radius: 8px; padding: 8px; }
[data-slot=hero-section] .menu-links a:hover { background: #eeeeef; }
[data-slot=hero-section] .menu-icon { display: flex; flex-shrink: 0; margin-top: 1px; color: #71717a; transition: color .15s; }
[data-slot=hero-section] .menu-links a:hover .menu-icon { color: currentColor; }
[data-slot=hero-section] .menu-links strong { display: block; font-size: 13px; line-height: 18px; font-weight: 500; }
[data-slot=hero-section] .menu-links small { display: block; font-size: 12px; line-height: 16px; color: #71717a; margin-top: 1px; }
[data-slot=hero-section] .changelog > a { font-size: 13px; font-weight: 500; }
[data-slot=hero-section] .changelog p { font-size: 12px; line-height: 1.6; color: #71717a; margin-top: 8px; }
[data-slot=hero-section] .solutions-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
[data-slot=hero-section] .content-links { padding-left: 16px; border-left: 1px solid var(--border); display: flex; flex-direction: column; gap: 14px; }
[data-slot=hero-section] .content-links h2 { margin-bottom: 4px; }
[data-slot=hero-section] .content-links a { display: flex; align-items: center; gap: 10px; font-size: 13px; }
[data-slot=hero-section] .hero-copy { max-width: 1024px; padding: 158px 24px 79px; margin: auto; }
[data-slot=hero-section] .hero-copy h1 { font-size: 60px; line-height: 1; letter-spacing: -1.5px; font-weight: 600; max-width: 850px; margin: 0; }
[data-slot=hero-section] .hero-copy p { max-width: 600px; margin: 20px 0 24px; font-size: 20px; line-height: 28px; color: #5e5e65; }
[data-slot=hero-section] .hero-actions { display: flex; gap: 10px; }
[data-slot=hero-section] .hero-copy { text-align: center; }
[data-slot=hero-section] .hero-copy h1, [data-slot=hero-section] .hero-copy p { margin-left: auto; margin-right: auto; }
[data-slot=hero-section] .hero-actions { justify-content: center; }
[data-slot=hero-section] .showcase { position: relative; isolation: isolate; }
[data-slot=hero-section] .scenic-background { position: absolute; z-index: -2; width: 100%; height: 100%; object-fit: cover; top: 0; opacity: .55; mask-image: linear-gradient(transparent, #000 22%, #000 60%, transparent); }
[data-slot=hero-section] .tab-rule { border-block: 1px solid #d4d4d880; }
[data-slot=hero-section] .feature-tabs { max-width: 976px; margin: auto; display: grid; grid-template-columns: repeat(5, 1fr); }
[data-slot=hero-section] .tab-cell { padding: 11px 16px; display: flex; justify-content: center; border-left: 1px solid #d4d4d880; }
[data-slot=hero-section] .tab-progress { position: absolute; inset: 0; z-index: -1; border-radius: inherit; background: rgb(19 93 252 / 70%); transform: scaleX(0); transform-origin: left; pointer-events: none; }
@media(prefers-reduced-motion: no-preference) {
  [data-slot=hero-section] .tab-progress { animation: hero-section-tab-progress 6s linear forwards; }
}
[data-slot=hero-section] .feature-tabs[data-paused=true] .tab-progress { animation-play-state: paused; }
[data-slot=hero-section] .tab-cell:last-child { border-right: 1px solid #d4d4d880; }
[data-slot=hero-section] .tab-cell button { position: relative; isolation: isolate; overflow: hidden; display: flex; align-items: center; gap: 9px; white-space: nowrap; padding: 10px 16px; border: 1px solid #dedee2; border-radius: 99px; font-size: 14px; color: #626269; background: #fafafa35; transition: background .25s, color .25s, box-shadow .25s; }
[data-slot=hero-section] .tab-cell button[aria-selected=true] { background: white; color: #09090b; box-shadow: 0 3px 6px #0000000d; }
[data-slot=hero-section] .tab-cell button:hover { color: #09090b; background: #ffffff80; }
[data-slot=hero-section] .dashboard-frame { position: relative; margin: -8px auto 0; width: calc(100% - 48px); max-width: 1074px; display: grid; border: 1px solid #d4d4d8; border-radius: 20px; padding: 12px; background: #ffffffa6; box-shadow: 0 0 0 4px #ffffff70 inset, 0 10px 45px #0000000a; overflow: hidden; }
[data-slot=hero-section] .dashboard-image { grid-area: 1 / 1; display: block; width: 100%; height: auto; border-radius: 10px; opacity: 0; filter: blur(5px); transform: translateY(8px); transition: opacity .4s ease, filter .4s ease, transform .4s ease; }
[data-slot=hero-section] .dashboard-image.is-active { opacity: 1; filter: blur(0); transform: translateY(0); }
[data-slot=hero-section] .trusted { max-width: 1024px; padding: 76px 24px 72px; margin: auto; }
[data-slot=hero-section] .trusted > p { text-align: center; color: #626269; font-size: 18px; line-height: 28px; }
[data-slot=hero-section] .trusted > p span { color: #18181b; }
@keyframes hero-section-menu-in{from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: translateY(0); }}
@keyframes hero-section-veil-in{from { opacity: 0; } to { opacity: 1; }}
@keyframes hero-section-tab-progress{to { transform: scaleX(1); }}
/* Below 960px the centred desktop bar no longer fits beside the two buttons,
   so the links move into the menu sheet behind the toggle. */
@media(max-width: 959px) {
  [data-slot=hero-section] .header-inner { display: flex; height: 64px; padding: 0 24px; gap: 16px; }
  [data-slot=hero-section] .header-actions { gap: 8px; }
  [data-slot=hero-section] .header-actions .action:first-child { display: none; }
  [data-slot=hero-section] .mobile-toggle { display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 10px; }
  [data-slot=hero-section] .main-nav, [data-slot=hero-section] .mega-menu, [data-slot=hero-section] .menu-backdrop { display: none; }
}
@media(min-width: 960px) {
  [data-slot=hero-section] .mobile-sheet { display: none; }
}
[data-slot=hero-section] .mobile-sheet { position: fixed; inset: 64px 0 0; z-index: 25; display: flex; flex-direction: column; overflow-y: auto; overscroll-behavior: contain; padding: 4px 24px calc(24px + env(safe-area-inset-bottom)); background: var(--background); animation: hero-section-veil-in .18s ease; }
[data-slot=hero-section] .sheet-list { list-style: none; margin: 0; padding: 0; }
[data-slot=hero-section] .sheet-row { display: flex; width: 100%; align-items: center; justify-content: space-between; min-height: 56px; padding: 0; font-size: 17px; font-weight: 500; letter-spacing: -.2px; color: var(--foreground); background: none; border: 0; text-align: left; }
[data-slot=hero-section] .sheet-row svg { color: var(--muted-foreground); transition: transform .2s; }
[data-slot=hero-section] .sheet-row[aria-expanded=true] svg { transform: rotate(180deg); }
[data-slot=hero-section] .sheet-group { padding: 0 0 12px; animation: hero-section-menu-in .2s ease both; }
[data-slot=hero-section] .sheet-group h2 { margin: 8px 0 4px; font-size: 11px; font-weight: 500; letter-spacing: .04em; text-transform: uppercase; color: var(--muted-foreground); }
[data-slot=hero-section] .sheet-group a { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 6px 0; font-size: 15px; color: var(--foreground); }
[data-slot=hero-section] .sheet-group a .menu-icon { margin: 0; }
[data-slot=hero-section] .sheet-group small { display: block; font-size: 13px; line-height: 18px; color: var(--muted-foreground); }
[data-slot=hero-section] .sheet-actions { display: grid; gap: 10px; margin-top: auto; padding-top: 32px; }
[data-slot=hero-section] .sheet-actions .action { padding: 12px 16px; font-size: 15px; }
@media(max-width: 959px) {
  /* Five pills do not fit across a phone or tablet, so they wrap to a second row. */
  [data-slot=hero-section] .feature-tabs { width: 100%; display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; padding: 12px 16px; }
  [data-slot=hero-section] .tab-cell, [data-slot=hero-section] .tab-cell:last-child { padding: 0; border: 0; }
}
@media(max-width: 767px) {
  [data-slot=hero-section] .hero-copy { padding: 125px 24px 56px; }
  [data-slot=hero-section] .hero-copy h1 { font-size: 40px; line-height: 1.06; letter-spacing: -1.2px; }
  [data-slot=hero-section] .desktop-break { display: none; }
  [data-slot=hero-section] .hero-copy p { font-size: 18px; line-height: 27px; margin-top: 24px; }
  [data-slot=hero-section] .tab-cell button { padding: 9px 12px; font-size: 12px; gap: 6px; }
  [data-slot=hero-section] .tab-cell button svg { width: 13px; }
  [data-slot=hero-section] .dashboard-frame { width: calc(100% - 24px); padding: 5px; border-radius: 12px; }
  [data-slot=hero-section] .dashboard-image { border-radius: 6px; }
  [data-slot=hero-section] .trusted { padding-top: 36px; }
  [data-slot=hero-section] .trusted > p { font-size: 15px; line-height: 24px; }
}
@media(prefers-reduced-motion: reduce) {
  [data-slot=hero-section], [data-slot=hero-section] *, [data-slot=hero-section]::before, [data-slot=hero-section] *::before, [data-slot=hero-section]::after, [data-slot=hero-section] *::after { animation: none !important; transition: none !important; }
}
[data-slot=hero-section]:is(.dark, .dark *) .site-header { background: rgb(16 16 18 / 88%); }
[data-slot=hero-section]:is(.dark, .dark *) .main-nav, [data-slot=hero-section]:is(.dark, .dark *) .hero-copy p, [data-slot=hero-section]:is(.dark, .dark *) .trusted > p, [data-slot=hero-section]:is(.dark, .dark *) .mega-menu h2, [data-slot=hero-section]:is(.dark, .dark *) .menu-links small, [data-slot=hero-section]:is(.dark, .dark *) .changelog p { color: var(--muted-foreground); }
[data-slot=hero-section]:is(.dark, .dark *) .nav-trigger:hover, [data-slot=hero-section]:is(.dark, .dark *) .nav-trigger.expanded, [data-slot=hero-section]:is(.dark, .dark *) .main-nav > a:hover, [data-slot=hero-section]:is(.dark, .dark *) .menu-links a:hover { background: var(--accent); color: var(--foreground); }
[data-slot=hero-section]:is(.dark, .dark *) .action { color: var(--foreground); background: var(--card); border-color: var(--border); box-shadow: inset 0 1px 0 #ffffff0c, 0 2px 4px #00000030; }
[data-slot=hero-section]:is(.dark, .dark *) .action:hover { filter: brightness(1.15); }
[data-slot=hero-section]:is(.dark, .dark *) .action.primary { background: var(--primary); color: var(--primary-foreground); border-color: var(--primary); box-shadow: 0 2px 8px rgb(19 93 252 / 30%); }
[data-slot=hero-section]:is(.dark, .dark *) .menu-backdrop { background: #10101270; }
[data-slot=hero-section]:is(.dark, .dark *) .mega-menu, [data-slot=hero-section]:is(.dark, .dark *) .tab-rule, [data-slot=hero-section]:is(.dark, .dark *) .tab-cell, [data-slot=hero-section]:is(.dark, .dark *) .tab-cell:last-child { border-color: var(--border); }
[data-slot=hero-section]:is(.dark, .dark *) .menu-icon { color: var(--muted-foreground); }
[data-slot=hero-section]:is(.dark, .dark *) .menu-links a:hover .menu-icon { color: var(--foreground); }
[data-slot=hero-section]:is(.dark, .dark *) .scenic-background { opacity: .28; filter: brightness(.65) saturate(.7); }
[data-slot=hero-section]:is(.dark, .dark *) .tab-cell button { color: var(--muted-foreground); border-color: var(--border); background: #18181c80; }
[data-slot=hero-section]:is(.dark, .dark *) .tab-cell button:hover, [data-slot=hero-section]:is(.dark, .dark *) .tab-cell button[aria-selected=true] { color: var(--foreground); background: var(--accent); border-color: #45454e; box-shadow: 0 2px 8px #00000030; }
[data-slot=hero-section]:is(.dark, .dark *) .dashboard-frame { background: #1c1c20cc; border-color: var(--border); box-shadow: inset 0 0 0 4px #ffffff04, 0 10px 45px #00000040; }
[data-slot=hero-section]:is(.dark, .dark *) .dashboard-image { filter: invert(.93) hue-rotate(180deg) blur(5px); }
[data-slot=hero-section]:is(.dark, .dark *) .dashboard-image.is-active { filter: invert(.93) hue-rotate(180deg) blur(0); }
[data-slot=hero-section]:is(.dark, .dark *) .dashboard-image[data-dark] { filter: blur(5px); }
[data-slot=hero-section]:is(.dark, .dark *) .dashboard-image[data-dark].is-active { filter: none; }
[data-slot=hero-section]:is(.dark, .dark *) .trusted > p span { color: var(--foreground); }
[data-slot=hero-section] .company-rail > p { max-width: 590px; margin-inline: auto; }
[data-slot=hero-section] .company-rail .company-category { color: var(--muted-foreground); font: inherit; transition: color 200ms ease; }
[data-slot=hero-section] .company-rail .company-category[aria-pressed=true], [data-slot=hero-section] .company-rail .company-category:hover { color: var(--foreground); }
[data-slot=hero-section] .company-logo-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); align-items: center; gap: 32px; margin-top: 64px; perspective: 800px; }
[data-slot=hero-section] .company-logo-slot { position: relative; height: 40px; }
[data-slot=hero-section] .company-logo-layer { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; opacity: 0; filter: blur(6px); transform: translateY(24px) scale(.5); transition: opacity 400ms ease-out, filter 400ms ease-out, transform 400ms cubic-bezier(.22,1,.36,1); transition-delay: var(--logo-delay); pointer-events: none; }
[data-slot=hero-section] .company-logo-layer[data-active=true] { opacity: 1; filter: blur(0); transform: translateY(0) scale(1); transition-delay: calc(200ms + var(--logo-delay)); }
[data-slot=hero-section] .company-logo-layer img { width: auto; max-width: 110px; height: 28px; object-fit: contain; filter: brightness(0); }
[data-slot=hero-section]:is(.dark, .dark *) .company-logo-layer img { filter: brightness(0) invert(1); }
@media(max-width: 767px) {
  [data-slot=hero-section] .company-logo-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); margin-top: 40px; gap: 24px; }
  [data-slot=hero-section] .company-logo-layer img { max-width: 90px; height: 24px; }
}
@media(prefers-reduced-motion: reduce) {
  [data-slot=hero-section] .company-logo-layer { transform: none; filter: none; }
}
`;

const features = [
  {
    name: 'AI diagrams',
    description: 'Describe it in a sentence, get a diagram',
    icon: TextCursorInput,
    href: '/features/ai-diagrams',
  },
  {
    name: 'Live collaboration',
    description: 'Draw together and follow each other',
    icon: Users,
    href: '/features/live-collaboration',
  },
  {
    name: 'Comments',
    description: 'Talk it through right on the board',
    icon: MessageSquare,
    href: '/features/comments',
  },
];
const moreFeatures = [
  {
    name: 'Load test',
    description: 'See what breaks under traffic',
    icon: Gauge,
    href: '/features/load-test',
  },
  {
    name: 'Presentations',
    description: 'Turn frames into slides',
    icon: Presentation,
    href: '/features/presentations',
  },
  {
    name: 'Mind maps',
    description: 'Branches that lay themselves out',
    icon: Network,
    href: '/features/mind-maps',
  },
  {
    name: 'Sticky notes',
    description: 'Brainstorm, then vote with likes',
    icon: StickyNote,
    href: '/features/sticky-notes',
  },
  {
    name: 'Frames',
    description: 'Group the board into sections',
    icon: Frame,
    href: '/features/organise-boards',
  },
  {
    name: 'Library',
    description: 'Save shapes to use again',
    icon: Library,
    href: '/features/shapes-and-library',
  },
  {
    name: 'Export',
    description: 'PNG, SVG, JSON and Mermaid',
    icon: Download,
    href: '/features/export-and-embeds',
  },
  {
    name: 'Pencil support',
    description: 'Write and sketch on an iPad',
    icon: PenTool,
    href: '/features/pencil',
  },
];
const solutions = [
  {
    name: 'Share links',
    description: 'Invite people to view or edit',
    icon: Link2,
    href: '/features/sharing-and-workspaces',
  },
  {
    name: 'Workspaces',
    description: 'One home per team, with roles',
    icon: Building2,
    href: '/features/sharing-and-workspaces',
  },
  {
    name: 'Embeds',
    description: 'Put a live board in docs and sites',
    icon: Code,
    href: '/features/export-and-embeds',
  },
  {
    name: 'Lock and hide',
    description: 'Lock shapes or hide them',
    icon: Lock,
    href: '/features/organise-boards',
  },
  {
    name: 'Notifications',
    description: 'Hear about mentions and invites',
    icon: Bell,
    href: '/features/sharing-and-workspaces',
  },
  {
    name: 'Your language',
    description: 'The editor in your language',
    icon: Languages,
    href: '/features#languages',
  },
];

const tabs = [
  {
    label: 'Whiteboard',
    image: `${ASSETS}/whiteboard`,
    icon: Shapes,
    alt: 'A CanvasFlow board planning a food delivery app, with sticky notes, an order flow, an architecture diagram and a sprint plan',
  },
  {
    label: 'Mind maps',
    image: `${ASSETS}/mind-maps`,
    icon: Network,
    alt: 'A CanvasFlow mind map of a launch plan, branching into six teams and their tasks',
  },
  {
    label: 'AI diagrams',
    image: `${ASSETS}/ai-diagrams`,
    icon: TextCursorInput,
    alt: 'The CanvasFlow AI panel with a flowchart of online order returns drawn from a written prompt',
  },
  {
    label: 'Load test',
    image: `${ASSETS}/load-test`,
    icon: Gauge,
    alt: 'A CanvasFlow architecture diagram under a simulated load test, showing the traffic and response time of each part',
  },
  {
    label: 'Traffic spike',
    image: `${ASSETS}/traffic-spike`,
    icon: TrendingUp,
    alt: 'The same architecture diagram during a simulated traffic spike, with the overloaded parts marked in red',
  },
];

/**
 * A screenshot's sources: WebP at 960 and 1568 pixels wide, made from the PNGs
 * by scripts/hero-images.mjs. The frame is at most 1050 CSS pixels across, so
 * a phone takes the small one and a wide, sharp screen the large one.
 */
const screenshot = (base: string) => ({
  src: `${base}-1568.webp`,
  srcSet: `${base}-960.webp 960w, ${base}-1568.webp 1568w`,
  sizes: '(max-width: 1122px) calc(100vw - 58px), 1050px',
});

const groups = [
  {
    category: 'Generative AI Companies',
    logos: ['openai', 'bolt', 'cisco', 'hulu', 'spotify'],
  },
  {
    category: 'Hosting Providers',
    logos: ['supabase', 'cisco', 'hulu', 'spotify', 'vercel'],
  },
  {
    category: 'Payments Providers',
    logos: ['stripe', 'paypal', 'vercel', 'cisco', 'beacon'],
  },
  {
    category: 'Streaming Providers',
    logos: ['prime-video', 'hulu', 'spotify', 'cisco', 'beacon'],
  },
];
const names: Record<string, string> = {
  openai: 'OpenAI',
  bolt: 'Bolt',
  cisco: 'Cisco',
  hulu: 'Hulu',
  spotify: 'Spotify',
  supabase: 'Supabase',
  vercel: 'Vercel',
  stripe: 'Stripe',
  paypal: 'PayPal',
  beacon: 'Beacon',
  'prime-video': 'Prime Video',
};

function FeatureLinks({ items }: { items: typeof features }) {
  return (
    <div className="menu-links">
      {items.map((item) => (
        <a href={item.href} key={item.name}>
          <span className="menu-icon">
            <item.icon size={16} strokeWidth={1.75} />
          </span>
          <span>
            <strong>{item.name}</strong>
            <small>{item.description}</small>
          </span>
        </a>
      ))}
    </div>
  );
}

function HeroHeader() {
  const [open, setOpen] = useState<'Product' | 'Solutions' | null>(null);
  const [mobile, setMobile] = useState(false);
  const menuId = useId();
  const sheetId = useId();

  useEffect(() => {
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(null);
        setMobile(false);
      }
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, []);

  // The sheet covers the page, so the page behind it must not scroll; and it
  // closes itself when the window grows past the width it is shown at.
  useEffect(() => {
    if (!mobile) return;
    const wide = window.matchMedia('(min-width: 960px)');
    const close = () => wide.matches && setMobile(false);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    wide.addEventListener('change', close);
    return () => {
      document.body.style.overflow = overflow;
      wide.removeEventListener('change', close);
    };
  }, [mobile]);

  return (
    <>
      {open && <div className="menu-backdrop" onClick={() => setOpen(null)} aria-hidden="true" />}
      <header className="site-header" onMouseLeave={() => setOpen(null)}>
        <div className="header-inner">
          <a className="brand" href="/" aria-label="CanvasFlow home">
            <svg
              className="brand-mark"
              viewBox="20 20 80 80"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M34.5 34.5H67.5L58.5 44.5H32V73.5H58.5L50 83H34.5A12 12 0 0 1 22.5 71V46.5A12 12 0 0 1 34.5 34.5ZM73.5 34.5H98.5V44.5H72.5V54.5H98.5L92.5 64.5H72.5V83H63V46.2Z" />
            </svg>
            CanvasFlow
          </a>
          <nav className="main-nav" aria-label="Main navigation">
            {(['Product', 'Solutions'] as const).map((item) => (
              <button
                key={item}
                type="button"
                className={open === item ? 'nav-trigger expanded' : 'nav-trigger'}
                aria-expanded={open === item}
                aria-controls={`${menuId}-${item}`}
                onMouseEnter={() => setOpen(item)}
                onClick={() => setOpen(open === item ? null : item)}
              >
                {item}
                <ChevronDown size={12} />
              </button>
            ))}
            <a href="/pricing" onMouseEnter={() => setOpen(null)}>
              Pricing
            </a>
            <a href="/how-it-works" onMouseEnter={() => setOpen(null)}>
              How it works
            </a>
          </nav>
          <div className="header-actions">
            <a className="action" href="/login">
              Sign in
            </a>
            <a className="action primary" href={WHITEBOARD_HREF}>
              Start drawing
            </a>
          </div>
          <button
            type="button"
            className="mobile-toggle"
            aria-label={mobile ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobile}
            aria-controls={sheetId}
            onClick={() => {
              setMobile(!mobile);
              setOpen(null);
            }}
          >
            {mobile ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
        {/* Both menus are in the page from the start and only hidden, so search
            engines, which never open them, still find the links to every page. */}
        {(['Product', 'Solutions'] as const).map((item) => (
          <div className="mega-menu" id={`${menuId}-${item}`} key={item} hidden={open !== item}>
            {item === 'Product' ? (
              <div className="product-grid">
                <div>
                  <h2>Features</h2>
                  <FeatureLinks items={features} />
                </div>
                <div>
                  <h2>More Features</h2>
                  <FeatureLinks items={moreFeatures} />
                </div>
                <div className="changelog">
                  <h2>Changelog</h2>
                  <a href="/features/mind-maps">Mind maps with AI</a>
                  <p>
                    Describe a topic and CanvasFlow drafts the map, then grows any branch you pick.
                  </p>
                </div>
              </div>
            ) : (
              <div className="solutions-grid">
                <div>
                  <h2>Also Built In</h2>
                  <FeatureLinks items={solutions} />
                </div>
                <div className="content-links">
                  <h2>Content</h2>
                  <a href="/how-it-works">
                    <BookOpen size={16} strokeWidth={1.75} />
                    How it works
                  </a>
                  <a href="/pricing">
                    <Shapes size={16} strokeWidth={1.75} />
                    Pricing
                  </a>
                  <a href="/contact">
                    <Mail size={16} strokeWidth={1.75} />
                    Contact
                  </a>
                </div>
              </div>
            )}
          </div>
        ))}
      </header>
      {mobile && <MobileSheet id={sheetId} onNavigate={() => setMobile(false)} />}
    </>
  );
}

const sheetGroups = {
  Product: [
    { title: 'Features', items: features },
    { title: 'More features', items: moreFeatures },
  ],
  Solutions: [{ title: 'Also built in', items: solutions }],
} as const;

/**
 * The phone and tablet menu: a sheet under the bar with one row per section.
 * Product and Solutions open in place to list their pages; the two actions sit
 * full width at the bottom, where a thumb reaches them.
 */
function MobileSheet({ id, onNavigate }: { id: string; onNavigate: () => void }) {
  const [expanded, setExpanded] = useState<keyof typeof sheetGroups | null>(null);

  return (
    <div className="mobile-sheet" id={id}>
      <nav aria-label="Main navigation">
        <ul className="sheet-list">
          {(Object.keys(sheetGroups) as (keyof typeof sheetGroups)[]).map((name) => {
            const isOpen = expanded === name;
            const groupId = `${id}-${name}`;
            return (
              <li key={name}>
                <button
                  type="button"
                  className="sheet-row"
                  aria-expanded={isOpen}
                  aria-controls={groupId}
                  onClick={() => setExpanded(isOpen ? null : name)}
                >
                  {name}
                  <ChevronDown size={18} />
                </button>
                {isOpen && (
                  <div className="sheet-group" id={groupId}>
                    {sheetGroups[name].map((group) => (
                      <div key={group.title}>
                        <h2>{group.title}</h2>
                        {group.items.map((item) => (
                          <a href={item.href} key={item.name} onClick={onNavigate}>
                            <span className="menu-icon">
                              <item.icon size={18} strokeWidth={1.75} />
                            </span>
                            <span>
                              {item.name}
                              <small>{item.description}</small>
                            </span>
                          </a>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
          {[
            { label: 'Pricing', href: '/pricing' },
            { label: 'How it works', href: '/how-it-works' },
            { label: 'Contact', href: '/contact' },
          ].map((link) => (
            <li key={link.label}>
              <a className="sheet-row" href={link.href} onClick={onNavigate}>
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="sheet-actions">
        <a className="action primary" href={WHITEBOARD_HREF}>
          Start drawing
        </a>
        <a className="action" href="/login">
          Sign in
        </a>
      </div>
    </div>
  );
}

function CompanyRail() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  // re-arms on every change so a clicked group gets its full 3.2s
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      clearTimeout(timer);
      if (!paused && !reducedMotion.matches && !document.hidden) {
        timer = setTimeout(() => setActive((current) => (current + 1) % groups.length), 3200);
      }
    };
    sync();
    reducedMotion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearTimeout(timer);
      reducedMotion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [active, paused]);

  return (
    <section
      className="trusted company-rail"
      aria-label="Trusted by leading teams"
      // only keyboard focus pauses: hover or a clicked button would otherwise stall the rail indefinitely
      onFocus={(event) => {
        if (event.target.matches(':focus-visible')) setPaused(true);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <p>
        CanvasFlow is trusted by leading teams from{' '}
        {groups.map((group, index) => (
          <span key={group.category}>
            <button
              type="button"
              className="company-category"
              aria-pressed={active === index}
              onClick={() => setActive(index)}
            >
              {group.category}
            </button>
            {index < groups.length - 1 ? ', ' : ''}
          </span>
        ))}
      </p>
      <div className="company-logo-grid" aria-label={`${groups[active]!.category} company logos`}>
        {[0, 1, 2, 3, 4].map((slot) => (
          <div
            className="company-logo-slot"
            key={slot}
            style={{ '--logo-delay': `${slot * 55}ms` } as CSSProperties}
          >
            {groups.map((group, index) => (
              <div
                key={group.category}
                className="company-logo-layer"
                data-active={active === index}
                aria-hidden={active !== index}
              >
                <img
                  src={`${ASSETS}/logos/${group.logos[slot]!}.svg`}
                  alt={names[group.logos[slot]!]}
                  width={110}
                  height={32}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * The hero's header on its own, for pages without the hero: the same bar,
 * menus and actions, in the dark look the landing page uses.
 */
export function SiteHeader() {
  return (
    <div
      data-slot="hero-section"
      className="dark"
      style={{ '--font-inter': 'var(--font-inter-ui)' } as CSSProperties}
    >
      <style>{STYLES}</style>
      <HeroHeader />
    </div>
  );
}

export default function HeroSection({ className, ...props }: ComponentProps<'div'>) {
  const [active, setActive] = useState(0);
  const showcase = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  // Only the open tab's screenshot is fetched with the page. The others
  // wait until the page has finished loading, so they never compete with
  // what the visitor sees first, and are in hand well before their turn.
  const [loadRest, setLoadRest] = useState(false);
  const id = useId();
  const tabId = (index: number) => `${id}-tab-${index}`;
  const panelId = `${id}-panel`;
  const titleId = `${id}-title`;

  useEffect(() => {
    const ready = () => setLoadRest(true);
    if (document.readyState === 'complete') {
      const timer = setTimeout(ready, 0);
      return () => clearTimeout(timer);
    }
    window.addEventListener('load', ready, { once: true });
    return () => window.removeEventListener('load', ready);
  }, []);

  // The strip over the open tab only fills while someone could be watching it:
  // not with the showcase scrolled away or the browser tab in the background.
  useEffect(() => {
    const element = showcase.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setOffscreen(!entry!.isIntersecting));
    observer.observe(element);
    const sync = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return (
    <div data-slot="hero-section" className={cn(className)} {...props}>
      <style>{STYLES}</style>
      <HeroHeader />
      <main>
        <section className="hero-section" aria-labelledby={titleId}>
          <div className="hero-copy">
            <h1 id={titleId}>
              Brainstorm, plan and present
              <br className="desktop-break" /> on one live whiteboard
            </h1>
            <p>
              CanvasFlow brings your whiteboard, mind maps and presentations into one space your
              whole team edits in real time, with AI that turns a short prompt into a finished
              diagram.
            </p>
            <div className="hero-actions">
              <a className="action primary" href={WHITEBOARD_HREF}>
                Start drawing
              </a>
              <a className="action" href="/how-it-works">
                See how it works
              </a>
            </div>
          </div>
          <div className="showcase" ref={showcase}>
            <img className="scenic-background" src={`${ASSETS}/canvas-background.svg`} alt="" />
            <div className="tab-rule">
              <div
                className="feature-tabs"
                role="tablist"
                aria-label="Product preview"
                data-paused={hovered || offscreen || tabHidden}
              >
                {tabs.map((tab, index) => (
                  <div className="tab-cell" key={tab.label}>
                    <button
                      type="button"
                      role="tab"
                      id={tabId(index)}
                      aria-selected={index === active}
                      aria-controls={panelId}
                      tabIndex={index === active ? 0 : -1}
                      onClick={() => setActive(index)}
                      onKeyDown={(event) => {
                        const next =
                          event.key === 'ArrowRight'
                            ? (index + 1) % tabs.length
                            : event.key === 'ArrowLeft'
                              ? (index + tabs.length - 1) % tabs.length
                              : event.key === 'Home'
                                ? 0
                                : event.key === 'End'
                                  ? tabs.length - 1
                                  : null;
                        if (next !== null) {
                          event.preventDefault();
                          setActive(next);
                          document.getElementById(tabId(next))?.focus();
                        }
                      }}
                    >
                      {/* Fills the pill over six seconds, then hands over to the
                          next tab. A new one is mounted for each tab, so a click
                          starts it afresh; with reduced motion it never runs, and
                          the tabs stay where they are put. */}
                      {index === active && (
                        <span
                          className="tab-progress"
                          aria-hidden="true"
                          onAnimationEnd={() => setActive((index + 1) % tabs.length)}
                        />
                      )}
                      <tab.icon size={16} strokeWidth={1.6} />
                      {tab.label}
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div
              className="dashboard-frame"
              onMouseEnter={() => setHovered(true)}
              onMouseLeave={() => setHovered(false)}
              id={panelId}
              role="tabpanel"
              aria-labelledby={tabId(active)}
              tabIndex={0}
            >
              {tabs.map((tab, index) => (
                <img
                  key={tab.image}
                  className={`dashboard-image ${index === active ? 'is-active' : ''}`}
                  {...(index === active || loadRest ? screenshot(tab.image) : {})}
                  // The screenshots share one size; the frame takes its height from them.
                  width={1568}
                  height={726}
                  data-dark=""
                  alt={tab.alt}
                  aria-hidden={index !== active}
                />
              ))}
            </div>
          </div>
        </section>
        <CompanyRail />
      </main>
    </div>
  );
}
