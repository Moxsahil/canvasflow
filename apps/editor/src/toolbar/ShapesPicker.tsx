import { useState } from 'react';
import { GEO_KINDS, type GeoKind } from '@canvasflow/canvas-engine';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useT } from '../i18n';
import { GEO_ICONS, GEO_NAMES } from '../tools/geo-shapes';
import './ShapesPicker.css';

interface ShapesPickerProps {
  /** The outline the tool draws: the one picked last. */
  geo: GeoKind;
  /** Whether the shapes tool is the one in hand. */
  active: boolean;
  /** Take up the shapes tool, drawing the outline it already has. */
  onSelectTool: () => void;
  /** Take up the shapes tool, drawing this outline from now on. */
  onPick: (geo: GeoKind) => void;
  /** Where the grid portals. Outside `.cf-editor` its tokens are empty. */
  container: HTMLElement | null;
}

/**
 * The shapes tool's slot: a button showing the outline it draws, which takes
 * up the tool and opens a grid of every outline to pick another from.
 *
 * Opening the grid takes the tool up as well, so the shape shown can be drawn
 * straight away: a press on the board both closes the grid and starts the
 * shape. Picking from the grid is the other errand, and closes it.
 *
 * A popover around the grid for what surrounds it — dismissing on a press
 * anywhere else and on Escape — as the toolbar's overflow list is.
 */
export function ShapesPicker({ geo, active, onSelectTool, onPick, container }: ShapesPickerProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  // The name under the grid: the outline the pointer is on, or the one picked.
  const [pointed, setPointed] = useState<GeoKind | null>(null);
  const Icon = GEO_ICONS[geo];

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setPointed(null);
        if (next) onSelectTool();
      }}
    >
      <PopoverTrigger
        className="cf-shapes-picker__trigger"
        data-active={active || undefined}
        data-open={open || undefined}
        aria-label={t('tools.geo')}
        aria-keyshortcuts="G"
        data-testid="toolbar-geo"
      >
        <Icon aria-hidden="true" />
        {/* The corner mark that says this slot opens onto more. */}
        <span className="cf-shapes-picker__more" aria-hidden="true" />
      </PopoverTrigger>

      <PopoverContent
        container={container}
        side="top"
        align="center"
        sideOffset={10}
        // The dock's own surface, as the overflow list has — see ToolOverflow
        // for why these are utilities rather than rules in the stylesheet.
        className="flex w-auto flex-col gap-1 rounded-2xl border-(--dock-border-color) bg-(--dock-bg-color) p-1.5 text-(--text-primary-color) shadow-none backdrop-blur-xl backdrop-saturate-150"
        // Focus stays on the board, so the next key goes to the canvas.
        onOpenAutoFocus={(event) => event.preventDefault()}
        aria-label={t('tools.geo')}
        data-testid="shapes-picker"
      >
        <div className="cf-shapes-picker__grid" role="group" aria-label={t('tools.geo')}>
          {GEO_KINDS.map((kind) => {
            const KindIcon = GEO_ICONS[kind];
            return (
              <button
                key={kind}
                type="button"
                className="cf-shapes-picker__item"
                data-active={(active && kind === geo) || undefined}
                aria-label={t(GEO_NAMES[kind])}
                aria-pressed={active && kind === geo}
                data-testid={`shapes-picker-${kind}`}
                onPointerEnter={() => setPointed(kind)}
                onPointerLeave={() => setPointed((was) => (was === kind ? null : was))}
                onFocus={() => setPointed(kind)}
                onClick={() => {
                  onPick(kind);
                  // Picking is the whole errand; the grid would cover the board.
                  setOpen(false);
                }}
              >
                <KindIcon />
              </button>
            );
          })}
        </div>
        <p className="cf-shapes-picker__name" aria-hidden="true">
          {t(GEO_NAMES[pointed ?? geo])}
        </p>
      </PopoverContent>
    </Popover>
  );
}
