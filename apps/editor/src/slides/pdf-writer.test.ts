import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  buildPdf,
  deflate,
  pdfPageSize,
  pdfTextString,
  PDF_MAX_PAGE,
  rgbFromRgba,
  type PdfPage,
} from './pdf-writer';

const latin1 = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1');

function page(width: number, height: number, pixel: number): PdfPage {
  return {
    width,
    height,
    image: { width: 2, height: 1, data: new Uint8Array(6).fill(pixel), deflated: false },
  };
}

describe('buildPdf', () => {
  const pdf = buildPdf([page(1200, 675, 10), page(600, 600, 200)], 'Quarterly review');
  const text = latin1(pdf);

  it('is a PDF with a page for each picture', () => {
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text.match(/\/Type \/Page\b/g)).toHaveLength(2);
    expect(text).toContain('/Count 2');
    expect(text).toContain('/MediaBox [0 0 1200 675]');
    expect(text).toContain('/MediaBox [0 0 600 600]');
  });

  it('says where every object starts, so a reader can find it', () => {
    const startxref = Number(/startxref\n(\d+)\n/.exec(text)![1]);
    expect(text.slice(startxref, startxref + 4)).toBe('xref');
    const entries = text.slice(startxref).split('\n').slice(3);
    const objects = Number(/xref\n0 (\d+)\n/.exec(text)![1]);
    for (let id = 1; id < objects; id++) {
      const offset = Number(entries[id - 1]!.slice(0, 10));
      expect(text.slice(offset, offset + `${id} 0 obj`.length)).toBe(`${id} 0 obj`);
    }
  });

  it('names the document, in any language', () => {
    expect(text).toContain(`/Title ${pdfTextString('Quarterly review')}`);
    expect(pdfTextString('Ü日')).toBe('<FEFF00DC65E5>');
  });

  it('marks pictures compressed only when they are', () => {
    expect(text).not.toContain('/FlateDecode');
    const squeezed = buildPdf([
      {
        ...page(10, 10, 0),
        image: { width: 1, height: 1, data: new Uint8Array(3), deflated: true },
      },
    ]);
    expect(latin1(squeezed)).toContain('/Filter /FlateDecode');
  });
});

describe('deflate', () => {
  it('compresses as a PDF reader expects, and comes back the same', async () => {
    const pixels = new Uint8Array(3000).map((_, i) => i % 7);
    const compressed = await deflate(pixels);
    expect(compressed).not.toBeNull();
    expect(compressed!.length).toBeLessThan(pixels.length);
    expect(new Uint8Array(inflateSync(compressed!))).toEqual(pixels);
  });
});

describe('pdfPageSize', () => {
  it('keeps a page within what readers open, in the same shape', () => {
    expect(pdfPageSize(1200, 675)).toEqual({ width: 1200, height: 675 });
    const huge = pdfPageSize(PDF_MAX_PAGE * 2, PDF_MAX_PAGE);
    expect(huge).toEqual({ width: PDF_MAX_PAGE, height: PDF_MAX_PAGE / 2 });
  });
});

describe('rgbFromRgba', () => {
  it('drops the alpha from every pixel', () => {
    expect(rgbFromRgba(new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255]))).toEqual(
      new Uint8Array([1, 2, 3, 4, 5, 6]),
    );
  });
});
