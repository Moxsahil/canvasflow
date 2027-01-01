import { Fragment, useRef, useState, type ReactNode } from 'react';
import { ArrowDownToLine, ArrowUpToLine, MoveDown, MoveUp } from 'lucide-react';
import type { BoxOutline, ListKind, Shape, TableHeader } from '@canvasflow/canvas-engine';
import { strokeColorFor } from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { menuSurfaceClasses } from '@/components/ui/menu-look';
import type { ItemStyle } from '../machine/tool-machine.types';
import { ColorPickerPopover } from './color/ColorPickerPopover';
import {
  ChoiceChip,
  ColorChip,
  InspectorDivider,
  InspectorIconButton,
  InspectorPopover,
  InspectorRow,
  InspectorSection,
  mutedText,
  PercentControl,
  SegmentedControl,
  StepperControl,
} from './inspector';
import {
  BACKGROUND_SWATCHES,
  BUCKET_SWATCHES,
  NOTE_SWATCHES,
  STROKE_SWATCHES,
  TEXT_SWATCHES,
} from './palette';
import {
  ALIGN_OPTIONS,
  ARROWHEAD_ICONS,
  ARROW_TYPE_OPTIONS,
  ArrowheadGrid,
  CORNER_OPTIONS,
  DASH_OPTIONS,
  FONT_SIZE_OPTIONS,
  LOOK_OPTIONS,
  MAP_LAYOUT_OPTIONS,
  MAP_LINES_OPTIONS,
  OutlineGrid,
  PATTERN_OPTIONS,
  PRESSURE_OPTIONS,
  TOPIC_SHAPE_OPTIONS,
  WEIGHT_STEPS,
  arrowheadLabel,
} from './style-options';
import { styleSections } from './style-sections';
import { ListRow } from './ListRow';
import { TableRows } from './TableRows';
import { BLOCK_NAMES, BlockRows, type BlockChoices } from '../blocks/BlockRows';
import { useT } from '../i18n';
import { FontPicker } from './FontPicker';
import { boxOutlineIcon, boxOutlineNameKey } from '../tools/geo-shapes';
import './PropertiesPanel.css';

export interface LayerActions {
  onSendToBack: () => void;
  onSendBackward: () => void;
  onBringForward: () => void;
  onBringToFront: () => void;
}

/** What both of the style surfaces — the docked panel and the floating bar — edit with. */
export interface StyleSurfaceProps {
  /** Style of the selection, or the pending style when nothing is selected. */
  style: ItemStyle;
  /** Kinds currently being edited — decides which sections apply. */
  shapeKinds: readonly Shape['kind'][];
  /** Reordering acts on exactly one shape, so it hides for multi-selection. */
  canReorder: boolean;
  /**
   * `transient` marks a change still in progress (a colour-field drag), so the
   * caller can hold off on closing the undo group until the gesture ends.
   */
  onStyleChange: (patch: Partial<ItemStyle>, transient?: boolean) => void;
  layerActions: LayerActions;
  /** The colours already on the board, for the picker to offer. */
  getBoardColors?: () => string[];
  /** Bring up the pipette over the board, and hand back the colour picked with it. */
  onPickFromBoard?: (onPick: (colour: string) => void) => void;
  /** Which board the swatches are previewing colours for. */
  darkMode: boolean;
  /**
   * Editing the bucket's settings rather than a shape's — see `styleSections`.
   * `style.fillColor` is then the colour it pours, never null.
   */
  bucket?: boolean;
  /** Every selected shape has words written inside it, whose font can be set. */
  hasText?: boolean;
  /** Every shape being edited has no straight corners to round — see `styleSections`. */
  cornerless?: boolean;
  /**
   * The outline the selection is drawn as — the first shape's — when every
   * selected shape is a box that can be turned into another: a rectangle,
   * an ellipse, a diamond or a geo outline. Absent hides the choice.
   */
  shapeOutline?: BoxOutline | null;
  /** Turn the selected boxes into this outline, keeping everything else about them. */
  onReshape?: (outline: BoxOutline) => void;
  /** The one table selected, for the choices only a table has. Absent hides them. */
  table?: TableChoices | null;
  /** The kind of list the selected words are in. Absent hides the choice. */
  list?: ListChoice | null;
  /** The quotes, dates or code selected, for what only those have. Absent for anything else. */
  block?: BlockChoices | null;
}

export interface ListChoice {
  /** Null where the lines are of different kinds, or only some in a list. */
  readonly value: ListKind | 'none' | null;
  onChange: (kind: ListKind | 'none') => void;
}

/** What a table offers besides its colour and its words' type. */
export interface TableChoices {
  readonly header: TableHeader;
  readonly columns: number;
  readonly rows: number;
  onHeader: (header: TableHeader) => void;
  onColumns: (count: number) => void;
  onRows: (count: number) => void;
  /** The cell picked out and its colour, or null with none picked. */
  readonly cell: {
    readonly color: string | null;
    onColor: (color: string | null, transient: boolean) => void;
  } | null;
}

/** Which popover is open, and where to anchor it. */
interface OpenPopover {
  target: 'stroke' | 'fill' | 'text' | 'cell' | 'startArrowhead' | 'endArrowhead' | 'outline';
  top: number;
  /** Kept so the outside-click handler can tell the trigger apart from a click-away. */
  trigger: HTMLElement;
}

/**
 * The style panel docked on the right edge. It edits the selection when there
 * is one, and otherwise the style the next drawn shape will take — which is
 * why it appears for an active drawing tool on an empty canvas.
 *
 * Laid out as an inspector: each property one row, its name on the left and
 * its value on the right, grouped into sections — see `styleSections` for
 * when each one applies.
 */
export function PropertiesPanel({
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
}: StyleSurfaceProps) {
  const t = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const [popover, setPopover] = useState<OpenPopover | null>(null);

  const openPopover = (target: OpenPopover['target']) => (trigger: HTMLElement) => {
    const container = containerRef.current;
    if (!container) return;
    // Anchor to the trigger's own row rather than the panel top, so the popover
    // lines up with the chip that opened it however the panel is scrolled.
    const top = trigger.getBoundingClientRect().top - container.getBoundingClientRect().top - 4;
    setPopover((current) => (current?.target === target ? null : { target, top, trigger }));
  };
  const closePopover = () => setPopover(null);
  // Opens inward, into the board: the panel sits against the right edge.
  const popoverPosition = popover ? { top: popover.top, right: 'calc(100% + 0.5rem)' } : {};

  const show = styleSections(shapeKinds, style, bucket, hasText, cornerless);
  // A note's ink is drawn as stored on either board, so it is shown that way.
  const paintStroke = (colour: string) => (show.note ? colour : strokeColorFor(colour, darkMode));

  // A note's ink is its words, as text's is.
  const inkIsText = show.textOnly || show.note;
  const strokeName = inkIsText
    ? t('style.textColour')
    : show.table
      ? t('tables.lineColour')
      : t('style.strokeColour');

  const strokeColourRow = (
    <InspectorRow
      label={show.note ? t('style.text') : show.table ? t('tables.lines') : t('style.colour')}
    >
      <ColorChip
        label={strokeName}
        value={style.strokeColor}
        paint={paintStroke}
        expanded={popover?.target === 'stroke'}
        onOpen={openPopover('stroke')}
      />
    </InspectorRow>
  );

  const arrowheadRow = (end: 'start' | 'end') => {
    const value = end === 'start' ? style.startArrowhead : style.endArrowhead;
    const Icon = ARROWHEAD_ICONS[value];
    return (
      <InspectorRow label={end === 'start' ? t('style.start') : t('style.end')}>
        <ChoiceChip
          label={end === 'start' ? t('style.startArrowhead') : t('style.endArrowhead')}
          valueLabel={t(arrowheadLabel(value))}
          icon={<Icon />}
          mirrored={end === 'start' && value !== 'none'}
          expanded={popover?.target === `${end}Arrowhead`}
          onOpen={openPopover(`${end}Arrowhead`)}
        />
      </InspectorRow>
    );
  };

  const isCode = block?.value.type === 'code';
  const textRows = (
    <>
      {/* Code is always set in the one font that keeps its columns. */}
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
      {/* Nor do a quote, a date and code have anything to be aligned in. */}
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
    </>
  );

  const sections: { key: string; node: ReactNode }[] = [];

  if (show.textOnly) {
    sections.push({
      key: 'text',
      node: (
        <InspectorSection title={t(block ? BLOCK_NAMES[block.value.type] : 'style.text')}>
          {block && <BlockRows block={block} />}
          {!isCode && strokeColourRow}
          {textRows}
        </InspectorSection>
      ),
    });
  } else if (show.note) {
    sections.push({
      key: 'note',
      node: (
        <InspectorSection title={t('style.note')}>
          <InspectorRow label={t('style.paper')}>
            <ColorChip
              label={t('style.paperColour')}
              value={style.fillColor}
              expanded={popover?.target === 'fill'}
              onOpen={openPopover('fill')}
            />
          </InspectorRow>
          {strokeColourRow}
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
          <InspectorRow label={t('style.align')}>
            <SegmentedControl
              label={t('style.textAlign')}
              value={style.textAlign}
              options={ALIGN_OPTIONS}
              onChange={(textAlign) => onStyleChange({ textAlign })}
            />
          </InspectorRow>
          {list && <ListRow list={list} />}
        </InspectorSection>
      ),
    });
  } else if (show.table) {
    sections.push(
      {
        key: 'table',
        node: (
          <InspectorSection title={t('shapes.table')}>
            {table && <TableRows table={table} />}
            {strokeColourRow}
            {table && (
              <InspectorRow label={t('tables.cellRow')}>
                {table.cell ? (
                  <ColorChip
                    label={t('tables.cellColour')}
                    value={table.cell.color}
                    expanded={popover?.target === 'cell'}
                    onOpen={openPopover('cell')}
                  />
                ) : (
                  <span className={mutedText}>{t('tables.cellHint')}</span>
                )}
              </InspectorRow>
            )}
          </InspectorSection>
        ),
      },
      {
        key: 'text',
        node: <InspectorSection title={t('style.text')}>{textRows}</InspectorSection>,
      },
    );
  } else if (show.strokeColour) {
    sections.push({
      key: 'stroke',
      node: (
        <InspectorSection title={t('style.stroke')}>
          {strokeColourRow}
          {show.stroke && (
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
          )}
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
                onChange={(pressure) => onStyleChange({ simulatePressure: pressure === 'tapered' })}
              />
            </InspectorRow>
          )}
        </InspectorSection>
      ),
    });
  }

  if (show.fill) {
    sections.push({
      key: 'fill',
      node: (
        <InspectorSection title={t('style.fill')}>
          <InspectorRow label={t('style.colour')}>
            <ColorChip
              label={t('style.fillColour')}
              value={style.fillColor}
              expanded={popover?.target === 'fill'}
              onOpen={openPopover('fill')}
            />
          </InspectorRow>
          {show.fillPattern && (
            <InspectorRow label={t('style.pattern')}>
              <SegmentedControl
                label={t('style.fillPattern')}
                value={style.fillStyle}
                options={PATTERN_OPTIONS}
                onChange={(fillStyle) => onStyleChange({ fillStyle })}
              />
            </InspectorRow>
          )}
        </InspectorSection>
      ),
    });
  }

  // Turning one outline into another is for shapes on the board, so it shows
  // only for a selection, and only where every shape in it can take any box.
  const reshape = shapeOutline !== null && onReshape !== undefined ? onReshape : null;
  const OutlineIcon = shapeOutline ? boxOutlineIcon(shapeOutline) : null;

  if (show.strokeTreatments || show.corners || reshape) {
    sections.push({
      key: 'shape',
      node: (
        <InspectorSection title={t('style.shape')}>
          {reshape && shapeOutline && OutlineIcon && (
            <InspectorRow label={t('style.type')}>
              <ChoiceChip
                label={t('style.shapeType')}
                valueLabel={t(boxOutlineNameKey(shapeOutline))}
                icon={<OutlineIcon />}
                expanded={popover?.target === 'outline'}
                onOpen={openPopover('outline')}
              />
            </InspectorRow>
          )}
          {show.strokeTreatments && (
            <InspectorRow label={t('style.look')}>
              <SegmentedControl
                label={t('style.look')}
                value={style.roughness}
                options={LOOK_OPTIONS}
                onChange={(roughness) => onStyleChange({ roughness })}
              />
            </InspectorRow>
          )}
          {show.corners && (
            <InspectorRow label={t('style.corners')}>
              <SegmentedControl
                label={t('style.corners')}
                value={style.edges}
                options={CORNER_OPTIONS}
                onChange={(edges) => onStyleChange({ edges })}
              />
            </InspectorRow>
          )}
        </InspectorSection>
      ),
    });
  }

  if (show.arrow) {
    sections.push({
      key: 'arrow',
      node: (
        <InspectorSection title={t('style.arrow')}>
          <InspectorRow label={t('style.type')}>
            <SegmentedControl
              label={t('style.arrowType')}
              value={style.arrowType}
              options={ARROW_TYPE_OPTIONS}
              onChange={(arrowType) => onStyleChange({ arrowType })}
            />
          </InspectorRow>
          {arrowheadRow('start')}
          {arrowheadRow('end')}
        </InspectorSection>
      ),
    });
  }

  if (show.mindMap) {
    sections.push({
      key: 'mindMap',
      node: (
        <InspectorSection title={t('style.mindMap')}>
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
        </InspectorSection>
      ),
    });
  }

  if (show.shapeText) {
    sections.push({
      key: 'shapeText',
      node: (
        <InspectorSection title={t('style.text')}>
          {/* Its own colour, so words can be set dark on a bright fill. Until
              one is picked they show the stroke's, as they are drawn. */}
          <InspectorRow label={t('style.colour')}>
            <ColorChip
              label={t('style.textColour')}
              value={style.textColor ?? paintStroke(style.strokeColor)}
              expanded={popover?.target === 'text'}
              onOpen={openPopover('text')}
            />
          </InspectorRow>
          {textRows}
        </InspectorSection>
      ),
    });
  }

  sections.push({
    key: 'layer',
    node: (
      <InspectorSection title={t('style.layer')}>
        <InspectorRow label={t('style.opacity')}>
          <PercentControl
            label={t('style.opacity')}
            value={style.opacity}
            onChange={(opacity) => onStyleChange({ opacity })}
          />
        </InspectorRow>
        {canReorder && (
          <InspectorRow label={t('style.arrange')}>
            <ArrangeButtons actions={layerActions} />
          </InspectorRow>
        )}
      </InspectorSection>
    ),
  });

  const arrowheadEnd =
    popover?.target === 'startArrowhead'
      ? 'start'
      : popover?.target === 'endArrowhead'
        ? 'end'
        : null;

  return (
    <div className="cf-properties-container" ref={containerRef}>
      <aside
        aria-label={t('style.style')}
        className={cn(
          menuSurfaceClasses,
          // Never runs off a short viewport; the popovers sit outside it, so
          // scrolling here cannot clip them.
          'flex max-h-[calc(100vh-8rem)] w-60 flex-col overflow-y-auto p-1 pb-1.5 text-xs',
        )}
        data-testid="properties-panel"
      >
        {sections.map(({ key, node }, index) => (
          <Fragment key={key}>
            {index > 0 && <InspectorDivider />}
            {node}
          </Fragment>
        ))}
      </aside>

      {popover?.target === 'cell' && table?.cell && (
        <ColorPickerPopover
          key="cell"
          title={t('tables.cellColour')}
          value={table.cell.color}
          swatches={BACKGROUND_SWATCHES}
          getBoardColors={getBoardColors}
          onPickFromBoard={onPickFromBoard}
          position={popoverPosition}
          trigger={popover.trigger}
          onChange={table.cell.onColor}
          onClose={closePopover}
        />
      )}

      {popover?.target === 'text' && (
        <ColorPickerPopover
          key="text"
          title={t('style.textColour')}
          value={style.textColor ?? paintStroke(style.strokeColor)}
          swatches={TEXT_SWATCHES}
          getBoardColors={getBoardColors}
          onPickFromBoard={onPickFromBoard}
          position={popoverPosition}
          trigger={popover.trigger}
          onChange={(next, transient) =>
            onStyleChange({ textColor: next ?? style.textColor }, transient)
          }
          onClose={closePopover}
        />
      )}

      {(popover?.target === 'stroke' || popover?.target === 'fill') && (
        <ColorPickerPopover
          key={popover.target}
          title={
            popover.target === 'fill'
              ? show.note
                ? t('style.paperColour')
                : t('style.fillColour')
              : strokeName
          }
          value={popover.target === 'stroke' ? style.strokeColor : style.fillColor}
          swatches={
            popover.target === 'stroke'
              ? STROKE_SWATCHES
              : show.bucket
                ? BUCKET_SWATCHES
                : show.note
                  ? NOTE_SWATCHES
                  : BACKGROUND_SWATCHES
          }
          paint={popover.target === 'stroke' ? paintStroke : undefined}
          getBoardColors={getBoardColors}
          onPickFromBoard={onPickFromBoard}
          position={popoverPosition}
          trigger={popover.trigger}
          onChange={(next, transient) =>
            onStyleChange(
              popover.target === 'stroke'
                ? // Stroke has no transparent state, so a cleared value is ignored.
                  { strokeColor: next ?? style.strokeColor }
                : // Nor does the bucket's pour, or a note's paper.
                  { fillColor: show.bucket || show.note ? (next ?? style.fillColor) : next },
              transient,
            )
          }
          onClose={closePopover}
        />
      )}

      {popover?.target === 'outline' && reshape && shapeOutline && (
        <InspectorPopover
          key="outline"
          title={t('style.shapeType')}
          position={popoverPosition}
          trigger={popover.trigger}
          onClose={closePopover}
          className="w-60 p-1"
        >
          <OutlineGrid
            value={shapeOutline}
            columns={6}
            onPick={(outline) => {
              reshape(outline);
              closePopover();
            }}
          />
        </InspectorPopover>
      )}

      {popover && arrowheadEnd && (
        <InspectorPopover
          key={popover.target}
          title={arrowheadEnd === 'start' ? t('style.startArrowhead') : t('style.endArrowhead')}
          position={popoverPosition}
          trigger={popover.trigger}
          onClose={closePopover}
          className="w-44 p-1"
        >
          <ArrowheadGrid
            end={arrowheadEnd}
            columns={3}
            value={arrowheadEnd === 'start' ? style.startArrowhead : style.endArrowhead}
            onPick={(value) => {
              onStyleChange(
                arrowheadEnd === 'start' ? { startArrowhead: value } : { endArrowhead: value },
              );
              closePopover();
            }}
          />
        </InspectorPopover>
      )}
    </div>
  );
}

/** Bring to front, forward, backward and to back, as the context menu orders them. */
export function ArrangeButtons({ actions }: { actions: LayerActions }) {
  const t = useT();
  return (
    <div className="flex gap-0.5">
      <InspectorIconButton label={t('style.bringToFront')} onClick={actions.onBringToFront}>
        <ArrowUpToLine aria-hidden="true" />
      </InspectorIconButton>
      <InspectorIconButton label={t('style.bringForward')} onClick={actions.onBringForward}>
        <MoveUp aria-hidden="true" />
      </InspectorIconButton>
      <InspectorIconButton label={t('style.sendBackward')} onClick={actions.onSendBackward}>
        <MoveDown aria-hidden="true" />
      </InspectorIconButton>
      <InspectorIconButton label={t('style.sendToBack')} onClick={actions.onSendToBack}>
        <ArrowDownToLine aria-hidden="true" />
      </InspectorIconButton>
    </div>
  );
}
