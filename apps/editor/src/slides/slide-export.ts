import {
  frameBounds,
  frameLabel,
  renderSceneToCanvas,
  shapesForFrameExport,
  type FrameShape,
  type ImageSource,
  type Shape,
} from '@canvasflow/canvas-engine';
import { buildPdf, deflate, pdfPageSize, rgbFromRgba, type PdfPage } from './pdf-writer';

/** How many pixels a slide's longer side is drawn at in a download. */
export const SLIDE_EXPORT_LONG_SIDE = 1920;
/** A small slide is drawn larger, up to this many times its size. */
const MAX_EXPORT_SCALE = 4;
/** Points to a board pixel, as 96 pixels make an inch and 72 points do. */
const POINTS_PER_PIXEL = 0.75;

/** A PowerPoint slide's width, in inches: the usual widescreen size. */
export const PPTX_WIDTH = 13.333;
/** The sizes PowerPoint accepts for a slide's sides, in inches. */
const PPTX_MIN = 1;
const PPTX_MAX = 56;

export interface SlideExportOptions {
  /** Every shape showing on the board. */
  readonly shapes: readonly Shape[];
  readonly images?: ImageSource;
  /** Drawn as the dark theme shows the board. */
  readonly dark: boolean;
  /** The board's background colour, for the theme being drawn. */
  readonly background: string;
}

/** The scale a slide is drawn at for a download: its longer side 1920 pixels. */
export function slideExportScale(slide: { width: number; height: number }): number {
  const long = Math.max(slide.width, slide.height);
  return long > 0 ? Math.min(MAX_EXPORT_SCALE, SLIDE_EXPORT_LONG_SIDE / long) : 1;
}

/**
 * The slide as a picture, every shape on it in, as it stands once all its
 * steps have come: what a download of the deck shows, a page a slide.
 */
export function renderSlide(slide: FrameShape, options: SlideExportOptions): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  renderSceneToCanvas(canvas, shapesForFrameExport(slide, options.shapes), {
    region: frameBounds(slide),
    scale: slideExportScale(slide),
    backgroundColor: options.background,
    images: options.images,
    darkMode: options.dark,
  });
  return canvas;
}

/** A moment between slides, so a long deck doesn't freeze the page while it is drawn. */
const breathe = () => new Promise<void>((done) => setTimeout(done, 0));

/** The slides as a PDF: a page each, the page the slide's own shape and size. */
export async function slidesToPdf(
  slides: readonly FrameShape[],
  options: SlideExportOptions,
  title: string,
): Promise<Blob> {
  const pages: PdfPage[] = [];
  for (const slide of slides) {
    const canvas = renderSlide(slide, options);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No canvas to draw the slide on');
    const pixels = rgbFromRgba(context.getImageData(0, 0, canvas.width, canvas.height).data);
    const compressed = await deflate(pixels);
    pages.push({
      ...pdfPageSize(slide.width * POINTS_PER_PIXEL, slide.height * POINTS_PER_PIXEL),
      image: {
        width: canvas.width,
        height: canvas.height,
        data: compressed ?? pixels,
        deflated: compressed !== null,
      },
    });
    // Let the picture go before drawing the next one.
    canvas.width = 0;
    canvas.height = 0;
    await breathe();
  }
  return new Blob([buildPdf(pages, title) as BlobPart], { type: 'application/pdf' });
}

/**
 * A PowerPoint deck's slide size, in inches. A deck has one size for every
 * slide, so it is the first slide's shape, at the usual widescreen width,
 * kept within the sizes PowerPoint takes.
 */
export function pptxSlideSize(first: { width: number; height: number }): {
  width: number;
  height: number;
} {
  const ratio = first.width > 0 && first.height > 0 ? first.height / first.width : 9 / 16;
  let width = PPTX_WIDTH;
  let height = width * ratio;
  if (height > PPTX_MAX) {
    width *= PPTX_MAX / height;
    height = PPTX_MAX;
  } else if (height < PPTX_MIN) {
    width = Math.min(PPTX_MAX, width * (PPTX_MIN / height));
    height = PPTX_MIN;
  }
  return { width: Math.max(PPTX_MIN, width), height };
}

/** Where a slide's picture goes on a page of `page`'s size: as large as fits, centred. */
export function containedIn(
  page: { width: number; height: number },
  slide: { width: number; height: number },
): { x: number; y: number; w: number; h: number } {
  const fit = Math.min(page.width / slide.width, page.height / slide.height);
  const w = slide.width * fit;
  const h = slide.height * fit;
  return { x: (page.width - w) / 2, y: (page.height - h) / 2, w, h };
}

/** A colour as PowerPoint writes one: six hex digits, without the #. */
function pptxColor(color: string): string | undefined {
  const match = /^#([0-9a-f]{6})$/i.exec(color.trim());
  return match ? match[1]!.toUpperCase() : undefined;
}

/**
 * The slides as a PowerPoint deck: a picture of each slide filling its page,
 * named for the slide, with the slide's speaker notes in PowerPoint's own
 * notes. The library that writes the file is fetched only now.
 */
export async function slidesToPptx(
  slides: readonly FrameShape[],
  options: SlideExportOptions,
  title: string,
): Promise<Blob> {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const deck = new PptxGenJS();
  const size = pptxSlideSize(slides[0] ?? { width: 16, height: 9 });
  deck.defineLayout({ name: 'BOARD', width: size.width, height: size.height });
  deck.layout = 'BOARD';
  deck.title = title;
  const background = pptxColor(options.background);
  for (const slide of slides) {
    const canvas = renderSlide(slide, options);
    const page = deck.addSlide();
    if (background) page.background = { color: background };
    page.addImage({
      data: canvas.toDataURL('image/png'),
      ...containedIn(size, slide),
      altText: frameLabel(slide),
    });
    if (slide.notes) page.addNotes(slide.notes);
    canvas.width = 0;
    canvas.height = 0;
    await breathe();
  }
  const file = await deck.write({ outputType: 'blob' });
  return file instanceof Blob
    ? file
    : new Blob([file as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      });
}
