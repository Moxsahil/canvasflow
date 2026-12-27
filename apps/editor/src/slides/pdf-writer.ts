/**
 * A PDF of whole-page pictures, one page each: what a deck of slides needs,
 * and nothing more. Written by hand rather than with a library, since the
 * format for it is short: a catalogue, the pages, and for each page an image
 * and the one line that draws it across the page.
 */

/** A picture's pixels: 3 bytes a pixel, red, green and blue, rows from the top. */
export interface PdfImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
  /** The bytes are zlib-compressed (FlateDecode); otherwise they are as they are. */
  readonly deflated: boolean;
}

export interface PdfPage {
  /** The page's size in points, 72 to the inch. */
  readonly width: number;
  readonly height: number;
  /** Drawn across the whole page. */
  readonly image: PdfImage;
}

/** The largest page a PDF reader is bound to open, in points: 200 inches. */
export const PDF_MAX_PAGE = 14_400;
/** And the smallest. */
export const PDF_MIN_PAGE = 3;

const encoder = new TextEncoder();

/** A number as PDF writes one: no exponent, at most two decimals. */
function num(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/**
 * Text for the document's information, in UTF-16 with its byte-order mark,
 * as hex, so any language's characters come through.
 */
export function pdfTextString(text: string): string {
  let hex = 'FEFF';
  for (let i = 0; i < text.length; i++) {
    hex += text.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
  }
  return `<${hex}>`;
}

/** The pixels without their alpha: the slides are drawn on an opaque background. */
export function rgbFromRgba(rgba: Uint8ClampedArray | Uint8Array): Uint8Array {
  const rgb = new Uint8Array((rgba.length / 4) * 3);
  for (let from = 0, to = 0; from < rgba.length; from += 4, to += 3) {
    rgb[to] = rgba[from]!;
    rgb[to + 1] = rgba[from + 1]!;
    rgb[to + 2] = rgba[from + 2]!;
  }
  return rgb;
}

/**
 * The bytes compressed as a PDF reader expects them (zlib), or null where the
 * browser can't compress: the pages then go in uncompressed, bigger but whole.
 */
export async function deflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** A page's size kept within what readers open, its shape unchanged. */
export function pdfPageSize(width: number, height: number): { width: number; height: number } {
  const down = Math.min(1, PDF_MAX_PAGE / Math.max(width, height));
  return {
    width: Math.max(PDF_MIN_PAGE, width * down),
    height: Math.max(PDF_MIN_PAGE, height * down),
  };
}

/** The document, in bytes. `title` names it in a reader's window and properties. */
export function buildPdf(pages: readonly PdfPage[], title?: string): Uint8Array {
  const chunks: Uint8Array[] = [];
  let length = 0;
  const write = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  // Where each object starts, for the table at the end; object 0 is never used.
  const offsets: number[] = [0];
  const object = (id: number, body: string, stream?: Uint8Array) => {
    offsets[id] = length;
    write(`${id} 0 obj\n${body}\n`);
    if (stream) {
      write('stream\n');
      write(stream);
      write('\nendstream\n');
    }
    write('endobj\n');
  };

  // A binary comment after the version, so the file is taken for binary.
  write('%PDF-1.4\n');
  write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  // 1 the catalogue, 2 the page list, 3 the information; then three a page.
  const pageIds = pages.map((_, index) => 4 + index * 3);
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(
    2,
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`,
  );
  object(
    3,
    `<< /Producer ${pdfTextString('CanvasFlow')}${title ? ` /Title ${pdfTextString(title)}` : ''} >>`,
  );
  pages.forEach((page, index) => {
    const id = pageIds[index]!;
    const { width, height, image } = page;
    const draw = encoder.encode(`q ${num(width)} 0 0 ${num(height)} 0 0 cm /Slide Do Q`);
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(width)} ${num(height)}] ` +
        `/Resources << /XObject << /Slide ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`,
    );
    object(id + 1, `<< /Length ${draw.length} >>`, draw);
    object(
      id + 2,
      `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8${image.deflated ? ' /Filter /FlateDecode' : ''} ` +
        `/Length ${image.data.length} >>`,
      image.data,
    );
  });

  // The table of where every object is: twenty bytes a line, as readers count them.
  const table = length;
  const count = offsets.length;
  write(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++) write(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  write(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${table}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
