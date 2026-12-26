'use client';

import { useCallback, useRef, useState } from 'react';
import { GEO_KINDS, type GeoKind } from '@canvasflow/canvas-engine';
import { ArrowUpRight, Minus, Plus, Redo2, Scan, Trash2, Undo2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WHITEBOARD_HREF } from '@/lib/whiteboard';
import { ChevronUpIcon, GEO_ICONS, LockIcon, UnlockIcon } from './board-icons';
import { BAR, BAR_BUTTON, BUTTON_ON, FOCUS } from './board-look';
import { MAX_ZOOM, MIN_ZOOM } from './board-shapes';
import {
  BEHIND_CHEVRON,
  EDITOR_ONLY,
  GEO_LABELS,
  LOCKABLE,
  TOOLS,
  familyOf,
  narrowRow,
  toolMeta,
  type Tool,
  type ToolMeta,
} from './board-tools';
import { DockItem, GlassDock } from './glass-dock';
import { keepInside } from './keep-inside';
import { useDismiss } from './use-dismiss';

export interface ToolbarProps {
  tool: Tool;
  onTool: (tool: Tool) => void;
  /** The outline the Shapes tool draws. */
  geo: GeoKind;
  onGeo: (geo: GeoKind) => void;
  locked: boolean;
  onLock: () => void;
  /** Take everything off the board; left out while there is nothing on it. */
  onClear?: () => void;
}

export interface ViewProps {
  zoom: number;
  onZoom: (factor: number) => void;
  onResetZoom: () => void;
  onFit: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

const nameOf = ({ label, key }: ToolMeta) => `${label} · ${key}`;

/** The editor's toolbar, with the tool lock above its end. */
export function Toolbar(props: ToolbarProps) {
  const { tool, locked, onLock } = props;
  return (
    // The strip beside the lock lets presses through, to the style bar under it.
    <div className="flex flex-col items-end gap-1.5 [&>*]:pointer-events-auto">
      {LOCKABLE.has(tool) && (
        <GlassDock label="Tool lock" className="border-0 bg-transparent p-0">
          <DockItem label={`Tool lock ${locked ? 'on' : 'off'} · Q`}>
            <LockButton locked={locked} onLock={onLock} />
          </DockItem>
        </GlassDock>
      )}
      <GlassDock label="Drawing tools">
        {TOOLS.filter(({ id }) => !BEHIND_CHEVRON.has(id)).map((meta) => (
          <DockItem key={meta.id} label={nameOf(meta)}>
            <ToolSlot meta={meta} {...props} />
          </DockItem>
        ))}
        <MoreTools {...props} tools={TOOLS.filter(({ id }) => BEHIND_CHEVRON.has(id))} />
      </GlassDock>
    </div>
  );
}

function LockButton({ locked, onLock }: { locked: boolean; onLock: () => void }) {
  const Icon = locked ? LockIcon : UnlockIcon;
  return (
    <button
      type="button"
      aria-label="Tool lock"
      aria-pressed={locked}
      onClick={onLock}
      className={cn(BAR_BUTTON, locked && BUTTON_ON)}
    >
      <Icon />
    </button>
  );
}

function ToolSlot({ meta, ...props }: ToolbarProps & { meta: ToolMeta }) {
  if (meta.id === 'geo') return <ShapesPicker {...props} />;
  const { id, label, key, icon: Icon } = meta;
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={props.tool === id}
      aria-keyshortcuts={key}
      onClick={() => props.onTool(id)}
      className={cn(BAR_BUTTON, props.tool === id && BUTTON_ON)}
    >
      <Icon />
    </button>
  );
}

/** The Shapes tool: the outline it draws, over a grid of every other. */
function ShapesPicker({ tool, onTool, geo, onGeo }: ToolbarProps) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pointed, setPointed] = useState<GeoKind | null>(null);
  useDismiss(
    open,
    root,
    useCallback(() => setOpen(false), []),
  );
  const active = tool === 'geo';
  const Shown = GEO_ICONS[geo];

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label="Shapes"
        aria-pressed={active}
        aria-expanded={open}
        aria-keyshortcuts="G"
        onClick={() => {
          onTool('geo');
          setPointed(null);
          setOpen(!open);
        }}
        className={cn(BAR_BUTTON, open && 'bg-[#202022]', active && BUTTON_ON)}
      >
        <Shown />
        {/* The corner mark that says this slot opens onto more. */}
        <span
          aria-hidden="true"
          className="absolute right-[3px] bottom-[3px] border-b-4 border-l-4 border-b-current border-l-transparent opacity-70"
        />
      </button>
      {open && (
        <div
          ref={keepInside}
          className="absolute bottom-[calc(100%+15px)] left-1/2 z-40 -ml-[117px] w-max rounded-2xl border border-[#29292b] bg-[#111113] p-1.5 [--button:1.75rem]"
        >
          <div role="group" aria-label="Shapes" className="grid grid-cols-7 gap-1">
            {GEO_KINDS.map((kind) => {
              const Icon = GEO_ICONS[kind];
              return (
                <button
                  key={kind}
                  type="button"
                  aria-label={GEO_LABELS[kind]}
                  aria-pressed={active && kind === geo}
                  onPointerEnter={() => setPointed(kind)}
                  onPointerLeave={() => setPointed(null)}
                  onFocus={() => setPointed(kind)}
                  onClick={() => {
                    onGeo(kind);
                    setOpen(false);
                  }}
                  className={cn(BAR_BUTTON, active && kind === geo && BUTTON_ON)}
                >
                  <Icon />
                </button>
              );
            })}
          </div>
          <p aria-hidden="true" className="mt-1 px-1.5 pt-0.5 pb-1 text-xs text-[#9f9fa9]">
            {GEO_LABELS[pointed ?? geo]}
          </p>
        </div>
      )}
    </div>
  );
}

const ROW = `flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left text-[13px] leading-5 whitespace-nowrap hover:bg-neutral-50/7 [&>svg]:size-4 [&>svg]:shrink-0 ${FOCUS}`;

/** The list behind the chevron. What needs a real board opens the editor. */
function MoreTools({
  tools,
  tool,
  onTool,
  onClear,
}: ToolbarProps & { tools: readonly ToolMeta[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useDismiss(
    open,
    root,
    useCallback(() => setOpen(false), []),
  );
  const holdsTool = tools.some(({ id }) => id === tool);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label="More tools"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn(BAR_BUTTON, holdsTool && BUTTON_ON)}
      >
        <ChevronUpIcon className={cn('transition-transform duration-150', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="absolute right-0 bottom-[calc(100%+15px)] z-40 flex max-h-80 min-w-56 flex-col gap-0.5 overflow-y-auto rounded-2xl border border-[#29292b] bg-[#111113] p-1 text-[#fafafa] [scrollbar-width:none]">
          {tools.map(({ id, label, key, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-label={label}
              aria-pressed={tool === id}
              aria-keyshortcuts={key}
              onClick={() => {
                onTool(id);
                setOpen(false);
              }}
              className={cn(ROW, tool === id && 'bg-[#135dfc] hover:bg-[#135dfc]')}
            >
              <Icon />
              <span className="flex-1">{label}</span>
              <kbd
                className={cn(
                  'rounded-lg px-[5px] py-[3px] font-sans text-[11px] leading-none',
                  tool === id ? 'bg-white/14' : 'bg-[#202022] text-[#9f9fa9]',
                )}
              >
                {key}
              </kbd>
            </button>
          ))}
          <p className="mx-2 mt-1 border-t border-[#29292b] pt-2 pb-1 text-[11px] text-[#9f9fa9]">
            In the full editor
          </p>
          {EDITOR_ONLY.map(({ label, icon: Icon }) => (
            <a key={label} href={WHITEBOARD_HREF} target="_blank" rel="noreferrer" className={ROW}>
              <Icon />
              <span className="flex-1">{label}</span>
              <ArrowUpRight className="text-[#9f9fa9]" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ))}
          {onClear && (
            <>
              <div className="mx-2 my-1 h-px shrink-0 bg-[#29292b]" />
              <button
                type="button"
                onClick={() => {
                  onClear();
                  setOpen(false);
                }}
                className={cn(ROW, 'text-red-400 hover:bg-red-500/20')}
              >
                <Trash2 aria-hidden="true" />
                Clear the board
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** A shortcut as this computer writes it. */
function keys(letter: string, shift = false): string {
  const mac = /Mac|iP(hone|ad|od)/.test(navigator.platform);
  return mac ? `⌘${shift ? '⇧' : ''}${letter}` : `Ctrl+${shift ? 'Shift+' : ''}${letter}`;
}

function Undoing({ canUndo, canRedo, onUndo, onRedo }: ViewProps) {
  return (
    <>
      <button
        type="button"
        aria-label="Undo"
        title={`Undo · ${keys('Z')}`}
        disabled={!canUndo}
        onClick={onUndo}
        className={BAR_BUTTON}
      >
        <Undo2 aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Redo"
        title={`Redo · ${keys('Z', true)}`}
        disabled={!canRedo}
        onClick={onRedo}
        className={BAR_BUTTON}
      >
        <Redo2 aria-hidden="true" />
      </button>
    </>
  );
}

const Separator = () => <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-[#29292b]" />;

/** The editor's bottom-left bar: the zoom, then undo and redo. */
export function ViewBar(props: ViewProps) {
  const { zoom, onZoom, onResetZoom, onFit } = props;
  const percent = Math.round(zoom * 100);
  return (
    <div role="group" aria-label="View controls" className={BAR}>
      <button
        type="button"
        aria-label="Zoom out"
        title="Zoom out"
        disabled={zoom <= MIN_ZOOM + 0.001}
        onClick={() => onZoom(1 / 1.2)}
        className={BAR_BUTTON}
      >
        <Minus aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={`Reset zoom to 100%, currently ${percent}%`}
        title="Reset zoom"
        onClick={onResetZoom}
        className={cn(BAR_BUTTON, 'w-11 text-xs font-medium text-[#9f9fa9] tabular-nums')}
      >
        {percent}%
      </button>
      <button
        type="button"
        aria-label="Zoom in"
        title="Zoom in"
        disabled={zoom >= MAX_ZOOM - 0.001}
        onClick={() => onZoom(1.2)}
        className={BAR_BUTTON}
      >
        <Plus aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Zoom to fit"
        title="Zoom to fit"
        onClick={onFit}
        className={BAR_BUTTON}
      >
        <Scan aria-hidden="true" />
      </button>
      <Separator />
      <Undoing {...props} />
    </div>
  );
}

/** The same bar where it would reach the toolbar: the zoom alone, opening onto the rest. */
export function FoldedViewBar(props: ViewProps) {
  const root = useRef<HTMLDivElement>(null);
  const hovering = useRef(false);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, root, close);
  const percent = Math.round(props.zoom * 100);
  return (
    <div
      ref={root}
      className="relative"
      onPointerEnter={(event) => {
        if (event.pointerType !== 'mouse') return;
        hovering.current = true;
        setOpen(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== 'mouse') return;
        hovering.current = false;
        setOpen(false);
      }}
    >
      {open && (
        <div className="absolute bottom-full left-0 z-40 pb-1.5">
          <ViewBar {...props} />
        </div>
      )}
      <button
        type="button"
        aria-label={`View controls, zoom ${percent}%`}
        aria-expanded={open}
        // A mouse has already opened it by arriving.
        onClick={() => setOpen(hovering.current || !open)}
        className={cn(
          BAR,
          FOCUS,
          'cursor-pointer px-2.5 text-xs font-medium text-[#9f9fa9] tabular-nums hover:bg-[#202022]',
        )}
      >
        <span className="flex h-(--button,1.75rem) items-center">{percent}%</span>
      </button>
    </div>
  );
}

/**
 * The editor's phone layout: the tools across the bottom, sized for a finger,
 * the tools that share a slot in a tray while one of them is in hand, and the
 * zoom, undo and delete in a row between.
 */
export function NarrowBars({
  width,
  onDelete,
  toolbar,
  view,
}: {
  width: number;
  onDelete?: () => void;
  toolbar: ToolbarProps;
  view: ViewProps;
}) {
  const { tool } = toolbar;
  const family = familyOf(tool);
  const { row, rest } = narrowRow(width);
  // A family's slot shows the member in hand.
  const slots = row.map((id) => toolMeta(family?.[0] === id ? tool : id));

  return (
    <div className="pointer-events-auto flex w-full flex-col gap-1.5">
      {family && (
        <div className="flex justify-center [--button:2.5rem]">
          <GlassDock label="More of these">
            {family.map((id) => (
              <ToolSlot key={id} meta={toolMeta(id)} {...toolbar} />
            ))}
          </GlassDock>
        </div>
      )}
      <div className="flex items-center gap-1.5 [--button:2.125rem]">
        <button
          type="button"
          aria-label={`Reset zoom to 100%, currently ${Math.round(view.zoom * 100)}%`}
          onClick={view.onResetZoom}
          className={cn(
            BAR,
            FOCUS,
            'cursor-pointer px-2.5 text-xs font-medium text-[#9f9fa9] tabular-nums',
          )}
        >
          <span className="flex h-(--button) items-center">{Math.round(view.zoom * 100)}%</span>
        </button>
        <div role="group" aria-label="Editing tools" className={cn(BAR, 'ml-auto')}>
          <Undoing {...view} />
          <button
            type="button"
            aria-label="Delete selection"
            disabled={!onDelete}
            onClick={onDelete}
            className={cn(BAR_BUTTON, 'text-red-400')}
          >
            <Trash2 aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="[--button:2.5rem]">
        <GlassDock label="Drawing tools" className="justify-between">
          {slots.map((meta) => (
            <ToolSlot key={meta.id} meta={meta} {...toolbar} />
          ))}
          <MoreTools {...toolbar} tools={rest.map(toolMeta)} />
        </GlassDock>
      </div>
    </div>
  );
}

const LOGO =
  'M26 0H94A26 26 0 0 1 120 26V94A26 26 0 0 1 94 120H26A26 26 0 0 1 0 94V26A26 26 0 0 1 26 0Z' +
  'M34.5 34.5H67.5L58.5 44.5H32V73.5H58.5L50 83H34.5A12 12 0 0 1 22.5 71V46.5A12 12 0 0 1 34.5 34.5Z' +
  'M73.5 34.5H98.5V44.5H72.5V54.5H98.5L92.5 64.5H72.5V83H63V46.2Z';

/** The name in the board's corner, as on every board. */
export function CornerMark() {
  return (
    <div className="pointer-events-none absolute right-4 bottom-2 flex h-[38px] items-center gap-2 px-2 text-xs font-semibold text-[#9f9fa9]">
      <svg viewBox="0 0 120 120" className="size-5 shrink-0" aria-hidden="true">
        <path d={LOGO} fill="currentColor" fillRule="evenodd" />
      </svg>
      CanvasFlow
    </div>
  );
}
