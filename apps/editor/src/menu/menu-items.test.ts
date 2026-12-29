import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LEARN_MORE_GROUPS } from './menu-items';

/** The web app's routes, found by their page files — route groups like `(legal)` add no segment. */
function webRoutes(): Set<string> {
  const appDir = join(__dirname, '../../../web/src/app');
  const routes = new Set<string>();
  const walk = (dir: string, segments: string[]) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        const grouped = entry.name.startsWith('(') && entry.name.endsWith(')');
        walk(join(dir, entry.name), grouped ? segments : [...segments, entry.name]);
      } else if (entry.name === 'page.tsx') {
        routes.add(`/${segments.join('/')}`);
      }
    }
  };
  if (existsSync(appDir)) walk(appDir, []);
  return routes;
}

describe('LEARN_MORE_GROUPS', () => {
  it('links only to pages the web app serves', () => {
    const routes = webRoutes();
    const paths = LEARN_MORE_GROUPS.flat().flatMap((item) => (item.path ? [item.path] : []));

    expect(paths.length).toBeGreaterThan(0);
    expect(paths.filter((path) => !routes.has(path.split('#')[0]!))).toEqual([]);
  });

  it('points the usage policy at a section the terms still have', () => {
    const item = LEARN_MORE_GROUPS.flat().find(({ id }) => id === 'usagePolicy');
    const [page, section] = item!.path!.split('#');
    const terms = readFileSync(
      join(__dirname, '../../../web/src/app/(legal)/terms/page.tsx'),
      'utf8',
    );

    expect(page).toBe('/terms');
    expect(terms).toContain(`id: '${section}'`);
  });

  it('leaves no row without somewhere to go', () => {
    expect(LEARN_MORE_GROUPS.flat().filter((item) => !item.path && !item.action)).toEqual([]);
  });

  it('never gives a row both a page and an action', () => {
    expect(LEARN_MORE_GROUPS.flat().filter((item) => item.path && item.action)).toEqual([]);
  });
});
