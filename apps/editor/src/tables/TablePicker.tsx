import { useRef, useState, type ComponentProps, type KeyboardEvent } from 'react';
import { PopoverContent } from '@/components/ui/popover';
import { useT } from '../i18n';
import { GRID_COLUMNS, GRID_ROWS } from './table-ops';
import './TablePicker.css';

export interface TableSize {
  readonly columns: number;
  readonly rows: number;
}

const KEY_STEPS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * The size grid the table tool opens: slide over it to the size wanted and
 * press. The arrow keys do the same, starting from its corner.
 *
 * A popover's content, for whatever slot opens it to wrap.
 */
export function TablePickerContent({
  container,
  onPick,
  onFocusOutside,
}: {
  /** Where the grid portals. Outside `.cf-editor` its tokens are empty. */
  container: HTMLElement | null;
  onPick: (size: TableSize) => void;
  onFocusOutside?: ComponentProps<typeof PopoverContent>['onFocusOutside'];
}) {
  const t = useT();
  return (
    <PopoverContent
      container={container}
      onFocusOutside={onFocusOutside}
      side="top"
      align="center"
      sideOffset={10}
      collisionPadding={8}
      // The dock's own surface, as the shapes grid has.
      className="flex w-auto flex-col gap-1 rounded-2xl border-(--dock-border-color) bg-(--dock-bg-color) p-2 text-(--text-primary-color) shadow-none backdrop-blur-xl backdrop-saturate-150"
      aria-label={t('tables.chooseSize')}
      data-testid="table-picker"
    >
      <SizeGrid onPick={onPick} />
    </PopoverContent>
  );
}

/** The grid itself, apart so that each opening starts it from its corner. */
function SizeGrid({ onPick }: { onPick: (size: TableSize) => void }) {
  const t = useT();
  const gridRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<TableSize>({ columns: 1, rows: 1 });

  const onKeyDown = (event: KeyboardEvent) => {
    const step = KEY_STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const next = {
      columns: Math.max(1, Math.min(GRID_COLUMNS, size.columns + step[0])),
      rows: Math.max(1, Math.min(GRID_ROWS, size.rows + step[1])),
    };
    setSize(next);
    gridRef.current
      ?.querySelectorAll('button')
      [(next.rows - 1) * GRID_COLUMNS + next.columns - 1]?.focus();
  };

  const nameOf = ({ columns, rows }: TableSize) => t('tables.size', { columns, rows });

  return (
    <>
      <div
        ref={gridRef}
        className="cf-table-picker__grid"
        role="group"
        aria-label={t('tables.chooseSize')}
        onKeyDown={onKeyDown}
      >
        {Array.from({ length: GRID_ROWS * GRID_COLUMNS }, (_, index) => {
          const at = {
            columns: (index % GRID_COLUMNS) + 1,
            rows: Math.floor(index / GRID_COLUMNS) + 1,
          };
          return (
            <button
              key={index}
              type="button"
              // One stop for Tab; the arrows do the rest.
              tabIndex={at.columns === size.columns && at.rows === size.rows ? 0 : -1}
              className="cf-table-picker__cell"
              data-lit={(at.columns <= size.columns && at.rows <= size.rows) || undefined}
              aria-label={nameOf(at)}
              data-testid={`table-size-${at.columns}x${at.rows}`}
              onPointerEnter={() => setSize(at)}
              onFocus={() => setSize(at)}
              onClick={() => onPick(at)}
            />
          );
        })}
      </div>
      <p className="cf-table-picker__name" aria-live="polite">
        {nameOf(size)}
      </p>
    </>
  );
}
