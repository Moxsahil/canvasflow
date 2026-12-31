import { useMemo } from 'react';
import {
  hitTest,
  listBoxes,
  listWordsOf,
  canHoldList,
  shapeAngle,
  type ListBox,
  type Shape,
  type SpatialIndex,
} from '@canvasflow/canvas-engine';
import { useT } from '../i18n';
import type { Camera } from '../machine/tool-machine.types';
import type { Size } from '../properties/halo-placement';

/** Smaller than this on screen, a box is too small to press on purpose. */
const MIN_ON_SCREEN = 7;
/** Room around the box that answers with it, as a part of its side. */
const REACH = 0.2;

export interface BoxOnShape extends ListBox {
  readonly shapeId: string;
  readonly angle: number;
}

/** Every checkbox on these shapes, less one open for typing, which ticks its own. */
export function boxesOn(shapes: readonly Shape[], editingId: string | null): BoxOnShape[] {
  return shapes.flatMap((shape) => {
    if (shape.id === editingId || !canHoldList(shape)) return [];
    // Most words hold no box, and laying them out to find that is not free.
    if (!/[☐☑]/.test(listWordsOf(shape))) return [];
    const angle = shapeAngle(shape);
    return listBoxes(shape).map((box) => ({ ...box, shapeId: shape.id, angle }));
  });
}

/** The ones that can be pressed: on screen, big enough, and with nothing over them. */
export function boxesInReach(
  boxes: readonly BoxOnShape[],
  shapes: readonly Shape[],
  index: SpatialIndex,
  camera: Camera,
  board: Size,
): BoxOnShape[] {
  return boxes.filter(({ shapeId, centre, size }) => {
    if (size * camera.zoom < MIN_ON_SCREEN) return false;
    const x = (centre.x - camera.x) * camera.zoom;
    const y = (centre.y - camera.y) * camera.zoom;
    if (x < 0 || y < 0 || x > board.width || y > board.height) return false;
    const hit = hitTest(shapes, index, centre.x, centre.y, camera.zoom, { margin: 0 });
    if (!hit || hit.id === shapeId) return true;
    const order = (id: string) => shapes.findIndex((shape) => shape.id === id);
    return order(hit.id) < order(shapeId);
  });
}

interface ListTicksProps {
  /** What is drawn, back to front. */
  shapes: readonly Shape[];
  index: SpatialIndex;
  /** Shapes that cannot be changed, whose boxes are only for reading. */
  lockedIds: ReadonlySet<string>;
  editingId: string | null;
  camera: Camera;
  board: Size;
  onToggle: (shapeId: string, line: number) => void;
}

/**
 * A button over every checkbox on the board, to tick it without opening the
 * words. It draws nothing: the box itself is the canvas's, and stays sharp and
 * in step with the shape however that is moved or turned.
 */
export function ListTicks({
  shapes,
  index,
  lockedIds,
  editingId,
  camera,
  board,
  onToggle,
}: ListTicksProps) {
  const t = useT();
  const boxes = useMemo(
    () => boxesOn(shapes, editingId).filter((box) => !lockedIds.has(box.shapeId)),
    [shapes, editingId, lockedIds],
  );
  const inReach = useMemo(
    () => boxesInReach(boxes, shapes, index, camera, board),
    [boxes, shapes, index, camera, board],
  );
  if (inReach.length === 0) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-(--zIndex-wysiwyg) overflow-hidden">
      {inReach.map(({ shapeId, line, checked, text, centre, size, angle }) => {
        const side = size * camera.zoom * (1 + REACH * 2);
        return (
          <button
            key={`${shapeId}:${line}`}
            type="button"
            role="checkbox"
            aria-checked={checked}
            aria-label={text || t('lists.item')}
            data-testid="list-tick"
            className="pointer-events-auto absolute cursor-pointer rounded-[25%] outline-none hover:bg-blue-600/15 focus-visible:outline-2 focus-visible:outline-(--focus-highlight-color)"
            style={{
              width: side,
              height: side,
              left: (centre.x - camera.x) * camera.zoom - side / 2,
              top: (centre.y - camera.y) * camera.zoom - side / 2,
              ...(angle !== 0 && { transform: `rotate(${angle}rad)` }),
            }}
            // Kept from the board, which would take the press for one on the
            // shape and start a drag, or a double press for opening its words.
            // Any other button is the board's: panning, or the menu.
            onPointerDown={(event) => {
              if (event.button === 0) event.stopPropagation();
            }}
            onDoubleClick={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onToggle(shapeId, line);
            }}
          />
        );
      })}
    </div>
  );
}
