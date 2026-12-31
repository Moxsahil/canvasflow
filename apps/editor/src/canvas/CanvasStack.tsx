import { useCallback, useMemo, useRef, useSyncExternalStore } from 'react';
import type {
  BindingHint,
  ImageSource,
  Peer,
  Rect,
  Shape,
  ShapeOverride,
  SnapGuide,
} from '@canvasflow/canvas-engine';
import type { Camera, Point } from '../machine/tool-machine.types';
import { useT } from '../i18n';
import { withDragPreview, type DragPreview } from './drag-preview';
import type { Tool } from '../tools/tool';
import { Grid } from './Grid';
import { useCanvasResize } from './hooks/useCanvasResize';
import { useDevicePixelRatio } from './hooks/useDevicePixelRatio';
import { useStaticRender } from './hooks/useStaticRender';
import { useNewElementRender } from './hooks/useNewElementRender';
import { useInteractiveRender } from './hooks/useInteractiveRender';
import type { TouchNavigation } from '../pointer/touch-navigation';
import { usePointerEvents } from '../pointer/usePointerEvents';
import { useWheelEvents } from '../pointer/useWheelEvents';
import { screenToWorld, eventToCanvasScreen } from '../pointer/coords';
import { imageFilesFromDataTransfer } from '../images';
import { LIBRARY_DRAG_TYPE } from '../library/library-items';

interface CanvasStackProps {
  shapes: readonly Shape[];
  /** Shapes a drag is drawing ahead of the document; see `DragPreview`. */
  dragPreview?: DragPreview;
  pendingErasureIds?: ReadonlySet<string>;
  editingFrameIds?: ReadonlySet<string>;
  /** Slides being presented: frames drawn with neither border nor name. */
  bareFrames?: boolean;
  /** Shapes faded and moved for the moment, coming onto a slide. */
  shapeOverrides?: ReadonlyMap<string, ShapeOverride>;
  /** The arrow or shape whose words are open for typing: an arrow breaks for the caret. */
  editingLabelId?: string;
  /** The topic whose words are open in the text overlay. */
  editingTopicId?: string;
  /** The note whose words are open in its overlay. */
  editingNoteId?: string;
  /** The table cell whose words are open in its overlay. */
  editingCell?: { readonly tableId: string; readonly cell: string };
  newElement: Shape | null;
  selectedIds: readonly string[];
  marquee: { x: number; y: number; width: number; height: number } | null;
  activeTool: Tool;
  camera: Camera;
  /**
   * The camera as it is this instant, which `camera` only catches up with on
   * the next render. Pointer positions are read through it: a press can move
   * the camera — a pen landing on fingers that were moving the board puts it
   * back — and the points that follow in the same frame belong to the view
   * that is about to be drawn, not the one before.
   */
  getCamera?: () => Camera;
  isSpacePressed: boolean;
  /** Painted behind the (transparent) canvases — see canvasBackgroundFor. */
  backgroundColor: string;
  /** Whether the dotted grid is drawn between the background and the shapes. */
  showGrid?: boolean;
  /** Find-on-canvas highlights, in world space. */
  searchHighlights?: { rects: readonly Rect[]; focusedRects: readonly Rect[] };
  /** Alignment evidence for the gesture in progress. */
  snapGuides?: readonly SnapGuide[];
  /** The point handle under the pointer, which reveals the hidden ones. */
  hoveredHandleId?: string | null;
  /** Locked shapes: selected ones are outlined dashed, with no handles. */
  lockedIds?: ReadonlySet<string>;
  /** The locked shapes whose padlock is up, outlined in grey. */
  lockHighlightIds?: readonly string[];
  /** Where an arrow end being drawn or dragged would attach: outlined and marked. */
  bindingHint?: BindingHint | null;
  /** Decoded image bitmaps, and a counter that changes when one lands. */
  images?: ImageSource;
  imageRevision?: number;
  /** Goes up when a font arrives; see `useBoardFonts`. */
  fontRevision?: number;
  /** Which board this is. Every layer that paints a shape is told the same. */
  darkMode?: boolean;
  /** The resize handles' size in screen pixels: larger on a phone. */
  handleSize?: number;
  /** The selection's colour: the accent picked in Settings. */
  selectionColor?: string;
  /** Image files dropped onto the canvas, with the world point they landed on. */
  onDropFiles?: (files: File[], at: Point) => void;
  /** A library item dragged out of the library and let go over the canvas. */
  onDropLibraryItem?: (id: string, at: Point) => void;
  /**
   * Remote collaborators. Absent until a connection exists.
   *
   * A ref and a subscription rather than values, so a peer drawing does not
   * re-render this tree on every frame of their gesture.
   */
  peersRef?: React.RefObject<readonly Peer[]>;
  subscribePeers?: (listener: () => void) => () => void;
  /** Pointer position in world space, for publishing to collaborators. */
  onPointerHover?: (point: Point | null) => void;
  /** Touches leave the board's tools alone; see `usePointerEvents`. */
  penMode?: boolean;
  onPenDetected?: () => void;
  touchNavigation?: TouchNavigation;
  /** The pointer is over the middle of an embed, where a click hands its page the presses. */
  overEmbed?: boolean;
  /** A pen or finger held still opens the context menu; see `usePointerEvents`. */
  longPressMenu?: boolean;
  /**
   * The active tool's cursor, when it has to be drawn at run time rather than
   * read from cursors.css — the bucket's, whose drop is the colour it pours,
   * or the select tool's resize and move arrows over a shape.
   * Panning and embeds still take the pointer over from it.
   */
  toolCursor?: string;
  onPointerDown: (
    point: Point,
    screenPoint: Point,
    button: number,
    shiftKey: boolean,
    snapOverride: boolean,
    pointerType: string,
  ) => void;
  onPointerMove: (
    point: Point,
    screenPoint: Point,
    screenDelta: Point,
    altKey: boolean,
    snapOverride: boolean,
    /** Held, a turn walks in fifteen-degree steps. */
    shiftKey: boolean,
  ) => void;
  onPointerUp: (point: Point, screenPoint: Point) => void;
  /** A gesture a pencil took over from; see `usePointerEvents`. */
  onPointerAbandon?: (point: Point, screenPoint: Point) => void;
  /** The system taking the gesture away, just before it is ended; see `usePointerEvents`. */
  onPointerCancel?: () => void;
  /** A right-button press, settling the selection before the context menu opens. */
  onContextPress?: (point: Point, screenPoint: Point) => void;
  onDoubleClick: (point: Point, screenPoint: Point) => void;
  onWheelZoom: (delta: number, anchor: Point, stepped: boolean) => void;
  onWheelPan: (dx: number, dy: number) => void;
  isPanning: boolean;
}

const noSubscription = () => () => {};
const noPreview = () => null;

export function CanvasStack({
  shapes: boardShapes,
  dragPreview,
  pendingErasureIds,
  editingFrameIds,
  bareFrames,
  shapeOverrides,
  editingLabelId,
  editingTopicId,
  editingNoteId,
  editingCell,
  newElement,
  selectedIds,
  marquee,
  activeTool,
  camera,
  getCamera,
  isSpacePressed,
  backgroundColor,
  showGrid,
  searchHighlights,
  snapGuides,
  hoveredHandleId,
  lockedIds,
  lockHighlightIds,
  bindingHint,
  images,
  imageRevision,
  fontRevision,
  darkMode = false,
  handleSize,
  selectionColor,
  peersRef,
  subscribePeers,
  onDropFiles,
  onDropLibraryItem,
  onPointerHover,
  penMode,
  onPenDetected,
  touchNavigation,
  overEmbed = false,
  longPressMenu,
  toolCursor,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerAbandon,
  onPointerCancel,
  onContextPress,
  onDoubleClick,
  onWheelZoom,
  onWheelPan,
  isPanning,
}: CanvasStackProps) {
  const t = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const staticCanvasRef = useRef<HTMLCanvasElement>(null);
  const newElementCanvasRef = useRef<HTMLCanvasElement>(null);
  const interactiveCanvasRef = useRef<HTMLCanvasElement>(null);

  const preview = useSyncExternalStore(
    dragPreview?.subscribe ?? noSubscription,
    dragPreview?.get ?? noPreview,
  );
  const shapes = useMemo(() => withDragPreview(boardShapes, preview), [boardShapes, preview]);

  const { width, height } = useCanvasResize(containerRef);
  const dpr = useDevicePixelRatio();

  useStaticRender(staticCanvasRef, {
    width,
    height,
    shapes,
    camera,
    devicePixelRatio: dpr,
    pendingErasureIds,
    editingFrameIds,
    editingLabelId,
    editingTopicId,
    editingNoteId,
    editingCell,
    images,
    imageRevision,
    fontRevision,
    darkMode,
    bareFrames,
    shapeOverrides,
  });
  useNewElementRender(newElementCanvasRef, {
    width,
    height,
    newElement,
    camera,
    devicePixelRatio: dpr,
    peersRef,
    subscribePeers,
    darkMode,
  });
  useInteractiveRender(interactiveCanvasRef, {
    width,
    height,
    shapes,
    selectedIds,
    marquee,
    camera,
    devicePixelRatio: dpr,
    search: searchHighlights,
    snapGuides,
    hoveredHandleId,
    lockedIds,
    lockHighlightIds,
    bindingHint,
    darkMode,
    handleSize,
    selectionColor,
    fontRevision,
  });

  const screenToWorldFn = useCallback(
    (screenX: number, screenY: number) => {
      const canvas = interactiveCanvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      return screenToWorld(screenX, screenY, canvas, getCamera?.() ?? camera);
    },
    [camera, getCamera],
  );

  const eventToCanvasScreenFn = useCallback((event: PointerEvent | WheelEvent) => {
    const canvas = interactiveCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    return eventToCanvasScreen(event as PointerEvent, canvas);
  }, []);

  usePointerEvents(interactiveCanvasRef, {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerAbandon,
    onPointerCancel,
    onContextPress,
    onDoubleClick,
    onPointerHover,
    penMode,
    onPenDetected,
    touchNavigation,
    longPressMenu,
    screenToWorld: screenToWorldFn,
    eventToCanvasScreen: eventToCanvasScreenFn,
  });

  useWheelEvents(interactiveCanvasRef, {
    onZoom: onWheelZoom,
    onPan: onWheelPan,
    eventToCanvasScreen: eventToCanvasScreenFn,
  });

  /**
   * Dropped images, and library items, land where they were dropped, not at
   * the viewport centre.
   *
   * `dragover` has to be cancelled as well as `drop`: without it the browser
   * treats the canvas as a non-target and navigates away to the dropped file,
   * losing the board.
   */
  const handleDragOver = useCallback(
    (event: React.DragEvent) => {
      // A library item is told apart by its type while still in the air —
      // its id cannot be read until it is let go.
      const libraryItem = event.dataTransfer.types.includes(LIBRARY_DRAG_TYPE);
      if (libraryItem ? !onDropLibraryItem : !onDropFiles) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    },
    [onDropFiles, onDropLibraryItem],
  );

  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      // screenToWorld subtracts the canvas origin itself, so it wants the raw
      // client coordinates rather than ones already made canvas-relative.
      const worldPoint = () => {
        const canvas = interactiveCanvasRef.current;
        return canvas
          ? screenToWorld(event.clientX, event.clientY, canvas, camera)
          : { x: camera.x, y: camera.y };
      };

      const libraryItem = event.dataTransfer.getData(LIBRARY_DRAG_TYPE);
      if (libraryItem) {
        if (!onDropLibraryItem) return;
        event.preventDefault();
        onDropLibraryItem(libraryItem, worldPoint());
        return;
      }

      if (!onDropFiles) return;
      const files = imageFilesFromDataTransfer(event.dataTransfer);
      if (files.length === 0) return;
      event.preventDefault();
      onDropFiles(files, worldPoint());
    },
    [onDropFiles, onDropLibraryItem, camera],
  );

  const canvasStyle: React.CSSProperties = {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
  };

  // Cursor priority: space-pan > active-pan > tool default
  let cursorClass: string;
  if (isSpacePressed || isPanning) {
    cursorClass = 'grabbing';
  } else if (overEmbed) {
    cursorClass = 'embed-hover';
  } else if (activeTool === 'hand') {
    cursorClass = 'grab';
  } else {
    cursorClass = activeTool;
  }

  return (
    // The background is painted out here, not on .canvas-stack, so that it is
    // laid down once under the drawing rather than cleared and repainted with
    // it on every frame.
    <div
      ref={containerRef}
      style={{ position: 'absolute', inset: 0, background: backgroundColor }}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {showGrid && <Grid camera={camera} />}

      <div
        className="canvas-stack"
        data-tool={cursorClass}
        style={{
          position: 'absolute',
          inset: 0,
          ...(toolCursor && cursorClass === activeTool ? { cursor: toolCursor } : {}),
        }}
      >
        {/* Named so the bucket's pipette can read colours off it. */}
        <canvas
          ref={staticCanvasRef}
          style={canvasStyle}
          aria-label={t('canvas.static')}
          data-layer="board"
        />
        <canvas ref={newElementCanvasRef} style={canvasStyle} aria-label={t('canvas.newElement')} />
        <canvas
          ref={interactiveCanvasRef}
          style={canvasStyle}
          aria-label={t('canvas.interactive')}
        />
      </div>
    </div>
  );
}
