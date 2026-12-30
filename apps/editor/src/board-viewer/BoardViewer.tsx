import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { Maximize, Minus, Plus } from 'lucide-react';
import {
  SpatialIndex,
  computeBoundingRect,
  hitTest,
  type ImageSource,
  type Shape,
} from '@canvasflow/canvas-engine';
import { Button } from '@/components/ui/button';
import { useCanvasResize } from '../canvas/hooks/useCanvasResize';
import { useDevicePixelRatio } from '../canvas/hooks/useDevicePixelRatio';
import { useStaticRender } from '../canvas/hooks/useStaticRender';
import { useT } from '../i18n';
import type { Camera } from '../machine/tool-machine.types';
import type { ResolvedTheme } from '../theme/theme';
import { shapeLink } from './scene-shapes';
import { clampZoom, fitCamera, panBy, toWorld, zoomAt, zoomStep } from './view-camera';

/** A press that moves less than this, in screen pixels, is a click rather than a drag. */
const CLICK_SLOP = 5;
/** One line of a wheel that counts in lines, in screen pixels. */
const LINE_PX = 16;
/** Narrower than this the zoom bar goes; pinching and Ctrl + scroll stay. */
const ZOOM_BAR_MIN_WIDTH = 430;

/** Every chrome surface over a read-only board: the editor's dock, edge to edge. */
export const VIEWER_BAR =
  'absolute bottom-3 z-(--zIndex-layerUI) flex items-center gap-1 rounded-card border border-(--dock-border-color) bg-(--dock-bg-color) px-1.5 py-1 text-sidebar-foreground';
export const VIEWER_ICON_BUTTON = 'size-(--default-button-size) text-sidebar-foreground';

/**
 * A board to look at and not touch: an embed on another site, or an earlier
 * version. Drag to move it, pinch or Ctrl + scroll to zoom. A click on a link
 * card, an embed or a shape with a link opens its page in a new tab. Fills
 * whatever it is put in.
 */
export function BoardViewer({
  shapes,
  images,
  imageRevision,
  fontRevision,
  theme,
  label,
  emptyLabel,
  insetRight = 0,
  insetTop = 0,
  insetBottom = 0,
  keys = false,
  onPageScroll,
  onWheelZoom,
  zoomBarEnd,
  children,
}: {
  shapes: Shape[];
  images: ImageSource;
  imageRevision: number;
  fontRevision?: number;
  theme: ResolvedTheme;
  /** What a screen reader is told this is a picture of. */
  label: string;
  /** Said in the middle when nothing is drawn. */
  emptyLabel: string;
  /** Covered on the right by a panel; the board is fitted beside it. */
  insetRight?: number;
  /** Covered along the top, by a bar. */
  insetTop?: number;
  /** Covered along the bottom; the zoom bar stands above it. */
  insetBottom?: number;
  /** Takes Ctrl with plus, minus and 0 from the window. */
  keys?: boolean;
  /**
   * Given, a plain scroll belongs to the page this sits in, and only says it
   * happened. Without it, scrolling moves the board.
   */
  onPageScroll?: () => void;
  onWheelZoom?: () => void;
  /** More buttons at the end of the zoom bar. */
  zoomBarEnd?: ReactNode;
  /** Chrome over the board, told how wide it is. */
  children?: (width: number) => ReactNode;
}) {
  const t = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { width, height } = useCanvasResize(containerRef);
  const devicePixelRatio = useDevicePixelRatio();

  // --- where it looks ------------------------------------------------------
  const region = useMemo(() => computeBoundingRect(shapes), [shapes]);

  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 1 });
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  // Fitted to the board until the reader moves it, then left where they put it.
  const moved = useRef(false);
  const fit = useCallback(() => {
    if (!region || width === 0 || height === 0) return;
    const view = fitCamera(
      region,
      Math.max(1, width - insetRight),
      Math.max(1, height - insetTop - insetBottom),
    );
    setCamera(panBy(view, 0, insetTop));
  }, [region, width, height, insetRight, insetTop, insetBottom]);
  useEffect(() => {
    if (!moved.current) fit();
  }, [fit]);
  const move = useCallback((next: Camera) => {
    moved.current = true;
    setCamera(next);
  }, []);

  useStaticRender(canvasRef, {
    width,
    height,
    shapes,
    camera,
    devicePixelRatio,
    images,
    imageRevision,
    fontRevision,
    darkMode: theme === 'dark',
  });

  // --- links ---------------------------------------------------------------
  const index = useMemo(() => {
    const spatial = new SpatialIndex();
    spatial.rebuild(shapes);
    return spatial;
  }, [shapes]);
  const linkAt = useCallback(
    (screen: { x: number; y: number }): string | null => {
      const view = cameraRef.current;
      const world = toWorld(view, screen);
      const shape = hitTest(shapes, index, world.x, world.y, view.zoom);
      return shape ? shapeLink(shape) : null;
    },
    [shapes, index],
  );

  // --- moving about --------------------------------------------------------
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const press = useRef<{ x: number; y: number; travel: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [overLink, setOverLink] = useState(false);

  const pointOf = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 1) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointOf(event);
    pointers.current.set(event.pointerId, point);
    press.current = pointers.current.size === 1 ? { ...point, travel: 0 } : null;
    setDragging(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const point = pointOf(event);
    const before = pointers.current.get(event.pointerId);
    if (!before) {
      if (event.pointerType === 'mouse') setOverLink(linkAt(point) !== null);
      return;
    }
    const others = [...pointers.current.entries()].filter(([id]) => id !== event.pointerId);
    pointers.current.set(event.pointerId, point);

    if (others.length === 0) {
      if (press.current) press.current.travel += Math.hypot(point.x - before.x, point.y - before.y);
      move(panBy(cameraRef.current, point.x - before.x, point.y - before.y));
      return;
    }
    // Two fingers: the gap between them sets the zoom, and their middle moves the view.
    const other = others[0]![1];
    const gapBefore = Math.hypot(before.x - other.x, before.y - other.y);
    const gapNow = Math.hypot(point.x - other.x, point.y - other.y);
    const middleBefore = { x: (before.x + other.x) / 2, y: (before.y + other.y) / 2 };
    const middleNow = { x: (point.x + other.x) / 2, y: (point.y + other.y) / 2 };
    const view = cameraRef.current;
    const zoomed =
      gapBefore > 0 ? zoomAt(view, middleBefore, view.zoom * (gapNow / gapBefore)) : view;
    move(panBy(zoomed, middleNow.x - middleBefore.x, middleNow.y - middleBefore.y));
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(event.pointerId)) return;
    const pressed = press.current;
    press.current = null;
    if (pointers.current.size === 0) setDragging(false);
    if (event.type !== 'pointerup' || !pressed || pressed.travel > CLICK_SLOP) return;
    const link = linkAt(pointOf(event));
    if (link) window.open(link, '_blank', 'noopener,noreferrer');
  };

  // Ctrl + scroll (and a trackpad pinch, which arrives as one) zooms; a plain
  // scroll moves the board, unless it is the page's.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const view = cameraRef.current;
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const rect = element.getBoundingClientRect();
        const delta = Math.max(-50, Math.min(50, event.deltaY));
        move(
          zoomAt(
            view,
            { x: event.clientX - rect.left, y: event.clientY - rect.top },
            clampZoom(view.zoom * Math.exp(-delta * 0.01)),
          ),
        );
        onWheelZoom?.();
        return;
      }
      if (onPageScroll) {
        if (Math.abs(event.deltaY) >= 1) onPageScroll();
        return;
      }
      event.preventDefault();
      // Some mice count in lines rather than pixels, and Shift turns the wheel sideways.
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_PX : 1;
      const sideways = event.shiftKey && event.deltaX === 0;
      const dx = (sideways ? event.deltaY : event.deltaX) * unit;
      const dy = (sideways ? 0 : event.deltaY) * unit;
      move(panBy(view, -dx, -dy));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [move, onPageScroll, onWheelZoom]);

  // Ctrl with plus, minus or 0, for a viewer that has the keyboard.
  useEffect(() => {
    if (!keys) return;
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const view = cameraRef.current;
      const centre = { x: (width - insetRight) / 2, y: height / 2 };
      if (event.key === '=' || event.key === '+') move(zoomStep(view, 1, centre.x * 2, height));
      else if (event.key === '-') move(zoomStep(view, -1, centre.x * 2, height));
      else if (event.key === '0') move(zoomAt(view, centre, 1));
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keys, move, width, height, insetRight]);

  const zoomPercent = Math.round(camera.zoom * 100);
  const seen = width - insetRight;

  return (
    <>
      <div
        ref={containerRef}
        role="img"
        aria-label={label}
        className="absolute inset-0"
        style={{
          touchAction: 'none',
          cursor: dragging ? 'grabbing' : overLink ? 'pointer' : 'grab',
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setOverLink(false)}
      >
        <canvas ref={canvasRef} className="absolute inset-0" />
      </div>

      {!region && (
        <p
          className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground"
          style={{ right: insetRight }}
        >
          {emptyLabel}
        </p>
      )}

      {children?.(width)}

      {seen >= ZOOM_BAR_MIN_WIDTH && (
        <div
          role="toolbar"
          aria-label={t('zoom.viewControls')}
          className={VIEWER_BAR}
          style={{ right: insetRight + 12, bottom: insetBottom + 12 }}
        >
          <Button
            variant="ghost"
            size="icon"
            className={VIEWER_ICON_BUTTON}
            aria-label={t('commands.zoomOut')}
            title={t('commands.zoomOut')}
            onClick={() => move(zoomStep(camera, -1, seen, height))}
          >
            <Minus />
          </Button>
          <Button
            variant="ghost"
            className="h-(--default-button-size) w-11 px-0 text-xs tabular-nums text-muted-foreground"
            aria-label={t('zoom.resetCurrently', { percent: zoomPercent })}
            title={t('zoom.reset')}
            onClick={() => move(zoomAt(camera, { x: seen / 2, y: height / 2 }, 1))}
          >
            {`${zoomPercent}%`}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={VIEWER_ICON_BUTTON}
            aria-label={t('commands.zoomIn')}
            title={t('commands.zoomIn')}
            onClick={() => move(zoomStep(camera, 1, seen, height))}
          >
            <Plus />
          </Button>
          <span aria-hidden="true" className="mx-1 h-4 w-px bg-(--dock-separator-color)" />
          <Button
            variant="ghost"
            size="icon"
            className={VIEWER_ICON_BUTTON}
            aria-label={t('zoom.fitAll')}
            title={t('zoom.fitAll')}
            disabled={!region}
            onClick={fit}
          >
            <Maximize />
          </Button>
          {zoomBarEnd}
        </div>
      )}
    </>
  );
}
