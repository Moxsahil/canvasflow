import { and, assign, emit, setup } from 'xstate';
import { isLockableTool } from '@/tools/tool';
import {
  createArrow,
  createDiamond,
  createGeo,
  geoDefaultSize,
  createEllipse,
  createFrame,
  createFreehand,
  createLine,
  createNote,
  createRectangle,
  DEFAULT_NOTE_SIZE,
  minNoteSize,
  noteBounds,
  recogniseStroke,
  rectCentre,
  rotatePoint,
  shapeAngle,
  shapeBox,
  tableBounds,
  withTableSize,
  type NoteShape,
  type Shape,
  type TableShape,
} from '@canvasflow/canvas-engine';
import { withRandomColor } from './random-colors';
import { sketchPreview, sketchShape, sketchStroke } from './sketch-shape';
import {
  DEFAULT_ITEM_STYLE,
  IDENTITY_CAMERA,
  MAX_ZOOM,
  MIN_ZOOM,
  newShapeScale,
  type HandleIndex,
  type ItemStyle,
  type Point,
  type ToolMachineContext,
  type ToolMachineEvent,
} from './tool-machine.types';

const genId = () => `shape-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const MIN_TEXT_FONT_SIZE = 8;
const MAX_TEXT_FONT_SIZE = 200;

// Each handle's position as a fraction of the bounding box (0=left/top,
// 1=right/bottom, 0.5=center). Used to resize text: the ANCHOR for a given
// handle is the point at the opposite fraction (1 - fx, 1 - fy), so e.g. the
// top-left corner (0,0) anchors at the bottom-right (1,1), and top-center
// (0.5,0) anchors at bottom-center (0.5,1) — keeping the horizontal center
// fixed and only the dragged edge moving.
const TEXT_HANDLE_FRACTIONS: Record<HandleIndex, readonly [number, number]> = {
  0: [0, 0], // TL
  1: [0.5, 0], // TC
  2: [1, 0], // TR
  3: [1, 0.5], // MR
  4: [1, 1], // BR
  5: [0.5, 1], // BC
  6: [0, 1], // BL
  7: [0, 0.5], // ML
};

/**
 * Resize a shape based on which handle is being dragged and the pointer position.
 * Handle indices: 0=TL 1=TC 2=TR 3=MR 4=BR 5=BC 6=BL 7=ML
 *
 * A turned shape is resized in its own upright frame: the drag is turned back
 * into it, the box resized there, and the result moved so the point opposite
 * the handle stays where it was on the board. Resized upright and left at
 * that, a turned box would grow about its middle and slide off its anchor.
 * `settle` is anything that changes the box after the drag — words that need
 * more room — and is put in before the anchor is held.
 */
function resizeShape(
  original: Shape,
  handle: HandleIndex,
  dx: number,
  dy: number,
  settle: (shape: Shape) => Shape = (shape) => shape,
): Shape {
  const angle = shapeAngle(original);
  if (angle === 0) return settle(resizeUpright(original, handle, dx, dy));

  const local = rotatePoint({ x: dx, y: dy }, { x: 0, y: 0 }, -angle);
  const resized = settle(resizeUpright(original, handle, local.x, local.y));
  const before = shapeBox(original);
  const [fx, fy] = TEXT_HANDLE_FRACTIONS[handle];
  const anchor = {
    x: before.x + (1 - fx) * before.width,
    y: before.y + (1 - fy) * before.height,
  };
  const was = rotatePoint(anchor, rectCentre(before), angle);
  const now = rotatePoint(anchor, rectCentre(shapeBox(resized)), angle);
  return { ...resized, x: resized.x + was.x - now.x, y: resized.y + was.y - now.y };
}

/** `resizeShape` for a shape standing upright. */
function resizeUpright(original: Shape, handle: HandleIndex, dx: number, dy: number): Shape {
  if (
    original.kind === 'line' ||
    original.kind === 'arrow' ||
    original.kind === 'freehand' ||
    original.kind === 'topic'
  ) {
    // A stroke has no box of its own to stretch. Lines and arrows are edited
    // point by point instead and never reach here; freehand has no handles
    // yet, and a topic never will: its words size it.
    return original;
  }
  if (original.kind === 'text') {
    // Text has no independent width/height — its rendered size is driven
    // entirely by fontSize, so every handle (corner or edge) scales fontSize
    // uniformly. The point opposite the dragged handle stays anchored in
    // place; see TEXT_HANDLE_FRACTIONS for how that opposite point is derived.
    const bounds = shapeBox(original);
    if (bounds.width <= 0 || bounds.height <= 0) {
      return original;
    }

    const [fx, fy] = TEXT_HANDLE_FRACTIONS[handle];
    const anchorX = bounds.x + (1 - fx) * bounds.width;
    const anchorY = bounds.y + (1 - fy) * bounds.height;
    const draggedX = bounds.x + fx * bounds.width + dx;
    const draggedY = bounds.y + fy * bounds.height + dy;

    const scale = Math.max(
      Math.abs(draggedX - anchorX) / bounds.width,
      Math.abs(draggedY - anchorY) / bounds.height,
    );
    const newFontSize = clamp(original.fontSize * scale, MIN_TEXT_FONT_SIZE, MAX_TEXT_FONT_SIZE);
    const actualScale = newFontSize / original.fontSize;
    const scaledWidth = bounds.width * actualScale;
    const scaledHeight = bounds.height * actualScale;

    return {
      ...original,
      fontSize: newFontSize,
      x: anchorX - (1 - fx) * scaledWidth,
      y: anchorY - (1 - fy) * scaledHeight,
    };
  }

  if (original.kind === 'note') return resizeNote(original, handle, dx, dy);
  if (original.kind === 'table') return resizeTable(original, handle, dx, dy);

  // For rect/ellipse/diamond/image
  const shape = original as typeof original & { width: number; height: number };

  // Corners on an image keep its proportions. Dragging a corner reads as
  // "make this bigger", not "distort this", and a stretched photograph is
  // almost never what was meant. The edge handles stay free, so deliberately
  // squashing one is still one drag away.
  //
  // Driven by the source dimensions rather than the current box, so repeated
  // corner drags converge on the true ratio instead of compounding whatever
  // distortion an earlier edge drag left behind.
  const aspectRatio =
    original.kind === 'image' && (handle === 0 || handle === 2 || handle === 4 || handle === 6)
      ? original.naturalHeight / original.naturalWidth || 1
      : null;

  const { x, y, width, height } = resizeBox(shape, handle, dx, dy, aspectRatio);
  return { ...shape, x, y, width, height } as Shape;
}

/**
 * A note's paper, resized from the size it is drawn at rather than the size it
 * was given: words that grew it have made it taller than it was asked to be,
 * and a drag measured from the smaller box would jump at the first move. What
 * the drag leaves is what it asks for, never smaller than a note can be.
 */
function resizeNote(original: NoteShape, handle: HandleIndex, dx: number, dy: number): NoteShape {
  const drawn = { ...original, height: noteBounds(original).height };
  const box = resizeBox(drawn, handle, dx, dy, null);
  const min = minNoteSize(original);
  // Held at the edge the handle is opposite, so the paper stops shrinking
  // rather than sliding once it reaches its smallest.
  const [fx, fy] = TEXT_HANDLE_FRACTIONS[handle];
  const width = Math.max(min, box.width);
  const height = Math.max(min, box.height);
  const x = box.width >= min ? box.x : fx === 0 ? drawn.x + drawn.width - min : drawn.x;
  const y = box.height >= min ? box.y : fy === 0 ? drawn.y + drawn.height - min : drawn.y;
  return { ...original, x, y, width, height };
}

/**
 * A table, its columns and rows shared out over the new size. Each stops at
 * the smallest it can be — a row at its words — so the table may end up bigger
 * than the drag asks, and the corner opposite the handle is what stays put.
 */
function resizeTable(
  original: TableShape,
  handle: HandleIndex,
  dx: number,
  dy: number,
): TableShape {
  const drawn = tableBounds(original);
  const [fx, fy] = TEXT_HANDLE_FRACTIONS[handle];
  // Not turned inside out past its far corner, as an empty box can be.
  const width = Math.max(MIN_BOX_SIZE, drawn.width + (2 * fx - 1) * dx);
  const height = Math.max(MIN_BOX_SIZE, drawn.height + (2 * fy - 1) * dy);
  const resized = withTableSize(original, width, height);
  const { width: actualWidth, height: actualHeight } = tableBounds(resized);
  return {
    ...resized,
    x: fx === 0 ? drawn.x + drawn.width - actualWidth : drawn.x,
    y: fy === 0 ? drawn.y + drawn.height - actualHeight : drawn.y,
  };
}

/** The smallest a box can be dragged to, in world units. */
const MIN_BOX_SIZE = 1;

/** +1 for zero, so a box collapsed to nothing reopens the way it was drawn. */
const signOf = (value: number) => (value < 0 ? -1 : 1);

interface ResizedBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Whether the dragged edge has crossed its anchor, mirroring the box. */
  readonly flippedX: boolean;
  readonly flippedY: boolean;
}

/**
 * A box resized by dragging one of its handles.
 *
 * The edge opposite the handle is the anchor, and it does not move for the
 * whole gesture. That is the whole of it: a drag that carries the near edge
 * past the far one turns the box inside out, and it is mirrored across the
 * anchor rather than shunting the anchor along ahead of it — which is what a
 * clamp does, and what makes a shape crawl off to the left forever.
 */
function resizeBox(
  shape: { x: number; y: number; width: number; height: number },
  handle: HandleIndex,
  dx: number,
  dy: number,
  aspectRatio: number | null,
): ResizedBox {
  const pullsLeft = handle === 0 || handle === 6 || handle === 7;
  const pullsRight = handle === 2 || handle === 3 || handle === 4;
  const pullsTop = handle === 0 || handle === 1 || handle === 2;
  const pullsBottom = handle === 4 || handle === 5 || handle === 6;

  const anchorX = pullsLeft ? shape.x + shape.width : shape.x;
  const anchorY = pullsTop ? shape.y + shape.height : shape.y;
  // Which way the box runs from its anchor. An axis with no handle on it keeps
  // the shape's own extent, so the two middle handles move one edge only.
  const dirX = pullsLeft ? -1 : 1;
  const dirY = pullsTop ? -1 : 1;

  // Signed distance from anchor to dragged edge, measured along that
  // direction. Negative is the flipped case, and carrying the sign through
  // the aspect ratio and the minimum is what keeps the flip stable.
  let w = pullsLeft || pullsRight ? shape.width + dirX * dx : shape.width;
  let h = pullsTop || pullsBottom ? shape.height + dirY * dy : shape.height;

  if (aspectRatio !== null) {
    // The larger of the two changes wins, so the image tracks the pointer on
    // whichever axis the user is actually pulling.
    if (Math.abs(Math.abs(w) - shape.width) >= Math.abs(Math.abs(h) - shape.height)) {
      h = signOf(h) * Math.abs(w) * aspectRatio;
    } else {
      w = (signOf(w) * Math.abs(h)) / aspectRatio;
    }
  }

  if (Math.abs(w) < MIN_BOX_SIZE) w = signOf(w) * MIN_BOX_SIZE;
  if (Math.abs(h) < MIN_BOX_SIZE) h = signOf(h) * MIN_BOX_SIZE;

  const edgeX = anchorX + dirX * w;
  const edgeY = anchorY + dirY * h;

  return {
    x: Math.min(anchorX, edgeX),
    y: Math.min(anchorY, edgeY),
    width: Math.abs(w),
    height: Math.abs(h),
    flippedX: w < 0,
    flippedY: h < 0,
  };
}

/** Handle indices reflected left-to-right, and top-to-bottom. */
const MIRRORED_X: Record<HandleIndex, HandleIndex> = {
  0: 2,
  1: 1,
  2: 0,
  3: 7,
  4: 6,
  5: 5,
  6: 4,
  7: 3,
};
const MIRRORED_Y: Record<HandleIndex, HandleIndex> = {
  0: 6,
  1: 5,
  2: 4,
  3: 3,
  4: 2,
  5: 1,
  6: 0,
  7: 7,
};

/**
 * The handle a resize is effectively holding, once the box has flipped under
 * it.
 *
 * Snapping asks which edges are moving, and after a flip they are the mirrored
 * ones: the right-hand handle of a box dragged out through its own left side
 * is now holding the box's left edge. Asked about the wrong edge, snapping
 * would offer to line up the anchor — the one edge the gesture is not allowed
 * to move — and the shape would jump.
 *
 * The aspect ratio is left out because it cannot change the answer: it scales
 * a dimension without touching its sign, and only the signs are read here.
 */
function resizeSnapHandle(
  original: Shape,
  handle: HandleIndex,
  dx: number,
  dy: number,
): HandleIndex {
  // The kinds that never reach the box branch of `resizeShape` — a font size
  // and a set of points have no edges to mirror, and a table never flips.
  switch (original.kind) {
    case 'text':
    case 'line':
    case 'arrow':
    case 'freehand':
    case 'topic':
    case 'table':
      return handle;
    default:
      break;
  }

  const { flippedX, flippedY } = resizeBox(original, handle, dx, dy, null);
  let mirrored = handle;
  if (flippedX) mirrored = MIRRORED_X[mirrored];
  if (flippedY) mirrored = MIRRORED_Y[mirrored];
  return mirrored;
}

/** Whether the pointer went far enough between press and release to be a drag. */
function wasDragged(from: Point, to: Point): boolean {
  return Math.hypot(to.x - from.x, to.y - from.y) > 3;
}

/**
 * The size, in board units at 100%, of a box or frame put down by a tap
 * rather than drawn: a box big enough to write a few words in, and a frame
 * big enough to hold a few of those.
 */
const TAPPED_SIZE = {
  rectangle: [140, 88],
  ellipse: [140, 88],
  diamond: [140, 88],
  frame: [320, 220],
} as const;

/**
 * The size a shape is put down at by a tap, at 100%, or null for one that is
 * only ever drawn out. A geo outline takes its own proportions, so a tapped
 * hexagon or star comes out regular.
 */
function tappedSize(shape: Shape): readonly [number, number] | null {
  if (shape.kind === 'geo') return geoDefaultSize(shape.geo);
  return shape.kind in TAPPED_SIZE ? TAPPED_SIZE[shape.kind as keyof typeof TAPPED_SIZE] : null;
}

/** The style the shape being started takes, and the colours dealt so far. */
function styleForNewShape(context: ToolMachineContext): { style: ItemStyle; recent: string[] } {
  return context.randomColors
    ? withRandomColor(context.itemStyle, context.activeTool, context.recentColors)
    : { style: context.itemStyle, recent: context.recentColors };
}

export const toolMachine = setup({
  types: {
    context: {} as ToolMachineContext,
    events: {} as ToolMachineEvent,
    emitted: {} as
      | {
          type: 'shape.committed';
          shape: Shape;
          /**
           * Put down by a press rather than drawn out: a note placed where it
           * was pressed, which may settle into a free spot beside another.
           */
          pressed?: boolean;
        }
      | { type: 'shapes.updated'; shapes: Shape[] }
      | { type: 'shapes.deleted'; ids: string[] },
  },
  actions: {
    selectTool: assign(({ event }) => {
      if (event.type !== 'SELECT_TOOL') return {};
      return {
        activeTool: event.tool,
        pointerDownAt: null,
        newElement: null,
        freehandPoints: [],
        sketchPoints: [],
        textEditingAt: null,
        editingTextShapeId: null,
      };
    }),
    recordPointerDown: assign(({ event }) => {
      if (event.type !== 'POINTER_DOWN') return {};
      return { pointerDownAt: event.point };
    }),
    startShapeDraw: assign(({ context, event }) => {
      if (event.type !== 'POINTER_DOWN') return {};
      const p = event.point;
      const tool = context.activeTool;
      const { style, recent } = styleForNewShape(context);
      const scale = newShapeScale(context.camera, context.dynamicSize);
      let newElement: Shape | null = null;
      switch (tool) {
        case 'rectangle':
          newElement = createRectangle({
            id: genId(),
            x: p.x,
            y: p.y,
            width: 1,
            height: 1,
            ...style,
            scale,
          });
          break;
        case 'ellipse':
          newElement = createEllipse({
            id: genId(),
            x: p.x,
            y: p.y,
            width: 1,
            height: 1,
            ...style,
            scale,
          });
          break;
        case 'diamond':
          newElement = createDiamond({
            id: genId(),
            x: p.x,
            y: p.y,
            width: 1,
            height: 1,
            ...style,
            scale,
          });
          break;
        case 'geo':
          newElement = createGeo({
            id: genId(),
            x: p.x,
            y: p.y,
            width: 1,
            height: 1,
            ...style,
            geo: style.geo,
            scale,
          });
          break;
        // Deliberately not given the current item style. A frame is
        // scaffolding for the work rather than part of it, so inheriting
        // whatever colour and roughness the last shape was drawn with would
        // produce containers that read as drawing. No `scale` either, for the
        // same reason it takes no stroke width: a frame's border and label are
        // chrome, drawn at a fixed weight the shape's own style never reaches.
        case 'frame':
          newElement = createFrame({ id: genId(), x: p.x, y: p.y, width: 1, height: 1 });
          break;
        // Its own paper, size and alignment rather than the shared fill, size
        // and alignment — see `ItemStyle`. The ink and the face are shared
        // with text, as they are the same words.
        case 'note':
          newElement = createNote({
            id: genId(),
            x: p.x,
            y: p.y,
            width: 1,
            height: 1,
            strokeColor: style.strokeColor,
            opacity: style.opacity,
            fillColor: style.noteColor,
            fontFamily: style.fontFamily,
            fontSize: style.noteFontSize,
            textAlign: style.noteTextAlign,
            scale,
          });
          break;
        case 'line':
          newElement = createLine({
            id: genId(),
            x: p.x,
            y: p.y,
            points: [
              [0, 0],
              [1, 1],
            ],
            ...style,
            scale,
          });
          break;
        case 'arrow':
          newElement = createArrow({
            id: genId(),
            x: p.x,
            y: p.y,
            points: [
              [0, 0],
              [1, 1],
            ],
            ...style,
            scale,
          });
          break;
        default:
          break;
      }
      return { newElement, recentColors: recent };
    }),
    startFreehand: assign(({ context, event }) => {
      if (event.type !== 'POINTER_DOWN') return {};
      const p = event.point;
      return {
        freehandPoints: [[0, 0] as readonly [number, number]],
        newElement: createFreehand({
          id: genId(),
          x: p.x,
          y: p.y,
          points: [[0, 0]],
          ...context.itemStyle,
          scale: newShapeScale(context.camera, context.dynamicSize),
        }),
      };
    }),
    startSketch: assign(({ context, event }) => {
      if (event.type !== 'POINTER_DOWN') return {};
      const points = [[event.point.x, event.point.y] as readonly [number, number]];
      const { style, recent } = styleForNewShape(context);
      return {
        recentColors: recent,
        sketchStyle: style,
        sketchPoints: points,
        newElement: sketchPreview(
          points,
          null,
          genId(),
          style,
          newShapeScale(context.camera, context.dynamicSize),
        ),
      };
    }),
    updateSketch: assign(({ context, event }) => {
      if (event.type !== 'POINTER_MOVE' || !context.newElement) return {};
      const points = [
        ...context.sketchPoints,
        [event.point.x, event.point.y] as readonly [number, number],
      ];
      return {
        sketchPoints: points,
        newElement: sketchPreview(
          points,
          recogniseStroke(points, context.camera.zoom),
          context.newElement.id,
          context.sketchStyle ?? context.itemStyle,
          newShapeScale(context.camera, context.dynamicSize),
        ),
      };
    }),
    /**
     * Settle the stroke into whatever is about to be committed: the shape it
     * was read as, or the stroke itself when it was read as nothing. The tool
     * never eats a gesture — a stroke it cannot make sense of is still ink.
     */
    resolveSketch: assign(({ context }) => {
      const points = context.sketchPoints;
      const id = genId();
      const verdict = recogniseStroke(points, context.camera.zoom);
      const scale = newShapeScale(context.camera, context.dynamicSize);
      const style = context.sketchStyle ?? context.itemStyle;
      return {
        sketchStyle: null,
        newElement: verdict
          ? sketchShape(verdict, id, style, scale)
          : sketchStroke(points, id, style, scale),
      };
    }),
    markForErase: assign(({ context, event }) => {
      if (event.type !== 'ERASE_MARK') return {};
      // Alt takes shapes back out of the pending set, so a slip can be undone
      // without abandoning the whole stroke.
      const pending = new Set(context.erasePending);
      for (const id of event.ids) {
        if (event.restore) pending.delete(id);
        else pending.add(id);
      }
      return { erasePending: [...pending] };
    }),
    clearErasePending: assign({ erasePending: [] }),
    setItemStyle: assign(({ context, event }) => {
      if (event.type !== 'SET_ITEM_STYLE') return {};
      return { itemStyle: { ...context.itemStyle, ...event.style } };
    }),
    updateShapeDraw: assign(({ context, event }) => {
      if (event.type !== 'POINTER_MOVE') return {};
      const start = context.pointerDownAt;
      if (!start || !context.newElement) return {};
      const dx = event.point.x - start.x;
      const dy = event.point.y - start.y;
      const el = context.newElement;
      switch (el.kind) {
        case 'rectangle':
        case 'ellipse':
        case 'diamond':
        case 'geo':
        case 'frame':
        case 'note':
          return {
            newElement: {
              ...el,
              width: Math.max(1, Math.abs(dx)),
              height: Math.max(1, Math.abs(dy)),
              x: dx < 0 ? event.point.x : start.x,
              y: dy < 0 ? event.point.y : start.y,
            },
          };
        case 'line':
        case 'arrow':
          return {
            newElement: {
              ...el,
              points: [[0, 0] as readonly [number, number], [dx, dy] as readonly [number, number]],
            },
          };
        // Not sized by dragging a box: freehand tracks the pointer itself,
        // text is placed by a click and sized by what is typed into it, an
        // image or an embed arrives at its own size from where it was chosen,
        // a branch point is made by forking an arrow, never drawn, and a table
        // is put down whole at the size picked for it.
        case 'freehand':
        case 'text':
        case 'image':
        case 'embed':
        case 'bookmark':
        case 'topic':
        case 'junction':
        case 'table':
          return {};
        default: {
          // Every kind is listed above, so this is unreachable — and a new
          // box-like kind added to the union now fails to compile here rather
          // than silently refusing to grow while it is being drawn, which is
          // exactly how the frame shipped one pixel wide.
          const unhandled: never = el;
          void unhandled;
          return {};
        }
      }
    }),
    updateFreehand: assign(({ context, event }) => {
      if (event.type !== 'POINTER_MOVE') return {};
      if (!context.pointerDownAt || !context.newElement || context.newElement.kind !== 'freehand') {
        return {};
      }
      const dx = event.point.x - context.pointerDownAt.x;
      const dy = event.point.y - context.pointerDownAt.y;
      const nextPoints = [...context.freehandPoints, [dx, dy] as readonly [number, number]];
      return {
        freehandPoints: nextPoints,
        newElement: { ...context.newElement, points: nextPoints },
      };
    }),
    // Both ways of asking for a new text box — the text tool's press, and a
    // double press anywhere with select in hand — say the same thing: a box,
    // there, empty.
    startTextEditing: assign(({ event }) => {
      if (event.type === 'START_TEXT_AT') {
        // A double press lands on whatever is under it, which the press before
        // it has just selected. Let it go: an outline drawn around a shape
        // behind the caret reads as the thing being typed into, and the box is
        // free text that happens to sit there, not a label that shape owns.
        return { textEditingAt: event.point, editingTextShapeId: null, selectedIds: [] };
      }
      if (event.type !== 'POINTER_DOWN') return {};
      return { textEditingAt: event.point, editingTextShapeId: null };
    }),
    startEditingExistingText: assign(({ event }) => {
      if (event.type !== 'EDIT_TEXT_SHAPE') return {};
      return {
        textEditingAt: event.position,
        editingTextShapeId: event.shapeId,
      };
    }),
    emitCommittedShape: emit(({ context, event }) => {
      if (!context.newElement) {
        throw new Error('emitCommittedShape called with no newElement');
      }
      const start = context.pointerDownAt;
      const pressed =
        context.newElement.kind === 'note' &&
        event.type === 'POINTER_UP' &&
        start !== null &&
        !wasDragged(start, event.point);
      return {
        type: 'shape.committed' as const,
        shape: context.newElement,
        ...(pressed && { pressed }),
      };
    }),
    clearDraw: assign({
      pointerDownAt: null,
      newElement: null,
      freehandPoints: [],
      sketchPoints: [],
    }),
    /**
     * Give the note being put down its paper. A press that never became a drag
     * is a note of the usual size, centred where it was pressed; a drag sizes
     * the paper, but never smaller than a note can be.
     */
    settleNote: assign(({ context, event }) => {
      const note = context.newElement;
      const start = context.pointerDownAt;
      if (event.type !== 'POINTER_UP' || !note || note.kind !== 'note' || !start) return {};
      if (!wasDragged(start, event.point)) {
        const size = DEFAULT_NOTE_SIZE * (note.scale ?? 1);
        return {
          newElement: {
            ...note,
            x: start.x - size / 2,
            y: start.y - size / 2,
            width: size,
            height: size,
          },
        };
      }
      const min = minNoteSize(note);
      return {
        newElement: {
          ...note,
          x: event.point.x < start.x ? start.x - Math.max(min, note.width) : note.x,
          y: event.point.y < start.y ? start.y - Math.max(min, note.height) : note.y,
          width: Math.max(min, note.width),
          height: Math.max(min, note.height),
        },
      };
    }),
    clearTextEditing: assign({ textEditingAt: null, editingTextShapeId: null }),
    setToolLock: assign(({ event }) => {
      if (event.type !== 'SET_TOOL_LOCK') return {};
      return { toolLocked: event.locked };
    }),
    setDynamicSize: assign(({ event }) => {
      if (event.type !== 'SET_DYNAMIC_SIZE') return {};
      return { dynamicSize: event.enabled };
    }),
    setRandomColors: assign(({ event }) => {
      if (event.type !== 'SET_RANDOM_COLORS') return {};
      return { randomColors: event.enabled };
    }),
    setTapToPlace: assign(({ event }) => {
      if (event.type !== 'SET_TAP_TO_PLACE') return {};
      return { tapToPlace: event.enabled };
    }),
    /** A tapped box or frame, at its usual size and centred on the press. */
    settleTapped: assign(({ context }) => {
      const shape = context.newElement;
      const start = context.pointerDownAt;
      if (!shape || !start) return {};
      const size = tappedSize(shape);
      if (!size) return {};
      const [width, height] = size;
      const scale = newShapeScale(context.camera, context.dynamicSize);
      return {
        newElement: {
          ...shape,
          x: start.x - (width * scale) / 2,
          y: start.y - (height * scale) / 2,
          width: width * scale,
          height: height * scale,
        },
      };
    }),
    /**
     * Hold the shape that was just drawn.
     *
     * Sequenced before `clearDraw`, which is what empties `newElement` — swap
     * the two and the selection comes back empty.
     */
    selectCommittedShape: assign(({ context }) => {
      if (!context.newElement) return {};
      return { selectedIds: [context.newElement.id] };
    }),
    selectCommittedText: assign(({ event }) => {
      if (event.type !== 'COMMIT_TEXT' || !event.shapeId) return {};
      return { selectedIds: [event.shapeId] };
    }),
    returnToSelect: assign({ activeTool: 'select' as const }),
    trackSpaceDown: assign({ isSpacePressed: true }),
    trackSpaceUp: assign({ isSpacePressed: false }),
    applyPan: assign(({ context, event }) => {
      if (event.type !== 'PAN_BY') return {};
      // Screen pixels, so the world distance covered shrinks as you zoom in.
      // Same sign convention as drag-panning: the camera moves against the
      // delta, so the content follows the gesture.
      return {
        camera: {
          ...context.camera,
          x: context.camera.x - event.dx / context.camera.zoom,
          y: context.camera.y - event.dy / context.camera.zoom,
        },
      };
    }),
    applyZoom: assign(({ context, event }) => {
      if (event.type !== 'ZOOM_BY') return {};
      const oldZoom = context.camera.zoom;
      const newZoom = clamp(oldZoom * event.delta, MIN_ZOOM, MAX_ZOOM);
      if (newZoom === oldZoom) return {};
      const worldX = event.anchor.x / oldZoom + context.camera.x;
      const worldY = event.anchor.y / oldZoom + context.camera.y;
      const newCameraX = worldX - event.anchor.x / newZoom;
      const newCameraY = worldY - event.anchor.y / newZoom;
      return { camera: { x: newCameraX, y: newCameraY, zoom: newZoom } };
    }),

    // --- Selection actions ---

    selectSingle: assign(({ event }) => {
      if (event.type !== 'POINTER_DOWN' || !event.hitShapeId) return {};
      return { selectedIds: [event.hitShapeId] };
    }),
    toggleInSelection: assign(({ context, event }) => {
      if (event.type !== 'POINTER_DOWN' || !event.hitShapeId) return {};
      const id = event.hitShapeId;
      const current = context.selectedIds;
      if (current.includes(id)) {
        return { selectedIds: current.filter((x) => x !== id) };
      }
      return { selectedIds: [...current, id] };
    }),
    deselectAll: assign({ selectedIds: [] }),
    setSelectAll: assign(({ event }) => {
      if (event.type !== 'SELECT_ALL') return {};
      return { selectedIds: event.shapeIds };
    }),

    beginDragOrigin: assign(() => {
      // Set later from Editor via SELECT_TOOL-style side channel...
      // Actually: we'll capture drag origins from the outside via event payload
      return {};
    }),

    startMarquee: assign(({ event }) => {
      if (event.type !== 'POINTER_DOWN') return {};
      return {
        marquee: { x: event.point.x, y: event.point.y, width: 0, height: 0 },
      };
    }),
    updateMarquee: assign(({ context, event }) => {
      if (event.type !== 'POINTER_MOVE' || !context.pointerDownAt) return {};
      const start = context.pointerDownAt;
      const x = Math.min(start.x, event.point.x);
      const y = Math.min(start.y, event.point.y);
      const width = Math.abs(event.point.x - start.x);
      const height = Math.abs(event.point.y - start.y);
      return { marquee: { x, y, width, height } };
    }),
    clearMarquee: assign({ marquee: null }),

    beginResize: assign(({ event }) => {
      if (event.type !== 'POINTER_DOWN' || event.hitHandle === null) return {};
      return { resizeHandle: event.hitHandle };
    }),
    clearResize: assign({ resizeHandle: null, resizeOriginShape: null }),

    beginVertexDrag: assign(({ event }) => {
      if (event.type !== 'POINTER_DOWN' || event.hitVertex === null) return {};
      return { vertexGrab: event.hitVertex };
    }),
    clearVertexDrag: assign({ vertexGrab: null }),
  },
  guards: {
    /**
     * Whether finishing a shape hands the board back to the select tool.
     *
     * False under the lock, which is the whole point of it, and false for the
     * tools the lock does not govern — see `isLockableTool`.
     */
    returnsToSelect: ({ context }) => !context.toolLocked && isLockableTool(context.activeTool),
    isSelectTool: ({ context }) => context.activeTool === 'select',
    isShapeTool: ({ context }) => {
      const t = context.activeTool;
      return (
        t === 'rectangle' ||
        t === 'ellipse' ||
        t === 'diamond' ||
        t === 'geo' ||
        t === 'line' ||
        t === 'arrow' ||
        t === 'frame' ||
        t === 'note'
      );
    },
    isNoteDraw: ({ context }) => context.newElement?.kind === 'note',
    isFreehandTool: ({ context }) => context.activeTool === 'freehand',
    isSketchTool: ({ context }) => context.activeTool === 'sketch',
    isTextTool: ({ context }) => context.activeTool === 'text',
    isEraserTool: ({ context }) => context.activeTool === 'eraser',
    isPanGesture: ({ context, event }) => {
      if (event.type !== 'POINTER_DOWN') return false;
      return event.button === 1 || context.isSpacePressed || context.activeTool === 'hand';
    },
    isHandTool: ({ context }) => context.activeTool === 'hand',
    hitAHandle: ({ event }) => {
      if (event.type !== 'POINTER_DOWN') return false;
      return event.hitHandle !== null;
    },
    hitRotateHandle: ({ event }) => {
      if (event.type !== 'POINTER_DOWN') return false;
      return event.hitRotate === true;
    },
    hitAVertex: ({ event }) => {
      if (event.type !== 'POINTER_DOWN') return false;
      return event.hitVertex !== null;
    },
    hitAShape: ({ event }) => {
      if (event.type !== 'POINTER_DOWN') return false;
      return event.hitShapeId !== null && event.hitHandle === null && event.hitVertex === null;
    },
    isShiftClick: ({ event }) => {
      if (event.type !== 'POINTER_DOWN') return false;
      return event.shiftKey;
    },
    hasMovedEnough: ({ context, event }) => {
      if (event.type !== 'POINTER_UP') return false;
      const start = context.pointerDownAt;
      if (!start) return false;
      const dx = event.point.x - start.x;
      const dy = event.point.y - start.y;
      return Math.hypot(dx, dy) > 3;
    },
    isTapPlacement: ({ context, event }) => {
      if (event.type !== 'POINTER_UP' || !context.tapToPlace) return false;
      const shape = context.newElement;
      const start = context.pointerDownAt;
      return (
        shape !== null &&
        start !== null &&
        tappedSize(shape) !== null &&
        Math.hypot(event.point.x - start.x, event.point.y - start.y) <= 3
      );
    },
    // Fewer samples than this is a tap or a slip, and the sketch tool has
    // nothing to say about it either way. Freehand keeps every stroke: a tap
    // of the pencil is the dot on an i.
    sketchHasEnoughPoints: ({ context }) => context.sketchPoints.length > 3,
  },
}).createMachine({
  id: 'tool',
  initial: 'idle',
  context: {
    activeTool: 'select',
    pointerDownAt: null,
    newElement: null,
    freehandPoints: [],
    sketchPoints: [],
    textEditingAt: null,
    editingTextShapeId: null,
    camera: IDENTITY_CAMERA,
    isSpacePressed: false,
    toolLocked: false,
    dynamicSize: false,
    randomColors: false,
    recentColors: [],
    sketchStyle: null,
    tapToPlace: false,
    selectedIds: [],
    marquee: null,
    dragOriginShapes: {},
    resizeHandle: null,
    resizeOriginShape: null,
    vertexGrab: null,
    itemStyle: DEFAULT_ITEM_STYLE,
    erasePending: [],
  },
  on: {
    SELECT_TOOL: { target: '.idle', actions: 'selectTool' },
    SET_ITEM_STYLE: { actions: 'setItemStyle' },
    SET_TOOL_LOCK: { actions: 'setToolLock' },
    SET_DYNAMIC_SIZE: { actions: 'setDynamicSize' },
    SET_RANDOM_COLORS: { actions: 'setRandomColors' },
    SET_TAP_TO_PLACE: { actions: 'setTapToPlace' },
    ESCAPE: { target: '.idle', actions: ['clearDraw', 'clearTextEditing', 'deselectAll'] },
    EDIT_TEXT_SHAPE: { target: '.editingText', actions: 'startEditingExistingText' },
    START_TEXT_AT: { target: '.editingText', actions: 'startTextEditing' },
    SPACE_DOWN: { actions: 'trackSpaceDown' },
    SPACE_UP: { actions: 'trackSpaceUp' },
    PAN_BY: { actions: 'applyPan' },
    ZOOM_BY: { actions: 'applyZoom' },
    SET_CAMERA: {
      actions: assign(({ event }) => {
        if (event.type !== 'SET_CAMERA') return {};
        return { camera: event.camera };
      }),
    },
    SELECT_ALL: { actions: 'setSelectAll' },
    DESELECT: { actions: 'deselectAll' },
    DELETE_SELECTED: {
      actions: [
        emit(({ context }) => ({
          type: 'shapes.deleted' as const,
          ids: context.selectedIds,
        })),
        'deselectAll',
      ],
    },
  },
  states: {
    idle: {
      on: {
        POINTER_DOWN: [
          { guard: 'isPanGesture', target: 'panning' },
          {
            guard: 'isSelectTool',
            target: 'selectPointerDown',
            actions: 'recordPointerDown',
          },
          {
            guard: 'isShapeTool',
            target: 'drawingShape',
            actions: ['recordPointerDown', 'startShapeDraw'],
          },
          {
            guard: 'isFreehandTool',
            target: 'drawingFreehand',
            actions: ['recordPointerDown', 'startFreehand'],
          },
          {
            guard: 'isSketchTool',
            target: 'sketching',
            actions: ['recordPointerDown', 'startSketch'],
          },
          {
            guard: 'isTextTool',
            target: 'editingText',
            actions: 'startTextEditing',
          },
          {
            guard: 'isEraserTool',
            target: 'erasing',
            actions: ['recordPointerDown', 'clearErasePending'],
          },
        ],
      },
    },
    /**
     * An eraser stroke in progress. Shapes accumulate in `erasePending` and
     * only leave the document on pointer up, so the whole stroke is a single
     * undo step rather than one per shape swept.
     */
    erasing: {
      on: {
        ERASE_MARK: { actions: 'markForErase' },
        POINTER_UP: {
          target: 'idle',
          actions: [
            emit(({ context }) => ({
              type: 'shapes.deleted' as const,
              ids: context.erasePending,
            })),
            'clearErasePending',
          ],
        },
      },
    },
    panning: {
      on: {
        POINTER_MOVE: {
          actions: assign(({ context, event }) => {
            if (event.type !== 'POINTER_MOVE') return {};
            return {
              camera: {
                ...context.camera,
                x: context.camera.x - event.screenDelta.x / context.camera.zoom,
                y: context.camera.y - event.screenDelta.y / context.camera.zoom,
              },
            };
          }),
        },
        POINTER_UP: { target: 'idle' },
      },
    },
    /**
     * Transient decision state for select-tool pointer down.
     * Branches based on what was hit.
     */
    selectPointerDown: {
      always: [
        { guard: 'hitRotateHandle', target: 'rotatingSelection' },
        {
          guard: 'hitAVertex',
          target: 'draggingVertex',
          actions: 'beginVertexDrag',
        },
        {
          guard: 'hitAHandle',
          target: 'resizingSelection',
          actions: 'beginResize',
        },
        {
          guard: 'hitAShape',
          target: 'draggingSelection',
          actions: [
            assign(({ context, event }) => {
              if (event.type !== 'POINTER_DOWN' || !event.hitShapeId) return {};
              // Add to selection or replace
              if (event.shiftKey) {
                const current = context.selectedIds;
                if (current.includes(event.hitShapeId)) return {};
                return { selectedIds: [...current, event.hitShapeId] };
              }
              // If clicking a shape not already selected, replace selection
              if (!context.selectedIds.includes(event.hitShapeId)) {
                return { selectedIds: [event.hitShapeId] };
              }
              return {};
            }),
          ],
        },
        {
          // Clicked empty canvas — start marquee (or deselect)
          target: 'marqueeSelecting',
          actions: ['deselectAll', 'startMarquee'],
        },
      ],
    },
    draggingSelection: {
      on: {
        POINTER_MOVE: {
          actions: emit(({ event }) => {
            if (event.type !== 'POINTER_MOVE') {
              return { type: 'shapes.updated' as const, shapes: [] };
            }
            return {
              type: 'shapes.updated' as const,
              // React uses screenDelta / zoom to move selected shapes
              // We emit an intent; Editor computes the new positions.
              shapes: [],
            };
          }),
        },
        POINTER_UP: { target: 'idle' },
      },
    },
    resizingSelection: {
      on: {
        POINTER_MOVE: {
          // Similar pattern - Editor listens to context changes
          actions: [],
        },
        POINTER_UP: { target: 'idle', actions: 'clearResize' },
      },
    },
    /**
     * The one selected shape being turned by its handle. The angle is worked
     * out in the Editor, from where the pointer is about the shape's middle.
     */
    rotatingSelection: {
      on: {
        POINTER_UP: { target: 'idle' },
      },
    },
    /**
     * One point of a line or arrow being dragged. Like a resize, the geometry
     * is worked out in the Editor — it needs the board to attach an arrow end
     * to whatever it is dropped on, which the machine does not have.
     */
    draggingVertex: {
      on: {
        POINTER_UP: { target: 'idle', actions: 'clearVertexDrag' },
      },
    },
    marqueeSelecting: {
      on: {
        POINTER_MOVE: { actions: 'updateMarquee' },
        POINTER_UP: {
          target: 'idle',
          actions: 'clearMarquee',
        },
      },
    },
    drawingShape: {
      on: {
        POINTER_MOVE: { actions: 'updateShapeDraw' },
        POINTER_UP: [
          // A note is put down by a press as well as a drag, so it skips the
          // bar the others have to clear. Selected either way, lock or not:
          // its words are opened straight after, and they belong to it.
          {
            guard: and(['isNoteDraw', 'returnsToSelect']),
            target: 'idle',
            actions: [
              'settleNote',
              'emitCommittedShape',
              'selectCommittedShape',
              'returnToSelect',
              'clearDraw',
            ],
          },
          {
            guard: 'isNoteDraw',
            target: 'idle',
            actions: ['settleNote', 'emitCommittedShape', 'selectCommittedShape', 'clearDraw'],
          },
          {
            guard: and(['isTapPlacement', 'returnsToSelect']),
            target: 'idle',
            actions: [
              'settleTapped',
              'emitCommittedShape',
              'selectCommittedShape',
              'returnToSelect',
              'clearDraw',
            ],
          },
          {
            guard: 'isTapPlacement',
            target: 'idle',
            actions: ['settleTapped', 'emitCommittedShape', 'clearDraw'],
          },
          {
            guard: and(['hasMovedEnough', 'returnsToSelect']),
            target: 'idle',
            actions: ['emitCommittedShape', 'selectCommittedShape', 'returnToSelect', 'clearDraw'],
          },
          {
            guard: 'hasMovedEnough',
            target: 'idle',
            actions: ['emitCommittedShape', 'clearDraw'],
          },
          { target: 'idle', actions: 'clearDraw' },
        ],
      },
    },
    /**
     * The pencil keeps itself, lock or no lock, and leaves nothing selected —
     * see `isLockableTool`. So this state has no second branch: a stroke ends
     * the way it always has.
     */
    drawingFreehand: {
      on: {
        POINTER_MOVE: { actions: 'updateFreehand' },
        // However short: a quick dot, comma or full stop can arrive in a
        // sample or two, and is as much the writing as any longer stroke.
        POINTER_UP: { target: 'idle', actions: ['emitCommittedShape', 'clearDraw'] },
      },
    },
    /**
     * A rough stroke being traced for the shape it is meant to be.
     *
     * Unlike every other drawing state here, what is being made is not decided
     * until the gesture ends: `newElement` carries whatever the stroke reads as
     * so far, and is settled once on release.
     */
    sketching: {
      on: {
        POINTER_MOVE: { actions: 'updateSketch' },
        // Like the pencil, this tool keeps itself and selects nothing whatever
        // the lock says — see `isLockableTool`.
        POINTER_UP: [
          {
            guard: 'sketchHasEnoughPoints',
            target: 'idle',
            actions: ['resolveSketch', 'emitCommittedShape', 'clearDraw'],
          },
          { target: 'idle', actions: 'clearDraw' },
        ],
      },
    },
    editingText: {
      on: {
        COMMIT_TEXT: [
          {
            guard: 'returnsToSelect',
            target: 'idle',
            actions: ['selectCommittedText', 'returnToSelect', 'clearTextEditing'],
          },
          /**
           * Text made by double-pressing the board is made with select already
           * in hand, so there is no tool to hand back — but the box should
           * still end up selected, the way a shape just drawn does. Nothing to
           * select when the commit edited existing text or came back empty:
           * `selectCommittedText` only acts on a commit carrying a new id.
           */
          {
            guard: 'isSelectTool',
            target: 'idle',
            actions: ['selectCommittedText', 'clearTextEditing'],
          },
          { target: 'idle', actions: 'clearTextEditing' },
        ],
        // Nothing was made, so there is nothing to hand back — an abandoned
        // text box leaves the tool where it was even with the lock off.
        CANCEL_TEXT: { target: 'idle', actions: 'clearTextEditing' },
      },
    },
  },
});

// Re-export helpers used by the Editor
export { resizeShape, resizeSnapHandle, MIN_TEXT_FONT_SIZE, MAX_TEXT_FONT_SIZE };
