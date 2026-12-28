/**
 * A link that joins the slides being presented on a board: the board's own
 * address with `?present=1`. Opened while someone presents, it follows their
 * slides straight away rather than offering to; opened before they start, it
 * joins them when they do. It opens nothing anyone could not open already.
 */

export const PRESENT_PARAM = 'present';

/** The presentation link for the board at `boardUrl`: its address, and nothing else on it. */
export function presentationLinkFor(boardUrl: string | URL): string {
  const url = new URL(boardUrl);
  url.search = '';
  url.hash = '';
  url.searchParams.set(PRESENT_PARAM, '1');
  return url.href;
}

/** Whether `link` is a presentation link. */
export function isPresentationLink(link: string | URL): boolean {
  try {
    return new URL(link).searchParams.has(PRESENT_PARAM);
  } catch {
    return false;
  }
}

/** The same address without the part that joins, once it has been acted on. */
export function withoutPresentationLink(link: string | URL): string {
  const url = new URL(link);
  url.searchParams.delete(PRESENT_PARAM);
  return url.href;
}
