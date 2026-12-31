import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Eraser, Plus, Trash2 } from 'lucide-react';
import {
  canAddTableTrack,
  tableCellRect,
  tableLayout,
  withTableTrackAdded,
  withTableTrackCleared,
  withTableTrackRemoved,
  withTableTrackSize,
  type TableAxis,
  type TableShape,
} from '@canvasflow/canvas-engine';
import {
  InlineDropdownMenu,
  InlineDropdownMenuContent,
  InlineDropdownMenuItem,
  InlineDropdownMenuSeparator,
  InlineDropdownMenuTrigger,
} from '@/components/ui/inline-dropdown-menu';
import { cn } from '@/lib/utils';
import { useT } from '../i18n';
import type { Camera } from '../machine/tool-machine.types';

/** How far the handles reach past the table, on screen: what else floats by it keeps clear of this. */
export const TABLE_HANDLES_REACH = 36;

/** From the table's edge to the middle of a grip. */
const GRIP_OFFSET = 18;
/** How deep a grip answers, and how deep its bar is drawn. */
const GRIP_HIT = 22;
/** From the table's edge to the bar that adds a row or a column, and how thick that is. */
const BAR_OFFSET = 12;
const BAR_SIZE = 22;
/** How wide the strip along a line is that resizes by it. */
const LINE_HIT = 9;
/** On screen, the narrowest a row or column still has a grip of its own. */
const SMALLEST_GRIPPED = 16;
/** On screen, the smallest a table is still worked on by its handles. */
const SMALLEST_TABLE = 60;

interface TableHandlesProps {
  /** The one table selected, as it is drawn. */
  table: TableShape;
  /** The cell picked out in it, if one is. */
  cell: { readonly row: number; readonly column: number } | null;
  camera: Camera;
  color: string;
  /** Change the table; `during` is a drag that has not ended yet. */
  onChange: (
    tableId: string,
    edit: (table: TableShape) => TableShape | null,
    during?: boolean,
  ) => void;
  /** A drag is starting or has ended: whatever is in between is one step to undo. */
  onStep: () => void;
  genId: () => string;
  /** Where the menu portals. Outside `.cf-editor` its tokens are empty. */
  container: HTMLElement | null;
}

/**
 * What a selected table is worked on by: a bar along its right and bottom
 * edges that adds a column or a row, a grip over each column and beside each
 * row that opens what can be done with it, and every line between them, which
 * resizes when dragged.
 */
export function TableHandles({
  table,
  cell,
  camera,
  color,
  onChange,
  onStep,
  genId,
  container,
}: TableHandlesProps) {
  const t = useT();
  const [menu, setMenu] = useState<{ axis: TableAxis; index: number } | null>(null);
  const layout = tableLayout(table);
  const { zoom } = camera;
  const left = (table.x - camera.x) * zoom;
  const top = (table.y - camera.y) * zoom;
  const width = layout.width * zoom;
  const height = layout.height * zoom;
  const workable = width >= SMALLEST_TABLE && height >= SMALLEST_GRIPPED;

  const edgesOf = (axis: TableAxis) => (axis === 'column' ? layout.columnEdges : layout.rowEdges);
  const add = (axis: TableAxis, index: number) =>
    onChange(table.id, (it) => withTableTrackAdded(it, axis, index, genId()));

  const gripBox = (axis: TableAxis, index: number) => {
    const from = edgesOf(axis)[index]! * zoom;
    const size = (edgesOf(axis)[index + 1]! - edgesOf(axis)[index]!) * zoom;
    return axis === 'column'
      ? { left: left + from, top: top - GRIP_OFFSET - GRIP_HIT / 2, width: size, height: GRIP_HIT }
      : { left: left - GRIP_OFFSET - GRIP_HIT / 2, top: top + from, width: GRIP_HIT, height: size };
  };
  const nameOf = (axis: TableAxis, index: number) =>
    t(axis === 'column' ? 'tables.columnNumber' : 'tables.rowNumber', { number: index + 1 });

  const axes: readonly TableAxis[] = ['column', 'row'];
  const picked = cell && tableCellRect(table, cell.row, cell.column);
  // Its row or column may have gone, taken out by someone else.
  const opened = menu && menu.index < edgesOf(menu.axis).length - 1 ? menu : null;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-(--zIndex-wysiwyg) overflow-hidden"
      data-testid="table-handles"
    >
      {picked && (
        <div
          data-testid="table-cell-outline"
          className="absolute rounded-[3px]"
          style={{
            left: (picked.x - camera.x) * zoom,
            top: (picked.y - camera.y) * zoom,
            width: picked.width * zoom,
            height: picked.height * zoom,
            boxShadow: `inset 0 0 0 2px ${color}`,
          }}
        />
      )}

      {workable &&
        axes.map((axis) =>
          edgesOf(axis)
            .slice(1)
            .map((edge, index) => (
              <ResizeLine
                key={`${axis}-${index}`}
                axis={axis}
                color={color}
                style={
                  axis === 'column'
                    ? { left: left + edge * zoom - LINE_HIT / 2, top, width: LINE_HIT, height }
                    : { left, top: top + edge * zoom - LINE_HIT / 2, width, height: LINE_HIT }
                }
                size={edge - edgesOf(axis)[index]!}
                zoom={zoom}
                onStep={onStep}
                onSize={(size) =>
                  onChange(table.id, (it) => withTableTrackSize(it, axis, index, size), true)
                }
              />
            )),
        )}

      {workable &&
        axes.map((axis) =>
          edgesOf(axis)
            .slice(1)
            .map((_, index) => {
              const box = gripBox(axis, index);
              const long = axis === 'column' ? box.width : box.height;
              if (long < SMALLEST_GRIPPED) return null;
              const open = opened?.axis === axis && opened.index === index;
              return (
                <button
                  key={`${axis}-${index}`}
                  type="button"
                  aria-label={nameOf(axis, index)}
                  aria-haspopup="menu"
                  aria-expanded={open}
                  data-testid={`table-grip-${axis}-${index}`}
                  className="group pointer-events-auto absolute grid cursor-pointer place-items-center outline-none"
                  style={box}
                  onClick={() => setMenu({ axis, index })}
                >
                  <span
                    className={cn(
                      'rounded-full bg-neutral-400 transition-colors group-hover:bg-(--grip) group-focus-visible:bg-(--grip) dark:bg-neutral-500',
                      open && 'bg-(--grip) dark:bg-(--grip)',
                    )}
                    style={{
                      ['--grip' as string]: color,
                      ...(axis === 'column'
                        ? { width: Math.min(36, long * 0.6), height: 6 }
                        : { width: 6, height: Math.min(24, long * 0.6) }),
                    }}
                  />
                </button>
              );
            }),
        )}

      {workable && canAddTableTrack(table, 'column') && (
        <AddBar
          label={t('tables.addColumn')}
          testId="table-add-column"
          style={{ left: left + width + BAR_OFFSET, top, width: BAR_SIZE, height }}
          onPress={() => add('column', table.columns.length)}
        />
      )}
      {workable && canAddTableTrack(table, 'row') && (
        <AddBar
          label={t('tables.addRow')}
          testId="table-add-row"
          style={{ left, top: top + height + BAR_OFFSET, width, height: BAR_SIZE }}
          onPress={() => add('row', table.rows.length)}
        />
      )}

      {opened && (
        <TrackMenu
          key={`${opened.axis}-${opened.index}`}
          axis={opened.axis}
          anchor={gripBox(opened.axis, opened.index)}
          container={container}
          canAdd={canAddTableTrack(table, opened.axis)}
          onClose={() => setMenu(null)}
          onAdd={(after) => add(opened.axis, opened.index + (after ? 1 : 0))}
          onClear={() =>
            onChange(table.id, (it) => withTableTrackCleared(it, opened.axis, opened.index))
          }
          onRemove={() =>
            onChange(table.id, (it) => withTableTrackRemoved(it, opened.axis, opened.index))
          }
        />
      )}
    </div>
  );
}

/** One line of the table, dragged to resize what is before it. */
function ResizeLine({
  axis,
  color,
  style,
  size,
  zoom,
  onSize,
  onStep,
}: {
  axis: TableAxis;
  color: string;
  style: { left: number; top: number; width: number; height: number };
  /** How wide or tall what it resizes is drawn now, on the board. */
  size: number;
  zoom: number;
  onSize: (size: number) => void;
  onStep: () => void;
}) {
  const drag = useRef<{ at: number; size: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const at = (event: PointerEvent) => (axis === 'column' ? event.clientX : event.clientY);
  const end = () => {
    if (drag.current?.moved) onStep();
    drag.current = null;
    setDragging(false);
  };
  return (
    <div
      data-testid={`table-line-${axis}`}
      className={cn(
        'group pointer-events-auto absolute grid touch-none place-items-center',
        axis === 'column' ? 'cursor-col-resize' : 'cursor-row-resize',
      )}
      style={style}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { at: at(event), size, moved: false };
        setDragging(true);
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start) return;
        const by = at(event) - start.at;
        if (!start.moved) {
          if (Math.abs(by) < 2) return;
          start.moved = true;
          onStep();
        }
        onSize(start.size + by / zoom);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <span
        className={cn(
          'opacity-0 transition-opacity group-hover:opacity-100',
          axis === 'column' ? 'h-full w-[3px]' : 'h-[3px] w-full',
          dragging && 'opacity-100',
        )}
        style={{ backgroundColor: color }}
      />
    </div>
  );
}

function AddBar({
  label,
  testId,
  style,
  onPress,
}: {
  label: string;
  testId: string;
  style: { left: number; top: number; width: number; height: number };
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      data-testid={testId}
      className="pointer-events-auto absolute grid cursor-pointer place-items-center rounded-lg bg-neutral-950/5 text-neutral-600 outline-none hover:bg-neutral-950/10 hover:text-neutral-950 focus-visible:ring-2 focus-visible:ring-(--focus-highlight-color) dark:bg-neutral-50/7 dark:text-neutral-400 dark:hover:bg-neutral-50/15 dark:hover:text-neutral-50"
      style={style}
      onClick={onPress}
    >
      <Plus aria-hidden="true" className="size-4" />
    </button>
  );
}

/** What can be done with one row or column, opened by its grip. */
function TrackMenu({
  axis,
  anchor,
  container,
  canAdd,
  onClose,
  onAdd,
  onClear,
  onRemove,
}: {
  axis: TableAxis;
  anchor: { left: number; top: number; width: number; height: number };
  container: HTMLElement | null;
  canAdd: boolean;
  onClose: () => void;
  onAdd: (after: boolean) => void;
  onClear: () => void;
  onRemove: () => void;
}) {
  const t = useT();
  const column = axis === 'column';
  const row = (label: string, icon: ReactNode, run: () => void, className?: string) => (
    <InlineDropdownMenuItem icon={icon} onSelect={run} className={className}>
      {label}
    </InlineDropdownMenuItem>
  );
  return (
    <InlineDropdownMenu open onOpenChange={(open) => !open && onClose()}>
      {/* Stands where the grip is, for the menu to open by. */}
      <InlineDropdownMenuTrigger asChild>
        <span aria-hidden="true" className="pointer-events-none absolute" style={anchor} />
      </InlineDropdownMenuTrigger>
      <InlineDropdownMenuContent
        container={container}
        side={column ? 'bottom' : 'right'}
        align="start"
        sideOffset={4}
        collisionPadding={8}
        className="min-w-44"
        data-testid="table-track-menu"
      >
        {canAdd && (
          <>
            {row(
              column ? t('tables.insertLeft') : t('tables.insertAbove'),
              column ? <ArrowLeft /> : <ArrowUp />,
              () => onAdd(false),
            )}
            {row(
              column ? t('tables.insertRight') : t('tables.insertBelow'),
              column ? <ArrowRight /> : <ArrowDown />,
              () => onAdd(true),
            )}
            <InlineDropdownMenuSeparator />
          </>
        )}
        {row(t('tables.clearWords'), <Eraser />, onClear)}
        {row(
          column ? t('tables.deleteColumn') : t('tables.deleteRow'),
          <Trash2 />,
          onRemove,
          'text-red-600 dark:text-red-400',
        )}
      </InlineDropdownMenuContent>
    </InlineDropdownMenu>
  );
}
