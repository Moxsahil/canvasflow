import type { ReactNode } from 'react';

/**
 * The editor's tooltip look, shared by every kind of tooltip there is: a small
 * bordered sheet a shade off the panels, so it reads over one as well as over
 * the board. No arrow and no shadow, like the rest of the chrome.
 */
export const tooltipClasses =
  'rounded-lg border border-(--tooltip-border-color) bg-(--tooltip-bg) text-xs font-medium text-(--tooltip-fg)';

const NAMED_KEYS = new Set(['Esc', 'Enter', 'Delete', 'Space', 'Tab']);
const isShortcut = (text: string) =>
  !/\s/.test(text) && (text.length === 1 || /^[⌘⌥⇧⌃]|.\+./.test(text) || NAMED_KEYS.has(text));

/** "Hide sidebar · Ctrl+B" as its words and its keys. Words with no keys come back whole. */
export function splitShortcut(text: string): { words: string; keys: string | null } {
  const at = text.lastIndexOf(' · ');
  if (at > 0 && isShortcut(text.slice(at + 3))) {
    return { words: text.slice(0, at), keys: text.slice(at + 3) };
  }
  return { words: text, keys: null };
}

/** A tooltip's words, with the shortcut they end in set quietly after them. */
export function TooltipText({ children }: { children: string }): ReactNode {
  const { words, keys } = splitShortcut(children);
  if (keys === null) return words;
  return (
    <>
      {words}
      <span className="ml-2 font-normal whitespace-nowrap text-(--tooltip-muted)">{keys}</span>
    </>
  );
}
