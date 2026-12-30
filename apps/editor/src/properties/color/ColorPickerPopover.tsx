import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Pipette } from 'lucide-react';
import { cn } from '@/lib/utils';
import { menuLabelClasses, menuSeparatorClasses } from '@/components/ui/menu-look';
import { InspectorPopover, keepSliderKeys, PickerCell, Swatch } from '../inspector';
import { useT, type TranslationKey } from '../../i18n';
import { ColorField } from './ColorField';
import { hexToHsv, hsvToHex, parseHex, rgbToHex, type Hsv } from './hsv';

/** Where the controls rest with no colour set: a full one, so the hue slider shows at once. */
const FALLBACK_HSV: Hsv = { h: 210, s: 0.85, v: 0.9 };

interface ColorPickerPopoverProps {
  title: string;
  value: string | null;
  /** The quick picks. A `null` one is "no colour", which only fill offers. */
  swatches: ReadonlyArray<{ readonly value: string | null; readonly labelKey: TranslationKey }>;
  /** The colours already on the board, read once as the popover opens. */
  getBoardColors?: () => string[];
  /** Bring up the pipette over the board, and hand back the colour picked with it. */
  onPickFromBoard?: (onPick: (colour: string) => void) => void;
  /** How the board paints a colour, when that differs from the stored one. */
  paint?: (value: string) => string;
  /** Where it sits within its containing block — see InspectorPopover. */
  position: CSSProperties;
  /** Controls that belong with the colour, shown under the quick picks. */
  extra?: ReactNode;
  /** Clicks here don't count as clicking away — the trigger toggles instead. */
  trigger: HTMLElement;
  onChange: (value: string | null, transient: boolean) => void;
  onClose: () => void;
}

/** A row of round swatches, one of them ringed when it is the colour in effect. */
function SwatchRow({
  value,
  swatches,
  paint,
  onPick,
}: {
  value: string | null;
  swatches: ReadonlyArray<{ readonly value: string | null; readonly label: string }>;
  paint: (value: string) => string;
  onPick: (value: string | null) => void;
}) {
  return (
    <div className="grid grid-cols-8 gap-[5px] px-2 pt-1">
      {swatches.map((swatch) => (
        <PickerCell
          key={swatch.value ?? 'none'}
          variant="colour"
          label={swatch.label}
          selected={swatch.value === (value?.toLowerCase() ?? null)}
          className="aspect-square rounded-full"
          onPick={() => onPick(swatch.value)}
        >
          <Swatch
            value={swatch.value}
            paint={swatch.value ? paint(swatch.value) : null}
            className="size-full rounded-full"
          />
        </PickerCell>
      ))}
    </div>
  );
}

/**
 * The colour a chip opens: the quick picks first, since most changes are one
 * of those, then the board's own colours, then the colour field, hue and hex code for anything else.
 *
 * A quick pick closes the popover — it is a whole choice. The field keeps it
 * open, since it is adjusted rather than picked.
 */
export function ColorPickerPopover({
  title,
  value,
  swatches,
  getBoardColors,
  onPickFromBoard,
  paint = (colour) => colour,
  position,
  extra,
  trigger,
  onChange,
  onClose,
}: ColorPickerPopoverProps) {
  const t = useT();
  const [hsv, setHsv] = useState<Hsv>(() =>
    value ? (hexToHsv(value) ?? FALLBACK_HSV) : FALLBACK_HSV,
  );
  // Held as they were on opening: dragging through the field repaints the
  // selection, and a row following that would shuffle under the pointer.
  const [onBoard] = useState(() => getBoardColors?.() ?? []);
  const [hexDraft, setHexDraft] = useState(value ?? '');

  // Follow the value when it changes from outside (a quick pick, a different
  // shape being selected) without fighting the user mid-drag.
  useEffect(() => {
    setHexDraft(value ?? '');
    if (value) {
      const next = hexToHsv(value);
      // The controls already standing on this colour stay put: a grey has no hue
      // to read back, and black no saturation either, so the sliders would jump.
      if (next) {
        setHsv((current) => (hsvToHex(current) === value.toLowerCase() ? current : next));
      }
    }
  }, [value]);

  const applyHsv = (next: Hsv, transient: boolean) => {
    setHsv(next);
    const hex = hsvToHex(next);
    setHexDraft(hex);
    onChange(hex, transient);
  };

  const commitHexDraft = () => {
    const rgb = parseHex(hexDraft);
    if (!rgb) {
      setHexDraft(value ?? '');
      return;
    }
    const hex = rgbToHex(rgb);
    setHexDraft(hex);
    onChange(hex, false);
  };

  const pickSwatch = (next: string | null) => {
    onChange(next, false);
    onClose();
  };

  // The popover steps aside, since it covers part of what can be picked.
  const pickFromBoard = () => {
    onPickFromBoard?.((seen) => {
      // The pipette reads a colour as painted. One that is a swatch in this
      // theme's paint is that swatch: ink stays ink on the other theme's board.
      const swatch = swatches.find(
        ({ value: stored }) => stored !== null && paint(stored).toLowerCase() === seen,
      );
      onChange(swatch?.value ?? seen, false);
    });
    onClose();
  };

  return (
    <InspectorPopover
      title={title}
      position={position}
      trigger={trigger}
      onClose={onClose}
      className="w-52 gap-2 p-1 pb-3"
    >
      <SwatchRow
        value={value}
        swatches={swatches.map((swatch) => ({ value: swatch.value, label: t(swatch.labelKey) }))}
        paint={paint}
        onPick={pickSwatch}
      />

      {onBoard.length > 0 && (
        <div role="group" aria-label={t('style.boardColours')} className="flex flex-col gap-1">
          <span className={cn(menuLabelClasses, 'py-0')}>{t('style.boardColours')}</span>
          <SwatchRow
            value={value}
            swatches={onBoard.map((colour) => ({ value: colour, label: colour.toUpperCase() }))}
            paint={paint}
            onPick={pickSwatch}
          />
        </div>
      )}

      {extra}

      <div role="separator" className={cn(menuSeparatorClasses, 'my-1')} />

      <div className="flex flex-col gap-3 px-2">
        <ColorField label={title} value={hsv} onChange={applyHsv} />

        <label className="flex flex-col gap-1.5">
          <span className={cn(menuLabelClasses, 'p-0')}>{t('style.hue')}</span>
          <input
            className="cf-color-popover__hue"
            type="range"
            min={0}
            max={359}
            value={Math.round(hsv.h) % 360}
            aria-label={t('style.hue')}
            onChange={(e) => applyHsv({ ...hsv, h: Number(e.target.value) }, true)}
            onPointerUp={() => onChange(hsvToHex(hsv), false)}
            onKeyDown={keepSliderKeys}
            onKeyUp={() => onChange(hsvToHex(hsv), false)}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className={cn(menuLabelClasses, 'p-0')}>{t('style.hexCode')}</span>
          <span className="flex items-center gap-1 rounded-[5px] bg-neutral-950/5 px-2 py-1.5 font-mono text-xs dark:bg-neutral-50/5">
            <span aria-hidden="true" className="text-neutral-500 dark:text-neutral-400">
              #
            </span>
            <input
              value={hexDraft.replace(/^#/, '')}
              spellCheck={false}
              aria-label={t('style.hexCode')}
              className="w-full border-0 bg-transparent p-0 font-mono text-xs uppercase outline-none"
              onChange={(e) => setHexDraft(e.target.value)}
              onBlur={commitHexDraft}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') commitHexDraft();
              }}
            />
            {onPickFromBoard && (
              <button
                type="button"
                title={t('style.pickFromBoard')}
                aria-label={t('style.pickFromBoard')}
                className="-my-1 -mr-1 grid size-6 shrink-0 place-items-center rounded-[5px] text-neutral-500 outline-none hover:bg-neutral-950/10 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-(--focus-highlight-color) dark:text-neutral-400 dark:hover:bg-neutral-50/10 dark:hover:text-neutral-50"
                onClick={pickFromBoard}
              >
                <Pipette aria-hidden="true" className="size-3.5" />
              </button>
            )}
          </span>
        </label>
      </div>
    </InspectorPopover>
  );
}
