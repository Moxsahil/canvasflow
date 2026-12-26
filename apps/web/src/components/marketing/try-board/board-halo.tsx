'use client';

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { strokeColorFor, type BoxOutline } from '@canvasflow/canvas-engine';
import { ChevronDown, GripVertical, Layers, Type } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ColourPicker, Swatch } from './board-colour-picker';
import {
  ALIGNS,
  ARROW_TYPES,
  CONTROL,
  DASHES,
  Grid,
  HEADS,
  LAYERS,
  LOOKS,
  OUTLINES,
  Opacity,
  PATTERNS,
  PRESSURES,
  Row,
  SIZES,
  Segments,
  Stepper,
  type Arrange,
} from './board-controls';
import { RoundEdgeIcon, SharpEdgeIcon } from './board-icons';
import { FOCUS, MUTED, SHEET, SMALL_LABEL, WELL, WELL_HOVER } from './board-look';
import {
  FILL_PICKS,
  FONTS,
  NOTE_PICKS,
  STROKE_PICKS,
  TEXT_PICKS,
  type BoardStyle,
  type Sections,
} from './board-style';
import { EDGE, haloPlacement, type ScreenRect, type Size } from './halo-placement';
import { keepInside } from './keep-inside';
import { useDismiss } from './use-dismiss';

type Menu =
  | 'stroke'
  | 'fill'
  | 'outline'
  | 'text'
  | 'textColour'
  | 'line'
  | 'look'
  | 'arrow'
  | 'opacity'
  | 'arrange';

const CHIP = cn(
  'inline-flex h-(--chip) min-w-(--chip) shrink-0 cursor-pointer items-center justify-center gap-1 rounded-md px-1.5 text-xs font-medium tabular-nums [&_svg]:size-4',
  WELL_HOVER,
  FOCUS,
  'aria-expanded:bg-neutral-50/10 aria-pressed:bg-neutral-50/10',
);

const Separator = () => (
  <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-neutral-600" />
);

const Chevron = () => (
  <ChevronDown aria-hidden="true" className={cn('size-2.5! shrink-0', MUTED)} />
);

/**
 * The editor's floating style bar: what the selection looks like, or what the
 * next shape will, as one slim row over the selection. Each chip opens a small
 * menu, and only the chips that apply are there.
 */
export function Halo({
  style,
  show,
  anchor,
  board,
  room,
  pin,
  onPin,
  touch,
  outline,
  onStyle,
  onOutline,
  onArrange,
}: {
  style: BoardStyle;
  show: Sections;
  /** The selection's box on the board, or null with nothing selected. */
  anchor: ScreenRect | null;
  board: Size;
  room: { readonly top: number; readonly bottom: number };
  /** Where it was dragged to, or null while it follows the selection. */
  pin: { readonly x: number; readonly y: number } | null;
  onPin: (pin: { x: number; y: number } | null) => void;
  touch: boolean;
  /** What the selected boxes are drawn as, when all of them can be turned into another. */
  outline: BoxOutline | null;
  /** `going` while a drag is still choosing. */
  onStyle: (patch: Partial<BoardStyle>, going?: boolean) => void;
  onOutline: (outline: BoxOutline) => void;
  /** For a single selected shape. */
  onArrange?: (to: Arrange) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const grip = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(
    null,
  );
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  /** The open menu, and its chip's edges from the bar's left. */
  const [open, setOpen] = useState<{ menu: Menu; left: number; right: number } | null>(null);
  const close = useCallback(() => setOpen(null), []);
  useDismiss(open !== null, root, close);

  // Which chips there are sets its width, and that where it stands.
  useLayoutEffect(() => {
    const element = bar.current!;
    const measure = () => setSize({ width: element.offsetWidth, height: element.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const place = haloPlacement(anchor, size, board, room, pin);

  // A note's ink is drawn as stored; the rest follow the board's theme.
  const paint = (colour: string) => (show.note ? colour : strokeColorFor(colour, true));
  const wordColour = style.textColor ?? paint(style.strokeColor);
  // The ink of a note or of text is its words.
  const inkIsText = show.text || show.note;
  const inkName = inkIsText ? 'Text colour' : 'Stroke colour';
  const fillName = show.note ? 'Paper colour' : 'Fill colour';
  const shape = OUTLINES.find(({ value }) => value === outline);

  const chip = (menu: Menu, name: string, label: string, children: ReactNode) => (
    <button
      type="button"
      title={name}
      aria-label={label}
      aria-expanded={open?.menu === menu}
      onClick={(event) => {
        const from = root.current!.getBoundingClientRect().left;
        const box = event.currentTarget.getBoundingClientRect();
        setOpen((was) =>
          was?.menu === menu ? null : { menu, left: box.left - from, right: box.right - from },
        );
      }}
      className={CHIP}
    >
      {children}
      <Chevron />
    </button>
  );

  /** Beside its chip, lined up by whichever edge keeps it over the bar. */
  const menuPlace = (): CSSProperties => ({
    ...(place.opensUp ? { bottom: 'calc(100% + 6px)' } : { top: 'calc(100% + 6px)' }),
    ...(open!.left + open!.right > size.width
      ? { right: size.width - open!.right }
      : { left: open!.left }),
  });
  const menu = (of: Menu, title: string, children: ReactNode, className = 'w-60') =>
    open?.menu === of && (
      <div
        key={of}
        ref={keepInside}
        role="dialog"
        aria-label={title}
        className={cn(SHEET, 'absolute z-10 flex flex-col p-1 pb-1.5 text-xs', className)}
        style={menuPlace()}
      >
        <p className={SMALL_LABEL}>{title}</p>
        {children}
      </div>
    );

  return (
    <div
      ref={root}
      // Under the toolbar, whose lists open over it, but its own menus over all.
      className={cn('absolute', open ? 'z-30' : 'z-10')}
      // Unseen until measured, so its first frame isn't in the wrong place.
      style={
        {
          '--chip': touch ? '2.25rem' : '1.75rem',
          left: place.left,
          top: place.top,
          visibility: size.width ? undefined : 'hidden',
        } as CSSProperties
      }
    >
      <div
        ref={bar}
        role="group"
        aria-label="Style"
        className={cn(
          SHEET,
          'flex w-max items-center gap-0.5 overflow-x-auto rounded-[14px] p-0.75 [scrollbar-width:none]',
        )}
        // Wider than a phone's board, it slides along instead.
        style={{ maxWidth: board.width - EDGE * 2 }}
      >
        <button
          type="button"
          aria-label="Move style bar"
          title="Drag to move, double-click to put back"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            grip.current = {
              x: event.clientX,
              y: event.clientY,
              left: place.left,
              top: place.top,
              moved: false,
            };
            close();
          }}
          onPointerMove={(event) => {
            const start = grip.current;
            if (!start) return;
            const dx = event.clientX - start.x;
            const dy = event.clientY - start.y;
            start.moved ||= Math.hypot(dx, dy) >= 3;
            if (start.moved) onPin({ x: start.left + dx, y: start.top + dy });
          }}
          onPointerUp={() => {
            grip.current = null;
          }}
          onPointerCancel={() => {
            grip.current = null;
          }}
          onDoubleClick={() => onPin(null)}
          className={cn(CHIP, MUTED, 'cursor-grab touch-none px-0.5 active:cursor-grabbing')}
        >
          <GripVertical aria-hidden="true" className="size-3.5!" />
        </button>

        {(show.stroke || inkIsText) &&
          chip(
            'stroke',
            inkName,
            `${inkName}: ${style.strokeColor}`,
            <Swatch paint={paint(style.strokeColor)} className="size-4 rounded-full" />,
          )}
        {(show.fill || show.note) &&
          chip(
            'fill',
            fillName,
            `${fillName}: ${style.fillColor ?? 'none'}`,
            <Swatch paint={style.fillColor} className="size-4 rounded-full" />,
          )}
        {(show.stroke || inkIsText) && <Separator />}
        {shape && chip('outline', 'Shape type', `Shape type: ${shape.label}`, shape.icon)}
        {(inkIsText || show.words) &&
          chip(
            'text',
            'Text',
            'Text style',
            <span className="text-[13px]" style={{ fontFamily: style.fontFamily }}>
              Aa
            </span>,
          )}
        {show.words &&
          chip(
            'textColour',
            'Text colour',
            `Text colour: ${wordColour}`,
            <span className="flex flex-col items-center leading-none">
              <Type aria-hidden="true" className="size-3.5!" />
              <span
                className="mt-0.5 h-[3px] w-3.5 rounded-full"
                style={{ backgroundColor: wordColour }}
              />
            </span>,
          )}
        {show.stroke &&
          chip(
            'line',
            'Line',
            'Line',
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
                  { solid: undefined, dashed: '4 3.5', dotted: '0.1 4' }[style.strokeStyle]
                }
              />
            </svg>,
          )}
        {show.treatments &&
          chip('look', 'Look', 'Look', LOOKS.find(({ value }) => value === style.roughness)?.icon)}
        {show.corners && (
          <button
            type="button"
            title="Rounded corners"
            aria-label="Rounded corners"
            aria-pressed={style.edges === 'round'}
            onClick={() => onStyle({ edges: style.edges === 'round' ? 'sharp' : 'round' })}
            className={CHIP}
          >
            {style.edges === 'round' ? <RoundEdgeIcon /> : <SharpEdgeIcon />}
          </button>
        )}
        {show.arrow &&
          chip(
            'arrow',
            'Arrow',
            'Arrow',
            ARROW_TYPES.find(({ value }) => value === style.arrowType)?.icon,
          )}
        {(show.stroke || inkIsText) && <Separator />}
        {chip('opacity', 'Opacity', `Opacity: ${style.opacity}%`, <span>{style.opacity}%</span>)}
        {onArrange && chip('arrange', 'Arrange', 'Arrange', <Layers aria-hidden="true" />)}
      </div>

      {menu(
        'stroke',
        inkName,
        <ColourPicker
          value={style.strokeColor}
          picks={STROKE_PICKS}
          paint={paint}
          onChange={(value, going) => onStyle({ strokeColor: value ?? style.strokeColor }, going)}
          onPicked={close}
        />,
        'w-52',
      )}
      {menu(
        'textColour',
        'Text colour',
        <ColourPicker
          value={wordColour}
          picks={TEXT_PICKS}
          paint={(value) => value}
          onChange={(value, going) => onStyle({ textColor: value }, going)}
          onPicked={close}
        />,
        'w-52',
      )}
      {menu(
        'fill',
        fillName,
        <ColourPicker
          value={style.fillColor}
          picks={show.note ? NOTE_PICKS : FILL_PICKS}
          paint={(value) => value}
          extra={
            show.pattern && (
              <Row label="Pattern">
                <Segments
                  label="Fill pattern"
                  value={style.fillStyle}
                  options={PATTERNS}
                  onChange={(fillStyle) => onStyle({ fillStyle })}
                />
              </Row>
            )
          }
          onChange={(value, going) => onStyle({ fillColor: value }, going)}
          onPicked={close}
        />,
        'w-52',
      )}
      {menu(
        'outline',
        'Shape type',
        <Grid
          columns={6}
          value={outline}
          options={OUTLINES}
          onPick={(next) => {
            onOutline(next);
            close();
          }}
        />,
      )}
      {menu(
        'line',
        'Line',
        <>
          <Row label="Weight">
            <Stepper
              value={style.strokeWidth}
              onChange={(strokeWidth) => onStyle({ strokeWidth })}
            />
          </Row>
          {show.treatments && (
            <Row label="Dash">
              <Segments
                label="Stroke dash"
                value={style.strokeStyle}
                options={DASHES}
                onChange={(strokeStyle) => onStyle({ strokeStyle })}
              />
            </Row>
          )}
          {show.pressure && (
            <Row label="Pressure">
              <Segments
                label="Pressure"
                value={style.simulatePressure}
                options={PRESSURES}
                onChange={(simulatePressure) => onStyle({ simulatePressure })}
              />
            </Row>
          )}
        </>,
      )}
      {menu(
        'look',
        'Look',
        <Row label="Style">
          <Segments
            label="Look"
            value={style.roughness}
            options={LOOKS}
            onChange={(roughness) => onStyle({ roughness })}
          />
        </Row>,
      )}
      {menu(
        'arrow',
        'Arrow',
        <>
          <Row label="Type">
            <Segments
              label="Arrow type"
              value={style.arrowType}
              options={ARROW_TYPES}
              onChange={(arrowType) => onStyle({ arrowType })}
            />
          </Row>
          <p className={cn(SMALL_LABEL, 'pt-2')}>Start</p>
          <Grid
            columns={5}
            value={style.startArrowhead}
            options={HEADS}
            mirrored
            onPick={(startArrowhead) => onStyle({ startArrowhead })}
          />
          <p className={SMALL_LABEL}>End</p>
          <Grid
            columns={5}
            value={style.endArrowhead}
            options={HEADS}
            onPick={(endArrowhead) => onStyle({ endArrowhead })}
          />
        </>,
      )}
      {menu(
        'text',
        'Text',
        <>
          <Row label="Font">
            <FontPicker
              value={style.fontFamily}
              onChange={(fontFamily) => onStyle({ fontFamily })}
            />
          </Row>
          <Row label="Size">
            <Segments
              label="Font size"
              value={style.fontSize}
              options={SIZES}
              onChange={(fontSize) => onStyle({ fontSize })}
            />
          </Row>
          <Row label="Align">
            <Segments
              label="Text align"
              value={style.textAlign}
              options={ALIGNS}
              onChange={(textAlign) => onStyle({ textAlign })}
            />
          </Row>
        </>,
      )}
      {menu(
        'opacity',
        'Opacity',
        <Row label="Opacity">
          <Opacity value={style.opacity} onChange={(opacity) => onStyle({ opacity })} />
        </Row>,
      )}
      {onArrange &&
        menu(
          'arrange',
          'Arrange',
          LAYERS.map(({ to, label, Glyph }) => (
            <button
              key={to}
              type="button"
              onClick={() => {
                onArrange(to);
                close();
              }}
              className={cn(
                'flex min-h-7 w-full cursor-pointer items-center justify-between rounded-md px-2 text-left hover:bg-neutral-50/7',
                FOCUS,
              )}
            >
              {label}
              <Glyph aria-hidden="true" className="size-4 shrink-0" />
            </button>
          )),
          'w-52 gap-y-0.5',
        )}
    </div>
  );
}

/** The font in effect, set in itself, opening onto the others. */
function FontPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useDismiss(
    open,
    root,
    useCallback(() => setOpen(false), []),
  );
  const font = FONTS.find((each) => each.value === value) ?? FONTS[0];
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={`Font: ${font.label}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn(
          'flex h-6 cursor-pointer items-center gap-2 rounded-[5px] px-1.5 text-left font-medium aria-expanded:bg-neutral-50/10',
          CONTROL,
          WELL,
          WELL_HOVER,
          FOCUS,
        )}
      >
        <span className="min-w-0 flex-1 truncate" style={{ fontFamily: font.value }}>
          {font.label}
        </span>
        <ChevronDown aria-hidden="true" className={cn('size-3 shrink-0', MUTED)} />
      </button>
      {open && (
        <div
          ref={keepInside}
          className={cn(
            SHEET,
            CONTROL,
            'absolute top-[calc(100%+4px)] right-0 z-20 flex flex-col gap-0.5 p-1',
          )}
        >
          {FONTS.map((each) => (
            <button
              key={each.value}
              type="button"
              aria-pressed={each === font}
              onClick={() => {
                onChange(each.value);
                setOpen(false);
              }}
              className={cn(
                'cursor-pointer rounded-md px-2 py-1 text-left aria-pressed:bg-neutral-50/10',
                WELL_HOVER,
                FOCUS,
              )}
              style={{ fontFamily: each.value }}
            >
              {each.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
