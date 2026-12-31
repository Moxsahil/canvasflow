import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ListChoice } from './PropertiesPanel';
import { ListRow } from './ListRow';

function checked(value: ListChoice['value']): string[] {
  const html = renderToString(<ListRow list={{ value, onChange: () => {} }} />);
  return [...html.matchAll(/aria-checked="true" aria-label="([^"]+)"/g)].map((match) => match[1]!);
}

describe('ListRow', () => {
  it('marks the kind of list the words are in, and none for a mix', () => {
    expect(checked('none')).toEqual(['No list']);
    expect(checked('check')).toEqual(['Checklist']);
    expect(checked(null)).toEqual([]);
  });

  it('names the keys that do the same', () => {
    const html = renderToString(<ListRow list={{ value: 'none', onChange: () => {} }} />);
    expect(html).toMatch(/title="Bulleted list · [^"]*8"/);
    expect(html).toContain('title="No list"');
  });
});
