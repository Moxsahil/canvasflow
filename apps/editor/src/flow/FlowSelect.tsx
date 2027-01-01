import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MenuGlide, menuRowClasses, menuSurfaceClasses } from '@/components/ui/menu-look';
import { ScrollThumb } from '@/components/ui/scroll-thumb';
import { chipClasses, mutedText, wellOpenClasses } from '../properties/inspector';

export interface FlowSelectOption<T extends string | number> {
  readonly value: T;
  readonly label: string;
  /** Before the name, on the chip and in the list. */
  readonly icon?: ReactNode;
}

/** Keys typed closer together than this spell one word. */
const TYPING_MS = 800;

interface FlowSelectProps<T extends string | number> {
  /** What is being chosen, for the screen reader and the list's name. */
  label: string;
  value: T;
  options: readonly FlowSelectOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  /** The chip's width, when not the style panel's value column's. */
  width?: string;
  /** Off for a list that scrolls without showing a bar. */
  scrollBar?: boolean;
  testId?: string;
}

/**
 * A choice from a short list, as the style panel's font control makes one:
 * the choice in effect on a chip, opening the editor's own menu of the rest,
 * the highlight gliding from row to row by pointer or by the arrow keys.
 *
 * Typing the start of a name goes to it.
 *
 * The list is portalled to the editor root, so the bar or panel it opens from
 * never clips it, and it still wears the editor's theme. Keys pressed in it
 * are its own, Escape included: none of them reaches the board.
 */
export function FlowSelect<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  width,
  scrollBar = true,
  testId,
}: FlowSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const current = options.find((option) => option.value === value);

  /** Move the highlight by key, bringing its row into view. */
  const moveTo = (index: number) => {
    const next = Math.max(0, Math.min(options.length - 1, index));
    setActive(next);
    listRef.current
      ?.querySelectorAll<HTMLElement>('[role="option"]')
      [next]?.scrollIntoView({ block: 'nearest' });
  };

  const pick = (option: FlowSelectOption<T>) => {
    onChange(option.value);
    setOpen(false);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    // Kept from the board, whose shortcuts would otherwise act on them.
    event.stopPropagation();
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveTo(active + (event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      moveTo(event.key === 'Home' ? 0 : options.length - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const chosen = options[active];
      if (chosen) pick(chosen);
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const last = typed.current;
      const text = event.timeStamp - last.at < TYPING_MS ? last.text + event.key : event.key;
      typed.current = { text, at: event.timeStamp };
      const found = options.findIndex((option) =>
        option.label.toLocaleLowerCase().startsWith(text.toLocaleLowerCase()),
      );
      if (found >= 0) moveTo(found);
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next)
          setActive(
            Math.max(
              0,
              options.findIndex((option) => option.value === value),
            ),
          );
      }}
    >
      <PopoverTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          aria-label={`${label}: ${current?.label ?? ''}`}
          aria-haspopup="listbox"
          data-testid={testId}
          className={cn(
            chipClasses,
            width,
            open && wellOpenClasses,
            disabled && 'cursor-default opacity-60',
          )}
        >
          {current?.icon}
          <span className="min-w-0 flex-1 truncate">{current?.label}</span>
          <ChevronDown aria-hidden="true" className={cn('size-3 shrink-0', mutedText)} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        container={triggerRef.current?.closest<HTMLElement>('.cf-editor')}
        // Straight down from the chip, its right edge on the chip's, as a
        // select's list drops from its field. Up, if there is no room below.
        side="bottom"
        align="end"
        sideOffset={4}
        collisionPadding={8}
        aria-label={label}
        className={cn(
          menuSurfaceClasses,
          'w-auto min-w-(--radix-popover-trigger-width) p-0 text-xs shadow-none data-[state=open]:animate-none',
        )}
        // Opened from inside a style popover, and part of it: a press in here
        // must not read as a press away from that one.
        data-inspector-nested=""
        onKeyDown={onKeyDown}
        // Escape closes the list and goes no further. Caught where the list
        // first hears it, since the list is gone before the key could reach
        // `onKeyDown` — and the board would take it as leaving the flow.
        onEscapeKeyDown={(event) => event.stopPropagation()}
        onOpenAutoFocus={(event) => {
          // Onto the list, so the arrow keys move through it straight away.
          event.preventDefault();
          const list = listRef.current;
          list?.focus({ preventScroll: true });
          list
            ?.querySelector<HTMLElement>('[aria-selected="true"]')
            ?.scrollIntoView({ block: 'center' });
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      >
        <div className="relative">
          <div
            ref={listRef}
            role="listbox"
            tabIndex={-1}
            aria-label={label}
            className="relative max-h-64 scroll-py-1 overflow-y-auto p-1 outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <MenuGlide />
            {options.map((option, index) => {
              const selected = option.value === value;
              return (
                <button
                  key={String(option.value)}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  tabIndex={-1}
                  // Lit by the gliding highlight, which follows this mark from
                  // row to row — by pointer or by the arrow keys.
                  data-highlighted={index === active ? '' : undefined}
                  data-testid={testId ? `${testId}-option` : undefined}
                  data-value={String(option.value)}
                  className={cn(menuRowClasses, 'min-h-[26px] py-1 text-left text-[12px]')}
                  onPointerMove={() => setActive(index)}
                  onClick={() => pick(option)}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {option.icon}
                    <span className="truncate tabular-nums">{option.label}</span>
                  </span>
                  {selected && <Check aria-hidden="true" className="size-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
          {scrollBar && <ScrollThumb target={listRef} />}
        </div>
      </PopoverContent>
    </Popover>
  );
}
