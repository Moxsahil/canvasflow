import { memo, type ReactNode, useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  frameLabel,
  isFrame,
  measureExportSize,
  type ImageSource,
  type Shape,
} from '@canvasflow/canvas-engine';
import { Copy, ImageDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { canvasBackgroundFor } from '../properties/palette';
import { Toggle } from '../settings/settings-ui';
import {
  SurfaceWindow,
  WindowBody,
  WindowButton,
  WindowFooter,
  WindowHeader,
} from '../ui/SurfaceWindow';
import type { SurfaceTheme } from '../ui/surface-palette';
import { usePhoneWindow } from '../ui/breakpoints';
import { PhoneExportSheet } from './PhoneExportSheet';
import {
  canvasToPngBlob,
  copyPngToClipboard,
  EXPORT_SCALES,
  exportScopeFor,
  exportSvgString,
  renderExportCanvas,
  type ImageExportSettings,
} from '../file/export-image';
import { SAVE_FORMATS, saveFile, toFileName } from '../file/save-file';
import { track } from '../analytics/analytics';
import { useT } from '../i18n';
import { serializeBoardFile } from '../file/board-file';
import { embedSceneInPng, embedSceneInSvg } from '../file/scene-metadata';

interface ExportImageDialogProps {
  open: boolean;
  onClose: () => void;
  /** Everything on the board. */
  shapes: readonly Shape[];
  /** The current selection, offered as "only selected". */
  selectedShapes: readonly Shape[];
  boardName: string;
  /** Seeds the dark toggle from the theme the editor is already showing. */
  darkTheme: boolean;
  /** The theme on screen — the dialog surface carries its own palette for each. */
  theme: SurfaceTheme;
  /** Decoded bitmaps for the canvas paths. */
  images?: ImageSource;
  /** Original image bytes as data URIs, for the SVG path. */
  resolveImageDataUrls?: (shapes: readonly Shape[]) => Promise<ReadonlyMap<string, string>>;
}

const FORMATS = ['png', 'svg'] as const;

function ExportImageDialogView({
  open,
  onClose,
  shapes,
  selectedShapes,
  boardName,
  darkTheme,
  theme,
  images,
  resolveImageDataUrls,
}: ExportImageDialogProps) {
  const t = useT();
  const hasSelection = selectedShapes.length > 0;

  const [name, setName] = useState(boardName);
  const [selectionOnly, setSelectionOnly] = useState(hasSelection);
  const [withBackground, setWithBackground] = useState(true);
  const [dark, setDark] = useState(darkTheme);
  const [scale, setScale] = useState<number>(1);
  const [format, setFormat] = useState<(typeof FORMATS)[number]>('png');
  const [embedScene, setEmbedScene] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Re-seed each time the dialog opens: the selection and theme may both have
  // changed since it was last used.
  useEffect(() => {
    if (!open) return;
    // A frame's name is what the file should be called — naming frames is most
    // of why you would name one at all.
    const [only] = selectedShapes;
    const named = selectedShapes.length === 1 && only && isFrame(only) ? frameLabel(only) : null;
    setName(named ?? boardName);
    setSelectionOnly(selectedShapes.length > 0);
    setDark(darkTheme);
    setError(null);
  }, [open, boardName, darkTheme, selectedShapes]);

  /**
   * What the file covers. Selecting a frame and asking for the selection is
   * already a request to export that frame, so it needs no control of its own:
   * a frame is the one shape whose own outline is scaffolding rather than
   * artwork, which is why it alone changes what the export covers — cropped to
   * the frame, so the file comes out the size the frame promised however far
   * its contents overhang. Copy as draws the same line.
   */
  const { shapes: exported, region } = useMemo(
    () => exportScopeFor(shapes, selectionOnly ? selectedShapes : []),
    [shapes, selectionOnly, selectedShapes],
  );

  const settings: ImageExportSettings = useMemo(
    () => ({
      scale,
      withBackground,
      dark,
      embedScene,
      // Resolved against this dialog's own toggle, not the editor's theme:
      // you can export a dark image from a light board, and the background
      // has to follow the checkbox rather than the screen.
      backgroundColor: canvasBackgroundFor(dark ? 'dark' : 'light'),
      region,
    }),
    [scale, withBackground, dark, embedScene, region],
  );

  const dimensions = useMemo(() => {
    // No length check: an export with a region has a size even when nothing is
    // standing in it — an empty frame is a blank image of the frame's size, not
    // nothing at all. Only a scene with neither shapes nor a region has no
    // area, and that is what `measureExportSize` refuses.
    try {
      return measureExportSize(exported, { scale, region });
    } catch {
      return null;
    }
  }, [exported, scale, region]);

  // The preview renders at 1×; only the reported dimensions follow the scale,
  // because a 3× preview would be three times the work for the same picture.
  useEffect(() => {
    if (!open) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    try {
      const { canvas } = renderExportCanvas(exported, { ...settings, scale: 1 }, images);
      const url = canvas.toDataURL('image/png');
      if (!cancelled) setPreview(url);
    } catch {
      if (!cancelled) setPreview(null);
    }
    return () => {
      cancelled = true;
    };
  }, [open, exported, settings, images]);

  const run = useCallback(
    async (action: () => Promise<void>) => {
      setBusy(true);
      setError(null);
      try {
        await action();
      } catch (err) {
        setError(err instanceof Error ? err.message : t('export.failed'));
      } finally {
        setBusy(false);
      }
    },
    [t],
  );

  /** The file as it would be saved: its bytes, its name and its type. */
  const buildFile = useCallback(async () => {
    const fileName = settings.embedScene ? `${name}.canvasflow` : name;
    if (format === 'svg') {
      // Bytes are fetched rather than taken from the decoded cache, so a
      // vector stays a vector in the exported file.
      const dataUrls = await resolveImageDataUrls?.(exported);
      const rendered = exportSvgString(exported, settings, dataUrls);
      const svg = settings.embedScene
        ? embedSceneInSvg(rendered, serializeBoardFile(exported))
        : rendered;
      return { data: svg as string | Blob, fileName, format: 'svg' as const };
    }
    const { canvas } = renderExportCanvas(exported, settings, images);
    const png = await canvasToPngBlob(canvas);
    // Only the exported shapes go in, so opening the image gives back what
    // the image shows rather than a board that disagrees with it.
    const blob = settings.embedScene
      ? await embedSceneInPng(png, serializeBoardFile(exported))
      : png;
    return { data: blob as string | Blob, fileName, format: 'png' as const };
  }, [format, exported, settings, name, images, resolveImageDataUrls]);

  const save = useCallback(
    () =>
      run(async () => {
        const file = await buildFile();
        const result = await saveFile({
          boardName: file.fileName,
          data: file.data,
          format: file.format,
        });
        if (result.status === 'saved') {
          track('image_exported', { format: file.format, scene: settings.embedScene });
          onClose();
        }
      }),
    [buildFile, settings.embedScene, onClose, run],
  );

  /** A phone's own share sheet, with the file attached, where the browser has one. */
  const share = useCallback(
    () =>
      run(async () => {
        const file = await buildFile();
        const { extension, mimeType } = SAVE_FORMATS[file.format];
        const attached = new File([file.data], toFileName(file.fileName, extension), {
          type: mimeType,
        });
        try {
          await navigator.share({ files: [attached], title: name });
          track('image_exported', { format: file.format, scene: settings.embedScene });
          onClose();
        } catch (err) {
          // Closing the share sheet is a choice, not a failure.
          if (err instanceof DOMException && err.name === 'AbortError') return;
          throw err;
        }
      }),
    [buildFile, name, settings.embedScene, onClose, run],
  );

  const copyPng = useCallback(
    () =>
      run(async () => {
        const { canvas } = renderExportCanvas(exported, settings, images);
        // Handed over still encoding: awaiting it first loses Safari the click.
        await copyPngToClipboard(canvasToPngBlob(canvas));
        onClose();
      }),
    [exported, settings, onClose, run, images],
  );

  // Nothing to export is nothing to measure — see `dimensions`.
  const empty = dimensions === null;
  const titleId = useId();
  const phone = usePhoneWindow();
  // Sharing files is a phone browser's, and not every one's.
  const canShareFiles = useMemo(
    () =>
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] }),
    [],
  );

  if (phone) {
    return open ? (
      <PhoneExportSheet
        boardName={boardName}
        theme={theme}
        preview={preview}
        empty={empty}
        dimensions={dimensions}
        format={format}
        scale={scale}
        hasSelection={hasSelection}
        selectedCount={selectedShapes.length}
        selectionOnly={selectionOnly && hasSelection}
        withBackground={withBackground}
        dark={dark}
        embedScene={embedScene}
        name={name}
        busy={busy}
        error={error}
        canShare={canShareFiles}
        onFormat={setFormat}
        onScale={setScale}
        onSelectionOnly={setSelectionOnly}
        onBackground={setWithBackground}
        onDark={setDark}
        onEmbed={setEmbedScene}
        onName={setName}
        onCopy={copyPng}
        onSave={save}
        onShare={share}
        onClose={onClose}
      />
    ) : null;
  }

  return (
    <SurfaceWindow
      open={open}
      theme={theme}
      onClose={onClose}
      width={820}
      labelledBy={titleId}
      data-testid="export-image-dialog"
    >
      <WindowHeader titleId={titleId} title={t('export.title')} onClose={onClose} />

      {/* Two columns rather than one long scroll: the preview wants height and
          the settings want width. */}
      <WindowBody className="grid-cols-[minmax(0,1fr)_330px] gap-[22px]">
        <div
          className="flex min-h-[330px] items-center justify-center rounded-[12px] border border-[var(--surface-border)] bg-[radial-gradient(var(--surface-border)_1px,transparent_1px)] bg-size-[22px_22px] p-[16px]"
          aria-live="polite"
        >
          {preview ? (
            <img
              src={preview}
              alt={t('export.preview')}
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <span className="text-[11.5px] text-[var(--surface-fg-muted)]">
              {empty ? t('export.nothingToPreview') : t('export.preparing')}
            </span>
          )}
        </div>

        <div className="grid min-w-0 content-start gap-[4px]">
          <div className="flex flex-col">
            <SettingLine title={t('export.scale')}>
              <Segments
                label={t('export.scaleLabel')}
                options={EXPORT_SCALES}
                value={scale as (typeof EXPORT_SCALES)[number]}
                onChange={setScale}
                show={(choice) => `${choice}×`}
              />
            </SettingLine>
          </div>

          <div className="flex flex-col">
            <SettingLine
              title={t('export.onlySelection')}
              hint={hasSelection ? t('export.onlySelectionHint') : t('export.nothingSelected')}
              off={!hasSelection}
            >
              <Toggle
                label={t('export.onlySelection')}
                on={selectionOnly && hasSelection}
                disabled={!hasSelection}
                onChange={setSelectionOnly}
              />
            </SettingLine>
            <SettingLine title={t('export.background')} hint={t('export.backgroundHint')}>
              <Toggle
                label={t('export.background')}
                on={withBackground}
                onChange={setWithBackground}
              />
            </SettingLine>
            <SettingLine title={t('export.dark')} hint={t('export.darkHint')}>
              <Toggle label={t('export.dark')} on={dark} onChange={setDark} />
            </SettingLine>
            <SettingLine title={t('export.embed')} hint={t('export.embedHint')}>
              <Toggle label={t('export.embed')} on={embedScene} onChange={setEmbedScene} />
            </SettingLine>
          </div>
        </div>
      </WindowBody>

      <WindowFooter status={error} danger>
        <Segments
          label={t('export.file')}
          options={FORMATS}
          value={format}
          onChange={setFormat}
          show={(choice) => choice.toUpperCase()}
          className="order-first"
        />
        <WindowButton onClick={copyPng} disabled={empty || busy}>
          <Copy aria-hidden="true" />
          {t('export.copy')}
        </WindowButton>
        <WindowButton variant="primary" onClick={save} disabled={empty || busy}>
          <ImageDown aria-hidden="true" />
          {t('common.save')}
        </WindowButton>
      </WindowFooter>
    </SurfaceWindow>
  );
}

/** A setting as one hairline row: its name and hint on the left, the control on the right. */
function SettingLine({
  title,
  hint,
  off = false,
  children,
}: {
  title: ReactNode;
  hint?: string;
  /** Dims the words for a setting that has nothing to act on. */
  off?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-[50px] items-center gap-[14px] border-t border-[var(--surface-line)] py-[7px] first:border-t-0">
      <div className={cn('grid min-w-0 flex-1 gap-[2px]', off && 'opacity-55')}>
        <span className="text-[12.5px] font-medium">{title}</span>
        {hint && <span className="text-[11.5px] text-[var(--surface-fg-muted)]">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/**
 * A short choice as segments rather than a menu: it is on show, and one click
 * away. The arrow keys move between them, as in any radio group.
 */
function Segments<T extends string | number>({
  label,
  options,
  value,
  onChange,
  show,
  className,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
  show: (choice: T) => string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'inline-flex shrink-0 rounded-[8px] bg-[var(--surface-wash)] p-[2px]',
        className,
      )}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const index = options.indexOf(value);
        const nextIndex = Math.min(
          options.length - 1,
          Math.max(0, index + (event.key === 'ArrowRight' ? 1 : -1)),
        );
        const next = options[nextIndex];
        if (next === undefined) return;
        onChange(next);
        (
          event.currentTarget.querySelector(`[data-segment="${nextIndex}"]`) as HTMLElement | null
        )?.focus();
      }}
    >
      {options.map((choice, index) => {
        const selected = choice === value;
        return (
          <button
            key={choice}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            data-segment={index}
            onClick={() => onChange(choice)}
            className={cn(
              'h-[26px] min-w-[38px] rounded-[6px] px-[9px] text-[12px] font-medium tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--surface-accent)]',
              selected
                ? 'bg-[var(--surface-thumb)] text-[var(--surface-fg)] shadow-[var(--surface-thumb-shadow)]'
                : 'text-[var(--surface-fg-muted)] hover:text-[var(--surface-fg)]',
            )}
          >
            {show(choice)}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Drawn again only when what it is given changes: what it is given holds still while the board pans, so a pan does not draw it again while it is shut.
 */
export const ExportImageDialog = memo(ExportImageDialogView);
