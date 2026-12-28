import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import { Plus } from 'lucide-react';
import { slidesInOrder, type FrameShape, type Shape } from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { useT } from '../i18n';
import { formatDay } from '../settings/account-format';
import { INPUT, SCROLLBAR } from '../settings/settings-ui';
import {
  SurfaceWindow,
  WindowBody,
  WindowButton,
  WindowFooter,
  WindowHeader,
} from '../ui/SurfaceWindow';
import {
  SavedTemplateError,
  TEMPLATE_NAME_MAX,
  templateFromSlides,
  tooLargeForTemplate,
  type SavedTemplate,
} from './saved-templates';
import { SlidePicture } from './SlidePicture';
import { SLIDE_TEMPLATES } from './templates';
import type { SavedTemplates } from './useSavedTemplates';

interface Look {
  readonly dark: boolean;
  readonly background: string;
}

const LINK =
  'cursor-pointer rounded-[5px] text-[12px] font-medium text-[var(--surface-fg)] underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[var(--surface-accent)] disabled:opacity-60';

/**
 * Decks to start a presentation from, a person's own first: the decks down the
 * side, and every slide of the one picked, drawn as the board would draw them.
 * It is also where the board's slides are saved as a deck of one's own.
 */
export function SlideTemplatesWindow({
  open,
  startSaving,
  dark,
  background,
  slides,
  shapes,
  boardName,
  saved,
  onUse,
  onClose,
}: Look & {
  open: boolean;
  /** Open on saving the board's slides rather than on the decks. */
  startSaving: boolean;
  /** The board's slides, first to last, and everything showing on it. */
  slides: readonly FrameShape[];
  shapes: readonly Shape[];
  /** The name offered for a deck saved from this board. */
  boardName: string;
  saved: SavedTemplates;
  onUse: (deck: readonly Shape[]) => void;
  onClose: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [pickedId, setPickedId] = useState(SLIDE_TEMPLATES[0]!.id);
  const { load } = saved;

  const canSave = saved.enabled && slides.length > 0;
  // Before it is painted, so it never opens on where it was left.
  useLayoutEffect(() => {
    if (open) setSaving(startSaving);
  }, [open, startSaving]);
  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const look = { dark, background };
  return saving && canSave ? (
    <SaveSlides
      {...look}
      key="save"
      open={open}
      slides={slides}
      shapes={shapes}
      boardName={boardName}
      saved={saved}
      onSaved={(id) => {
        setPickedId(id);
        setSaving(false);
      }}
      onBack={() => setSaving(false)}
      onClose={onClose}
    />
  ) : (
    <PickTemplate
      {...look}
      key="pick"
      open={open}
      hasSlides={slides.length > 0}
      saved={saved}
      pickedId={pickedId}
      onPick={setPickedId}
      onSave={canSave ? () => setSaving(true) : null}
      onUse={onUse}
      onClose={onClose}
    />
  );
}

function PickTemplate({
  open,
  dark,
  background,
  hasSlides,
  saved,
  pickedId,
  onPick,
  onSave,
  onUse,
  onClose,
}: Look & {
  open: boolean;
  /** Whether the board has slides already, which the deck will follow. */
  hasSlides: boolean;
  saved: SavedTemplates;
  pickedId: string;
  onPick: (id: string) => void;
  /** Save the board's slides; null when there are none, or no account to keep them in. */
  onSave: (() => void) | null;
  onUse: (deck: readonly Shape[]) => void;
  onClose: () => void;
}) {
  const t = useT();
  const own = saved.items.find(({ id }) => id === pickedId) ?? null;
  const readyMade = SLIDE_TEMPLATES.find(({ id }) => id === pickedId) ?? SLIDE_TEMPLATES[0]!;
  const pickedNow = own?.id ?? readyMade.id;
  const deck = own ? saved.shapesOf(own.id) : readyMade.shapes();

  // Escape gives up a rename or a delete first, and closes the window after that.
  const cancelEdit = useRef<(() => void) | null>(null);

  const { read } = saved;
  const ownId = own?.id ?? null;
  useEffect(() => {
    if (open && ownId) read(ownId);
  }, [open, ownId, read]);

  const row = (id: string, name: string, line: string) => (
    <label
      key={id}
      className="relative block shrink-0 cursor-pointer rounded-[10px] border border-transparent px-[12px] py-[8px] transition-colors hover:bg-[var(--surface-wash)] has-checked:border-[var(--surface-accent)] has-checked:bg-[var(--surface-accent-wash)] has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-[var(--surface-accent)] max-[699px]:max-w-[240px] max-[699px]:border-[var(--surface-border)] max-[699px]:whitespace-nowrap"
    >
      <input
        type="radio"
        name="slide-template"
        value={id}
        checked={id === pickedNow}
        onChange={(event) => {
          onPick(id);
          // The whole of it, where the list scrolls: the input is only its corner.
          event.currentTarget.parentElement?.scrollIntoView({
            block: 'nearest',
            inline: 'nearest',
          });
        }}
        data-autofocus={id === pickedNow ? '' : undefined}
        className="sr-only"
      />
      <span className="block truncate text-[13px] font-medium">{name}</span>
      <span className="mt-[2px] block text-[11.5px] leading-[1.45] text-[var(--surface-fg-muted)] max-[699px]:sr-only">
        {line}
      </span>
    </label>
  );
  const heading = (text: string) => (
    <p className="shrink-0 px-[12px] pt-[4px] pb-[2px] text-[11px] font-medium text-[var(--surface-fg-faint)] max-[699px]:hidden">
      {text}
    </p>
  );

  return (
    <SurfaceWindow
      open={open}
      theme={dark ? 'dark' : 'light'}
      onClose={onClose}
      width={920}
      labelledBy="slide-templates-title"
      describedBy="slide-templates-description"
      onSubmit={() => {
        if (Array.isArray(deck)) onUse(deck);
      }}
      onEscape={() => {
        const cancel = cancelEdit.current;
        cancel?.();
        return cancel !== null;
      }}
      data-testid="slide-templates"
    >
      <WindowHeader
        titleId="slide-templates-title"
        title={t('slides.templates.start')}
        descriptionId="slide-templates-description"
        description={t('slides.templates.description')}
        onClose={onClose}
      />
      <div className="flex h-[468px] min-h-0 gap-[20px] px-[20px] pt-[16px] max-[699px]:h-auto max-[699px]:flex-col max-[699px]:gap-[12px]">
        <div className="flex min-h-0 w-[232px] shrink-0 flex-col gap-[8px] max-[699px]:w-full">
          {/* Down the side, or a row to swipe along on a phone; it scrolls when the decks don't fit. */}
          <fieldset
            className={cn(
              'm-0 flex min-h-0 min-w-0 flex-col gap-[4px] overflow-y-auto border-0 p-0 max-[699px]:shrink-0 max-[699px]:flex-row max-[699px]:overflow-x-auto max-[699px]:pb-[6px]',
              SCROLLBAR,
            )}
          >
            <legend className="sr-only">{t('slides.templates.title')}</legend>
            {saved.items.length > 0 && (
              <>
                {heading(t('slides.saved.yours'))}
                {saved.items.map(({ id, name, createdAt }) =>
                  row(id, name, t('slides.saved.savedOn', { date: formatDay(createdAt) })),
                )}
                {heading(t('slides.saved.readyMade'))}
              </>
            )}
            {SLIDE_TEMPLATES.map(({ id, nameKey, descriptionKey }) =>
              row(id, t(nameKey), t(descriptionKey)),
            )}
          </fieldset>
          {saved.failed && (
            <p className="shrink-0 px-[12px] text-[11.5px] text-[var(--surface-fg-muted)]">
              {t('slides.saved.loadFailed')}{' '}
              <button type="button" className={LINK} onClick={saved.load}>
                {t('common.tryAgain')}
              </button>
            </p>
          )}
          {onSave ? (
            <button
              type="button"
              onClick={onSave}
              data-testid="slide-templates-save"
              className="flex shrink-0 cursor-pointer items-center gap-[8px] rounded-[10px] border border-dashed border-[var(--surface-border)] px-[12px] py-[9px] text-left text-[12.5px] font-medium outline-none hover:bg-[var(--surface-wash)] focus-visible:ring-2 focus-visible:ring-[var(--surface-accent)] focus-visible:ring-inset"
            >
              <Plus className="size-[15px] shrink-0" aria-hidden="true" />
              {t('slides.saved.save')}
            </button>
          ) : (
            hasSlides &&
            !saved.enabled && (
              <p className="shrink-0 px-[12px] text-[11.5px] leading-[1.45] text-[var(--surface-fg-muted)] max-[699px]:px-0">
                {t('slides.saved.signIn')}
              </p>
            )
          )}
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-[10px] max-[699px]:flex-initial">
          {own && (
            <OwnTemplate
              key={own.id}
              template={own}
              saved={saved}
              cancelEdit={cancelEdit}
              onRemoved={() => onPick(SLIDE_TEMPLATES[0]!.id)}
            />
          )}
          {Array.isArray(deck) ? (
            <TemplateSlides
              key={pickedNow}
              shapes={deck}
              label={own?.name ?? t(readyMade.nameKey)}
              dark={dark}
              background={background}
            />
          ) : (
            <p
              role="status"
              className="flex min-h-[120px] flex-1 items-center justify-center gap-[6px] text-[12px] text-[var(--surface-fg-muted)]"
            >
              {deck === 'failed' ? t('common.didNotWork') : t('common.loading')}
              {deck === 'failed' && own && (
                <button type="button" className={LINK} onClick={() => read(own.id)}>
                  {t('common.tryAgain')}
                </button>
              )}
            </p>
          )}
        </div>
      </div>
      <WindowFooter
        status={hasSlides ? t('slides.templates.after') : t('slides.templates.editable')}
      >
        <WindowButton type="button" variant="secondary" onClick={onClose}>
          {t('common.cancel')}
        </WindowButton>
        <WindowButton
          type="submit"
          variant="primary"
          disabled={!Array.isArray(deck) || deck.length === 0}
          data-testid="slide-templates-use"
        >
          {t('slides.templates.use')}
        </WindowButton>
      </WindowFooter>
    </SurfaceWindow>
  );
}

/** The line over one of a person's own decks: its name, and renaming or deleting it. */
function OwnTemplate({
  template,
  saved,
  cancelEdit,
  onRemoved,
}: {
  template: SavedTemplate;
  saved: SavedTemplates;
  /** Set to what gives up the rename or delete under way, while there is one. */
  cancelEdit: MutableRefObject<(() => void) | null>;
  onRemoved: () => void;
}) {
  const t = useT();
  const [doing, setDoing] = useState<'rename' | 'delete' | null>(null);
  const [name, setName] = useState(template.name);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (doing === null) return;
    cancelEdit.current = () => setDoing(null);
    return () => {
      cancelEdit.current = null;
    };
  }, [doing, cancelEdit]);

  const start = (what: 'rename' | 'delete') => {
    setName(template.name);
    setFailed(false);
    setDoing(what);
  };
  const run = async (action: () => Promise<void>, done: () => void) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await action();
      done();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const rename = () => {
    const next = name.trim();
    if (!next) return;
    if (next === template.name) setDoing(null);
    else {
      void run(
        () => saved.rename(template.id, next),
        () => setDoing(null),
      );
    }
  };

  return (
    <div className="flex min-h-[32px] shrink-0 flex-wrap items-center gap-x-[14px] gap-y-[6px] pr-[8px] pl-[2px]">
      {doing === 'rename' ? (
        <input
          autoFocus
          value={name}
          maxLength={TEMPLATE_NAME_MAX}
          aria-label={t('common.name')}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setName(event.target.value)}
          // Enter keeps the name, rather than using the deck as the window's own Enter does.
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
            event.preventDefault();
            rename();
          }}
          className={cn(INPUT, 'min-w-[140px] flex-1')}
        />
      ) : (
        <p className="min-w-0 flex-1 truncate text-[13px] font-medium">
          {doing === 'delete'
            ? t('slides.saved.confirmDelete', { name: template.name })
            : template.name}
        </p>
      )}
      {failed && (
        <span role="alert" className="text-[11.5px] text-[var(--surface-danger)]">
          {t('common.didNotWork')}
        </span>
      )}
      {doing === null ? (
        <>
          <button type="button" className={LINK} onClick={() => start('rename')}>
            {t('common.rename')}
          </button>
          <button
            type="button"
            className={cn(LINK, 'text-[var(--surface-danger)]')}
            onClick={() => start('delete')}
          >
            {t('common.delete')}
          </button>
        </>
      ) : (
        <>
          <button type="button" className={LINK} disabled={busy} onClick={() => setDoing(null)}>
            {t('common.cancel')}
          </button>
          {doing === 'rename' ? (
            <button type="button" className={LINK} disabled={busy || !name.trim()} onClick={rename}>
              {t('common.save')}
            </button>
          ) : (
            <button
              type="button"
              autoFocus
              className={cn(LINK, 'text-[var(--surface-danger)]')}
              disabled={busy}
              onClick={() => void run(() => saved.remove(template.id), onRemoved)}
              data-testid="slide-templates-delete"
            >
              {t('common.delete')}
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** Name the board's slides and keep them as a deck of one's own. */
function SaveSlides({
  open,
  dark,
  background,
  slides,
  shapes,
  boardName,
  saved,
  onSaved,
  onBack,
  onClose,
}: Look & {
  open: boolean;
  slides: readonly FrameShape[];
  shapes: readonly Shape[];
  boardName: string;
  saved: SavedTemplates;
  onSaved: (id: string) => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(() => boardName.slice(0, TEMPLATE_NAME_MAX));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deck = useMemo(() => templateFromSlides(slides, shapes), [slides, shapes]);

  const save = async () => {
    const title = name.trim();
    if (!title || busy) return;
    if (tooLargeForTemplate(deck.shapes)) {
      setError(t('slides.saved.tooLarge'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onSaved((await saved.save(title, deck.shapes)).id);
    } catch (err) {
      const full = err instanceof SavedTemplateError && err.status === 409;
      setError(full ? t('slides.saved.full') : t('slides.saved.failed'));
      setBusy(false);
    }
  };

  return (
    <SurfaceWindow
      open={open}
      theme={dark ? 'dark' : 'light'}
      onClose={onClose}
      width={620}
      labelledBy="save-slides-title"
      describedBy="save-slides-description"
      onSubmit={() => void save()}
      data-testid="save-slides"
    >
      <WindowHeader
        titleId="save-slides-title"
        title={t('slides.saved.saveTitle')}
        descriptionId="save-slides-description"
        description={t('slides.saved.saveDescription')}
        onClose={onClose}
      />
      <WindowBody className="shrink-0">
        <label className="grid gap-[6px] text-[12px] font-medium">
          {t('common.name')}
          <input
            autoFocus
            data-autofocus=""
            value={name}
            maxLength={TEMPLATE_NAME_MAX}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => setName(event.target.value)}
            data-testid="save-slides-name"
            className={INPUT}
          />
        </label>
      </WindowBody>
      <div className="flex max-h-[340px] min-h-0 px-[20px] pt-[14px]">
        <TemplateSlides
          shapes={deck.shapes}
          label={t('slides.title')}
          dark={dark}
          background={background}
        />
      </div>
      <WindowFooter
        danger={error !== null}
        status={
          error ??
          (deck.imagesLeftOut > 0
            ? t('slides.saved.imagesLeftOut', { count: deck.imagesLeftOut })
            : t('slides.count', { count: slides.length }))
        }
      >
        <WindowButton type="button" variant="secondary" disabled={busy} onClick={onBack}>
          {t('common.back')}
        </WindowButton>
        <WindowButton
          type="submit"
          variant="primary"
          disabled={!name.trim()}
          busy={busy}
          busyLabel={t('common.saving')}
          data-testid="save-slides-confirm"
        >
          {t('slides.saved.saveAction')}
        </WindowButton>
      </WindowFooter>
    </SurfaceWindow>
  );
}

/** Every slide of a deck, two to a row, with its name. */
function TemplateSlides({
  shapes,
  label,
  dark,
  background,
}: Look & {
  shapes: readonly Shape[];
  label: string;
}) {
  const slides = useMemo(() => slidesInOrder(shapes), [shapes]);
  return (
    // Reached with Tab, so the keyboard can scroll it.
    <ol
      tabIndex={0}
      aria-label={label}
      className={cn(
        'm-0 grid min-h-0 min-w-0 flex-1 list-none grid-cols-2 content-start gap-[14px] overflow-y-auto rounded-[6px] p-[2px] pr-[8px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--surface-accent)] max-[699px]:flex-initial max-[699px]:gap-[8px]',
        SCROLLBAR,
      )}
    >
      {slides.map((slide) => (
        <li key={slide.id} className="min-w-0">
          <div className="overflow-hidden rounded-[8px] border border-[var(--surface-border)]">
            <SlidePicture slide={slide} shapes={shapes} dark={dark} background={background} />
          </div>
          <p className="mt-[5px] truncate text-[11.5px] text-[var(--surface-fg-muted)]">
            {slide.name}
          </p>
        </li>
      ))}
    </ol>
  );
}
