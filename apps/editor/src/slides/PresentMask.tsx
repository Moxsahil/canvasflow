import type { Rect } from '@canvasflow/canvas-engine';
import type { Camera } from '../machine/tool-machine.types';

/**
 * Everything but the slide dark, while the slides are presented: a window the
 * slide's size cut in a black field, laid over the board and following the
 * camera, so between two slides it slides and stretches from one to the next.
 *
 * Its edges are pulled in to whole pixels rather than pushed out, so nothing
 * from beside the slide shows along them. With the board set to show slide
 * titles, the slide's name sits in its top-left corner, and moves with it.
 */
export function PresentMask({
  hole,
  camera,
  title,
}: {
  hole: Rect;
  camera: Camera;
  title?: string;
}) {
  const left = Math.ceil((hole.x - camera.x) * camera.zoom);
  const top = Math.ceil((hole.y - camera.y) * camera.zoom);
  const right = Math.floor((hole.x + hole.width - camera.x) * camera.zoom);
  const bottom = Math.floor((hole.y + hole.height - camera.y) * camera.zoom);
  return (
    <div
      aria-hidden="true"
      data-testid="present-mask"
      className="pointer-events-none absolute z-(--zIndex-layerUI)"
      style={{
        left,
        top,
        width: Math.max(0, right - left),
        height: Math.max(0, bottom - top),
        boxShadow: '0 0 0 100vmax #000',
      }}
    >
      {title && (
        <span
          className="absolute top-3 left-3 max-w-[calc(100%-1.5rem)] truncate rounded-md bg-black/65 px-2.5 py-1 text-sm font-medium text-white"
          data-testid="present-title"
        >
          {title}
        </span>
      )}
    </div>
  );
}
