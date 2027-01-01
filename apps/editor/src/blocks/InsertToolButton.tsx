import { useRef, type ComponentProps, type KeyboardEvent } from 'react';
import { Calendar, CodeXml, Minus, TextQuote, type LucideIcon } from 'lucide-react';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { menuButtonRowClasses, MenuGlide } from '@/components/ui/menu-look';
import { cn } from '@/lib/utils';
import { InsertIcon } from '../assets/icons';
import { useT } from '../i18n';
import { INSERT_NAMES, INSERTS, type InsertKind } from './block-ops';
import '../toolbar/ShapesPicker.css';

export const INSERT_ICONS: Readonly<Record<InsertKind, LucideIcon>> = {
  code: CodeXml,
  quote: TextQuote,
  divider: Minus,
  date: Calendar,
};

/** What the toolbar needs from the board to insert something. */
export interface InsertToolProps {
  /** Whether the menu is up. The board's, so the shortcut opens it too. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (kind: InsertKind) => void;
}

/** The + at the end of the toolbar, and the menu it opens. */
export function InsertToolButton({
  open,
  onOpenChange,
  onPick,
  container,
}: InsertToolProps & { container: HTMLElement | null }) {
  const t = useT();
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        className="cf-shapes-picker__trigger"
        data-open={open || undefined}
        aria-label={t('tools.insert')}
        aria-keyshortcuts="/"
        aria-haspopup="menu"
        data-testid="toolbar-insert"
      >
        <InsertIcon aria-hidden="true" />
      </PopoverTrigger>
      <InsertMenu container={container} onPick={onPick} />
    </Popover>
  );
}

/** The same menu for a toolbar with no room for the +, opened over the middle of the bar. */
export function InsertToolMenu({
  open,
  onOpenChange,
  onPick,
  container,
}: InsertToolProps & { container: HTMLElement | null }) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>
        <span aria-hidden="true" className="pointer-events-none absolute inset-0" />
      </PopoverAnchor>
      <InsertMenu
        container={container}
        onPick={onPick}
        // The list this was picked from is closing at the same moment, and the
        // focus it lets go of is not a press somewhere else.
        onFocusOutside={(event) => event.preventDefault()}
      />
    </Popover>
  );
}

function InsertMenu({
  container,
  onPick,
  onFocusOutside,
}: {
  container: HTMLElement | null;
  onPick: (kind: InsertKind) => void;
  onFocusOutside?: ComponentProps<typeof PopoverContent>['onFocusOutside'];
}) {
  const t = useT();
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    event.stopPropagation();
    const at = rows.current.findIndex((row) => row === document.activeElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    rows.current[(at + step + INSERTS.length) % INSERTS.length]?.focus();
  };
  return (
    <PopoverContent
      container={container}
      onFocusOutside={onFocusOutside}
      onKeyDown={onKeyDown}
      role="menu"
      aria-label={t('tools.insert')}
      side="top"
      align="center"
      sideOffset={10}
      collisionPadding={8}
      // The dock's own surface, as the shapes grid has.
      className="relative flex w-44 flex-col gap-0.5 rounded-2xl border-(--dock-border-color) bg-(--dock-bg-color) p-1.5 text-(--text-primary-color) shadow-none backdrop-blur-xl backdrop-saturate-150"
      data-testid="insert-menu"
    >
      <MenuGlide follow="pointer" />
      {INSERTS.map((kind, i) => {
        const Icon = INSERT_ICONS[kind];
        return (
          <button
            key={kind}
            ref={(node) => {
              rows.current[i] = node;
            }}
            type="button"
            role="menuitem"
            className={cn(
              menuButtonRowClasses,
              // Lit by the gliding highlight instead of each row lighting itself.
              'justify-start gap-2.5 hover:bg-transparent focus-visible:bg-transparent dark:hover:bg-transparent dark:focus-visible:bg-transparent pointer-coarse:min-h-10',
            )}
            onClick={() => onPick(kind)}
            data-testid={`insert-${kind}`}
          >
            <Icon aria-hidden="true" className="size-4" />
            {t(INSERT_NAMES[kind])}
          </button>
        );
      })}
    </PopoverContent>
  );
}
