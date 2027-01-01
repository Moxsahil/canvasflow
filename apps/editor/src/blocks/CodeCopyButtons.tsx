import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Check, Copy } from 'lucide-react';
import {
  hitTest,
  isBlock,
  rectCentre,
  shapeAngle,
  textBlockLayout,
  type BlockShape,
  type Shape,
  type SpatialIndex,
} from '@canvasflow/canvas-engine';
import { withDragPreview, type DragPreview } from '../canvas/drag-preview';
import { useT } from '../i18n';
import type { Camera } from '../machine/tool-machine.types';
import type { Size } from '../properties/halo-placement';

/** Code smaller than this on screen is not being read, and its button could not be pressed. */
const MIN_FONT_ON_SCREEN = 9;
const COPIED_MS = 1500;

interface CodeCopyButtonsProps {
  /** What is drawn, back to front. */
  shapes: readonly Shape[];
  /** Where a drag has shapes ahead of the document, so a button keeps to its block. */
  dragPreview: DragPreview;
  index: SpatialIndex;
  camera: Camera;
  board: Size;
}

/**
 * A Copy button in the strip along the top of every code block on screen. Over
 * the canvas rather than drawn on it, so it is not in an exported picture. For
 * anyone who can read the code: copying changes nothing.
 */
export function CodeCopyButtons({
  shapes: boardShapes,
  dragPreview,
  index,
  camera,
  board,
}: CodeCopyButtonsProps) {
  const t = useT();
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (copied === null) return;
    const timer = setTimeout(() => setCopied(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const preview = useSyncExternalStore(dragPreview.subscribe, dragPreview.get);
  const hasCode = useMemo(() => boardShapes.some((shape) => isBlock(shape, 'code')), [boardShapes]);
  // A board with no code on it has nothing to work out on each frame of a drag.
  const shapes = useMemo(
    () => (hasCode ? withDragPreview(boardShapes, preview) : boardShapes),
    [hasCode, boardShapes, preview],
  );
  const blocks = useMemo(
    () => shapes.filter((shape): shape is BlockShape<'code'> => isBlock(shape, 'code')),
    [shapes],
  );
  if (blocks.length === 0) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-(--zIndex-wysiwyg) overflow-hidden">
      {blocks.map((shape) => {
        const { box, header, fontSize } = textBlockLayout(shape);
        const size = fontSize * camera.zoom;
        if (size < MIN_FONT_ON_SCREEN || shape.text === '') return null;
        const left = (box.x - camera.x) * camera.zoom;
        const top = (box.y - camera.y) * camera.zoom;
        const width = box.width * camera.zoom;
        const height = box.height * camera.zoom;
        // Turned about its middle, so no further out than its own diagonal.
        const reach = Math.hypot(width, height);
        if (
          left + width / 2 + reach < 0 ||
          top + height / 2 + reach < 0 ||
          left + width / 2 - reach > board.width ||
          top + height / 2 - reach > board.height
        ) {
          return null;
        }
        const angle = shapeAngle(shape);
        if (covered(shape, shapes, index, camera.zoom)) return null;
        const done = copied === shape.id;
        const Icon = done ? Check : Copy;
        return (
          <div
            key={shape.id}
            className="absolute top-0 left-0 flex items-center justify-end"
            style={{
              width,
              height: header * camera.zoom,
              // Moved rather than placed: a placed box steps by whole pixels,
              // and the block under it does not.
              transform: `translate(${left}px, ${top}px)${angle === 0 ? '' : ` rotate(${angle}rad)`}`,
              transformOrigin: `${width / 2}px ${height / 2}px`,
            }}
          >
            <button
              type="button"
              data-testid="code-copy"
              className="pointer-events-auto flex cursor-pointer items-center rounded-md font-sans leading-none text-neutral-500 outline-none hover:bg-neutral-950/10 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-50/10 dark:hover:text-neutral-50 focus-visible:outline-2 focus-visible:outline-(--focus-highlight-color)"
              style={{
                fontSize: size * 0.75,
                gap: size * 0.35,
                padding: size * 0.4,
                marginRight: size * 0.4,
              }}
              // Kept from the board, which would take the press for one on the
              // code and start a drag. Any other button is the board's.
              onPointerDown={(event) => {
                if (event.button === 0) event.stopPropagation();
              }}
              onDoubleClick={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                void navigator.clipboard?.writeText(shape.text).then(
                  () => setCopied(shape.id),
                  () => {},
                );
              }}
            >
              <Icon aria-hidden="true" style={{ width: size * 0.9, height: size * 0.9 }} />
              {done ? t('blocks.copied') : t('blocks.copy')}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** Whether something in front of the block lies over where its button goes. */
function covered(
  shape: BlockShape,
  shapes: readonly Shape[],
  index: SpatialIndex,
  zoom: number,
): boolean {
  const { box, header, fontSize } = textBlockLayout(shape);
  const angle = shapeAngle(shape);
  const middle = rectCentre(box);
  const dx = box.x + box.width - fontSize * 2 - middle.x;
  const dy = box.y + header / 2 - middle.y;
  const x = middle.x + dx * Math.cos(angle) - dy * Math.sin(angle);
  const y = middle.y + dx * Math.sin(angle) + dy * Math.cos(angle);
  const hit = hitTest(shapes, index, x, y, zoom, { margin: 0 });
  return hit !== null && hit.id !== shape.id && shapes.indexOf(hit) > shapes.indexOf(shape);
}
