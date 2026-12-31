import { isTable, tableCellKey, tableCellRect, type Shape } from '@canvasflow/canvas-engine';
import type { CursorColor } from '@canvasflow/types';
import type { PeerTyping } from '../collab/peer-typing';
import type { Camera } from '../machine/tool-machine.types';

/**
 * A ring and a name round each table cell somebody else is typing into, so
 * two people filling in one table can see which cells are taken.
 */
export function PeerCells({
  shapes,
  typing,
  camera,
  colorOf,
}: {
  shapes: readonly Shape[];
  typing: PeerTyping;
  camera: Camera;
  colorOf: (userId: string, chosen: CursorColor | null) => string;
}) {
  const cells = [...typing].flatMap(([shapeId, entries]) => {
    if (!entries.some((entry) => entry.cell !== undefined)) return [];
    const table = shapes.find((shape) => shape.id === shapeId);
    if (!table || !isTable(table)) return [];
    return entries.flatMap((entry) => {
      for (const [row, { id: rowId }] of table.rows.entries()) {
        const column = table.columns.findIndex((it) => tableCellKey(rowId, it.id) === entry.cell);
        if (column !== -1) return [{ entry, rect: tableCellRect(table, row, column) }];
      }
      return [];
    });
  });
  if (cells.length === 0) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-(--zIndex-wysiwyg) overflow-hidden">
      {cells.map(({ entry, rect }) => {
        const color = colorOf(entry.userId, entry.color);
        return (
          <div
            key={`${entry.userId}-${entry.cell}`}
            data-testid="peer-cell"
            className="absolute rounded-[3px]"
            style={{
              left: (rect.x - camera.x) * camera.zoom,
              top: (rect.y - camera.y) * camera.zoom,
              width: rect.width * camera.zoom,
              height: rect.height * camera.zoom,
              boxShadow: `inset 0 0 0 2px ${color}`,
            }}
          >
            <span
              className="absolute bottom-full left-0 max-w-40 truncate rounded-t-sm px-1.5 text-[11px] leading-4 font-medium text-white"
              style={{ backgroundColor: color }}
            >
              {entry.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}
