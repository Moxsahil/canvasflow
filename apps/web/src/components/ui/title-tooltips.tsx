'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import { TooltipText, tooltipClasses } from './tooltip-look';
import { tooltipPlacement } from './tooltip-placement';

/** How long the pointer rests on something before it is named. */
const DELAY = 450;
/** Going from one thing to the next this soon after, the next is named at once. */
const STILL_READING = 300;

interface Tip {
  readonly target: Element;
  readonly text: string;
  readonly pointerX: number | null;
  /** Follows straight on from another, so it does not fade in again. */
  readonly next: boolean;
}

/** Whether any of the words in an element are cut off with an ellipsis. */
const isCutOff = (element: Element) =>
  [element, ...element.querySelectorAll('*')].some(
    (each) => each instanceof HTMLElement && each.scrollWidth > each.clientWidth + 1,
  );

/** A frame's title is its name for a screen reader, not a hint. */
const hasTitle = (element: Element) =>
  element.hasAttribute('title') && element.tagName !== 'IFRAME';

/**
 * Draws every `title` on the page in the editor's own tooltip, in place of the
 * browser's. Rendered once a page: a control asks for a tooltip by having a
 * `title`, as it would anywhere.
 *
 * The browser's is kept away by emptying the attribute of whatever is under the
 * pointer, and of everything around it, for as long as the pointer is there.
 * Emptied rather than removed, so a title React changes or takes away in the
 * meantime can be told from one that was put aside here.
 */
export function TitleTooltips() {
  const [tip, setTip] = useState<Tip | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    /** The titles put aside, and whether a name was lent to stand in for one. */
    const held = new Map<Element, { text: string; named: boolean }>();
    let target: Element | null = null;
    let pointerX: number | null = null;
    let showing = false;
    let hiddenAt = -Infinity;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const hold = (element: Element) => {
      const text = element.getAttribute('title') ?? '';
      // For a control with no other name, so it does not lose it meanwhile.
      const named =
        !element.hasAttribute('aria-label') &&
        !element.hasAttribute('aria-labelledby') &&
        element.textContent?.trim() === '';
      if (named) element.setAttribute('aria-label', text);
      element.setAttribute('title', '');
      held.set(element, { text, named });
    };
    const release = (element: Element) => {
      const was = held.get(element);
      if (!was) return;
      held.delete(element);
      if (element.getAttribute('title') === '') element.setAttribute('title', was.text);
      if (was.named) element.removeAttribute('aria-label');
    };

    const hide = () => {
      clearTimeout(timer);
      if (!showing) return;
      showing = false;
      hiddenAt = performance.now();
      setTip(null);
    };

    const show = (element: Element) => {
      const text = (held.get(element)?.text ?? element.getAttribute('title') ?? '').trim();
      if (!text || !element.isConnected) return;
      // Its menu is open, and says more than its name.
      if (element.matches('[aria-haspopup][aria-expanded="true"]')) return;
      // The same words are there to be read already.
      if (element.textContent?.trim() === text && !isCutOff(element)) return;
      showing = true;
      setTip({
        target: element,
        text,
        pointerX,
        next: performance.now() - hiddenAt < STILL_READING,
      });
    };

    const aim = (element: Element | null) => {
      if (element === target) return;
      target = element;
      hide();
      if (!element) return;
      const wait = performance.now() - hiddenAt < STILL_READING ? 0 : DELAY;
      timer = setTimeout(() => show(element), wait);
    };

    const onPointerOver = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const around: Element[] = [];
      for (
        let element = event.target instanceof Element ? event.target : null;
        element;
        element = element.parentElement
      ) {
        if (held.has(element) || hasTitle(element)) around.push(element);
      }
      for (const element of [...held.keys()]) if (!around.includes(element)) release(element);
      for (const element of around) if (!held.has(element)) hold(element);
      pointerX = event.clientX;
      // A pencil hovers over whatever it is writing on, and a held button is a drag.
      if (event.pointerType === 'mouse' && event.buttons === 0) aim(around[0] ?? null);
    };
    const onPointerMove = (event: PointerEvent) => {
      pointerX = event.clientX;
    };
    const onPointerOut = (event: PointerEvent) => {
      if (event.relatedTarget === null) leave();
    };
    const leave = () => {
      aim(null);
      for (const element of [...held.keys()]) release(element);
    };

    // From the keyboard only: a click focuses what it lands on as well.
    const onFocusIn = (event: FocusEvent) => {
      const element = event.target instanceof Element ? event.target : null;
      if (!element?.matches(':focus-visible') || !(held.has(element) || hasTitle(element))) return;
      pointerX = null;
      aim(element);
    };
    const onFocusOut = (event: FocusEvent) => {
      if (event.target === target && !held.has(event.target as Element)) aim(null);
    };

    const observer = new MutationObserver((changes) => {
      for (const { type, target: changed } of changes) {
        if (type !== 'attributes' || !(changed instanceof Element)) continue;
        const was = held.get(changed);
        const title = changed.getAttribute('title');
        if (!was || title === '') continue;
        // Changed under the pointer: put aside again, and shown if it was. Taken
        // away altogether, it is not to be put back.
        release(changed);
        if (title === null) {
          if (changed === target) aim(null);
          continue;
        }
        hold(changed);
        if (changed === target && showing) {
          setTip((shown) => shown && { ...shown, text: title });
        }
      }
      if (target && !target.isConnected) aim(null);
      for (const element of [...held.keys()]) if (!element.isConnected) release(element);
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['title'],
    });

    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointermove', onPointerMove, { capture: true, passive: true });
    document.addEventListener('pointerout', onPointerOut, true);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    // Acted on or scrolled away, it has been read. It stays away until the
    // pointer comes back to it.
    const hiding = ['pointerdown', 'keydown', 'wheel', 'scroll'] as const;
    for (const name of hiding) {
      document.addEventListener(name, hide, { capture: true, passive: true });
    }
    window.addEventListener('blur', leave);
    window.addEventListener('resize', hide);
    return () => {
      leave();
      observer.disconnect();
      document.removeEventListener('pointerover', onPointerOver, true);
      document.removeEventListener('pointermove', onPointerMove, true);
      document.removeEventListener('pointerout', onPointerOut, true);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      for (const name of hiding) document.removeEventListener(name, hide, true);
      window.removeEventListener('blur', leave);
      window.removeEventListener('resize', hide);
    };
  }, []);

  // Placed before it is painted, once its size is known.
  useLayoutEffect(() => {
    const element = box.current;
    if (!tip || !element) return;
    // The board on the page is a window of its own: nothing hangs out of its foot.
    const board = tip.target.closest('[data-board]');
    const foot = board?.getBoundingClientRect().bottom ?? Infinity;
    const { left, top } = tooltipPlacement(
      tip.target.getBoundingClientRect(),
      { width: element.offsetWidth, height: element.offsetHeight },
      { width: window.innerWidth, height: Math.min(window.innerHeight, foot) },
      tip.pointerX,
    );
    element.style.left = `${left}px`;
    element.style.top = `${top}px`;
  }, [tip]);

  return (
    tip &&
    createPortal(
      <div
        ref={box}
        // The control has the same words as its own name or description.
        aria-hidden="true"
        data-testid="tooltip"
        className={cn(
          tooltipClasses,
          'pointer-events-none fixed top-0 left-0 z-100 w-max max-w-64 px-2 py-1 leading-4 wrap-break-word',
          !tip.next && 'animate-[cf-tooltip-in_120ms_ease-out] motion-reduce:animate-none',
        )}
      >
        <TooltipText>{tip.text}</TooltipText>
      </div>,
      document.body,
    )
  );
}
