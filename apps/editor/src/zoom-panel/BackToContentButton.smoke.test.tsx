import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BackToContentButton } from './BackToContentButton';

describe('BackToContentButton', () => {
  it('says where it leads, centred at the top of the board', () => {
    const html = renderToString(<BackToContentButton onSelect={() => {}} belowTopRow={false} />);
    expect(html).toContain('Back to content');
    expect(html).toContain('left-1/2');
    expect(html).toContain('top-4');
  });

  it('steps under the top row where the board is too narrow to share it', () => {
    const html = renderToString(<BackToContentButton onSelect={() => {}} belowTopRow />);
    expect(html).toContain('top-16');
  });
});
