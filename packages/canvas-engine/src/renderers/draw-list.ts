import { LIST_MARKS, type ListLayout, type ListMarker } from '../shapes/list-text.js';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** A ticked box, on any paper and either board. */
export const TICKED_COLOR = '#2563eb';
const TICK_COLOR = '#ffffff';
/** How strong the line through a done item is, and where it runs, by the font size. */
const STRIKE_OPACITY = 0.55;
const STRIKE_Y = 0.54;
const STRIKE_WIDTH = 0.06;
/** The tick, by the box's side, from its top-left. */
const TICK = [
  [0.24, 0.53],
  [0.43, 0.71],
  [0.77, 0.31],
] as const;
const TICK_WIDTH = 0.13;

interface ListPlace {
  /** The list's left edge and the top of its first line's letters. */
  readonly left: number;
  readonly top: number;
  readonly lineHeight: number;
  readonly fontSize: number;
  readonly fontFamily: string;
  readonly color: string;
}

function markerParts(marker: ListMarker, x: number, y: number, fontSize: number) {
  const { box, bullet, middle } = LIST_MARKS;
  return {
    bulletX: x + bullet.x * fontSize,
    middleY: y + middle * fontSize,
    bulletRadius: bullet.radius * fontSize,
    bulletLine: bullet.line * fontSize,
    hollow: marker.depth % 2 === 1,
    side: box.side * fontSize,
    boxX: x + (box.x - box.side / 2) * fontSize,
    boxY: y + (middle - box.side / 2) * fontSize,
    boxRadius: box.radius * fontSize,
    boxLine: box.line * fontSize,
  };
}

function boxPath(ctx: Ctx, x: number, y: number, side: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + side, y, x + side, y + side, r);
  ctx.arcTo(x + side, y + side, x, y + side, r);
  ctx.arcTo(x, y + side, x, y, r);
  ctx.arcTo(x, y, x + side, y, r);
  ctx.closePath();
}

function drawMarker(ctx: Ctx, marker: ListMarker, x: number, y: number, place: ListPlace): void {
  if (marker.kind === 'number') {
    ctx.fillText(marker.label, x, y);
    return;
  }
  const part = markerParts(marker, x, y, place.fontSize);
  if (marker.kind === 'bullet') {
    ctx.beginPath();
    ctx.arc(part.bulletX, part.middleY, part.bulletRadius, 0, Math.PI * 2);
    if (part.hollow) {
      ctx.lineWidth = part.bulletLine;
      ctx.stroke();
    } else {
      ctx.fill();
    }
    return;
  }
  if (!marker.checked) {
    // Drawn inside its side, so it stays the size of a ticked one.
    const inset = part.boxLine / 2;
    boxPath(
      ctx,
      part.boxX + inset,
      part.boxY + inset,
      part.side - part.boxLine,
      part.boxRadius - inset,
    );
    ctx.lineWidth = part.boxLine;
    ctx.stroke();
    return;
  }
  ctx.save();
  boxPath(ctx, part.boxX, part.boxY, part.side, part.boxRadius);
  ctx.fillStyle = TICKED_COLOR;
  ctx.fill();
  ctx.beginPath();
  TICK.forEach(([tx, ty], i) => {
    const point = [part.boxX + tx * part.side, part.boxY + ty * part.side] as const;
    if (i === 0) ctx.moveTo(...point);
    else ctx.lineTo(...point);
  });
  ctx.strokeStyle = TICK_COLOR;
  ctx.lineWidth = TICK_WIDTH * part.side;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

/** Words with a list in them: every marker, and the words beside it. */
export function drawList(ctx: Ctx, list: ListLayout, place: ListPlace): void {
  const { left, top, lineHeight, fontSize } = place;
  ctx.save();
  ctx.fillStyle = place.color;
  ctx.strokeStyle = place.color;
  ctx.setLineDash([]);
  ctx.font = `${fontSize}px ${place.fontFamily}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  list.lines.forEach((line, index) => {
    const y = top + index * lineHeight;
    if (line.marker) drawMarker(ctx, line.marker, left + line.marker.x, y, place);
    if (line.text === '') return;
    ctx.fillText(line.text, left + line.x, y);
    if (line.done) {
      const alpha = ctx.globalAlpha;
      ctx.globalAlpha = alpha * STRIKE_OPACITY;
      ctx.fillRect(
        left + line.x,
        y + STRIKE_Y * fontSize,
        line.width,
        Math.max(STRIKE_WIDTH * fontSize, 0.5),
      );
      ctx.globalAlpha = alpha;
    }
  });
  ctx.restore();
}

function num(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** The same as SVG, drawn as the canvas draws it. */
export function listToSvg(list: ListLayout, place: ListPlace): string {
  const { left, top, lineHeight, fontSize } = place;
  const ink = escapeXml(place.color);
  const words = (text: string, x: number, y: number) =>
    `<text x="${num(x)}" y="${num(y)}" font-family="${escapeXml(place.fontFamily)}" ` +
    `font-size="${num(fontSize)}px" fill="${ink}" text-anchor="start" ` +
    `dominant-baseline="text-before-edge" style="white-space: pre;">${escapeXml(text)}</text>`;

  const markerToSvg = (marker: ListMarker, x: number, y: number): string => {
    if (marker.kind === 'number') return words(marker.label, x, y);
    const part = markerParts(marker, x, y, fontSize);
    if (marker.kind === 'bullet') {
      const paint = part.hollow
        ? `fill="none" stroke="${ink}" stroke-width="${num(part.bulletLine)}"`
        : `fill="${ink}"`;
      return `<circle cx="${num(part.bulletX)}" cy="${num(part.middleY)}" r="${num(part.bulletRadius)}" ${paint}/>`;
    }
    if (!marker.checked) {
      const inset = part.boxLine / 2;
      const side = num(part.side - part.boxLine);
      return (
        `<rect x="${num(part.boxX + inset)}" y="${num(part.boxY + inset)}" width="${side}" ` +
        `height="${side}" rx="${num(part.boxRadius - inset)}" fill="none" stroke="${ink}" ` +
        `stroke-width="${num(part.boxLine)}"/>`
      );
    }
    const tick = TICK.map(
      ([tx, ty]) => `${num(part.boxX + tx * part.side)},${num(part.boxY + ty * part.side)}`,
    ).join(' ');
    return (
      `<rect x="${num(part.boxX)}" y="${num(part.boxY)}" width="${num(part.side)}" ` +
      `height="${num(part.side)}" rx="${num(part.boxRadius)}" fill="${TICKED_COLOR}"/>` +
      `<polyline points="${tick}" fill="none" stroke="${TICK_COLOR}" ` +
      `stroke-width="${num(TICK_WIDTH * part.side)}" stroke-linecap="round" stroke-linejoin="round"/>`
    );
  };

  return list.lines
    .map((line, index) => {
      const y = top + index * lineHeight;
      const marker = line.marker ? markerToSvg(line.marker, left + line.marker.x, y) : '';
      if (line.text === '') return marker;
      const strike = line.done
        ? `<rect x="${num(left + line.x)}" y="${num(y + STRIKE_Y * fontSize)}" ` +
          `width="${num(line.width)}" height="${num(Math.max(STRIKE_WIDTH * fontSize, 0.5))}" ` +
          `fill="${ink}" fill-opacity="${STRIKE_OPACITY}"/>`
        : '';
      return marker + words(line.text, left + line.x, y) + strike;
    })
    .join('');
}
