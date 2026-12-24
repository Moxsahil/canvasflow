import { useEffect, useRef } from 'react';

/** Clears a row's own highlight, for a row the glide paints instead. */
export const glideRowClasses =
  'hover:bg-transparent active:bg-transparent data-[active=true]:bg-transparent data-[state=open]:bg-transparent data-[state=open]:hover:bg-transparent';

/**
 * The same, for every row inside the element that carries it — the sidebar's
 * whole scroll, whose rows are drawn by several components and passed in by
 * others, so no row has to remember to opt in.
 */
export const glideAreaClasses =
  '[&_[data-sidebar=menu-button]:hover]:bg-transparent [&_[data-sidebar=menu-button]:active]:bg-transparent [&_[data-sidebar=menu-button][data-active=true]]:bg-transparent [&_[data-sidebar=menu-button][data-state=open]]:bg-transparent';

/** The row a pointer or focus is on, if it is one the glide may stand on. */
function rowOf(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const row = target
    .closest('[data-sidebar="menu-item"]')
    ?.querySelector<HTMLElement>('[data-sidebar="menu-button"]');
  // A row that does nothing now is not one to point at.
  if (!row || row.matches(':disabled, [aria-disabled="true"]')) return null;
  return row;
}

/** Somewhere to type: the glide gets out of the way rather than stay behind it. */
function isField(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('input, textarea') !== null;
}

/**
 * One highlight for the rows around it: it glides to whichever row the pointer
 * or focus is on, and settles back when they leave — on a row whose menu is
 * open, or else on the open board. Goes first in what it covers, so the rows
 * paint over it; that has to be positioned.
 *
 * It covers everything in its parent, across lists: crossing a heading or the
 * gap between two lists leaves it where it was, so moving from the menu's rows
 * to the boards under them glides all the way rather than dropping back and
 * starting again. A row being dragged carries its own highlight, and the glide
 * steps aside while it does.
 */
export function BoardGlide({ as: Tag = 'li' }: { as?: 'li' | 'div' }) {
  const glide = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = glide.current;
    const area = el?.parentElement;
    if (!el || !area) return;

    let hovered: HTMLElement | null = null;
    let shown = false;

    const hide = () => {
      shown = false;
      el.style.opacity = '0';
    };

    const settled = () =>
      area.querySelector<HTMLElement>(
        '[data-sidebar="menu-item"]:has([data-state="open"]) [data-sidebar="menu-button"]',
      ) ?? area.querySelector<HTMLElement>('[data-sidebar="menu-button"][data-active="true"]');

    const place = () => {
      if (area.querySelector('[data-dragging]')) return hide();
      const row = (hovered?.isConnected ? hovered : null) ?? settled();
      if (!row) return hide();
      const box = row.getBoundingClientRect();
      const frame = area.getBoundingClientRect();
      // Arriving from nothing it appears in place, rather than sliding in from
      // wherever it last was.
      if (!shown) el.style.transition = 'none';
      el.style.width = `${box.width}px`;
      el.style.height = `${box.height}px`;
      el.style.transform = `translate(${box.left - frame.left + area.scrollLeft - area.clientLeft}px, ${box.top - frame.top + area.scrollTop - area.clientTop}px)`;
      if (!shown) {
        void el.offsetHeight;
        el.style.transition = '';
      }
      el.style.opacity = '1';
      shown = true;
    };

    const enter = (event: Event) => {
      const row = rowOf(event.target);
      if (row) hovered = row;
      else if (isField(event.target)) hovered = null;
      // Anything else — a heading, the gap between lists — leaves it be.
      place();
    };
    const leave = () => {
      hovered = null;
      place();
    };
    const blur = (event: FocusEvent) => {
      // Focus moving to another row lands through focusin; only leaving
      // altogether settles it.
      if (!(event.relatedTarget instanceof Node) || !area.contains(event.relatedTarget)) leave();
    };

    area.addEventListener('pointerover', enter);
    area.addEventListener('pointerleave', leave);
    area.addEventListener('focusin', enter);
    area.addEventListener('focusout', blur);
    const changes = new MutationObserver(place);
    changes.observe(area, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-active', 'data-state', 'data-dragging'],
    });
    // The area changing width under the rows, as when its scroll bar comes.
    const resize = new ResizeObserver(place);
    resize.observe(area);
    place();

    return () => {
      area.removeEventListener('pointerover', enter);
      area.removeEventListener('pointerleave', leave);
      area.removeEventListener('focusin', enter);
      area.removeEventListener('focusout', blur);
      changes.disconnect();
      resize.disconnect();
    };
  }, []);

  return (
    <Tag
      ref={(node: HTMLElement | null) => {
        glide.current = node;
      }}
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 rounded-md bg-sidebar-accent opacity-0 transition-[transform,opacity,width,height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
    />
  );
}
