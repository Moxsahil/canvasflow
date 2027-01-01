import { CODE_LANGUAGES, codeInk, codeTokens } from '../shapes/code-tokens.js';
import {
  LANGUAGE_MARKS,
  traceLanguageMark,
  type LanguageMarkLayer,
} from '../shapes/language-marks.js';
import {
  BLOCK_MEASURES,
  CODE_FONT_FAMILY,
  textBlockLayout,
  type BlockShape,
} from '../shapes/text-block.js';
import { measureTextWidth } from '../utils/text-measure.js';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Top left, top right, bottom right, bottom left. */
type Corners = readonly [number, number, number, number];

/**
 * One thing a block is drawn from. The canvas and the exported picture both
 * draw from the same list, so neither can have a part the other lacks.
 */
type Part =
  | {
      readonly part: 'box';
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
      readonly corners?: Corners;
      readonly fill: string;
      readonly alpha?: number;
      readonly outline?: { readonly color: string; readonly width: number };
    }
  | {
      readonly part: 'strokes';
      readonly paths: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
      readonly color: string;
      readonly width: number;
    }
  | {
      /** A language's mark, on its own grid until it is drawn. */
      readonly part: 'mark';
      readonly layers: readonly LanguageMarkLayer[];
      readonly x: number;
      readonly y: number;
      readonly size: number;
    }
  | {
      readonly part: 'words';
      readonly text: string;
      readonly x: number;
      readonly y: number;
      readonly size: number;
      readonly family: string;
      readonly color: string;
      readonly italic?: boolean;
      readonly right?: boolean;
    };

/** The code block's colours: the editor's own panels, on a light board and on a dark one. */
const EDITOR = {
  light: {
    page: '#ffffff',
    strip: '#f4f4f5',
    rule: '#e4e4e7',
    accent: '#135dfc',
    title: '#18181b',
    number: '#85858f',
  },
  dark: {
    page: '#111113',
    strip: '#19191b',
    rule: '#29292b',
    accent: '#135dfc',
    title: '#fafafa',
    number: '#6e7681',
  },
} as const;
/** How much of its colour a date's chip is washed with. */
const CHIP_WASH = 0.12;

// Icons on a grid of 24, in straight strokes.
const CALENDAR = [
  [
    [3, 5],
    [21, 5],
    [21, 21],
    [3, 21],
    [3, 5],
  ],
  [
    [3, 10.5],
    [21, 10.5],
  ],
  [
    [8, 2.5],
    [8, 7],
  ],
  [
    [16, 2.5],
    [16, 7],
  ],
] as const;

function icon(
  paths: ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  x: number,
  y: number,
  size: number,
  color: string,
): Part {
  const unit = size / 24;
  return {
    part: 'strokes',
    paths: paths.map((path) => path.map(([px, py]) => [x + px * unit, y + py * unit] as const)),
    color,
    width: unit * 2,
  };
}

/** Points along a circle from one angle to another, in degrees clockwise from the right. */
function arc(
  cx: number,
  cy: number,
  radius: number,
  from: number,
  to: number,
): (readonly [number, number])[] {
  const steps = 12;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)] as const;
  });
}

function partsOf(shape: BlockShape, darkMode: boolean): Part[] {
  const { block, strokeColor } = shape;
  const layout = textBlockLayout(shape);
  const { box, fontSize: em, fontFamily: family, lineHeight, textX, textY } = layout;
  const leading = (lineHeight - em) / 2;
  const words = (italic: boolean): Part[] =>
    layout.lines.flatMap((text, i) =>
      text === ''
        ? []
        : [
            {
              part: 'words',
              text,
              x: textX,
              y: textY + i * lineHeight + leading,
              size: em,
              family,
              color: strokeColor,
              italic,
            },
          ],
    );

  if (block.type === 'quote') {
    const width = em * BLOCK_MEASURES.quote.bar;
    const r = width / 2;
    return [
      { part: 'box', ...box, width, corners: [r, r, r, r], fill: strokeColor },
      ...words(true),
    ];
  }
  if (block.type === 'date') {
    const r = em * 0.4;
    const size = em * BLOCK_MEASURES.date.icon;
    return [
      { part: 'box', ...box, corners: [r, r, r, r], fill: strokeColor, alpha: CHIP_WASH },
      icon(
        CALENDAR,
        box.x + em * BLOCK_MEASURES.date.paddingX,
        box.y + (box.height - size) / 2,
        size,
        strokeColor,
      ),
      ...words(false),
    ];
  }

  const colors = darkMode ? EDITOR.dark : EDITOR.light;
  const { header, tab, numbersRight } = layout;
  const line = em / 16;
  const r = em * 0.6;
  const right = box.x + box.width;
  const nameSize = em * BLOCK_MEASURES.code.tabName;
  const iconSize = em * BLOCK_MEASURES.code.tabIcon;
  const font = `${em}px ${family}`;
  const rule = (paths: ReadonlyArray<ReadonlyArray<readonly [number, number]>>): Part => ({
    part: 'strokes',
    paths,
    color: colors.rule,
    width: line,
  });
  const parts: Part[] = [
    { part: 'box', ...box, corners: [r, r, r, r], fill: colors.page },
    {
      part: 'box',
      x: box.x,
      y: box.y,
      width: box.width,
      height: header,
      corners: [r, r, 0, 0],
      fill: colors.strip,
    },
    {
      part: 'box',
      x: box.x,
      y: box.y,
      width: tab.right - box.x,
      height: header,
      corners: [r, r, 0, 0],
      fill: colors.page,
    },
    rule([
      [
        ...arc(tab.right - r, box.y + r, r, -90, 0),
        [tab.right, box.y + header],
        [right, box.y + header],
      ],
    ]),
    {
      part: 'box',
      ...box,
      corners: [r, r, r, r],
      fill: 'none',
      outline: { color: colors.rule, width: line },
    },
    // Along the top of the tab and part of the way round both its corners.
    {
      part: 'strokes',
      paths: [
        [
          ...arc(box.x + r, box.y + r, r - line / 2, -150, -90),
          ...arc(tab.right - r, box.y + r, r - line / 2, -90, -30),
        ],
      ],
      color: colors.accent,
      width: line * 2,
    },
    {
      part: 'mark',
      layers: LANGUAGE_MARKS[block.language],
      x: tab.icon,
      y: box.y + (header - iconSize) / 2,
      size: iconSize,
    },
    {
      part: 'words',
      text: CODE_LANGUAGES[block.language].file,
      x: tab.name,
      y: box.y + (header - nameSize) / 2,
      size: nameSize,
      family: CODE_FONT_FAMILY,
      color: colors.title,
    },
  ];
  codeTokens(shape.text, block.language).forEach((tokens, i) => {
    const y = textY + i * lineHeight + leading;
    if (numbersRight !== null) {
      parts.push({
        part: 'words',
        text: String(i + 1),
        x: numbersRight,
        y,
        size: em,
        family,
        color: colors.number,
        right: true,
      });
    }
    for (const token of tokens) {
      const before = layout.lines[i]!.slice(0, token.start);
      parts.push({
        part: 'words',
        text: token.text,
        x: textX + (before === '' ? 0 : measureTextWidth(before, font)),
        y,
        size: em,
        family,
        color: codeInk(token.color, darkMode),
      });
    }
  });
  return parts;
}

function boxPath(ctx: Ctx, x: number, y: number, w: number, h: number, corners: Corners): void {
  const [tl, tr, br, bl] = corners;
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.arcTo(x + w, y, x + w, y + h, tr);
  ctx.arcTo(x + w, y + h, x, y + h, br);
  ctx.arcTo(x, y + h, x, y, bl);
  ctx.arcTo(x, y, x + w, y, tl);
  ctx.closePath();
}

const SQUARE: Corners = [0, 0, 0, 0];

/** A quote, a date or a block of code. */
export function drawTextBlock(ctx: Ctx, shape: BlockShape, darkMode: boolean): void {
  ctx.save();
  ctx.textBaseline = 'top';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const { globalAlpha } = ctx;
  for (const part of partsOf(shape, darkMode)) {
    if (part.part === 'box') {
      boxPath(ctx, part.x, part.y, part.width, part.height, part.corners ?? SQUARE);
      if (part.fill !== 'none') {
        ctx.globalAlpha = globalAlpha * (part.alpha ?? 1);
        ctx.fillStyle = part.fill;
        ctx.fill();
        ctx.globalAlpha = globalAlpha;
      }
      if (part.outline) {
        ctx.strokeStyle = part.outline.color;
        ctx.lineWidth = part.outline.width;
        ctx.stroke();
      }
    } else if (part.part === 'strokes') {
      ctx.strokeStyle = part.color;
      ctx.lineWidth = part.width;
      ctx.beginPath();
      for (const path of part.paths) {
        path.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      }
      ctx.stroke();
    } else if (part.part === 'mark') {
      for (const layer of part.layers) {
        ctx.beginPath();
        traceLanguageMark(ctx, layer.d, part.x, part.y, part.size);
        if (layer.fill) {
          ctx.fillStyle = layer.fill;
          ctx.fill();
        }
        if (layer.stroke) {
          ctx.strokeStyle = layer.stroke;
          ctx.lineWidth = ((layer.width ?? 2) * part.size) / 24;
          ctx.stroke();
        }
      }
    } else {
      ctx.font = `${part.italic ? 'italic ' : ''}${part.size}px ${part.family}`;
      ctx.fillStyle = part.color;
      ctx.textAlign = part.right ? 'right' : 'left';
      ctx.fillText(part.text, part.x, part.y);
    }
  }
  ctx.restore();
}

function boxToPath(x: number, y: number, w: number, h: number, corners: Corners, num: Num): string {
  const [tl, tr, br, bl] = corners;
  const arc = (r: number, tx: number, ty: number) =>
    r === 0 ? '' : `A${num(r)} ${num(r)} 0 0 1 ${num(tx)} ${num(ty)}`;
  return (
    `M${num(x + tl)} ${num(y)}H${num(x + w - tr)}${arc(tr, x + w, y + tr)}` +
    `V${num(y + h - br)}${arc(br, x + w - br, y + h)}` +
    `H${num(x + bl)}${arc(bl, x, y + h - bl)}V${num(y + tl)}${arc(tl, x + tl, y)}Z`
  );
}

type Num = (value: number) => string;

/** The same, for an exported picture. */
export function textBlockToSvg(
  shape: BlockShape,
  num: Num,
  escapeXml: (text: string) => string,
  darkMode: boolean,
): string {
  return partsOf(shape, darkMode)
    .map((part) => {
      if (part.part === 'box') {
        const { x, y, width, height, corners = SQUARE, fill, alpha, outline } = part;
        return (
          `<path d="${boxToPath(x, y, width, height, corners, num)}" fill="${escapeXml(fill)}"` +
          (alpha === undefined ? '' : ` fill-opacity="${alpha}"`) +
          (outline ? ` stroke="${outline.color}" stroke-width="${num(outline.width)}"` : '') +
          '/>'
        );
      }
      if (part.part === 'strokes') {
        const d = part.paths
          .map((path) => `M${path.map(([x, y]) => `${num(x)} ${num(y)}`).join('L')}`)
          .join('');
        return (
          `<path d="${d}" fill="none" stroke="${escapeXml(part.color)}" ` +
          `stroke-width="${num(part.width)}" stroke-linecap="round" stroke-linejoin="round"/>`
        );
      }
      if (part.part === 'mark') {
        const layers = part.layers
          .map(
            ({ d, fill = 'none', stroke, width = 2 }) =>
              `<path d="${d}" fill="${fill}"` +
              (stroke
                ? ` stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`
                : '') +
              '/>',
          )
          .join('');
        // Scaled finer than `num` may round to: a small error here is 24 times as large.
        const scale = Number((part.size / 24).toFixed(5));
        return `<g transform="translate(${num(part.x)} ${num(part.y)}) scale(${scale})">${layers}</g>`;
      }
      return (
        `<text x="${num(part.x)}" y="${num(part.y)}" font-family="${escapeXml(part.family)}" ` +
        `font-size="${num(part.size)}px"${part.italic ? ' font-style="italic"' : ''} ` +
        `fill="${escapeXml(part.color)}" text-anchor="${part.right ? 'end' : 'start'}" ` +
        `dominant-baseline="text-before-edge" style="white-space: pre;">${escapeXml(part.text)}</text>`
      );
    })
    .join('');
}
