import { describe, expect, it } from 'vitest';
import {
  shouldShowPanningHint,
  shouldShowWelcome,
  boardSeenWithContent,
  type PanningHintState,
  type WelcomeState,
} from './show-welcome';

const EMPTY_BOARD: WelcomeState = {
  ready: true,
  hadContent: false,
  activeTool: 'select',
  chromeHidden: false,
  readOnly: false,
  editingText: false,
};

describe('shouldShowWelcome', () => {
  it('shows on an empty board with the selection tool in hand', () => {
    expect(shouldShowWelcome(EMPTY_BOARD)).toBe(true);
  });

  it('waits for the board to load, so a full board never flashes it', () => {
    expect(shouldShowWelcome({ ...EMPTY_BOARD, ready: false })).toBe(false);
  });

  it('goes once the board has had anything on it', () => {
    expect(shouldShowWelcome({ ...EMPTY_BOARD, hadContent: true })).toBe(false);
  });

  it('steps aside while another tool is in hand', () => {
    expect(shouldShowWelcome({ ...EMPTY_BOARD, activeTool: 'rectangle' })).toBe(false);
    expect(shouldShowWelcome({ ...EMPTY_BOARD, activeTool: 'hand' })).toBe(false);
  });

  it('stays away in focus and view mode, for viewers, and while typing', () => {
    expect(shouldShowWelcome({ ...EMPTY_BOARD, chromeHidden: true })).toBe(false);
    expect(shouldShowWelcome({ ...EMPTY_BOARD, readOnly: true })).toBe(false);
    expect(shouldShowWelcome({ ...EMPTY_BOARD, editingText: true })).toBe(false);
  });
});

describe('shouldShowPanningHint', () => {
  const idle: PanningHintState = {
    phone: false,
    chromeHidden: false,
    activeTool: 'select',
    selectedCount: 0,
  };

  it('shows with the selection tool and nothing selected', () => {
    expect(shouldShowPanningHint(idle)).toBe(true);
  });

  it('is not shown on a phone, with the chrome away, or with something selected', () => {
    expect(shouldShowPanningHint({ ...idle, phone: true })).toBe(false);
    expect(shouldShowPanningHint({ ...idle, chromeHidden: true })).toBe(false);
    expect(shouldShowPanningHint({ ...idle, selectedCount: 1 })).toBe(false);
    expect(shouldShowPanningHint({ ...idle, activeTool: 'rectangle' })).toBe(false);
  });
});

describe('boardSeenWithContent', () => {
  it('remembers the board once it has had content, after that content is deleted', () => {
    let seenOn = boardSeenWithContent(null, 'a', false);
    expect(seenOn).toBeNull();
    seenOn = boardSeenWithContent(seenOn, 'a', true);
    expect(seenOn).toBe('a');
    seenOn = boardSeenWithContent(seenOn, 'a', false);
    expect(seenOn).toBe('a');
  });

  it('starts over on another board', () => {
    const seenOn = boardSeenWithContent('a', 'b', false);
    expect(seenOn === 'b').toBe(false);
  });
});
