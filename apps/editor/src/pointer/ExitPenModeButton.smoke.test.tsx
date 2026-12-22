import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ExitPenModeButton } from './ExitPenModeButton';

describe('ExitPenModeButton', () => {
  it('says what it does, at the top left of the board', () => {
    const html = renderToString(<ExitPenModeButton onExit={() => {}} belowTopRow={false} />);
    expect(html).toContain('Exit pen mode');
    expect(html).toContain('left-4');
    expect(html).toContain('top-4');
  });

  it('steps under a phone’s top bar', () => {
    const html = renderToString(<ExitPenModeButton onExit={() => {}} belowTopRow />);
    expect(html).toContain('top-16');
  });
});
