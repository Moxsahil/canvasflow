import { useEffect, useMemo, useRef, useState } from 'react';
import {
  frameBounds,
  renderSceneToCanvas,
  shapesForFrameExport,
  type FrameShape,
  type ImageSource,
  type Shape,
} from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';

const NONE: ReadonlySet<string> = new Set();

/**
 * A picture of one slide: what an export of that frame would show, cut to the
 * frame's edge, drawn at the size it is shown and the screen's pixel density.
 *
 * `fit="width"` is as wide as its box and as tall as the slide makes it, for
 * the list of slides; `fit="contain"` is as big as fits whole in the space it
 * is given, centred and edged, for a picture that has a space to fill. It
 * redraws when its size changes and once the board's fonts have come in.
 */
export function SlidePicture({
  slide,
  shapes,
  images,
  dark,
  background,
  hidden = NONE,
  fit = 'width',
  className,
}: {
  slide: FrameShape;
  shapes: readonly Shape[];
  images?: ImageSource;
  dark: boolean;
  background: string;
  /** Shapes not on the slide yet, as it stands at one of its steps. */
  hidden?: ReadonlySet<string>;
  fit?: 'width' | 'contain';
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const previous = useRef<readonly Shape[]>([]);
  // The same array as last time when nothing in this slide changed, so a
  // drawing going on in another slide redraws only that one's picture.
  const members = useMemo(() => {
    const all = shapesForFrameExport(slide, shapes);
    const next = hidden.size > 0 ? all.filter((shape) => !hidden.has(shape.id)) : all;
    const last = previous.current;
    if (next.length === last.length && next.every((shape, i) => shape === last[i])) return last;
    previous.current = next;
    return next;
  }, [slide, shapes, hidden]);

  // The size it is shown at, and a nudge when the fonts it is drawn in arrive.
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [fontsIn, setFontsIn] = useState(0);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const measured = el.parentElement ?? el;
    const update = () =>
      setBox((current) =>
        current.width === measured.clientWidth && current.height === measured.clientHeight
          ? current
          : { width: measured.clientWidth, height: measured.clientHeight },
      );
    update();
    const observer = new ResizeObserver(update);
    observer.observe(measured);
    const fonts = document.fonts;
    const redraw = () => setFontsIn((count) => count + 1);
    fonts?.addEventListener('loadingdone', redraw);
    return () => {
      observer.disconnect();
      fonts?.removeEventListener('loadingdone', redraw);
    };
  }, [fit]);

  // Laid out to fit: as wide as the box, or as big as fits inside it whole.
  const shown =
    fit === 'contain' && box.height > 0 && slide.width > 0 && slide.height > 0
      ? Math.min(box.width / slide.width, box.height / slide.height)
      : (box.width || 224) / Math.max(1, slide.width);

  useEffect(() => {
    const el = canvas.current;
    if (!el || slide.width <= 0 || slide.height <= 0) return;
    const density = window.devicePixelRatio || 1;
    const scale = shown * density;
    if (!(scale > 0)) return;
    try {
      renderSceneToCanvas(el, members, {
        region: frameBounds(slide),
        scale,
        backgroundColor: background,
        images,
        darkMode: dark,
      });
    } catch {
      // A picture that can't be drawn stays as it was; the slide still works.
    }
  }, [members, slide, images, dark, background, shown, fontsIn]);

  if (fit === 'contain') {
    return (
      <div className={cn('grid place-items-center', className)}>
        <canvas
          ref={canvas}
          aria-hidden="true"
          className="block rounded-md border border-neutral-300 dark:border-neutral-600"
          style={{ width: slide.width * shown, height: slide.height * shown }}
        />
      </div>
    );
  }
  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      className={cn('block h-auto w-full', className)}
      style={{ aspectRatio: `${Math.max(1, slide.width)} / ${Math.max(1, slide.height)}` }}
    />
  );
}
