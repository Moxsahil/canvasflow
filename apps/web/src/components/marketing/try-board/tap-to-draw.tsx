import { Pencil } from 'lucide-react';

/** Over the board on a touch screen until it is asked for, so a thumb can scroll past. */
export function TapToDraw({ onTap }: { onTap: () => void }) {
  return (
    <button
      type="button"
      onClick={onTap}
      className="group absolute inset-0 z-10 flex size-full items-center justify-center"
    >
      <span className="inline-flex items-center gap-2 rounded-full bg-[#fafafa] px-5 py-3 text-sm font-medium text-[#101012] group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-[#4d84fd]">
        <Pencil className="size-4" aria-hidden="true" />
        Tap to draw
      </span>
    </button>
  );
}
