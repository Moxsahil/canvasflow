import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  ChevronDown,
  GripVertical,
  Layers,
  MoveDown,
  MoveUp,
  Type,
} from 'lucide-react';
import { strokeColorFor } from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import {
  menuButtonRowClasses,
  menuChipClasses,
  menuSurfaceClasses,
} from '@/components/ui/menu-look';
import { ColorPickerPopover } from './color/ColorPickerPopover';
import { haloPlacement, type ScreenRect, type Size } from './halo-placement';
import {
  InspectorPopover,
  InspectorRow,
  PercentControl,
  SegmentedControl,
  StepperControl,
  Swatch,
} from './inspector';
import { RoundEdgeIcon, SharpEdgeIcon } from './icons';
import {
  BACKGROUND_SWATCHES,
  BUCKET_SWATCHES,
  NOTE_SWATCHES,
  STROKE_SWATCHES,
  TEXT_SWATCHES,
} from './palette';
import type { StyleSurfaceProps } from './PropertiesPanel';
import {
  ALIGN_OPTIONS,
  ARROW_TYPE_OPTIONS,
  ArrowheadGrid,
  DASH_OPTIONS,
  FONT_SIZE_OPTIONS,
  LOOK_OPTIONS,
  MAP_LAYOUT_OPTIONS,
  MAP_LINES_OPTIONS,
  OutlineGrid,
  PATTERN_OPTIONS,
  PRESSURE_OPTIONS,
  TABLE_HEADER_OPTIONS,
  TOPIC_SHAPE_OPTIONS,
  WEIGHT_STEPS,
} from './style-options';
import { ListRow } from './ListRow';
import { TableRows } from './TableRows';
import { BLOCK_NAMES, BlockRows } from '../blocks/BlockRows';
import { INSERT_ICONS } from '../blocks/InsertToolButton';
import { styleSections } from './style-sections';
import { boxOutlineIcon, boxOutlineNameKey } from '../tools/geo-shapes';
import { useT } from '../i18n';
import { FontPicker } from './FontPicker';

type HaloMenu =
  | 'outline'
  | 'stroke'
  | 'fill'
  | 'line'
  | 'look'
  | 'arrow'
  | 'text'
  | 'textColour'
  | 'mindMap'
  | 'table'
  | 'cell'
  | 'opacity'
  | 'arrange';

interface StyleHaloProps extends StyleSurfaceProps {
  /** The selection's box on the board, or null with nothing selected. */
  anchor: ScreenRect | null;
  board: Size;
  /** Put away mid-gesture, while the selection is on the move. */
  hidden: boolean;
  /**
   * Told where the bar stands whenever that changes, and null once it is
   * away, so what else floats by the selection can keep clear of it.
   */
  onPlace?: (rect: ScreenRect | null) => void;
  /** How much of the board's foot the toolbar takes. */
  dockClearance?: number;
  /** Where it was moved to by hand, or null to follow the selection. */
  pinned?: { left: number; top: number } | null;
  /** Moves it, or with null puts it back by the selection. */
  onPin?: (place: { left: number; top: number } | null) => void;
}

function Separator() {
  return (
    <span
      aria-hidden="true"
      className="mx-0.5 h-4 w-px shrink-0 bg-neutral-300 dark:bg-neutral-600"
    />
  );
}

function Chevron() {
  return (
    <ChevronDown
      aria-hidden="true"
      className="size-2.5! shrink-0 text-neutral-500 dark:text-neutral-400"
    />
  );
}

/**
 * The style controls as one slim bar floating over the selection, each chip
 * opening a small menu of its own. The alternative to the docked panel,
 * chosen in preferences: the same sections, the same controls, the same
 * rules for what applies — see `styleSections` — set out where the eye
 * already is rather than at the edge of the screen.
 */
export function StyleHalo({
  style,
  shapeKinds,
  canReorder,
  onStyleChange,
  layerActions,
  getBoardColors,
  onPickFromBoard,
  darkMode,
  bucket = false,
  hasText = false,
  cornerless = false,
  shapeOutline = null,
  onReshape,
  table = null,
  list = null,
  block = null,
  anchor,
  board,
  hidden,
  onPlace,
  dockClearance,
  pinned = null,
  onPin,
}: StyleHaloProps) {
  const t = useT();
  const barRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const [open, setOpen] = useState<{ menu: HaloMenu; trigger: HTMLElement } | null>(null);

  // Measured when the bar appears and again whenever its size changes — which
  // chips show depends on what is selected, and that sets its width.
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (hidden || !bar) return;
    const measure = () => {
      const next = { width: bar.offsetWidth, height: bar.offsetHeight };
      setSize((current) =>
        current.width === next.width && current.height === next.height ? current : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [hidden]);

  // A menu left open over a drag would come back where the selection was.
  useEffect(() => {
    if (hidden) setOpen(null);
  }, [hidden]);

  const place = haloPlacement(anchor, size, board, dockClearance, pinned);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(
    null,
  );
  const lastTap = useRef(0);
  // Only once measured: before that the bar stands nowhere in particular.
  const placed = !hidden && size.width > 0;
  useLayoutEffect(() => {
    onPlace?.(placed ? { x: place.left, y: place.top, ...size } : null);
  }, [onPlace, placed, place.left, place.top, size]);
  useLayoutEffect(() => () => onPlace?.(null), [onPlace]);

  if (hidden) return null;

  const show = styleSections(shapeKinds, style, bucket, hasText, cornerless);
  // Only for a selection of boxes that can each take any outline — see `shapeOutline`.
  const reshape = shapeOutline !== null && onReshape !== undefined ? onReshape : null;
  const OutlineIcon = shapeOutline ? boxOutlineIcon(shapeOutline) : null;
  // A note's ink is its words, as text's is, and it takes the same type controls.
  const inkIsText = show.textOnly || show.note;
  const strokeName = inkIsText
    ? t('style.textColour')
    : show.table
      ? t('tables.lineColour')
      : t('style.strokeColour');
  // A note's ink is drawn as stored on either board, so it is shown that way.
  const paintStroke = (colour: string) => (show.note ? colour : strokeColorFor(colour, darkMode));

  const isCode = block?.value.type === 'code';
  const textMenuTitle = t(block ? BLOCK_NAMES[block.value.type] : 'style.text');
  const BlockIcon = block && block.value.type !== 'quote' ? INSERT_ICONS[block.value.type] : null;

  const toggle = (menu: HaloMenu) => (event: MouseEvent<HTMLButtonElement>) => {
    const trigger = event.currentTarget;
    setOpen((current) => (current?.menu === menu ? null : { menu, trigger }));
  };
  const close = () => setOpen(null);
  const chipState = (menu: HaloMenu) => ({
    'aria-haspopup': 'dialog' as const,
    'aria-expanded': open?.menu === menu,
    onClick: toggle(menu),
  });

  /**
   * Beside the chip that opened it, on whichever side of the bar has more
   * room. A chip right of centre lines its menu up by the right edge, so the
   * menus of the last chips don't run off past the bar.
   */
  const menuPosition = (): CSSProperties => {
    if (!open) return {};
    const { trigger } = open;
    const vertical: CSSProperties = place.opensUp
      ? { bottom: 'calc(100% + 6px)' }
      : { top: 'calc(100% + 6px)' };
    const centre = trigger.offsetLeft + trigger.offsetWidth / 2;
    return centre > size.width / 2
      ? { ...vertical, right: size.width - (trigger.offsetLeft + trigger.offsetWidth) }
      : { ...vertical, left: trigger.offsetLeft };
  };

  const menu = (title: string, children: ReactNode, className = 'w-60') =>
    open && (
      <InspectorPopover
        title={title}
        position={menuPosition()}
        trigger={open.trigger}
        onClose={close}
        className={cn('p-1 pb-1.5', className)}
      >
        {children}
      </InspectorPopover>
    );

  return (
    <div
      className="absolute z-(--zIndex-layerUI)"
      // Unseen until measured, so its first frame isn't drawn in the wrong place.
      style={{ left: place.left, top: place.top, visibility: size.width ? undefined : 'hidden' }}
    >
      <div
        ref={barRef}
        role="group"
        aria-label={t('style.style')}
        data-testid="style-halo"
        className={cn(menuSurfaceClasses, 'flex items-center gap-0.5 rounded-card p-0.75')}
      >
        {onPin && (
          // The grip it is carried by. Dragged, the bar stays where it is
          // put; a double click or double tap brings it back to the selection.
          <button
            type="button"
            aria-label={t('style.haloMove')}
            title={t('style.haloMoveHint')}
            className={cn(
              menuChipClasses,
              'cursor-grab touch-none px-0.5 text-neutral-500 active:cursor-grabbing dark:text-neutral-400',
            )}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = {
                x: event.clientX,
                y: event.clientY,
                left: place.left,
                top: place.top,
                moved: false,
              };
              setOpen(null);
            }}
            onPointerMove={(event) => {
              const start = drag.current;
              if (!start) return;
              const dx = event.clientX - start.x;
              const dy = event.clientY - start.y;
              if (!start.moved && Math.hypot(dx, dy) < 3) return;
              start.moved = true;
              onPin({ left: start.left + dx, top: start.top + dy });
            }}
            onPointerUp={() => {
              const moved = drag.current?.moved ?? false;
              drag.current = null;
              if (moved) return;
              const now = Date.now();
              if (now - lastTap.current < 350) {
                lastTap.current = 0;
                onPin(null);
              } else {
                lastTap.current = now;
              }
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
            data-testid="style-halo-grip"
          >
            <GripVertical aria-hidden="true" className="size-3.5" />
          </button>
        )}
        {show.strokeColour && !isCode && (
          <button
            type="button"
            title={strokeName}
            aria-label={`${strokeName}: ${style.strokeColor}`}
            className={menuChipClasses}
            {...chipState('stroke')}
          >
            <Swatch
              value={style.strokeColor}
              paint={paintStroke(style.strokeColor)}
              className="size-4 rounded-full"
            />
            <Chevron />
          </button>
        )}
        {(show.fill || show.note) && (
          <button
            type="button"
            title={show.note ? t('style.paper') : t('style.fill')}
            aria-label={`${show.note ? t('style.paperColour') : t('style.fillColour')}: ${style.fillColor ?? t('style.noneLower')}`}
            className={menuChipClasses}
            {...chipState('fill')}
          >
            <Swatch
              value={style.fillColor}
              paint={style.fillColor}
              className="size-4 rounded-full"
            />
            <Chevron />
          </button>
        )}

        <Separator />

        {reshape && shapeOutline && OutlineIcon && (
          <button
            type="button"
            title={t('style.shapeType')}
            aria-label={`${t('style.shapeType')}: ${t(boxOutlineNameKey(shapeOutline))}`}
            className={menuChipClasses}
            {...chipState('outline')}
          >
            <OutlineIcon aria-hidden="true" />
            <Chevron />
          </button>
        )}
        {show.table && table && (
          <button
            type="button"
            title={t('shapes.table')}
            aria-label={t('shapes.table')}
            className={menuChipClasses}
            {...chipState('table')}
          >
            {TABLE_HEADER_OPTIONS.find((option) => option.value === table.header)?.icon}
            <Chevron />
          </button>
        )}
        {show.table && table?.cell && (
          <button
            type="button"
            title={t('tables.cellColour')}
            aria-label={`${t('tables.cellColour')}: ${table.cell.color ?? t('style.noneLower')}`}
            className={menuChipClasses}
            {...chipState('cell')}
          >
            <Swatch
              value={table.cell.color}
              paint={table.cell.color}
              className="size-4 rounded-full"
            />
            <Chevron />
          </button>
        )}
        {(inkIsText || show.shapeText || show.table) && (
          <button
            type="button"
            title={textMenuTitle}
            aria-label={block ? textMenuTitle : t('style.textStyle')}
            className={menuChipClasses}
            {...chipState('text')}
          >
            {BlockIcon ? (
              <BlockIcon aria-hidden="true" />
            ) : (
              <span style={{ fontFamily: style.fontFamily, fontSize: 13 }}>Aa</span>
            )}
            <Chevron />
          </button>
        )}
        {show.shapeText && (
          // The words' own colour: an A over a bar of the colour they are.
          <button
            type="button"
            title={t('style.textColour')}
            aria-label={`${t('style.textColour')}: ${style.textColor ?? paintStroke(style.strokeColor)}`}
            className={menuChipClasses}
            {...chipState('textColour')}
          >
            <span className="flex flex-col items-center leading-none">
              <Type aria-hidden="true" className="size-3.5!" />
              <span
                className="mt-0.5 h-[3px] w-3.5 rounded-full"
                style={{
                  backgroundColor: style.textColor ?? paintStroke(style.strokeColor),
                }}
              />
            </span>
            <Chevron />
          </button>
        )}
        {show.stroke && (
          <button
            type="button"
            title={t('style.line')}
            aria-label={t('style.line')}
            className={menuChipClasses}
            {...chipState('line')}
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
            >
              <path
                d="M4 12h16"
                strokeWidth={Math.min(4, 1 + style.strokeWidth * 0.6)}
                strokeDasharray={
                  style.strokeStyle === 'dashed'
                    ? '4 3.5'
                    : style.strokeStyle === 'dotted'
                      ? '0.1 4'
                      : undefined
                }
              />
            </svg>
            <Chevron />
          </button>
        )}
        {show.strokeTreatments && (
          <button
            type="button"
            title={t('style.look')}
            aria-label={t('style.look')}
            className={menuChipClasses}
            {...chipState('look')}
          >
            {LOOK_OPTIONS.find((option) => option.value === style.roughness)?.icon}
            <Chevron />
          </button>
        )}
        {show.corners && (
          <button
            type="button"
            title={t('style.roundedCorners')}
            aria-label={t('style.roundedCorners')}
            aria-pressed={style.edges === 'round'}
            className={menuChipClasses}
            onClick={() => onStyleChange({ edges: style.edges === 'round' ? 'sharp' : 'round' })}
          >
            {style.edges === 'round' ? <RoundEdgeIcon /> : <SharpEdgeIcon />}
          </button>
        )}
        {show.arrow && (
          <button
            type="button"
            title={t('style.arrow')}
            aria-label={t('style.arrow')}
            className={menuChipClasses}
            {...chipState('arrow')}
          >
            {ARROW_TYPE_OPTIONS.find((option) => option.value === style.arrowType)?.icon}
            <Chevron />
          </button>
        )}

        {show.mindMap && (
          <button
            type="button"
            title={t('style.mindMap')}
            aria-label={t('style.mindMap')}
            className={menuChipClasses}
            {...chipState('mindMap')}
          >
            {MAP_LAYOUT_OPTIONS.find((option) => option.value === style.mapLayout)?.icon}
            <Chevron />
          </button>
        )}

        {/* The bucket has nothing between its fill and its opacity, and two
            rules side by side would read as a gap where a chip went missing. */}
        {!show.bucket && <Separator />}

        <button
          type="button"
          title={t('style.opacity')}
          aria-label={`${t('style.opacity')}: ${style.opacity}%`}
          className={menuChipClasses}
          {...chipState('opacity')}
        >
          <span>{style.opacity}%</span>
          <Chevron />
        </button>
        {canReorder && (
          <button
            type="button"
            title={t('style.arrange')}
            aria-label={t('style.arrange')}
            className={menuChipClasses}
            {...chipState('arrange')}
          >
            <Layers aria-hidden="true" />
            <Chevron />
          </button>
        )}
      </div>

      {open?.menu === 'cell' && table?.cell && (
        <ColorPickerPopover
          key="cell"
          title={t('tables.cellColour')}
          value={table.cell.color}
          swatches={BACKGROUND_SWATCHES}
          getBoardColors={getBoardColors}
          onPickFromBoard={onPickFromBoard}
          position={menuPosition()}
          trigger={open.trigger}
          onChange={table.cell.onColor}
          onClose={close}
        />
      )}

      {open?.menu === 'textColour' && (
        <ColorPickerPopover
          key="textColour"
          title={t('style.textColour')}
          value={style.textColor ?? paintStroke(style.strokeColor)}
          swatches={TEXT_SWATCHES}
          getBoardColors={getBoardColors}
          onPickFromBoard={onPickFromBoard}
          position={menuPosition()}
          trigger={open.trigger}
          onChange={(next, transient) =>
            onStyleChange({ textColor: next ?? style.textColor }, transient)
          }
          onClose={close}
        />
      )}

      {(open?.menu === 'stroke' || open?.menu === 'fill') && (
        <ColorPickerPopover
          key={open.menu}
          title={
            open.menu === 'fill'
              ? show.note
                ? t('style.paperColour')
                : t('style.fillColour')
              : strokeName
          }
          value={open.menu === 'stroke' ? style.strokeColor : style.fillColor}
          swatches={
            open.menu === 'stroke'
              ? STROKE_SWATCHES
              : show.bucket
                ? BUCKET_SWATCHES
                : show.note
                  ? NOTE_SWATCHES
                  : BACKGROUND_SWATCHES
          }
          getBoardColors={getBoardColors}
          onPickFromBoard={onPickFromBoard}
          paint={open.menu === 'stroke' ? paintStroke : undefined}
          position={menuPosition()}
          trigger={open.trigger}
          extra={
            open.menu === 'fill' &&
            show.fillPattern && (
              <InspectorRow label={t('style.pattern')}>
                <SegmentedControl
                  label={t('style.fillPattern')}
                  value={style.fillStyle}
                  options={PATTERN_OPTIONS}
                  onChange={(fillStyle) => onStyleChange({ fillStyle })}
                />
              </InspectorRow>
            )
          }
          onChange={(next, transient) =>
            onStyleChange(
              open.menu === 'stroke'
                ? // Stroke has no transparent state, so a cleared value is ignored.
                  { strokeColor: next ?? style.strokeColor }
                : // Nor does the bucket's pour, or a note's paper.
                  { fillColor: show.bucket || show.note ? (next ?? style.fillColor) : next },
              transient,
            )
          }
          onClose={close}
        />
      )}

      {open?.menu === 'line' &&
        menu(
          t('style.line'),
          <>
            <InspectorRow label={t('style.weight')}>
              <StepperControl
                label={t('style.strokeWeight')}
                value={style.strokeWidth}
                steps={WEIGHT_STEPS}
                format={(width) => `${width} px`}
                decreaseLabel={t('style.thinner')}
                increaseLabel={t('style.thicker')}
                onChange={(strokeWidth) => onStyleChange({ strokeWidth })}
              />
            </InspectorRow>
            {show.strokeTreatments && (
              <InspectorRow label={t('style.dash')}>
                <SegmentedControl
                  label={t('style.strokeDash')}
                  value={style.strokeStyle}
                  options={DASH_OPTIONS}
                  onChange={(strokeStyle) => onStyleChange({ strokeStyle })}
                />
              </InspectorRow>
            )}
            {show.pressure && (
              <InspectorRow label={t('style.pressure')}>
                <SegmentedControl
                  label={t('style.pressure')}
                  value={style.simulatePressure ? 'tapered' : 'constant'}
                  options={PRESSURE_OPTIONS}
                  onChange={(pressure) =>
                    onStyleChange({ simulatePressure: pressure === 'tapered' })
                  }
                />
              </InspectorRow>
            )}
          </>,
        )}

      {open?.menu === 'look' &&
        menu(
          t('style.look'),
          <InspectorRow label={t('style.style')}>
            <SegmentedControl
              label={t('style.look')}
              value={style.roughness}
              options={LOOK_OPTIONS}
              onChange={(roughness) => onStyleChange({ roughness })}
            />
          </InspectorRow>,
        )}

      {open?.menu === 'outline' &&
        reshape &&
        shapeOutline &&
        menu(
          t('style.shapeType'),
          <OutlineGrid
            value={shapeOutline}
            columns={6}
            onPick={(outline) => {
              reshape(outline);
              close();
            }}
          />,
        )}

      {open?.menu === 'arrow' &&
        menu(
          t('style.arrow'),
          <>
            <InspectorRow label={t('style.type')}>
              <SegmentedControl
                label={t('style.arrowType')}
                value={style.arrowType}
                options={ARROW_TYPE_OPTIONS}
                onChange={(arrowType) => onStyleChange({ arrowType })}
              />
            </InspectorRow>
            <p className="m-0 px-2 pt-2 text-[11px] text-neutral-500 dark:text-neutral-400">
              {t('style.start')}
            </p>
            <ArrowheadGrid
              end="start"
              columns={5}
              value={style.startArrowhead}
              onPick={(startArrowhead) => onStyleChange({ startArrowhead })}
            />
            <p className="m-0 px-2 pt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
              {t('style.end')}
            </p>
            <ArrowheadGrid
              end="end"
              columns={5}
              value={style.endArrowhead}
              onPick={(endArrowhead) => onStyleChange({ endArrowhead })}
            />
          </>,
        )}

      {open?.menu === 'text' &&
        menu(
          textMenuTitle,
          <>
            {block && (
              <BlockRows
                block={
                  block.onPickDay
                    ? {
                        ...block,
                        // The calendar takes this menu's place.
                        onPickDay: () => {
                          close();
                          block.onPickDay?.();
                        },
                      }
                    : block
                }
              />
            )}
            {!isCode && (
              <InspectorRow label={t('style.font')}>
                <FontPicker
                  label={t('style.font')}
                  value={style.fontFamily}
                  onChange={(fontFamily) => onStyleChange({ fontFamily })}
                />
              </InspectorRow>
            )}
            <InspectorRow label={t('style.size')}>
              <SegmentedControl
                label={t('style.fontSize')}
                value={style.fontSize}
                options={FONT_SIZE_OPTIONS}
                onChange={(fontSize) => onStyleChange({ fontSize })}
              />
            </InspectorRow>
            {!block && (
              <InspectorRow label={t('style.align')}>
                <SegmentedControl
                  label={t('style.textAlign')}
                  value={style.textAlign}
                  options={ALIGN_OPTIONS}
                  onChange={(textAlign) => onStyleChange({ textAlign })}
                />
              </InspectorRow>
            )}
            {list && <ListRow list={list} />}
          </>,
        )}

      {open?.menu === 'table' && table && menu(t('shapes.table'), <TableRows table={table} />)}

      {open?.menu === 'mindMap' &&
        menu(
          t('style.mindMap'),
          <>
            <InspectorRow label={t('style.layout')}>
              <SegmentedControl
                label={t('style.mapLayout')}
                value={style.mapLayout}
                options={MAP_LAYOUT_OPTIONS}
                onChange={(mapLayout) => onStyleChange({ mapLayout })}
              />
            </InspectorRow>
            <InspectorRow label={t('style.lines')}>
              <SegmentedControl
                label={t('style.mapLines')}
                value={style.mapLines}
                options={MAP_LINES_OPTIONS}
                onChange={(mapLines) => onStyleChange({ mapLines })}
              />
            </InspectorRow>
            <InspectorRow label={t('style.outline')}>
              <SegmentedControl
                label={t('style.topicShape')}
                value={style.topicShape}
                options={TOPIC_SHAPE_OPTIONS}
                onChange={(topicShape) => onStyleChange({ topicShape })}
              />
            </InspectorRow>
            <InspectorRow label={t('style.font')}>
              <FontPicker
                label={t('style.font')}
                value={style.fontFamily}
                onChange={(fontFamily) => onStyleChange({ fontFamily })}
              />
            </InspectorRow>
            <InspectorRow label={t('style.size')}>
              <SegmentedControl
                label={t('style.fontSize')}
                value={style.fontSize}
                options={FONT_SIZE_OPTIONS}
                onChange={(fontSize) => onStyleChange({ fontSize })}
              />
            </InspectorRow>
          </>,
          'w-72',
        )}

      {open?.menu === 'opacity' &&
        menu(
          t('style.opacity'),
          <InspectorRow label={t('style.opacity')}>
            <PercentControl
              label={t('style.opacity')}
              value={style.opacity}
              onChange={(opacity) => onStyleChange({ opacity })}
            />
          </InspectorRow>,
        )}

      {open?.menu === 'arrange' &&
        menu(
          t('style.arrange'),
          <div className="flex flex-col gap-y-0.5">
            {(
              [
                ['style.bringToFront', layerActions.onBringToFront, ArrowUpToLine],
                ['style.bringForward', layerActions.onBringForward, MoveUp],
                ['style.sendBackward', layerActions.onSendBackward, MoveDown],
                ['style.sendToBack', layerActions.onSendToBack, ArrowDownToLine],
              ] as const
            ).map(([labelKey, run, Icon]) => (
              <button
                key={labelKey}
                type="button"
                className={menuButtonRowClasses}
                onClick={() => {
                  run();
                  close();
                }}
              >
                <span>{t(labelKey)}</span>
                <Icon aria-hidden="true" className="size-4 shrink-0" />
              </button>
            ))}
          </div>,
          'w-52',
        )}
    </div>
  );
}
