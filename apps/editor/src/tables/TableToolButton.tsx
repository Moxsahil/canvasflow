import { Popover, PopoverAnchor, PopoverTrigger } from '@/components/ui/popover';
import { TableIcon } from '../assets/icons';
import { useT } from '../i18n';
import { TablePickerContent, type TableSize } from './TablePicker';
import '../toolbar/ShapesPicker.css';

/** What the toolbar needs from the board to put a table down. */
export interface TableToolProps {
  /** Whether the size grid is up. The board's, so the shortcut opens it too. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A size was picked: put a table of it on the board. */
  onPick: (size: TableSize) => void;
}

/**
 * The table tool's slot: a button that opens the size grid. The tool is never
 * the one in hand — picking a size puts the table down and is the whole errand.
 */
export function TableToolButton({
  open,
  onOpenChange,
  onPick,
  container,
}: TableToolProps & { container: HTMLElement | null }) {
  const t = useT();
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        className="cf-shapes-picker__trigger"
        data-open={open || undefined}
        aria-label={t('tools.table')}
        aria-keyshortcuts="J"
        data-testid="toolbar-table"
      >
        <TableIcon aria-hidden="true" />
        <span className="cf-shapes-picker__more" aria-hidden="true" />
      </PopoverTrigger>
      <TablePickerContent container={container} onPick={onPick} />
    </Popover>
  );
}

/**
 * The size grid for a toolbar with no table slot in its row, where the tool is
 * picked from the overflow list: opened over the middle of the bar.
 */
export function TableToolGrid({
  open,
  onOpenChange,
  onPick,
  container,
}: TableToolProps & { container: HTMLElement | null }) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {/* Out of the row's flow, which spreads its tools evenly on a phone. */}
      <PopoverAnchor asChild>
        <span aria-hidden="true" className="pointer-events-none absolute inset-0" />
      </PopoverAnchor>
      <TablePickerContent
        container={container}
        onPick={onPick}
        // The list this was picked from is closing at the same moment, and the
        // focus it lets go of is not a press somewhere else.
        onFocusOutside={(event) => event.preventDefault()}
      />
    </Popover>
  );
}
