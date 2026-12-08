/** The cookie the sidebar writes on every toggle. Named to match it exactly. */
const SIDEBAR_COOKIE_NAME = 'sidebar_state';

/**
 * Whether the sidebar was left open, so a reload brings it back as it was.
 *
 * The sidebar persists its own state to a cookie but never reads one — the
 * component is built for a server that can read it and pass `defaultOpen` in.
 * Nothing renders on a server here, so the read happens on the client instead.
 *
 * Defaults to collapsed: this is a canvas app, and the board should have the
 * window until someone asks for the menu.
 */
export function readSidebarState(): boolean {
  if (typeof document === 'undefined') return false;

  return document.cookie.split('; ').some((entry) => entry === `${SIDEBAR_COOKIE_NAME}=true`);
}

/** The runs of boards in the sidebar that fold away under their heading. */
export type SidebarSection = 'pinned' | 'recents';

/** Which of them were last left folded, kept with the editor's other choices. */
const FOLDED_KEY = 'cf:sidebar-folded';

/** The sections folded away when the sidebar was last used; none at first. */
export function readFoldedSections(): ReadonlySet<SidebarSection> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(FOLDED_KEY) ?? '[]');
    if (!Array.isArray(stored)) return new Set();
    return new Set(
      stored.filter((it): it is SidebarSection => it === 'pinned' || it === 'recents'),
    );
  } catch {
    // No storage here, or something else's value under the key: nothing folded.
    return new Set();
  }
}

export function storeFoldedSections(folded: ReadonlySet<SidebarSection>): void {
  try {
    localStorage.setItem(FOLDED_KEY, JSON.stringify([...folded]));
  } catch {
    // Folding still works for this visit; it just won't be remembered.
  }
}
