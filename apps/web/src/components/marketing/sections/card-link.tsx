import type { ReactNode } from 'react';

/**
 * A card's title as its link, reaching over the whole card: anywhere on the
 * card opens the page, and a screen reader hears only the title. The card has
 * to be `relative`.
 */
export function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="outline-none after:absolute after:inset-0 after:z-10 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-[#4d84fd]"
    >
      {children}
    </a>
  );
}
